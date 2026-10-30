'use strict';
// node tests/test_admin_guides.js — deterministic rendering and form regressions.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const plain=value=>JSON.parse(JSON.stringify(value));
const read=name=>fs.readFileSync(path.join(__dirname,'../dist',name),'utf8');
const pages=['overview','items','problems','departments','analytics','chat','sources','admin'];
const adminTabs=['settings','departments','users','logs'];
const current={city:'Павлодар',confidence_threshold:.6,sla_hours:24,public_retention_days:365,direct_retention_days:30};
const values=()=>Object.fromEntries(Object.entries(current).map(([key,value])=>[key,String(value)]));
function setup({shared=false,fetcher,saved={}}={}){
 const elements=new Map(),storage=new Map(Object.entries(saved)),listeners=new Map();
 const blank=()=>({querySelectorAll:()=>[],style:{}});
 const document={body:blank(),documentElement:{lang:'ru'},title:'',
  addEventListener(name,fn){if(!listeners.has(name))listeners.set(name,[]);listeners.get(name).push(fn);},
  querySelector:selector=>elements.get(selector)||null,querySelectorAll:()=>[],
  createTreeWalker:()=>({nextNode:()=>null})};
 class FormDataMock{constructor(form){this.values=Object.entries(form.values||{});}[Symbol.iterator](){return this.values[Symbol.iterator]();}}
 const window={__QALA_SHARED__:shared,addEventListener(){}};
 const context=vm.createContext({window,document,NodeFilter:{SHOW_TEXT:4},URL,Intl,console,
  FormData:FormDataMock,localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},
  fetch:(...args)=>fetcher?fetcher(...args):Promise.reject(Error('Unexpected network request'))});
 for(const name of ['i18n.js','workflow.js','guides.js'])vm.runInContext(read(name),context,{filename:name});
 let app=read('app.js');const boot=app.lastIndexOf('UI.apply(document.body);start()');
 assert.ok(boot>0,'App boot entry is available for isolated tests');
 app=app.slice(0,boot)+`window.__qa={state,preferences,pageHeading,headingActions,adminPage,settingsForm,settingsPayload,adminDepartments,usersPanel,filteredAdminLogs,logsTable,help,bindAdminEvents,persistDemo,demoUsers};
 modal=(title,body,footer)=>{window.__dialog={title,body,footer};};
 render=()=>{window.__renders=(window.__renders||0)+1;};
 toast=message=>{window.__toast=message;};})();`;
 vm.runInContext(app,context,{filename:'app.js'});
 const qa=window.__qa;
 qa.state.data={synthetic:true,mode:'static-demo',settings:{...current},
  user:{id:'admin',username:'admin',name:'Administrator',role:'admin'},
  departments:[{id:'utilities',name:'ЖКХ',keywords:['water','heat'],responsible:'Operator'},
   {id:'custom',name:'Custom team',keywords:['custom keyword'],responsible:'Custom owner'}],
  sources:[],items:[],logs:[]};
 qa.state.users=[{id:'admin',username:'admin',name:'Administrator',role:'admin',enabled:true}];
 return {qa,window,document,elements,storage,context,guides:window.QalaGuides,ui:window.QalaI18n};
}
function controls(html,tag){
 const result=[];
 for(const match of html.matchAll(new RegExp('<'+tag+'\\b([^>]*)>','g'))){
  const attributes={};
  for(const attribute of match[1].matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+)))?/g))attributes[attribute[1]]=attribute[2]??attribute[3]??attribute[4]??'';
  result.push(attributes);
 }
 return result;
}
function settingsFixture(env,formValues=values()){
 const submit={disabled:false},reset={disabled:true},status={textContent:''};
 const form={values:formValues,dataset:{},querySelector:selector=>selector==='[type=submit]'?submit:selector==='[type=reset]'?reset:null};
 env.elements.set('#settings-form',form);env.elements.set('#settings-state',status);
 env.qa.bindAdminEvents();return {form,submit,reset,status};
}
const tests=[];
function check(name,run){tests.push({name,run});}

