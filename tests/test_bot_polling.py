"""The resident bot in polling mode (no public HTTPS needed) against a fake Telegram API."""
import json
import re
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from test_integration import Client, ROOT

TOKEN = '654321:' + 'B' * 30
UPDATES, SENT, CALLS = [], [], []
LOCK = threading.Lock()


class FakeTelegram(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        method = self.path.rsplit('/', 1)[-1]
        payload = json.loads(self.rfile.read(int(self.headers.get('Content-Length', '0'))) or b'{}')
        CALLS.append(method)
        result = {}
        if method == 'getUpdates':
            with LOCK:
                result = [u for u in UPDATES if u['update_id'] >= int(payload.get('offset', 0))]
            if not result:
                time.sleep(.2)
        elif method == 'sendMessage':
            SENT.append(payload)
        raw = json.dumps({'ok': True, 'result': result}).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)


class PollingBotTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fake = ThreadingHTTPServer(('127.0.0.1', 0), FakeTelegram)
        threading.Thread(target=cls.fake.serve_forever, daemon=True).start()
        test_root = ROOT / 'test-results'; test_root.mkdir(exist_ok=True)
        cls.temp = tempfile.TemporaryDirectory(prefix='qala-polling-', dir=test_root)
        sock = socket.socket(); sock.bind(('127.0.0.1', 0)); cls.port = sock.getsockname()[1]; sock.close()
        cls.base = f'http://127.0.0.1:{cls.port}'
        env = dict(os.environ, APP_DATA_DIR=cls.temp.name, PORT=str(cls.port), HOST='127.0.0.1', DEMO_MODE='true',
                   TELEGRAM_ENABLED='true', TELEGRAM_MODE='polling', TELEGRAM_BOT_TOKEN=TOKEN, TELEGRAM_BOT_USERNAME='@qala_poll_bot',
                   TELEGRAM_API_BASE=f'http://127.0.0.1:{cls.fake.server_address[1]}')
        env.pop('TELEGRAM_WEBHOOK_SECRET', None)
        cls.log = open(Path(cls.temp.name) / 'server.log', 'w', encoding='utf-8')
        cls.process = subprocess.Popen([sys.executable, str(ROOT / 'backend' / 'app.py')], cwd=ROOT, env=env, stdout=cls.log, stderr=cls.log)
        for _ in range(150):
            try:
                if Client(cls.base).call('/api/health')[0] == 200: break
            except Exception: pass
            if cls.process.poll() is not None: break
            time.sleep(.1)
        if cls.process.poll() is not None:
            cls.log.flush(); raise RuntimeError((Path(cls.temp.name) / 'server.log').read_text())
        cls.next_id = 500

    @classmethod
    def tearDownClass(cls):
        cls.process.terminate(); cls.process.wait(timeout=10); cls.log.close(); cls.fake.shutdown()
        if not Path(cls.temp.name).resolve().is_relative_to((ROOT / 'test-results').resolve()):
            raise RuntimeError('Refusing cleanup outside test workspace')
        cls.temp.cleanup()

    def send(self, text=None, callback=None, chat_id=900001):
        """Queue one update and wait until the bot has answered it."""
        type(self).next_id += 1
        sender = {'id': chat_id, 'is_bot': False, 'language_code': 'ru'}
        update = {'update_id': self.next_id}
        if callback:
            update['callback_query'] = {'id': 'cb' + str(self.next_id), 'from': sender, 'data': callback,
                                        'message': {'message_id': 1, 'chat': {'id': chat_id, 'type': 'private'}, 'from': sender}}
        else:
            update['message'] = {'message_id': self.next_id, 'date': int(time.time()), 'text': text, 'chat': {'id': chat_id, 'type': 'private'}, 'from': sender}
        before = len([m for m in SENT if m['chat_id'] == chat_id])
        with LOCK:
            UPDATES.append(update)
        for _ in range(100):
            if len([m for m in SENT if m['chat_id'] == chat_id]) > before: break
            time.sleep(.1)
        return next(m for m in reversed(SENT) if m['chat_id'] == chat_id)

    def button(self, message, prefix):
        return next(b['callback_data'] for row in message['reply_markup'].get('inline_keyboard', []) for b in row if b['callback_data'].startswith(prefix))

    def test_01_bot_answers_without_public_https_or_webhook_secret(self):
        status = Client(self.base).call('/api/telegram/status')[1]
        self.assertEqual(status, {'enabled': True, 'bot_url': 'https://t.me/qala_poll_bot'})
        self.send('/start')
        time.sleep(.3)
        replies = [m['text'] for m in SENT if m['chat_id'] == 900001]
        self.assertTrue(any('Qala Pulse' in t for t in replies), replies)
        self.assertTrue(any('keyboard' in m.get('reply_markup', {}) for m in SENT if m['chat_id'] == 900001), 'main menu buttons')
        self.assertIn('setMyCommands', CALLS)
        self.assertIn('deleteWebhook', CALLS[:CALLS.index('getUpdates')], 'a stale webhook is removed before polling')
        req = __import__('urllib.request').request.Request(self.base + '/api/telegram/webhook', b'{}', {'Content-Type': 'application/json'}, method='POST')
        with self.assertRaises(Exception) as caught:
            __import__('urllib.request').request.urlopen(req, timeout=10)
        self.assertEqual(caught.exception.code, 404)

    def test_02_resident_files_a_request_through_the_bot(self):
        topics = self.send('/new', chat_id=900002)
        self.send(callback=self.button(topics, 'cat:').rsplit(':', 1)[0] + ':waste', chat_id=900002)
        created = self.send('ул. Кутузова, 15 — во дворе уже неделю не вывозят мусор, контейнеры переполнены.', chat_id=900002)
        self.assertIn('Не вывозят мусор', created['text'])
        number = re.search(r'QP-[0-9A-F-]{36}', created['text']).group(0)
        admin = Client(self.base); admin.login()
        queue = admin.call('/api/resident-admin')[1]['requests']
        record = next(r for r in queue if r['request_number'] == number)
        self.assertEqual((record['channel'], record['address'], record['category'], record['telegram_user_id']), ('telegram', 'ул. Кутузова, 15', 'waste', 900002))
        item = next(i for i in admin.call('/api/bootstrap')[1]['items'] if i.get('resident_request_id') == record['id'])
        self.assertTrue(item['is_private']); self.assertIn('utilities', item['departments'])
        status, saved = admin.call('/api/items/' + item['id'], 'PATCH', {'status': 'assigned'})
        self.assertEqual(status, 200, saved)
        for _ in range(50):
            if any('Назначено' in m['text'] for m in SENT if m['chat_id'] == 900002): break
            time.sleep(.1)
        self.assertTrue(any('Назначено' in m['text'] for m in SENT if m['chat_id'] == 900002), 'status notice reaches the resident')
        self.assertIn(number[:11], self.send('📋 Мои обращения', chat_id=900002)['reply_markup']['inline_keyboard'][0][0]['text'])

    def test_03_plain_message_becomes_direct_and_updates_are_read_once(self):
        reply = self.send('Спасибо, что починили светофор у дома 40 по Ломова, теперь переходить безопасно!', chat_id=900003)
        self.assertIn('Сообщение получено', reply['text'])
        admin = Client(self.base); admin.login()
        matching = [i for i in admin.call('/api/bootstrap')[1]['items'] if 'починили светофор' in i['text'] and i['is_private']]
        self.assertEqual(len(matching), 1)
        time.sleep(1)
        self.assertEqual(len([m for m in SENT if m['chat_id'] == 900003]), 1, 'the same update is not answered twice')


if __name__ == '__main__':
    unittest.main()
