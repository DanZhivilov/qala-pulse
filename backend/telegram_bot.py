"""The akimat's single Telegram bot: resident intake, receipt binding, status notices and Direct.

Port of cloud/telegram.mjs for the single-process local server. One thread lock
replaces the cloud's database leases. Chats are identified by a hash of the bot
ID and chat ID; the numeric chat ID is kept only where a reply must be sent.
Outgoing messages go through a durable outbox so a failed delivery is retried
by the scheduler instead of losing the reply.
"""
from __future__ import annotations
import hashlib
import hmac
import json
import os
import re
import secrets
import threading
import time
import uuid
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import Request, urlopen

import residents
from residents import ResidentError, UUID

HOUR, DAY = 3600, 86400
MAX_OUTBOX, MAX_CHATS, MAX_UPDATES = 5000, 5000, 20000
LANGS = ['ru', 'kk', 'en']
LOCK = threading.RLock()
_TEXTS = json.loads((Path(__file__).with_name('telegram_texts.json')).read_text(encoding='utf-8'))
WORDS, STATUS_WORDS = _TEXTS['words'], _TEXTS['status']


def language(value):
    return value if value in LANGS else 'ru'


def t(lang, key):
    return WORDS[key][LANGS.index(language(lang))]


def status_text(lang, status):
    return STATUS_WORDS.get(status, STATUS_WORDS['new'])[LANGS.index(language(lang))]


def button(text, data):
    return {'text': text, 'callback_data': data}


def keyboard(rows):
    return {'inline_keyboard': rows}


def lang_keyboard():
    return keyboard([[button('Русский', 'lang:ru'), button('Қазақша', 'lang:kk'), button('English', 'lang:en')]])


def sha(text):
    return hashlib.sha256(text.encode()).hexdigest()


def fail(status, code, message):
    raise ResidentError(status, code, message)


def configuration(demo=False):
    token = os.environ.get('TELEGRAM_BOT_TOKEN', '')
    username = os.environ.get('TELEGRAM_BOT_USERNAME', '').lstrip('@')
    # webhook: Telegram calls PUBLIC_ORIGIN/api/telegram/webhook (needs public HTTPS);
    # polling: the server asks Telegram for updates itself, so the bot also works from a laptop.
    mode = 'polling' if os.environ.get('TELEGRAM_MODE', 'webhook').lower() == 'polling' else 'webhook'
    secret = os.environ.get('TELEGRAM_WEBHOOK_SECRET', '')
    if mode == 'polling' and not secret and token:
        # No webhook to authenticate; the secret only keys bot receipt codes, so derive it from the token.
        secret = hashlib.sha256(('qala-bot-receipts|' + token).encode()).hexdigest()
    configured = bool(re.fullmatch(r'\d{5,20}:[A-Za-z0-9_-]{20,100}', token) and re.fullmatch(r'[A-Za-z0-9_-]{32,256}', secret)
                      and re.fullmatch(r'[A-Za-z][A-Za-z0-9_]{4,31}', username))
    base = os.environ.get('TELEGRAM_API_BASE', 'https://api.telegram.org').rstrip('/')
    parsed = urlparse(base)
    # A local fake API is accepted only in demo mode (tests); production always talks HTTPS to Telegram.
    if not (parsed.scheme == 'https' or (demo and parsed.scheme == 'http' and parsed.hostname == '127.0.0.1')):
        base = 'https://api.telegram.org'
    return {'enabled': configured and os.environ.get('TELEGRAM_ENABLED', 'false').lower() == 'true',
            'bot_url': 'https://t.me/' + username if configured else None, 'token': token, 'secret': secret,
            'bot_id': token.split(':')[0] if configured else '', 'api_base': base, 'mode': mode}


def require_enabled(demo=False):
    config = configuration(demo)
    if not config['enabled']:
        fail(503, 'TELEGRAM_UNAVAILABLE', 'Telegram пока не подключён')
    return config


def owner_key(config, chat_id):
    return sha('tg-owner|' + config['bot_id'] + '|' + str(chat_id))


def access_code(config, request_id, key):
    return hmac.new(config['secret'].encode(), ('bot-resident|' + request_id + '|' + key).encode(), hashlib.sha256).hexdigest()


def cleanup(store):
    current = time.time()
    for kind in ('telegram_link', 'telegram_draft', 'telegram_update', 'telegram_chat', 'telegram_outbox'):
        for record in store.list(kind):
            if float(record.get('expires_at', 0)) <= current:
                store.remove(kind, record['id'])


def chat_rate(store, key, submit=False):
    limit, window = (10, HOUR) if submit else (30, 60)
    if not store.rate_hit('telegram:' + ('submit:' if submit else 'chat:') + key, limit, window, time.time()):
        fail(429, 'RATE_LIMITED', 'Слишком много действий. Повторите позже')


