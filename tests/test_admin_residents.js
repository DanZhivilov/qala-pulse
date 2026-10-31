'use strict';
// Shared resident queue: authorization, dataset isolation, localization and save regressions.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'../dist',name),'utf8');
const plain=value=>JSON.parse(JSON.stringify(value));
class Element {
 constructor(tag='div',attributes={},children=[]){this.tagName=tag.toUpperCase();this.attributes={...attributes};this.children=[];this.parentElement=null;this.value=attributes.value??'';children.forEach(child=>this.append(child));}
 append(child){if(typeof child==='string')child={nodeValue:child,parentElement:null};child.parentElement=this;this.children.push(child);return child;}
 hasAttribute(name){return Object.hasOwn(this.attributes,name);}
 getAttribute(name){return this.attributes[name]??null;}
 setAttribute(name,value){this.attributes[name]=String(value);}
 matches(selector){return selector.startsWith('[')?this.hasAttribute(selector.slice(1,-1)):this.tagName.toLowerCase()===selector;}
 closest(selector){for(let element=this;element;element=element.parentElement)if(selector.split(',').some(part=>element.matches(part.trim())))return element;return null;}
 querySelectorAll(selector){let found=[];for(const child of this.children)if(child instanceof Element){if(selector.split(',').some(part=>child.matches(part.trim())))found.push(child);found.push(...child.querySelectorAll(selector));}return found;}
 set innerHTML(value){this.html=value;this.children=[];for(const child of parseHTML(value).children)this.append(child);}
 get innerHTML(){return this.html||'';}
}
function textNodes(root){return root.children.flatMap(child=>child instanceof Element?textNodes(child):[child]);}
function parseHTML(html){
 const root=new Element('section'),stack=[root];
 const decode=value=>value.replace(/&(amp|lt|gt|quot|#39);/g,(_,name)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"}[name]));
 for(const token of html.match(/<[^>]*>|[^<]+/g)||[]){
  if(token.startsWith('</')){const tag=token.match(/^<\/([^\s>]+)/)?.[1]?.toUpperCase();while(stack.length>1){if(stack.pop().tagName===tag)break;}continue;}
  if(token.startsWith('<')){const match=token.match(/^<([a-zA-Z0-9-]+)([\s\S]*?)\/?\s*>$/);if(!match)continue;const attrs={};for(const attr of match[2].matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+)))?/g))attrs[attr[1]]=decode(attr[2]??attr[3]??attr[4]??'');const element=stack.at(-1).append(new Element(match[1],attrs));if(!['INPUT','IMG','BR','HR','META','LINK'].includes(element.tagName)&&!token.endsWith('/>'))stack.push(element);}
  else stack.at(-1).append(decode(token));
 }
 return root;
}
function interfaceText(tree){return textNodes(tree).filter(node=>!node.parentElement.closest('[data-original],script,style,[data-language-select]')).map(node=>node.nodeValue).join(' ');}
const item=()=>({id:'a46aa5a3-9029-4f48-b276-5258bdc4d347',request_number:'QP-A46AA5A3-9029-4F48-B276-5258BDC4D347',text:'Обзор',address:'Тональность',district:'Подразделения',status:'new',public_response:'Приоритет',department_id:null,created_at:'2026-10-30T10:00:00Z',updated_at:'2026-10-30T10:00:00Z',_revision:2});
const response=(data,status=200)=>({ok:status<400,status,json:async()=>data});
function setup({shared=true,api=true,role='admin',hosted=!shared,fetcher}={}){
 const elements=new Map(),calls=[];elements.set('#app',new Element());
 const document={body:new Element(),documentElement:{lang:'ru'},title:'',addEventListener(){},querySelector:selector=>elements.get(selector)||null,querySelectorAll:()=>[],createTreeWalker(root){const nodes=textNodes(root);let index=0;return{nextNode:()=>nodes[index++]||null}}};
 class FormDataMock{constructor(form){this.entries=Object.entries(form.values||{});}[Symbol.iterator](){return this.entries[Symbol.iterator]();}}
 const window={__QALA_SHARED__:shared,__QALA_PUBLIC_DEMO__:hosted,addEventListener(){}};
 const context=vm.createContext({window,document,location:{hash:'#residents'},URL,URLSearchParams,Intl,console,NodeFilter:{SHOW_TEXT:4},FormData:FormDataMock,localStorage:{getItem:()=>null,setItem(){}},fetch:async(url,options)=>{calls.push({url,options});if(!fetcher)throw Error('Unexpected network request');return fetcher(url,options);}});
 for(const name of ['i18n.js','workflow.js','guides.js'])vm.runInContext(read(name),context,{filename:name});
 let app=read('app.js');const boot=app.lastIndexOf('UI.apply(document.body);start()');assert.ok(boot>0);
 app=app.slice(0,boot)+`window.__qa={state,canManageResidents,residentAdminPage,loadResidentQueue,openServerResident,bindResidentQueue,pageActions,pageHeading,pageContent,newsPresentation,applyUI,help,accountModal,loginView,onlineResidentIntro,workspaceLink,renderUI:render};
 modal=(title,body,footer)=>{window.__dialog={title,body,footer};};closeModal=()=>{window.__closed=true;};
 render=()=>{window.__renders=(window.__renders||0)+1;};refresh=async()=>{window.__refreshedPage=state.page;};bindLocalEvents=()=>{};mountProblemMap=()=>{};toast=message=>{window.__toast=message;};})();`;
 vm.runInContext(app,context,{filename:'app.js'});const qa=window.__qa;
 qa.state.api=api;qa.state.page='residents';qa.state.residentQueueLoaded=true;qa.state.residentQueueUser='admin-1';
 qa.state.data={mode:shared?'shared':'static-demo',data_kind:shared?'public_news':undefined,settings:{city:'Павлодар',sla_hours:24},user:{id:'admin-1',name:'Administrator',username:'admin',role},departments:[{id:'utilities',name:'ЖКХ'},{id:'custom',name:'Обзор'}],items:[{id:'news-1',text:'RSS_NEWS_ORIGINAL',status:'new',priority:'low',published_at:'2026-10-30T00:00:00Z',created_at:'2026-10-30T00:00:00Z',departments:['utilities']}],sources:[],logs:[]};
 return {qa,window,document,elements,calls,context,ui:window.QalaI18n};
}
function editForm(env,values={status:'assigned',department_id:'utilities',public_response:'Проверяем освещение.'}){
 const button={disabled:false},feedback={textContent:''};
 const form={values,isConnected:true,querySelector:selector=>selector==='[type=submit]'?button:selector==='#resident-save-feedback'?feedback:null};
 env.elements.set('#server-resident-form',form);return{form,button,feedback};
}
const tests=[];function check(name,run){tests.push({name,run});}

