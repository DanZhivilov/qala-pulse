"""Online resident intake: anonymous submission with a private receipt code.

Behaviour mirrors cloud/residents.mjs so that dist/resident.js works unchanged:
the browser generates a UUID request ID and a 256-bit access code; only the
SHA-256 of the code is stored, and wrong numbers and wrong codes look the same.
"""
from __future__ import annotations
import hashlib
import hmac
import json
import re
from datetime import datetime, timezone

BODY_LIMIT = 16 * 1024
CAPACITY = 5000
STATUSES = ['new', 'assigned', 'in_progress', 'resolved', 'closed']
UUID = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$', re.I)
CODE = re.compile(r'^[0-9a-f]{64}$', re.I)
# (limit, window seconds) per client network address.
LIMITS = {'submit': (10, 3600), 'track': (60, 900), 'telegram-link': (60, 900)}
# Category chosen by the resident (bot buttons; the web form may send the same keys) → responsible department.
# 'other' leaves the choice to the classifier.
CATEGORIES = {'water': 'utilities', 'heating': 'utilities', 'electricity': 'utilities', 'gas': 'utilities', 'elevator': 'utilities',
              'waste': 'utilities', 'lighting': 'improvement', 'yard': 'improvement', 'roads': 'transport', 'education': 'education',
              'health': 'health', 'ecology': 'ecology', 'safety': 'safety', 'social': 'social', 'other': None}