def enqueue(store, ident, key, chat_id, text, markup=None, method='sendMessage', extra=None, binding=None):
    if store.get('telegram_outbox', ident) or len(store.list('telegram_outbox')) >= MAX_OUTBOX:
        return
    current = time.time()
    payload = {'chat_id': chat_id, 'text': text, 'disable_web_page_preview': True, 'protect_content': True,
               **({'reply_markup': markup} if markup else {})} if method == 'sendMessage' else (extra or {})
    job = {'id': ident, 'chat_key': key, 'method': method, 'payload': payload, 'attempts': 0, 'next_attempt_at': current,
           'created_at': current, 'expires_at': current + 7 * DAY}
    if binding:
        job.update(request_id=binding['id'], binding_version=binding.get('version'))
    store.put('telegram_outbox', job)


def send(config, job):
    request = Request(config['api_base'] + '/bot' + config['token'] + '/' + job['method'],
                      json.dumps(job['payload'], ensure_ascii=False).encode(), {'Content-Type': 'application/json'})
    try:
        with urlopen(request, timeout=6) as response:
            data = json.loads(response.read(1024 * 1024))
            if data.get('ok') is True:
                return {'kind': 'ok'}
            code = int(data.get('error_code') or response.status)
    except Exception as exc:
        code = getattr(exc, 'code', None)
        if code is None:
            return {'kind': 'terminal' if job['method'] == 'answerCallbackQuery' else 'retry'}
        try:
            data = json.loads(exc.read(1024 * 1024))
        except Exception:
            data = {}
    if job['method'] == 'answerCallbackQuery':
        # An expired spinner acknowledgement must never block a durable reply.
        return {'kind': 'terminal'}
    if code == 429:
        retry_after = (data.get('parameters') or {}).get('retry_after', 60)
        return {'kind': 'retry', 'retry_after': min(DAY, max(1, int(retry_after)))}
    return {'kind': 'terminal', 'blocked': code == 403} if 400 <= code < 500 else {'kind': 'retry'}


def forget_chat(store, key):
    for binding in store.list('telegram_binding'):
        if binding.get('chat_key') == key:
            store.remove('telegram_link', binding['id'])
            store.remove('telegram_binding', binding['id'])
    for job in store.list('telegram_outbox'):
        if job.get('chat_key') == key:
            store.remove('telegram_outbox', job['id'])
    store.remove('telegram_draft', key)
    store.remove('telegram_chat', key)


def flush(store, demo=False, key=None):
    config = configuration(demo)
    if not config['enabled']:
        return
    with LOCK:
        current = time.time()
        jobs = sorted((j for j in store.list('telegram_outbox') if j['next_attempt_at'] <= current and j['expires_at'] > current
                       and j['attempts'] < 6 and (key is None or j['chat_key'] == key)), key=lambda j: (j['created_at'], j['id']))
        for job in jobs:
            if job.get('request_id'):
                binding = store.get('telegram_binding', job['request_id'])
                if not binding or binding.get('chat_key') != job['chat_key'] or binding.get('version') != job.get('binding_version'):
                    store.remove('telegram_outbox', job['id'])
                    continue
            result = send(config, job)
            if result['kind'] == 'ok' or job['method'] == 'answerCallbackQuery':
                store.remove('telegram_outbox', job['id'])
                continue
            job['attempts'] = 6 if result['kind'] == 'terminal' else job['attempts'] + 1
            job['next_attempt_at'] = time.time() + result.get('retry_after', min(HOUR, 30 * 2 ** job['attempts']))
            store.put('telegram_outbox', job)
            if job['attempts'] >= 6 and job['method'] == 'sendMessage' and not job['id'].startswith('notice:'):
                update = store.get('telegram_update', ':'.join(job['id'].split(':')[:2]))
                if update:
                    store.put('telegram_update', {**update, 'delivery_failed': True})
            if result.get('blocked'):
                forget_chat(store, job['chat_key'])


def notify(store, record, demo=False):
    """Queue a status notice for the chat bound to this resident request."""
    if not configuration(demo)['enabled']:
        return
    with LOCK:
        binding = store.get('telegram_binding', record['id'])
        if binding:
            lang = binding.get('language')
            text = (t(lang, 'notice') + '\n📄 ' + record['request_number'] + '\n📌 ' + t(lang, 'lblStatus') + ': ' + status_text(lang, record['status'])
                    + ('\n\n💬 ' + t(lang, 'response') + '\n' + record['public_response'][:1500] if record.get('public_response') else '') + '\n\n' + t(lang, 'changed'))
            enqueue(store, 'notice:' + record['id'] + ':' + str(record['_revision']), binding['chat_key'], binding['chat_id'], text, binding=binding)
    flush(store, demo)


