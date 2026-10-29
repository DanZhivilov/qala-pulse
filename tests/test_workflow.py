"""Persistent workflow, manual clustering and access boundaries."""
import json
import unittest
from datetime import datetime, timedelta, timezone
from test_integration import Client
import test_integration as support

class WorkflowTests(unittest.TestCase):
    setUpClass=classmethod(support.IntegrationTests.setUpClass.__func__)
    tearDownClass=classmethod(support.IntegrationTests.tearDownClass.__func__)
    def setUp(self):
        self.admin=Client(self.base); self.admin.login()
        self.data=self.admin.call('/api/bootstrap')[1]
        self.public_source=next(s['id'] for s in self.data['sources'] if s['type']!='direct')
        self.direct_source=next(s['id'] for s in self.data['sources'] if s['type']=='direct')
    def create(self,text,private=False):
        status,result=self.admin.call('/api/items','POST',{'text':text,'source_id':self.direct_source if private else self.public_source,'is_private':private})
        self.assertEqual(status,201,result); return result['item']

    def test_01_assignment_deadline_history_and_comments(self):
        item=self.create('Отопление отключено, в доме холодные батареи. Проверка WFA100.')
        self.assertIn('utilities',item['departments'])
        status,people=self.admin.call('/api/assignees'); self.assertEqual(status,200)
        self.assertFalse(any('password' in k for u in people['users'] for k in u))
        deadline=(datetime.now(timezone.utc)-timedelta(hours=1)).isoformat()
        status,result=self.admin.call('/api/items/'+item['id'],'PATCH',{'assignee_id':'department','due_at':deadline,'overdue_reason':'Ожидаем бригаду. Телефон +7 777 123 45 67','resolution_summary':'Проверка специалистом запланирована'})
        self.assertEqual(status,200,result); changed=result['item']
        self.assertEqual(changed['assignee_id'],'department'); self.assertTrue(changed['is_overdue'])
        self.assertNotIn('777 123',changed['overdue_reason']); self.assertTrue(changed['workflow_history'])
        status,result=self.admin.call('/api/items/'+item['id']+'/comments','POST',{'text':'Бригада выехала. ИИН 900101123456'})
        self.assertEqual(status,201,result); self.assertEqual(len(result['item']['comments']),1)
        self.assertNotIn('900101123456',json.dumps(result))
        persisted=self.admin.call('/api/items/'+item['id'])[1]['item']
        self.assertEqual(persisted['due_at'],deadline); self.assertEqual(persisted['comments'],result['item']['comments'])
        history=self.admin.call('/api/items/'+item['id']+'/history')[1]['history']
        self.assertTrue(any(h['action']=='item.updated' and 'due_at' in h['changes'] for h in history))
        self.assertTrue(any(h['action']=='comment.added' for h in history))
        self.assertEqual(self.admin.call('/api/items/'+item['id'],'PATCH',{'due_at':'yesterday'})[0],400)
        self.assertEqual(self.admin.call('/api/items/'+item['id'],'PATCH',{'assignee_id':'viewer'})[0],400)

    def test_02_permissions_and_private_workflow(self):
        private=self.create('Частное обращение WFPrivate10: отопление не работает.',True)
        result=self.admin.call('/api/items/'+private['id']+'/comments','POST',{'text':'WFSECRET-COMMENT ИИН 900101123456'})
        self.assertEqual(result[0],201,result)
        viewer=Client(self.base); viewer.login('viewer')
        self.assertEqual(viewer.call('/api/items/'+private['id'])[0],404)
        self.assertEqual(viewer.call('/api/items/'+private['id']+'/comments','POST',{'text':'attempt'})[0],403)
        self.assertEqual(viewer.call('/api/assignees')[0],403)
        public=self.create('В школе нужны учебники, обучение детей. WFSchool10.')
        staff=Client(self.base); staff.login('department')
        self.assertEqual(staff.call('/api/items/'+public['id']+'/comments','POST',{'text':'attempt'})[0],404)
        self.assertTrue(all(u['department_id']=='utilities' and u['role']=='department' for u in staff.call('/api/assignees')[1]['users']))
        for fmt in ('csv','docx','pdf'):
            status,raw=self.admin.call('/api/export?format='+fmt); self.assertEqual(status,200)
            self.assertNotIn(b'WFSECRET-COMMENT',raw)
        self.assertNotIn('WFSECRET-COMMENT',json.dumps(self.admin.call('/api/chat','POST',{'question':'WFSECRET-COMMENT'})[1]))
        from pathlib import Path
        for path in Path(self.temp.name).glob('assistant.sqlite3*'):
            self.assertNotIn(b'WFSECRET-COMMENT',path.read_bytes())

    def test_03_manual_merge_split_and_privacy(self):
        a=self.create('Не работает отопление улица Отдельная 41. MergeWF1')
        b=self.create('Нет воды улица Другая 92. MergeWF2')
        self.assertNotEqual(a['cluster_id'],b['cluster_id'])
        status,result=self.admin.call('/api/clusters/merge','POST',{'cluster_ids':[a['cluster_id'],b['cluster_id']],'title':'Проверка коммуникаций'})
        self.assertEqual(status,200,result); merged=result['cluster_id']
        self.assertTrue(all(i['manual_cluster_id']==merged for i in result['items']))
        self.assertTrue(all(i['cluster_title']=='Проверка коммуникаций' for i in result['items']))
        # A normal workflow edit must not undo the cluster override.
        status,edited=self.admin.call('/api/items/'+a['id'],'PATCH',{'department_id':'utilities','status':'assigned'})
        self.assertEqual(status,200,edited); self.assertEqual(edited['item']['cluster_id'],merged)
        status,split=self.admin.call('/api/clusters/'+merged+'/split','POST',{'item_ids':[b['id']],'title':'Отдельная авария'})
        self.assertEqual(status,200,split); self.assertNotEqual(split['cluster_id'],merged)
        a=self.admin.call('/api/items/'+a['id'])[1]['item']; b=self.admin.call('/api/items/'+b['id'])[1]['item']
        self.assertNotEqual(a['cluster_id'],b['cluster_id']); self.assertTrue(a['manual_cluster_id']); self.assertTrue(b['manual_cluster_id'])
        private=self.create('WFPrivateMerge: частное сообщение про поликлинику.',True)
        self.assertEqual(self.admin.call('/api/clusters/merge','POST',{'cluster_ids':[a['cluster_id'],private['cluster_id']]})[0],400)
        staff=Client(self.base); staff.login('department')
        self.assertEqual(staff.call('/api/clusters/merge','POST',{'cluster_ids':[a['cluster_id'],b['cluster_id']]})[0],403)

    def test_04_free_structured_summary_and_comparison(self):
        status,response=self.admin.call('/api/chat','POST',{'question':'Compare public submissions over the last week','lang':'en'})
        self.assertEqual(status,200,response); self.assertEqual(response['engine'],'local-retrieval')
        self.assertTrue(response['events']); comparison=response['comparison']; self.assertIsNotNone(comparison)
        public={item['id']:item for item in self.admin.call('/api/bootstrap')[1]['items'] if not item.get('is_private')}
        start=datetime.fromisoformat(comparison['current_from']); end=datetime.fromisoformat(comparison['current_to'])
        expected=[i for i in public.values() if start<=datetime.fromisoformat(i['published_at'].replace('Z','+00:00'))<end]
        self.assertEqual(comparison['current_count'],len(expected))
        self.assertIn('Equal-period comparison',response['answer'])
        for event in response['events']:
            self.assertTrue(event['citations'])
            for citation in event['citations']:
                self.assertIn(citation['id'],public); self.assertEqual(citation['text'],public[citation['id']]['text'][:250])
        status,digest=self.admin.call('/api/digest?period=week&lang=kk')
        self.assertEqual(status,200,digest); self.assertEqual(digest['engine'],'local-event-summary')
        self.assertTrue(digest['events']); self.assertIn('кезеңдерді салыстыру',digest['text'])
        self.assertTrue(all(c['id'] in public for c in digest['citations']))

    def test_05_source_test_is_read_only_and_excludes_direct(self):
        before=self.admin.call('/api/bootstrap')[1]
        source=next(s for s in before['sources'] if s['id']==self.public_source)
        status,result=self.admin.call('/api/sources/'+self.public_source+'/test','POST',{})
        self.assertEqual(status,200,result); self.assertEqual(result['mode'],'demo')
        self.assertIn('не проверялось',result['message'])
        after=self.admin.call('/api/bootstrap')[1]
        self.assertEqual(len(before['items']),len(after['items']))
        self.assertEqual(source, next(s for s in after['sources'] if s['id']==self.public_source))
        self.assertTrue(all(not row.get('is_private') for row in result['sample']))
        self.assertEqual(self.admin.call('/api/sources/'+self.direct_source+'/test','POST',{})[0],501)
        viewer=Client(self.base); viewer.login('viewer')
        self.assertEqual(viewer.call('/api/sources/'+self.public_source+'/test','POST',{})[0],403)

    def test_06_historical_digest_uses_previous_equal_period(self):
        start=(datetime.now(timezone.utc)-timedelta(days=30)).replace(hour=0,minute=0,second=0,microsecond=0)
        for offset in (-1,0,1):
            stamp=(start+timedelta(days=offset,hours=12)).isoformat()
            status,result=self.admin.call('/api/items','POST',{'text':f'Историческая проверка отопления WFHISTORY{offset}', 'source_id':self.public_source,'published_at':stamp})
            self.assertEqual(status,201,result)
        query=f"?from={start.date()}&to={(start+timedelta(days=1)).date()}&q=WFHISTORY&lang=en"
        status,result=self.admin.call('/api/digest'+query)
        self.assertEqual(status,200,result)
        self.assertEqual(result['comparison']['current_count'],2)
        self.assertEqual(result['comparison']['previous_count'],1)
        status,answer=self.admin.call('/api/chat','POST',{'question':'Compare public submissions over the last week','filters':{'from':str(start.date()),'to':str((start+timedelta(days=1)).date()),'q':'WFHISTORY'},'lang':'en'})
        self.assertEqual(status,200,answer)
        self.assertEqual(answer['comparison']['current_count'],2)
        self.assertEqual(answer['comparison']['previous_count'],1)

if __name__=='__main__': unittest.main(verbosity=2)
