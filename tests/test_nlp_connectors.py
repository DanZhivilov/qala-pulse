import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'backend'))
import connectors
from nlp import analyze, is_spam, mask_pii, normalize_text, TRAINING


class NLPTests(unittest.TestCase):
    def test_pii_mask(self):
        text='ИИН 900101300123, +7 (700) 123-45-67, mail@example.kz, ул. Садовая 12, кв. 4. ФИО: Иванов Иван Иванович.'
        masked=mask_pii(text)
        for secret in ['900101300123','123-45-67','mail@example.kz','Садовая','Иванов']:
            self.assertNotIn(secret,masked)
        self.assertIn('[ИИН скрыт]',masked)

    def test_name_orders_and_kazakh_address(self):
        for name in ['Иван Петров','Светлана Петровна','Иванов Иван Иванович','Әли Ермек Төлеген']:
            self.assertNotIn(name,mask_pii('Заявитель '+name+'.'))
        self.assertNotIn('Абай көшесі 14',mask_pii('Абай көшесі 14 үй, пәтер 7.'))

    def test_private_analysis_has_no_textual_identifiers(self):
        result=analyze('Иванов Иван Иванович: нет воды, ул. Садовая 12. ИИН 900101300123')
        for key in ['explanation','problem_type','priority_explanation','cluster_id']:
            for personal in ['Иванов','Садовая','900101300123']:
                self.assertNotIn(personal,result[key])

    def test_duplicate_normalization(self):
        self.assertEqual(normalize_text('Нет ВОДЫ!!! https://example.com/a'),normalize_text('нет воды'))

    def test_unknown_is_reviewed(self):
        result=analyze('Опять неясно что случилось с этим вопросом')
        self.assertTrue(result['needs_review'])
        self.assertEqual(result['department_id'],'other')

    def test_location_separates_clusters(self):
        first=analyze('Нет отопления, ул. Садовая 12')
        same=analyze('Второй день нет отопления, ул. Садовая 12')
        different=analyze('Нет отопления, ул. Садовая 18')
        self.assertEqual(first['cluster_id'],same['cluster_id'])
        self.assertNotEqual(first['cluster_id'],different['cluster_id'])

    def test_sarcasm_and_bilingual(self):
        self.assertEqual(analyze('Ну спасибо, опять отопление не работает!')['sentiment'],'negative')
        self.assertEqual(analyze('Жылу жоқ, батареи холодные, нет отопления')['language'],'mixed')

    def test_correction_influences_routing(self):
        text='Заявка по новому городскому проекту'
        result=analyze(text,corrections=[{'text':text,'department_id':'culture'}])
        self.assertEqual(result['department_id'],'culture')
        self.assertIn('исправление',result['explanation'])

    def test_spam(self):
        self.assertTrue(is_spam('Казино онлайн бонус прямо сейчас'))
        self.assertFalse(is_spam('Прошу убрать рекламу казино возле школы'))  # complaint should not be discarded

    def test_evaluation_not_training_duplicates(self):
        cases=json.loads(Path(__file__).with_name('quality_cases.json').read_text(encoding='utf-8'))
        train={normalize_text(text) for examples in TRAINING.values() for text in examples}
        self.assertFalse(any(normalize_text(case['text']) in train for case in cases))


class ConnectorTests(unittest.TestCase):
    def test_private_hosts_rejected_before_connection(self):
        for host in ['localhost','metadata.google.internal']:
            with self.assertRaises(connectors.ConnectorError):
                connectors.safe_fetch('https://'+host+'/feed')
        with patch('connectors.socket.getaddrinfo',return_value=[(2,1,6,'',('127.0.0.1',443))]):
            with self.assertRaises(connectors.ConnectorError): connectors.safe_fetch('https://public.example/feed')

    def test_http_credentials_and_nonstandard_ports_rejected(self):
        for url in ['http://example.com/feed','https://user:pass@example.com/','https://example.com:8443/feed']:
            with self.assertRaises(connectors.ConnectorError): connectors.safe_fetch(url)

    def test_rss_read(self):
        data=b'<rss version="2.0"><channel><item><title>Water</title><description>&lt;b&gt;Report&lt;/b&gt;</description><link>https://example.org/1</link><pubDate>Wed, 28 Oct 2026 10:00:00 GMT</pubDate></item></channel></rss>'
        with patch('connectors.safe_fetch',return_value=data):
            rows=connectors.collect_source({'id':'rss','type':'rss','mode':'live','url':'https://example.org/rss'})
        self.assertEqual(rows[0]['text'],'Water Report')
        self.assertFalse(rows[0]['is_private'])

    def test_xml_entities_rejected(self):
        with patch('connectors.safe_fetch',return_value=b'<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><rss/>'):
            with self.assertRaises(connectors.ConnectorError): connectors.collect_source({'id':'rss','type':'rss','mode':'live','url':'https://example.org/rss'})

    def test_json_portal(self):
        with patch('connectors.safe_fetch',return_value=b'{"items":[{"text":"Public report","url":"javascript:alert(1)"}]}'):
            rows=connectors.collect_source({'id':'portal','type':'portal','mode':'live','url':'https://example.org/api'})
        self.assertEqual(rows[0]['url'],'')

    def test_telegram_private_messages_only(self):
        updates={'ok':True,'result':[
            {'update_id':10,'message':{'message_id':1,'chat':{'type':'private'},'text':'Direct report','date':1793181600,'from':{'id':45}}},
            {'update_id':11,'message':{'message_id':2,'chat':{'type':'group'},'text':'Other conversation','date':1793181600}},
        ]}
        source={'id':'direct','type':'direct','mode':'live','official_account_confirmed':True,'token_env':'BOT_ONE'}
        with patch('connectors.safe_fetch',return_value=json.dumps(updates).encode()):
            rows=connectors.collect_source(source,{'BOT_ONE':'123456:'+'a'*30})
        self.assertEqual(len(rows),1)
        self.assertTrue(rows[0]['is_private'])
        self.assertEqual(source['cursor'],12)

    def test_telegram_requires_owner_confirmation(self):
        with self.assertRaises(connectors.ConnectorError):
            connectors.collect_source({'id':'tg','type':'telegram','mode':'live','url':'https://t.me/example'})


if __name__=='__main__': unittest.main()