def link_resident(store, request_id, lang, demo=False):
    config = require_enabled(demo)
    if lang is not None and lang not in LANGS:
        fail(400, 'INVALID_REQUEST', 'Неизвестный язык')
    with LOCK:
        cleanup(store)
        token = secrets.token_hex(24)
        store.put('telegram_link', {'id': request_id, 'request_id': request_id, 'token_hash': sha(token), 'language': language(lang),
                                    'expires_at': time.time() + 600})
    return {'url': config['bot_url'] + '?start=b_' + token, 'expires_in': 600}


def incoming(update):
    if not isinstance(update.get('update_id'), int) or isinstance(update.get('update_id'), bool) or update['update_id'] < 0:
        fail(400, 'INVALID_REQUEST', 'Некорректное обновление')
    callback = update.get('callback_query') if isinstance(update.get('callback_query'), dict) else None
    message = (callback or {}).get('message') or update.get('message')
    sender = (callback or {}).get('from') or (message or {}).get('from')
    valid = lambda value: isinstance(value, int) and not isinstance(value, bool) and value > 0
    if not isinstance(message, dict) or not isinstance(sender, dict):
        return None
    chat = message.get('chat') or {}
    if chat.get('type') != 'private' or not valid(chat.get('id')) or not valid(sender.get('id')) or chat['id'] != sender['id'] or sender.get('is_bot'):
        return None
    if callback and (not isinstance(callback.get('id'), str) or len(callback['id']) > 128 or not isinstance(callback.get('data'), str) or len(callback['data']) > 64):
        return None
    text = message.get('text').strip() if isinstance(message.get('text'), str) else ''
    return {'chat_id': chat['id'], 'callback_id': callback['id'] if callback else None, 'action': callback['data'] if callback else None,
            'text': text, 'initial_language': language(str(sender.get('language_code') or '')[:2]), 'date': message.get('date')}


def owned(store, request_id, key):
    binding, owner = store.get('telegram_binding', request_id), store.get('telegram_owner', request_id)
    return (binding or {}).get('chat_key') == key or (owner or {}).get('chat_key') == key


def recent(store, key):
    ids = {r['id'] for kind in ('telegram_binding', 'telegram_owner') for r in store.list(kind) if r.get('chat_key') == key}
    return [r for r in store.resident_all() if r['id'] in ids][:10]


# Bot category buttons (two per row); keys match residents.CATEGORIES.
CATEGORY_KEYS = ['water', 'heating', 'electricity', 'elevator', 'waste', 'lighting', 'yard', 'roads',
                 'education', 'health', 'ecology', 'safety', 'social', 'other']
# First match wins: «светофор» must reach roads before «свет» reaches electricity, and «нет воды и света во дворе» is water.
CATEGORY_HINTS = [('heating', ['отоплен', 'батаре', 'тепла', 'тепло', 'жылу']),
                  ('water', ['воды', 'вода', 'водой', 'канализ', 'водоснаб', 'су жоқ', 'құбыр']),
                  ('lighting', ['фонар', 'освещен', 'шамдар']),
                  ('roads', ['светофор', 'дорог', 'яма', 'ямы', 'асфальт', 'автобус', 'маршрут', 'остановк', 'бағдаршам', 'жол']),
                  ('electricity', ['света', 'свет ', 'электр', 'газ', 'жарық жоқ']),
                  ('elevator', ['лифт', 'подъезд']),
                  ('waste', ['мусор', 'контейнер', 'қоқыс']),
                  ('safety', ['собак', 'бродяч', 'драк', 'иттер']),
                  ('yard', ['двор', 'площадк', 'качел', 'тротуар', 'снег', 'аула']),
                  ('education', ['школ', 'детсад', 'детский сад', 'мектеп', 'балабақша']),
                  ('health', ['поликлиник', 'больниц', 'врач', 'скорая', 'скорой', 'емхана', 'дәрігер']),
                  ('ecology', ['дым', 'выброс', 'свалк', 'шум', 'воздух', 'түтін']),
                  ('social', ['пособ', 'льгот', 'пенси', 'жәрдемақы'])]
DEPARTMENT_CATEGORY = {'utilities': 'water', 'improvement': 'yard', 'transport': 'roads', 'education': 'education', 'health': 'health',
                       'ecology': 'ecology', 'safety': 'safety', 'social': 'social'}
