"""The workspace help manual: intent detection and the local fallback answer."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'backend'))
import guide  # noqa: E402


class GuideTests(unittest.TestCase):
    def test_how_to_questions_are_told_apart_from_data_questions(self):
        for question in ('Как мне передать задание подразделению?', 'Как выгрузить отчёт в Excel?', 'как закрыть обращение жителя', 'Тапсырманы бөлімге қалай беремін?'):
            self.assertTrue(guide.is_help(question), question)
        for question in ('Какие главные жалобы по ЖКХ за неделю?', 'где больше всего жалоб', 'Покажи негатив по школам'):
            self.assertFalse(guide.is_help(question), question)

    def test_local_answer_picks_the_matching_section_and_role_note(self):
        answer = guide.local_answer('как передать задание подразделению', 'department')
        self.assertTrue(answer.startswith('Передать обращение подразделению'))
        self.assertIn('Передать в подразделение', answer); self.assertIn('сотрудник подразделения', answer)
        self.assertIn('«Экспорт»', guide.local_answer('выгрузить в pdf', 'admin'))
        self.assertIn('Пользователи и доступ', guide.manual('admin'))


if __name__ == '__main__':
    unittest.main()
