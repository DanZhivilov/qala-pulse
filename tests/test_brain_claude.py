"""The Claude provider (AI_PROVIDER=claude) through the official Anthropic SDK against a fake Messages API."""
import json
import os
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
import brain  # noqa: E402
from nlp import DEPARTMENTS  # noqa: E402

REQUESTS = []
MODE = {'overload': False}
RESULT = {'department_id': 'utilities', 'additional_department_ids': [], 'confidence': .93, 'sentiment': 'negative', 'sentiment_score': -.8,
          'kind': 'complaint', 'language': 'ru', 'district': '', 'address': 'ул. Ломова, 45', 'object': '', 'problem_type': 'Нет горячей воды',
          'urgency_markers': ['нет воды'], 'affects_vulnerable': False, 'is_spam': False, 'rationale': 'Жалоба на отсутствие воды — ЖКХ.'}


class FakeAnthropic(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get('Content-Length', '0'))))
        key = self.headers.get('x-api-key') or (self.headers.get('Authorization') or '').removeprefix('Bearer ')
        REQUESTS.append({'path': self.path, 'key': key, 'body': body})
        if MODE['overload'] and body['model'] == 'claude-main':
            status, payload = 529, {'type': 'error', 'error': {'type': 'overloaded_error', 'message': 'Overloaded'}}
        else:
            text = json.dumps(RESULT, ensure_ascii=False) if 'output_config' in body and 'format' in body['output_config'] else 'ИИ-резюме: главное — вода.'
            status, payload = 200, {'id': 'msg_1', 'type': 'message', 'role': 'assistant', 'model': body['model'],
                                    'content': [{'type': 'text', 'text': text}], 'stop_reason': 'end_turn', 'stop_sequence': None,
                                    'usage': {'input_tokens': 120, 'output_tokens': 40}}
        raw = json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)


class ClaudeProviderTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fake = ThreadingHTTPServer(('127.0.0.1', 0), FakeAnthropic)
        threading.Thread(target=cls.fake.serve_forever, daemon=True).start()
        cls.saved = dict(os.environ)
        os.environ.update(AI_PROVIDER='claude', ANTHROPIC_API_KEY='test-anthropic-key', CLAUDE_MODEL='claude-main', CLAUDE_FALLBACK_MODEL='claude-backup',
                          CLAUDE_API_BASE=f'http://127.0.0.1:{cls.fake.server_address[1]}', CLAUDE_RPM='600')

    @classmethod
    def tearDownClass(cls):
        os.environ.clear(); os.environ.update(cls.saved); cls.fake.shutdown()

    def setUp(self):
        REQUESTS.clear(); MODE['overload'] = False

    def test_configuration_switches_provider_and_allows_private_requests(self):
        config = brain.configuration(demo=True)
        self.assertEqual((config['provider'], config['model'], config['key_configured'], config['paid_tier']), ('claude', 'claude-main', True, True))
        self.assertEqual(brain.configuration(demo=False)['base'], '', 'a non-HTTPS base is used only in demo mode')

    def test_analysis_uses_strict_json_schema(self):
        result, spent = brain.analyze('Нет горячей воды третий день', DEPARTMENTS, demo=True)
        self.assertEqual((result['department_id'], result['sentiment'], result['sentiment_score']), ('utilities', 'negative', -.8))
        self.assertEqual((spent['input_tokens'], spent['output_tokens'], spent['model']), (120, 40, 'claude-main'))
        request = REQUESTS[0]
        self.assertEqual((request['path'], request['key']), ('/v1/messages', 'test-anthropic-key'))
        schema = request['body']['output_config']['format']['schema']
        self.assertEqual(request['body']['output_config']['format']['type'], 'json_schema')
        self.assertFalse(schema['additionalProperties'])
        self.assertNotIn('minimum', json.dumps(schema)); self.assertNotIn('maxItems', json.dumps(schema))
        self.assertIn('Нет горячей воды', request['body']['messages'][0]['content'])

    def test_overload_falls_back_and_free_text_has_no_schema(self):
        MODE['overload'] = True
        answer, spent = brain.complete('Сделай дайджест', '[]', demo=True, max_tokens=512)
        self.assertEqual((answer, spent['model']), ('ИИ-резюме: главное — вода.', 'claude-backup'))
        self.assertEqual([r['body']['model'] for r in REQUESTS], ['claude-main', 'claude-backup'])
        self.assertNotIn('format', REQUESTS[-1]['body']['output_config'])


if __name__ == '__main__':
    unittest.main()