_STREET_KIND = (r'(?:(?:ул|пр|пер|мкр|пл|б-р)\.\s*|(?:улица|ул|проспект|пр-т|переулок|микрорайон|мкр|бульвар|шоссе|проезд|тупик|площадь|көше)\s+)')
_HOUSE = r'(?:д\.?\s*|дом\s*)?\d{1,4}(?:[а-яa-z](?![а-яa-z]))?(?:/\d{1,3})?(?!\d)'
_NAME = r'[А-ЯЁӘІҢҒҮҰҚӨҺа-яёәіңғүұқөһA-Za-z][А-ЯЁӘІҢҒҮҰҚӨҺа-яёәіңғүұқөһA-Za-z-]+'
_GENITIVE = r'[А-ЯЁ][а-яё-]+(?:ова|ева|ина|ына|ого|его|ая|ия|кого|ского|улы|ұлы)'
ADDRESS_PATTERNS = [
    re.compile(rf'(?<!\w){_STREET_KIND}{_NAME}(?:\s+{_NAME})?\s*,?\s*{_HOUSE}', re.I),
    re.compile(rf'(?<!\w)(?:набережная|наб\.)(?:\s+[А-ЯЁ][а-яё-]+)?\s*,?\s*{_HOUSE}', re.I),
    re.compile(rf'(?<!\w){_NAME}\s+(?:көшесі|даңғылы)\s*,?\s*{_HOUSE}', re.I),
    # «у дома 40 по Ломова»
    re.compile(rf'(?<!\w)дом[а-я]*\s+№?\s*\d{{1,4}}[а-я]?(?:/\d{{1,3}})?\s+по\s+(?:ул\.?\s*|улице\s+)?{_GENITIVE}'),
    # A capitalised street name in the genitive (Торайгырова 64, Абая 5, Естая 99/1).
    re.compile(rf'(?<![\w.]){_GENITIVE}\s*,?\s*{_HOUSE}'),
    # The format the bot asks for: «<street> <house>, <problem>» in any language (Сәтбаев 12, Satpayev 12).
    re.compile(r'^\s*[^\W\d][^,\n\d]{1,50}\s\d{1,4}(?:[^\W\d_](?![^\W\d_]))?(?:/\d{1,3})?(?=\s*,)'),
]


def find_address(text):
    """An explicit street address in free text, or ''. Never guesses; the resident confirms it on the review step."""
    for pattern in ADDRESS_PATTERNS:
        match = pattern.search(text)
        if match:
            return match.group(0).strip(' ,.')
    return ''


def guess_category(text, department=None):
    value = ' ' + text.lower().replace('ё', 'е') + ' '
    for key, markers in CATEGORY_HINTS:
        if any(m in value for m in markers):
            return key
    return DEPARTMENT_CATEGORY.get(department)


def main_menu(lang):
    """Persistent reply keyboard under the input field."""
    return {'keyboard': [[{'text': t(lang, 'btnNew')}, {'text': t(lang, 'btnMy')}], [{'text': t(lang, 'btnLang')}, {'text': t(lang, 'btnHelp')}]],
            'resize_keyboard': True, 'is_persistent': True}


MENU_BUTTONS = {'btnNew': '/new', 'btnMy': '/my', 'btnLang': '/language', 'btnHelp': '/help'}


def menu_command(text):
    return next((command for key, command in MENU_BUTTONS.items() if any(text == WORDS[key][i] for i in range(len(LANGS)))), '')


def category_keyboard(lang, nonce, guess=None, back=None):
    keys = ([guess] if guess else []) + [k for k in CATEGORY_KEYS if k != guess]
    rows = [[button(t(lang, 'cat_' + k), 'cat:' + nonce + ':' + k) for k in keys[i:i + 2]] for i in range(0, len(keys), 2)]
    return keyboard(rows + [[button(t(lang, 'back'), back)] if back else [], [button(t(lang, 'cancel'), 'cancel')]])


DONT_KNOW = re.compile(r'не знаю|не помню|без адреса|нет адреса|білмеймін|есімде жоқ|don.?t know|not sure|unknown', re.I)
NO_ADDRESS = 'Не указан'


def tidy_address(raw):
    """«Ломова, 45» → «ул. Ломова, 45»; «дома 40 по Ломова» → «ул. Ломова, 40». Only reformats what the resident wrote."""
    reverse = re.fullmatch(r'дом[а-я]*\s+№?\s*(\S+)\s+по\s+(?:ул\.?\s*|улице\s+)?(.+)', raw, re.I)
    if reverse:
        return 'ул. ' + reverse.group(2) + ', ' + reverse.group(1)
    plain = re.fullmatch(r'([А-ЯЁӘІҢҒҮҰҚӨҺ][а-яёәіңғүұқөһ-]+(?:\s[А-ЯЁӘІҢҒҮҰҚӨҺ][а-яёәіңғүұқөһ-]+)?)\s*,?\s*((?:д\.?\s*|дом\s*)?\d.*)', raw)
    return 'ул. ' + plain.group(1) + ', ' + plain.group(2) if plain else raw