check('Every section heading has exactly one usable Instruction button, including Overview',()=>{
 const {qa}=setup();
 for(const page of pages){
  qa.state.page=page;
  const buttons=controls(qa.pageHeading(),'button').filter(button=>button['data-action']==='help');
  assert.equal(buttons.length,1,page);assert.ok(!('disabled' in buttons[0]),page);
 }
});
check('Contextual guides cover all pages, admin subtabs and three languages',()=>{
 const {guides}=setup();
 for(const lang of ['ru','kk','en']){
  const contexts=[];
  for(const page of pages){
   const guide=guides.get(page,lang,'settings');contexts.push(JSON.stringify(guide));
   for(const value of [guide.title,guide.intro,guide.note,...guide.steps.flatMap(step=>[step.title,step.text])]){
    assert.equal(typeof value,'string',`${lang}/${page}`);assert.ok(value.trim(),`${lang}/${page}`);
    assert.doesNotMatch(value,/\bundefined\b|\bNaN\b/);
   }
   assert.ok(guide.steps.length>=2,`${lang}/${page} contains actionable steps`);
  }
  assert.equal(new Set(contexts).size,pages.length,`${lang}: page-specific content`);
  const adminGuides=adminTabs.map(tab=>guides.get('admin',lang,tab));
  assert.equal(new Set(adminGuides.map(guide=>JSON.stringify(guide))).size,adminTabs.length,`${lang}: tab-specific content`);
  for(const guide of adminGuides)assert.ok(guide.steps.every(step=>step.title&&step.text));
 }
 for(const page of pages)assert.equal(new Set(['ru','kk','en'].map(lang=>guides.get(page,lang,'settings').intro)).size,3,page);
});
check('Instruction dialog follows the current page, language and admin subtab',()=>{
 const {qa,ui,window,guides}=setup();
 for(const lang of ['ru','kk','en'])for(const [page,tab]of [['problems','settings'],['sources','settings'],...adminTabs.map(tab=>['admin',tab])]){
  ui.set(lang);qa.state.page=page;qa.state.adminTab=tab;qa.help();
  const expected=guides.get(page,lang,tab);
  assert.equal(window.__dialog.title,expected.title);
  assert.match(window.__dialog.body,new RegExp('data-guide-page="'+page+'"'));
  assert.equal(controls(window.__dialog.footer,'button')[0]['data-action'],'close-modal');
 }
});
check('Guide fallbacks are complete and a caller cannot alter another guide result',()=>{
 const {guides}=setup();
 assert.deepEqual(plain(guides.get('unknown','unknown','unknown')),plain(guides.get('overview','ru','settings')));
 assert.deepEqual(plain(guides.get('admin','ru','unknown')),plain(guides.get('admin','ru','settings')));
 const result=guides.get('problems','en','settings'),original=result.steps[0].text;
 result.steps[0].text='Changed by caller';result.steps.push({title:'Extra',text:'Extra'});
 assert.equal(guides.get('problems','en','settings').steps[0].text,original);
 assert.equal(guides.get('problems','en','settings').steps.length,result.steps.length-1);
});
check('Admin navigation preserves server role boundaries',()=>{
 const {qa}=setup();qa.state.data.user.role='admin';
 assert.deepEqual(controls(qa.adminPage(),'button').filter(b=>b['data-admin-tab']).map(b=>b['data-admin-tab']),adminTabs);
 qa.state.data.user.role='analyst';qa.state.adminTab='users';
 const analyst=qa.adminPage();
 assert.equal(qa.state.adminTab,'logs');
 assert.deepEqual(controls(analyst,'button').filter(b=>b['data-admin-tab']).map(b=>b['data-admin-tab']),['logs']);
 assert.ok(!controls(analyst,'button').some(b=>b['data-action']==='add-user'));
 for(const role of ['viewer','department']){
  qa.state.data.user.role=role;
  assert.equal(controls(qa.adminPage(),'button').filter(b=>b['data-admin-tab']).length,0);
  assert.doesNotMatch(qa.adminPage(),/id="settings-form"|data-edit-user=/);
 }
});
check('Shared settings show a read-only city and omit the unavailable Direct control',()=>{
 const shared=setup({shared:true}),local=setup();
 const sharedFields=controls(shared.qa.settingsForm(),'input');
 assert.ok('readonly' in sharedFields.find(field=>field.name==='city'));
 assert.ok(!sharedFields.some(field=>field.name==='direct_retention_days'));
 const localFields=controls(local.qa.settingsForm(),'input');
 assert.ok(!('readonly' in localFields.find(field=>field.name==='city')));
 assert.ok(localFields.some(field=>field.name==='direct_retention_days'));
});
check('Settings payload normalizes form values and strips unsupported fields',()=>{
 const {qa}=setup();const result=qa.settingsPayload({...values(),city:'  Павлодар  ',injected:'drop'},current);
 assert.deepEqual(plain(result),current);assert.equal(typeof result.sla_hours,'number');
 const shared=qa.settingsPayload({...values(),city:'Changed city',direct_retention_days:'99999',injected:'drop'},current,true);
 assert.deepEqual(plain(shared),{confidence_threshold:.6,sla_hours:24,public_retention_days:365});
});
check('Previously valid server values and both ends of the numeric ranges remain editable',()=>{
 const {qa}=setup();
 for(const confidence of ['0','0.62','1'])assert.equal(qa.settingsPayload({...values(),confidence_threshold:confidence},current).confidence_threshold,Number(confidence));
 const minimum=qa.settingsPayload({...values(),confidence_threshold:'0',sla_hours:'1',public_retention_days:'2',direct_retention_days:'1'},current);
 assert.equal(minimum.public_retention_days,2);assert.equal(minimum.sla_hours,1);
 const maximum=qa.settingsPayload({...values(),confidence_threshold:'1',sla_hours:'720',public_retention_days:'3650',direct_retention_days:'3649'},current);
 assert.equal(maximum.direct_retention_days,3649);assert.equal(maximum.sla_hours,720);
 const shared=qa.settingsPayload({confidence_threshold:'0.62',sla_hours:'24',public_retention_days:'365'},current,true);
 assert.deepEqual(plain(shared),{confidence_threshold:.62,sla_hours:24,public_retention_days:365});
});
check('Invalid numeric settings and inconsistent retention cannot be submitted',()=>{
 const {qa}=setup();
 for(const [key,value]of [['confidence_threshold','NaN'],['confidence_threshold','1.1'],['confidence_threshold','-1'],
  ['sla_hours','0'],['sla_hours','721'],['sla_hours','2.5'],['sla_hours',''],
  ['public_retention_days','1'],['public_retention_days','3651'],['direct_retention_days','0'],['direct_retention_days','3.5']]){
  assert.throws(()=>qa.settingsPayload({...values(),[key]:value},current),`${key}=${value}`);
 }
 assert.throws(()=>qa.settingsPayload({...values(),city:'  '},current));
 assert.throws(()=>qa.settingsPayload({...values(),direct_retention_days:'365'},current));
 assert.throws(()=>qa.settingsPayload({...values(),public_retention_days:'30'},current,true));
});
check('Custom department, keyword, user and log content is escaped in display and search attributes',()=>{
 const {qa}=setup(),danger='<img src=x onerror="bad()"> & "quoted"';
 qa.state.data.departments=[{id:'custom" onclick="bad()',name:danger,keywords:[danger],responsible:danger}];
 qa.state.users=[{id:'u" onclick="bad()',name:danger,username:danger,role:'viewer',department_id:qa.state.data.departments[0].id}];
 qa.state.data.logs=[{user:danger,action:danger,details:{note:danger},created_at:'2026-10-30T12:00:00Z'}];
 for(const html of [qa.adminDepartments(),qa.usersPanel(),qa.logsTable(qa.state.data.logs)]){
  assert.doesNotMatch(html,/<img\b|onclick="bad\(\)"/);
  assert.ok(html.includes('&lt;img src=x onerror=&quot;bad()&quot;&gt; &amp; &quot;quoted&quot;'));
 }
});
check('Log search finds matching older loaded records before applying the visible 30-row limit',()=>{
 const {qa}=setup();
 qa.state.data.logs=Array.from({length:45},(_,i)=>({id:i,action:i===40?'Needle event':'Other event',user:'Operator',created_at:'2026-10-30T12:00:00Z'}));
 qa.state.adminQuery={logs:'needle'};
 assert.equal(qa.filteredAdminLogs().length,1);
 assert.equal(qa.filteredAdminLogs()[0].id,40);
 assert.match(qa.logsTable(qa.filteredAdminLogs()),/Needle event/);
});
check('Unsaved settings survive help and tab changes until explicit reset',()=>{
 const env=setup(),{qa}=env,{form,reset}=settingsFixture(env);
 form.values.city='Draft city';form.values.sla_hours='48';form.oninput();
 assert.equal(reset.disabled,false);
 assert.equal(qa.state.data.settings.city,'Павлодар');
 qa.state.page='admin';qa.state.adminTab='settings';qa.help();
 qa.state.adminTab='logs';qa.adminPage();qa.state.adminTab='settings';
 let fields=controls(qa.settingsForm(),'input');
 assert.equal(fields.find(field=>field.name==='city').value,'Draft city');
 assert.equal(fields.find(field=>field.name==='sla_hours').value,'48');
 form.onreset({preventDefault(){}});
 assert.equal(qa.state.settingsDraft,null);
 fields=controls(qa.settingsForm(),'input');assert.equal(fields.find(field=>field.name==='city').value,'Павлодар');
});
check('Failed save keeps the draft and prevents simultaneous duplicate requests',async()=>{
 let resolveFetch,requests=0;
 const env=setup({fetcher:()=>{requests++;return new Promise(resolve=>{resolveFetch=resolve;});}});
 env.qa.state.api=true;
 const {form,submit,reset,status}=settingsFixture(env);
 form.values.sla_hours='48';form.oninput();
 const saving=form.onsubmit({preventDefault(){}});
 assert.equal(submit.disabled,true);assert.equal(reset.disabled,true);
 await form.onsubmit({preventDefault(){}});assert.equal(requests,1);
 resolveFetch({ok:false,status:500,json:async()=>({error:'Save failed'})});await saving;
 assert.equal(env.qa.state.data.settings.sla_hours,24);
 assert.equal(env.qa.state.settingsDraft.sla_hours,'48');
 assert.equal(submit.disabled,false);assert.equal(reset.disabled,false);
 assert.equal(status.textContent,'Изменения не сохранены');
 assert.equal(env.window.__toast,'Save failed');
});
check('A failed settings save remains handled after navigating away from the form',async()=>{
 let rejectFetch;
 const env=setup({fetcher:()=>new Promise((resolve,reject)=>{rejectFetch=reject;})});
 env.qa.state.api=true;
 const {form}=settingsFixture(env);
 form.values.sla_hours='48';form.oninput();
 const saving=form.onsubmit({preventDefault(){}});
 env.qa.state.adminTab='logs';
 env.elements.delete('#settings-state');env.elements.delete('#settings-form');
 rejectFetch(Error('Connection lost'));
 await saving;
 assert.equal(env.window.__toast,'Connection lost');
 assert.equal(env.qa.state.settingsDraft.sla_hours,'48');
 assert.equal(env.qa.state.data.settings.sla_hours,24);
 assert.equal(env.qa.state.adminTab,'logs');
});
check('Demo users persist in browser data without storing the active account session',()=>{
 const env=setup();env.qa.state.users=[{id:'saved-user',username:'saved',name:'Edited name',role:'viewer',enabled:false}];
 env.qa.persistDemo();const stored=JSON.parse(env.storage.get('qala-pulse-demo-v3'));
 assert.deepEqual(stored.demo_users,[{id:'saved-user',username:'saved',name:'Edited name',role:'viewer',enabled:false}]);
 assert.equal(stored.user,undefined);
 const reopened=setup();reopened.qa.state.data=stored;reopened.qa.state.users=undefined;
 assert.deepEqual(plain(reopened.qa.demoUsers()),stored.demo_users);
});
(async()=>{
 for(const {name,run}of tests){await run();console.log('PASS '+name);}
 console.log(`\n${tests.length} admin and contextual-guide checks passed.`);
})().catch(error=>{console.error(error);process.exitCode=1;});
