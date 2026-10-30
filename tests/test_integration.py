"""Acceptance and privacy boundary tests against a fresh local server."""
import base64
import csv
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
import zipfile
import urllib.error
import urllib.request
import http.cookiejar

ROOT = Path(__file__).resolve().parents[1]

class Client:
    def __init__(self, base):
        self.base = base
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))
    def call(self, path, method='GET', data=None):
        body = None if data is None else json.dumps(data).encode()
        req = urllib.request.Request(self.base + path, data=body, method=method,
            headers={'Content-Type':'application/json', 'Origin':self.base})
        try:
            with self.opener.open(req, timeout=30) as response:
                raw = response.read()
                return response.status, json.loads(raw) if 'application/json' in response.headers.get('Content-Type','') else raw
        except urllib.error.HTTPError as error:
            raw = error.read()
            try: raw = json.loads(raw)
            except ValueError: pass
            return error.code, raw
    def login(self, username='admin'):
        status, data = self.call('/api/login','POST',{'username':username,'password':'demo-2026'})
        assert status == 200, (status,data)
        return data

class IntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        test_root=ROOT/'test-results'; test_root.mkdir(exist_ok=True)
        cls.temp = tempfile.TemporaryDirectory(prefix='qala-test-',dir=test_root)
        sock = socket.socket(); sock.bind(('127.0.0.1',0)); cls.port = sock.getsockname()[1]; sock.close()
        cls.base = f'http://127.0.0.1:{cls.port}'
        env = dict(os.environ, APP_DATA_DIR=cls.temp.name, PORT=str(cls.port), HOST='127.0.0.1', DEMO_MODE='true')
        cls.log = open(Path(cls.temp.name)/'server.log','w',encoding='utf-8')
        cls.process = subprocess.Popen([sys.executable,str(ROOT/'backend'/'app.py')],cwd=ROOT,env=env,stdout=cls.log,stderr=cls.log)
        for _ in range(150):
            try:
                if Client(cls.base).call('/api/health')[0] == 200: break
            except Exception: pass
            if cls.process.poll() is not None: break
            time.sleep(.1)
        else:
            cls.process.terminate(); cls.process.wait(timeout=10); cls.log.close()
            raise RuntimeError('Server did not start or local connections are blocked')
        if cls.process.poll() is not None:
            cls.log.flush(); raise RuntimeError((Path(cls.temp.name)/'server.log').read_text())
    @classmethod
    def tearDownClass(cls):
        cls.process.terminate(); cls.process.wait(timeout=10); cls.log.close()
        if not Path(cls.temp.name).resolve().is_relative_to((ROOT/'test-results').resolve()):
            raise RuntimeError('Refusing cleanup outside test workspace')
        cls.temp.cleanup()
    def setUp(self):
        self.admin=Client(self.base); self.admin.login()
    def bootstrap(self, client=None):
        status,data=(client or self.admin).call('/api/bootstrap'); self.assertEqual(status,200,data); return data
    def test_01_authentication(self):
        client=Client(self.base)
        self.assertEqual(client.call('/api/bootstrap')[0],401)
        self.assertNotEqual(client.call('/api/login','POST',{'username':'admin','password':'wrong'})[0],200)
        client.login(); self.assertEqual(client.call('/api/bootstrap')[0],200)
        self.assertEqual(client.call('/api/logout','POST',{})[0],200)
        self.assertEqual(client.call('/api/bootstrap')[0],401)
    def test_02_seed_sources_and_analysis(self):
        data=self.bootstrap(); self.assertGreaterEqual(len(data['items']),80)
        self.assertGreaterEqual(len({i['source_id'] for i in data['items'] if not i.get('is_private')}),3)
        self.assertGreaterEqual(len(data['departments']),11)
        for item in data['items']:
            self.assertIn(item['sentiment'],['negative','neutral','positive'])
            self.assertTrue(0 <= item['confidence'] <= 1)
            self.assertTrue(-1 <= item['sentiment_score'] <= 1)
            self.assertTrue(item['department_id']); self.assertTrue(item['explanation'])
    def test_03_direct_privacy_and_encryption(self):
        data=self.bootstrap(); direct=next(s for s in data['sources'] if s['type']=='direct')
        secret='Личное обращение ПриватныйМаркерQX: ИИН 900101123456, телефон +7 777 123 45 67. Нет отопления.'
        status,result=self.admin.call('/api/items','POST',{'text':secret,'source_id':direct['id'],'is_private':True})
        self.assertIn(status,[200,201],result)
        payload=json.dumps(self.bootstrap(),ensure_ascii=False)
        self.assertNotIn('900101123456',payload); self.assertNotIn('+7 777 123 45 67',payload)
        viewer=Client(self.base); viewer.login('viewer')
        visible=self.bootstrap(viewer)
        self.assertFalse(any(i.get('is_private') for i in visible['items']))
        self.assertNotIn('ПриватныйМаркерQX',json.dumps(visible,ensure_ascii=False))
        raw=b''.join(p.read_bytes() for p in Path(self.temp.name).rglob('*') if p.is_file() and ('.sqlite' in p.name or '.db' in p.name))
        self.assertTrue(raw)
        self.assertNotIn(b'900101123456',raw)
        for fmt in ['csv','xlsx','docx','pdf']:
            status,content=self.admin.call('/api/export?format='+fmt)
            self.assertEqual(status,200,(fmt,content))
            self.assertIsInstance(content,bytes)
            self.assertNotIn('ПриватныйМаркерQX'.encode(),content)
            if fmt in ['xlsx','docx']:
                with zipfile.ZipFile(io.BytesIO(content)) as archive:
                    uncompressed=b''.join(archive.read(n) for n in archive.namelist() if n.endswith('.xml'))
                self.assertNotIn('ПриватныйМаркерQX'.encode(),uncompressed)
        status,answer=self.admin.call('/api/chat','POST',{'question':'ПриватныйМаркерQX'})
        self.assertEqual(status,200,answer)
        self.assertFalse(any(c.get('is_private') for c in answer.get('citations',[])))
        self.assertFalse(any('ПриватныйМаркерQX' in c.get('text','') for c in answer.get('citations',[])))
    def test_04_roles_and_scope(self):
        viewer=Client(self.base); viewer.login('viewer')
        any_item=self.bootstrap()['items'][0]
        self.assertIn(viewer.call('/api/items/'+str(any_item['id']),'PATCH',{'status':'resolved'})[0],[401,403])
        self.assertIn(viewer.call('/api/settings','PATCH',{'city':'forbidden'})[0],[401,403])
        staff=Client(self.base); staff.login('department'); data=self.bootstrap(staff)
        department=str(data['user']['department_id'])
        self.assertTrue(all(department in [str(x) for x in i.get('departments',[i['department_id']])] for i in data['items']))
        outside=next(i for i in self.bootstrap()['items'] if department not in [str(x) for x in i.get('departments',[i['department_id']])])
        self.assertIn(staff.call('/api/items/'+str(outside['id']),'PATCH',{'status':'resolved'})[0],[403,404])
    def test_05_ingest_dedupe_and_workflow(self):
        source=next(s for s in self.bootstrap()['sources'] if s['type']!='direct')
        row={'text':'На улице Тестовая 987 не работает светофор. Опасно переходить дорогу. Проверка QX921.','source_id':source['id']}
        status,result=self.admin.call('/api/items','POST',row); self.assertIn(status,[200,201],result)
        identifier=result['item']['id']
        status,duplicate=self.admin.call('/api/items','POST',row); self.assertIn(status,[200,201,409],duplicate)
        if status!=409: self.assertTrue(duplicate.get('duplicate'),duplicate)
        for state in ['assigned','in_progress','resolved','closed']:
            status,result=self.admin.call('/api/items/'+str(identifier),'PATCH',{'status':state})
            self.assertEqual(status,200,result); self.assertEqual(result['item']['status'],state)
        self.assertNotEqual(self.admin.call('/api/items/'+str(identifier),'PATCH',{'status':'invalid'})[0],200)
        self.assertIn(self.admin.call('/api/items/'+str(identifier),'DELETE')[0],[200,204])
    def test_06_import_and_safe_csv(self):
        source=next(s for s in self.bootstrap()['sources'] if s['type']!='direct')
        rows=[{'text':'=1+1 Проверка экспорта QX734 и поликлиника','source_id':source['id']}, {'text':'Спасибо за ремонт детской площадки QX735','source_id':source['id']}]
        status,result=self.admin.call('/api/import','POST',{'rows':rows}); self.assertEqual(status,200,result)
        self.assertGreaterEqual(result['created'],2)
        status,raw=self.admin.call('/api/export?format=csv'); self.assertEqual(status,200)
        parsed=list(csv.reader(io.StringIO(raw.decode('utf-8-sig')),delimiter=';'))
        for row in parsed:
            for cell in row: self.assertFalse(cell.startswith(('=','+','@')),cell)
    def test_06b_import_routes_require_admin(self):
        source=next(s for s in self.bootstrap()['sources'] if s['type']!='direct')
        rows=[{'text':'Тест полномочий импорта JSON QXRole827: не работает освещение.','source_id':source['id']}]
        csv_data=io.StringIO()
        writer=csv.DictWriter(csv_data,fieldnames=['text','source_id'])
        writer.writeheader(); writer.writerow({'text':'Тест полномочий импорта CSV QXRole828: требуется ремонт тротуара.','source_id':source['id']})
        routes=[('/api/import',{'rows':rows}),('/api/import-file',{
            'filename':'permissions.csv','content_base64':base64.b64encode(csv_data.getvalue().encode('utf-8')).decode()})]
        before={item['id'] for item in self.bootstrap()['items']}
        for role in ['analyst','department','viewer']:
            client=Client(self.base); client.login(role)
            for route,payload in routes:
                with self.subTest(role=role,route=route):
                    status,result=client.call(route,'POST',payload)
                    self.assertEqual(status,403,result)
        self.assertEqual({item['id'] for item in self.bootstrap()['items']},before)
        for route,payload in routes:
            with self.subTest(role='admin',route=route):
                status,result=self.admin.call(route,'POST',payload)
                self.assertEqual(status,200,result); self.assertEqual(result['created'],1,result)

    def test_07_admin_settings_and_users(self):
        status,result=self.admin.call('/api/settings','PATCH',{'city':'Демо город','confidence_threshold':0.65})
        self.assertEqual(status,200,result)
        self.assertEqual(self.bootstrap()['settings']['city'],'Демо город')
        self.assertNotEqual(self.admin.call('/api/settings','PATCH',{'confidence_threshold':1.5})[0],200)
        status,result=self.admin.call('/api/users','POST',{'username':'testviewer','name':'Тестовый просмотр','role':'viewer','password':'LongTestPassword!921'})
        self.assertIn(status,[200,201],result)
        status,users=self.admin.call('/api/users'); self.assertEqual(status,200,users)
        serialized=json.dumps(users); self.assertNotIn('LongTestPassword',serialized); self.assertNotIn('password_hash',serialized)
    def test_08_grounding_export_and_performance(self):
        before=time.perf_counter(); data=self.bootstrap(); elapsed=time.perf_counter()-before
        self.assertLess(elapsed,3)
        status,result=self.admin.call('/api/chat','POST',{'question':'Какие главные жалобы по ЖКХ за последнюю неделю?'})
        self.assertEqual(status,200,result); self.assertTrue(result['answer'])
        public={str(i['id']) for i in data['items'] if not i.get('is_private')}
        self.assertTrue(all(str(c['id']) in public for c in result['citations']))
        status,digest=self.admin.call('/api/digest?period=week'); self.assertEqual(status,200,digest); self.assertTrue(digest['text'])
        for fmt,magic in [('xlsx',b'PK'),('docx',b'PK'),('pdf',b'%PDF')]:
            status,raw=self.admin.call('/api/export?format='+fmt); self.assertEqual(status,200); self.assertTrue(raw.startswith(magic))
    def test_09_webhook_auth_and_csrf(self):
        client=Client(self.base)
        status,_=client.call('/api/webhooks/telegram','POST',{'message':{'text':'forged','chat':{'type':'private','id':123}}})
        self.assertIn(status,[401,403,503])
        request=urllib.request.Request(self.base+'/api/items',data=b'{}',method='POST',headers={'Origin':'https://evil.invalid','Content-Type':'application/json'})
        with self.assertRaises(urllib.error.HTTPError) as caught: self.admin.opener.open(request)
        self.assertIn(caught.exception.code,[400,403])

    def test_10_export_filters_and_xlsx_import(self):
        from openpyxl import Workbook
        source=next(s for s in self.bootstrap()['sources'] if s['type']!='direct')
        workbook=Workbook(); sheet=workbook.active
        sheet.append(['text','source_id','published_at'])
        sheet.append(['Не работает библиотека: проверка загрузки QX882',source['id'],None])
        binary=io.BytesIO(); workbook.save(binary)
        status,result=self.admin.call('/api/import-file','POST',{'filename':'sample.xlsx','content_base64':base64.b64encode(binary.getvalue()).decode()})
        self.assertEqual(status,200,result); self.assertEqual(result['created'],1)
        status,raw=self.admin.call('/api/export?format=csv&sentiment=negative&priority=high')
        self.assertEqual(status,200)
        records=list(csv.DictReader(io.StringIO(raw.decode('utf-8-sig')),delimiter=';'))
        for row in records:
            self.assertEqual(row['Тональность'],'negative'); self.assertEqual(row['Приоритет'],'high')

    def test_11_user_deactivation_invalidates_sessions(self):
        status,result=self.admin.call('/api/users','POST',{'username':'temporaryoperator','role':'viewer','password':'TestPassword!9021'})
        self.assertEqual(status,201,result); ident=result['user']['id']
        account=Client(self.base)
        self.assertEqual(account.call('/api/login','POST',{'username':'temporaryoperator','password':'TestPassword!9021'})[0],200)
        status,result=self.admin.call('/api/users/'+ident,'PATCH',{'enabled':False})
        self.assertEqual(status,200,result)
        self.assertEqual(account.call('/api/bootstrap')[0],401)
        self.assertEqual(account.call('/api/login','POST',{'username':'temporaryoperator','password':'TestPassword!9021'})[0],401)
        self.assertEqual(self.admin.call('/api/users/admin','PATCH',{'enabled':False})[0],400)
        self.assertEqual(self.admin.call('/api/users/admin','PATCH',{'role':'viewer'})[0],400)

    def test_12_weekly_reports_are_scoped(self):
        status,result=self.admin.call('/api/reports'); self.assertEqual(status,200,result)
        self.assertGreaterEqual(len(result['reports']),11)
        self.assertTrue(all(r['engine']=='local-aggregate-summary' for r in result['reports']))
        staff=Client(self.base); staff.login('department')
        department=self.bootstrap(staff)['user']['department_id']
        status,result=staff.call('/api/reports'); self.assertEqual(status,200,result)
        self.assertTrue(all(r['department_id']==department for r in result['reports']))
        viewer=Client(self.base); viewer.login('viewer'); self.assertEqual(viewer.call('/api/reports')[0],403)
        self.assertEqual(self.admin.call('/api/alerts')[1]['external_notifications_configured'],False)

    def test_13_localized_chat_and_semantic_queries(self):
        queries=[('en','What are the main complaints about schools in the last week?','Found'),('kk','Соңғы аптада мектептер бойынша қандай шағымдар бар?','ашық өтініш табылды')]
        data=self.bootstrap(); public={str(i['id']):i for i in data['items'] if not i.get('is_private')}
        for lang,question,marker in queries:
            status,result=self.admin.call('/api/chat','POST',{'question':question,'lang':lang})
            self.assertEqual(status,200,result); self.assertEqual(result['lang'],lang)
            self.assertIn(marker,result['answer']); self.assertNotIn('Найдено',result['answer'])
            self.assertTrue(result['citations'],result)
            for citation in result['citations']:
                item=public[str(citation['id'])]
                self.assertIn('education',item['departments']); self.assertEqual(item['sentiment'],'negative')
                self.assertEqual(citation['text'],item['text'][:250])
            status,empty=self.admin.call('/api/chat','POST',{'question':'NonexistentMarkerZYX','lang':lang})
            self.assertEqual(status,200,empty); self.assertFalse(empty['citations']); self.assertNotIn('По вашему',empty['answer'])

    def test_14_localized_digest_and_reports(self):
        for lang,marker,department in [('en','Weekly summary','Education'),('kk','Бір апталық қорытынды','Білім беру')]:
            status,result=self.admin.call('/api/digest?period=week&lang='+lang)
            self.assertEqual(status,200,result); self.assertEqual(result['lang'],lang)
            self.assertIn(marker,result['text']); self.assertIn(department,result['text'])
            self.assertNotIn('Сводка за',result['text']); self.assertNotIn('Образование',result['text'])
            status,result=self.admin.call('/api/reports?lang='+lang)
            self.assertEqual(status,200,result)
            education=next(r for r in result['reports'] if r['department_id']=='education')
            self.assertEqual(education['department_name'],department)
            self.assertNotIn('Публичных обращений',education['text'])

if __name__=='__main__': unittest.main(verbosity=2)
