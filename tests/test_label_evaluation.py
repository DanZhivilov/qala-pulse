import json
from pathlib import Path
import sys
import tempfile
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from evaluate_labels import load_labels,evaluate_rows,metrics

class LabelEvaluationTests(unittest.TestCase):
    def test_csv_with_bom_and_semicolon(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent,prefix='.eval-test-') as directory:
            self.assertTrue(Path(directory).resolve().is_relative_to(Path(__file__).resolve().parent))
            path=Path(directory)/'labels.csv'
            path.write_text('\ufeffid;text;department_id;sentiment;language\na;В доме нет воды;utilities;negative;ru\n',encoding='utf-8')
            records=load_labels(path)
            self.assertEqual(records[0]['id'],'a')
            self.assertEqual(records[0]['language'],'ru')

    def test_jsonl_import_and_invalid_labels(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent,prefix='.eval-test-') as directory:
            self.assertTrue(Path(directory).resolve().is_relative_to(Path(__file__).resolve().parent))
            path=Path(directory)/'labels.jsonl'
            path.write_text(json.dumps({'text':'Мектепке сұрақ','department_id':'education','sentiment':'neutral'},ensure_ascii=False)+'\n',encoding='utf-8')
            self.assertEqual(len(load_labels(path)),1)
            path.write_text(json.dumps({'text':'Message','department_id':'missing','sentiment':'neutral'}),encoding='utf-8')
            with self.assertRaises(ValueError):load_labels(path)

    def test_report_omits_text_and_does_not_certify_user_claims(self):
        records=[{'id':'private-label-1','text':'В доме нет воды. Контакт +7 700 123 45 67','department_id':'utilities','sentiment':'negative','language':'ru'}]
        report=evaluate_rows(records,dataset_kind='real')
        serialized=json.dumps(report,ensure_ascii=False)
        self.assertNotIn('700 123',serialized)
        self.assertNotIn('text',report['predictions'][0])
        self.assertFalse(report['dataset_provenance_verified'])
        self.assertFalse(report['real_world_acceptance_claimed'])

    def test_training_overlap_is_flagged(self):
        report=evaluate_rows([{'id':'copied-training','text':'Школе требуются учителя математики и новые учебники','department_id':'education','sentiment':'neutral'}])
        self.assertEqual(report['training_overlap_ids'],['copied-training'])
        self.assertEqual(report['held_out_status'],'not_held_out_training_overlap')

    def test_confusion_and_confidence_interval(self):
        result=metrics(['negative','negative','positive','neutral'],['negative','positive','positive','neutral'])
        self.assertEqual(result['accuracy'],.75)
        self.assertEqual(result['confusion_matrix']['negative']['positive'],1)
        self.assertLess(result['accuracy_wilson95'][0],.75)
        self.assertGreater(result['accuracy_wilson95'][1],.75)

if __name__=='__main__':unittest.main(verbosity=2)