def looks_like_place(text):
    """A landmark answer names a place (a number, «возле», a proper name); «там темно» is more description."""
    return bool(re.search(r'\d|(?<=\s)[А-ЯЁӘІҢҒҮҰҚӨҺA-Z][а-яёәіңғүұқөһa-z]{2,}', text)
                or re.search(r'возле|около|напротив|рядом|перекр|остановк|магазин|школ|детсад|поликлин|\bдом|улиц|\bул\b|мкр|район|парк|сквер|между|'
                             r'набережн|проспект|площад|көше|жанында|қасында|маңында|аялдама|near|next to|street|opposite', text, re.I))


def is_problem(text, local):
    if local.get('kind') == 'thanks':
        return False
    return bool(guess_category(text, local.get('department_id')) or local.get('kind') in ('complaint', 'suggestion'))


def request_card(lang, record):
    lines = ['📄 ' + record['request_number'], '📌 ' + t(lang, 'lblStatus') + ': ' + status_text(lang, record['status'])]
    lines.append('📝 ' + t(lang, 'lblProblem') + ': ' + residents.title(record['text'], record.get('category'), LANGS.index(lang)))
    if record.get('category') in CATEGORY_KEYS:
        lines.append('🏷 ' + t(lang, 'lblCategory') + ': ' + t(lang, 'cat_' + record['category']))
    lines.append('📍 ' + t(lang, 'lblAddress') + ': ' + (t(lang, 'noAddress') if record['address'] == NO_ADDRESS else record['address']))
    lines.append('💬 ' + t(lang, 'lblText') + ': ' + record['text'][:1500])
    lines.append('\n' + t(lang, 'response') + '\n' + (record.get('public_response') or t(lang, 'none')))
    return '\n'.join(lines)


