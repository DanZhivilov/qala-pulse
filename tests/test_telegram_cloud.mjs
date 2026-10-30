import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {handleApi} from '../cloud/api.mjs';
import {Records} from '../cloud/store.mjs';
import {flushTelegram,notifyResidentTelegram} from '../cloud/telegram.mjs';

const schema=readFileSync(new URL('../drizzle/0000_bouncy_tombstone.sql',import.meta.url),'utf8');
class D1{
 constructor(){this.raw=new DatabaseSync(':memory:');this.raw.exec(schema);}
 prepare(sql){return new Statement(this,sql,[]);}
 async batch(statements){this.raw.exec('BEGIN');try{const values=[];for(const statement of statements)values.push(await statement.run());this.raw.exec('COMMIT');return values;}catch(error){this.raw.exec('ROLLBACK');throw error;}}
}
class Statement{
 constructor(db,sql,args){Object.assign(this,{db,sql,args});}
 bind(...args){return new Statement(this.db,this.sql,args);}
 async first(){return this.db.raw.prepare(this.sql).get(...this.args)||null;}
 async all(){return{results:this.db.raw.prepare(this.sql).all(...this.args)};}
 async run(){return{success:true,meta:{changes:Number(this.db.raw.prepare(this.sql).run(...this.args).changes)}};}
}
const origin='https://qala.test',secret='T'.repeat(48),token='123456789:'+'B'.repeat(36),password='TelegramTestAdmin2026!';
function fixture(t){
 const DB=new D1(),store=new Records(DB),sent=[],delivery={mode:'ok'};let sequence=1;
 const env={DB,QALA_ADMIN_PASSWORD:password,QALA_TELEGRAM_ENABLED:'true',QALA_TELEGRAM_BOT_TOKEN:token,QALA_TELEGRAM_WEBHOOK_SECRET:secret,QALA_TELEGRAM_BOT_USERNAME:'QalaTestBot',QALA_TELEGRAM_FETCH:async(url,options)=>{
  const payload=JSON.parse(options.body),method=url.split('/').at(-1);sent.push({url,method,payload});
  assert.equal(new URL(url).origin,'https://api.telegram.org');assert.equal(payload.parse_mode,undefined);
  if(delivery.mode==='network')throw Error('private token '+token);
  const code=delivery.mode==='callback-expired'&&method==='answerCallbackQuery'?400:delivery.mode==='blocked'?403:delivery.mode==='429'?429:0;
  return new Response(JSON.stringify(code?{ok:false,error_code:code,description:'private error '+token,parameters:{retry_after:90}}:{ok:true,result:{message_id:sent.length}}),{status:code||200});
 }};
 t.after(()=>DB.raw.close());
 async function call(path,method='GET',body,headers={}){const request=new Request(origin+path,{method,headers:{'Content-Type':'application/json',Origin:origin,'CF-Connecting-IP':'192.0.2.1',...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});const response=await handleApi(request,env);return{status:response.status,data:await response.json(),headers:response.headers};}
 function update(chat,text,action=null,id=sequence++){const from={id:chat,is_bot:false,first_name:'DO NOT STORE',username:'PRIVATE_HANDLE',language_code:'ru'},message={message_id:id,date:Math.floor(Date.now()/1000),chat:{id:chat,type:'private'},from,text};return action?{update_id:id,callback_query:{id:'callback-'+id,from,data:action,message}}:{update_id:id,message};}
 const webhook=body=>call('/api/telegram/webhook','POST',body,{'X-Telegram-Bot-Api-Secret-Token':secret,Origin:''});
 const message=(chat,text)=>webhook(update(chat,text));
 const callback=(chat,action)=>webhook(update(chat,'',action));
 function action(prefix){for(const item of [...sent].reverse()){const found=item.payload.reply_markup?.inline_keyboard.flat().find(button=>button.callback_data.startsWith(prefix));if(found)return found.callback_data;}throw Error('Button not found: '+prefix);}
 async function begin(chat=1001){assert.equal((await message(chat,'/new')).status,200);assert.equal((await callback(chat,action('consent:'))).status,200);assert.equal((await message(chat,'Павлодар, Сатпаева 104')).status,200);assert.equal((await message(chat,'Не работает освещение у здания библиотеки.')).status,200);return action('send:');}
 async function create(chat=1001){const send=await begin(chat);assert.equal((await callback(chat,send)).status,200);return(await store.all('resident_request')).at(-1);}
 const hashChat=chat=>createHash('sha256').update('tg-owner|123456789|'+chat).digest('hex');
 async function due(){DB.raw.exec("UPDATE qala_records SET data=json_set(data,'$.next_attempt_at',0) WHERE kind='telegram_outbox'");}
 return{DB,store,env,sent,delivery,call,update,webhook,message,callback,action,begin,create,hashChat,due};
}
const body=()=>({request_id:randomUUID(),access_code:randomBytes(32).toString('hex'),text:'Нужен ремонт освещения возле дома.',address:'Павлодар, ул. Астана 149',district:''});
async function webRequest(f){const data=body(),response=await f.call('/api/resident/submit','POST',data);assert.equal(response.status,201);return data;}
async function link(f,request,chat=1001,lang='ru'){const response=await f.call('/api/resident/telegram-link','POST',{...request,language:lang});assert.equal(response.status,200,JSON.stringify(response.data));const parameter=new URL(response.data.url).searchParams.get('start');await f.message(chat,'/start '+parameter);const action=f.action('bind:');return{response,parameter,action};}
async function admin(f){const login=await f.call('/api/login','POST',{username:'admin',password});assert.equal(login.status,200);const Cookie=login.headers.get('set-cookie').split(';')[0];return(path,method='GET',payload)=>f.call(path,method,payload,{Cookie});}

test('status exposes only an enabled bot URL and disabled/missing config cannot send',async t=>{
 const f=fixture(t);assert.deepEqual((await f.call('/api/telegram/status')).data,{enabled:true,bot_url:'https://t.me/QalaTestBot'});
 assert.equal((await f.call('/api/telegram/status','POST',{})).status,405);
 f.env.QALA_TELEGRAM_ENABLED='false';assert.deepEqual((await f.call('/api/telegram/status')).data,{enabled:false,bot_url:null});
 assert.equal((await f.message(1001,'/start')).data.code,'TELEGRAM_UNAVAILABLE');assert.equal(f.sent.length,0);
 f.env.QALA_TELEGRAM_ENABLED='true';f.env.QALA_TELEGRAM_BOT_USERNAME='evil.test/path';assert.equal((await f.call('/api/telegram/status')).data.enabled,false);
});

test('only the exact secret-authenticated webhook bypasses Origin; groups and mismatched identities are ignored',async t=>{
 const f=fixture(t),update=f.update(1001,'/start');
 assert.equal((await f.call('/api/telegram/webhook','POST',update,{Origin:''})).status,403);
 assert.equal((await f.call('/api/telegram/webhook/','POST',update,{Origin:'', 'X-Telegram-Bot-Api-Secret-Token':secret})).status,403);
 assert.equal((await f.call('/api/telegram/webhook','GET',undefined,{'X-Telegram-Bot-Api-Secret-Token':secret})).status,405);
 for(const change of [u=>u.message.chat.type='group',u=>u.message.from.id=1002,u=>u.message.chat.id=-1001,u=>u.message.from.is_bot=true,u=>u.message.from.id=Number.MAX_SAFE_INTEGER+1]){const u=f.update(1001,'/start');change(u);assert.equal((await f.webhook(u)).status,200);}
 assert.equal(f.sent.length,0);assert.equal((await f.store.all('telegram_chat')).length,0);
 assert.equal((await f.webhook(update)).status,200);assert.ok(f.sent.length);
 const large=await f.call('/api/telegram/webhook','POST',{...update,padding:'x'.repeat(33000)},{'X-Telegram-Bot-Api-Secret-Token':secret});assert.equal(large.status,413);
});

test('consent-address-description-confirm creates one resident record and no roles or tracking secrets',async t=>{
 const f=fixture(t),send=await f.begin(),event=f.update(1001,'',send);
 assert.equal((await f.store.all('resident_request')).length,0);
 assert.equal((await f.webhook(event)).status,200);const before=f.sent.length;assert.equal((await f.webhook(event)).status,200);assert.equal(f.sent.length,before);
 const requests=await f.store.all('resident_request');assert.equal(requests.length,1);const request=requests[0];assert.equal(request.status,'new');assert.equal(request.address,'Павлодар, Сатпаева 104');assert.equal(request.public_response,'');assert.match(request.access_code_hash,/^[a-f0-9]{64}$/);
 assert.equal((await f.store.all('user')).length,0);assert.equal((await f.store.all('item')).length,0);
 assert.equal((await f.store.all('telegram_owner'))[0].chat_key,f.hashChat(1001));assert.equal((await f.store.all('telegram_draft')).length,0);
 const serialized=JSON.stringify(f.DB.raw.prepare('SELECT data FROM qala_records').all());for(const value of [token,secret,'PRIVATE_HANDLE','DO NOT STORE'])assert.ok(!serialized.includes(value));
 for(const sent of f.sent){assert.equal(sent.payload.parse_mode,undefined);assert.ok(!JSON.stringify(sent.payload).includes(request.access_code_hash));}
});

test('owner checks isolate /my and /status including forged callback request IDs',async t=>{
 const f=fixture(t),request=await f.create();request.public_response='<b>Проверено командой</b>';await f.store.update('resident_request',request);
 await f.message(1002,'/my');assert.match(f.sent.at(-1).payload.text,/пока нет/);
 await f.callback(1002,'view:'+request.id);assert.match(f.sent.findLast(m=>m.method==='sendMessage').payload.text,/недоступно/);
 await f.callback(1001,'view:'+request.id);const text=f.sent.findLast(m=>m.method==='sendMessage').payload.text;assert.ok(text.includes('<b>Проверено командой</b>'));assert.ok(!text.includes('access_code_hash'));
});

test('web link authenticates receipt, stores only token hash and consumes only after private confirmation',async t=>{
 const f=fixture(t),request=await webRequest(f);
 const wrong=await f.call('/api/resident/telegram-link','POST',{...request,access_code:'a'.repeat(64)});assert.equal(wrong.status,403);
 assert.equal((await f.call('/api/resident/telegram-link','POST',request,{Origin:'https://evil.test'})).status,403);
 const linked=await link(f,request);assert.match(linked.response.data.url,/^https:\/\/t\.me\/QalaTestBot\?start=b_[a-f0-9]{48}$/);assert.equal(linked.response.data.expires_in,600);
 assert.equal((await f.store.all('telegram_binding')).length,0);assert.ok(!JSON.stringify(await f.store.all('telegram_link')).includes(linked.parameter.slice(2)));
 await f.message(1002,'/start '+linked.parameter);const secondAction=f.action('bind:');
 assert.equal((await f.callback(1001,linked.action)).status,200);assert.equal((await f.store.get('telegram_binding',request.request_id)).chat_key,f.hashChat(1001));
 await f.callback(1002,secondAction);assert.match(f.sent.findLast(m=>m.method==='sendMessage').payload.text,/недействительна/);assert.equal((await f.store.get('telegram_binding',request.request_id)).chat_key,f.hashChat(1001));
 await f.message(1001,'/start '+linked.parameter);assert.match(f.sent.at(-1).payload.text,/недействительна/);
});

test('expired drafts and link tokens cannot submit or bind, and cancel removes only the draft',async t=>{
 const f=fixture(t),send=await f.begin();f.DB.raw.exec("UPDATE qala_records SET data=json_set(data,'$.expires_at',0) WHERE kind='telegram_draft'");await f.callback(1001,send);assert.equal((await f.store.all('resident_request')).length,0);
 const request=await webRequest(f),linked=await link(f,request);f.DB.raw.exec("UPDATE qala_records SET data=json_set(data,'$.expires_at',0) WHERE kind='telegram_link'");await f.callback(1001,linked.action);assert.equal((await f.store.all('telegram_binding')).length,0);
 await f.message(1001,'/new');await f.message(1001,'/cancel');assert.equal((await f.store.all('telegram_draft')).length,0);assert.equal((await f.store.all('resident_request')).length,1);
});

test('language selection localizes prompts and existing notification bindings',async t=>{
 const f=fixture(t),request=await f.create();
 await f.callback(1001,'lang:kk');assert.match(f.sent.findLast(m=>m.method==='sendMessage').payload.text,/жаңа өтініш/);assert.equal((await f.store.get('telegram_binding',request.id)).language,'kk');
 await f.callback(1001,'lang:en');assert.match(f.sent.findLast(m=>m.method==='sendMessage').payload.text,/new request/);assert.equal((await f.store.get('telegram_binding',request.id)).language,'en');
 await f.message(1001,'/language');assert.ok(f.sent.some(m=>m.payload.reply_markup?.inline_keyboard.flat().some(button=>button.text==='Қазақша')));
});

test('/stop removes delivery links and drafts while bot ownership survives without automatic resubscription',async t=>{
 const f=fixture(t),request=await f.create();await f.message(1001,'/new');await f.message(1001,'/stop');
 assert.equal((await f.store.all('telegram_binding')).length,0);assert.equal((await f.store.all('telegram_draft')).length,0);assert.equal((await f.store.all('telegram_chat')).length,0);assert.equal((await f.store.all('telegram_owner')).length,1);
 await f.message(1001,'/start');await f.message(1001,'/my');assert.equal((await f.store.all('telegram_binding')).length,0);assert.ok(f.sent.at(-1).payload.reply_markup.inline_keyboard.flat().some(button=>button.callback_data==='view:'+request.id));
 await f.callback(1001,'view:'+request.id);await f.callback(1001,f.action('subscribe:'));assert.equal((await f.store.all('telegram_binding')).length,0);await f.callback(1001,f.action('subscribe-ok:'));assert.equal((await f.store.all('telegram_binding')).length,1);
});

test('admin status notifications are minimal and delivery failures do not roll back committed updates',async t=>{
 const f=fixture(t),request=await f.create(),asAdmin=await admin(f);f.delivery.mode='network';
 const updated=await asAdmin('/api/resident-admin/'+request.id,'PATCH',{_revision:0,status:'assigned',public_response:'PRIVATE PUBLIC RESPONSE'});assert.equal(updated.status,200);assert.equal(updated.data.request.status,'assigned');
 const queued=await f.store.all('telegram_outbox');assert.equal(queued.length,1);assert.ok(queued[0].payload.text.includes(request.request_number));assert.ok(!queued[0].payload.text.includes(request.text));assert.ok(!queued[0].payload.text.includes('PRIVATE PUBLIC RESPONSE'));assert.equal(queued[0].attempts,1);
 f.delivery.mode='ok';await f.due();await flushTelegram(f.store,f.env);assert.equal((await f.store.all('telegram_outbox')).length,0);
 const bootstrap=await asAdmin('/api/bootstrap'),logs=await asAdmin('/api/logs');for(const value of [request.request_number,request.text,f.hashChat(1001),token,secret]){assert.ok(!JSON.stringify(bootstrap.data).includes(value));assert.ok(!JSON.stringify(logs.data).includes(value));}
});

test('failed confirmation delivery retries without creating another application or resetting its status',async t=>{
 const f=fixture(t),send=await f.begin(),event=f.update(1001,'',send);f.delivery.mode='network';
 const first=await f.webhook(event);assert.equal(first.status,503);assert.equal(first.data.code,'TELEGRAM_DELIVERY_PENDING');assert.ok(!JSON.stringify(first.data).includes(token));
 assert.equal((await f.store.all('resident_request')).length,1);f.delivery.mode='ok';await f.due();assert.equal((await f.webhook(event)).status,200);assert.equal((await f.store.all('resident_request')).length,1);
});

test('expired callback acknowledgements and exhausted replies do not leave webhook retries permanently pending',async t=>{
 const f=fixture(t);await f.message(1001,'/new');f.delivery.mode='callback-expired';assert.equal((await f.callback(1001,f.action('consent:'))).status,200);assert.equal((await f.store.all('telegram_outbox')).length,0);
 f.delivery.mode='network';const event=f.update(1002,'/help');assert.equal((await f.webhook(event)).status,503);
 for(let attempt=1;attempt<6;attempt++){await f.due();await flushTelegram(f.store,f.env,f.hashChat(1002));}
 const exhausted=await f.webhook(event);assert.equal(exhausted.status,200);assert.equal(exhausted.data.delivery,'failed');
});

test('Telegram 429 respects retry_after and a blocked bot removes subscriptions without losing ownership',async t=>{
 const f=fixture(t),request=await f.create();f.delivery.mode='429';await notifyResidentTelegram(f.store,f.env,{...request,_revision:1});const queued=(await f.store.all('telegram_outbox'))[0];assert.ok(queued.next_attempt_at-Date.now()>85000);
 f.delivery.mode='blocked';await f.due();await flushTelegram(f.store,f.env);assert.equal((await f.store.all('telegram_binding')).length,0);assert.equal((await f.store.all('telegram_outbox')).length,0);assert.equal((await f.store.all('telegram_owner')).length,1);
});

test('late enqueue after /stop and stale queued notifications after rebind cannot reach the old chat',async t=>{
 const f=fixture(t),request=await f.create(),original=f.store.get.bind(f.store);let unblock,seen;
 const barrier=new Promise(resolve=>unblock=resolve),read=new Promise(resolve=>seen=resolve);
 f.store.get=async(kind,id)=>{const record=await original(kind,id);if(kind==='telegram_binding'&&id===request.id){seen();await barrier;}return record;};
 const late=notifyResidentTelegram(f.store,f.env,{...request,_revision:1});await read;await f.message(1001,'/stop');const count=f.sent.length;unblock();await late;assert.equal(f.sent.length,count);f.store.get=original;
 await f.store.put('telegram_binding',{id:request.id,chat_key:f.hashChat(1001),chat_id:'1001',language:'ru'});f.delivery.mode='network';await notifyResidentTelegram(f.store,f.env,{...request,_revision:2});assert.equal((await f.store.all('telegram_outbox')).length,1);
 await f.store.put('telegram_binding',{id:request.id,chat_key:f.hashChat(1002),chat_id:'1002',language:'ru'});f.delivery.mode='ok';await f.due();const before=f.sent.length;await flushTelegram(f.store,f.env);assert.equal(f.sent.length,before);assert.equal((await f.store.all('telegram_outbox')).length,0);
});

test('per-chat rate and shared resident capacity remain bounded',async t=>{
 const f=fixture(t);for(let i=0;i<30;i++)assert.equal((await f.message(1001,'/help')).status,200);assert.equal((await f.message(1001,'/help')).status,429);
 const other=1002,send=await f.begin(other);const insert=f.DB.raw.prepare("INSERT INTO qala_records(kind,id,data,revision) VALUES('resident_request',?,?,0)");for(let i=0;i<5000;i++)insert.run('capacity-'+i,JSON.stringify({id:'capacity-'+i}));
 assert.equal((await f.callback(other,send)).status,200);assert.equal((await f.store.all('resident_request')).length,5000);assert.match(f.sent.findLast(m=>m.method==='sendMessage').payload.text,/лимит базы/);assert.equal((await f.store.all('telegram_draft')).length,1);
});

test('/stop still unsubscribes with a full queue, full dedupe table and exhausted chat quota',async t=>{
 const f=fixture(t),request=await f.create(),key=f.hashChat(1001),until=Date.now()+86400000;
 const insert=f.DB.raw.prepare('INSERT INTO qala_records(kind,id,data,revision) VALUES(?,?,?,0)');
 for(let i=0;i<4996;i++)insert.run('telegram_outbox','full-'+i,JSON.stringify({id:'full-'+i,attempts:6,expires_at:until,chat_key:'other'}));
 for(let i=0;i<20000;i++)insert.run('telegram_update','full-'+i,JSON.stringify({id:'full-'+i,done:true,expires_at:until,chat_key:'other'}));
 f.DB.raw.prepare("UPDATE qala_login_attempts SET count=30 WHERE key=?").run('telegram:chat:'+key);
 const before=(await f.store.all('telegram_update')).length,stopped=await f.message(1001,'/stop');assert.equal(stopped.status,200);assert.equal(stopped.data.delivery,'omitted');
 assert.equal(await f.store.get('telegram_binding',request.id),null);assert.equal((await f.store.all('telegram_draft')).length,0);assert.equal((await f.store.all('telegram_update')).length,before);
});

test('retry recovers a crash between resident/token commit and the atomic draft-outbox update',async t=>{
 const f=fixture(t),send=await f.begin(),confirmation=f.update(1001,'',send),batch=f.DB.batch.bind(f.DB);let interrupt=true;
 f.DB.batch=async statements=>{if(interrupt){interrupt=false;throw Error('simulated process failure');}return batch(statements);};
 assert.equal((await f.webhook(confirmation)).status,500);assert.equal((await f.store.all('resident_request')).length,1);assert.equal((await f.store.all('telegram_owner')).length,0);
 assert.equal((await f.webhook(confirmation)).status,200);assert.equal((await f.store.all('resident_request')).length,1);assert.equal((await f.store.all('telegram_owner')).length,1);
 const request=await webRequest(f),linked=await link(f,request,1002),bind=f.update(1002,'',linked.action);interrupt=true;
 assert.equal((await f.webhook(bind)).status,500);assert.equal((await f.store.get('telegram_link',request.request_id)).consumed_by,f.hashChat(1002));assert.equal(await f.store.get('telegram_binding',request.request_id),null);
 assert.equal((await f.webhook(bind)).status,200);assert.equal((await f.store.get('telegram_binding',request.request_id)).chat_key,f.hashChat(1002));assert.equal(await f.store.get('telegram_link',request.request_id),null);
});
