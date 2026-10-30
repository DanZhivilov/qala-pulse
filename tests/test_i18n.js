'use strict';
// Run with node tests/test_i18n.js. No browser or external dependencies required.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../dist/i18n.js'),'utf8');

class Element {
  constructor(tag='div',attributes={},children=[]) {
    this.tagName=tag.toUpperCase();this.attributes={...attributes};this.children=[];
    this.parentElement=null;this.value=attributes.value??'';
    children.forEach(child=>this.append(child));
  }
  append(child) {if(typeof child==='string')child={nodeValue:child,parentElement:null};child.parentElement=this;this.children.push(child);return child;}
  hasAttribute(name){return Object.hasOwn(this.attributes,name);}
  getAttribute(name){return this.attributes[name]??null;}
  setAttribute(name,value){this.attributes[name]=String(value);}
  matches(selector){return selector.startsWith('[')?this.hasAttribute(selector.slice(1,-1)):this.tagName.toLowerCase()===selector;}
  closest(selector){for(let element=this;element;element=element.parentElement)if(selector.split(',').some(part=>element.matches(part.trim())))return element;return null;}
  querySelectorAll(selector){let found=[];for(const child of this.children)if(child instanceof Element){if(selector.split(',').some(part=>child.matches(part.trim())))found.push(child);found.push(...child.querySelectorAll(selector));}return found;}
}
function textNodes(root){return root.children.flatMap(child=>child instanceof Element?textNodes(child):[child]);}
function setup(saved) {
  const document={body:new Element(),documentElement:{lang:'ru'},title:'',addEventListener(){},querySelector(){return null},createTreeWalker(root){const nodes=textNodes(root);let index=0;return{nextNode(){return nodes[index++]||null}}}};
  const context=vm.createContext({window:{addEventListener(){}},document,NodeFilter:{SHOW_TEXT:4},localStorage:{getItem(){return saved?JSON.stringify({lang:saved}):null}},URL,Intl,console});
  vm.runInContext(source,context,{filename:'i18n.js'});
  return {api:context.window.QalaI18n,document,context};
}
function parseHTML(html){
  const root=new Element('section'),stack=[root];
  const decode=value=>value.replace(/&(amp|lt|gt|quot|#39);/g,(_,name)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"}[name]));
  for(const token of html.match(/<[^>]*>|[^<]+/g)||[]){
    if(token.startsWith('</')){const tag=token.match(/^<\/([^\s>]+)/)?.[1]?.toUpperCase();while(stack.length>1){const popped=stack.pop();if(popped.tagName===tag)break;}continue;}
    if(token.startsWith('<')){
      const match=token.match(/^<([a-zA-Z0-9-]+)([\s\S]*?)\/?\s*>$/);if(!match)continue;
      const attributes={};for(const attr of match[2].matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+)))?/g))attributes[attr[1]]=decode(attr[2]??attr[3]??attr[4]??'');
      const element=stack.at(-1).append(new Element(match[1],attributes));
      if(!['INPUT','IMG','BR','HR','META','LINK'].includes(element.tagName)&&!token.endsWith('/>'))stack.push(element);
    }else stack.at(-1).append(decode(token));
  }
  return root;
}
function setupApp(){
  const env=setup();vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/workflow.js'),'utf8'),env.context);vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/map-data.js'),'utf8'),env.context);let app=fs.readFileSync(path.join(__dirname,'../dist/app.js'),'utf8');
  const boot=app.lastIndexOf('UI.apply(document.body);start()');assert.ok(boot>0,'App boot entry must be present');
  app=app.slice(0,boot)+"window.__qa={state,preferences,normalizeData,clusters,departmentLabel,filterBar,pageHeading,overviewMetrics,recentActivity,overview,itemsPage,residentPage,residentItem,residentModal,problemsPage,problemCards,mapIsDemo,mapModel,mapPlaceholder,problemMapView,mapSelection,departmentsPage,analyticsPage,chatPage,chatMessage,sourcesPage,adminPage,usersPanel,settingsForm,showItem,departmentModal,sourceModal,editUserModal,workflowFields,workflowPanel,explanationHtml,newsPresentation,applyUI,kpis,clusterTitle,districtLabel};modal=(title,body,footer)=>{window.__dialog={title,body,footer};};})();";
  env.document.querySelector=selector=>['#department-form','#source-form','#user-edit-form','#resident-form'].includes(selector)?{}:null;
  vm.runInContext(app,env.context,{filename:'app.js'});
  const qa=env.context.window.__qa;const now=new Date().toISOString();
  qa.state.data={
    mode:'demo',settings:{city:'Экология',confidence_threshold:.6,public_retention_days:365,direct_retention_days:30,sla_hours:24},
    user:{id:'admin',username:'Индекс настроения',name:'Администратор',role:'admin'},
    departments:[{id:'custom-department',name:'Обзор',keywords:['Приоритет','Статус'],responsible:'Пользователь'},{id:'utilities',name:'Обзор',keywords:[],responsible:'Пользователь'}],
    sources:[{id:'custom-source',name:'Обращения',type:'portal',enabled:true,mode:'demo',keywords:['Приоритет'],interval_minutes:60,url:'https://example.org/Обзор'}],
    items:[{id:'fixture-item',text:'Обзор',source_id:'custom-source',source_name:'Обращения',source_type:'portal',url:'https://example.org/report',published_at:now,created_at:now,department_id:'custom-department',departments:['custom-department'],district:'Подразделения',address:'Тональность',object:'Тональность',problem_type:'Освещение',cluster_id:'fixture-cluster',sentiment:'negative',sentiment_score:-.6,priority:'high',priority_score:80,status:'new',reactions:4,replies:1,confidence:.8,language:'ru',needs_review:false,is_private:false}],
    logs:[{action:'Изменения сохранены',user:'Администратор',created_at:now,details:'Статус'}]
  };
  qa.state.users=[qa.state.data.user];qa.state.filters.period='';
  return {...env,qa};
}
let checks=0;
function check(name,run){run();checks++;console.log('PASS '+name);}

