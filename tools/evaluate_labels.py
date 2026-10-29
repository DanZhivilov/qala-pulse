"""Evaluate a locally supplied labelled CSV/JSON/JSONL corpus, without API calls.

Required columns: text, department_id, sentiment. Optional: id, language, split.
Reports omit message text unless --include-text is explicitly supplied. A
dataset declared real by its provider is not independently verified here.
"""
import argparse
from collections import Counter,defaultdict
import csv
import hashlib
import io
import json
import math
from pathlib import Path
import sys
import time

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'backend'))
from nlp import DEPARTMENTS,TRAINING,analyze,normalize_text

def load_labels(path):
    path=Path(path)
    if path.stat().st_size>100*1024*1024:raise ValueError('Dataset exceeds 100 MB')
    text=path.read_text(encoding='utf-8-sig')
    if path.suffix.lower()=='.json':
        payload=json.loads(text);rows=payload.get('items') if isinstance(payload,dict) else payload
    elif path.suffix.lower() in ('.jsonl','.ndjson'):
        rows=[json.loads(line) for line in text.splitlines() if line.strip()]
    elif path.suffix.lower() in ('.csv','.tsv'):
        try:dialect=csv.Sniffer().sniff(text[:4096],delimiters=',;\t')
        except csv.Error:dialect=csv.excel_tab if path.suffix.lower()=='.tsv' else csv.excel
        rows=list(csv.DictReader(io.StringIO(text),dialect=dialect))
    else:raise ValueError('Supported inputs: CSV, TSV, JSON, JSONL')
    if not isinstance(rows,list) or not rows:raise ValueError('Dataset must contain a non-empty list of records')
    if len(rows)>25000:raise ValueError('At most 25,000 labelled records per evaluation')
    known={department['id'] for department in DEPARTMENTS}
    result=[]
    for index,row in enumerate(rows,1):
        if not isinstance(row,dict):raise ValueError(f'Row {index}: expected an object')
        if not isinstance(row.get('text'),str) or not row['text'].strip():raise ValueError(f'Row {index}: text must be non-empty')
        if len(row['text'])>20000:raise ValueError(f'Row {index}: text exceeds 20,000 characters')
        if row.get('department_id') not in known:raise ValueError(f'Row {index}: invalid department_id')
        if row.get('sentiment') not in ('negative','neutral','positive'):raise ValueError(f'Row {index}: sentiment must be negative, neutral or positive')
        if row.get('language') and row['language'] not in ('ru','kk','mixed','en'):raise ValueError(f'Row {index}: invalid language label')
        result.append({**row,'id':str(row.get('id') or f'row-{index}')})
    ids=[row['id'] for row in result]
    if len(set(ids))!=len(ids):raise ValueError('Record IDs must be unique')
    return result

def metrics(expected,predicted):
    labels=sorted(set(expected)|set(predicted));count=len(expected)
    correct=sum(a==b for a,b in zip(expected,predicted))
    accuracy=correct/count if count else 0.0
    by_label={}
    for label in labels:
        tp=sum(a==label and b==label for a,b in zip(expected,predicted))
        fp=sum(a!=label and b==label for a,b in zip(expected,predicted))
        fn=sum(a==label and b!=label for a,b in zip(expected,predicted))
        precision=tp/(tp+fp) if tp+fp else 0.0;recall=tp/(tp+fn) if tp+fn else 0.0
        f1=2*precision*recall/(precision+recall) if precision+recall else 0.0
        by_label[label]={'precision':round(precision,4),'recall':round(recall,4),'f1':round(f1,4),'support':sum(a==label for a in expected)}
    confusion={label:{target:sum(a==label and b==target for a,b in zip(expected,predicted)) for target in labels} for label in labels}
    z=1.96;denominator=1+z*z/max(1,count)
    center=(accuracy+z*z/(2*max(1,count)))/denominator
    radius=z*math.sqrt(accuracy*(1-accuracy)/max(1,count)+z*z/(4*max(1,count)**2))/denominator
    return {'count':count,'accuracy':round(accuracy,4),'accuracy_wilson95':[round(max(0,center-radius),4),round(min(1,center+radius),4)],
            'macro_f1':round(sum(row['f1'] for row in by_label.values())/max(1,len(labels)),4),'per_label':by_label,'confusion_matrix':confusion}

