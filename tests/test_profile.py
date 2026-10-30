"""Private profile parity: validation, atomic storage and authenticated local HTTP endpoints."""
import base64
import concurrent.futures
import http.cookiejar
import io
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
import uuid
import zlib

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from backend import profile
from backend.storage import Store
from cryptography.fernet import Fernet

IMAGES = json.loads((ROOT / 'tests' / 'profile-fixtures.json').read_text(encoding='utf-8'))
TEST_ROOT = ROOT / 'test-results'
TEST_ROOT.mkdir(exist_ok=True)


def temporary():
    temp = tempfile.TemporaryDirectory(prefix='qala-profile-', dir=TEST_ROOT)
    assert Path(temp.name).resolve().is_relative_to(TEST_ROOT.resolve())
    return temp


def padded_png(target):
    original = base64.b64decode(IMAGES['png'].split(',')[1])
    content = b'test\0' + b'a' * (target - len(original) - 12 - 5)
    chunk = len(content).to_bytes(4, 'big') + b'tEXt' + content
    chunk += zlib.crc32(chunk[4:]).to_bytes(4, 'big')
    return 'data:image/png;base64,' + base64.b64encode(original[:-12] + chunk + original[-12:]).decode('ascii')


class ProfileUnitTests(unittest.TestCase):
    def setUp(self):
        self.temp = temporary()
        self.addCleanup(self.temp.cleanup)
        self.key = Fernet.generate_key()
        self.store = Store(Path(self.temp.name) / 'profile.sqlite', self.key)
        self.user = {'id': 7, 'name': 'Directory name', 'username': 'original', 'role': 'viewer'}

    def patch(self, **changes):
        current = profile.own_profile(self.store, self.user)
        return profile.update_profile(self.store, self.user, {'_owner_id': current['_owner_id'], '_revision': current['_revision'], **changes})

    def assert_error(self, code, fn):
        with self.assertRaises(profile.ProfileError) as caught:
            fn()
        self.assertEqual(caught.exception.code, code)
        return caught.exception

    def test_defaults_numeric_owner_and_private_field_storage(self):
        self.store.put('user', self.user)
        self.assertEqual(profile.own_profile(self.store, self.user), {'display_name': 'Directory name', 'phone': '', 'avatar_data_url': '', '_revision': 0, '_owner_id': '7'})
        self.assertIsNone(self.store.get('user_profile', 7))
        saved = self.patch(display_name='  Өз атым  ', phone='+7 (777) 123-45-67', avatar_data_url=IMAGES['jpeg'])
        self.assertEqual(saved, {'display_name': 'Өз атым', 'phone': '+77771234567', 'avatar_data_url': IMAGES['jpeg'], '_revision': 1, '_owner_id': '7'})
        self.assertEqual(self.store.get('user', 7), self.user)
        self.assertNotIn('_owner_id', self.store.get('user_profile', 7))
        reopened = Store(self.store.path, self.key)
        self.assertEqual(profile.own_profile(reopened, self.user), saved)
        cleared = self.patch(phone='', avatar_data_url='')
        self.assertEqual(cleared['_revision'], 2)
        self.assertEqual(cleared['phone'], '')
        self.assertEqual(cleared['avatar_data_url'], '')
        self.assertEqual(cleared['display_name'], 'Өз атым')

    def test_owner_precondition_cannot_select_a_different_profile(self):
        for owner in [None, 7, '8', '']:
            error = self.assert_error('PROFILE_OWNER_CHANGED', lambda: profile.update_profile(self.store, self.user, {'_revision': 0, '_owner_id': owner, 'phone': '+77771234567'}))
            self.assertEqual(error.status, 409)
        self.assertEqual(self.store.list('user_profile'), [])

    def test_atomic_first_and_existing_compare_and_save_across_store_instances(self):
        other = Store(self.store.path, self.key)
        for revision in [0, 1]:
            def save(pair):
                store, name = pair
                try:
                    return profile.update_profile(store, self.user, {'_revision': revision, '_owner_id': '7', 'display_name': name})['_revision']
                except profile.ProfileError as error:
                    return error.status
            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
                results = list(pool.map(save, [(self.store, 'First'), (other, 'Second')]))
            self.assertCountEqual(results, [revision + 1, 409])
            self.assertEqual(profile.own_profile(self.store, self.user)['_revision'], revision + 1)
        self.assertEqual(len(self.store.list('user_profile')), 1)

    def test_validation_rejects_privileged_fields_and_bad_values_without_storage(self):
        metadata = {'_revision': 0, '_owner_id': '7'}
        for forbidden in ['id', 'user_id', 'role', 'permissions', 'username', 'password', 'enabled', 'phone_verified']:
            self.assert_error('PROFILE_INVALID_FIELDS', lambda: profile.update_profile(self.store, self.user, {**metadata, 'display_name': 'Name', forbidden: 'forged'}))
        for revision in [None, -1, 1.5, True, '0', 9007199254740992]:
            self.assert_error('PROFILE_REVISION_REQUIRED', lambda: profile.update_profile(self.store, self.user, {**metadata, '_revision': revision, 'phone': ''}))
        for name in ['', '  ', 'a' * 101, '🙂' * 101, 'A\nB', '\ud800', None, 42]:
            self.assert_error('PROFILE_NAME_INVALID', lambda: profile.update_profile(self.store, self.user, {**metadata, 'display_name': name}))
        for phone in ['87771234567', '+012345678', '+1234567', '+1234567890123456', '+7abc7771234567', '+٧٧٧٧١٢٣٤٥٦٧', None, 77]:
            self.assert_error('PROFILE_PHONE_INVALID', lambda: profile.update_profile(self.store, self.user, {**metadata, 'phone': phone}))
        self.assertEqual(profile.validate_patch({'_revision': 0, 'display_name': '🙂' * 100})['display_name'], '🙂' * 100)
        for phone in ['+12345678', '+123456789012345', '+7\u00a0(777) 123-45-67', '+7\ufeff(777) 123-45-67']:
            self.assertTrue(profile.validate_patch({'_revision': 0, 'phone': phone})['phone'].startswith('+'))
        self.assert_error('PROFILE_NO_CHANGES', lambda: profile.update_profile(self.store, self.user, metadata))
        self.assertEqual(self.store.list('user_profile'), [])

    def test_avatar_formats_dimensions_bytes_and_structure_match_cloud(self):
        for image in [IMAGES['png'], IMAGES['jpeg'], IMAGES['boundary_png'], '']:
            self.assertEqual(profile.validate_avatar(image), image)
        invalid = ['https://example.org/avatar.jpg', 'data:image/svg+xml;base64,PHN2Zy8+', IMAGES['png'].replace('image/png', 'image/jpeg'), IMAGES['jpeg'].replace('image/jpeg', 'image/png'), IMAGES['wide_png'], IMAGES['tall_jpeg'], IMAGES['png'] + 'AA', IMAGES['jpeg'][:-4], 'data:image/png;base64,AAAA====', None, {}]
        png = base64.b64decode(IMAGES['png'].split(',')[1])
        for data in [png + b'<script>', png[:33] + png[-12:]]:
            invalid.append('data:image/png;base64,' + base64.b64encode(data).decode('ascii'))
        for value in invalid:
            self.assert_error('PROFILE_AVATAR_INVALID', lambda: profile.validate_avatar(value))
        maximum = padded_png(profile.AVATAR_BYTE_LIMIT)
        self.assertEqual(profile.validate_avatar(maximum), maximum)
        self.assert_error('PROFILE_AVATAR_INVALID', lambda: profile.validate_avatar(padded_png(profile.AVATAR_BYTE_LIMIT + 1)))

    def test_body_reader_rejects_oversized_non_json_invalid_utf8_and_constants(self):
        class Unread:
            def read(self, *_):
                raise AssertionError('Oversized body was read')
        self.assert_error('PROFILE_BODY_TOO_LARGE', lambda: profile.read_body({'Content-Length': str(profile.BODY_LIMIT + 1)}, Unread()))
        self.assert_error('PROFILE_BODY_TOO_LARGE', lambda: profile.read_body({'Content-Length': '-1'}, Unread()))
        self.assert_error('INVALID_CONTENT_TYPE', lambda: profile.read_body({'Content-Length': '2', 'Content-Type': 'text/plain'}, io.BytesIO(b'{}')))
        for raw in [b'{', b'\xff', b'{"_revision":NaN}']:
            self.assert_error('INVALID_JSON', lambda: profile.read_body({'Content-Length': str(len(raw)), 'Content-Type': 'application/json'}, io.BytesIO(raw)))


