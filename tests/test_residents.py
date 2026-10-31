"""Resident intake, page routes and the single Telegram bot on the local server.

The bot talks to a fake Telegram API on 127.0.0.1; nothing leaves the machine.
"""
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from test_integration import Client, ROOT

TOKEN = '123456:' + 'A' * 30
SECRET = 'w' * 40
SENT = []


class FakeTelegram(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        payload = json.loads(self.rfile.read(int(self.headers.get('Content-Length', '0'))) or b'{}')
        SENT.append((self.path.rsplit('/', 1)[-1], payload))
        raw = json.dumps({'ok': True, 'result': {}}).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)


def receipt():
    return str(uuid.uuid4()), secrets.token_hex(32)


class ResidentTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fake = ThreadingHTTPServer(('127.0.0.1', 0), FakeTelegram)
        threading.Thread(target=cls.fake.serve_forever, daemon=True).start()
        test_root = ROOT / 'test-results'; test_root.mkdir(exist_ok=True)
        cls.temp = tempfile.TemporaryDirectory(prefix='qala-residents-', dir=test_root)
        sock = socket.socket(); sock.bind(('127.0.0.1', 0)); cls.port = sock.getsockname()[1]; sock.close()
        cls.base = f'http://127.0.0.1:{cls.port}'
        env = dict(os.environ, APP_DATA_DIR=cls.temp.name, PORT=str(cls.port), HOST='127.0.0.1', DEMO_MODE='true',
                   TELEGRAM_ENABLED='true', TELEGRAM_BOT_TOKEN=TOKEN, TELEGRAM_WEBHOOK_SECRET=SECRET, TELEGRAM_BOT_USERNAME='qala_test_bot',
                   TELEGRAM_API_BASE=f'http://127.0.0.1:{cls.fake.server_address[1]}')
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
        cls.update_id = 1000

    @classmethod
    def tearDownClass(cls):
        cls.process.terminate(); cls.process.wait(timeout=10); cls.log.close(); cls.fake.shutdown()
        if not Path(cls.temp.name).resolve().is_relative_to((ROOT / 'test-results').resolve()):
            raise RuntimeError('Refusing cleanup outside test workspace')
        cls.temp.cleanup()

    def setUp(self):
        self.public = Client(self.base)
        self.admin = Client(self.base); self.admin.login()

    def raw(self, path, data=None, headers=None, method=None):
        body = None if data is None else (data if isinstance(data, bytes) else json.dumps(data).encode())
        req = urllib.request.Request(self.base + path, data=body, method=method or ('POST' if body is not None else 'GET'), headers=headers or {})
        try:
            with urllib.request.urlopen(req, timeout=30) as response:
                return response.status, response.read(), response.headers
        except urllib.error.HTTPError as error:
            return error.code, error.read(), error.headers

    def submit(self, text='Во дворе дома не горят фонари уже неделю, темно и опасно.', address='ул. Торайгырова, 22'):
        request_id, code = receipt()
        status, data = self.public.call('/api/resident/submit', 'POST', {'request_id': request_id, 'access_code': code, 'text': text, 'address': address, 'district': ''})
        self.assertEqual(status, 201, data)
        return request_id, code, data['request']

    def webhook(self, message=None, callback=None, chat_id=777001, secret=SECRET):
        type(self).update_id += 1
        sender = {'id': chat_id, 'is_bot': False, 'language_code': 'ru'}
        update = {'update_id': self.update_id}
        if callback is not None:
            update['callback_query'] = {'id': 'cb' + str(self.update_id), 'from': sender, 'data': callback,
                                        'message': {'message_id': 1, 'chat': {'id': chat_id, 'type': 'private'}, 'from': sender}}
        else:
            update['message'] = {'message_id': self.update_id, 'date': int(time.time()), 'text': message, 'chat': {'id': chat_id, 'type': 'private'}, 'from': sender}
        status, raw, _ = self.raw('/api/telegram/webhook', update, {'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': secret})
        return status, json.loads(raw)

    def last_message(self, chat_id=777001):
        return next(p for m, p in reversed(SENT) if m == 'sendMessage' and p['chat_id'] == chat_id)

    def button(self, prefix, chat_id=777001):
        markup = self.last_message(chat_id).get('reply_markup', {})
        return next(b['callback_data'] for row in markup.get('inline_keyboard', []) for b in row if b['callback_data'].startswith(prefix))

    def test_01_public_pages_match_cloud_urls(self):
        for path, marker in (('/', b'landing'), ('/workspace/', b'/app.js'), ('/demo/', b'/__qala/public-demo.js'), ('/resident/', b'/resident.js')):
            status, body, headers = self.raw(path)
            self.assertEqual(status, 200, path)
            self.assertIn(marker, body, path)
            self.assertIn("script-src 'self'", headers['Content-Security-Policy'])
        self.assertNotIn(b'public-demo', self.raw('/workspace/')[1])
        self.assertEqual(self.raw('/__qala/public-demo.js')[1], b'window.__QALA_PUBLIC_DEMO__=true;\n')
        connection = http.client.HTTPConnection('127.0.0.1', self.port, timeout=10)
        connection.request('GET', '/workspace')
        response = connection.getresponse(); connection.close()
        self.assertEqual(response.status, 308); self.assertEqual(response.getheader('Location'), '/workspace/')

    def test_02_submit_track_retry_and_denials(self):
        request_id, code, created = self.submit()
        self.assertEqual(created['status'], 'new')
        self.assertEqual(created['request_number'], 'QP-' + request_id.upper())
        self.assertNotIn('access_code_hash', json.dumps(created))
        body = {'request_id': request_id, 'access_code': code, 'text': 'Во дворе дома не горят фонари уже неделю, темно и опасно.', 'address': 'ул. Торайгырова, 22', 'district': ''}
        status, again = self.public.call('/api/resident/submit', 'POST', body)
        self.assertEqual((status, again['duplicate']), (200, True))
        status, conflict = self.public.call('/api/resident/submit', 'POST', {**body, 'text': 'Совсем другое обращение про отопление дома.'})
        self.assertEqual((status, conflict['code']), (409, 'REQUEST_CONFLICT'))
        status, tracked = self.public.call('/api/resident/track', 'POST', {'request_id': 'QP-' + request_id.upper(), 'access_code': code})
        self.assertEqual(status, 200); self.assertEqual(tracked['request']['id'], request_id)
        wrong = self.public.call('/api/resident/track', 'POST', {'request_id': request_id, 'access_code': secrets.token_hex(32)})
        absent = self.public.call('/api/resident/track', 'POST', {'request_id': str(uuid.uuid4()), 'access_code': code})
        self.assertEqual(wrong, absent)
        self.assertEqual(wrong[1]['code'], 'ACCESS_DENIED')
        status, raw, _ = self.raw('/api/resident/track', {'request_id': request_id, 'access_code': code}, {'Content-Type': 'application/json'})
        self.assertEqual((status, json.loads(raw)['code']), (403, 'ORIGIN_FORBIDDEN'))
        status, data = self.public.call('/api/resident/track?x=1', 'POST', {'request_id': request_id, 'access_code': code})
        self.assertEqual(status, 400)
        status, data = self.public.call('/api/resident/submit', 'POST', {**body, 'request_id': str(uuid.uuid4()), 'text': 'коротко'})
        self.assertEqual((status, data['code']), (400, 'INVALID_REQUEST'))

    def test_03_request_enters_private_pipeline(self):
        request_id, _, _ = self.submit('В подъезде дома нет горячей воды третий день, дети и пожилые без воды.', 'ул. Ленина, 45, кв. 12')
        items = self.admin.call('/api/bootstrap')[1]['items']
        item = next(i for i in items if i.get('resident_request_id') == request_id)
        self.assertTrue(item['is_private']); self.assertEqual(item['source_type'], 'direct')
        self.assertIn('utilities', item['departments']); self.assertEqual(item['sentiment'], 'negative')
        self.assertNotIn('Ленина, 45', json.dumps(item, ensure_ascii=False))
        viewer = Client(self.base); viewer.login('viewer')
        self.assertFalse(any(i.get('resident_request_id') == request_id for i in viewer.call('/api/bootstrap')[1]['items']))
        status, csv_raw = self.admin.call('/api/export?format=csv')
        self.assertEqual(status, 200); self.assertNotIn('горячей воды третий день', csv_raw.decode('utf-8-sig'))
        self.assertTrue(self.admin.call('/api/bootstrap')[1]['features']['residents'])

    def test_04_admin_queue_permissions_revisions_and_status(self):
        request_id, code, _ = self.submit()
        analyst = Client(self.base); analyst.login('analyst')
        self.assertEqual(analyst.call('/api/resident-admin')[1]['code'], 'FORBIDDEN')
        self.assertEqual(self.public.call('/api/resident-admin')[0], 401)
        status, listing = self.admin.call('/api/resident-admin?q=' + request_id[:8])
        self.assertEqual(status, 200); self.assertEqual(listing['requests'][0]['id'], request_id)
        record = self.admin.call('/api/resident-admin/' + request_id)[1]['request']
        self.assertEqual(self.admin.call('/api/resident-admin/' + request_id, 'PATCH', {'_revision': record['_revision'], 'status': 'in_progress'})[1]['code'], 'INVALID_STATUS')
        status, saved = self.admin.call('/api/resident-admin/' + request_id, 'PATCH', {'_revision': record['_revision'], 'status': 'assigned', 'department_id': 'improvement'})
        self.assertEqual(status, 200, saved); self.assertTrue(saved['request']['assigned_at'])
        stale = self.admin.call('/api/resident-admin/' + request_id, 'PATCH', {'_revision': record['_revision'], 'public_response': 'Ответ'})
        self.assertEqual(stale[1]['code'], 'REVISION_CONFLICT')
        revision = saved['request']['_revision']
        for status_name in ('in_progress', 'resolved'):
            result = self.admin.call('/api/resident-admin/' + request_id, 'PATCH', {'_revision': revision, 'status': status_name})
            if status_name == 'resolved':
                self.assertEqual(result[1]['code'], 'RESPONSE_REQUIRED')
                result = self.admin.call('/api/resident-admin/' + request_id, 'PATCH', {'_revision': revision, 'status': 'resolved', 'public_response': 'Фонари заменены 31 октября.'})
            self.assertEqual(result[0], 200, result); revision = result[1]['request']['_revision']
        tracked = self.public.call('/api/resident/track', 'POST', {'request_id': request_id, 'access_code': code})[1]['request']
        self.assertEqual((tracked['status'], tracked['public_response']), ('resolved', 'Фонари заменены 31 октября.'))
        item = next(i for i in self.admin.call('/api/bootstrap')[1]['items'] if i.get('resident_request_id') == request_id)
        self.assertEqual(item['status'], 'resolved')
        self.assertTrue(any(log['action'] == 'resident.update' and log['target'] == request_id for log in self.admin.call('/api/logs')[1]['logs']))

    def test_04b_feed_card_work_reaches_the_resident(self):
        request_id, code, _ = self.submit('В доме по улице Сатпаева холодные батареи, отопление не работает.', 'ул. Сатпаева, 7')
        item = next(i for i in self.admin.call('/api/bootstrap')[1]['items'] if i.get('resident_request_id') == request_id)
        status, saved = self.admin.call('/api/items/' + item['id'], 'PATCH', {'assignee_id': 'department'})
        self.assertEqual(status, 200, saved); self.assertEqual(saved['item']['status'], 'assigned')
        track = lambda: self.public.call('/api/resident/track', 'POST', {'request_id': request_id, 'access_code': code})[1]['request']
        self.assertEqual((track()['status'], track()['department_id']), ('assigned', 'utilities'))
        self.assertEqual(self.admin.call('/api/items/' + item['id'] + '/comments', 'POST', {'text': 'Внутренняя заметка: бригада 3'})[0], 201)
        status, saved = self.admin.call('/api/items/' + item['id'], 'PATCH', {'status': 'in_progress', 'resolution_summary': 'Бригада выехала, отопление проверяют.'})
        self.assertEqual(status, 200, saved)
        tracked = track()
        self.assertEqual((tracked['status'], tracked['public_response']), ('in_progress', 'Бригада выехала, отопление проверяют.'))
        self.assertNotIn('бригада 3', json.dumps(tracked, ensure_ascii=False))
        other_id, other_code, _ = self.submit('На остановке у дома сломана скамейка, сидеть невозможно.', 'ул. Торайгырова, 60')
        other = next(i for i in self.admin.call('/api/bootstrap')[1]['items'] if i.get('resident_request_id') == other_id)
        for status_name in ('assigned', 'in_progress'):
            self.assertEqual(self.admin.call('/api/items/' + other['id'], 'PATCH', {'status': status_name})[0], 200)
        status, refused = self.admin.call('/api/items/' + other['id'], 'PATCH', {'status': 'resolved'})
        self.assertEqual(status, 400); self.assertIn('Результат решения', refused['error'])
        self.assertEqual(self.public.call('/api/resident/track', 'POST', {'request_id': other_id, 'access_code': other_code})[1]['request']['status'], 'in_progress')

    def created_number(self, chat_id=777001):
        text = self.last_message(chat_id)['text']
        self.assertIn('Я зафиксировал обращение', text)
        return re.search(r'QP-[0-9A-F-]{36}', text).group(0)

    def test_05_bot_dialog_asks_only_for_what_is_missing(self):
        self.assertTrue(json.loads(self.raw('/api/telegram/status')[1])['enabled'])
        self.assertEqual(self.webhook('/start', secret='x' * 40)[0], 403)
        self.assertEqual(self.webhook('/start'), (200, {'ok': True}))
        self.assertIn('Qala Pulse', next(p['text'] for m, p in reversed(SENT) if m == 'sendMessage' and 'inline_keyboard' in p.get('reply_markup', {})))
        self.assertIn('keyboard', self.last_message()['reply_markup'], 'the main menu stays under the input field')
        self.webhook('На нашей улице не горят фонари.')
        self.assertIn('На какой улице и возле какого дома', self.last_message()['text'])
        self.webhook('Ломова, 45.')
        card = self.last_message()['text']
        for line in ('Проблема: Не работает уличное освещение', 'Адрес: ул. Ломова, 45', 'Категория: 💡 Уличное освещение', 'Статус: Новое'):
            self.assertIn(line, card)
        number = self.created_number()
        request_id = number[3:].lower()
        record = self.admin.call('/api/resident-admin/' + request_id)[1]['request']
        self.assertEqual((record['channel'], record['telegram_user_id'], record['category'], record['title'], record['address'], record['status']),
                         ('telegram', 777001, 'lighting', 'Не работает уличное освещение', 'ул. Ломова, 45', 'new'))
        self.assertEqual(record['text'], 'На нашей улице не горят фонари.')
        self.assertIn(record['sentiment'], ('negative', 'neutral', 'positive')); self.assertIsInstance(record['sentiment_score'], (int, float))
        self.assertIn(record['urgency'], ('low', 'medium', 'high')); self.assertTrue(record['created_at'] and record['updated_at'])
        item = next(i for i in self.admin.call('/api/bootstrap')[1]['items'] if i.get('resident_request_id') == request_id)
        self.assertEqual((item['department_id'], item['classification_source'], item['source_id']), ('improvement', 'resident', 'resident-intake'))
        self.assertIn('Категория выбрана жителем', item['explanation'])
        # One shared database for the bot and the staff panel; the request row is encrypted at rest.
        import sqlite3
        db = sqlite3.connect(Path(self.temp.name) / 'assistant.sqlite3')
        tables = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        self.assertTrue({'resident_requests', 'items'} <= tables, tables)
        raw = db.execute('SELECT data FROM resident_requests WHERE id=?', (request_id,)).fetchone()[0]
        db.close()
        self.assertNotIn('Ломова', raw); self.assertNotIn('777001', raw)
        self.admin.call('/api/resident-admin/' + request_id, 'PATCH', {'_revision': record['_revision'], 'status': 'assigned'})
        notice = self.last_message()['text']
        self.assertIn(number, notice); self.assertIn('Назначено', notice)
        updated = self.admin.call('/api/resident-admin/' + request_id)[1]['request']
        self.assertEqual(updated['status'], 'assigned'); self.assertGreaterEqual(updated['updated_at'], record['updated_at'])
        self.webhook('📋 Мои обращения')
        self.webhook(callback=self.button('view:'))
        self.assertIn('Не работает уличное освещение', self.last_message()['text'])
        self.assertTrue(any(m == 'answerCallbackQuery' for m, _ in SENT))

    def test_05b_full_message_needs_no_questions_and_vague_ones_are_clarified(self):
        self.webhook('набережная 9 нету воды и света во дворе', chat_id=777005)
        request_id = self.created_number(777005)[3:].lower()
        item = next(i for i in self.admin.call('/api/bootstrap')[1]['items'] if i.get('resident_request_id') == request_id)
        self.assertEqual(item['department_id'], 'utilities')
        self.webhook('Помогите, пожалуйста', chat_id=777005)
        self.assertIn('Уточните', self.last_message(777005)['text'])
        self.webhook('сломаны качели', chat_id=777005)
        self.assertIn('На какой улице', self.last_message(777005)['text'])
        self.webhook('не знаю', chat_id=777005)
        self.assertIn('ориентир', self.last_message(777005)['text'])
        self.webhook('не знаю', chat_id=777005)
        record = self.admin.call('/api/resident-admin/' + self.created_number(777005)[3:].lower())[1]['request']
        self.assertEqual((record['address'], record['category']), ('Не указан', 'yard'), 'the address is never invented')
        self.assertIn('Помогите', record['text']); self.assertIn('качели', record['text'])
        self.webhook('📝 Новое обращение', chat_id=777005)
        self.webhook(callback=self.button('cat:', 777005).rsplit(':', 1)[0] + ':roads', chat_id=777005)
        self.assertIn('Например', self.last_message(777005)['text'])
        self.webhook('Назарбаева 12, на перекрёстке не работает светофор', chat_id=777005)
        self.assertIn('Не работает светофор', self.last_message(777005)['text'])

    def test_06_plain_message_is_direct_and_web_receipt_links_to_chat(self):
        text = 'Спасибо коммунальщикам, мусор во дворе теперь вывозят вовремя!'
        self.webhook(text, chat_id=777002)
        self.assertIn('Сообщение получено', self.last_message(777002)['text'])
        items = self.admin.call('/api/bootstrap')[1]['items']
        self.assertTrue(any(i['is_private'] and 'вывозят вовремя' in i['text'] and not i.get('resident_request_id') for i in items))
        request_id, code, _ = self.submit('Возле школы №5 яма на дороге, машины объезжают по тротуару.')
        status, link = self.public.call('/api/resident/telegram-link', 'POST', {'request_id': request_id, 'access_code': code, 'language': 'kk'})
        self.assertEqual(status, 200, link); self.assertTrue(link['url'].startswith('https://t.me/qala_test_bot?start=b_'))
        self.assertEqual(self.public.call('/api/resident/telegram-link', 'POST', {'request_id': request_id, 'access_code': secrets.token_hex(32)})[1]['code'], 'ACCESS_DENIED')
        self.webhook('/start ' + link['url'].split('start=')[1], chat_id=777003)
        self.webhook(callback=self.button('bind:', 777003), chat_id=777003)
        self.webhook('/start ' + link['url'].split('start=')[1], chat_id=777004)
        self.assertNotIn('reply_markup', self.last_message(777004))
        record = self.admin.call('/api/resident-admin/' + request_id)[1]['request']
        self.admin.call('/api/resident-admin/' + request_id, 'PATCH', {'_revision': record['_revision'], 'status': 'assigned'})
        self.assertIn('Тағайындалды', self.last_message(777003)['text'])
        self.webhook('/stop', chat_id=777003)
        record = self.admin.call('/api/resident-admin/' + request_id)[1]['request']
        before = len(SENT)
        self.admin.call('/api/resident-admin/' + request_id, 'PATCH', {'_revision': record['_revision'], 'status': 'in_progress'})
        self.assertFalse(any(p.get('chat_id') == 777003 for _, p in SENT[before:]))


if __name__ == '__main__':
    unittest.main()