def plan_update(store, config, event, key, update_key, hooks, can_reply=True):
    current = time.time()
    chat = store.get('telegram_chat', key)
    lang = language((chat or {}).get('language') or event['initial_language'])
    selected = lang
    draft = store.get('telegram_draft', key)
    if draft and draft['expires_at'] <= current:
        draft = None
    messages = []
    reply = lambda text, markup=None: messages.append((text, markup))
    save_draft = lambda **value: store.put('telegram_draft', {'id': key, 'nonce': secrets.token_hex(8), 'expires_at': current + 1800, **value})
    clear_draft = lambda: store.remove('telegram_draft', key)
    bind = lambda request_id, **extra: store.put('telegram_binding', {'id': request_id, 'chat_key': key, 'chat_id': event['chat_id'], 'language': lang,
                                                                      'created_at': current, 'version': secrets.token_hex(8), **extra})
    text, action = event['text'], event['action'] or ''
    command = menu_command(text) or (text.split()[0].split('@')[0].lower() if text else '')
    # Dialog memory: what the resident already told the bot survives between messages (30 minutes).
    remembered = ('category', 'address', 'text', 'clarified', 'address_tries')
    fields = {k: draft[k] for k in remembered if draft and draft.get(k) is not None} if draft and draft.get('stage') in ('category', 'description', 'clarify', 'address') else {}
    cancel_row = [button(t(lang, 'cancel'), 'cancel')]

    def stage(name):
        nonce = secrets.token_hex(8)
        save_draft(**fields, stage=name, nonce=nonce)
        return nonce

    def take_description(value):
        """Add a message to the description and pick up an address and topic from it, without guessing."""
        fields['text'] = (fields['text'] + '. ' + value) if fields.get('text') else value
        if not fields.get('address'):
            found = find_address(value)
            if found:
                fields['address'] = tidy_address(found)
        if not fields.get('category'):
            local = hooks['guess'](fields['text']) if hooks.get('guess') else {}
            guess = guess_category(fields['text'], local.get('department_id'))
            if guess:
                fields['category'] = guess

    def proceed():
        """Ask only for what is still missing — problem, address, topic — then register the request."""
        if not fields.get('text'):
            nonce = stage('category')
            return reply(t(lang, 'askProblem'), category_keyboard(lang, nonce))
        local = hooks['guess'](fields['text']) if hooks.get('guess') else {}
        if not (fields.get('category') or is_problem(fields['text'], local)) and fields.get('clarified', 0) < 2 or len(fields['text']) < 5:
            fields['clarified'] = fields.get('clarified', 0) + 1
            stage('clarify')
            return reply(t(lang, 'clarify'), keyboard([cancel_row]))
        if not fields.get('address'):
            stage('address')
            return reply(t(lang, 'askLandmark' if fields.get('address_tries') else 'askAddress'), keyboard([cancel_row]))
        if not fields.get('category'):
            nonce = stage('category')
            return reply(t(lang, 'askCategory'), category_keyboard(lang, nonce))
        submit()

    def submit():
        request_id = str(uuid.uuid4())
        chat_rate(store, key, True)
        if len(fields['text']) < 10:
            # «Нет воды» is clear but shorter than the stored minimum: prefix the generated title.
            fields['text'] = residents.title(fields['text'], fields['category']) + ': ' + fields['text']
        try:
            _, payload, _ = hooks['submit']({'request_id': request_id, 'access_code': access_code(config, request_id, key), 'text': fields['text'][:4000],
                                             'address': fields['address'][:200], 'district': '', 'category': fields['category']}, event['chat_id'])
        except ResidentError as error:
            if error.code != 'CAPACITY_REACHED':
                raise
            stage('address')
            return reply(t(lang, 'full'))
        store.put('telegram_owner', {'id': request_id, 'chat_key': key, 'created_at': current})
        bind(request_id)
        clear_draft()
        record = payload['request']
        address = t(lang, 'noAddress') if record['address'] == NO_ADDRESS else record['address']
        reply(t(lang, 'thanks') + '\n\n📄 ' + t(lang, 'lblNumber') + ': ' + record['request_number']
              + '\n📝 ' + t(lang, 'lblProblem') + ': ' + residents.title(record['text'], record['category'], LANGS.index(lang))
              + '\n📍 ' + t(lang, 'lblAddress') + ': ' + address + '\n🏷 ' + t(lang, 'lblCategory') + ': ' + t(lang, 'cat_' + record['category'])
              + '\n📌 ' + t(lang, 'lblStatus') + ': ' + status_text(lang, record['status']) + '\n\n' + t(lang, 'createdTail'), main_menu(lang))

    if command == '/stop':
        if draft and draft.get('request_id'):
            link = store.get('telegram_link', draft['request_id'])
            if link and link.get('token_hash') == draft.get('link_hash'):
                store.remove('telegram_link', draft['request_id'])
        forget_chat(store, key)
        reply(t(lang, 'stopped'))
    elif command == '/cancel' or action == 'cancel':
        clear_draft()
        reply(t(lang, 'cancelled'), main_menu(lang))
    elif command == '/start' and re.fullmatch(r'/start(?:@\w+)?\s+b_[a-f0-9]{48}', text):
        token_hash = sha(text.split()[1][2:])
        link = next((l for l in store.list('telegram_link') if l.get('token_hash') == token_hash and l['expires_at'] > current and not l.get('consumed_by')), None)
        if not link:
            reply(t(lang, 'invalidLink'))
        else:
            selected = language(link.get('language'))
            nonce = secrets.token_hex(8)
            save_draft(stage='bind', request_id=link['request_id'], link_hash=token_hash, nonce=nonce)
            reply('QP-' + link['request_id'].upper() + '\n' + t(selected, 'bind'),
                  keyboard([[button(t(selected, 'confirmBind'), 'bind:' + nonce)], [button(t(selected, 'cancel'), 'cancel')]]))
    elif command == '/start':
        reply(t(lang, 'welcome'), lang_keyboard())
        reply(t(lang, 'menu'), main_menu(lang))
    elif command == '/language':
        reply(t(lang, 'btnLang'), lang_keyboard())
    elif action.startswith('lang:') and action[5:] in LANGS:
        selected = action[5:]
        for binding in store.list('telegram_binding'):
            if binding.get('chat_key') == key:
                store.put('telegram_binding', {**binding, 'language': selected})
        reply(t(selected, 'menu'), main_menu(selected))
    elif command == '/help':
        reply(t(lang, 'help'), main_menu(lang))
    elif command == '/new':
        fields = {}
        proceed()
    elif action.startswith('cat:'):
        choice = action.rsplit(':', 1)[-1]
        if not (draft and draft.get('stage') == 'category' and action[4:].split(':')[0] == draft['nonce']) or choice not in CATEGORY_KEYS:
            reply(t(lang, 'expired'))
        else:
            fields['category'] = choice
            if fields.get('text'):
                proceed()
            else:
                stage('description')
                reply(t(lang, 'describe').replace('{}', t(lang, 'ex_' + choice)), keyboard([cancel_row]))
    elif action.startswith('bind:'):
        if not draft or draft.get('stage') != 'bind' or action[5:] != draft['nonce']:
            reply(t(lang, 'expired'))
        else:
            link = store.get('telegram_link', draft['request_id'])
            previous = store.get('telegram_binding', draft['request_id'])
            usable = link and link.get('token_hash') == draft['link_hash'] and link['expires_at'] > current and link.get('consumed_by') in (None, key)
            if usable or ((previous or {}).get('chat_key') == key and (previous or {}).get('last_token_hash') == draft['link_hash']):
                bind(draft['request_id'], last_token_hash=draft['link_hash'])
                store.remove('telegram_link', draft['request_id'])
                clear_draft()
                reply(t(lang, 'bound'), main_menu(lang))
            else:
                clear_draft()
                reply(t(lang, 'invalidLink'))
    elif action.startswith('subscribe:') and UUID.match(action[10:]):
        request_id = action[10:]
        if not owned(store, request_id, key):
            reply(t(lang, 'unavailable'))
        else:
            nonce = secrets.token_hex(8)
            save_draft(stage='subscribe', request_id=request_id, nonce=nonce)
            reply('QP-' + request_id.upper() + '\n' + t(lang, 'bind'),
                  keyboard([[button(t(lang, 'confirmBind'), 'subscribe-ok:' + nonce)], [button(t(lang, 'cancel'), 'cancel')]]))
    elif action.startswith('subscribe-ok:'):
        if not draft or draft.get('stage') != 'subscribe' or action[13:] != draft['nonce'] or not owned(store, draft['request_id'], key):
            reply(t(lang, 'expired'))
        else:
            bind(draft['request_id'])
            clear_draft()
            reply(t(lang, 'bound'))
    elif action.startswith('view:') or (command == '/status' and len(text.split()) > 1):
        request_id = (action[5:] if action else re.sub(r'^QP-', '', text.split()[1], flags=re.I)).lower()
        record = store.resident_get(request_id) if UUID.match(request_id) and owned(store, request_id, key) else None
        if not record:
            reply(t(lang, 'unavailable'))
        else:
            binding = store.get('telegram_binding', request_id)
            reply(request_card(lang, record), None if (binding or {}).get('chat_key') == key else keyboard([[button(t(lang, 'subscribe'), 'subscribe:' + request_id)]]))
    elif command in ('/my', '/status'):
        records = recent(store, key)
        reply(t(lang, 'my') if records else t(lang, 'empty'),
              keyboard([[button(r['request_number'][:11] + ' · ' + status_text(lang, r['status']) + ' · ' + r['address'][:20], 'view:' + r['id'])] for r in records])
              if records else main_menu(lang))
    elif not action and text and not command.startswith('/') and fields and draft.get('stage') == 'address':
        found = find_address(text)
        if found:
            fields['address'] = tidy_address(found)
            rest = text.replace(found, '').strip(' ,.;—-')
            if len(rest) >= 10:
                fields['text'] += '. ' + rest
        elif DONT_KNOW.search(text):
            # Never invent an address: after asking for a landmark once, the request goes in without one.
            fields['address_tries'] = fields.get('address_tries', 0) + 1
            if fields['address_tries'] >= 2:
                fields['address'] = NO_ADDRESS
        elif 3 <= len(text) <= 120 and looks_like_place(text):
            fields['address'] = text  # a landmark in the resident's own words
        else:
            # Not a place: it adds to the description, and the address question is asked again.
            take_description(text)
        proceed()
    elif not action and text and not command.startswith('/') and draft and draft.get('stage') in ('category', 'description', 'clarify'):
        if len(text) > 4000:
            reply(t(lang, 'text'))
        else:
            take_description(text)
            proceed()
    elif not action and text and not command.startswith('/') and len(text) <= 4000 and hooks.get('direct'):
        # Free text: a city problem starts the request dialog straight away; thanks and other messages are Direct (ТЗ 3.7).
        local = hooks['guess'](text) if hooks.get('guess') else {}
        problem = is_problem(text, local)
        if not problem and len(text) < 10:
            reply(t(lang, 'menu'), main_menu(lang))
        elif problem or not (local.get('kind') == 'thanks' or '?' in text):
            # A vague request for help («Помогите, пожалуйста») gets a clarifying question, not a silent Direct.
            fields = {}
            take_description(text)
            proceed()
        else:
            chat_rate(store, key, True)
            hooks['direct'](text, key, event.get('date'))
            reply(t(lang, 'direct'), main_menu(lang))
    else:
        reply(t(lang, 'expired') if action else t(lang, 'menu'), None if action else main_menu(lang))

    if command != '/stop' and (chat or (command != '/cancel' and action != 'cancel')):
        store.put('telegram_chat', {'id': key, 'language': selected, 'expires_at': current + 30 * DAY})
    if can_reply:
        for index, (message, markup) in enumerate(messages):
            enqueue(store, update_key + ':' + str(index), key, event['chat_id'], message, markup)
        if event['callback_id']:
            enqueue(store, update_key + ':answer', key, event['chat_id'], '', None, 'answerCallbackQuery', {'callback_query_id': event['callback_id']})
    store.put('telegram_update', {'id': update_key, 'chat_key': key, 'done': True, 'expires_at': current + DAY})


