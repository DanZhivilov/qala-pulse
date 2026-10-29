"""Fixed synthetic held-out smoke evaluation; not a production quality claim."""
import json
from pathlib import Path
import sys
import time

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'backend'))
from nlp import analyze

def evaluate():
    cases=json.loads((Path(__file__).with_name('quality_cases.json')).read_text(encoding='utf-8'))
    results=[]
    started=time.perf_counter()
    for case in cases:
        found=analyze(case['text'])
        results.append({**case,'predicted_department':found['department_id'],'predicted_sentiment':found['sentiment'],
                        'confidence':found['confidence'],'department_correct':found['department_id']==case['department_id'],
                        'sentiment_correct':found['sentiment']==case['sentiment']})
    elapsed=time.perf_counter()-started
    report={'dataset':'Curated synthetic held-out smoke set, version 1; not representative real citizen validation',
            'count':len(results),'department_accuracy':round(sum(x['department_correct'] for x in results)/len(results),4),
            'sentiment_accuracy':round(sum(x['sentiment_correct'] for x in results)/len(results),4),
            'mean_processing_ms':round(elapsed/len(results)*1000,3),
            'targets':{'department':.75,'sentiment':.80},
            'real_world_quality_verified':False,'cases':results}
    return report

if __name__=='__main__':
    if hasattr(sys.stdout,'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    report=evaluate()
    if '--output' in sys.argv:
        path=Path(sys.argv[sys.argv.index('--output')+1])
        path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({key:value for key,value in report.items() if key!='cases'},ensure_ascii=False,indent=2))
    print('Errors:')
    for result in report['cases']:
        if not result['department_correct'] or not result['sentiment_correct']:
            print(json.dumps(result,ensure_ascii=False))
