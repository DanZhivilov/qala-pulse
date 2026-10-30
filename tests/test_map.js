'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../dist/map-data.js'),'utf8');
const env=vm.createContext({window:{},module:{exports:{}}});
vm.runInContext(source,env);
const M=env.window.QalaMapData;
const demoEnv=vm.createContext({window:{},module:{exports:{}}});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/pavlodar-demo.js'),'utf8'),demoEnv);
const D=demoEnv.window.QalaPavlodarDemo;
const plain=value=>JSON.parse(JSON.stringify(value));
const record=(id,patch={})=>({id,status:'new',is_private:false,source_type:'rss',...patch});
const located=(id,patch={})=>record(id,{latitude:52.2873,longitude:76.9674,location_verified:true,...patch});
const cluster=(id,...items)=>({id,name:'Problem '+id,items});
let tests=0;
function test(name,fn){fn();tests++;console.log('PASS '+name);}
test('Browser and CommonJS interfaces share the immutable configuration',()=>{
 assert.equal(M,env.module.exports);
 assert.deepEqual(plain(M.center),[52.2873,76.9674]);
 assert.deepEqual(plain(M.bounds),[[52.18,76.80],[52.40,77.12]]);
 assert.equal(Object.isFrozen(M.bounds[0]),true);
});
test('Verified coordinates map only their records and retain partially unlocated problems',()=>{
 const c=cluster('a',located('known'),record('unknown'));
 const result=M.build([c]);
 assert.equal(result.points.length,1);
 assert.deepEqual(plain(result.points[0].itemIds),['known']);
 assert.equal(result.mappedClusterCount,1);
 assert.equal(result.unlocatedItemCount,1);
 assert.equal(result.unlocated[0].id,'a');
 assert.deepEqual(plain(result.unlocated[0].unlocatedItemIds),['unknown']);
 assert.equal(result.unlocated[0].privateOnly,false);
});
test('Numeric strings, null, empty, booleans, infinities, absent verification and out-of-city coordinates are rejected',()=>{
 const patches=[
  {latitude:'52.2873'}, {longitude:'76.9674'}, {latitude:null}, {longitude:''}, {latitude:true},
  {latitude:NaN}, {longitude:Infinity}, {latitude:0,longitude:0}, {latitude:52.41},
  {longitude:76.79}, {location_verified:false}, {location_verified:'true'}, {location_verified:undefined}
 ];
 const result=M.build([cluster('a',...patches.map((patch,i)=>located('bad-'+i,patch)))]);
 assert.equal(result.points.length,0);
 assert.equal(result.unlocatedItemCount,patches.length);
 const aliases=M.build([cluster('b',record('alias',{lat:52.3,lng:76.9,location_verified:true}))]);
 assert.equal(aliases.points.length,1);
 const partialCanonical=M.build([cluster('c',record('partial',{lat:52.3,lng:76.9,latitude:null,location_verified:true}))]);
 assert.equal(partialCanonical.points.length,0);
});
test('Private and Direct records never contribute pins, public status or public unlocated counts',()=>{
 const result=M.build([
  cluster('mixed',located('public',{status:'resolved'}),located('secret',{is_private:true,status:'in_progress'})),
  cluster('direct',located('secret-direct',{source_type:'direct'})),
  cluster('unlocated-direct',record('another-secret',{is_private:true}))
 ]);
 assert.equal(result.points.length,1);
 assert.equal(result.points[0].status,'resolved');
 assert.equal(result.privateItemCount,3);
 assert.equal(result.unlocatedItemCount,0);
 assert.equal(result.unlocated.length,2);
 assert.ok(result.unlocated.every(c=>c.privateOnly));
 assert.equal(JSON.stringify(result.points).includes('secret'),false);
});
test('One problem can have multiple positions without inventing a centroid',()=>{
 const result=M.build([cluster('a',located('one'),located('two'),located('other',{latitude:52.31}))]);
 assert.equal(result.points.length,2);
 assert.equal(result.mappedClusterCount,1);
 assert.deepEqual(plain(result.points[0].itemIds),['one','two']);
 assert.equal(result.points[1].lat,52.31);
 assert.equal(result.unlocated.length,0);
});
test('Statuses describe the records at each point and handle mixed completion',()=>{
 const cases=[
  [['new','new'],'review'], [['new','resolved'],'review'], [['assigned','new'],'working'],
  [['resolved','in_progress'],'working'], [['resolved','closed'],'resolved']
 ];
 for(const [statuses,expected]of cases){
  const result=M.build([cluster('a',...statuses.map((status,i)=>located('i'+i,{status})))]);
  assert.equal(result.points[0].status,expected);
 }
});
const seed=JSON.parse(fs.readFileSync(path.join(__dirname,'../dist/demo-data.json'),'utf8'));
function seedClusters(data=seed){
 const groups=new Map();
 for(const item of data.items){
  if(!groups.has(item.cluster_id))groups.set(item.cluster_id,cluster(item.cluster_id));
  groups.get(item.cluster_id).items.push(item);
 }
 return [...groups.values()];
}
const at=Date.parse('2026-10-30T12:00:00.000Z');
test('Pavlodar migration adds fifteen fictional requests at five verified public locations',()=>{
 assert.equal(D,demoEnv.module.exports);
 const data=D.apply(plain(seed),at),newItems=data.items.filter(i=>i.pavlodar_demo);
 assert.equal(newItems.length,15);
 assert.equal(data.items.length,seed.items.length+15);
 assert.equal(new Set(newItems.map(i=>i.cluster_id)).size,5);
 assert.equal(new Set(newItems.map(i=>i.id)).size,15);
 assert.equal(newItems.filter(i=>i.language==='kk').length,5);
 assert.equal(data.settings.city,'Павлодар');
 assert.ok(newItems.every(i=>i.text.startsWith('[Демо]')&&i.text.includes(i.address)&&i.synthetic===true&&!i.is_private));
 assert.ok(newItems.every(i=>i.location_verified===true&&i.location_checked_at==='2026-10-30'&&/^https:\/\//.test(i.location_source)));
 const clusters=seedClusters(data);
 for(const options of [{},{allowDemo:true},{synthetic:true},{allowDemo:true,synthetic:false}]){
  const result=M.build(clusters,options);
  assert.equal(result.points.length,0);
  assert.equal(result.unlocatedItemCount,132);
 }
 const result=M.build(clusters,{allowDemo:true,synthetic:true});
 assert.equal(result.points.length,5);
 assert.equal(result.mappedClusterCount,5);
 assert.equal(result.exampleCount,5);
 assert.equal(result.privateItemCount,9);
 assert.ok(result.points.every(p=>p.example&&p.itemIds.length===3));
 const mapped=result.points.flatMap(p=>p.itemIds);
 assert.equal(mapped.length,15);
 assert.equal(result.unlocatedItemCount,117);
 assert.deepEqual(plain(result.points.map(p=>p.status)),['review','working','resolved','review','working']);
});
test('Old seed IDs and fictional addresses never provide fallback positions',()=>{
 const result=M.build(seedClusters(),{allowDemo:true,synthetic:true});
 assert.equal(result.points.length,0);
 assert.equal(result.exampleCount,0);
 assert.equal(result.unlocatedItemCount,117);
});
test('Merging and splitting preserve stored verified coordinates by record identity',()=>{
 const data=D.apply(plain(seed),at);
 const a=data.items.find(item=>item.id==='pvl-demo-001'),b=data.items.find(item=>item.id==='pvl-demo-004');
 const opts={allowDemo:true,synthetic:true};
 const original=M.build([cluster('a',a),cluster('b',b)],opts);
 const merged=M.build([cluster('merged',a,b)],opts);
 assert.equal(merged.points.length,2);
 assert.equal(merged.mappedClusterCount,1);
 assert.ok(merged.points.every(p=>p.clusterId==='merged'));
 for(const p of merged.points){
  const before=original.points.find(q=>q.itemIds[0]===p.itemIds[0]);
  assert.equal(p.lat,before.lat);assert.equal(p.lng,before.lng);
 }
 const split=M.build([cluster('split-a',a),cluster('split-b',b)],opts);
 assert.equal(split.mappedClusterCount,2);
 assert.deepEqual(plain(split.points.map(p=>[p.lat,p.lng])),plain(original.points.map(p=>[p.lat,p.lng])));
});
test('Migration is idempotent and preserves edits, deletions, existing workflow and custom settings',()=>{
 const data=plain(seed);data.settings.city='Мой город';data.settings.sla_hours=43;
 const original=data.items[0];original.comments=[{id:'keep',text:'Сохранить комментарий'}];original.status='in_progress';
 const originalSnapshot=JSON.stringify(original);
 D.apply(data,at);
 assert.equal(data.settings.city,'Мой город');assert.equal(data.settings.sla_hours,43);
 assert.equal(JSON.stringify(data.items[0]),originalSnapshot);
 const changed=data.items.find(i=>i.id==='pvl-demo-001');changed.status='assigned';changed.comments=[{id:'local',text:'User edit'}];
 data.items=data.items.filter(i=>i.id!=='pvl-demo-002');
 const snapshot=JSON.stringify(data);
 assert.equal(D.apply(data,at+86400000),data);
 assert.equal(JSON.stringify(data),snapshot);
});
test('Migration does not overwrite an existing reserved ID or enter non-demo/shared/news data',()=>{
 const data=plain(seed);const prior=record('pvl-demo-001',{text:'Existing custom record'});data.items.push(prior);
 D.apply(data,at);
 assert.equal(data.items.filter(i=>i.id===prior.id).length,1);
 assert.equal(data.items.find(i=>i.id===prior.id),prior);
 for(const patch of [{synthetic:false},{synthetic:undefined},{data_kind:'public_news'},{mode:'shared'},{mode:'shared-workspace'},{mode:'cloud'},{mode:'live'},{pavlodar_demo_version:2}]){
  const other={...plain(seed),...patch},snapshot=JSON.stringify(other);
  D.apply(other,at);assert.equal(JSON.stringify(other),snapshot);
 }
});
test('Dates and assignments are coherent and tied to the supplied clock',()=>{
 const data=D.apply(plain(seed),at),newItems=data.items.filter(i=>i.pavlodar_demo);
 for(const item of newItems){
  const published=Date.parse(item.published_at),created=Date.parse(item.created_at);
  assert.ok(published<=at-86400000&&published>=at-6*86400000);
  assert.ok(created>=published&&created<=at);
  if(item.status==='new'){
   assert.equal(item.assigned_at,null);assert.equal(item.resolved_at,null);assert.equal(item.assignee_id,null);
  }else{
   assert.ok(Date.parse(item.assigned_at)>created&&Date.parse(item.assigned_at)<=at);
   assert.equal(item.assignee_id,'demo-analyst');
   if(item.status==='resolved')assert.ok(Date.parse(item.resolved_at)>Date.parse(item.assigned_at)&&Date.parse(item.resolved_at)<=at);
   else assert.equal(item.resolved_at,null);
  }
  if(item.status!=='resolved')assert.ok(Date.parse(item.due_at)>at);
 }
});
test('Synthetic verified coordinates remain explicit examples and cannot enter the shared news map',()=>{
 const c=cluster('a',located('custom',{synthetic:true}));
 assert.equal(M.build([c]).points.length,0);
 assert.equal(M.build([c],{allowDemo:true,synthetic:false}).points.length,0);
 const result=M.build([c],{allowDemo:true,synthetic:true});
 assert.equal(result.points.length,1);assert.equal(result.points[0].example,true);
});
test('Building a map does not mutate or sort its source records',()=>{
 const input=seedClusters();const snapshot=JSON.stringify(input);
 for(const c of input){for(const item of c.items)Object.freeze(item);Object.freeze(c.items);Object.freeze(c);}
 Object.freeze(input);
 M.build(input,{allowDemo:true,synthetic:true});
 assert.equal(JSON.stringify(input),snapshot);
 assert.equal(M.build(null).points.length,0);
});
console.log(`\n${tests} map checks passed.`);
