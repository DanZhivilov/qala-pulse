import {sha,equal,validOrigin} from './security.mjs';
import {residentError,readResidentBody,residentIdentity,authenticateResident,residentRateLimit,submitResidentInternal} from './residents.mjs';

// All bot metadata is private and separate from news, users, bootstrap, exports and audit.
const HOUR=3600000,DAY=24*HOUR,MAX_OUTBOX=5000,MAX_CHATS=5000,MAX_UPDATES=20000;
const LANGS=['ru','kk','en'],UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
const fail=(status,code,message)=>{throw residentError(status,code,message)};
const randomHex=bytes=>Array.from(crypto.getRandomValues(new Uint8Array(bytes)),b=>b.toString(16).padStart(2,'0')).join('');
const language=value=>LANGS.includes(value)?value:'ru';
const words={
 welcome:['Qala Pulse — обращения команды проекта, не официальный канал акимата и не экстренная служба. Выберите язык.','Qala Pulse — жоба командасына өтініштер. Бұл әкімдіктің ресми арнасы немесе шұғыл көмек қызметі емес. Тілді таңдаңыз.','Qala Pulse receives requests for the project team. It is not an official government or emergency channel. Choose a language.'],
 menu:['/new — новое обращение\n/my — мои обращения\n/status — статус и ответ\n/language — язык\n/cancel — отменить черновик\n/stop — отключить уведомления','/new — жаңа өтініш\n/my — менің өтініштерім\n/status — мәртебе және жауап\n/language — тіл\n/cancel — нобайды жою\n/stop — хабарламаларды өшіру','/new — new request\n/my — my requests\n/status — status and response\n/language — language\n/cancel — discard draft\n/stop — stop notifications'],
 consent:['Обращение и адрес сохранятся в общей базе проекта и будут доступны администратору. Telegram передаёт сообщения боту. Не отправляйте ИИН, документы, телефон или другие лишние персональные данные. Изменения статуса придут в этот чат. Продолжить?','Өтініш пен мекенжай жобаның ортақ базасында сақталып, әкімшіге қолжетімді болады. Telegram хабарламаларды ботқа береді. ЖСН, құжаттар, телефон немесе басқа артық жеке деректерді жібермеңіз. Мәртебе өзгерістері осы чатқа келеді. Жалғастыру керек пе?','Your request and address will be stored in the project database and available to its administrator. Telegram passes messages to the bot. Do not send identity numbers, documents, phone numbers or unnecessary personal data. Status updates will arrive in this chat. Continue?'],
 agree:['Согласен, продолжить','Келісемін, жалғастыру','Agree and continue'],cancel:['Отменить','Бас тарту','Cancel'],send:['Отправить','Жіберу','Submit'],
 address:['Введите адрес в Павлодаре (3–200 символов). Координаты не определяются автоматически.','Павлодардағы мекенжайды енгізіңіз (3–200 таңба). Координаттар автоматты түрде анықталмайды.','Enter an address in Pavlodar (3–200 characters). Coordinates are not determined automatically.'],
 text:['Опишите проблему (10–4000 символов). Сейчас поддерживается только текст.','Мәселені сипаттаңыз (10–4000 таңба). Қазір тек мәтін қолданылады.','Describe the issue (10–4000 characters). Only text is supported at present.'],
 review:['Проверьте обращение перед отправкой:','Жібермес бұрын өтінішті тексеріңіз:','Review your request before submitting:'],
 created:['Обращение сохранено. Его увидит администратор проекта. Статус и ответ доступны через /my.','Өтініш сақталды. Оны жоба әкімшісі көреді. Мәртебе мен жауап /my арқылы қолжетімді.','Your request was saved for the project administrator. Use /my to check its status and response.'],
 cancelled:['Черновик отменён. Сохранённые обращения не удалены.','Нобай жойылды. Сақталған өтініштер өшірілген жоқ.','Draft cancelled. Saved requests have not been deleted.'],
 expired:['Кнопка или черновик устарели. Начните заново: /new или /my.','Батырманың немесе нобайдың мерзімі өтті. /new немесе /my арқылы қайта бастаңыз.','This button or draft has expired. Start again with /new or /my.'],
 bind:['Подключить уведомления по этому обращению к данному приватному чату? После подтверждения здесь будут доступны статус и публичный ответ. Продолжайте только если это ваше обращение.','Осы өтініштің хабарламаларын осы жеке чатқа қосу керек пе? Растағаннан кейін мәртебе мен ашық жауап осында қолжетімді болады. Бұл сіздің өтінішіңіз болса ғана жалғастырыңыз.','Connect this request to this private chat? After confirmation, its status and public response will be accessible here. Continue only if this is your request.'],
 confirmBind:['Подтвердить привязку','Байланыстыруды растау','Confirm connection'],
 bound:['Уведомления подключены. Посмотреть обращение: /my.','Хабарламалар қосылды. Өтінішті қарау: /my.','Notifications connected. View your request with /my.'],
 invalidLink:['Ссылка недействительна или уже использована. Создайте новую на сайте после проверки номера и кода.','Сілтеме жарамсыз немесе пайдаланылған. Сайтта нөмір мен кодты тексергеннен кейін жаңасын жасаңыз.','This link is invalid or has already been used. Create a new link on the website after checking your number and code.'],
 empty:['Связанных обращений пока нет. Создать: /new. Обращение с сайта подключается по номеру и коду в онлайн-приёмной.','Әзірге байланыстырылған өтініштер жоқ. Құру: /new. Сайттағы өтінішті онлайн қабылдау бөлімінде нөмір мен код арқылы қосуға болады.','No linked requests yet. Create one with /new. Website requests can be linked using their number and code in the resident portal.'],
 my:['Ваши последние обращения:','Соңғы өтініштеріңіз:','Your recent requests:'],
 stopped:['Уведомления отключены, подписки, ссылки и черновик удалены. Обращения не удалены. Созданные в боте обращения останутся доступны через /start и /my; для этого сохраняется хеш владения, без номера телефона. Уведомления по старым обращениям сами не включатся.','Хабарламалар өшірілді, жазылымдар, сілтемелер мен нобай жойылды. Өтініштер өшірілген жоқ. Ботта жасалған өтініштер /start және /my арқылы қолжетімді болады; бұл үшін телефон нөмірінсіз иелік хеші сақталады. Ескі өтініштердің хабарламалары өздігінен қосылмайды.','Notifications stopped; subscriptions, links and drafts removed. Requests have not been deleted. Bot-created requests remain accessible via /start and /my using a stored ownership hash, without a phone number. Old notifications will not restart automatically.'],
 unavailable:['Обращение недоступно в этом чате.','Өтініш бұл чатта қолжетімсіз.','This request is not available in this chat.'],
 response:['Ответ команды:','Команданың жауабы:','Team response:'],none:['Ответ ещё не опубликован.','Жауап әлі жарияланған жоқ.','No response has been published yet.'],
 subscribe:['Включить уведомления','Хабарламаларды қосу','Enable notifications'],
 changed:['Обновление обращения. Статус и ответ: /my.','Өтініш жаңартылды. Мәртебе мен жауап: /my.','Request updated. Use /my for its status and response.'],
 full:['Приём временно приостановлен: достигнут лимит базы. Черновик сохранён.','База шегіне жетті: қабылдау уақытша тоқтатылды. Нобай сақталды.','Submissions are temporarily paused: database capacity reached. Your draft is retained.'],
 rate:['Слишком много действий. Повторите через минуту.','Әрекеттер тым көп. Бір минуттан кейін қайталаңыз.','Too many actions. Try again in a minute.']
};
const statusWords={new:['Принято','Қабылданды','Received'],assigned:['Назначено','Тағайындалды','Assigned'],in_progress:['В работе','Орындалуда','In progress'],resolved:['Выполнено','Орындалды','Resolved'],closed:['Закрыто','Жабылды','Closed']};
const t=(lang,key)=>words[key][LANGS.indexOf(language(lang))];
const statusText=(lang,status)=>(statusWords[status]||statusWords.new)[LANGS.indexOf(language(lang))];
const button=(text,data)=>({text,callback_data:data});
const keyboard=rows=>({inline_keyboard:rows});
const langKeyboard=()=>keyboard([[button('Русский','lang:ru'),button('Қазақша','lang:kk'),button('English','lang:en')]]);

