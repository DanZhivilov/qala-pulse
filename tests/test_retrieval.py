"""Independent behavior regressions; synthetic checks are not corpus validation."""
from copy import deepcopy
from datetime import datetime,timedelta,timezone
from pathlib import Path
import sys
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'backend'))
from retrieval import (canonical_terms,extract_location,normalize_address,rank_items,
                       choose_cluster,reconcile_clusters,find_near_duplicates)
from nlp import analyze

BASE=datetime(2026,10,29,12,tzinfo=timezone.utc)
def row(ident,text,days=0,**extra):
    return {'id':ident,'text':text,'published_at':(BASE+timedelta(days=days)).isoformat(),
            'department_id':'utilities','cluster_id':'existing-'+ident,'is_private':False,**extra}

class RetrievalTests(unittest.TestCase):
    def test_bilingual_street_and_building_normalization(self):
        russian=normalize_address('ул. Абая, д. 12')
        self.assertEqual(russian,normalize_address('улица Абая 12'))
        self.assertEqual(russian,normalize_address('Абай көшесі 12 үй'))
        self.assertNotEqual(russian,normalize_address('Абай көшесі 12а'))
        self.assertEqual(normalize_address('проспект Сатпаева 4'),normalize_address('Сатпаев даңғылы 4'))

    def test_address_extraction_does_not_guess_coordinates(self):
        self.assertEqual(extract_location('У нас во дворе очередная непонятная ситуация')['precision'],'unknown')
        self.assertEqual(extract_location('Школа № 18')['key'],'school:18')
        self.assertEqual(extract_location('Мектеп №18')['key'],'school:18')

    def test_canonical_synonyms_cross_language(self):
        self.assertIn('lighting',canonical_terms('Көшедегі жарықтандыру жүйесін тексеріңіз'))
        self.assertIn('lighting',canonical_terms('Уличные фонари погасли'))
        self.assertIn('preschool',canonical_terms('Балабақшадағы бос орындар'))

    def test_ranking_uses_kazakh_synonym_and_location(self):
        records=[row('water','Вода отсутствует, ул. Абая 10'),row('warm','Холодные радиаторы, отопление отключено, ул. Абая 10'),row('elsewhere','Нет отопления, ул. Абая 15')]
        ranked=rank_items('Абай көшесі 10 үйде жылу туралы',records)
        self.assertEqual(ranked[0]['item']['id'],'warm')
        self.assertIn('heating',ranked[0]['matched_terms'])
        self.assertEqual(ranked[0]['explanation']['method'],'lexical_tfidf_synonyms')

    def test_direct_never_in_default_retrieval(self):
        records=[row('public','Нет воды в доме'),row('private','Нет воды в доме',is_private=True),row('typed','Нет воды в доме',source_type='direct')]
        ranked=rank_items('воды',records)
        self.assertEqual([result['item']['id'] for result in ranked],['public'])

    def test_empty_query_and_input_immutability(self):
        records=[row('a','На улице Абая 4 прорвало водопровод')]
        before=deepcopy(records)
        self.assertEqual(rank_items('',records),[])
        rank_items('Су құбыры',records)
        choose_cluster(row('b','Абай көшесі 4 су жоқ',days=1),records)
        self.assertEqual(records,before)

    def test_same_explicit_place_topic_and_time_group(self):
        first=row('a','Нет отопления, ул. Абая 12')
        second=row('b','Абай көшесі 12 үйде жылу жоқ',days=1)
        proposal=choose_cluster(second,[first])
        self.assertEqual(proposal['cluster_id'],first['cluster_id'])
        self.assertEqual(proposal['reason'],'same_explicit_location_and_topic')

    def test_other_building_old_event_and_other_problem_do_not_group(self):
        first=row('a','Нет отопления, ул. Абая 12')
        for record in [row('b','Нет отопления, ул. Абая 14'),row('c','Нет отопления, ул. Абая 12',days=40),row('d','Нет воды, ул. Абая 12')]:
            with self.subTest(id=record['id']):self.assertNotEqual(choose_cluster(record,[first])['cluster_id'],first['cluster_id'])

    def test_district_and_synonym_alone_are_insufficient(self):
        first=row('a','Возле дома холодные радиаторы',district='Северный')
        second=row('b','Жылу жоқ',days=1,district='Северный')
        self.assertNotEqual(choose_cluster(second,[first])['cluster_id'],first['cluster_id'])

    def test_privacy_and_manual_split_are_hard_boundaries(self):
        public=row('a','Нет воды, ул. Абая 12')
        private=row('b','Нет воды, ул. Абая 12',is_private=True)
        self.assertNotEqual(choose_cluster(private,[public])['cluster_id'],public['cluster_id'])
        manual={**public,'manual_cluster_id':'operator-split-1'}
        result=reconcile_clusters([manual,row('c','Нет воды, ул. Абая 12')])
        self.assertEqual(result['a']['cluster_id'],'operator-split-1')
        self.assertNotEqual(result['c']['cluster_id'],'operator-split-1')

    def test_anchor_prevents_indefinite_rolling_incident(self):
        records=[row('a','Нет воды, ул. Абая 12'),row('b','Нет воды, ул. Абая 12',days=20),row('c','Нет воды, ул. Абая 12',days=40)]
        result=reconcile_clusters(records,window_days=30)
        self.assertEqual(result['a']['cluster_id'],result['b']['cluster_id'])
        self.assertNotEqual(result['a']['cluster_id'],result['c']['cluster_id'])

    def test_near_duplicate_is_advisory_and_time_limited(self):
        first=row('a','На улице Абая 12 нет воды третий день, просим провести проверку.')
        second=row('b','На улице Абая 12 нет воды третий день, просим провести проверку! https://example.org/1',days=1)
        result=find_near_duplicates(second,[first])
        self.assertEqual(result[0]['id'],'a');self.assertTrue(result[0]['advisory'])
        self.assertEqual(find_near_duplicates({**second,'published_at':(BASE+timedelta(days=10)).isoformat()},[first]),[])

    def test_paraphrases_are_not_automatically_duplicates(self):
        first=row('a','На улице Абая 12 отсутствует отопление, батареи холодные.')
        second=row('b','Абай көшесі 12 үйде жылу жоқ, балалар тоңып отыр.',days=1)
        self.assertEqual(find_near_duplicates(second,[first]),[])

    def test_basic_negation_regression(self):
        self.assertEqual(analyze('Спасибо за ремонт дороги, больше нет ям!')['sentiment'],'positive')
        self.assertEqual(analyze('Рахмет, енді қауіп жоқ!')['sentiment'],'positive')

if __name__=='__main__':unittest.main(verbosity=2)
