import {sha,equal,validOrigin} from './security.mjs';

// Resident records are deliberately separate from public-news items and their retention/export paths.
const KIND='resident_request',BODY_LIMIT=16384,CAPACITY=5000;
const STATUSES=['new','assigned','in_progress','resolved','closed'];
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CODE=/^[0-9a-f]{64}$/i;
export const residentError=(status,code,message)=>Object.assign(Error(message),{status,code});
export const isResidentPublicPath=path=>path==='/api/resident/submit'||path==='/api/resident/track';
export const isResidentAdminPath=path=>path==='/api/resident-admin'||path.startsWith('/api/resident-admin/');
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const invalid=message=>residentError(400,'INVALID_REQUEST',message);
const denied=()=>residentError(403,'ACCESS_DENIED','Номер обращения или код доступа неверен');

async function bodyOf(request){
 const declared=request.headers.get('content-length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>BODY_LIMIT))throw residentError(413,'BODY_TOO_LARGE','Запрос превышает 16 КБ');
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))throw residentError(415,'INVALID_CONTENT_TYPE','Требуется application/json');
 if(!request.body)throw invalid('Ожидается JSON-объект');
 const reader=request.body.getReader(),parts=[];let bytes=0;
 try{while(true){const next=await reader.read();if(next.done)break;bytes+=next.value.byteLength;if(bytes>BODY_LIMIT){await reader.cancel();throw residentError(413,'BODY_TOO_LARGE','Запрос превышает 16 КБ')}parts.push(next.value)}}finally{reader.releaseLock()}
 const data=new Uint8Array(bytes);let offset=0;for(const part of parts){data.set(part,offset);offset+=part.byteLength}
 let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data))}catch{throw residentError(400,'INVALID_JSON','Некорректный JSON')}
 if(!body||Array.isArray(body)||typeof body!=='object')throw invalid('Ожидается JSON-объект');return body;
}
function identity(body,tracking=false){
 let requestId=body.request_id;
 if(typeof requestId!=='string')throw invalid('Укажите номер обращения');
 requestId=requestId.trim();if(tracking)requestId=requestId.replace(/^QP-/i,'');
 if(!UUID.test(requestId))throw invalid('Некорректный номер обращения');
 if(typeof body.access_code!=='string'||!CODE.test(body.access_code))throw denied();
 return{requestId:requestId.toLowerCase(),accessCode:body.access_code.toLowerCase()};
}
function field(value,min,max,label){
 if(typeof value!=='string')throw invalid(label);
 const clean=value.trim();if(clean.length<min||clean.length>max)throw invalid(label);return clean;
}
function projection(record,admin=false){
 const out={id:record.id,request_id:record.id,request_number:record.request_number,text:record.text,address:record.address,district:record.district,
  status:record.status,public_response:record.public_response,department_id:record.department_id,
  created_at:record.created_at,updated_at:record.updated_at,assigned_at:record.assigned_at,resolved_at:record.resolved_at,closed_at:record.closed_at};
 if(admin)out._revision=record._revision;return out;
}
async function rateLimit(request,store,operation){
 const stamp=Date.now(),submit=operation==='submit',windowMs=submit?3600000:900000,limit=submit?10:60;
 const network=request.headers.get('cf-connecting-ip')||'unknown';
 const key='resident-'+operation+':'+await sha(new URL(request.url).hostname+'|'+network);
 // A single conditional upsert prevents concurrent requests from overshooting the limit.
 const result=await store.db.prepare('INSERT INTO qala_login_attempts(key,count,until) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN until<=? THEN 1 ELSE count+1 END,until=CASE WHEN until<=? THEN excluded.until ELSE until END WHERE until<=? OR count<?').bind(key,stamp+windowMs,stamp,stamp,stamp,limit).run();
 if(result.meta.changes!==1)throw residentError(429,'RATE_LIMITED','Слишком много запросов. Повторите позже');
 await store.db.prepare("DELETE FROM qala_login_attempts WHERE key IN(SELECT key FROM qala_login_attempts WHERE key LIKE 'resident-%' AND until<=? LIMIT 50)").bind(stamp).run();
}
async function authenticatedRecord(store,requestId,accessCode){
 const [record,hash]=await Promise.all([store.get(KIND,requestId),sha('resident-access|'+requestId+'|'+accessCode)]);
 // Always compare a fixed-size hash; absent records and incorrect codes have the same response.
 if(!equal(record?.access_code_hash||'0'.repeat(64),hash)||!record)throw denied();
 return record;
}
async function submit(request,store,body){
 const {requestId,accessCode}=identity(body);
 const payload={text:field(body.text,10,4000,'Опишите проблему: от 10 до 4000 символов'),address:field(body.address,3,200,'Укажите адрес: от 3 до 200 символов'),district:field(body.district??'',0,80,'Район: до 80 символов')};
 const [accessHash,payloadHash]=await Promise.all([sha('resident-access|'+requestId+'|'+accessCode),sha(JSON.stringify(payload))]);
 const previous=await store.get(KIND,requestId);
 const retry=record=>{if(!equal(record.access_code_hash,accessHash))throw denied();if(!equal(record.submission_hash,payloadHash))throw residentError(409,'REQUEST_CONFLICT','Номер уже использован для другого обращения');return json({request:projection(record),duplicate:true})};
 if(previous)return retry(previous);
 const at=new Date().toISOString(),record={id:requestId,request_number:'QP-'+requestId.toUpperCase(),...payload,status:'new',public_response:'',department_id:null,
  created_at:at,updated_at:at,assigned_at:null,resolved_at:null,closed_at:null,access_code_hash:accessHash,submission_hash:payloadHash,
  search_text:[payload.text,payload.address,payload.district,'QP-'+requestId].join(' ').toLocaleLowerCase()};
 // Capacity check and insert are one SQL statement; simultaneous clients cannot exceed the cap.
 const result=await store.db.prepare("INSERT INTO qala_records(kind,id,data,revision) SELECT ?,?,?,0 WHERE (SELECT count(*) FROM qala_records WHERE kind=?)<? ON CONFLICT(kind,id) DO NOTHING").bind(KIND,requestId,JSON.stringify(record),KIND,CAPACITY).run();
 if(result.meta.changes!==1){const concurrent=await store.get(KIND,requestId);if(concurrent)return retry(concurrent);throw residentError(503,'CAPACITY_REACHED','Приём обращений временно приостановлен: достигнут предел базы')}
 return json({request:projection(record),duplicate:false},201);
}
export async function handleResidentPublic(request,store){
 const url=new URL(request.url);
 if(request.method!=='POST')throw residentError(405,'METHOD_NOT_ALLOWED','Используйте POST');
 if(!validOrigin(request))throw residentError(403,'ORIGIN_FORBIDDEN','Недопустимый Origin');
 if(url.search)throw invalid('Передавайте данные только в JSON-теле запроса');
 const operation=url.pathname.endsWith('/submit')?'submit':'track';
 await rateLimit(request,store,operation);
 const body=await bodyOf(request);
 if(operation==='submit')return submit(request,store,body);
 const {requestId,accessCode}=identity(body,true);
 return json({request:projection(await authenticatedRecord(store,requestId,accessCode))});
}
// Shared authenticated primitives; Telegram never bypasses the submission validation/capacity check.
export {bodyOf as readResidentBody,identity as residentIdentity,authenticatedRecord as authenticateResident,rateLimit as residentRateLimit};
export const submitResidentInternal=(store,body)=>submit(null,store,body);
export async function handleResidentAdmin(request,store,user,audit,onChanged){
 if(!user)throw residentError(401,'AUTH_REQUIRED','Требуется вход');
 if(user.role!=='admin')throw residentError(403,'FORBIDDEN','Обращения жителей доступны только администратору');
 const url=new URL(request.url),match=url.pathname.match(/^\/api\/resident-admin\/([^/]+)$/);
 if(url.pathname==='/api/resident-admin'){
  if(request.method!=='GET')throw residentError(405,'METHOD_NOT_ALLOWED','Используйте GET');
  const status=url.searchParams.get('status')||'',q=(url.searchParams.get('q')||'').trim().toLocaleLowerCase();
  if(status&&!STATUSES.includes(status)||q.length>200)throw invalid('Некорректные фильтры');
  const where="kind=? AND (?='' OR json_extract(data,'$.status')=?) AND (?='' OR instr(json_extract(data,'$.search_text'),?)>0)",args=[KIND,status,status,q,q];
  const [count,result]=await Promise.all([
   store.db.prepare('SELECT count(*) AS total FROM qala_records WHERE '+where).bind(...args).first(),
   store.db.prepare('SELECT data,revision FROM qala_records WHERE '+where+" ORDER BY json_extract(data,'$.created_at') DESC,id DESC LIMIT 100").bind(...args).all()
  ]);
  return json({requests:result.results.map(row=>projection({...JSON.parse(row.data),_revision:row.revision},true)),total:count.total,limit:100});
 }
 if(!match||!UUID.test(match[1]))throw residentError(404,'NOT_FOUND','Обращение не найдено');
 if(!['GET','PATCH'].includes(request.method))throw residentError(405,'METHOD_NOT_ALLOWED','Метод не поддерживается');
 const requestId=match[1].toLowerCase(),record=await store.get(KIND,requestId);
 if(!record)throw residentError(404,'NOT_FOUND','Обращение не найдено');
 if(request.method==='GET')return json({request:projection(record,true)});
 if(!validOrigin(request))throw residentError(403,'ORIGIN_FORBIDDEN','Недопустимый Origin');
 const body=await bodyOf(request);
 if(!Number.isInteger(body._revision)||body._revision<0)throw residentError(400,'REVISION_REQUIRED','Для сохранения нужна версия обращения');
 if(body._revision!==record._revision)throw residentError(409,'REVISION_CONFLICT','Обращение изменено. Обновите данные');
 const patch={};
 if(body.status!==undefined){const previous=STATUSES.indexOf(record.status),next=STATUSES.indexOf(body.status);if(next<0||next<previous||next>previous+1)throw residentError(400,'INVALID_STATUS','Статусы меняются последовательно');patch.status=body.status;}
 if(body.public_response!==undefined)patch.public_response=field(body.public_response,0,3000,'Ответ жителю: до 3000 символов');
 if(body.department_id!==undefined){if(body.department_id!==null&&(typeof body.department_id!=='string'||!await store.get('department',body.department_id)))throw residentError(400,'DEPARTMENT_NOT_FOUND','Неизвестное подразделение');patch.department_id=body.department_id;}
 if(!Object.keys(patch).length)throw invalid('Нет поддерживаемых изменений');
 if(['resolved','closed'].includes(patch.status??record.status)&&!(patch.public_response??record.public_response).trim())throw residentError(400,'RESPONSE_REQUIRED','Добавьте ответ жителю перед завершением обращения');
 const notify=(patch.status!==undefined&&patch.status!==record.status)||(patch.public_response!==undefined&&patch.public_response!==record.public_response);
 const at=new Date().toISOString();Object.assign(record,patch,{updated_at:at});
 if(record.status==='assigned'&&!record.assigned_at)record.assigned_at=at;
 if(record.status==='resolved'&&!record.resolved_at)record.resolved_at=at;
 if(record.status==='closed'&&!record.closed_at)record.closed_at=at;
 try{await store.update(KIND,record)}catch(error){if(error.status===409)throw residentError(409,'REVISION_CONFLICT','Обращение изменено. Обновите данные');throw error}
 // Audit contains only the ID, never submitted text, tracking code, or its hash.
 if(audit)await audit(store,user,'resident.update',requestId);
 const saved=await store.get(KIND,requestId);
 // Delivery failure must never turn an already committed administrator update into a failed save.
 if(notify&&onChanged)try{await onChanged(saved)}catch{}
 return json({request:projection(saved,true)});
}