check('Cloud navigation opens the relocated demo while local Python mode keeps its existing navigation',()=>{
 const shared=setup({shared:true,hosted:false}),hosted=setup({shared:false,hosted:true}),local=setup({shared:false,hosted:false});
 assert.match(shared.qa.workspaceLink(),/href="\/demo\/"/);assert.doesNotMatch(shared.qa.workspaceLink(),/href="\/"/);
 assert.match(hosted.qa.workspaceLink(),/href="\/workspace\/"/);assert.match(hosted.qa.workspaceLink(),/href="\/resident\/"/);
 assert.equal(local.qa.workspaceLink(),'');
});
check('The workspace brand returns hosted visitors home and preserves the local overview route with a valid local logo',()=>{
 for(const options of [{shared:true,hosted:false,api:true},{shared:false,hosted:true,api:false},{shared:false,hosted:false,api:true},{shared:false,hosted:false,api:false}]){
  const env=setup(options);env.qa.renderUI();const brand=env.elements.get('#app').querySelectorAll('a').find(node=>(node.getAttribute('class')||'').split(/\s+/).includes('brand'));
  assert.ok(brand);assert.equal(brand.getAttribute('href'),options.shared||options.hosted?'/':'#overview');assert.ok(textNodes(brand).some(node=>node.nodeValue.includes('Qala Pulse')));
  const use=brand.querySelectorAll('use')[0];assert.ok(use,'Brand symbol is connected');const url=new URL(use.getAttribute('href'),'https://qala.test');assert.equal(url.origin,'https://qala.test');assert.equal(url.pathname,'/landing-icons.svg');assert.equal(url.hash,'#brand');assert.match(read(url.pathname.slice(1)),/<symbol\b[^>]*id="brand"/);
  assert.equal(env.calls.length,0);
 }
 for(const filename of ['index.html','resident.html']){
  const html=read(filename),use=html.match(/<use\b[^>]*href="([^"]+)"/);assert.ok(use,'Loading brand is connected in '+filename);const url=new URL(use[1],'https://qala.test');assert.equal(url.origin,'https://qala.test');assert.equal(url.pathname,'/landing-icons.svg');assert.equal(url.hash,'#brand');
 }
});