# Short problem title in RU/KK/EN: the first rule of the request's category whose markers occur in the text
# (an empty marker list is the category default). Without a category every rule with markers is tried.
TITLES = [
    ('water', ['канализ', 'кәріз', 'sewage'], ('Проблема с канализацией', 'Кәріз ақаулығы', 'Sewage problem')),
    ('water', ['протеч', 'течет', 'течёт', 'прорыв', 'затоп', 'ағып'], ('Протечка или прорыв трубы', 'Құбыр ағып тұр немесе жарылған', 'Leak or burst pipe')),
    ('water', ['горяч', 'ыстық су'], ('Нет горячей воды', 'Ыстық су жоқ', 'No hot water')),
    ('water', ['ржав', 'грязн', 'мутн', 'лас су'], ('Плохое качество воды', 'Су сапасы нашар', 'Poor water quality')),
    ('water', ['вод', 'су жоқ', 'water'], ('Нет водоснабжения', 'Сумен жабдықтау жоқ', 'No water supply')),
    ('water', [], ('Проблема с водоснабжением', 'Сумен жабдықтау мәселесі', 'Water supply problem')),
    ('heating', [], ('Нет отопления или холодные батареи', 'Жылу жоқ немесе батареялар суық', 'No heating or cold radiators')),
    ('electricity', ['газ', 'gas'], ('Проблема с газоснабжением', 'Газбен жабдықтау мәселесі', 'Gas supply problem')),
    ('electricity', [], ('Нет электроснабжения', 'Электр жоқ', 'No electricity')),
    ('elevator', ['лифт', 'lift', 'elevator'], ('Не работает лифт', 'Лифт істемейді', 'Lift out of order')),
    ('elevator', [], ('Проблема в подъезде', 'Кіреберістегі мәселе', 'Problem in the entrance')),
    ('waste', [], ('Не вывозят мусор', 'Қоқыс шығарылмайды', 'Rubbish not collected')),
    ('lighting', [], ('Не работает уличное освещение', 'Көше жарығы істемейді', 'Street lighting not working')),
    ('yard', ['качел', 'площадк', 'әткеншек', 'алаң', 'swing', 'playground'], ('Неисправна детская площадка', 'Балалар алаңы ақаулы', 'Playground damaged')),
    ('yard', ['снег', 'гололед', 'гололёд', 'қар', 'snow', 'ice'], ('Не убран снег или гололёд', 'Қар тазаланбаған немесе көктайғақ', 'Snow or ice not cleared')),
    ('yard', ['тротуар', 'sidewalk'], ('Повреждён тротуар', 'Тротуар бүлінген', 'Damaged sidewalk')),
    ('yard', [], ('Проблема с благоустройством двора', 'Ауланы абаттандыру мәселесі', 'Yard maintenance problem')),
    ('roads', ['светофор', 'бағдаршам', 'traffic light'], ('Не работает светофор', 'Бағдаршам істемейді', 'Traffic light not working')),
    ('roads', ['яма', 'ямы', 'асфальт', 'шұңқыр', 'pothole'], ('Яма на дороге', 'Жолдағы шұңқыр', 'Pothole on the road')),
    ('roads', ['автобус', 'маршрут', 'остановк', 'аялдама', 'bus'], ('Проблема с общественным транспортом', 'Қоғамдық көлік мәселесі', 'Public transport problem')),
    ('roads', ['переход', 'өтпе', 'crossing'], ('Нужен пешеходный переход', 'Жаяу жүргіншілер өтпесі қажет', 'Pedestrian crossing needed')),
    ('roads', [], ('Проблема с дорогой', 'Жол мәселесі', 'Road problem')),
    ('education', [], ('Вопрос по школе или детскому саду', 'Мектеп немесе балабақша бойынша мәселе', 'School or kindergarten issue')),
    ('health', [], ('Проблема с медицинской помощью', 'Медициналық көмек мәселесі', 'Healthcare problem')),
    ('ecology', ['шум', 'шу', 'noise'], ('Шум', 'Шу', 'Noise')),
    ('ecology', ['свалк', 'stump', 'dump'], ('Несанкционированная свалка', 'Рұқсатсыз қоқыс үйіндісі', 'Illegal dump')),
    ('ecology', ['дым', 'выброс', 'воздух', 'түтін', 'ауа', 'smoke'], ('Загрязнение воздуха', 'Ауаның ластануы', 'Air pollution')),
    ('ecology', [], ('Экологическая проблема', 'Экологиялық мәселе', 'Environmental problem')),
    ('safety', ['собак', 'бродяч', 'иттер', 'dog'], ('Бродячие собаки', 'Қаңғыбас иттер', 'Stray dogs')),
    ('safety', [], ('Нарушение общественного порядка', 'Қоғамдық тәртіп бұзушылық', 'Public order problem')),
    ('social', [], ('Вопрос социальной помощи', 'Әлеуметтік көмек мәселесі', 'Social support question')),
]
DEFAULT_TITLE = ('Обращение жителя', 'Тұрғын өтініші', 'Resident request')


def title(text, category=None, index=0):
    """index: 0 — RU (stored for staff), 1 — KK, 2 — EN."""
    value = ' ' + str(text or '').lower().replace('ё', 'е') + ' '
    for key, markers, names in TITLES:
        if (key == category and (not markers or any(m in value for m in markers))) or (category in (None, 'other') and markers and any(m in value for m in markers)):
            return names[index]
    return DEFAULT_TITLE[index]


def is_public_path(path):
    return path in ('/api/resident/submit', '/api/resident/track')


def is_admin_path(path):
    return path == '/api/resident-admin' or path.startswith('/api/resident-admin/')


class ResidentError(Exception):
    def __init__(self, status, code, message):
        super().__init__(message)
        self.status, self.code = status, code


def invalid(message):
    return ResidentError(400, 'INVALID_REQUEST', message)


def denied():
    return ResidentError(403, 'ACCESS_DENIED', 'Номер обращения или код доступа неверен')


def now():
    return datetime.now(timezone.utc).isoformat()


def sha(text):
    return hashlib.sha256(text.encode()).hexdigest()


