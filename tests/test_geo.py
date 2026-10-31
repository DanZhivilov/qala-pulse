"""Map geocoding against a fake Nominatim: public records get exact points, private ones street-level only."""
import json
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
from urllib.parse import parse_qs, urlparse

from test_integration import Client, ROOT

sys.path.insert(0, str(ROOT / 'backend'))
import geo  # noqa: E402

QUERIES = []


class FakeNominatim(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        q = parse_qs(urlparse(self.path).query)['q'][0]
        QUERIES.append(q)
        rows = [{'lat': '52.2626710', 'lon': '76.9598146', 'addresstype': 'building'}] if 'Ломова' in q else []
        raw = json.dumps(rows).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)


class QueryTests(unittest.TestCase):
    def test_query_keeps_only_the_address(self):
        self.assertEqual(geo.query('ул. Ломова, 45'), 'Ломова 45')
        self.assertEqual(geo.query('пр. Назарбаева, д. 12'), 'Назарбаева 12')
        self.assertEqual(geo.query('ул. Ломова, 45', street_only=True), 'Ломова')
        for hidden in ('[адрес скрыт]', 'Не указан', '', '12'):
            self.assertIsNone(geo.query(hidden))


class GeoServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fake = ThreadingHTTPServer(('127.0.0.1', 0), FakeNominatim)
        threading.Thread(target=cls.fake.serve_forever, daemon=True).start()
        test_root = ROOT / 'test-results'; test_root.mkdir(exist_ok=True)
        cls.temp = tempfile.TemporaryDirectory(prefix='qala-geo-', dir=test_root)
        sock = socket.socket(); sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]; sock.close()
        cls.base = f'http://127.0.0.1:{port}'
        env = dict(os.environ, APP_DATA_DIR=cls.temp.name, PORT=str(port), HOST='127.0.0.1', DEMO_MODE='true',
                   GEOCODER_ENABLED='true', GEOCODER_URL=f'http://127.0.0.1:{cls.fake.server_address[1]}')
        cls.log = open(Path(cls.temp.name) / 'server.log', 'w', encoding='utf-8')
        cls.process = subprocess.Popen([sys.executable, str(ROOT / 'backend' / 'app.py')], cwd=ROOT, env=env, stdout=cls.log, stderr=cls.log)
        for _ in range(150):
            try:
                if Client(cls.base).call('/api/health')[0] == 200: break
            except Exception: pass
            time.sleep(.1)

    @classmethod
    def tearDownClass(cls):
        cls.process.terminate(); cls.process.wait(timeout=10); cls.log.close(); cls.fake.shutdown()
        if not Path(cls.temp.name).resolve().is_relative_to((ROOT / 'test-results').resolve()):
            raise RuntimeError('Refusing cleanup outside test workspace')
        cls.temp.cleanup()

    def wait_for(self, admin, predicate, seconds=60):
        for _ in range(seconds * 4):
            items = admin.call('/api/bootstrap')[1]['items']
            found = [i for i in items if predicate(i)]
            if found: return found[0]
            time.sleep(.25)
        self.fail('geocoding did not finish')

    def test_public_point_and_private_street_level(self):
        public = Client(self.base); public.login()
        # Demo seed addresses are real Pavlodar streets now; «ул. Ломова 45» is one of them.
        seeded = self.wait_for(public, lambda i: i.get('address') == 'ул. Ломова 45' and i.get('geo_status') == 'done')
        self.assertEqual((seeded['latitude'], seeded['longitude'], seeded['location_verified']), (52.262671, 76.959815, True))
        status, created = public.call('/api/resident/submit', 'POST', {
            'request_id': '7d1c3a52-5b6e-4c1f-9a2b-3c4d5e6f7a8b', 'access_code': 'a' * 64,
            'text': 'Во дворе не горят фонари уже неделю.', 'address': 'ул. Ломова, 45'})
        self.assertIn(status, (200, 201), created)
        private = self.wait_for(public, lambda i: i.get('resident_request_id') == '7d1c3a52-5b6e-4c1f-9a2b-3c4d5e6f7a8b' and i.get('geo_status'))
        self.assertEqual((private['latitude'], private['longitude'], private['location_precision']), (52.263, 76.96, 'area'))
        self.assertEqual(private['address'], '[адрес скрыт]')
        # The private request sends the street alone; «Ломова 45» came from the public seed record.
        self.assertIn('Ломова, Павлодар', QUERIES)
        self.assertTrue(all('Во дворе' not in q for q in QUERIES), 'message text never leaves the server')


if __name__ == '__main__':
    unittest.main()
