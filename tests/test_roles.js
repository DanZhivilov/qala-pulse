'use strict';
// Browser-demo role boundaries, resident submissions and role-switching regressions.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'../dist',name),'utf8');
const plain=value=>JSON.parse(JSON.stringify(value));
const roles=['admin','analyst','department','viewer'];
const pages=['overview','items','problems','departments','analytics','chat','sources','admin'];
const valid=()=>({text:'Не работает освещение возле библиотеки.',address:'Сатпаева, 104',district:'Центральный'});
function setup({shared=false,api=false,saved={},fetcher}={}){
 const elements=new Map(),storage=new Map(Object.entries(saved));
 const document={body:{querySelectorAll:()=>[],style:{}},documentElement:{lang:'ru'},title:'',
  addEventListener(){},querySelector:selector=>elements.get(selector)||null,querySelectorAll:()=>[],
  createTreeWalker:()=>({nextNode:()=>null})};
 class FormDataMock{
  constructor(form){this.entries=Object.entries(form.values||{}).filter(([name])=>name!=='department_id'||!form.department?.disabled);}
  [Symbol.iterator](){return this.entries[Symbol.iterator]();}
 }
 const window={__QALA_SHARED__:shared,addEventListener(){}};
 const location={hash:'#items'};
 const context=vm.createContext({window,document,location,NodeFilter:{SHOW_TEXT:4},URL,Intl,console,
  FormData:FormDataMock,localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},
  fetch:(...args)=>fetcher?fetcher(...args):Promise.reject(Error('Unexpected network request'))});
 for(const name of ['i18n.js','workflow.js','guides.js'])vm.runInContext(read(name),context,{filename:name});
 let app=read('app.js');const boot=app.lastIndexOf('UI.apply(document.body);start()');
 assert.ok(boot>0,'App boot can be isolated');
 app=app.slice(0,boot)+`window.__qa={state,preferences,isCitizen,canImport,availableRoles,demoIdentity,roleDepartmentField,bindRoleDepartment,residentPage,residentItem,submitResident,authorizedItems,pageActions,pageHeading,pageContent,importRows,accountModal,persistDemo,showItem,editable};
 modal=(title,body,footer)=>{window.__dialog={title,body,footer};};
 closeModal=()=>{window.__closed=true;};
 render=()=>{window.__renders=(window.__renders||0)+1;};
 toast=message=>{window.__toast=message;};})();`;
 vm.runInContext(app,context,{filename:'app.js'});
 const qa=window.__qa;qa.state.api=api;
 qa.state.data={synthetic:true,mode:'static-demo',settings:{city:'Павлодар',confidence_threshold:.6,sla_hours:24,public_retention_days:365,direct_retention_days:30},
  departments:[{id:'utilities',name:'ЖКХ',keywords:['освещ','вода'],responsible:'Team'},
   {id:'other',name:'Прочее',keywords:[],responsible:''}],
  sources:[{id:'portal',name:'Demo portal',type:'portal'}],items:[],logs:[],
  user:{id:'demo-admin',username:'admin',name:'Administrator',role:'admin'}};
 return {qa,window,document,elements,storage,location};
}
function citizen(env){env.qa.state.data.user=env.qa.demoIdentity('citizen');return env.qa.state.data.user;}
function record(id,owner,extra={}){return {id,text:'Описание '+id,address:'Сатпаева, 104',department_id:'utilities',departments:['utilities'],status:'new',
 created_at:'2026-10-30T00:00:00Z',published_at:'2026-10-30T00:00:00Z',demo_citizen:true,submitted_by:owner,...extra};}
function controls(html,tag){
 return [...html.matchAll(new RegExp('<'+tag+'\\b([^>]*)>','g'))].map(match=>{
  const attrs={};for(const attr of match[1].matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+)))?/g))attrs[attr[1]]=attr[2]??attr[3]??attr[4]??'';return attrs;
 });
}
function roleForm(env,role='admin',departmentId='utilities'){
 const values={role,department_id:departmentId};
 const selectRole={get value(){return values.role;},set value(value){values.role=value;}};
 const department={disabled:false,required:false,value:departmentId};
 const field={hidden:false,querySelector:()=>department};
 const form={values,department,querySelector:selector=>selector==='[name=role]'?selectRole:selector==='[data-role-department]'?field:null};
 env.elements.set('#role-form',form);return {form,selectRole,department,field};
}
const tests=[];function check(name,run){tests.push({name,run});}