def webhook(store, update, provided_secret, hooks, demo=False):
    config = require_enabled(demo)
    if config['mode'] != 'webhook':
        fail(404, 'NOT_FOUND', 'Бот работает в режиме polling')
    if not hmac.compare_digest(provided_secret or '', config['secret']):
        fail(403, 'TELEGRAM_WEBHOOK_DENIED', 'Недопустимый webhook')
    return process_update(store, update, hooks, demo)


def get_updates(config, offset, wait=25):
    """Long-poll Telegram for new updates (polling mode); returns a list or raises ResidentError."""
    body = {'offset': offset, 'timeout': wait, 'allowed_updates': ['message', 'callback_query']}
    request = Request(config['api_base'] + '/bot' + config['token'] + '/getUpdates', json.dumps(body).encode(), {'Content-Type': 'application/json'})
    try:
        with urlopen(request, timeout=wait + 10) as response:
            data = json.loads(response.read(4 * 1024 * 1024))
    except Exception as exc:
        # The URL holds the token: never include the exception text.
        fail(503, 'TELEGRAM_UNAVAILABLE', f'Telegram недоступен ({getattr(exc, "code", "нет соединения")})')
    if not data.get('ok'):
        fail(503, 'TELEGRAM_UNAVAILABLE', 'Telegram отклонил getUpdates')
    return [u for u in data.get('result') or [] if isinstance(u, dict)]


