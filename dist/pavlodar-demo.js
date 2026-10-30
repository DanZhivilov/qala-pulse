'use strict';
/* Versioned browser-demo migration. Places and coordinates are real public
   landmarks; every request, condition, assignment and outcome below is fictional.
   Sources verify the location only, never the existence of a reported problem. */
(() => {
 const hour=3600000,day=24*hour;
 const places=[
  {slug:'potanin-access',name:'Музей имени Г. Н. Потанина',address:'ул. Астана, 149',
   latitude:52.27775,longitude:76.93976,precision:'building',
   source:'https://kazakhstan.travel/ru/attractions/327',department:'social',
   problem:'Доступный подход к музею Потанина',kind:'suggestion',priority:'medium',status:'new',
   texts:[
    ['ru','Предлагаю оценить доступность подхода к музею для посетителей на колясках. В этом учебном примере нужен осмотр и план улучшений.'],
    ['kk','Музейге арбамен келетін адамдар үшін кіреберіс жолдың қолжетімділігін бағалауды ұсынамын. Бұл оқу мысалында тексеру жоспары қажет.'],
    ['ru','Предлагаю включить удобный подход к музею в план благоустройства. Это вымышленная учебная идея, а не сообщение о существующем нарушении.']
   ]},
  {slug:'library-lighting',name:'Областная библиотека имени С. Торайгырова',address:'ул. Академика Сатпаева, 104',
   latitude:52.2871283,longitude:76.9402129,precision:'building',
   source:'https://www.openstreetmap.org/way/355296015',department:'utilities',
   problem:'Проверка освещения у библиотеки',kind:'complaint',priority:'medium',status:'in_progress',
   texts:[
    ['ru','В учебном сценарии требуется проверить вечернее освещение подхода к библиотеке. Задача передана демонстрационному исполнителю.'],
    ['kk','Оқу сценарийінде кітапханаға баратын жолдың кешкі жарығын тексеру қажет. Тапсырма үлгілік орындаушыға берілді.'],
    ['ru','Вымышленная заявка на проверку фонарей у библиотеки: в демонстрационном процессе осмотр уже выполняется. Это не сообщение о реальной неисправности.']
   ]},
  {slug:'promenade-benches',name:'Ertis Promenade',address:'Центральная набережная, район пересечения улиц Астана и Исиналиева',
   latitude:52.28540,longitude:76.93598,precision:'landmark',
   source:'https://kazakhstan.travel/en/attractions/329',department:'improvement',
   problem:'Учебный ремонт скамеек на набережной',kind:'complaint',priority:'low',status:'resolved',
   texts:[
    ['ru','Учебная заявка на ремонт скамеек на набережной завершена. Ремонт и его результат вымышлены; пример показывает работу статуса «Решено».'],
    ['kk','Жағалаудағы орындықтарды жөндеу туралы оқу өтінімі аяқталды. Жөндеу мен оның нәтижесі ойдан шығарылған, мысал «Шешілді» мәртебесін көрсетеді.'],
    ['ru','В демонстрационном сценарии повторная заявка о скамейках закрыта после учебной проверки. Реальные работы этим примером не подтверждаются.']
   ]},
  {slug:'batyr-crossing',name:'Batyr Mall',address:'ул. Камзина, 67/1',
   latitude:52.27493,longitude:76.99030,precision:'building',
   source:'https://kazakhstan.travel/en/attractions/328',department:'transport',
   problem:'Идея удобного перехода у Batyr Mall',kind:'suggestion',priority:'low',status:'new',
   texts:[
    ['ru','Предлагаю изучить удобство пешеходного подхода к Batyr Mall и возможность улучшить навигацию. Это учебная идея для демонстрации обработки предложений.'],
    ['kk','Batyr Mall маңындағы жаяу жүргіншілер жолының ыңғайлылығын зерттеп, бағыттау белгілерін жақсартуды ұсынамын. Бұл ұсыныстарды өңдеуге арналған оқу идеясы.'],
    ['ru','Учебное предложение: оценить маршрут от остановки до входа в Batyr Mall. Вымышленная заявка не утверждает, что существующий переход неисправен.']
   ]},
  {slug:'shafer-bins',name:'Дом-музей Шафера',address:'ул. Академика Бектурова, 19',
   latitude:52.2955611,longitude:76.9481558,precision:'building',
   source:'https://www.openstreetmap.org/node/3608486918',department:'improvement',
   problem:'Предложение об урнах у дома-музея Шафера',kind:'suggestion',priority:'medium',status:'in_progress',
   texts:[
    ['ru','Предлагаю оценить размещение урн у общественного подхода к дому-музею Шафера. В учебном процессе задача находится в работе.'],
    ['kk','Шафердің үй-музейіне баратын қоғамдық жол маңындағы қоқыс жәшіктерінің орналасуын бағалауды ұсынамын. Оқу сценарийінде тапсырма орындалып жатыр.'],
    ['ru','Учебная идея: рассмотреть дополнительные урны на пути к музею. Сценарий вымышленный и не является сообщением о реальном загрязнении.']
   ]}
 ];
 function apply(data,now=Date.now()){
  if(!data||data.synthetic!==true||data.data_kind==='public_news'||/shared|cloud|live/i.test(String(data.mode||''))||Number(data.pavlodar_demo_version)>=1)return data;
  if(!Number.isFinite(now))throw new TypeError('The demonstration timestamp must be a finite number');
  const sources=Array.isArray(data.sources)?data.sources:[];
  const publicSources=sources.filter(source=>source&&!source.is_private&&['portal','telegram','rss'].includes(source.type));
  const source=publicSources.find(source=>source.id==='demo-portal')||publicSources.find(source=>String(source.id||'').startsWith('demo-'));
  if(!source)return data;
  const items=Array.isArray(data.items)?data.items:[],existing=new Set(items.map(item=>item.id));
  const additions=[];
  for(const [placeIndex,place]of places.entries())for(const [variant,[language,body]]of place.texts.entries()){
   const id='pvl-demo-'+String(placeIndex*3+variant+1).padStart(3,'0');
   if(existing.has(id))continue;
   const published=now-(placeIndex+1)*day-variant*hour;
   const stamp=value=>new Date(value).toISOString();
   const active=place.status!=='new',resolved=place.status==='resolved';
   const location=language==='kk'?`${place.name}. Мекенжай: Павлодар, ${place.address}.`:`${place.name}. Адрес: Павлодар, ${place.address}.`;
   const notice=language==='kk'?'[Демо] Ойдан шығарылған оқу өтінімі.':'[Демо] Вымышленное учебное обращение.';
   const actor={id:'demo-system',name:'Демонстрационная система'};
   const history=[{id:id+'-created',actor:actor.name,actor_id:actor.id,action:'item.created',at:stamp(published+12*60000),changes:{}}];
   if(active){
    history.unshift({id:id+'-assigned',actor:actor.name,actor_id:actor.id,action:'item.updated',at:stamp(published+2*hour),changes:{status:{from:'new',to:'assigned'}}});
    history.unshift({id:id+'-working',actor:actor.name,actor_id:actor.id,action:'item.updated',at:stamp(published+3*hour),changes:{status:{from:'assigned',to:'in_progress'}}});
   }
   if(resolved)history.unshift({id:id+'-resolved',actor:actor.name,actor_id:actor.id,action:'item.updated',at:stamp(published+8*hour),changes:{status:{from:'in_progress',to:'resolved'}}});
   additions.push({
    id,text:`${notice} ${body} ${location}`,source_id:source.id,source_name:source.name||'Портал обращений · демо',source_type:source.type,url:'',
    published_at:stamp(published),created_at:stamp(published+12*60000),author_hash:'pavlodar-demo-author-'+(variant+1),language,
    district:'Не указан',address:place.address,object:place.name,city:'Павлодар',problem_type:place.problem,
    departments:[place.department],department_id:place.department,confidence:.9,needs_review:false,
    explanation:'Учебная классификация для демонстрации. Адрес и положение объекта проверены по открытому источнику; ситуация вымышлена.',
    sentiment:'neutral',sentiment_score:0,kind:place.kind,priority:place.priority,priority_score:place.priority==='medium'?50:25,
    priority_explanation:'Учебный приоритет задан для показа рабочего процесса; это не оценка реального состояния объекта.',
    status:place.status,cluster_id:'pvl-demo-'+place.slug,reactions:0,replies:0,is_private:false,synthetic:true,pavlodar_demo:true,
    data_kind:'synthetic_feedback',latitude:place.latitude,longitude:place.longitude,location_verified:true,
    location_precision:place.precision,location_source:place.source,location_checked_at:'2026-10-30',
    assigned_at:active?stamp(published+2*hour):null,resolved_at:resolved?stamp(published+8*hour):null,
    assignee_id:active?'demo-analyst':null,assignee_name:active?'Айдана Омарова':'',
    due_at:stamp(resolved?published+day:now+(place.status==='new'?24:12)*hour),
    resolution_summary:resolved?'Учебный результат: скамейки отремонтированы. Реальные работы не подтверждаются.':'',
    overdue_reason:'',comments:[],workflow_history:history
   });
  }
  data.items=items.concat(additions);
  if(data.settings&&['Демонстрационный город','Демо-город'].includes(data.settings.city))data.settings.city='Павлодар';
  data.pavlodar_demo_version=1;
  return data;
 }
 const api=Object.freeze({apply});
 if(typeof window!=='undefined')window.QalaPavlodarDemo=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})();