check('Complete bilingual dictionary with unique source entries',()=>{
  const {api}=setup();const rows=source.match(/const entries = `([\s\S]*?)`;/)[1].trim().split('\n');
  const keys=rows.map(row=>row.split('|')[0]);assert.equal(new Set(keys).size,keys.length);
  assert.ok(Object.keys(api.dictionary).length>300);
  for(const [key,translation]of Object.entries(api.dictionary)){
    assert.equal(typeof translation.en,'string',key);assert.equal(typeof translation.kk,'string',key);
    assert.ok(translation.en.trim(),key);assert.ok(translation.kk.trim(),key);
    if(key!=='Русский и қазақша · MVP 1.0')assert.ok(!/[А-Яа-яЁёӘәІіҢңҒғҮүҰұҚқӨөҺһ]/u.test(translation.en),'Russian/Cyrillic leftover in English: '+key);
  }
});
check('All main navigation and 11 department labels translate',()=>{
  const {api}=setup();
  const labels=['Обзор','Обращения','Проблемы','Подразделения','Аналитика','ИИ-ассистент','Источники','Администрирование','Образование','Культура','ЖКХ','Дороги и транспорт','Благоустройство','Здравоохранение','Экология','Безопасность и порядок','Социальная защита','Предпринимательство','Прочее'];
  for(const label of labels){assert.ok(api.dictionary[label],label);assert.equal(api.text(label,'ru'),label);assert.ok(!/[А-Яа-яЁё]/.test(api.text(label,'en')),label);}
  assert.equal(api.text('Благоустройство','kk'),'Абаттандыру');
});
check('All workflow values remain distinct from display labels',()=>{
  const {api}=setup();
  for(const label of ['Высокий','Средний','Низкий','Новое','Передано','В работе','Решено','Закрыто','Жалоба','Вопрос','Предложение','Благодарность','Информация','Положительные','Отрицательные','Нейтральные','Администратор','Аналитик','Сотрудник отдела','Наблюдатель'])assert.ok(api.dictionary[label],label);
  for(const value of ['new','assigned','in_progress','resolved','closed','department','negative','utilities'])assert.equal(api.text(value,'kk'),value);
});
check('Token boundaries and whitespace are preserved',()=>{
  const {api}=setup();assert.equal(api.text('  Обзор\n','en'),'  Overview\n');
  assert.equal(api.text('Обзоры','en'),'Обзоры');assert.equal(api.text('custom_Overview_123','kk'),'custom_Overview_123');
  assert.equal(api.text('123 обращений','en'),'123 requests');
});
check('Russian default and saved language selection',()=>{
  assert.equal(setup().api.lang,'ru');assert.equal(setup('kk').api.lang,'kk');
  const {api}=setup('en');assert.equal(api.locale,'en-GB');api.set('invalid');assert.equal(api.lang,'en');
});
check('DOM language switches are reversible and idempotent',()=>{
  const {api,document}=setup();const label=document.body.append(new Element('h1',{},['Обзор']));
  api.set('en');api.apply();assert.equal(label.children[0].nodeValue,'Overview');api.apply();assert.equal(label.children[0].nodeValue,'Overview');
  api.set('kk');api.apply();assert.equal(label.children[0].nodeValue,'Шолу');api.set('ru');api.apply();assert.equal(label.children[0].nodeValue,'Обзор');
});
check('Resident text equal to a dictionary key is never rewritten',()=>{
  const {api,document}=setup();const resident=document.body.append(new Element('p',{'data-original':''},['Обзор']));
  api.set('en');api.apply();assert.equal(resident.children[0].nodeValue,'Обзор');
  api.set('kk');api.apply();assert.equal(resident.children[0].nodeValue,'Обзор');
});
check('Custom source, department, district, user, keywords and log data stay original',()=>{
  const {api,document}=setup();
  for(const value of ['Обзор','Подразделение','Не указан','Администратор','город, дороги, школа','Изменения сохранены']){
    const container=document.body.append(new Element('span',{'data-original':''},[new Element('b',{'title':value},[value])]));
    api.set('en');api.apply();assert.equal(container.children[0].children[0].nodeValue,value);assert.equal(container.children[0].getAttribute('title'),value);
  }
});
check('Inputs and textareas retain user values while prompts translate',()=>{
  const {api,document}=setup();const input=document.body.append(new Element('input',{value:'Обзор',placeholder:'Название города','aria-label':'Название города'}));
  const area=document.body.append(new Element('textarea',{'data-original':''},['город, дороги, школа']));area.value='город, дороги, школа';
  api.set('en');api.apply();assert.equal(input.value,'Обзор');assert.equal(input.getAttribute('value'),'Обзор');assert.equal(input.getAttribute('placeholder'),'City name');
  assert.equal(area.value,'город, дороги, школа');assert.equal(area.children[0].nodeValue,'город, дороги, школа');
});
check('Select captions translate without changing underlying filter IDs',()=>{
  const {api,document}=setup();const select=document.body.append(new Element('select',{value:'utilities'},[
    new Element('option',{value:''},['Все подразделения']),new Element('option',{value:'utilities'},['ЖКХ']),new Element('option',{value:'custom','data-original':''},['Обзор'])]));
  api.set('en');api.apply();assert.equal(select.value,'utilities');assert.equal(select.children[0].children[0].nodeValue,'All departments');
  assert.equal(select.children[1].getAttribute('value'),'utilities');assert.equal(select.children[1].children[0].nodeValue,'Utilities');
  assert.equal(select.children[2].children[0].nodeValue,'Обзор');
});
check('Language autonyms and script/style contents are not translated',()=>{
  const {api,document}=setup();const selector=document.body.append(new Element('select',{'data-language-select':''},[new Element('option',{value:'ru'},['Русский'])]));
  const script=document.body.append(new Element('script',{},['Обзор']));const style=document.body.append(new Element('style',{},['Обзор']));
  api.set('en');api.apply();assert.equal(selector.children[0].children[0].nodeValue,'Русский');assert.equal(selector.value,'en');assert.equal(script.children[0].nodeValue,'Обзор');assert.equal(style.children[0].nodeValue,'Обзор');
});
check('New dialog nodes translate independently of earlier rendering',()=>{
  const {api,document}=setup();api.set('kk');api.apply();
  const modal=document.body.append(new Element('section',{},[new Element('h2',{},['Карточка обращения']),new Element('p',{'data-original':''},['Обзор'])]));
  api.apply(modal);assert.equal(modal.children[0].children[0].nodeValue,'Өтініш карточкасы');assert.equal(modal.children[1].children[0].nodeValue,'Обзор');
});
check('Actual app templates preserve original messages and custom metadata',()=>{
  const {api,qa}=setupApp();
  const scenarios=[
    [()=>qa.itemsPage(),['Обзор','Обращения','Подразделения']],
    [()=>qa.problemsPage(),['Обзор']],
    [()=>qa.departmentsPage(),['Обзор','Пользователь']],
    [()=>qa.analyticsPage(),['Подразделения']],
    [()=>qa.chatMessage({role:'user',text:'Обзор',citations:[{id:'fixture-item',text:'Обзор'}]}),['Обзор']],
    [()=>qa.sourcesPage(),['Обращения']],
    [()=>{qa.state.adminTab='departments';return qa.adminPage()},['Обзор','Приоритет','Статус','Пользователь']],
    [()=>{qa.state.adminTab='logs';return qa.adminPage()},['Изменения сохранены','Администратор','Статус']],
    [()=>qa.usersPanel(),['Индекс настроения']],
  ];
  const before=JSON.stringify(qa.state.data);
  for(const [render,preserved]of scenarios){
    const tree=parseHTML(render());const counts=new Map(preserved.map(value=>[value,textNodes(tree).filter(node=>node.nodeValue===value).length]));
    for(const [value,count]of counts)assert.ok(count>0,'Fixture value missing: '+value);
    for(const language of ['en','kk','ru']){
      api.set(language);api.apply(tree);
      for(const [value,count]of counts)assert.equal(textNodes(tree).filter(node=>node.nodeValue===value).length,count,'App template translated original data: '+value);
    }
  }
  assert.equal(JSON.stringify(qa.state.data),before,'Rendering must not change stored records');
});
check('Renamed builtin departments and editing fields retain raw data',()=>{
  const {api,qa,context}=setupApp();api.set('en');
  assert.equal(qa.departmentLabel(qa.state.data.departments[1]),'Обзор');
  qa.departmentModal('utilities');const tree=parseHTML(context.window.__dialog.body);api.apply(tree);
  const input=tree.querySelectorAll('input').find(node=>node.getAttribute('name')==='name');
  assert.equal(input.value,'Обзор');assert.ok(!input.value.includes('<span'));
});
check('Real filter options localize prompts while retaining IDs and custom labels',()=>{
  const {api,qa}=setupApp();api.set('en');const tree=parseHTML(qa.filterBar());api.apply(tree);
  const select=tree.querySelectorAll('select').find(node=>node.getAttribute('data-filter')==='department_id');
  const options=select.querySelectorAll('option');assert.equal(options[0].children[0].nodeValue,'All departments');
  assert.equal(options[1].getAttribute('value'),'custom-department');assert.equal(options[1].children[0].nodeValue,'Обзор');
  assert.equal(options[2].getAttribute('value'),'utilities');assert.equal(options[2].children[0].nodeValue,'Обзор');
});
check('Rendered main views have no untranslated Russian interface text in English',()=>{
  const {api,qa}=setupApp();api.set('en');
  const views=['pageHeading','filterBar','overviewMetrics','overview','itemsPage','problemsPage','departmentsPage','analyticsPage','chatPage','sourcesPage','usersPanel','settingsForm'];
  for(const view of views){
    const tree=parseHTML(qa[view]());api.apply(tree);
    const leftovers=textNodes(tree).filter(node=>!node.parentElement.closest('[data-original],script,style,[data-language-select]')&&/[А-Яа-яЁё]/.test(node.nodeValue)).map(node=>node.nodeValue.trim()).filter(Boolean);
    assert.deepEqual(leftovers,[],view+': untranslated interface text');
  }
});
check('All administration tabs localize English captions, help text and input labels',()=>{
  const {api,qa}=setupApp();api.set('en');
  for(const tab of ['settings','departments','users','logs']){
    qa.state.adminTab=tab;const tree=parseHTML(qa.adminPage());api.apply(tree);
    const leftovers=textNodes(tree).filter(node=>!node.parentElement.closest('[data-original],script,style,[data-language-select]')&&/[А-Яа-яЁё]/.test(node.nodeValue)).map(node=>node.nodeValue);
    for(const node of tree.querySelectorAll('[aria-label],[placeholder],[title]'))if(!node.closest('[data-original]'))for(const attribute of ['aria-label','placeholder','title'])if(/[А-Яа-яЁё]/.test(node.getAttribute(attribute)||''))leftovers.push(attribute+': '+node.getAttribute(attribute));
    assert.deepEqual(leftovers,[],tab+': untranslated administration interface');
  }
});
check('Resident page and request dialog localize while preserving authored text, addresses and results',()=>{
  const {api,qa,context}=setupApp();qa.state.api=false;qa.state.page='items';qa.state.data.user={id:'resident-1',role:'citizen',name:'Житель'};
  const record=qa.state.data.items[0];Object.assign(record,{demo_citizen:true,submitted_by:'resident-1',request_number:'QP-TEST',status:'resolved',resolution_summary:'Приоритет',comments:[{id:'internal',text:'Служебный комментарий',created_at:record.created_at}]});
  const before=JSON.stringify(qa.state.data);
  for(const language of ['ru','kk','en']){
    api.set(language);
    const page=parseHTML(qa.pageHeading()+qa.residentPage());api.apply(page);
    assert.ok(textNodes(page).some(node=>node.nodeValue===api.text('Мои обращения')));
    assert.ok(textNodes(page).some(node=>node.nodeValue===api.text('Решено')));
    qa.residentItem(record.id);const detail=parseHTML('<h2>'+context.window.__dialog.title+'</h2>'+context.window.__dialog.body);api.apply(detail);
    assert.ok(textNodes(detail).some(node=>node.nodeValue===api.text('Моё обращение')));
    for(const tree of [page,detail]){
      const originals=textNodes(tree).filter(node=>node.parentElement.closest('[data-original]')).map(node=>node.nodeValue);
      for(const value of ['QP-TEST','Обзор','Тональность'])assert.ok(originals.includes(value),'Resident UI changed original value: '+value);
      assert.ok(!textNodes(tree).some(node=>node.nodeValue.includes('Служебный комментарий')));
      if(language==='en'){const leftovers=textNodes(tree).filter(node=>!node.parentElement.closest('[data-original],script,style,[data-language-select]')&&/[А-Яа-яЁё]/.test(node.nodeValue)).map(node=>node.nodeValue);assert.deepEqual(leftovers,[],'Resident view has untranslated English interface text');}
    }
    assert.ok(textNodes(detail).some(node=>node.nodeValue==='Приоритет'&&node.parentElement.closest('[data-original]')),'Resolution text was translated');
  }
  assert.equal(JSON.stringify(qa.state.data),before,'Rendering the resident view changed stored data');
});
check('Resident empty state, submission prompts and validation messages support all three languages',()=>{
  const {api,qa,context}=setupApp();qa.state.api=false;qa.state.page='items';qa.state.data.user={id:'resident-1',role:'citizen',name:'Житель'};
  for(const language of ['ru','kk','en']){
    api.set(language);const emptyState=parseHTML(qa.residentPage());api.apply(emptyState);
    assert.ok(textNodes(emptyState).some(node=>node.nodeValue===api.text('У вас пока нет обращений')));
    qa.residentModal();const form=parseHTML('<h2>'+context.window.__dialog.title+'</h2>'+context.window.__dialog.body);api.apply(form);
    assert.ok(textNodes(form).some(node=>node.nodeValue===api.text('Оставить обращение')));
    const address=form.querySelectorAll('input').find(node=>node.getAttribute('name')==='address'),text=form.querySelectorAll('textarea')[0];
    address.value='Обзор';text.value='Приоритет';api.apply(form);assert.equal(address.value,'Обзор');assert.equal(text.value,'Приоритет');
    assert.equal(address.getAttribute('placeholder'),api.text('Улица, дом или городской ориентир'));
    assert.equal(text.getAttribute('placeholder'),api.text('Опишите проблему и что нужно исправить'));
    if(language==='en')for(const tree of [emptyState,form]){
      const leftovers=textNodes(tree).filter(node=>!node.parentElement.closest('[data-original],script,style')&&/[А-Яа-яЁё]/.test(node.nodeValue)).map(node=>node.nodeValue);
      for(const node of tree.querySelectorAll('[aria-label],[placeholder],[title]'))for(const attribute of ['aria-label','placeholder','title'])if(/[А-Яа-яЁё]/.test(node.getAttribute(attribute)||''))leftovers.push(node.getAttribute(attribute));
      assert.deepEqual(leftovers,[],'Resident prompts contain untranslated Russian');
    }
    for(const message of ['Житель','Опишите проблему: от 10 до 4000 символов','Укажите адрес: от 3 до 200 символов','Название района слишком длинное','Такое обращение уже есть в вашем списке','Демообращение добавлено в ваш список']){
      assert.ok(api.dictionary[message],message);if(language!=='ru')assert.notEqual(api.text(message),message,'Resident feedback was not localized: '+message);
    }
  }
});
check('Workflow comments, history and notes preserve authored data in every language',()=>{
  const {api,qa}=setupApp();const record=qa.state.data.items[0];record.assignee_name='Статус';record.assignee_id='person';record.comments=[{id:'c',author_name:'Подразделения',text:'Обзор',created_at:record.created_at}];record.workflow_history=[{id:'h',actor:'Обращения',action:'item.updated',at:record.created_at,changes:{resolution_summary:{from:'Приоритет',to:'Статус'}}}];record.resolution_summary='Обзор';record.overdue_reason='Подразделения';
  for(const language of ['ru','kk','en']){api.set(language);const tree=parseHTML(qa.workflowPanel(record)+qa.workflowFields(record));api.apply(tree);for(const value of ['Обзор','Подразделения','Приоритет','Статус'])assert.ok(textNodes(tree).some(node=>node.nodeValue===value),'Original workflow value lost: '+value);if(language==='en'){const leftovers=textNodes(tree).filter(node=>!node.parentElement.closest('[data-original],script,style,[data-language-select]')&&/[А-Яа-яЁё]/.test(node.nodeValue));assert.deepEqual(leftovers.map(x=>x.nodeValue),[]);}}
});
check('Public-news presentation labels cannot relabel original records or dataset disclaimer',()=>{
  const {api,qa}=setupApp();qa.state.data.data_kind='public_news';api.set('en');const tree=parseHTML('<section><h2>Настроение жителей</h2><p>Всего обращений</p><p data-original>Обращения</p><p data-original>Public news from Pavlodar and the region. These are media and government publications, not a sample of resident requests.</p></section>');qa.applyUI(tree);const text=textNodes(tree).map(x=>x.nodeValue);assert.ok(text.includes('Publication sentiment'));assert.ok(text.includes('Total publications'));assert.ok(text.includes('Обращения'));assert.ok(text.some(x=>x.endsWith('not a sample of resident requests.')));qa.state.data.data_kind=undefined;assert.equal(qa.newsPresentation('Resident sentiment'),'Resident sentiment');
});
check('Neutral-only and balanced samples never claim positive sentiment leads',()=>{
  const {api,qa}=setupApp();const sample={...qa.state.data.items[0],sentiment:'neutral',sentiment_score:0};
  for(const language of ['ru','kk','en']){api.set(language);const tree=parseHTML(qa.kpis([sample]));api.apply(tree);const words=textNodes(tree).map(n=>n.nodeValue).join(' ');assert.ok(words.includes(api.text('Нейтральный баланс')));assert.ok(!words.includes(api.text('Позитив преобладает')));}
});
check('News terminology preserves Russian and Kazakh case endings and localizes unknown district',()=>{
  const {api,qa}=setupApp();qa.state.data.data_kind='public_news';qa.state.data.mode='shared';qa.state.api=true;api.set('ru');assert.equal(qa.newsPresentation('с исходными обращениями'),'с исходными публикациями');api.set('kk');assert.equal(qa.newsPresentation('барлық өтініштің'),'барлық жарияланымның');assert.equal(qa.newsPresentation('Күннің өтініштерін ашу'),'Күннің жарияланымдарын ашу');assert.equal(qa.districtLabel('Не указан'),'Көрсетілмеген');assert.equal(qa.districtLabel('Северный'),'Северный');
});
check('News clusters use original headlines while manual and synthetic titles remain intact',()=>{
  const {api,qa}=setupApp();api.set('en');const item={...qa.state.data.items[0],title:'Обзор — новый мост открыт'};const cluster={items:[item],public:[item],name:'Прочее',department_id:'custom-department',district:'Не указан'};qa.state.data.data_kind='public_news';assert.equal(qa.clusterTitle(cluster),item.title);item.cluster_title='Ручная проблема';assert.equal(qa.clusterTitle(cluster),'Ручная проблема');delete item.cluster_title;delete qa.state.data.data_kind;assert.notEqual(qa.clusterTitle(cluster),item.title);
});
check('Recent activity orders real events across storage formats and excludes private or invalid entries',()=>{
  const {api,qa}=setupApp();const base=qa.state.data.items[0];
  const records=[
    {...base,id:'ascending',title:'Обзор',workflow_history:[
      {id:'early',action:'item.updated',at:'2026-10-30T12:00:00Z',actor:'Статус'},
      {id:'later',action:'comment.added',at:'2026-10-30T15:00:00Z',actor:'Статус'},
      {id:'invalid',action:'item.updated',at:'not-a-date',actor:'Invalid actor'},
    ]},
    {...base,id:'descending',title:'Подразделения',workflow_history:[
      {id:'latest',action:'cluster.merged',at:'2026-10-30T16:00:00Z',actor:{name:'Обращения'}},
      {id:'fallback-date',action:'item.update',created_at:'2026-10-30T13:00:00Z',actor:'Статус'},
      {id:'oldest',action:'item.updated',at:'2026-10-30T11:00:00Z',actor:'Old actor'},
      {id:'undated',action:'item.updated',actor:'Undated actor'},
    ]},
    {...base,id:'private',is_private:true,title:'Private secret',workflow_history:[{id:'secret',action:'item.updated',at:'2026-10-30T17:00:00Z',actor:'Private actor'}]},
  ];
  const before=JSON.stringify(records),tree=parseHTML(qa.recentActivity(records));
  assert.deepEqual(tree.querySelectorAll('time').map(node=>node.getAttribute('datetime')),['2026-10-30T16:00:00Z','2026-10-30T15:00:00Z','2026-10-30T13:00:00Z','2026-10-30T12:00:00Z']);
  assert.deepEqual(tree.querySelectorAll('[data-item]').map(node=>node.getAttribute('data-item')),['descending','ascending','descending','ascending']);
  const text=textNodes(tree).map(node=>node.nodeValue).join(' ');
  for(const excluded of ['Private secret','Private actor','Invalid actor','Undated actor','Old actor'])assert.ok(!text.includes(excluded),excluded);
  for(const language of ['en','kk','ru']){api.set(language);api.apply(tree);for(const original of ['Обзор','Подразделения','Статус','Обращения'])assert.ok(textNodes(tree).some(node=>node.nodeValue===original),'Activity rewrote authored text: '+original);}
  assert.equal(JSON.stringify(records),before,'Activity rendering must not change stored histories');
});
check('Empty activity does not invent status or publication events',()=>{
  const {api,qa}=setupApp();const item={...qa.state.data.items[0],status:'resolved',resolved_at:new Date().toISOString(),workflow_history:[],comments:[]};
  for(const language of ['ru','kk','en']){api.set(language);const tree=parseHTML(qa.recentActivity([item]));api.apply(tree);assert.equal(tree.querySelectorAll('[data-item]').length,0);assert.equal(tree.querySelectorAll('time').length,0);const text=textNodes(tree).map(node=>node.nodeValue).join(' ');assert.ok(text.includes(api.text('История изменений пока пуста')));assert.ok(text.includes(api.text('Изменения статусов и комментарии появятся здесь.')));}
});
check('Collapsed filters retain every control and selected value when expanded',()=>{
  const {qa}=setupApp();Object.assign(qa.state.filters,{department_id:'custom-department',source_id:'custom-source',district:'Подразделения',sentiment:'negative',priority:'high',status:'new',operational:'review',from:'2026-10-01',to:'2026-10-30'});
  const expected=['department_id','source_id','district','sentiment','priority','status','operational','from','to'];
  const before=JSON.stringify(qa.state.filters);
  for(const expanded of [false,true]){
    qa.state.more=expanded;const tree=parseHTML(qa.filterBar());const panel=tree.querySelectorAll('[id]').find(node=>node.getAttribute('id')==='additional-filters');
    assert.ok(panel);assert.equal(panel.hasAttribute('hidden'),!expanded);
    const toggle=tree.querySelectorAll('[data-action]').find(node=>node.getAttribute('data-action')==='more-filters');assert.equal(toggle.getAttribute('aria-expanded'),String(expanded));assert.equal(toggle.getAttribute('aria-controls'),'additional-filters');
    const fields=panel.querySelectorAll('[data-filter]');assert.deepEqual(fields.map(node=>node.getAttribute('data-filter')),expected);
    for(const field of fields){const key=field.getAttribute('data-filter'),value=field.tagName==='SELECT'?field.querySelectorAll('option').find(option=>option.hasAttribute('selected'))?.getAttribute('value'):field.value;assert.equal(value,qa.state.filters[key],key+' lost its selection');}
    for(const action of ['save-filters','load-filters','reset-filters'])assert.ok(panel.querySelectorAll('[data-action]').some(node=>node.getAttribute('data-action')===action),action+' missing');
  }
  assert.equal(JSON.stringify(qa.state.filters),before,'Toggling visibility must not reset filters');
});
check('Home has three actionable queue metrics without detailed charts and retains navigation and export',()=>{
  const {qa}=setupApp();const base=qa.state.data.items[0],future=new Date(Date.now()+86400000).toISOString(),past=new Date(Date.now()-86400000).toISOString();
  qa.state.data.items=[{...base,id:'review',needs_review:true,assignee_id:'',due_at:future},{...base,id:'overdue',status:'in_progress',assignee_id:'person',due_at:past},{...base,id:'done',status:'resolved',assignee_id:'',due_at:past}];qa.state.filters.operational='unassigned';
  const tree=parseHTML(qa.overview()),cards=tree.querySelectorAll('[data-operational-queue]');assert.deepEqual(cards.map(node=>node.getAttribute('data-operational-queue')),['review','unassigned','overdue']);
  assert.deepEqual(cards.map(node=>textNodes(node.querySelectorAll('strong')[0]).map(text=>text.nodeValue).join('')),['1','1','1']);
  assert.equal(tree.querySelectorAll('[data-date]').length,0);assert.equal(tree.querySelectorAll('[data-drill]').length,0);
  const classes=tree.querySelectorAll('[class]').flatMap(node=>node.getAttribute('class').split(/\s+/));for(const chart of ['chart-wrap','donut','metric-spark','kpi-grid'])assert.ok(!classes.includes(chart),'Detailed chart remains on home: '+chart);
  assert.ok(tree.querySelectorAll('[data-nav]').some(node=>node.getAttribute('data-nav')==='analytics'));assert.ok(tree.querySelectorAll('[data-nav]').some(node=>node.getAttribute('data-nav')==='problems'));
  for(const action of ['digest','export','load-filters'])assert.ok(tree.querySelectorAll('[data-action]').some(node=>node.getAttribute('data-action')===action),action+' lost from home');
});
check('Analytics preserves the original metrics and all detailed drill-downs',()=>{
  const {qa}=setupApp(),tree=parseHTML(qa.analyticsPage());
  const hasClass=(node,name)=>node.getAttribute('class').split(/\s+/).includes(name);
  assert.equal(tree.querySelectorAll('[class]').filter(node=>hasClass(node,'kpi-card')).length,4);
  assert.ok(tree.querySelectorAll('[data-date]').length>0,'Timeline drill-down missing');
  const drills=tree.querySelectorAll('[data-drill]');for(const dimension of ['department_id','source_id','status','sentiment','district'])assert.ok(drills.some(node=>node.getAttribute('data-drill')===dimension),dimension+' drill-down missing');
  for(const status of ['new','in_progress','resolved'])assert.ok(drills.some(node=>node.getAttribute('data-drill')==='status'&&node.getAttribute('data-value')===status),status+' queue missing');
  assert.ok(tree.querySelectorAll('[data-keyword]').length>0,'Topic drill-down missing');
  assert.ok(tree.querySelectorAll('[data-action]').some(node=>node.getAttribute('data-action')==='review-queue'),'Classification review missing');
  for(const pin of ['timeline','sentiment','departments'])assert.equal(tree.querySelectorAll('[data-pin]').filter(node=>node.getAttribute('data-pin')===pin).length,1,pin+' pin must remain available without duplicate controls');
});
check('Department roster retains every department and computes operational metrics without double-counting the summary',()=>{
  const {api,qa}=setupApp(),base=qa.state.data.items[0],past=new Date(Date.now()-86400000).toISOString(),future=new Date(Date.now()+86400000).toISOString();
  qa.state.data.departments.push({id:'empty',name:'Empty team',responsible:'No data owner',keywords:[]});
  qa.state.data.items=[
    {...base,id:'active',status:'in_progress',published_at:'2026-10-20T10:00:00Z',assigned_at:'2026-10-20T12:00:00Z',due_at:past},
    {...base,id:'shared',departments:['custom-department','utilities'],status:'resolved',sentiment:'positive',published_at:'2026-10-20T10:00:00Z',assigned_at:'2026-10-20T14:00:00Z',due_at:past},
    {...base,id:'second',department_id:'utilities',departments:['utilities'],status:'assigned',sentiment:'neutral',published_at:'2026-10-20T10:00:00Z',assigned_at:'invalid-date',due_at:future},
    {...base,id:'closed',status:'closed',published_at:'2026-10-20T10:00:00Z',assigned_at:'2026-10-20T09:00:00Z',due_at:past},
  ];
  const before=JSON.stringify(qa.state.data);
  for(const language of ['ru','kk','en']){
    api.set(language);const tree=parseHTML(qa.departmentsPage());qa.applyUI(tree);
    const buttons=tree.querySelectorAll('[data-drill]');assert.deepEqual(buttons.map(node=>node.getAttribute('data-value')),['custom-department','utilities','empty']);assert.ok(buttons.every(node=>node.getAttribute('data-drill')==='department_id'));
    const expected=[{total:'3',open:'1',overdue:'1',negative:'67%',response:'3.0 '+api.text('ч'),resolved:'2',max:'3'},{total:'2',open:'1',overdue:'0',negative:'0%',response:'4.0 '+api.text('ч'),resolved:'1',max:'2'},{total:'0',open:'0',overdue:'0',negative:'0%',response:'—',resolved:'0',max:'1'}];
    buttons.forEach((button,index)=>{
      const record=button.closest('section'),wanted=expected[index];
      const valueFor=label=>{const caption=record.querySelectorAll('small').find(node=>textNodes(node).map(text=>text.nodeValue).join('')===api.text(label));assert.ok(caption,'Department metric missing: '+label);return textNodes(caption.parentElement.querySelectorAll('strong')[0]).map(text=>text.nodeValue).join('');};
      assert.equal(valueFor('обращений'),wanted.total);assert.equal(valueFor('Открыто'),wanted.open);assert.equal(valueFor('Срок нарушен'),wanted.overdue);assert.equal(valueFor('Доля негатива'),wanted.negative);assert.equal(valueFor('Среднее время до передачи'),wanted.response);
      const progress=record.querySelectorAll('[role]').find(node=>node.getAttribute('role')==='progressbar');assert.ok(progress);assert.equal(progress.getAttribute('aria-valuenow'),wanted.resolved);assert.equal(progress.getAttribute('aria-valuemax'),wanted.max);
      assert.ok(textNodes(record).some(node=>node.nodeValue===(index===2?'No data owner':'Пользователь')),'Responsible person was translated or removed');
    });
    for(const [label,value]of [['Подразделений','3'],['Открытых обращений','2'],['Просроченных','1']]){const caption=tree.querySelectorAll('span').find(node=>textNodes(node).map(text=>text.nodeValue).join('')===api.text(label));assert.ok(caption,label+' summary missing');assert.equal(textNodes(caption.parentElement.querySelectorAll('strong')[0]).map(text=>text.nodeValue).join(''),value);}
  }
  assert.equal(JSON.stringify(qa.state.data),before,'Department rendering mutated data');
});
check('Analytics keeps source drill-down visible and all workload actions within a native disclosure',()=>{
  const {api,qa}=setupApp();
  for(const language of ['ru','kk','en']){
    qa.state.analyticsDetails=false;api.set(language);const tree=parseHTML(qa.analyticsPage());qa.applyUI(tree);const details=tree.querySelectorAll('details');assert.equal(details.length,1);const disclosure=details[0];assert.equal(disclosure.hasAttribute('open'),false);
    const summary=disclosure.querySelectorAll('summary')[0];assert.ok(summary);const summaryText=textNodes(summary).map(node=>node.nodeValue).join(' ');assert.ok(summaryText.includes(api.text('Нагрузка и рабочие очереди')));assert.ok(summaryText.includes(api.text('Открыть показатели подразделений и команды')));
    const sourceLinks=tree.querySelectorAll('[data-drill]').filter(node=>node.getAttribute('data-drill')==='source_id');assert.equal(sourceLinks.length,1);assert.equal(sourceLinks[0].getAttribute('data-value'),'custom-source');assert.equal(sourceLinks[0].closest('details'),null,'Source drill-down was hidden in extra metrics');
    assert.ok(disclosure.querySelectorAll('[data-drill]').some(node=>node.getAttribute('data-drill')==='department_id'));assert.ok(disclosure.querySelectorAll('[data-nav]').some(node=>node.getAttribute('data-nav')==='departments'));
    for(const status of ['new','in_progress','resolved'])assert.ok(disclosure.querySelectorAll('[data-drill]').some(node=>node.getAttribute('data-drill')==='status'&&node.getAttribute('data-value')===status));
    for(const action of ['review-queue','digest'])assert.ok(disclosure.querySelectorAll('[data-action]').some(node=>node.getAttribute('data-action')===action),action+' action missing from disclosure');
    const headings=tree.querySelectorAll('h2').map(node=>textNodes(node).map(text=>text.nodeValue).join(''));for(const heading of ['Динамика и настроение','География обращений','Темы и контекст'])assert.ok(headings.includes(api.text(heading)),heading+' is missing or untranslated');
    qa.state.analyticsDetails=true;const reopened=parseHTML(qa.analyticsPage());qa.applyUI(reopened);assert.equal(reopened.querySelectorAll('details')[0].hasAttribute('open'),true,'Rerender lost expanded workload details');assert.equal(qa.state.analyticsDetails,true);
  }
});
check('New department and analytics labels use publication terminology in the shared news workspace',()=>{
  const {api,qa}=setupApp();qa.state.data.data_kind='public_news';qa.state.data.mode='shared';qa.state.api=true;
  const expected={ru:['Открытых публикаций','География публикаций'],kk:['Ашық жарияланымдар','Жарияланымдар географиясы'],en:['Open publications','Publication geography']};
  for(const language of ['ru','kk','en']){
    api.set(language);const tree=parseHTML(qa.departmentsPage()+qa.analyticsPage());qa.applyUI(tree);const interfaceText=textNodes(tree).filter(node=>!node.parentElement.closest('[data-original],script,style,[data-language-select]')).map(node=>node.nodeValue).join(' ');
    for(const label of expected[language])assert.ok(interfaceText.includes(label),'News terminology missing: '+label);
    if(language==='en')assert.ok(!/[А-Яа-яЁё]/.test(interfaceText),'Untranslated Russian interface text in shared news views');
    assert.ok(textNodes(tree).some(node=>node.nodeValue==='Обращения'&&node.parentElement.closest('[data-original]')),'Source name was relabelled');
  }
});
check('Map and card selectors localize and demo controls stay restricted to synthetic browser data',()=>{
  const {api,qa}=setupApp();
  for(const language of ['ru','kk','en'])for(const synthetic of [false,true])for(const view of ['cards','map']){
    api.set(language);qa.state.data.synthetic=synthetic;qa.preferences.problemsView=view;const tree=parseHTML(qa.problemsPage());qa.applyUI(tree);
    const switches=tree.querySelectorAll('[data-problems-view]');assert.deepEqual(switches.map(node=>node.getAttribute('data-problems-view')),['cards','map']);
    for(const button of switches){const value=button.getAttribute('data-problems-view');assert.equal(button.getAttribute('aria-pressed'),String(value===view));assert.ok(textNodes(button).map(node=>node.nodeValue).join('').includes(api.text(value==='cards'?'Карточки':'Карта')));}
    assert.equal(tree.querySelectorAll('[data-map-demo]').length,view==='map'&&synthetic?1:0);
    if(language==='en'){const leftovers=textNodes(tree).filter(node=>!node.parentElement.closest('[data-original],script,style,[data-language-select]')&&/[А-Яа-яЁё]/.test(node.nodeValue)).map(node=>node.nodeValue);assert.deepEqual(leftovers,[],'Map/card English interface leftovers');}
  }
  qa.preferences.problemsView='map';qa.state.data.synthetic=true;qa.state.api=true;assert.equal(qa.mapIsDemo(),false);assert.equal(parseHTML(qa.problemsPage()).querySelectorAll('[data-map-demo]').length,0);
  qa.state.api=false;qa.state.data.data_kind='public_news';assert.equal(qa.mapIsDemo(),false);assert.equal(parseHTML(qa.problemsPage()).querySelectorAll('[data-map-demo]').length,0);
  delete qa.state.data.data_kind;qa.preferences.mapDemo=false;assert.equal(parseHTML(qa.problemsPage()).querySelectorAll('[data-map-demo]')[0].hasAttribute('checked'),false);
});
check('The original 38 groups survive switching between cards and map without changing filters or selections',()=>{
  const {qa}=setupApp();qa.state.data=qa.normalizeData(JSON.parse(fs.readFileSync(path.join(__dirname,'../dist/demo-data.json'),'utf8')));qa.state.filters.period='';
  const originalIds=Array.from(qa.clusters(),cluster=>cluster.id).sort();assert.equal(originalIds.length,38,'Original seed groups unexpectedly changed');qa.state.selectedClusters=originalIds.slice(0,2);
  const before=JSON.stringify({data:qa.state.data,filters:qa.state.filters,selection:qa.state.selectedClusters});
  for(const view of ['cards','map','cards']){
    qa.preferences.problemsView=view;const tree=parseHTML(qa.problemsPage());
    assert.deepEqual(Array.from(qa.clusters(),cluster=>cluster.id).sort(),originalIds);
    if(view==='cards'){assert.deepEqual(tree.querySelectorAll('[data-cluster]').map(node=>node.getAttribute('data-cluster')).sort(),originalIds);assert.equal(tree.querySelectorAll('[data-select-cluster]').filter(node=>node.hasAttribute('checked')).length,2);}
    else{const model=qa.mapModel();assert.deepEqual(Array.from(new Set([...model.points.map(point=>point.clusterId),...model.unlocated.map(cluster=>cluster.id)])).sort(),originalIds,'Map omitted groups without coordinates');}
    assert.ok(tree.querySelectorAll('[data-action]').some(node=>node.getAttribute('data-action')==='merge-problems'&&!node.hasAttribute('disabled')));
  }
  assert.equal(JSON.stringify({data:qa.state.data,filters:qa.state.filters,selection:qa.state.selectedClusters}),before);
});
check('Map respects current filters and department scope while excluding private coordinates',()=>{
  const {qa}=setupApp(),base=qa.state.data.items[0];
  qa.state.data.items=[
    {...base,id:'visible',cluster_id:'visible-cluster',latitude:52.2873,longitude:76.9674,location_verified:true,location_source:'https://example.org/location'},
    {...base,id:'private',cluster_id:'private-cluster',is_private:true,latitude:52.288,longitude:76.968,location_verified:true},
    {...base,id:'other',cluster_id:'other-cluster',department_id:'utilities',departments:['utilities'],latitude:52.289,longitude:76.969,location_verified:true,location_source:'https://example.org/location'},
  ];
  qa.state.data.user={id:'staff',name:'Team member',role:'department',department_id:'custom-department'};
  let model=qa.mapModel();assert.deepEqual(Array.from(model.points,point=>point.clusterId),['visible-cluster']);assert.ok(!model.points.some(point=>point.itemIds.includes('private')));
  qa.state.data.user.role='admin';qa.state.filters.department_id='utilities';model=qa.mapModel();assert.deepEqual(Array.from(model.points,point=>point.clusterId),['other-cluster']);
  const filters=JSON.stringify(qa.state.filters);qa.preferences.problemsView='map';qa.problemsPage();assert.equal(JSON.stringify(qa.state.filters),filters);
  qa.state.filters.department_id='';qa.state.data.user.role='viewer';model=qa.mapModel();assert.deepEqual(Array.from(model.points,point=>point.clusterId).sort(),['other-cluster','visible-cluster']);
  const tree=parseHTML(qa.problemsPage());assert.equal(tree.querySelectorAll('[data-select-cluster]').length,0);assert.ok(!tree.querySelectorAll('[data-action]').some(node=>node.getAttribute('data-action')==='merge-problems'));
});
check('Map selection preserves original addresses and escapes authored markup and unsafe links',()=>{
  const {api,qa,document}=setupApp(),base=qa.state.data.items[0],address='Обзор <img src=x onerror=alert(1)>',title='Статус <script>alert(1)</script>',text='Обращения <img src=x onerror=alert(2)>';
  qa.state.data.synthetic=true;qa.state.data.items=[{...base,id:'point-a',city:'Павлодар',cluster_id:'map-cluster',cluster_title:title,address,text,synthetic:true,location_source:'https://example.org/place?name=%22test%22'},{...base,id:'point-b',city:'Павлодар',cluster_id:'map-cluster',cluster_title:title,address,text,synthetic:true}];
  const container=new Element('div'),originalQuery=document.querySelector;let rendered='';
  Object.defineProperty(container,'innerHTML',{get(){return rendered},set(value){rendered=value;container.children=[];for(const child of parseHTML(value).children)container.append(child)}});
  document.querySelector=selector=>selector==='#map-selection'?container:originalQuery(selector);
  const points=[{clusterId:'map-cluster',itemIds:['point-a'],example:true}];
  for(const language of ['ru','kk','en']){
    api.set(language);qa.mapSelection(['map-cluster'],points);assert.equal(container.querySelectorAll('script').length,0);assert.equal(container.querySelectorAll('img').length,0);
    const originals=textNodes(container).filter(node=>node.parentElement.closest('[data-original]')).map(node=>node.nodeValue);for(const value of ['Павлодар, '+address,title,text])assert.ok(originals.includes(value),'Map changed original data: '+value);
    const sourceLink=container.querySelectorAll('a')[0];assert.equal(sourceLink.getAttribute('href'),'https://example.org/place?name=%22test%22');assert.equal(sourceLink.getAttribute('rel'),'noopener noreferrer');assert.ok(textNodes(sourceLink).map(node=>node.nodeValue).join('').includes(api.text('Источник адреса и координат')));
    assert.ok(textNodes(container).some(node=>node.nodeValue===api.text('Реальный адрес · вымышленное событие')));
    if(language==='en'){const leftovers=textNodes(container).filter(node=>!node.parentElement.closest('[data-original],script,style')&&/[А-Яа-яЁё]/.test(node.nodeValue)).map(node=>node.nodeValue);assert.deepEqual(leftovers,[]);}
  }
  qa.state.data.items[0].location_source='javascript:alert(1)';qa.mapSelection(['map-cluster'],points);assert.ok(container.querySelectorAll('a').every(node=>!/^javascript:/i.test(node.getAttribute('href')||'')));assert.ok(!rendered.includes('href="javascript:'));
  qa.state.data.user.role='viewer';qa.mapSelection(['map-cluster'],points);assert.equal(container.querySelectorAll('[data-select-cluster]').length,0);assert.equal(container.querySelectorAll('[data-assign-cluster]').length,0);assert.equal(container.querySelectorAll('[data-split-cluster]').length,0);assert.equal(container.querySelectorAll('[data-cluster]').length,1);
});
check('Pavlodar demo classification explanations localize without altering authored requests',()=>{
  const {api,qa,context}=setupApp();vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/pavlodar-demo.js'),'utf8'),context);
  const demo=context.window.QalaPavlodarDemo.apply({synthetic:true,mode:'demo',sources:[{id:'demo-portal',type:'portal'}],items:[],settings:{}},Date.parse('2026-10-30T12:00:00Z'));
  assert.equal(demo.items.length,15);const original=JSON.stringify(demo.items);
  for(const language of ['ru','kk','en'])for(const item of demo.items){
    api.set(language);const tree=parseHTML('<p>'+qa.explanationHtml(item.explanation)+'</p><p>'+qa.explanationHtml(item.priority_explanation)+'</p>');api.apply(tree);const rendered=textNodes(tree).map(node=>node.nodeValue).join(' ');
    for(const phrase of [item.explanation,item.priority_explanation].flatMap(value=>value.split(';').map(part=>part.trim())))assert.ok(rendered.includes(api.text(phrase)),'Untranslated explanation: '+phrase);
    if(language==='en')assert.ok(!/[А-Яа-яЁёӘәІіҢңҒғҮүҰұҚқӨөҺһ]/u.test(rendered),'Untranslated demo classification explanation');
    assert.ok(rendered.includes(api.text('ситуация вымышлена.')));assert.ok(rendered.includes(api.text('это не оценка реального состояния объекта.')));
    const created=item.workflow_history.find(event=>event.action==='item.created');assert.ok(created);const activity=parseHTML(qa.recentActivity([{...item,workflow_history:[created]}]));api.apply(activity);assert.ok(textNodes(activity).some(node=>node.nodeValue===api.text('Создано обращение')),'Created event was mislabelled as an update');
  }
  assert.equal(JSON.stringify(demo.items),original,'Explanation rendering changed original request data');
});
console.log(`\n${checks} i18n checks passed.`);
