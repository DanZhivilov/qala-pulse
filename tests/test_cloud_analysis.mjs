import assert from 'node:assert/strict';
import {analyzeText,rankItems,chooseCluster,nearDuplicates,normalizeAddress,canonicalTerms} from '../cloud/analysis.mjs';
const base=Date.parse('2026-10-29T12:00:00Z');
const row=(id,text,days=0,more={})=>({id,text,published_at:new Date(base+days*86400000).toISOString(),department_id:'utilities',cluster_id:'existing-'+id,is_private:false,...more});
let count=0;function test(name,fn){fn();count++;console.log('PASS '+name)}
test('RU/KZ address spelling is normalized without merging building numbers',()=>{
 assert.equal(normalizeAddress('ул. Абая, д. 12'),normalizeAddress('Абай көшесі 12 үй'));
 assert.notEqual(normalizeAddress('ул. Абая 12'),normalizeAddress('ул. Абая 14'));
});
test('Synonyms and classification support Russian, Kazakh and mixed text',()=>{
 assert.ok(canonicalTerms('Жарықтандыру жүйесі').includes('lighting'));
 assert.equal(analyzeText('В поликлинике дәрігер жетіспейді').department_id,'health');
 assert.equal(analyzeText('Мектепте мұғалім жоқ').department_id,'education');
 assert.equal(analyzeText('Қоқыс контейнері толып қалды').department_id,'utilities');
 assert.equal(analyzeText('Опять непонятно что происходит').needs_review,true);
});
test('Sarcasm and negated problem regression',()=>{
 assert.equal(analyzeText('Ну спасибо, опять отопление не работает!').sentiment,'negative');
 assert.equal(analyzeText('Спасибо за ремонт дороги, больше нет ям!').sentiment,'positive');
});
test('Retrieval explains bilingual synonym/location evidence and excludes Direct',()=>{
 const records=[row('warm','Холодные радиаторы, ул. Абая 10'),row('water','Нет воды, ул. Абая 10'),row('direct','Нет отопления, ул. Абая 10',0,{source_type:'direct'}),row('other','Отопление отключено, ул. Абая 15')];
 const results=rankItems('Абай көшесі 10 жылу',records);
 assert.equal(results[0].item.id,'warm');assert.ok(results[0].matched_terms.includes('heating'));
 assert.equal(results[0].explanation.method,'lexical_tfidf_synonyms');assert.ok(!results.some(result=>result.item.id==='direct'));
});
test('Clustering requires compatible place, topic, time and privacy',()=>{
 const first=row('a','Нет отопления, ул. Абая 12');
 assert.equal(chooseCluster(row('b','Абай көшесі 12 үйде жылу жоқ',1),[first]).cluster_id,first.cluster_id);
 for(const candidate of [row('b','Нет отопления, ул. Абая 14'),row('b','Нет воды, ул. Абая 12'),row('b','Нет отопления, ул. Абая 12',40),row('b','Нет отопления, ул. Абая 12',1,{is_private:true})])assert.notEqual(chooseCluster(candidate,[first]).cluster_id,first.cluster_id);
});
test('Operator split and total incident time window are respected',()=>{
 const manual=row('a','Нет воды, ул. Абая 12',0,{manual_cluster_id:'manual-one'});
 assert.equal(chooseCluster(manual,[]).cluster_id,'manual-one');
 assert.notEqual(chooseCluster(row('b',manual.text,1),[manual]).cluster_id,'manual-one');
 const old=row('c','Нет воды, ул. Абая 12',20,{cluster_started_at:new Date(base).toISOString()});
 assert.notEqual(chooseCluster(row('d',old.text,40),[old]).cluster_id,old.cluster_id);
});
test('Near duplicate warnings preserve records and exclude synonym-only parallels',()=>{
 const first=row('a','На улице Абая 12 нет воды третий день, нужна проверка.');
 const before=JSON.stringify(first),same=row('b',first.text+' https://example.org/repost',1);
 assert.equal(nearDuplicates(same,[first])[0].advisory,true);assert.equal(JSON.stringify(first),before);
 assert.deepEqual(nearDuplicates(row('c','Абай көшесі 12 үйде су жоқ, көмек керек.',1),[first]),[]);
});
console.log(`\n${count} cloud analysis checks passed.`);