def evaluate_rows(rows,dataset_kind='unknown',include_text=False,label_reviewer='',sampling_notes=''):
    training={normalize_text(text) for examples in TRAINING.values() for text in examples}
    normalized=Counter(normalize_text(row['text']) for row in rows)
    overlap=[row['id'] for row in rows if normalize_text(row['text']) in training]
    started=time.perf_counter();results=[]
    for row in rows:
        prediction=analyze(row['text'])
        result={'id':row['id'],'language':row.get('language') or 'unlabelled',
                'expected_department':row['department_id'],'predicted_department':prediction['department_id'],
                'expected_sentiment':row['sentiment'],'predicted_sentiment':prediction['sentiment'],
                'confidence':prediction['confidence'],'needs_review':prediction['needs_review']}
        if include_text:result['text']=row['text']
        results.append(result)
    elapsed=time.perf_counter()-started
    grouped=defaultdict(list)
    for result in results:grouped[result['language']].append(result)
    def score(group,kind):return metrics([r['expected_'+kind] for r in group],[r['predicted_'+kind] for r in group])
    return {'engine':'supervised_naive_bayes_with_lexical_synonyms_and_rules','dataset_kind_declared':dataset_kind,
            'dataset_provenance_verified':False,'label_reviewer_declared':label_reviewer,'sampling_notes':sampling_notes,
            'real_world_acceptance_claimed':False,'limitation':'Metrics describe only the supplied labelled set. Representativeness, annotation quality and real-world acceptance are not independently verified.',
            'count':len(results),'mean_processing_ms':round(elapsed/max(1,len(results))*1000,3),
            'training_overlap_ids':overlap,'normalized_duplicate_groups':sum(value>1 for value in normalized.values()),
            'held_out_status':'not_held_out_training_overlap' if overlap else 'no_exact_training_overlap_detected',
            'department':score(results,'department'),'sentiment':score(results,'sentiment'),
            'by_language':{language:{'department':score(group,'department'),'sentiment':score(group,'sentiment')} for language,group in grouped.items()},
            'review_fraction':round(sum(r['needs_review'] for r in results)/max(1,len(results)),4),'predictions':results}

def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--input',required=True,type=Path)
    parser.add_argument('--output',required=True,type=Path)
    parser.add_argument('--dataset-kind',choices=['synthetic','real','unknown'],default='unknown')
    parser.add_argument('--label-reviewer',default='')
    parser.add_argument('--sampling-notes',default='')
    parser.add_argument('--include-text',action='store_true')
    parser.add_argument('--split',help='Evaluate only rows with this split value (e.g. test)')
    parser.add_argument('--min-department',type=float)
    parser.add_argument('--min-sentiment',type=float)
    args=parser.parse_args(argv)
    try:
        rows=load_labels(args.input)
        if args.split:rows=[row for row in rows if row.get('split')==args.split]
        if not rows:raise ValueError('No rows match the requested split')
        for threshold in (args.min_department,args.min_sentiment):
            if threshold is not None and not 0<=threshold<=1:raise ValueError('Thresholds must be between 0 and 1')
        report=evaluate_rows(rows,args.dataset_kind,args.include_text,args.label_reviewer,args.sampling_notes)
        report['dataset_sha256']=hashlib.sha256(args.input.read_bytes()).hexdigest()
        args.output.parent.mkdir(parents=True,exist_ok=True)
        args.output.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    except (ValueError,OSError,csv.Error,json.JSONDecodeError) as exc:
        parser.error(str(exc))
    print(json.dumps({'count':report['count'],'department_accuracy':report['department']['accuracy'],
                      'sentiment_accuracy':report['sentiment']['accuracy'],'dataset_kind_declared':report['dataset_kind_declared'],
                      'real_world_acceptance_claimed':False,'training_overlap_count':len(report['training_overlap_ids'])},ensure_ascii=False,indent=2))
    failed=any(threshold is not None and report[key]['accuracy']<threshold for key,threshold in [('department',args.min_department),('sentiment',args.min_sentiment)])
    return 2 if failed else 0

if __name__=='__main__':
    if hasattr(sys.stdout,'reconfigure'):sys.stdout.reconfigure(encoding='utf-8')
    raise SystemExit(main())
