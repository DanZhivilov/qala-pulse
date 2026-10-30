"""Private self-profile fields, independent of authentication and the staff directory."""
from __future__ import annotations
import base64
import binascii
import json
import re

BODY_LIMIT = 72 * 1024
AVATAR_BYTE_LIMIT = 48 * 1024
KIND = 'user_profile'
FIELDS = {'display_name', 'phone', 'avatar_data_url', '_revision', '_owner_id'}
JS_WHITESPACE = '\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff'


class ProfileError(Exception):
    def __init__(self, status, code, message):
        super().__init__(message)
        self.status, self.code = status, code


def invalid_avatar():
    return ProfileError(400, 'PROFILE_AVATAR_INVALID', 'Фото профиля: только JPEG или PNG до 48 КБ и 256 × 256 пикселей')


def conflict():
    return ProfileError(409, 'PROFILE_REVISION_CONFLICT', 'Профиль изменён. Обновите данные')


def dimensions(width, height):
    return 0 < width <= 256 and 0 < height <= 256


def png(data):
    if len(data) < 45 or data[:8] != b'\x89PNG\r\n\x1a\n':
        return False
    position, header, image_data = 8, False, False
    while position + 12 <= len(data):
        size = int.from_bytes(data[position:position + 4], 'big')
        kind = data[position + 4:position + 8]
        end = position + 12 + size
        if end > len(data) or not re.fullmatch(b'[A-Za-z]{4}', kind):
            return False
        if not header:
            if kind != b'IHDR' or size != 13 or not dimensions(int.from_bytes(data[position + 8:position + 12], 'big'), int.from_bytes(data[position + 12:position + 16], 'big')):
                return False
            depth, color = data[position + 16], data[position + 17]
            if depth not in {0: (1, 2, 4, 8, 16), 2: (8, 16), 3: (1, 2, 4, 8), 4: (8, 16), 6: (8, 16)}.get(color, ()) or data[position + 18] != 0 or data[position + 19] != 0 or data[position + 20] > 1:
                return False
            header = True
        elif kind == b'IHDR':
            return False
        if kind == b'IDAT' and size > 0:
            image_data = True
        if kind == b'IEND':
            return size == 0 and image_data and end == len(data)
        position = end
    return False


def jpeg(data):
    if len(data) < 4 or data[:2] != b'\xff\xd8':
        return False
    position, frame, scan = 2, False, False
    while position < len(data):
        if data[position] != 255:
            return False
        position += 1
        while position < len(data) and data[position] == 255:
            position += 1
        if position >= len(data):
            return False
        marker = data[position]
        position += 1
        if marker == 217:
            return frame and scan and position == len(data)
        if marker in (0, 216) or 208 <= marker <= 215 or position + 2 > len(data):
            return False
        size = int.from_bytes(data[position:position + 2], 'big')
        end = position + size
        if size < 2 or end > len(data):
            return False
        if 192 <= marker <= 207 and marker not in (196, 200, 204):
            if size < 11 or not dimensions(int.from_bytes(data[position + 5:position + 7], 'big'), int.from_bytes(data[position + 3:position + 5], 'big')):
                return False
            components = data[position + 7]
            if components not in (1, 3, 4) or size != 8 + 3 * components or data[position + 2] != 8:
                return False
            frame = True
        position = end
        if marker == 218:
            if not frame or size < 6:
                return False
            scan = True
            while position < len(data):
                if data[position] != 255:
                    position += 1
                    continue
                next_byte = data[position + 1] if position + 1 < len(data) else None
                if next_byte == 0 or next_byte is not None and 208 <= next_byte <= 215:
                    position += 2
                    continue
                break
    return False