def read_body(headers, stream, limit=BODY_LIMIT):
    declared = headers.get('Content-Length', '0')
    if not re.fullmatch(r'[0-9]+', declared) or int(declared) > limit:
        raise ResidentError(413, 'BODY_TOO_LARGE', 'Запрос превышает %d КБ' % (limit // 1024))
    if not re.match(r'^application/json(?:\s*;|$)', headers.get('Content-Type', ''), re.I):
        raise ResidentError(415, 'INVALID_CONTENT_TYPE', 'Требуется application/json')
    try:
        body = json.loads(stream.read(int(declared)).decode('utf-8'))
    except (ValueError, UnicodeError):
        raise ResidentError(400, 'INVALID_JSON', 'Некорректный JSON') from None
    if not isinstance(body, dict):
        raise invalid('Ожидается JSON-объект')
    return body


def rate_limit(store, operation, network, current):
    limit, window = LIMITS[operation]
    if not store.rate_hit('resident-' + operation + ':' + sha(str(network)), limit, window, current):
        raise ResidentError(429, 'RATE_LIMITED', 'Слишком много запросов. Повторите позже')


def identity(body, tracking=False):
    request_id = body.get('request_id')
    if not isinstance(request_id, str):
        raise invalid('Укажите номер обращения')
    request_id = request_id.strip()
    if tracking:
        request_id = re.sub(r'^QP-', '', request_id, flags=re.I)
    if not UUID.match(request_id):
        raise invalid('Некорректный номер обращения')
    code = body.get('access_code')
    if not isinstance(code, str) or not CODE.match(code):
        raise denied()
    return request_id.lower(), code.lower()


def field(value, minimum, maximum, label):
    if not isinstance(value, str):
        raise invalid(label)
    clean = value.strip()
    if not minimum <= len(clean) <= maximum:
        raise invalid(label)
    return clean


def access_hash(request_id, code):
    return sha('resident-access|' + request_id + '|' + code)


def projection(record, admin=False):
    keys = ('request_number', 'title', 'text', 'address', 'district', 'category', 'status', 'public_response', 'department_id',
            'created_at', 'updated_at', 'assigned_at', 'resolved_at', 'closed_at')
    out = {'id': record['id'], 'request_id': record['id'], **{k: record.get(k) for k in keys}}
    if admin:
        out['_revision'] = record['_revision']
        out['channel'] = record.get('channel', 'web')
        out['item_id'] = record.get('item_id')
        for key in ('telegram_user_id', 'sentiment', 'sentiment_score', 'urgency'):
            out[key] = record.get(key)
    return out


def authenticated(store, request_id, code):
    record = store.resident_get(request_id)
    # Always compare a fixed-size hash; absent records and wrong codes get the same answer.
    if not hmac.compare_digest((record or {}).get('access_code_hash', '0' * 64), access_hash(request_id, code)) or not record:
        raise denied()
    return record


def submit(store, body, channel='web'):
    """Returns (status, payload, created_record_or_None)."""
    request_id, code = identity(body)
    payload = {'text': field(body.get('text'), 10, 4000, 'Опишите проблему: от 10 до 4000 символов'),
               'address': field(body.get('address'), 3, 200, 'Укажите адрес: от 3 до 200 символов'),
               'district': field(body.get('district') if body.get('district') is not None else '', 0, 80, 'Район: до 80 символов')}
    if body.get('category') is not None:
        if body['category'] not in CATEGORIES:
            raise invalid('Неизвестная категория')
        payload['category'] = body['category']
    code_hash = access_hash(request_id, code)
    payload_hash = sha(json.dumps(payload, ensure_ascii=False, separators=(',', ':')))

    def retry(record):
        if not hmac.compare_digest(record['access_code_hash'], code_hash):
            raise denied()
        if not hmac.compare_digest(record['submission_hash'], payload_hash):
            raise ResidentError(409, 'REQUEST_CONFLICT', 'Номер уже использован для другого обращения')
        return 200, {'request': projection(record), 'duplicate': True}, None

    previous = store.resident_get(request_id)
    if previous:
        return retry(previous)
    at = now()
    record = {'id': request_id, 'request_number': 'QP-' + request_id.upper(), **payload, 'title': title(payload['text'], payload.get('category')), 'status': 'new', 'public_response': '',
              'department_id': None, 'created_at': at, 'updated_at': at, 'assigned_at': None, 'resolved_at': None, 'closed_at': None,
              'access_code_hash': code_hash, 'submission_hash': payload_hash, 'channel': channel, 'item_id': None}
    if not store.resident_insert(record, CAPACITY):
        concurrent = store.resident_get(request_id)
        if concurrent:
            return retry(concurrent)
        raise ResidentError(503, 'CAPACITY_REACHED', 'Приём обращений временно приостановлен: достигнут предел базы')
    saved = store.resident_get(request_id)
    return 201, {'request': projection(saved), 'duplicate': False}, saved


def track(store, body):
    request_id, code = identity(body, True)
    return {'request': projection(authenticated(store, request_id, code))}


def admin_list(store, query):
    status = query.get('status', '')
    q = query.get('q', '').strip().lower()
    if (status and status not in STATUSES) or len(q) > 200:
        raise invalid('Некорректные фильтры')
    rows = [r for r in store.resident_all() if (not status or r['status'] == status) and
            (not q or q in ' '.join([r['text'], r['address'], r.get('district', ''), r['request_number']]).lower())]
    return {'requests': [projection(r, True) for r in rows[:100]], 'total': len(rows), 'limit': 100}


def admin_get(store, request_id):
    record = store.resident_get(request_id.lower()) if UUID.match(request_id) else None
    if not record:
        raise ResidentError(404, 'NOT_FOUND', 'Обращение не найдено')
    return record


def admin_patch(store, request_id, body, department_exists):
    """Returns (saved_record, notify_resident)."""
    record = admin_get(store, request_id)
    revision = body.get('_revision')
    if not isinstance(revision, int) or isinstance(revision, bool) or revision < 0:
        raise ResidentError(400, 'REVISION_REQUIRED', 'Для сохранения нужна версия обращения')
    if revision != record['_revision']:
        raise ResidentError(409, 'REVISION_CONFLICT', 'Обращение изменено. Обновите данные')
    patch = {}
    if 'status' in body:
        previous = STATUSES.index(record['status'])
        nxt = STATUSES.index(body['status']) if body['status'] in STATUSES else -1
        if nxt < 0 or nxt < previous or nxt > previous + 1:
            raise ResidentError(400, 'INVALID_STATUS', 'Статусы меняются последовательно')
        patch['status'] = body['status']
    if 'public_response' in body:
        patch['public_response'] = field(body['public_response'], 0, 3000, 'Ответ жителю: до 3000 символов')
    if 'department_id' in body:
        dep = body['department_id']
        if dep is not None and (not isinstance(dep, str) or not department_exists(dep)):
            raise ResidentError(400, 'DEPARTMENT_NOT_FOUND', 'Неизвестное подразделение')
        patch['department_id'] = dep
    if not patch:
        raise invalid('Нет поддерживаемых изменений')
    if patch.get('status', record['status']) in ('resolved', 'closed') and not patch.get('public_response', record['public_response']).strip():
        raise ResidentError(400, 'RESPONSE_REQUIRED', 'Добавьте ответ жителю перед завершением обращения')
    notify = ('status' in patch and patch['status'] != record['status']) or \
             ('public_response' in patch and patch['public_response'] != record['public_response'])
    at = now()
    record.update(patch, updated_at=at)
    for status, stamp in (('assigned', 'assigned_at'), ('resolved', 'resolved_at'), ('closed', 'closed_at')):
        if record['status'] == status and not record.get(stamp):
            record[stamp] = at
    if not store.resident_update(record, revision):
        raise ResidentError(409, 'REVISION_CONFLICT', 'Обращение изменено. Обновите данные')
    return store.resident_get(record['id']), notify
