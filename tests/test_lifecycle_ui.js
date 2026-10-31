'use strict';
// Request lifecycle in the staff UI: one next-step action per stage and role, plus the task board.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'../dist',name),'utf8');

function setup(){
 const elements=new Map();
 const document={body:{querySelectorAll:()=>[],style:{}},documentElement:{lang:'ru'},title:'',
  addEventListener(){},querySelector:selector=>elements.get(selector)||null,querySelectorAll:()=>[],
  createTreeWalker:()=>({nextNode:()=>null})};
 const window={addEventListener(){}};
 const context=vm.createContext({window,document,location:{hash:'#items'},NodeFilter:{SHOW_TEXT:4},URL,Intl,console,
  localStorage:{getItem:()=>null,setItem(){}},fetch:()=>Promise.reject(Error('Unexpected network request'))});
 for(const name of ['i18n.js','workflow.js','guides.js'])vm.runInContext(read(name),context,{filename:name});
 let app=read('app.js');const boot=app.lastIndexOf('UI.apply(document.body);start()');
 assert.ok(boot>0,'App boot can be isolated');
 app=app.slice(0,boot)+`window.__qa={state,nextStepPanel,bindNextStep,workBoard,aiPanel,aiNote};
 updateItem=async(id,patch)=>{window.__patches.push({id,patch});};
 closeModal=()=>{};render=()=>{};toast=message=>{window.__toast=message;};})();`;
 vm.runInContext(app,context,{filename:'app.js'});
 window.__patches=[];
 const qa=window.__qa;qa.state.api=true;
 qa.state.data={settings:{confidence_threshold:.6,sla_hours:24},sources:[],logs:[],
  departments:[{id:'utilities',name:'ЖКХ',keywords:[]},{id:'improvement',name:'Благоустройство',keywords:[]}],
  items:[],user:{id:'admin',username:'admin',name:'Админ',role:'admin'}};
 qa.state.assignees=[{id:'staff-improvement',name:'Сотрудник · Благоустройство',role:'department',department_id:'improvement'}];
 return {qa,window,elements};
}
const item=(extra={})=>({id:'r1',text:'Не горят фонари',department_id:'improvement',departments:['improvement'],status:'new',published_at:new Date().toISOString(),...extra});
const as=(env,role,department_id=null)=>{env.qa.state.data.user={id:role==='department'?'staff-improvement':role,username:role,name:role,role,department_id};};
// A minimal stand-in for the rendered #next-step block: buttons by data-step, fields by name.
function mount(env,html,values={}){
 const buttons=[...html.matchAll(/data-step="([a-z]+)"/g)].map(m=>({dataset:{step:m[1]},disabled:false}));
 const fields={};for(const name of ['department_id','assignee_id','resolution_summary'])if(html.includes(`name="${name}"`))fields[name]={value:values[name]??'',innerHTML:''};
 env.elements.set('#next-step',{querySelector:selector=>fields[(selector.match(/name=([a-z_]+)/)||[])[1]]||null,querySelectorAll:()=>buttons});
 return buttons;
}
async function press(env,x,step,values){const html=env.qa.nextStepPanel(x);const buttons=mount(env,html,values);env.qa.bindNextStep(x);
 const button=buttons.find(b=>b.dataset.step===step);assert.ok(button,`button ${step} is shown`);await button.onclick();return env.window.__patches.at(-1)?.patch;}

const tests=[];const check=(name,run)=>tests.push({name,run});