check('Resident queue navigation and actions require a shared server administrator',async()=>{
 for(const shared of [false,true])for(const api of [false,true])for(const role of ['admin','analyst','department','viewer','citizen']){
  const env=setup({shared,api,role}),allowed=shared&&api&&role==='admin';
  assert.equal(env.qa.canManageResidents(),allowed);env.qa.renderUI();
  const links=env.elements.get('#app').querySelectorAll('[data-nav]').filter(node=>node.getAttribute('data-nav')==='residents');
  assert.equal(links.length,allowed?1:0,JSON.stringify({shared,api,role}));
  if(!allowed){assert.match(env.qa.residentAdminPage(),/Нужен вход администратора/);await env.qa.loadResidentQueue();await env.qa.openServerResident(item().id);assert.equal(env.calls.length,0);assert.equal(env.window.__dialog,undefined);assert.doesNotMatch(env.qa.pageActions(),/refresh-residents/);}
 }
});
check('Resident list fetch uses its own endpoint and never mixes records into RSS data',async()=>{
 const record=item(),env=setup({fetcher:async()=>response({requests:[record],total:7})});env.qa.state.residentQueueFilter={q:'Сатпаева & 104',status:'new'};
 const before=JSON.stringify(env.qa.state.data);await env.qa.loadResidentQueue();
 assert.equal(env.calls.length,1);const url=new URL(env.calls[0].url,'https://example.org');assert.equal(url.pathname,'/api/resident-admin');assert.equal(url.searchParams.get('q'),'Сатпаева & 104');assert.equal(url.searchParams.get('status'),'new');
 assert.deepEqual(plain(env.qa.state.residentRequests),[record]);assert.equal(env.qa.state.residentTotal,7);assert.equal(env.qa.state.residentQueueLoaded,true);assert.equal(env.qa.state.residentQueueLoading,false);assert.equal(JSON.stringify(env.qa.state.data),before);
});
check('A pending queue fetch cannot populate a different account and duplicate loads are suppressed',async()=>{
 let release;const env=setup({fetcher:()=>new Promise(resolve=>{release=resolve})});const loading=env.qa.loadResidentQueue();await env.qa.loadResidentQueue();assert.equal(env.calls.length,1);
 env.qa.state.data.user={id:'admin-2',role:'admin'};release(response({requests:[item()],total:1}));await loading;
 assert.equal(env.qa.state.residentRequests?.length||0,0);assert.equal(env.qa.state.residentQueueLoading,false);
});
check('A resident detail requested by a previous administrator cannot open in the next account',async()=>{
 let release;const env=setup({fetcher:()=>new Promise(resolve=>{release=resolve})});editForm(env);
 const loading=env.qa.openServerResident(item().id);env.qa.state.data.user={id:'admin-2',role:'admin'};
 release(response({request:item()}));await loading;assert.equal(env.window.__dialog,undefined);
});
check('Queue and detail render authored content as text and offer only current or next workflow status',async()=>{
 const record={...item(),status:'in_progress',text:'<script>AUTHORED</script>',address:'<img src=x onerror=alert(1)>',public_response:'</textarea><img src=x onerror=alert(2)>'};
 const env=setup({fetcher:async()=>response({request:record})});env.qa.state.residentRequests=[record];editForm(env);await env.qa.openServerResident(record.id);
 for(const html of [env.qa.residentAdminPage(),env.window.__dialog.body]){assert.doesNotMatch(html,/<script>|<img/);assert.match(html,/&lt;/);}
 const tree=parseHTML(env.window.__dialog.body),status=tree.querySelectorAll('select').find(node=>node.getAttribute('name')==='status');
 assert.deepEqual(status.querySelectorAll('option').map(node=>node.getAttribute('value')),['in_progress','resolved']);
 assert.deepEqual(tree.querySelectorAll('select,textarea,input').map(node=>node.getAttribute('name')).sort(),['department_id','public_response','status']);
 assert.equal(tree.querySelectorAll('textarea').length,1);assert.equal(textNodes(tree.querySelectorAll('textarea')[0])[0].nodeValue,record.public_response);assert.equal(tree.querySelectorAll('textarea')[0].hasAttribute('data-original'),true);
});
check('Bot requests show title, category, channel, tone, urgency and Telegram ID; the title is escaped',async()=>{
 const record={...item(),channel:'telegram',category:'lighting',title:'<b>Не работает уличное освещение</b>',sentiment:'negative',urgency:'high',telegram_user_id:777001};
 const env=setup({fetcher:async()=>response({request:record})});env.qa.state.residentRequests=[record];editForm(env);await env.qa.openServerResident(record.id);
 const detail=env.window.__dialog.body,list=env.qa.residentAdminPage();
 for(const text of ['Уличное освещение','Telegram-бот','Отрицательные','Высокий','777001'])assert.match(detail,new RegExp(text));
 assert.match(list,/Telegram-бот · Уличное освещение/);assert.doesNotMatch(detail+list,/<b>/);assert.match(detail,/&lt;b&gt;/);
 const web={...item()};env.qa.state.residentRequests=[web];assert.match(env.qa.residentAdminPage(),/Онлайн-приёмная/);
});
check('Saving sends only the revision and permitted public fields, then reloads the separate queue',async()=>{
 const record=item(),env=setup({fetcher:async(url,options)=>response(url.includes('?')?{requests:[{...record,status:'assigned'}],total:1}:{request:record})});
 const {form}=editForm(env,{status:'assigned',department_id:'',public_response:'Проверяем.',text:'forged',address:'forged',access_code:'DO_NOT_SEND',_revision:900,comments:'INTERNAL'});
 await env.qa.openServerResident(record.id);await form.onsubmit({preventDefault(){}});
 const save=env.calls.find(call=>call.options.method==='PATCH');assert.ok(save);assert.deepEqual(JSON.parse(save.options.body),{_revision:2,status:'assigned',public_response:'Проверяем.',department_id:null});
 assert.equal(env.calls.filter(call=>call.url.startsWith('/api/resident-admin?')).length,1);assert.equal(env.window.__closed,true);assert.equal(env.qa.state.residentRequests[0].status,'assigned');assert.equal(env.qa.state.data.items[0].id,'news-1');
});
check('A save conflict keeps the response draft and prevents duplicate concurrent saves',async()=>{
 let release;const record=item(),env=setup({fetcher:async(url,options)=>options.method==='PATCH'?new Promise(resolve=>{release=resolve}):response({request:record})});
 const {form,button,feedback}=editForm(env);await env.qa.openServerResident(record.id);const saving=form.onsubmit({preventDefault(){}});await form.onsubmit({preventDefault(){}});
 assert.equal(env.calls.filter(call=>call.options.method==='PATCH').length,1);assert.equal(button.disabled,true);release(response({error:'Обращение изменено. Обновите данные'},409));await saving;
 assert.equal(button.disabled,false);assert.equal(form.values.public_response,'Проверяем освещение.');assert.equal(env.window.__closed,undefined);assert.equal(feedback.textContent,'Обращение изменено. Обновите данные');assert.equal(env.calls.length,2);
});
check('Resident headings, forms, empty states and errors localize without RSS relabelling or authored-data changes',async()=>{
 const record=item(),env=setup({fetcher:async()=>response({request:record})});editForm(env);
 for(const language of ['ru','kk','en']){
  env.ui.set(language);env.qa.state.residentRequests=[record];env.qa.state.residentTotal=1;
  await env.qa.openServerResident(record.id);
  const trees=[parseHTML(env.qa.pageHeading()+env.qa.residentAdminPage()),parseHTML('<h2>'+env.window.__dialog.title+'</h2>'+env.window.__dialog.body),parseHTML(env.qa.onlineResidentIntro())];
  env.qa.state.residentRequests=[];trees.push(parseHTML(env.qa.residentAdminPage()));env.qa.state.residentQueueLoading=true;trees.push(parseHTML(env.qa.residentAdminPage()));env.qa.state.residentQueueLoading=false;env.qa.state.residentQueueError='Требуется вход';trees.push(parseHTML(env.qa.residentAdminPage()));env.qa.state.residentQueueError='';
  for(const tree of trees){env.qa.applyUI(tree);if(language==='en'){assert.doesNotMatch(interfaceText(tree),/[А-Яа-яЁё]/);for(const node of tree.querySelectorAll('[aria-label],[placeholder],[title]'))if(!node.closest('[data-original]'))for(const attr of ['aria-label','placeholder','title'])assert.doesNotMatch(node.getAttribute(attr)||'',/[А-Яа-яЁё]/);}}
  assert.ok(interfaceText(trees[0]).includes(env.ui.text('Обращения жителей')));assert.ok(!interfaceText(trees[0]).includes(({ru:'Публичные публикации',kk:'Жарияланымдар',en:'Publications'})[language]));
  for(const message of ['Требуется вход','Обращение изменено. Обновите данные','Добавьте ответ жителю перед завершением обращения','Статусы меняются последовательно','Обращение не найдено','Неизвестное подразделение']){assert.ok(env.ui.dictionary[message]);if(language!=='ru')assert.notEqual(env.ui.text(message),message);if(language==='en')assert.doesNotMatch(env.ui.text(message),/[А-Яа-яЁё]/);}
  for(const value of ['Обзор','Тональность','Подразделения','Приоритет'])assert.ok(textNodes(trees[1]).some(node=>node.nodeValue===value&&node.parentElement.closest('[data-original]')),'Authored value changed: '+value);
  env.qa.state.page='overview';env.qa.renderUI();const nav=env.elements.get('#app').querySelectorAll('[data-nav]').find(node=>node.getAttribute('data-nav')==='residents');assert.ok(nav);assert.ok(textNodes(nav).map(node=>node.nodeValue).join('').includes(env.ui.text('Обращения жителей')));env.qa.state.page='residents';
 }
});
check('The shared resident guide is distinct from the browser demonstration in every language',()=>{
 const env=setup();for(const language of ['ru','kk','en']){
  env.ui.set(language);env.qa.help();const guide=env.window.QalaGuides.get('residents',language),demo=env.window.QalaGuides.get('resident',language);
  assert.notEqual(guide.title,demo.title);assert.equal(env.window.__dialog.title,guide.title);assert.equal(guide.steps.length,4);assert.ok(guide.note.length>50);assert.doesNotMatch([guide.title,guide.intro,guide.note,...guide.steps.flatMap(step=>[step.title,step.text])].join(' '),/<[^>]+>/);
  for(const step of guide.steps)assert.ok(env.window.__dialog.body.includes(step.title));if(language==='en')assert.doesNotMatch(guide.title+guide.intro+guide.note+guide.steps.map(step=>step.text).join(' '),/[А-Яа-яЁё]/);
 }
});
check('Hosted residents receive submission and receipt help while local demo help remains separate',()=>{
 for(const language of ['ru','kk','en'])for(const hosted of [true,false]){
  const env=setup({shared:false,api:false,role:'citizen',hosted});env.ui.set(language);env.qa.help();
  const key=hosted?'resident-online':'resident',guide=env.window.QalaGuides.get(key,language);assert.equal(env.window.__dialog.title,guide.title);assert.equal(guide.steps.length,4);
  assert.notEqual(env.window.QalaGuides.get('resident-online',language).title,env.window.QalaGuides.get('resident',language).title);
  if(hosted){const content=[guide.intro,guide.note,...guide.steps.flatMap(step=>[step.title,step.text])].join(' ');assert.ok(content.includes('.txt'));assert.ok(content.includes('ID'));assert.ok(content.includes('Qala Pulse'));assert.ok(content.includes('SMS'));if(language==='en')assert.doesNotMatch(content,/[А-Яа-яЁё]/);}
 }
});
check('Hosted profile describes real shared submissions while the local profile retains demo wording',()=>{
 const live='Житель может открыть онлайн-приёмную и отправить обращение в общую базу. Массовое добавление обращений доступно только администратору.',demo='Житель может оставить демообращение и увидеть его статус. Массовое добавление обращений доступно только администратору.';
 for(const language of ['ru','kk','en'])for(const hosted of [true,false]){
  const env=setup({shared:false,api:false,role:'citizen',hosted}),role={value:'citizen'},department={},field={querySelector:()=>department};
  env.elements.set('#role-form',{querySelector:selector=>selector==='[name=role]'?role:selector==='[data-role-department]'?field:null});
  env.ui.set(language);env.qa.accountModal();const tree=parseHTML(env.window.__dialog.body);env.qa.applyUI(tree);
  assert.ok(interfaceText(tree).includes(env.ui.text(hosted?live:demo)));assert.ok(!interfaceText(tree).includes(env.ui.text(hosted?demo:live)));
  if(language==='en')assert.doesNotMatch(interfaceText(tree),/[А-Яа-яЁё]/);
 }
});
check('Successful sign-in restores a valid direct-link route before refreshing the workspace',async()=>{
 for(const [hash,expected]of [['#residents','residents'],['#analytics','analytics'],['#items','items'],['#missing-page','overview'],['#toString','overview'],['','overview']]){
  const env=setup({fetcher:async()=>response({ok:true})}),form={values:{username:'test-admin',password:'fixture-password'}};
  env.qa.state.page='overview';env.context.location.hash=hash;env.elements.set('#login-form',form);env.qa.loginView();await form.onsubmit({preventDefault(){},currentTarget:form});
  assert.equal(env.calls.length,1);assert.equal(env.calls[0].url,'/api/login');assert.equal(env.qa.state.page,expected);assert.equal(env.window.__refreshedPage,expected,'The workspace refreshed before restoring '+hash);
 }
});
(async()=>{for(const {name,run}of tests){await run();console.log('PASS '+name);}console.log(`\n${tests.length} shared resident UI checks passed.`);})().catch(error=>{console.error(error);process.exitCode=1;});