export function telegramConfiguration(env){
 const token=env.QALA_TELEGRAM_BOT_TOKEN,secret=env.QALA_TELEGRAM_WEBHOOK_SECRET,username=env.QALA_TELEGRAM_BOT_USERNAME;
 const configured=typeof token==='string'&&/^\d{5,20}:[A-Za-z0-9_-]{20,100}$/.test(token)&&typeof secret==='string'&&/^[A-Za-z0-9_-]{32,256}$/.test(secret)&&typeof username==='string'&&/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(username);
 return{enabled:Boolean(env.DB&&configured&&env.QALA_TELEGRAM_ENABLED==='true'),bot_url:configured?'https://t.me/'+username:null,token,secret,botId:configured?token.split(':')[0]:''};
}
export const isTelegramPath=path=>['/api/telegram/status','/api/telegram/webhook','/api/resident/telegram-link'].includes(path);
const requireEnabled=env=>{const config=telegramConfiguration(env);if(!config.enabled)fail(503,'TELEGRAM_UNAVAILABLE','Telegram пока не подключён');return config;};
const ownerKey=(config,chat)=>sha('tg-owner|'+config.botId+'|'+chat);
const remove=(store,kind,id)=>store.db.prepare('DELETE FROM qala_records WHERE kind=? AND id=?').bind(kind,id);
async function count(store,kind){return(await store.db.prepare('SELECT count(*) AS n FROM qala_records WHERE kind=?').bind(kind).first()).n;}
async function cleanup(store){
 const stamp=Date.now();
 for(const kind of ['telegram_link','telegram_draft','telegram_update','telegram_chat','telegram_outbox','telegram_lock'])await store.db.prepare("DELETE FROM qala_records WHERE kind=? AND id IN(SELECT id FROM qala_records WHERE kind=? AND CAST(json_extract(data,'$.expires_at') AS INTEGER)<=? LIMIT 50)").bind(kind,kind,stamp).run();
 await store.db.prepare("DELETE FROM qala_login_attempts WHERE key IN(SELECT key FROM qala_login_attempts WHERE key LIKE 'telegram:%' AND until<=? LIMIT 50)").bind(stamp).run();
}
async function lock(store,id){
 const owner=randomHex(16),now=Date.now(),record={id,owner,expires_at:now+60000};
 const result=await store.db.prepare("INSERT INTO qala_records(kind,id,data,revision) VALUES('telegram_lock',?,?,0) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data,revision=qala_records.revision+1 WHERE CAST(json_extract(qala_records.data,'$.expires_at') AS INTEGER)<=?").bind(id,JSON.stringify(record),now).run();
 if(result.meta.changes!==1)fail(503,'TELEGRAM_BUSY','Операция выполняется. Повторите позже');
 return()=>store.db.prepare("DELETE FROM qala_records WHERE kind='telegram_lock' AND id=? AND json_extract(data,'$.owner')=?").bind(id,owner).run();
}
async function chatRate(store,key,submit=false){
 const now=Date.now(),limit=submit?10:30,duration=submit?HOUR:60000,id='telegram:'+(submit?'submit:':'chat:')+key;
 const result=await store.db.prepare('INSERT INTO qala_login_attempts(key,count,until) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN until<=? THEN 1 ELSE count+1 END,until=CASE WHEN until<=? THEN excluded.until ELSE until END WHERE until<=? OR count<?').bind(id,now+duration,now,now,now,limit).run();
 if(result.meta.changes!==1)fail(429,'RATE_LIMITED','Слишком много действий. Повторите позже');
}
function outboxStatement(store,id,chatKey,chatId,text,replyMarkup,method='sendMessage',extra={},binding=null){
 const now=Date.now(),payload=method==='sendMessage'?{chat_id:chatId,text,disable_web_page_preview:true,protect_content:true,...(replyMarkup?{reply_markup:replyMarkup}:{})}:extra;
 const record={id,chat_key:chatKey,method,payload,attempts:0,next_attempt_at:now,created_at:now,expires_at:now+7*DAY,...(binding?{request_id:binding.id,binding_revision:binding._revision}:{})};
 return store.db.prepare("INSERT OR IGNORE INTO qala_records(kind,id,data,revision) SELECT 'telegram_outbox',?,?,0 WHERE (SELECT count(*) FROM qala_records WHERE kind='telegram_outbox')<? AND (? IS NULL OR EXISTS(SELECT 1 FROM qala_records WHERE kind='telegram_binding' AND id=? AND revision=? AND json_extract(data,'$.chat_key')=?))").bind(id,JSON.stringify(record),MAX_OUTBOX,binding?.id||null,binding?.id||null,binding?._revision??null,chatKey);
}
async function send(env,config,job){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
 try{
  const response=await(env.QALA_TELEGRAM_FETCH||fetch)('https://api.telegram.org/bot'+config.token+'/'+job.method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(job.payload),signal:controller.signal});
  const data=await response.json();if(response.ok&&data?.ok===true)return{kind:'ok'};
  const code=Number(data?.error_code)||response.status;
  if(job.method==='answerCallbackQuery')return{kind:'terminal'}; // An expired spinner acknowledgement must never block a durable reply.
  if(code===429)return{kind:'retry',retryMs:Math.min(DAY,Math.max(1000,Number(data?.parameters?.retry_after||60)*1000))};
  return code>=400&&code<500?{kind:'terminal',blocked:code===403}:{kind:'retry'};
 }catch{return{kind:job.method==='answerCallbackQuery'?'terminal':'retry'}}finally{clearTimeout(timer)}
}
async function markDeliveryFailed(store,job){
 if(job.method!=='sendMessage'||job.id.startsWith('notice:'))return;
 const update=await store.get('telegram_update',job.id.split(':').slice(0,2).join(':'));
 if(update){update.delivery_failed=true;await store.update('telegram_update',update);}
}
export async function flushTelegram(store,env,chatKey=null){
 const config=telegramConfiguration(env);if(!config.enabled)return;
 let release;try{release=await lock(store,'outbox')}catch{return}
 try{
  const now=Date.now(),rows=await store.db.prepare("SELECT data,revision FROM qala_records WHERE kind='telegram_outbox' AND CAST(json_extract(data,'$.next_attempt_at') AS INTEGER)<=? AND CAST(json_extract(data,'$.expires_at') AS INTEGER)>? AND CAST(json_extract(data,'$.attempts') AS INTEGER)<6 AND (? IS NULL OR json_extract(data,'$.chat_key')=?) ORDER BY CASE WHEN json_extract(data,'$.method')='answerCallbackQuery' THEN 0 ELSE 1 END,CAST(json_extract(data,'$.created_at') AS INTEGER),id LIMIT 2").bind(now,now,chatKey,chatKey).all();
  for(const row of rows.results){const snapshot=JSON.parse(row.data);let releaseChat,releaseRequest;
   try{
    // /stop and rebind cannot return while a notification to the old chat is in flight.
    releaseChat=await lock(store,'chat:'+snapshot.chat_key);
    const job=await store.get('telegram_outbox',snapshot.id);if(!job)continue;
    if(job.request_id){releaseRequest=await lock(store,'request:'+job.request_id);const binding=await store.get('telegram_binding',job.request_id);if(binding?.chat_key!==job.chat_key||binding?._revision!==job.binding_revision){await store.remove('telegram_outbox',job.id);continue;}}
    const result=await send(env,config,job);
    if(result.kind==='ok'||job.method==='answerCallbackQuery')await store.remove('telegram_outbox',job.id);
    else{
     job.attempts=result.kind==='terminal'?6:job.attempts+1;job.next_attempt_at=Date.now()+(result.retryMs||Math.min(HOUR,30000*2**job.attempts));await store.update('telegram_outbox',job);
     if(job.attempts>=6)await markDeliveryFailed(store,job);
     if(result.blocked)await store.db.batch([
      store.db.prepare("DELETE FROM qala_records WHERE kind='telegram_link' AND id IN(SELECT id FROM qala_records WHERE kind='telegram_binding' AND json_extract(data,'$.chat_key')=?)").bind(job.chat_key),
      store.db.prepare("DELETE FROM qala_records WHERE kind IN('telegram_binding','telegram_outbox') AND json_extract(data,'$.chat_key')=?").bind(job.chat_key),remove(store,'telegram_draft',job.chat_key),remove(store,'telegram_chat',job.chat_key)
     ]);
    }
   }catch(error){if(error.code!=='TELEGRAM_BUSY')throw error}finally{if(releaseRequest)await releaseRequest();if(releaseChat)await releaseChat();}
  }
 }finally{await release()}
}
export async function notifyResidentTelegram(store,env,record){
 if(!telegramConfiguration(env).enabled)return;
 const binding=await store.get('telegram_binding',record.id);
 if(binding){const text=record.request_number+'\n'+statusText(binding.language,record.status)+'\n'+t(binding.language,'changed');await outboxStatement(store,'notice:'+record.id+':'+record._revision,binding.chat_key,binding.chat_id,text,undefined,'sendMessage',{},binding).run();}
 await flushTelegram(store,env);
}
async function linkResident(request,store,env){
 const config=requireEnabled(env),url=new URL(request.url);
 if(request.method!=='POST')fail(405,'METHOD_NOT_ALLOWED','Используйте POST');
 if(!validOrigin(request))fail(403,'ORIGIN_FORBIDDEN','Недопустимый Origin');
 if(url.search)fail(400,'INVALID_REQUEST','Передавайте данные только в JSON');
 await residentRateLimit(request,store,'telegram-link');const body=await readResidentBody(request),{requestId,accessCode}=residentIdentity(body,true);
 await authenticateResident(store,requestId,accessCode);
 if(body.language!==undefined&&!LANGS.includes(body.language))fail(400,'INVALID_REQUEST','Неизвестный язык');
 await cleanup(store);const release=await lock(store,'request:'+requestId);
 try{const token=randomHex(24);await store.put('telegram_link',{id:requestId,request_id:requestId,token_hash:await sha(token),language:language(body.language),expires_at:Date.now()+600000});return json({url:config.bot_url+'?start=b_'+token,expires_in:600});}finally{await release()}
}
async function webhookBody(request){
 const limit=32768,declared=request.headers.get('content-length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>limit))fail(413,'BODY_TOO_LARGE','Слишком большой запрос');
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))fail(415,'INVALID_CONTENT_TYPE','Требуется application/json');
 if(!request.body)fail(400,'INVALID_JSON','Ожидается JSON');
 const reader=request.body.getReader(),parts=[];let size=0;
 try{while(true){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>limit){await reader.cancel();fail(413,'BODY_TOO_LARGE','Слишком большой запрос')}parts.push(next.value)}}finally{reader.releaseLock()}
 const all=new Uint8Array(size);let at=0;for(const part of parts){all.set(part,at);at+=part.byteLength}
 try{const body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(all));if(body&&typeof body==='object'&&!Array.isArray(body))return body;}catch{}
 fail(400,'INVALID_JSON','Некорректный JSON');
}
const validId=id=>Number.isSafeInteger(id)&&id>0;
function incoming(update){
 if(!Number.isSafeInteger(update.update_id)||update.update_id<0)fail(400,'INVALID_REQUEST','Некорректное обновление');
 const callback=update.callback_query,message=callback?.message||update.message,from=callback?.from||message?.from;
 if(!message||message.chat?.type!=='private'||!validId(message.chat.id)||!validId(from?.id)||message.chat.id!==from.id||from.is_bot)return null;
 if(callback&&(typeof callback.id!=='string'||callback.id.length>128||typeof callback.data!=='string'||callback.data.length>64))return null;
 return{chatId:String(message.chat.id),callbackId:callback?.id||null,action:callback?.data||null,text:typeof message.text==='string'?message.text.trim():'',initialLanguage:language(String(from.language_code||'').slice(0,2))};
}
async function owned(store,requestId,key){
 const [binding,owner]=await Promise.all([store.get('telegram_binding',requestId),store.get('telegram_owner',requestId)]);
 return binding?.chat_key===key||owner?.chat_key===key;
}
async function recent(store,key){
 const rows=await store.db.prepare("SELECT r.data FROM qala_records r WHERE r.kind='resident_request' AND EXISTS(SELECT 1 FROM qala_records b WHERE b.kind IN('telegram_binding','telegram_owner') AND b.id=r.id AND json_extract(b.data,'$.chat_key')=?) ORDER BY json_extract(r.data,'$.created_at') DESC,r.id DESC LIMIT 10").bind(key).all();return rows.results.map(row=>JSON.parse(row.data));
}
async function accessCode(config,requestId,key){
 const encoder=new TextEncoder(),secret=await crypto.subtle.importKey('raw',encoder.encode(config.secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',secret,encoder.encode('bot-resident|'+requestId+'|'+key))),b=>b.toString(16).padStart(2,'0')).join('');
}
async function planUpdate(store,env,config,event,key,updateKey,canReply=true){
 const now=Date.now(),chat=await store.get('telegram_chat',key),lang=language(chat?.language||event.initialLanguage),statements=[],messages=[];
 let selectedLanguage=lang,draft=await store.get('telegram_draft',key);if(draft?.expires_at<=now)draft=null;
 const reply=(text,markup)=>messages.push({text,markup});
 const saveDraft=value=>statements.push(store.statement('telegram_draft',{id:key,nonce:randomHex(8),expires_at:now+30*60000,...value}));
 const clearDraft=()=>statements.push(remove(store,'telegram_draft',key));
 const text=event.text,action=event.action||'',command=text.split(/\s/)[0].split('@')[0].toLowerCase();
 let releaseRequest=null;
 try{
  if(command==='/stop'){
   statements.push(store.db.prepare("DELETE FROM qala_records WHERE kind='telegram_link' AND id IN(SELECT id FROM qala_records WHERE kind='telegram_binding' AND json_extract(data,'$.chat_key')=?)").bind(key));
   if(draft?.request_id)statements.push(store.db.prepare("DELETE FROM qala_records WHERE kind='telegram_link' AND id=? AND json_extract(data,'$.token_hash')=?").bind(draft.request_id,draft.link_hash||''));
   statements.push(store.db.prepare("DELETE FROM qala_records WHERE kind IN('telegram_binding','telegram_outbox') AND json_extract(data,'$.chat_key')=?").bind(key),remove(store,'telegram_chat',key));clearDraft();reply(t(lang,'stopped'));
  }else if(command==='/cancel'||action==='cancel'){clearDraft();reply(t(lang,'cancelled'));}
  else if(command==='/start'&&/^\/start(?:@\w+)?\s+b_[a-f0-9]{48}$/.test(text)){
   const hash=await sha(text.split(/\s+/)[1].slice(2));
   const found=await store.db.prepare("SELECT data FROM qala_records WHERE kind='telegram_link' AND json_extract(data,'$.token_hash')=? AND CAST(json_extract(data,'$.expires_at') AS INTEGER)>? AND json_extract(data,'$.consumed_by') IS NULL LIMIT 1").bind(hash,now).first();
   if(!found)reply(t(lang,'invalidLink'));else{const link=JSON.parse(found.data);selectedLanguage=language(link.language);const nonce=randomHex(8);saveDraft({stage:'bind',request_id:link.request_id,link_hash:hash,nonce});reply('QP-'+link.request_id.toUpperCase()+'\n'+t(selectedLanguage,'bind'),keyboard([[button(t(selectedLanguage,'confirmBind'),'bind:'+nonce)],[button(t(selectedLanguage,'cancel'),'cancel')]]));}
  }else if(command==='/start'||command==='/language'){reply(t(lang,'welcome'),langKeyboard());reply(t(lang,'menu'));}
  else if(action.startsWith('lang:')&&LANGS.includes(action.slice(5))){selectedLanguage=action.slice(5);statements.push(store.db.prepare("UPDATE qala_records SET data=json_set(data,'$.language',?),revision=revision+1 WHERE kind='telegram_binding' AND json_extract(data,'$.chat_key')=?").bind(selectedLanguage,key));reply(t(selectedLanguage,'menu'));}
  else if(command==='/help'){reply(t(lang,'welcome'));reply(t(lang,'menu'));}
  else if(command==='/new'){
   const nonce=randomHex(8);saveDraft({stage:'consent',nonce});reply(t(lang,'consent'),keyboard([[button(t(lang,'agree'),'consent:'+nonce)],[button(t(lang,'cancel'),'cancel')]]));
  }else if(action.startsWith('consent:')){
   if(draft?.stage!=='consent'||action.slice(8)!==draft.nonce)reply(t(lang,'expired'));else{saveDraft({stage:'address'});reply(t(lang,'address'));}
  }else if(action.startsWith('send:')){
   if(draft?.stage!=='confirm'||action.slice(5)!==draft.nonce)reply(t(lang,'expired'));
   else{
    const existing=await store.get('resident_request',draft.request_id);if(!existing)await chatRate(store,key,true);
    try{const response=await submitResidentInternal(store,{request_id:draft.request_id,access_code:await accessCode(config,draft.request_id,key),text:draft.text,address:draft.address,district:''});const result=await response.json();
     statements.push(store.statement('telegram_owner',{id:draft.request_id,chat_key:key,created_at:now},true),store.statement('telegram_binding',{id:draft.request_id,chat_key:key,chat_id:event.chatId,language:lang,created_at:now}));clearDraft();reply(result.request.request_number+'\n'+t(lang,'created'));
    }catch(error){if(error.code==='CAPACITY_REACHED')reply(t(lang,'full'));else throw error;}
   }
  }else if(action.startsWith('bind:')){
   if(draft?.stage!=='bind'||action.slice(5)!==draft.nonce)reply(t(lang,'expired'));
   else{
    releaseRequest=await lock(store,'request:'+draft.request_id);
    const result=await store.db.prepare("UPDATE qala_records SET data=json_set(data,'$.consumed_by',?,'$.consumed_at',?),revision=revision+1 WHERE kind='telegram_link' AND id=? AND json_extract(data,'$.token_hash')=? AND CAST(json_extract(data,'$.expires_at') AS INTEGER)>? AND (json_extract(data,'$.consumed_by') IS NULL OR json_extract(data,'$.consumed_by')=?)").bind(key,now,draft.request_id,draft.link_hash,now,key).run();
    const previous=await store.get('telegram_binding',draft.request_id);
    if(result.meta.changes===1||previous?.chat_key===key&&previous?.last_token_hash===draft.link_hash){statements.push(store.statement('telegram_binding',{id:draft.request_id,chat_key:key,chat_id:event.chatId,language:lang,last_token_hash:draft.link_hash,created_at:now}),remove(store,'telegram_link',draft.request_id));clearDraft();reply(t(lang,'bound'));}
    else{clearDraft();reply(t(lang,'invalidLink'));}
   }
  }else if(action.startsWith('subscribe:')&&UUID.test(action.slice(10))){
   const requestId=action.slice(10);if(!await owned(store,requestId,key))reply(t(lang,'unavailable'));
   else{const nonce=randomHex(8);saveDraft({stage:'subscribe',request_id:requestId,nonce});reply('QP-'+requestId.toUpperCase()+'\n'+t(lang,'bind'),keyboard([[button(t(lang,'confirmBind'),'subscribe-ok:'+nonce)],[button(t(lang,'cancel'),'cancel')]]));}
  }else if(action.startsWith('subscribe-ok:')){
   if(draft?.stage!=='subscribe'||action.slice(13)!==draft.nonce||!await owned(store,draft.request_id,key))reply(t(lang,'expired'));
   else{statements.push(store.statement('telegram_binding',{id:draft.request_id,chat_key:key,chat_id:event.chatId,language:lang,created_at:now}));clearDraft();reply(t(lang,'bound'));}
  }else if(action.startsWith('view:')||command==='/status'&&text.split(/\s+/).length>1){
   const requestId=(action?action.slice(5):text.split(/\s+/)[1].replace(/^QP-/i,'')).toLowerCase();
   const record=UUID.test(requestId)&&await owned(store,requestId,key)?await store.get('resident_request',requestId):null;
   if(!record)reply(t(lang,'unavailable'));else{const binding=await store.get('telegram_binding',requestId);reply(record.request_number+'\n'+statusText(lang,record.status)+'\n\n'+t(lang,'response')+'\n'+(record.public_response||t(lang,'none')),binding?.chat_key===key?undefined:keyboard([[button(t(lang,'subscribe'),'subscribe:'+requestId)]]));}
  }else if(command==='/my'||command==='/status'){
   const records=await recent(store,key);reply(records.length?t(lang,'my'):t(lang,'empty'),records.length?keyboard(records.map(record=>[button(record.request_number+' · '+statusText(lang,record.status),'view:'+record.id)])):undefined);
  }else if(!action&&!command.startsWith('/')&&draft?.stage==='address'){
   if(text.length<3||text.length>200)reply(t(lang,'address'));else{saveDraft({stage:'description',address:text});reply(t(lang,'text'));}
  }else if(!action&&!command.startsWith('/')&&draft?.stage==='description'){
   if(text.length<10||text.length>4000)reply(t(lang,'text'));else{const nonce=randomHex(8);saveDraft({stage:'confirm',address:draft.address,text,request_id:crypto.randomUUID(),nonce});reply(t(lang,'review')+'\n\n'+draft.address+'\n'+text.slice(0,3500),keyboard([[button(t(lang,'send'),'send:'+nonce)],[button(t(lang,'cancel'),'cancel')]]));}
  }else reply(action?t(lang,'expired'):t(lang,'menu'));
  if(command!=='/stop'&&(chat||command!=='/cancel'&&action!=='cancel'))statements.push(store.statement('telegram_chat',{id:key,language:selectedLanguage,expires_at:now+30*DAY}));
  if(canReply)for(let index=0;index<messages.length;index++){const message=messages[index];statements.push(outboxStatement(store,updateKey+':'+index,key,event.chatId,message.text,message.markup));}
  if(canReply&&event.callbackId)statements.push(outboxStatement(store,updateKey+':answer',key,event.chatId,'',null,'answerCallbackQuery',{callback_query_id:event.callbackId}));
  const completed={id:updateKey,chat_key:key,done:true,expires_at:now+DAY};
  statements.push(store.db.prepare("INSERT INTO qala_records(kind,id,data,revision) SELECT 'telegram_update',?,?,0 WHERE (SELECT count(*) FROM qala_records WHERE kind='telegram_update')<? OR EXISTS(SELECT 1 FROM qala_records WHERE kind='telegram_update' AND id=?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data,revision=qala_records.revision+1").bind(updateKey,JSON.stringify(completed),MAX_UPDATES,updateKey));
  await store.db.batch(statements);
 }finally{if(releaseRequest)await releaseRequest()}
}
async function webhook(request,store,env){
 const config=requireEnabled(env),url=new URL(request.url);
 if(request.method!=='POST')fail(405,'METHOD_NOT_ALLOWED','Используйте POST');
 if(url.search)fail(400,'INVALID_REQUEST','Параметры URL не поддерживаются');
 if(!equal(request.headers.get('X-Telegram-Bot-Api-Secret-Token')||'',config.secret))fail(403,'TELEGRAM_WEBHOOK_DENIED','Недопустимый webhook');
 const update=await webhookBody(request),event=incoming(update);if(!event)return json({ok:true});
 const command=event.text.split(/\s/)[0].split('@')[0].toLowerCase(),housekeeping=['/stop','/cancel'].includes(command)||event.action==='cancel';let canReply=true;
 await cleanup(store);const key=await ownerKey(config,event.chatId),updateKey=config.botId+':'+update.update_id,release=await lock(store,'chat:'+key);
 try{
  const previous=await store.get('telegram_update',updateKey);
  if(previous&&previous.chat_key!==key)fail(400,'INVALID_REQUEST','Некорректное обновление');
  if(!previous?.done){
   try{await chatRate(store,key)}catch(error){if(!housekeeping)throw error;canReply=false;}
   const outboxFull=await count(store,'telegram_outbox')>MAX_OUTBOX-5;
   if(!housekeeping&&(!await store.get('telegram_chat',key)&&await count(store,'telegram_chat')>=MAX_CHATS||outboxFull||!previous&&await count(store,'telegram_update')>=MAX_UPDATES))fail(503,'TELEGRAM_BUSY','Повторите позже');
   if(housekeeping&&outboxFull)canReply=false;
   if(!previous&&!housekeeping)await store.statement('telegram_update',{id:updateKey,chat_key:key,done:false,expires_at:Date.now()+DAY},true).run();
   await planUpdate(store,env,config,event,key,updateKey,canReply);
  }
 }finally{await release()}
 await flushTelegram(store,env,key);
 const pending=await store.db.prepare("SELECT id FROM qala_records WHERE kind='telegram_outbox' AND id LIKE ? AND CAST(json_extract(data,'$.attempts') AS INTEGER)<6 LIMIT 1").bind(updateKey+':%').first();
 if(pending)fail(503,'TELEGRAM_DELIVERY_PENDING','Ответ сохранён для повторной отправки');
 const complete=await store.get('telegram_update',updateKey);return json({ok:true,...(!canReply?{delivery:'omitted'}:complete?.delivery_failed?{delivery:'failed'}:{})});
}
export async function handleTelegram(request,store,env){
 const path=new URL(request.url).pathname;
 if(path==='/api/telegram/status'){
  if(request.method!=='GET')fail(405,'METHOD_NOT_ALLOWED','Используйте GET');
  const config=telegramConfiguration(env);return json({enabled:config.enabled,bot_url:config.enabled?config.bot_url:null});
 }
 if(!store)fail(503,'TELEGRAM_UNAVAILABLE','Telegram пока не подключён');
 if(path==='/api/telegram/webhook')return webhook(request,store,env);
 if(path==='/api/resident/telegram-link')return linkResident(request,store,env);
 fail(404,'NOT_FOUND','Маршрут не найден');
}
