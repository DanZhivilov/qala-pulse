"""Compare the AI analysis with the local classifier on the labelled sets (TZ 3.3.5: sentiment ≥80%, department ≥75%).

    GEMINI_API_KEY=... .venv/bin/python tools/evaluate_ai.py [--limit 20]

Each example is one Gemini request (76 in total on the bundled sets). The sets are synthetic
examples written by the team, not a representative sample of real resident messages:
report the numbers with that caveat. Nothing is written to disk.
"""
import argparse
import json
from pathlib import Path
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
import brain  # noqa: E402
from nlp import DEPARTMENTS, analyze, mask_pii  # noqa: E402

SETS = [('Простой набор', ROOT / 'tests' / 'quality_cases.json'), ('Сложный набор', ROOT / 'tests' / 'harder_quality_cases.json')]


def evaluate(limit=None, demo=False, out=print):
    totals = {}
    for title, path in SETS:
        cases = json.loads(path.read_text(encoding='utf-8'))[:limit]
        score = {'local': [0, 0], 'ai': [0, 0], 'errors': 0, 'n': len(cases)}
        for case in cases:
            local = analyze(case['text'])
            score['local'][0] += local['department_id'] == case['department_id']
            score['local'][1] += local['sentiment'] == case['sentiment']
            try:
                result, _ = brain.analyze(mask_pii(case['text']), DEPARTMENTS, (), demo)
            except brain.BrainError as error:
                score['errors'] += 1
                out(f'  ошибка: {error}')
                if 'отклонён' in str(error) or 'не задан' in str(error):
                    sys.exit(str(error))
                continue
            score['ai'][0] += result['department_id'] == case['department_id']
            score['ai'][1] += result['sentiment'] == case['sentiment']
        totals[title] = score
        n = max(1, score['n'] - score['errors'])
        out(f"\n{title} ({score['n']} примеров, ошибок запроса: {score['errors']})")
        out(f"  Локальный классификатор: подразделение {score['local'][0] / score['n']:.1%}, тональность {score['local'][1] / score['n']:.1%}")
        out(f"  ИИ ({brain.configuration(demo)['model']}): подразделение {score['ai'][0] / n:.1%}, тональность {score['ai'][1] / n:.1%}")
    out('\nПороги ТЗ 3.3.5: тональность ≥ 80%, подразделение ≥ 75%. Наборы искусственные, не реальная выборка обращений.')
    return totals


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--limit', type=int, help='examples per set (to save quota)')
    args = parser.parse_args()
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    if not brain.configuration()['key_configured']:
        sys.exit('Задайте GEMINI_API_KEY: export GEMINI_API_KEY=...')
    started = time.time()
    evaluate(args.limit)
    print(f'Время: {time.time() - started:.0f} с')


if __name__ == '__main__':
    main()
