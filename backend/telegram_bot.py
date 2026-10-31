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
            text = record['request_number'] + '\n' + status_text(binding.get('language'), record['status']) + '\n' + t(binding.get('language'), 'changed')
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
    command = text.split()[0].split('@')[0].lower() if text else ''

    if command == '/stop':
        if draft and draft.get('request_id'):
            link = store.get('telegram_link', draft['request_id'])
            if link and link.get('token_hash') == draft.get('link_hash'):
                store.remove('telegram_link', draft['request_id'])
        forget_chat(store, key)
        reply(t(lang, 'stopped'))
    elif command == '/cancel' or action == 'cancel':
        clear_draft()
        reply(t(lang, 'cancelled'))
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
    elif command in ('/start', '/language'):
        reply(t(lang, 'welcome'), lang_keyboard())
        reply(t(lang, 'menu'))
    elif action.startswith('lang:') and action[5:] in LANGS:
        selected = action[5:]
        for binding in store.list('telegram_binding'):
            if binding.get('chat_key') == key:
                store.put('telegram_binding', {**binding, 'language': selected})
        reply(t(selected, 'menu'))
    elif command == '/help':
        reply(t(lang, 'welcome'))
        reply(t(lang, 'menu'))
    elif command == '/new':
        nonce = secrets.token_hex(8)
        save_draft(stage='consent', nonce=nonce)
        reply(t(lang, 'consent'), keyboard([[button(t(lang, 'agree'), 'consent:' + nonce)], [button(t(lang, 'cancel'), 'cancel')]]))
    elif action.startswith('consent:'):
        if not draft or draft.get('stage') != 'consent' or action[8:] != draft['nonce']:
            reply(t(lang, 'expired'))
        else:
            save_draft(stage='address')
            reply(t(lang, 'address'))
    elif action.startswith('send:'):
        if not draft or draft.get('stage') != 'confirm' or action[5:] != draft['nonce']:
            reply(t(lang, 'expired'))
        else:
            if not store.resident_get(draft['request_id']):
                chat_rate(store, key, True)
            try:
                _, payload, _ = hooks['submit']({'request_id': draft['request_id'], 'access_code': access_code(config, draft['request_id'], key),
                                                 'text': draft['text'], 'address': draft['address'], 'district': ''})
                if not store.get('telegram_owner', draft['request_id']):
                    store.put('telegram_owner', {'id': draft['request_id'], 'chat_key': key, 'created_at': current})
                bind(draft['request_id'])
                clear_draft()
                reply(payload['request']['request_number'] + '\n' + t(lang, 'created'))
            except ResidentError as error:
                if error.code != 'CAPACITY_REACHED':
                    raise
                reply(t(lang, 'full'))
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
                reply(t(lang, 'bound'))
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
            reply(record['request_number'] + '\n' + status_text(lang, record['status']) + '\n\n' + t(lang, 'response') + '\n' + (record.get('public_response') or t(lang, 'none')),
                  None if (binding or {}).get('chat_key') == key else keyboard([[button(t(lang, 'subscribe'), 'subscribe:' + request_id)]]))
    elif command in ('/my', '/status'):
        records = recent(store, key)
        reply(t(lang, 'my') if records else t(lang, 'empty'),
              keyboard([[button(r['request_number'] + ' · ' + status_text(lang, r['status']), 'view:' + r['id'])] for r in records]) if records else None)
    elif not action and not command.startswith('/') and draft and draft.get('stage') == 'address':
        if not 3 <= len(text) <= 200:
            reply(t(lang, 'address'))
        else:
            save_draft(stage='description', address=text)
            reply(t(lang, 'text'))
    elif not action and not command.startswith('/') and draft and draft.get('stage') == 'description':
        if not 10 <= len(text) <= 4000:
            reply(t(lang, 'text'))
        else:
            nonce = secrets.token_hex(8)
            save_draft(stage='confirm', address=draft['address'], text=text, request_id=str(uuid.uuid4()), nonce=nonce)
            reply(t(lang, 'review') + '\n\n' + draft['address'] + '\n' + text[:3500],
                  keyboard([[button(t(lang, 'send'), 'send:' + nonce)], [button(t(lang, 'cancel'), 'cancel')]]))
    elif not action and text and not command.startswith('/') and 10 <= len(text) <= 4000 and hooks.get('direct'):
        # A plain message to the official bot is a Direct request (ТЗ 3.7): it enters the private pipeline.
        chat_rate(store, key, True)
        hooks['direct'](text, key, event.get('date'))
        reply(t(lang, 'direct'))
    else:
        reply(t(lang, 'expired') if action else t(lang, 'menu'))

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