def validate_avatar(value):
    if value == '':
        return ''
    if not isinstance(value, str) or len(value) > AVATAR_BYTE_LIMIT * 4 // 3 + 32:
        raise invalid_avatar()
    match = re.fullmatch(r'data:image/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})', value)
    if not match or len(match[2]) % 4:
        raise invalid_avatar()
    try:
        data = base64.b64decode(match[2], validate=True)
        if base64.b64encode(data).decode('ascii') != match[2]:
            raise ValueError()
    except (ValueError, binascii.Error):
        raise invalid_avatar()
    if len(data) > AVATAR_BYTE_LIMIT or not (png(data) if match[1] == 'png' else jpeg(data)):
        raise invalid_avatar()
    return value


def validate_patch(body):
    if not isinstance(body, dict) or set(body) - FIELDS:
        raise ProfileError(400, 'PROFILE_INVALID_FIELDS', 'Профиль содержит неподдерживаемые поля')
    if type(body.get('_revision')) is not int or not 0 <= body['_revision'] <= 9007199254740991:
        raise ProfileError(400, 'PROFILE_REVISION_REQUIRED', 'Для сохранения нужна версия профиля')
    patch = {}
    if 'display_name' in body:
        name = body['display_name'].strip(JS_WHITESPACE) if isinstance(body['display_name'], str) else ''
        if not name or len(name) > 100 or re.search(r'[\x00-\x1f\x7f-\x9f\ud800-\udfff]', name):
            raise ProfileError(400, 'PROFILE_NAME_INVALID', 'Имя профиля: от 1 до 100 символов')
        patch['display_name'] = name
    if 'phone' in body:
        value = body['phone']
        if not isinstance(value, str) or len(value) > 100:
            raise ProfileError(400, 'PROFILE_PHONE_INVALID', 'Телефон: укажите международный номер с + и 8–15 цифрами')
        phone = value.translate(str.maketrans('', '', JS_WHITESPACE + '().-'))
        if phone and not re.fullmatch(r'\+[1-9][0-9]{7,14}', phone):
            raise ProfileError(400, 'PROFILE_PHONE_INVALID', 'Телефон: укажите международный номер с + и 8–15 цифрами')
        patch['phone'] = phone
    if 'avatar_data_url' in body:
        patch['avatar_data_url'] = validate_avatar(body['avatar_data_url'])
    if not patch:
        raise ProfileError(400, 'PROFILE_NO_CHANGES', 'Нет поддерживаемых изменений профиля')
    return patch


def present(record, user):
    record = record or {}
    return {'display_name': record.get('display_name', user.get('name', user.get('username', ''))),
            'phone': record.get('phone', ''), 'avatar_data_url': record.get('avatar_data_url', ''), '_revision': record.get('_revision', 0), '_owner_id': str(user['id'])}


def own_profile(store, user):
    return present(store.get(KIND, user['id']), user)


def update_profile(store, user, body):
    if not isinstance(body, dict) or not isinstance(body.get('_owner_id'), str) or body['_owner_id'] != str(user['id']):
        raise ProfileError(409, 'PROFILE_OWNER_CHANGED', 'Учётная запись изменилась. Откройте профиль заново')
    patch = validate_patch(body)
    previous = store.get(KIND, user['id'])
    if body['_revision'] != (previous or {}).get('_revision', 0):
        raise conflict()
    value = {**present(previous, user), **patch}
    value.pop('_owner_id')
    saved = store.compare_and_put_profile(user['id'], value, body['_revision'])
    if saved is None:
        raise conflict()
    return present(saved, user)


def read_body(headers, stream):
    declared = headers.get('Content-Length', '0')
    if not re.fullmatch(r'[0-9]+', declared) or int(declared) > BODY_LIMIT:
        raise ProfileError(413, 'PROFILE_BODY_TOO_LARGE', 'Профиль превышает допустимый размер запроса')
    if not re.match(r'^application/json(?:\s*;|$)', headers.get('Content-Type', ''), re.I):
        raise ProfileError(415, 'INVALID_CONTENT_TYPE', 'Требуется application/json')
    def reject_constant(_):
        raise ValueError()
    try:
        return json.loads(stream.read(int(declared)).decode('utf-8'), parse_constant=reject_constant)
    except (ValueError, UnicodeError):
        raise ProfileError(400, 'INVALID_JSON', 'Некорректный JSON')