check('admin hands a new request to a department with an optional assignee',async()=>{
 const env=setup();const x=item({needs_review:true});
 const html=env.qa.nextStepPanel(x);assert.match(html,/Передать в подразделение/);assert.match(html,/name="assignee_id"/);
 assert.deepEqual(JSON.parse(JSON.stringify(await press(env,x,'assign',{department_id:'improvement',assignee_id:'staff-improvement'}))),{needs_review:false,assignee_id:'staff-improvement',status:'assigned'});
 assert.deepEqual(JSON.parse(JSON.stringify(await press(env,x,'assign',{department_id:'utilities',assignee_id:''}))),{department_id:'utilities',departments:['utilities'],needs_review:false,status:'assigned'});
});
check('department staff see a handed-over task and take it into work as the assignee',async()=>{
 const env=setup();as(env,'department','improvement');const x=item({status:'assigned'});
 assert.match(env.qa.nextStepPanel(x),/Новая задача вашего подразделения/);
 assert.deepEqual(JSON.parse(JSON.stringify(await press(env,x,'start'))),{status:'in_progress',assignee_id:'staff-improvement'});
 assert.doesNotMatch(env.qa.nextStepPanel(item()),/data-step="assign"/,'staff cannot redistribute');
 assert.deepEqual(JSON.parse(JSON.stringify(await press(env,item(),'accept'))),{status:'assigned',assignee_id:'staff-improvement'});
});
check('resolving requires an answer for the resident',async()=>{
 const env=setup();as(env,'department','improvement');const x=item({status:'in_progress',assignee_id:'staff-improvement'});
 env.window.__patches.length=0;
 assert.equal(await press(env,x,'resolve',{resolution_summary:'   '}),undefined);assert.match(env.window.__toast,/результат решения/i);
 assert.deepEqual(JSON.parse(JSON.stringify(await press(env,x,'resolve',{resolution_summary:'Заменены светильники'}))),{status:'resolved',resolution_summary:'Заменены светильники'});
});
check('only administrators and analysts close or reopen a resolved request',async()=>{
 const env=setup();const x=item({status:'resolved'});
 assert.deepEqual(JSON.parse(JSON.stringify(await press(env,x,'close'))),{status:'closed'});
 assert.deepEqual(JSON.parse(JSON.stringify(await press(env,x,'reopen'))),{status:'in_progress'});
 as(env,'department','improvement');const html=env.qa.nextStepPanel(x);
 assert.doesNotMatch(html,/data-step=/);assert.match(html,/Ожидает проверки и закрытия/);
 assert.match(env.qa.nextStepPanel(item({status:'closed'})),/Обращение закрыто/);
 as(env,'viewer');assert.equal(env.qa.nextStepPanel(x),'','viewers get no actions');
});
check('the task board counts each stage for the role',()=>{
 const env=setup();env.qa.state.filters.period='';
 env.qa.state.data.items=[item({id:'a'}),item({id:'b',status:'assigned'}),item({id:'c',status:'assigned'}),item({id:'d',status:'in_progress'}),item({id:'e',status:'resolved'})];
 const admin=env.qa.workBoard();
 for(const [status,count] of [['new',1],['assigned',2],['in_progress',1],['resolved',1]])assert.match(admin,new RegExp(`data-work-status="${status}" aria-pressed="false"><strong>${count}</strong>`),status);
 as(env,'department','improvement');const staff=env.qa.workBoard();
 assert.match(staff,/Задачи подразделения/);assert.match(staff,/Переданы нам/);assert.doesNotMatch(staff,/data-work-status="new"/);
 as(env,'viewer');assert.equal(env.qa.workBoard(),'');
});

check('AI settings show the state and lock what the key does not allow',()=>{
 const env=setup();const ai=(extra={})=>({state:'no_key',provider:'gemini',model:'gemini-3.8-flash',key_configured:false,paid_tier:false,daily_limit:200,usage:{requests:0},pending:0,last_error:'',...extra});
 env.qa.state.data.settings.ai_daily_limit=200;env.qa.state.data.ai=ai();
 let html=env.qa.aiPanel();assert.match(html,/Ключ не настроен/);assert.match(html,/name="ai_enabled"  disabled|name="ai_enabled" [^>]*disabled/);assert.match(html,/data-ai-queue="new" disabled/);
 assert.match(html,/name="ai_private" [^>]*disabled/);assert.match(html,/Недоступно на бесплатном тарифе/);
 env.qa.state.data.ai=ai({state:'active',key_configured:true,usage:{requests:7},pending:3});env.qa.state.data.settings.ai_enabled=true;
 html=env.qa.aiPanel();assert.match(html,/Работает/);assert.match(html,/Сегодня: 7 \/ 200/);assert.match(html,/В очереди: 3/);assert.doesNotMatch(html,/data-ai-queue="new" disabled/);assert.doesNotMatch(html,/name="ai_enabled" [^>]*disabled/);
 as(env,'analyst');assert.equal(env.qa.aiPanel(),'','only administrators change AI settings');
});
check('the card says who analysed the request',()=>{
 const env=setup();
 assert.match(env.qa.aiNote(item({analysis_engine:'gemini:gemini-3.8-flash'})),/Анализ: ИИ/);
 assert.match(env.qa.aiNote(item({analysis_engine:'local',ai_status:'pending'})),/в очереди/);
 assert.match(env.qa.aiNote(item({analysis_engine:'local',ai_result:{department_id:'utilities',sentiment:'negative',rationale:'Нет воды'}})),/Подсказка ИИ[^]*Нет воды/);
 assert.equal(env.qa.aiNote(item({analysis_engine:'local'})),'');
});

(async()=>{let failed=0;for(const t of tests){try{await t.run();}catch(error){failed++;console.error('FAIL',t.name,'\n',error);}}
 if(failed){console.error(`${failed} of ${tests.length} lifecycle UI checks failed.`);process.exit(1);}
 console.log(`${tests.length} lifecycle UI checks passed.`);})();
