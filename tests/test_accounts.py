"""Department accounts on a configured (non-demo) server: bulk creation tool and admin password reset."""
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
import http.cookiejar

from cryptography.fernet import Fernet

ROOT = Path(__file__).resolve().parents[1]
ADMIN_PASSWORD = 'Admin-' + secrets.token_hex(8)


class Client:
    def __init__(self, base, origin):
        self.base, self.origin = base, origin
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def call(self, path, method='GET', data=None):
        request = urllib.request.Request(self.base + path, None if data is None else json.dumps(data).encode(),
                                         {'Content-Type': 'application/json', 'Origin': self.origin}, method=method)
        try:
            with self.opener.open(request, timeout=30) as response:
                return response.status, json.loads(response.read())
        except urllib.error.HTTPError as error:
            return error.code, json.loads(error.read() or b'{}')

    def login(self, username, password):
        return self.call('/api/login', 'POST', {'username': username, 'password': password})[0]


class AccountTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        test_root = ROOT / 'test-results'; test_root.mkdir(exist_ok=True)
        cls.temp = tempfile.TemporaryDirectory(prefix='qala-accounts-', dir=test_root)
        sock = socket.socket(); sock.bind(('127.0.0.1', 0)); cls.port = sock.getsockname()[1]; sock.close()
        cls.base, cls.origin = f'http://127.0.0.1:{cls.port}', f'https://127.0.0.1:{cls.port}'
        env = dict(os.environ, APP_DATA_DIR=cls.temp.name, PORT=str(cls.port), HOST='127.0.0.1', DEMO_MODE='false', COOKIE_SECURE='false',
                   DATA_ENCRYPTION_KEY=Fernet.generate_key().decode(), AUTHOR_HASH_SECRET=secrets.token_hex(16), ADMIN_PASSWORD=ADMIN_PASSWORD,
                   PUBLIC_ORIGIN=cls.origin)
        # No network collection during the test: the Pavlodar feeds are enabled in configured mode.
        env['SSL_CERT_FILE'] = os.devnull
        cls.log = open(Path(cls.temp.name) / 'server.log', 'w', encoding='utf-8')
        cls.process = subprocess.Popen([sys.executable, str(ROOT / 'backend' / 'app.py')], cwd=ROOT, env=env, stdout=cls.log, stderr=cls.log)
        for _ in range(150):
            try:
                if Client(cls.base, cls.origin).call('/api/health')[0] == 200: break
            except OSError: pass
            if cls.process.poll() is not None: break
            time.sleep(.1)
        if cls.process.poll() is not None:
            cls.log.flush(); raise RuntimeError((Path(cls.temp.name) / 'server.log').read_text())

    @classmethod
    def tearDownClass(cls):
        cls.process.terminate(); cls.process.wait(timeout=10); cls.log.close()
        if not Path(cls.temp.name).resolve().is_relative_to((ROOT / 'test-results').resolve()):
            raise RuntimeError('Refusing cleanup outside test workspace')
        cls.temp.cleanup()

    def run_tool(self):
        done = subprocess.run([sys.executable, str(ROOT / 'tools' / 'create_department_accounts.py'), '--url', self.base, '--origin', self.origin],
                              cwd=ROOT, env=dict(os.environ, ADMIN_PASSWORD=ADMIN_PASSWORD, PYTHONDONTWRITEBYTECODE='1'), capture_output=True, text=True, timeout=60)
        self.assertEqual(done.returncode, 0, done.stderr)
        return {line.split()[-2]: line.split()[-1] for line in done.stdout.splitlines() if line.count('  ') >= 2 and line.split()[-2] != 'Логин'}

    def test_01_tool_creates_one_account_per_department_and_is_idempotent(self):
        admin = Client(self.base, self.origin); self.assertEqual(admin.login('admin', ADMIN_PASSWORD), 200)
        self.assertEqual({u['username'] for u in admin.call('/api/users')[1]['users']}, {'admin'})
        created = self.run_tool()
        departments = {d['id'] for d in admin.call('/api/bootstrap')[1]['departments']}
        self.assertEqual(set(created), departments)
        self.assertTrue(all(len(p) >= 16 for p in created.values()))
        staff = Client(self.base, self.origin)
        self.assertEqual(staff.login('education', created['education']), 200)
        status, data = staff.call('/api/bootstrap')
        self.assertEqual((status, data['user']['role'], data['user']['department_id']), (200, 'department', 'education'))
        again = self.run_tool()
        self.assertEqual(set(again.values()), {'существует'})
        self.assertEqual(staff.login('education', created['education']), 200)

    def test_02_admin_resets_a_forgotten_password(self):
        admin = Client(self.base, self.origin); admin.login('admin', ADMIN_PASSWORD)
        users = {u['username']: u for u in admin.call('/api/users')[1]['users']}
        if 'health' not in users:
            self.run_tool(); users = {u['username']: u for u in admin.call('/api/users')[1]['users']}
        target = users['health']
        self.assertEqual(admin.call('/api/users/' + target['id'], 'PATCH', {'password': 'short'})[0], 400)
        staff = Client(self.base, self.origin)
        old_password = 'Health-' + secrets.token_hex(8)
        self.assertEqual(admin.call('/api/users/' + target['id'], 'PATCH', {'password': old_password})[0], 200)
        self.assertEqual(staff.login('health', old_password), 200)
        new_password = 'Health-' + secrets.token_hex(8)
        status, data = admin.call('/api/users/' + target['id'], 'PATCH', {'password': new_password})
        self.assertEqual(status, 200); self.assertNotIn('password', json.dumps(data))
        self.assertEqual(staff.call('/api/bootstrap')[0], 401, 'the old session ends after a reset')
        self.assertEqual(Client(self.base, self.origin).login('health', old_password), 401)
        self.assertEqual(Client(self.base, self.origin).login('health', new_password), 200)
        logs = admin.call('/api/logs')[1]['logs']
        self.assertTrue(any(l['action'] == 'user.password_reset' and l['target'] == target['id'] for l in logs))
        self.assertNotIn(new_password, json.dumps(logs))


if __name__ == '__main__':
    unittest.main()