def set_commands(config):
    """The «Menu» button next to the input field lists the main commands in the user's language."""
    names = {'new': 'btnNew', 'my': 'btnMy', 'language': 'btnLang', 'help': 'btnHelp'}
    ok = True
    for index, lang in enumerate(LANGS):
        body = {'commands': [{'command': c, 'description': WORDS[k][index].split(' ', 1)[1]} for c, k in names.items()],
                **({} if lang == 'ru' else {'language_code': lang})}
        request = Request(config['api_base'] + '/bot' + config['token'] + '/setMyCommands', json.dumps(body, ensure_ascii=False).encode(), {'Content-Type': 'application/json'})
        try:
            with urlopen(request, timeout=15) as response:
                ok = ok and json.loads(response.read(65536)).get('ok') is True
        except Exception:
            ok = False
    return ok


def drop_webhook(config):
    """A webhook left by an earlier deployment blocks getUpdates; remove it once at start."""
    request = Request(config['api_base'] + '/bot' + config['token'] + '/deleteWebhook', b'{}', {'Content-Type': 'application/json'})
    try:
        with urlopen(request, timeout=15) as response:
            return json.loads(response.read(65536)).get('ok') is True
    except Exception:
        return False


def process_update(store, update, hooks, demo=False):
    config = require_enabled(demo)
    event = incoming(update)
    if not event:
        return {'ok': True}
    command = event['text'].split()[0].split('@')[0].lower() if event['text'] else ''
    housekeeping = command in ('/stop', '/cancel') or event['action'] == 'cancel'
    can_reply = True
    key = owner_key(config, event['chat_id'])
    update_key = config['bot_id'] + ':' + str(update['update_id'])
    with LOCK:
        cleanup(store)
        previous = store.get('telegram_update', update_key)
        if previous and previous.get('chat_key') != key:
            fail(400, 'INVALID_REQUEST', 'Некорректное обновление')
        if not (previous or {}).get('done'):
            try:
                chat_rate(store, key)
            except ResidentError:
                if not housekeeping:
                    raise
                can_reply = False
            outbox_full = len(store.list('telegram_outbox')) > MAX_OUTBOX - 5
            new_chat = not store.get('telegram_chat', key) and len(store.list('telegram_chat')) >= MAX_CHATS
            if not housekeeping and (new_chat or outbox_full or (not previous and len(store.list('telegram_update')) >= MAX_UPDATES)):
                fail(503, 'TELEGRAM_BUSY', 'Повторите позже')
            if housekeeping and outbox_full:
                can_reply = False
            if not previous:
                store.put('telegram_update', {'id': update_key, 'chat_key': key, 'done': False, 'expires_at': time.time() + DAY})
            plan_update(store, config, event, key, update_key, hooks, can_reply)
    flush(store, demo, key)
    if any(j['id'].startswith(update_key + ':') and j['attempts'] < 6 for j in store.list('telegram_outbox')):
        fail(503, 'TELEGRAM_DELIVERY_PENDING', 'Ответ сохранён для повторной отправки')
    complete = store.get('telegram_update', update_key) or {}
    return {'ok': True, **({'delivery': 'omitted'} if not can_reply else {'delivery': 'failed'} if complete.get('delivery_failed') else {})}
