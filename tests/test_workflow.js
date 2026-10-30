'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const env=vm.createContext({window:{},console});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/workflow.js'),'utf8'),env);
const W=env.window.QalaWorkflow;
const admin={id:'admin',name:'Обзор',role:'admin'};
const staff={id:'staff',name:'Подразделения',role:'department',department_id:'utilities'};
const users=[admin,staff,{id:'other',name:'Other',role:'department',department_id:'education'}];
const at='2026-10-29T12:00:00.000Z';
function item(id='a',cluster='one',privateValue=false){return W.normalise({id,text:'Обзор',department_id:'utilities',departments:['utilities'],cluster_id:cluster,published_at:'2026-10-27T12:00:00.000Z',status:'new',confidence:.64,is_private:privateValue})}
let tests=0;function test(name,fn){fn();tests++;console.log('PASS '+name)}
test('SLA and explicit deadlines distinguish open overdue and resolved records',()=>{const a=item();assert.equal(W.deadline(a,{sla_hours:24}).toISOString(),'2026-10-28T12:00:00.000Z');assert.equal(W.overdue(a,{sla_hours:24},Date.parse(at)),true);a.due_at='2026-10-30T12:00:00Z';assert.equal(W.overdue(a,{},Date.parse(at)),false);a.status='resolved';a.due_at='2026-10-28T12:00:00Z';assert.equal(W.overdue(a,{},Date.parse(at)),false)});
test('Assignments validate department scope and preserve confidence and original text',()=>{const a=item();W.patch(a,{assignee_id:'staff',status:'assigned'},admin,users,at);assert.equal(a.assignee_name,'Подразделения');assert.equal(a.confidence,.64);assert.equal(a.text,'Обзор');assert.equal(a.assigned_at,at);assert.equal(a.workflow_history[0].actor,'Обзор');assert.equal(a.workflow_history[0].changes.assignee_id.to,'staff');assert.throws(()=>W.patch(a,{assignee_id:'other'},admin,users,at));assert.equal(a.assignee_id,'staff')});
test('Status jumps and viewer writes are rejected without partial edits',()=>{const a=item();assert.throws(()=>W.patch(a,{status:'resolved',resolution_summary:'done'},admin,users,at));assert.equal(a.status,'new');assert.equal(a.resolution_summary,'');assert.throws(()=>W.patch(a,{status:'assigned'},{id:'viewer',role:'viewer'},users,at));assert.equal(a.status,'new')});
test('Work queues use operational fields independently of translated labels',()=>{const a=item();assert.equal(W.matches(a,'unassigned',{},admin),true);W.patch(a,{assignee_id:'staff'},admin,users,at);assert.equal(W.matches(a,'unassigned',{},admin),false);assert.equal(W.matches(a,'mine',{},staff),true);a.needs_review=true;assert.equal(W.matches(a,'review',{},admin),true);a.status='closed';assert.equal(W.matches(a,'mine',{},staff),false)});
test('Resolution notes and comments retain exact authored content with audit entries',()=>{const a=item();W.patch(a,{resolution_summary:'Статус',overdue_reason:'Приоритет'},admin,users,at);W.comment(a,'Обращения',staff,at);assert.equal(a.resolution_summary,'Статус');assert.equal(a.overdue_reason,'Приоритет');assert.equal(a.comments[0].text,'Обращения');assert.equal(a.comments[0].author_name,'Подразделения');assert.equal(a.workflow_history[0].action,'comment.added');assert.throws(()=>W.comment(a,'',staff,at));assert.throws(()=>W.comment(a,'x'.repeat(4001),staff,at))});
test('Merge preserves identities, statuses and history, then split moves only selected records',()=>{const records=[item('a','one'),item('b','one'),item('c','two')];records[0].status='in_progress';records[0].comments.push({id:'comment',text:'Keep'});const result=W.clusterEdit(records,['one','two'],'Обзор',admin,'merge');assert.equal(result.items.length,3);assert.equal(new Set(records.map(x=>x.cluster_id)).size,1);assert.equal(records[0].id,'a');assert.equal(records[0].status,'in_progress');assert.equal(records[0].comments[0].text,'Keep');assert.equal(records[0].cluster_title,'Обзор');const merged=result.cluster_id;const split=W.clusterEdit(records,['a'],'Подразделения',admin,'split',merged);assert.notEqual(split.cluster_id,merged);assert.equal(records[1].cluster_id,merged);assert.equal(records[2].cluster_id,merged);assert.equal(records[0].workflow_history[0].action,'cluster.split')});
test('Invalid, private-mixed and unauthorised cluster edits are atomic',()=>{const records=[item('a','one'),item('b','two',true)];assert.throws(()=>W.clusterEdit(records,['one','two'],'title',admin,'merge'));assert.equal(records[0].cluster_id,'one');assert.throws(()=>W.clusterEdit(records,['one'],'title',admin,'merge'));assert.throws(()=>W.clusterEdit(records,['a'],'title',admin,'split','one'));assert.throws(()=>W.clusterEdit(records,['one','two'],'title',staff,'merge'));assert.equal(records[1].cluster_id,'two')});
test('Assignment clearing and changed department remove incompatible owners',()=>{const a=item();W.patch(a,{assignee_id:'staff'},admin,users,at);W.patch(a,{department_id:'education',departments:['education']},admin,users,at);assert.equal(a.assignee_id,'');assert.equal(a.assignee_name,'');W.patch(a,{assignee_id:'other'},admin,users,at);W.patch(a,{assignee_id:''},admin,users,at);assert.equal(a.assignee_id,'')});
test('Citizen, viewer and unrecognised roles cannot modify or comment on requests',()=>{
 for(const role of ['citizen','viewer','unknown',undefined]){
  const a={id:'raw',department_id:'utilities',status:'new',text:'Original'},before=JSON.stringify(a);
  const user={id:'reader',role,department_id:'utilities'};
  assert.throws(()=>W.patch(a,{status:'assigned'},user,users,at),/Недостаточно прав/);
  assert.equal(JSON.stringify(a),before,'Denied patch must not even normalise the record');
  assert.throws(()=>W.comment(a,'Not permitted',user,at),/Недостаточно прав/);
  assert.equal(JSON.stringify(a),before,'Denied comment must not change the record');
 }
});
test('Admin, analyst and in-scope employee retain workflow and comment permissions',()=>{
 for(const user of [admin,{id:'analyst',role:'analyst',name:'Analyst'},staff]){
  const a=item();W.patch(a,{status:'assigned'},user,users,at);W.comment(a,'Operator note',user,at);
  assert.equal(a.status,'assigned');assert.equal(a.comments[0].author_id,user.id);
  assert.equal(a.workflow_history.length,2);
 }
});
console.log(`\n${tests} workflow checks passed.`);