check('Citizen access includes only their explicitly owned demo requests',()=>{
 const env=setup(),user=citizen(env);
 env.qa.state.data.items=[record('mine',user.id),record('another','other-resident'),
  record('private-other','other-resident',{is_private:true,source_type:'direct'}),
  record('not-a-resident-request',user.id,{demo_citizen:false}),record('unowned',undefined)];
 assert.deepEqual(plain(env.qa.authorizedItems().map(item=>item.id)),['mine']);
 env.qa.residentItem('private-other');assert.equal(env.window.__dialog,undefined);
 assert.ok(env.window.__toast);
});
check('Citizen pages and details do not expose team controls, comments or workflow history',()=>{
 const env=setup(),user=citizen(env);
 env.qa.state.data.items=[record('mine',user.id,{text:'<img src=x onerror=alert(1)>',address:'<script>address</script>',
  resolution_summary:'Repaired <strong>today</strong>',comments:[{text:'INTERNAL_NOTE'}],
  workflow_history:[{action:'item.updated',actor:'INTERNAL_ACTOR',changes:{}}]})];
 assert.equal(env.qa.editable(),false);
 for(const page of pages){env.qa.state.page=page;assert.equal(env.qa.pageContent(),env.qa.residentPage());}
 env.qa.showItem('mine');const html=env.window.__dialog.body;
 assert.match(html,/&lt;img/);assert.match(html,/&lt;script/);assert.match(html,/Repaired &lt;strong&gt;today/);
 assert.doesNotMatch(html,/INTERNAL_NOTE|INTERNAL_ACTOR|item-edit-form|comment-form|data-delete-item|<img|<script/);
 assert.equal(controls(html,'input').length+controls(html,'textarea').length+controls(html,'select').length,0);
 assert.doesNotMatch(env.qa.residentPage(),/<img|<script|INTERNAL_NOTE/);
});
check('Resident submission accepts only user text and location labels, never privileged fields',()=>{
 const env=setup(),user=citizen(env);
 const item=env.qa.submitResident({...valid(),text:'  '+valid().text+'  ',address:'  '+valid().address+'  ',district:'  Центральный  ',
  id:'forged',submitted_by:'other',status:'resolved',department_id:'forged',is_private:true,source_id:'direct',
  comments:[{text:'forged'}],assignee_id:'admin',latitude:52.2,longitude:76.9,location_verified:true,location_source:'forged'});
 assert.notEqual(item.id,'forged');assert.equal(item.submitted_by,user.id);assert.equal(item.status,'new');
 assert.equal(item.text,valid().text);assert.equal(item.address,valid().address);assert.equal(item.district,'Центральный');
 assert.equal(item.source_id,'resident-demo');assert.equal(item.is_private,false);assert.equal(item.synthetic,true);assert.equal(item.demo_citizen,true);
 assert.equal(item.department_id,'utilities');assert.deepEqual(plain(item.comments),[]);assert.equal(item.assignee_id,'');
 for(const field of ['latitude','longitude','location_verified','location_source'])assert.equal(item[field],undefined,field);
 assert.match(item.request_number,/^QP-/);assert.equal(item.workflow_history[0].actor_id,user.id);
 assert.equal(env.qa.state.data.sources.filter(source=>source.id==='resident-demo').length,1);
 assert.equal(env.qa.state.data.items[0],item);
});
check('Resident validation rejects invalid lengths atomically',()=>{
 for(const patch of [{text:'123456789'},{text:'x'.repeat(4001)},{text:'   '},{address:'ab'},{address:'a'.repeat(201)},{district:'x'.repeat(81)}]){
  const env=setup();citizen(env);const before=JSON.stringify(env.qa.state.data);
  assert.throws(()=>env.qa.submitResident({...valid(),...patch}));assert.equal(JSON.stringify(env.qa.state.data),before);
 }
 for(const input of [{text:'x'.repeat(10),address:'abc',district:''},{text:'x'.repeat(4000),address:'a'.repeat(200),district:'d'.repeat(80)}]){
  const env=setup();citizen(env);assert.ok(env.qa.submitResident(input).id);
 }
});
check('Duplicate detection concerns this resident open requests and allows a new issue after resolution',()=>{
 const env=setup(),user=citizen(env);
 env.qa.state.data.items.push(record('other','someone-else',{...valid()}));
 const item=env.qa.submitResident(valid()),count=env.qa.state.data.items.length;
 assert.equal(item.submitted_by,user.id);
 assert.throws(()=>env.qa.submitResident({...valid(),text:' '+valid().text+' '}),/уже есть/);
 assert.equal(env.qa.state.data.items.length,count);
 item.status='resolved';assert.notEqual(env.qa.submitResident(valid()).id,item.id);
 assert.equal(env.qa.state.data.sources.filter(source=>source.id==='resident-demo').length,1);
});
check('Resident identity and owned submissions survive a browser-data reload',()=>{
 const env=setup(),user=citizen(env),created=env.qa.submitResident(valid());
 env.qa.demoIdentity('department','utilities');
 assert.equal(env.qa.demoIdentity('citizen').id,user.id);
 const saved=Object.fromEntries(env.storage),reloaded=setup({saved});
 reloaded.qa.state.data=JSON.parse(saved['qala-pulse-demo-v3']);
 assert.equal(reloaded.qa.state.data.user,undefined);
 reloaded.qa.state.data.user=reloaded.qa.demoIdentity('citizen');
 assert.equal(reloaded.qa.state.data.user.id,user.id);
 assert.deepEqual(plain(reloaded.qa.authorizedItems().map(item=>item.id)),[created.id]);
 assert.equal(reloaded.qa.authorizedItems()[0].text,valid().text);
});
check('Citizen submission and role choice are unavailable in server and shared workspaces',()=>{
 for(const options of [{api:true},{shared:true},{api:true,shared:true}]){
  const env=setup(options);citizen(env);
  assert.equal(env.qa.isCitizen(),false,JSON.stringify(options));
  assert.ok(!env.qa.availableRoles(true).some(([role])=>role==='citizen'));
  const before=JSON.stringify(env.qa.state.data);
  assert.throws(()=>env.qa.submitResident(valid()));assert.equal(JSON.stringify(env.qa.state.data),before);
 }
 const local=setup();assert.ok(local.qa.availableRoles(true).some(([role])=>role==='citizen'));
 for(const api of [false,true]){
  const env=setup({api});assert.deepEqual(plain(env.qa.availableRoles().map(([role])=>role)),roles);
 }
});
check('Mass-import action is admin-only while citizens get their own submission action',async()=>{
 for(const api of [false,true])for(const role of [...roles,'citizen']){
  const env=setup({api});env.qa.state.data.user={id:'test',role};env.qa.state.page='items';
  const actions=controls(env.qa.pageActions(),'button').map(button=>button['data-action']);
  assert.equal(actions.includes('import'),role==='admin');assert.equal(env.qa.canImport(),role==='admin');
  assert.equal(actions.includes('resident-submit'),role==='citizen'&&!api);
  if(role!=='admin'){
   const before=JSON.stringify(env.qa.state.data);await assert.rejects(env.qa.importRows([{text:'Forged import'}]));
   assert.equal(JSON.stringify(env.qa.state.data),before);
  }
 }
 const local=setup();const result=await local.qa.importRows([{text:'Admin import request',source_id:'portal'}]);assert.equal(result.created,1);
 const shared=setup({shared:true,api:true});assert.equal(shared.qa.canImport(),false);
 await assert.rejects(shared.qa.importRows([{text:'Not allowed in shared news'}]));
 const resident=setup();citizen(resident);
 assert.equal(controls(resident.qa.pageHeading(),'button').filter(button=>button['data-action']==='resident-submit').length,1);
});
check('Department field starts hidden and disabled for every non-employee role',()=>{
 const env=setup();
 for(const role of [...roles,'citizen']){
  const html=env.qa.roleDepartmentField({role,department_id:'utilities'}),field=controls(html,'label')[0],select=controls(html,'select')[0];
  assert.equal('hidden' in field,role!=='department');assert.equal('disabled' in select,role!=='department');
  assert.equal('required' in select,role==='department');
 }
});
check('Changing demo role synchronizes department visibility and form submission',()=>{
 const env=setup(),fixture=roleForm(env);env.qa.bindRoleDepartment(fixture.form);
 for(const role of ['admin','department','viewer','citizen','analyst','department']){
  fixture.selectRole.value=role;fixture.selectRole.onchange();
  assert.equal(fixture.field.hidden,role!=='department');assert.equal(fixture.department.disabled,role!=='department');
  assert.equal(fixture.department.required,role==='department');
 }
});
check('Applying a demo role clears irrelevant department ownership and resets resident navigation',()=>{
 const env=setup(),fixture=roleForm(env);
 env.qa.state.page='admin';env.qa.state.filters={department_id:'other',q:'stale'};env.qa.state.messages=[{text:'Internal'}];
 env.qa.accountModal();assert.match(env.window.__dialog.body,/value="citizen"/);
 fixture.selectRole.value='citizen';fixture.selectRole.onchange();fixture.form.onsubmit({preventDefault(){}});
 assert.equal(env.qa.state.data.user.role,'citizen');assert.equal(env.qa.state.data.user.department_id,null);
 assert.equal(env.qa.state.page,'items');assert.equal(env.qa.state.filters.department_id,'');assert.equal(env.qa.state.filters.q,'');
 assert.deepEqual(plain(env.qa.state.messages),[]);assert.equal(env.location.hash,'items');
 fixture.selectRole.value='department';fixture.selectRole.onchange();fixture.form.onsubmit({preventDefault(){}});
 assert.equal(env.qa.state.data.user.department_id,'utilities');assert.equal(env.qa.state.data.user.id,'demo-staff-utilities');
 fixture.selectRole.value='analyst';fixture.selectRole.onchange();fixture.form.onsubmit({preventDefault(){}});
 assert.equal(env.qa.state.data.user.department_id,null);assert.equal(env.qa.state.data.user.id,'demo-analyst');
 assert.equal(env.qa.preferences.department_id,'utilities','Remember the employee selection for later');
});
check('Server profile offers no local role switch or citizen role',()=>{
 const env=setup({api:true});env.qa.accountModal();
 assert.doesNotMatch(env.window.__dialog.body,/role-form|value="citizen"/);
 assert.equal(controls(env.window.__dialog.body,'select').length,0);
});

(async()=>{for(const {name,run}of tests){await run();console.log('PASS '+name);}console.log(`\n${tests.length} role and resident checks passed.`);})()
 .catch(error=>{console.error(error);process.exitCode=1;});
