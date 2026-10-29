// Local evaluation of the shared Worker's free rules baseline. No network calls.
// node tools/evaluate_cloud_labels.mjs --input labels.json --output report.json
// Required labels: text, department_id, sentiment. Text is omitted from reports.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {analyzeText,ANALYSIS_ENGINE} from '../cloud/analysis.mjs';
const args=process.argv.slice(2),option=name=>{const index=args.indexOf(name);return index<0?undefined:args[index+1]};
const input=option('--input'),output=option('--output'),kind=option('--dataset-kind')||'unknown';
if(!input||!output||!['synthetic','real','unknown'].includes(kind))throw Error('Use --input labels.json|jsonl --output report.json [--dataset-kind synthetic|real|unknown]');
if(fs.statSync(input).size>100*1024*1024)throw Error('Dataset exceeds 100 MB');
const file=fs.readFileSync(input,'utf8').replace(/^\uFEFF/,''),payload=/\.jsonl$/i.test(input)?file.split(/\r?\n/).filter(line=>line.trim()).map(line=>JSON.parse(line)):JSON.parse(file);
const rows=Array.isArray(payload)?payload:payload.items;
if(!Array.isArray(rows)||!rows.length||rows.length>25000)throw Error('Expected 1–25,000 labelled records');
const departments=new Set(['education','culture','utilities','transport','improvement','health','ecology','safety','social','business','other']);
const predictions=rows.map((row,index)=>{if(typeof row.text!=='string'||!row.text.trim()||row.text.length>20000||!departments.has(row.department_id)||!['negative','neutral','positive'].includes(row.sentiment))throw Error(`Invalid labels in row ${index+1}`);const found=analyzeText(row.text);return{id:String(row.id||`row-${index+1}`),language:row.language||'unlabelled',expected_department:row.department_id,predicted_department:found.department_id,expected_sentiment:row.sentiment,predicted_sentiment:found.sentiment,confidence:found.confidence,needs_review:found.needs_review,...(args.includes('--include-text')?{text:row.text}:{})}});
function metrics(subset,key){const expected='expected_'+key,predicted='predicted_'+key,labels=[...new Set(subset.flatMap(row=>[row[expected],row[predicted]]))],matrix=Object.fromEntries(labels.map(label=>[label,Object.fromEntries(labels.map(target=>[target,subset.filter(row=>row[expected]===label&&row[predicted]===target).length]))]));const f1=labels.map(label=>{const tp=matrix[label][label],fp=subset.filter(row=>row[expected]!==label&&row[predicted]===label).length,fn=subset.filter(row=>row[expected]===label&&row[predicted]!==label).length;return 2*tp+fp+fn?2*tp/(2*tp+fp+fn):0});return{count:subset.length,accuracy:subset.filter(row=>row[expected]===row[predicted]).length/subset.length,macro_f1:f1.reduce((a,b)=>a+b,0)/f1.length,confusion_matrix:matrix}}
const result={engine:ANALYSIS_ENGINE,dataset_kind_declared:kind,dataset_provenance_verified:false,dataset_sha256:createHash('sha256').update(file).digest('hex'),count:rows.length,department:metrics(predictions,'department'),sentiment:metrics(predictions,'sentiment'),by_language:Object.fromEntries([...new Set(predictions.map(row=>row.language))].map(language=>{const selected=predictions.filter(row=>row.language===language);return[language,{department:metrics(selected,'department'),sentiment:metrics(selected,'sentiment')}]})),real_world_acceptance_claimed:false,limitation:'Metrics describe only this supplied labelled set; no independent verification of sampling or annotation quality.',predictions};
fs.mkdirSync(path.dirname(path.resolve(output)),{recursive:true});fs.writeFileSync(output,JSON.stringify(result,null,2));
console.log(JSON.stringify({engine:result.engine,count:result.count,department_accuracy:result.department.accuracy,sentiment_accuracy:result.sentiment.accuracy,real_world_acceptance_claimed:false},null,2));
