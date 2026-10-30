import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdtempSync,rmSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID,randomBytes} from 'node:crypto';
import {handleApi} from '../cloud/api.mjs';
import {Records} from '../cloud/store.mjs';
import {pavlodarSources} from '../cloud/catalog.mjs';

const schema=readFileSync(new URL('../drizzle/0000_bouncy_tombstone.sql',import.meta.url),'utf8');
const origin='https://qala-resident.test',password='TestOnlyResidentAdmin!2026';
class D1{
 constructor(filename=':memory:',create=true){this.raw=new DatabaseSync(filename);if(create)this.raw.exec(schema);}
 prepare(sql){return new Prepared(this,sql,[]);}
 async batch(statements){this.raw.exec('BEGIN');try{const result=[];for(const statement of statements)result.push(await statement.run());this.raw.exec('COMMIT');return result;}catch(error){this.raw.exec('ROLLBACK');throw error;}}
}
class Prepared{
 constructor(db,sql,args){Object.assign(this,{db,sql,args});}
 bind(...args){return new Prepared(this.db,this.sql,args);}
 async first(){return this.db.raw.prepare(this.sql).get(...this.args)||null;}
 async all(){return{results:this.db.raw.prepare(this.sql).all(...this.args)};}
 async run(){const result=this.db.raw.prepare(this.sql).run(...this.args);return{success:true,meta:{changes:Number(result.changes)}};}
}
let clientSerial=0;
class Client{
 constructor(env){this.env=env;this.ip='192.0.2.'+(++clientSerial);this.cookie='';}
 async call(path,method='GET',body,headers={}){
  const response=await handleApi(new Request(origin+path,{method,headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':this.ip,...(this.cookie?{Cookie:this.cookie}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)}),this.env);
  const cookie=response.headers.get('set-cookie');if(cookie)this.cookie=cookie.split(';')[0];
  const raw=await response.text();let data;try{data=JSON.parse(raw);}catch{data=raw;}
  return{status:response.status,data,headers:response.headers};
 }
 async login(username='admin',secret=password){const result=await this.call('/api/login','POST',{username,password:secret});assert.equal(result.status,200,JSON.stringify(result.data));}
}
function fixture(t,{adminConfigured=true}={}){
 const DB=new D1(),env={DB,...(adminConfigured?{QALA_ADMIN_PASSWORD:password}:{})};t.after(()=>DB.raw.close());
 return{DB,env,store:new Records(DB),client:new Client(env)};
}
const submission=(extra={})=>({request_id:randomUUID(),access_code:randomBytes(32).toString('hex'),text:'Не работает освещение у библиотеки. Просим проверить.',address:'Павлодар, Сатпаева 104',district:'Центральный',...extra});
const credentials=body=>({request_id:body.request_id,access_code:body.access_code});
async function created(client,body=submission()){const response=await client.call('/api/resident/submit','POST',body);assert.equal(response.status,201,JSON.stringify(response.data));return{body,request:response.data.request};}
async function adminClient(env){const client=new Client(env);await client.login();return client;}
function checkError(response,status,code){assert.equal(response.status,status,JSON.stringify(response.data));assert.equal(response.data.code,code);assert.equal(typeof response.data.error,'string');}

test('resident requests persist across clients and a database reconnect without resident accounts',async t=>{
 const directory=mkdtempSync(join(tmpdir(),'qala-resident-test-')),filename=join(directory,'requests.sqlite');
 let db=new D1(filename);
 t.after(()=>{db.raw.close();rmSync(filename,{force:true});rmdirSync(directory);});
 const env={DB:db},first=new Client(env),{body,request}=await created(first);
 assert.equal(request.request_number,'QP-'+body.request_id.toUpperCase());
 assert.equal(first.cookie,'');assert.equal(db.raw.prepare("SELECT count(*) AS n FROM qala_records WHERE kind='user'").get().n,0);
 db.raw.close();db=new D1(filename,false);
 const second=new Client({DB:db});
 const tracked=await second.call('/api/resident/track','POST',{request_id:request.request_number.toLowerCase(),access_code:body.access_code});
 assert.equal(tracked.status,200);assert.deepEqual(tracked.data.request,request);
 assert.equal(tracked.headers.get('cache-control'),'no-store');assert.equal(tracked.headers.get('referrer-policy'),'no-referrer');
});

test('submission and tracking expose only public fields and never persist plaintext access codes',async t=>{
 const {client,store,DB}=fixture(t,{adminConfigured:false});
 const body=submission({text:'<img src=x onerror=alert(1)> Не работает фонарь.',address:'<script>адрес</script>',status:'closed',submitted_by:'admin',owner:'forged',
  public_response:'forged',department_id:'utilities',latitude:52.2,longitude:76.9,location_verified:true,comments:[{text:'forged'}],internal_notes:'forged'});
 const {request}=await created(client,body);
 assert.equal(request.status,'new');assert.equal(request.public_response,'');assert.equal(request.department_id,null);
 assert.equal(request.text,body.text);assert.equal(request.address,body.address);
 const stored=await store.get('resident_request',body.request_id);
 assert.match(stored.access_code_hash,/^[0-9a-f]{64}$/);assert.notEqual(stored.access_code_hash,body.access_code);
 assert.equal(JSON.stringify(stored).includes(body.access_code),false);
 for(const field of ['owner','submitted_by','latitude','longitude','location_verified','comments','internal_notes','access_code'])assert.equal(stored[field],undefined,field);
 stored.internal_notes='SECRET INTERNAL NOTE';await store.update('resident_request',stored);
 const tracked=await client.call('/api/resident/track','POST',credentials(body));
 assert.match(tracked.headers.get('content-type'),/^application\/json/);assert.equal(tracked.data.request.text,body.text);
 for(const value of [body.access_code,stored.access_code_hash,stored.submission_hash,'SECRET INTERNAL NOTE','search_text'])assert.ok(!JSON.stringify(tracked.data).includes(value));
 assert.deepEqual(Object.keys(tracked.data.request).sort(),['id','request_id','request_number','text','address','district','status','public_response','department_id','created_at','updated_at','assigned_at','resolved_at','closed_at'].sort());
 const keys=DB.raw.prepare('SELECT key FROM qala_login_attempts').all();assert.ok(keys.every(({key})=>/^resident-(submit|track):[a-f0-9]{64}$/.test(key)));assert.ok(keys.every(({key})=>!key.includes(client.ip)));
});

test('idempotency recovers exact and simultaneous retries without duplicate records or overwrites',async t=>{
 const {client,store,env}=fixture(t),body=submission();
 const other=new Client(env);
 const responses=await Promise.all([client.call('/api/resident/submit','POST',body),other.call('/api/resident/submit','POST',body)]);
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,201]);
 assert.deepEqual(responses[0].data.request,responses[1].data.request);
 assert.equal((await store.all('resident_request')).length,1);
 const initial=JSON.stringify(await store.get('resident_request',body.request_id));
 checkError(await client.call('/api/resident/submit','POST',{...body,text:body.text+' Другой текст.'}),409,'REQUEST_CONFLICT');
 checkError(await client.call('/api/resident/submit','POST',{...body,access_code:randomBytes(32).toString('hex')}),403,'ACCESS_DENIED');
 assert.equal(JSON.stringify(await store.get('resident_request',body.request_id)),initial);
 const retried=await client.call('/api/resident/submit','POST',{...body,text:' '+body.text+' '});
 assert.equal(retried.status,200);assert.equal(retried.data.duplicate,true);
});

test('unknown request and wrong tracking code are indistinguishable and do not reveal another request',async t=>{
 const {client,env}=fixture(t),{body}=await created(client),attacker=new Client(env);
 const wrong=await attacker.call('/api/resident/track','POST',{request_id:body.request_id,access_code:randomBytes(32).toString('hex')});
 const missing=await attacker.call('/api/resident/track','POST',{request_id:randomUUID(),access_code:body.access_code});
 checkError(wrong,403,'ACCESS_DENIED');assert.deepEqual(wrong.data,missing.data);assert.equal(missing.status,403);
 assert.ok(!JSON.stringify(wrong.data).includes(body.request_id));assert.ok(!JSON.stringify(wrong.data).includes(body.access_code));
});

test('existing administrator session updates are visible to a separate tracking client',async t=>{
 const {client,env,store}=fixture(t),{body}=await created(client),admin=await adminClient(env),tracker=new Client(env);
 let detail=(await admin.call('/api/resident-admin/'+body.request_id)).data.request;
 assert.equal(detail._revision,0);
 const missing=await admin.call('/api/resident-admin/'+body.request_id,'PATCH',{status:'assigned'});checkError(missing,400,'REVISION_REQUIRED');
 checkError(await admin.call('/api/resident-admin/'+body.request_id,'PATCH',{_revision:0,status:'resolved'}),400,'INVALID_STATUS');
 checkError(await admin.call('/api/resident-admin/'+body.request_id,'PATCH',{_revision:0,department_id:'missing'}),400,'DEPARTMENT_NOT_FOUND');
 for(const status of ['assigned','in_progress','resolved','closed']){
  if(status==='resolved')checkError(await admin.call('/api/resident-admin/'+body.request_id,'PATCH',{_revision:detail._revision,status}),400,'RESPONSE_REQUIRED');
  const response=await admin.call('/api/resident-admin/'+body.request_id,'PATCH',{_revision:detail._revision,status,department_id:'utilities',...(status==='resolved'?{public_response:'Освещение восстановлено.'}:{})});
  assert.equal(response.status,200,JSON.stringify(response.data));detail=response.data.request;
  const tracked=await tracker.call('/api/resident/track','POST',credentials(body));
  assert.equal(tracked.data.request.status,status);assert.equal(tracked.data.request.department_id,'utilities');
  assert.equal(tracked.data.request._revision,undefined);
 }
 assert.equal(detail._revision,4);assert.ok(detail.assigned_at&&detail.resolved_at&&detail.closed_at);
 assert.equal((await tracker.call('/api/resident/track','POST',credentials(body))).data.request.public_response,'Освещение восстановлено.');
 const retried=await client.call('/api/resident/submit','POST',body);
 assert.equal(retried.status,200);assert.equal(retried.data.duplicate,true);assert.equal(retried.data.request.status,'closed');
 assert.equal(retried.data.request.public_response,'Освещение восстановлено.');
 assert.equal((await store.get('resident_request',body.request_id))._revision,4);
 checkError(await admin.call('/api/resident-admin/'+body.request_id,'PATCH',{_revision:detail._revision,public_response:''}),400,'RESPONSE_REQUIRED');
 checkError(await admin.call('/api/resident-admin/'+body.request_id,'PATCH',{_revision:0,public_response:'Stale'}),409,'REVISION_CONFLICT');
 checkError(await admin.call('/api/resident-admin/'+body.request_id,'PATCH',{_revision:detail._revision,status:'new'}),400,'INVALID_STATUS');
 const stored=await store.get('resident_request',body.request_id),audit=await store.all('audit');
 assert.ok(audit.some(event=>event.action==='resident.update'&&event.target===body.request_id));
 assert.ok(!JSON.stringify(audit).includes(body.access_code));assert.ok(!JSON.stringify(audit).includes(stored.access_code_hash));assert.ok(!JSON.stringify(audit).includes(body.text));
});

test('resident administration denies anonymous, analyst, employee and viewer clients on every route',async t=>{
 const {client,env}=fixture(t),{body}=await created(client),admin=await adminClient(env);
 checkError(await client.call('/api/resident-admin'),401,'AUTH_REQUIRED');
 checkError(await client.call('/api/resident-admin/'+body.request_id),401,'AUTH_REQUIRED');
 checkError(await client.call('/api/resident-admin/'+body.request_id,'PATCH',{_revision:0,status:'assigned'}),401,'AUTH_REQUIRED');
 for(const role of ['analyst','department','viewer']){
  const username='resident-test-'+role;
  assert.equal((await admin.call('/api/users','POST',{username,password,role,department_id:role==='department'?'utilities':null})).status,201);
  const other=new Client(env);await other.login(username);
  for(const [path,method,payload] of [['/api/resident-admin','GET'],['/api/resident-admin/'+body.request_id,'GET'],['/api/resident-admin/'+body.request_id,'PATCH',{_revision:0,status:'assigned'}]]){
   checkError(await other.call(path,method,payload),403,'FORBIDDEN');
  }
 }
});

test('public routes enforce method, origin and JSON body limits before storing data',async t=>{
 const {client,env,store,DB}=fixture(t),body=submission();
 for(const path of ['/api/resident/submit','/api/resident/track']){
  checkError(await client.call(path,'GET'),405,'METHOD_NOT_ALLOWED');
  checkError(await client.call(path,'POST',body,{Origin:'https://evil.test'}),403,'ORIGIN_FORBIDDEN');
  checkError(await client.call(path,'POST',body,{Origin:''}),403,'ORIGIN_FORBIDDEN');
 }
 assert.equal(DB.raw.prepare('SELECT count(*) AS n FROM qala_login_attempts').get().n,0);
 checkError(await client.call('/api/resident/submit','POST',body,{'Content-Type':'text/plain'}),415,'INVALID_CONTENT_TYPE');
 checkError(await client.call('/api/resident/submit','POST',body,{'Content-Length':'16385'}),413,'BODY_TOO_LARGE');
 checkError(await client.call('/api/resident/submit','POST',{...body,text:'я'.repeat(9000)}),413,'BODY_TOO_LARGE');
 checkError(await client.call('/api/resident/track?access_code='+body.access_code,'POST',credentials(body)),400,'INVALID_REQUEST');
 let chunks=0,cancelled=false;
 const stream=new ReadableStream({pull(controller){chunks++;controller.enqueue(new Uint8Array(8192).fill(65));},cancel(){cancelled=true;}});
 const response=await handleApi(new Request(origin+'/api/resident/submit',{method:'POST',duplex:'half',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.stream'},body:stream}),env);
 assert.equal(response.status,413);assert.equal((await response.json()).code,'BODY_TOO_LARGE');assert.equal(cancelled,true);assert.ok(chunks<=4);
 assert.equal((await store.all('resident_request')).length,0);
});

test('invalid identities, text lengths, data types and malformed JSON are rejected',async t=>{
 const {env,store}=fixture(t);
 for(const extra of [{request_id:'not-a-uuid'},{request_id:'QP-'+randomUUID()},{access_code:'short'},{text:'123456789'},{text:'x'.repeat(4001)},{text:null},{address:'ab'},{address:'a'.repeat(201)},{address:42},{district:'x'.repeat(81)},{district:{}}]){
  const response=await new Client(env).call('/api/resident/submit','POST',submission(extra));
  assert.ok([400,403].includes(response.status),JSON.stringify(response));
 }
 const malformed=await handleApi(new Request(origin+'/api/resident/submit',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{"text":'}),env);
 assert.equal(malformed.status,400);assert.equal((await malformed.json()).code,'INVALID_JSON');
 assert.equal((await store.all('resident_request')).length,0);
 const maximum=await new Client(env).call('/api/resident/submit','POST',submission({text:'я'.repeat(4000),address:'а'.repeat(200),district:'д'.repeat(80)}));assert.equal(maximum.status,201,JSON.stringify(maximum.data));
});

test('public submit and tracking have independent atomic IP limits and expire on schedule',async t=>{
 const {client,env,DB}=fixture(t),body=submission();
 for(let n=0;n<10;n++){const response=await client.call('/api/resident/submit','POST',body);assert.equal(response.status,n?200:201);}
 checkError(await client.call('/api/resident/submit','POST',body),429,'RATE_LIMITED');
 const first=await client.call('/api/resident/track','POST',credentials(body));assert.equal(first.status,200);
 for(let n=1;n<60;n++)assert.equal((await client.call('/api/resident/track','POST',credentials(body))).status,200);
 checkError(await client.call('/api/resident/track','POST',credentials(body)),429,'RATE_LIMITED');
 assert.equal((await new Client(env).call('/api/resident/track','POST',credentials(body))).status,200);
 const limits=DB.raw.prepare("SELECT key,count,until FROM qala_login_attempts WHERE key LIKE 'resident-%'").all();
 assert.ok(limits.some(row=>row.key.startsWith('resident-submit:')&&row.count===10&&row.until>Date.now()+3500000));
 assert.ok(limits.some(row=>row.key.startsWith('resident-track:')&&row.count===60&&row.until>Date.now()+800000));
 DB.raw.prepare("UPDATE qala_login_attempts SET until=1 WHERE key LIKE 'resident-%'").run();
 assert.equal((await client.call('/api/resident/submit','POST',body)).status,200);
 assert.equal((await client.call('/api/resident/track','POST',credentials(body))).status,200);
 const concurrent=new Client(env),results=await Promise.all(Array.from({length:12},()=>concurrent.call('/api/resident/submit','POST',body)));
 assert.equal(results.filter(response=>response.status===200).length,10);assert.equal(results.filter(response=>response.status===429).length,2);
});

test('resident capacity is atomic while exact retries remain available at the limit',async t=>{
 const {client,store,env,DB}=fixture(t),{body}=await created(client),base=await store.get('resident_request',body.request_id);
 const insert=DB.raw.prepare("INSERT INTO qala_records(kind,id,data,revision) VALUES('resident_request',?,?,0)");
 DB.raw.exec('BEGIN');for(let n=1;n<4999;n++){const id=randomUUID();insert.run(id,JSON.stringify({...base,id}));}DB.raw.exec('COMMIT');
 const results=await Promise.all([new Client(env).call('/api/resident/submit','POST',submission()),new Client(env).call('/api/resident/submit','POST',submission())]);
 assert.deepEqual(results.map(result=>result.status).sort(),[201,503]);checkError(results.find(result=>result.status===503),503,'CAPACITY_REACHED');
 assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM qala_records WHERE kind='resident_request'").get().n,5000);
 const retry=await client.call('/api/resident/submit','POST',body);assert.equal(retry.status,200);assert.equal(retry.data.duplicate,true);
});

test('admin list filters before its 100-row limit and all projections omit tracking secrets',async t=>{
 const {client,store,env}=fixture(t),{body}=await created(client),admin=await adminClient(env),base=await store.get('resident_request',body.request_id);
 for(let n=0;n<105;n++){const id=randomUUID();await store.put('resident_request',{...base,id,request_number:'QP-'+id.toUpperCase(),text:'ФОНАРЬ '+n,status:n%2?'assigned':'new',search_text:'фонарь '+n,created_at:new Date(1000000+n).toISOString()});}
 const all=await admin.call('/api/resident-admin');assert.equal(all.status,200);assert.equal(all.data.total,106);assert.equal(all.data.requests.length,100);assert.equal(all.data.limit,100);
 const filtered=await admin.call('/api/resident-admin?status=assigned&q='+encodeURIComponent('ФОНАРЬ'));
 assert.equal(filtered.status,200);assert.equal(filtered.data.total,52);assert.ok(filtered.data.requests.every(request=>request.status==='assigned'&&request.text.startsWith('ФОНАРЬ')));
 const oldest=await admin.call('/api/resident-admin?q='+encodeURIComponent('ФОНАРЬ 0'));assert.equal(oldest.data.total,1);assert.equal(oldest.data.requests[0].text,'ФОНАРЬ 0');
 for(const value of [body.access_code,base.access_code_hash,base.submission_hash,'search_text'])assert.ok(!JSON.stringify(all.data).includes(value));
 checkError(await admin.call('/api/resident-admin?status=unknown'),400,'INVALID_REQUEST');
 checkError(await admin.call('/api/resident-admin/'+body.request_id,'PATCH',{_revision:0,public_response:'x'.repeat(3001)}),400,'INVALID_REQUEST');
 checkError(await admin.call('/api/resident-admin/'+body.request_id,'PATCH',{_revision:0,owner:'forged',access_code:'replacement'}),400,'INVALID_REQUEST');
 const updated=await admin.call('/api/resident-admin/'+body.request_id,'PATCH',{_revision:0,public_response:'<b>Проверяем</b>',owner:'forged',access_code:'replacement'});
 assert.equal(updated.status,200);assert.equal(updated.data.request.public_response,'<b>Проверяем</b>');
 const persisted=await store.get('resident_request',body.request_id);assert.equal(persisted.owner,undefined);assert.equal(persisted.access_code,undefined);assert.equal(persisted.access_code_hash,base.access_code_hash);
});

test('simultaneous administrator updates require a matching optimistic revision',async t=>{
 const {client,env}=fixture(t),{body}=await created(client),admin=await adminClient(env);
 const other=await adminClient(env),url='/api/resident-admin/'+body.request_id;
 const responses=await Promise.all([admin.call(url,'PATCH',{_revision:0,public_response:'First reply'}),other.call(url,'PATCH',{_revision:0,public_response:'Second reply'})]);
 assert.deepEqual(responses.map(response=>response.status).sort(),[200,409]);checkError(responses.find(response=>response.status===409),409,'REVISION_CONFLICT');
 const tracked=await client.call('/api/resident/track','POST',credentials(body));assert.equal(tracked.data.request.public_response,responses.find(response=>response.status===200).data.request.public_response);
});

test('resident data never enters news bootstrap, exports, summaries, collector counts or news retention',async t=>{
 const {client,store,env}=fixture(t),body=submission({text:'UNIQUE_RESIDENT_CONTENT: просьба проверить освещение.'});await created(client,body);
 const admin=await adminClient(env),resident=await store.get('resident_request',body.request_id);resident.created_at='2000-01-01T00:00:00.000Z';await store.update('resident_request',resident);
 for(const [url,method,payload] of [['/api/bootstrap','GET'],['/api/export?format=csv','GET'],['/api/chat','POST',{question:'UNIQUE_RESIDENT_CONTENT'}],['/api/reports','GET']]){
  const response=await admin.call(url,method,payload);assert.equal(response.status,200);assert.ok(!JSON.stringify(response.data).includes('UNIQUE_RESIDENT_CONTENT'));
 }
 env.QALA_FETCH=async()=>new Response('<rss><channel></channel></rss>',{headers:{'Content-Type':'application/rss+xml'}});
 const collected=await admin.call('/api/collect','POST',{source_id:pavlodarSources[0].id});assert.equal(collected.status,200,JSON.stringify(collected.data));assert.equal(collected.data.created,0);
 assert.ok(await store.get('resident_request',body.request_id));assert.equal((await client.call('/api/resident/track','POST',credentials(body))).status,200);
 assert.equal((await admin.call('/api/bootstrap')).data.items.length,0);
 env.QALA_COLLECTOR_TOKEN='test-only-resident-isolation';
 const internal=await client.call('/api/internal/status','GET',undefined,{'X-Qala-CollectorToken':env.QALA_COLLECTOR_TOKEN});
 assert.equal(internal.status,200);assert.equal(internal.data.count,0);assert.ok(!JSON.stringify(internal.data).includes('UNIQUE_RESIDENT_CONTENT'));
});

test('unconfigured database returns a stable unavailable error and public submit needs no admin bootstrap secret',async t=>{
 const missing=new Client({});checkError(await missing.call('/api/resident/submit','POST',submission()),503,'DB_UNAVAILABLE');
 checkError(await missing.call('/api/resident/track','POST',credentials(submission())),503,'DB_UNAVAILABLE');
 const {client,store}=fixture(t,{adminConfigured:false});await created(client);assert.equal((await store.all('user')).length,0);assert.equal((await store.all('setting')).length,0);
});