class Client:
    def __init__(self, base):
        self.base = base
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def call(self, path, method='GET', data=None, headers=None):
        body = None if data is None else json.dumps(data).encode()
        request = urllib.request.Request(self.base + path, data=body, method=method, headers={'Content-Type': 'application/json', 'Origin': self.base, **(headers or {})})
        try:
            with self.opener.open(request, timeout=15) as result:
                raw = result.read()
                return result.status, json.loads(raw) if 'application/json' in result.headers.get('Content-Type', '') else raw
        except urllib.error.HTTPError as error:
            # Windows can reset the connection after an early 413 with an unread body.
            # The received HTTP status remains the assertion for oversized requests.
            try:
                raw = error.read()
            except OSError:
                raw = b''
            finally:
                error.close()
            try:
                raw = json.loads(raw)
            except ValueError:
                pass
            return error.code, raw

    def login(self, username='admin', password='demo-2026'):
        result = self.call('/api/login', 'POST', {'username': username, 'password': password})
        assert result[0] == 200, result
        return result[1]['user']

    def patch(self, changes):
        status, current = self.call('/api/profile')
        assert status == 200, current
        return self.call('/api/profile', 'PATCH', {'_revision': current['profile']['_revision'], '_owner_id': current['profile']['_owner_id'], **changes})


class ProfileHTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = temporary()
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            cls.port = sock.getsockname()[1]
        cls.base = f'http://127.0.0.1:{cls.port}'
        cls.log = open(Path(cls.temp.name) / 'server.log', 'w', encoding='utf-8')
        env = dict(os.environ, APP_DATA_DIR=cls.temp.name, PORT=str(cls.port), HOST='127.0.0.1', DEMO_MODE='true')
        cls.process = subprocess.Popen([sys.executable, str(ROOT / 'backend' / 'app.py')], cwd=ROOT, env=env, stdout=cls.log, stderr=cls.log, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        for _ in range(150):
            try:
                if Client(cls.base).call('/api/health')[0] == 200:
                    return
            except (OSError, urllib.error.URLError):
                pass
            if cls.process.poll() is not None:
                break
            time.sleep(.1)
        cls.process.terminate()
        cls.process.wait(timeout=10)
        cls.log.close()
        raise RuntimeError((Path(cls.temp.name) / 'server.log').read_text(encoding='utf-8'))

    @classmethod
    def tearDownClass(cls):
        cls.process.terminate()
        cls.process.wait(timeout=10)
        cls.log.close()
        cls.temp.cleanup()

    def setUp(self):
        self.admin = Client(self.base)
        self.admin.login()

    def account(self, role='viewer'):
        username = 'profile-' + uuid.uuid4().hex[:12]
        password = 'ProfileTestPassword2026!'
        status, data = self.admin.call('/api/users', 'POST', {'username': username, 'password': password, 'name': 'Original directory name', 'role': role, 'department_id': 'utilities' if role == 'department' else None})
        self.assertEqual(status, 201, data)
        client = Client(self.base)
        client.login(username, password)
        return client, data['user'], password

    def test_authentication_origin_body_limits_and_self_only_paths(self):
        anonymous = Client(self.base)
        self.assertEqual(anonymous.call('/api/profile')[0], 401)
        self.assertEqual(anonymous.call('/api/profile', 'PATCH', {'display_name': 'x' * profile.BODY_LIMIT})[0], 401)
        client, user, _ = self.account()
        self.assertEqual(client.call('/api/profile?user_id=admin')[0], 400)
        self.assertEqual(client.call('/api/profile', 'POST', {})[0], 405)
        body = {'_owner_id': str(user['id']), '_revision': 0, 'phone': ''}
        self.assertEqual(client.call('/api/profile', 'PATCH', body, {'Origin': 'https://wrong.example'})[0], 403)
        self.assertEqual(client.call('/api/profile', 'PATCH', body, {'Content-Type': 'text/plain'})[0], 415)
        self.assertEqual(client.call('/api/profile', 'PATCH', {**body, 'display_name': 'я' * profile.BODY_LIMIT})[0], 413)

    def test_private_profile_bootstrap_projection_and_staff_directory_isolation(self):
        client, user, password = self.account('analyst')
        status, saved = client.patch({'display_name': 'Unique private nickname', 'phone': '+44 (7700) 900-123', 'avatar_data_url': IMAGES['png']})
        self.assertEqual(status, 200, saved)
        profile_value = saved['profile']
        self.assertEqual(profile_value['_revision'], 1)
        self.assertEqual(profile_value['_owner_id'], str(user['id']))
        self.assertEqual(profile_value['phone'], '+447700900123')
        boot = client.call('/api/bootstrap')[1]
        self.assertEqual(boot['profile'], profile_value)
        self.assertEqual(boot['user']['name'], 'Original directory name')
        for path in ['/api/users', '/api/assignees', '/api/logs', '/api/export?format=csv']:
            data = self.admin.call(path)[1]
            rendered = str(data)
            for private in ['Unique private nickname', '+447700900123', IMAGES['png']]:
                self.assertNotIn(private, rendered, path)
        self.assertNotIn('+447700900123', str(self.admin.call('/api/bootstrap')[1]))
        another = Client(self.base)
        another.login(user['username'], password)
        self.assertEqual(another.call('/api/profile')[1]['profile'], profile_value)
        self.assertEqual(another.patch({'phone': '', 'avatar_data_url': ''})[1]['profile']['display_name'], 'Unique private nickname')

    def test_wrong_cookie_owner_and_stale_revision_never_overwrite_other_accounts(self):
        a, user_a, _ = self.account()
        b, user_b, _ = self.account()
        before_b = b.call('/api/profile')[1]['profile']
        self.assertEqual(before_b['_revision'], a.call('/api/profile')[1]['profile']['_revision'])
        code, data = b.call('/api/profile', 'PATCH', {'_revision': 0, '_owner_id': str(user_a['id']), 'phone': '+77771234567', 'avatar_data_url': IMAGES['jpeg']})
        self.assertEqual((code, data['code']), (409, 'PROFILE_OWNER_CHANGED'))
        self.assertEqual(b.call('/api/profile')[1]['profile'], before_b)
        metadata = {'_revision': 0, '_owner_id': str(user_b['id'])}
        self.assertEqual(b.call('/api/profile', 'PATCH', {**metadata, 'display_name': 'First'})[0], 200)
        self.assertEqual(b.call('/api/profile', 'PATCH', {**metadata, 'display_name': 'Stale'})[0], 409)
        self.assertEqual(b.call('/api/profile')[1]['profile']['display_name'], 'First')

    def test_directory_edits_keep_private_profile_and_disabled_sessions_are_revoked(self):
        client, user, password = self.account()
        self.assertEqual(client.patch({'display_name': 'Own nickname', 'phone': '+77771234567', 'avatar_data_url': IMAGES['jpeg']})[0], 200)
        self.assertEqual(self.admin.call('/api/users/' + str(user['id']), 'PATCH', {'name': 'New catalog name', 'role': 'analyst'})[0], 200)
        self.assertEqual(client.call('/api/profile')[0], 401)
        client.login(user['username'], password)
        self.assertEqual(client.call('/api/profile')[1]['profile']['display_name'], 'Own nickname')
        self.assertEqual(client.call('/api/profile')[1]['profile']['phone'], '+77771234567')
        self.assertEqual(self.admin.call('/api/users/' + str(user['id']), 'PATCH', {'enabled': False})[0], 200)
        self.assertEqual(client.call('/api/profile')[0], 401)
        self.assertEqual(client.call('/api/profile', 'PATCH', {'_revision': 1, '_owner_id': str(user['id']), 'phone': ''})[0], 401)


if __name__ == '__main__':
    unittest.main(verbosity=2)
