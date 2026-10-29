"""Fixture-based connector contract and network-boundary tests. No remote requests."""
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'backend'))
import connectors

class ConnectorTests(unittest.TestCase):
    def test_rss_preserves_original_date_and_url(self):
        xml=b'''<rss version="2.0"><channel><item><title>Road repair</title><description>&lt;b&gt;Please help&lt;/b&gt;</description><link>https://example.org/42</link><pubDate>Thu, 29 Oct 2026 09:00:00 GMT</pubDate></item></channel></rss>'''
        with patch.object(connectors,'safe_fetch',return_value=xml):
            rows=connectors.collect_source({'id':'rss1','type':'rss','mode':'live','url':'https://example.org/rss'})
        self.assertEqual(len(rows),1); self.assertEqual(rows[0]['url'],'https://example.org/42')
        self.assertTrue(rows[0]['published_at'].startswith('2026-10-29'))
        self.assertNotIn('<b>',rows[0]['text']); self.assertFalse(rows[0]['is_private'])
    def test_atom(self):
        xml=b'''<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>School</title><summary>Waiting for repair</summary><link href="https://example.org/1"/><updated>2026-10-29T09:00:00Z</updated></entry></feed>'''
        with patch.object(connectors,'safe_fetch',return_value=xml):
            rows=connectors.collect_source({'id':'rss1','type':'rss','mode':'live','url':'https://example.org/rss'})
        self.assertEqual(len(rows),1); self.assertEqual(rows[0]['url'],'https://example.org/1')
    def test_portal_and_keyword_filter(self):
        payload={'items':[{'text':'Road pothole','author_id':'private-id'},{'text':'Library open'}]}
        with patch.object(connectors,'safe_fetch',return_value=json.dumps(payload).encode()):
            rows=connectors.collect_source({'id':'portal1','type':'portal','mode':'live','url':'https://example.org/feed','keywords':['pothole']})
        self.assertEqual(len(rows),1); self.assertEqual(rows[0]['source_id'],'portal1')
    def test_no_private_networks(self):
        for address in ['127.0.0.1','10.0.0.2','169.254.169.254','::1','192.168.1.1']:
            with self.subTest(address=address),patch.object(connectors.socket,'getaddrinfo',return_value=[(2,1,6,'',(address,443))]):
                with self.assertRaises(connectors.ConnectorError): connectors._public_addresses('feed.example')
        for url in ['http://example.org/feed','file:///secret','https://user:password@example.org','https://example.org:444']:
            with self.subTest(url=url),self.assertRaises(connectors.ConnectorError): connectors.safe_fetch(url)
    def test_no_external_xml_entities(self):
        payload=b'<!DOCTYPE rss [<!ENTITY x SYSTEM "file:///secret">]><rss><channel/></rss>'
        with patch.object(connectors,'safe_fetch',return_value=payload):
            with self.assertRaises(connectors.ConnectorError): connectors.collect_source({'id':'x','type':'rss','mode':'live','url':'https://example.org'})
    def test_telegram_owner_and_channel_boundary(self):
        source={'id':'tg1','type':'telegram','mode':'live','url':'https://t.me/owned_channel','official_account_confirmed':True}
        payload={'ok':True,'result':[{'update_id':1,'channel_post':{'message_id':7,'date':1793260800,'text':'Public message','chat':{'type':'channel','username':'owned_channel'}}},{'update_id':2,'message':{'message_id':8,'date':1793260800,'text':'Private message','chat':{'type':'private','id':12}}},{'update_id':3,'channel_post':{'message_id':9,'date':1793260800,'text':'Unconfigured channel','chat':{'type':'channel','username':'another_channel'}}}]}
        with patch.object(connectors,'safe_fetch',return_value=json.dumps(payload).encode()):
            rows=connectors.collect_source(source,{'telegram_token':'123456:abcdefghijklmnopqrstuv'})
        self.assertEqual(len(rows),1); self.assertFalse(rows[0]['is_private']); self.assertEqual(source['cursor'],4)
        self.assertEqual(rows[0]['url'],'https://t.me/owned_channel/7')
        source['official_account_confirmed']=False
        with self.assertRaises(connectors.ConnectorError): connectors.collect_source(source,{})

if __name__=='__main__': unittest.main(verbosity=2)
