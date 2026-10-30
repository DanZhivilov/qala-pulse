import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdtempSync,rmSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {handleApi} from '../cloud/api.mjs';
import {Records} from '../cloud/store.mjs';
import {validateAvatar,validateProfilePatch,PROFILE_BODY_LIMIT,AVATAR_BYTE_LIMIT} from '../cloud/profile.mjs';

const images=JSON.parse(readFileSync(new URL('./profile-fixtures.json',import.meta.url),'utf8'));
const schema=readFileSync(new URL('../drizzle/0000_bouncy_tombstone.sql',import.meta.url),'utf8');
const origin='https://qala-profile.test',password='ProfileTestOnlyPassword!2026';
class D1{
 constructor(filename=':memory:',create=true){this.raw=new DatabaseSync(filename);if(create)this.raw.exec(schema);}
 prepare(sql){return new Prepared(this,sql,[]);}
 async batch(statements){this.raw.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await statement.run());this.raw.exec('COMMIT');return results;}catch(error){this.raw.exec('ROLLBACK');throw error;}}
}
class Prepared{
 constructor(db,sql,args){Object.assign(this,{db,sql,args});}
 bind(...args){return new Prepared(this.db,this.sql,args);}
 async first(){return this.db.raw.prepare(this.sql).get(...this.args)||null;}
 async all(){return{results:this.db.raw.prepare(this.sql).all(...this.args)};}
 async run(){return{meta:{changes:Number(this.db.raw.prepare(this.sql).run(...this.args).changes)}};}
}
let serial=0;
class Client{
 constructor(env){this.env=env;this.cookie='';this.ip='192.0.2.'+(++serial);}
 async call(path,method='GET',body,headers={}){
  const response=await handleApi(new Request(origin+path,{method,headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':this.ip,...(this.cookie?{Cookie:this.cookie}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)}),this.env);
  const cookie=response.headers.get('set-cookie');if(cookie)this.cookie=cookie.split(';')[0];const raw=await response.text();let data;try{data=JSON.parse(raw);}catch{data=raw;}return{status:response.status,data,headers:response.headers};
 }
 async login(username='admin'){const result=await this.call('/api/login','POST',{username,password});assert.equal(result.status,200,JSON.stringify(result.data));return result.data.user;}
 async patch(changes){const current=await this.call('/api/profile');assert.equal(current.status,200);return this.call('/api/profile','PATCH',{_revision:current.data.profile._revision,_owner_id:current.data.profile._owner_id,...changes});}
}
function fixture(t){const DB=new D1(),env={DB,QALA_ADMIN_PASSWORD:password};t.after(()=>DB.raw.close());return{DB,env,store:new Records(DB),client:new Client(env)};}
async function account(admin,env,username,role='viewer'){
 const created=await admin.call('/api/users','POST',{username,password,name:'Directory '+username,role,department_id:role==='department'?'utilities':null});assert.equal(created.status,201,JSON.stringify(created.data));const client=new Client(env);await client.login(username);return{client,user:created.data.user};
}
const checkError=(result,status,code)=>{assert.equal(result.status,status,JSON.stringify(result.data));if(code)assert.equal(result.data.code,code);};
function paddedPNG(target){const original=Buffer.from(images.png.split(',')[1],'base64'),size=target-original.length-12,chunk=Buffer.alloc(size+12);chunk.writeUInt32BE(size);chunk.write('tEXt',4);chunk.fill(97,8,8+size);chunk.write('test\0',8);let crc=0xffffffff;for(const byte of chunk.subarray(4,-4)){crc^=byte;for(let i=0;i<8;i++)crc=crc&1?(crc>>>1)^0xedb88320:crc>>>1;}chunk.writeUInt32BE((crc^0xffffffff)>>>0,chunk.length-4);return'data:image/png;base64,'+Buffer.concat([original.subarray(0,-12),chunk,original.subarray(-12)]).toString('base64');}

test('profile requires a session, is self-only and defaults without creating records',async t=>{
 const {client,env,store}=fixture(t);checkError(await client.call('/api/profile'),401,'AUTH_REQUIRED');checkError(await client.call('/api/profile','PATCH',{display_name:'x'.repeat(PROFILE_BODY_LIMIT)}),401);
 const user=await client.login(),initial=(await client.call('/api/profile')).data.profile;
 assert.deepEqual(initial,{display_name:user.name,phone:'',avatar_data_url:'',_revision:0,_owner_id:String(user.id)});assert.equal(await store.get('user_profile',user.id),null);
 checkError(await client.call('/api/profile?user_id=someone-else'),400,'PROFILE_INVALID_FIELDS');checkError(await client.call('/api/profile','POST',{}),405,'METHOD_NOT_ALLOWED');
 for(const role of ['analyst','department','viewer']){const {client:other,user:created}=await account(client,env,'profile-'+role,role);assert.equal((await other.call('/api/profile')).data.profile._owner_id,String(created.id));assert.equal((await other.patch({display_name:'Private '+role})).status,200);}
});
test('saved nickname, phone and avatar remain private and do not alter the staff directory',async t=>{
 const {client,env,store}=fixture(t);const user=await client.login(),other=await account(client,env,'other-profile');
 const result=await client.patch({display_name:'  Private nickname  ',phone:'+7 (777) 123-45-67',avatar_data_url:images.png});assert.equal(result.status,200);
 assert.deepEqual(result.data.profile,{display_name:'Private nickname',phone:'+77771234567',avatar_data_url:images.png,_revision:1,_owner_id:String(user.id)});
 const stored=await store.get('user',user.id);assert.equal(stored.name,user.name);assert.equal(stored.username,user.username);assert.equal(stored.role,user.role);
 const boot=(await client.call('/api/bootstrap')).data;assert.deepEqual(boot.profile,result.data.profile);assert.equal(boot.user.name,user.name);
 for(const path of ['/api/users','/api/assignees','/api/logs','/api/export']){const encoded=JSON.stringify((await client.call(path)).data);for(const secret of ['Private nickname','+77771234567',images.png])assert.ok(!encoded.includes(secret),path);}
 const otherBoot=JSON.stringify((await other.client.call('/api/bootstrap')).data);assert.ok(!otherBoot.includes('+77771234567'));assert.ok(!otherBoot.includes(images.png));assert.ok(!otherBoot.includes('Private nickname'));
 assert.equal((await other.client.call('/api/profile')).data.profile._revision,0);
 assert.deepEqual(Object.keys(result.data.profile).sort(),['_owner_id','_revision','avatar_data_url','display_name','phone']);
 const cleared=await client.patch({phone:'',avatar_data_url:''});assert.equal(cleared.data.profile.phone,'');assert.equal(cleared.data.profile.avatar_data_url,'');assert.equal(cleared.data.profile.display_name,'Private nickname');assert.equal(cleared.data.profile._revision,2);
});
test('stale editors cannot write a previous account profile into a newly selected cookie account',async t=>{
 const {client,env}=fixture(t);await client.login();const a=(await client.call('/api/profile')).data.profile,other=await account(client,env,'owner-b'),b=(await other.client.call('/api/profile')).data.profile;
 assert.equal(a._revision,b._revision);client.cookie=other.client.cookie;
 checkError(await client.call('/api/profile','PATCH',{_revision:a._revision,_owner_id:a._owner_id,phone:'+77771234567',avatar_data_url:images.jpeg}),409,'PROFILE_OWNER_CHANGED');
 checkError(await client.call('/api/profile','PATCH',{_revision:0,phone:'+77771234567'}),409,'PROFILE_OWNER_CHANGED');
 assert.deepEqual((await client.call('/api/profile')).data.profile,b);assert.equal((await client.call('/api/profile')).data.profile._owner_id,b._owner_id);
});
test('first and subsequent simultaneous saves have one winner and reject stale revisions',async t=>{
 const {client,env,store}=fixture(t);const user=await client.login(),second=new Client(env);second.cookie=client.cookie;
 for(const revision of [0,1]){const payload={_owner_id:String(user.id),_revision:revision,display_name:'revision-'+revision};const responses=await Promise.all([client.call('/api/profile','PATCH',payload),second.call('/api/profile','PATCH',{...payload,display_name:'other-'+revision})]);assert.deepEqual(responses.map(result=>result.status).sort(),[200,409]);assert.equal((await client.call('/api/profile')).data.profile._revision,revision+1);}
 assert.equal((await store.all('user_profile')).length,1);checkError(await client.call('/api/profile','PATCH',{_owner_id:String(user.id),_revision:0,phone:''}),409,'PROFILE_REVISION_CONFLICT');
});
test('profile rejects privileged fields, missing revisions, invalid names and phones atomically',async t=>{
 const {client,store}=fixture(t);const user=await client.login(),metadata={_owner_id:String(user.id),_revision:0};
 for(const forbidden of ['id','user_id','role','permissions','username','password','enabled','phone_verified'])checkError(await client.call('/api/profile','PATCH',{...metadata,display_name:'Name',[forbidden]:'forged'}),400,'PROFILE_INVALID_FIELDS');
 for(const revision of [undefined,null,-1,1.5,true,'0',Number.MAX_SAFE_INTEGER+1])checkError(await client.call('/api/profile','PATCH',{...metadata,_revision:revision,phone:''}),400,'PROFILE_REVISION_REQUIRED');
 for(const display_name of ['', '  ', 'a'.repeat(101),'🙂'.repeat(101),'A\nB','A\u0000B','\ud800',42,null])checkError(await client.call('/api/profile','PATCH',{...metadata,display_name}),400,'PROFILE_NAME_INVALID');
 for(const phone of ['87771234567','+012345678','+1234567','+1234567890123456','+7abc7771234567','+٧٧٧٧١٢٣٤٥٦٧',null,77])checkError(await client.call('/api/profile','PATCH',{...metadata,phone}),400,'PROFILE_PHONE_INVALID');
 checkError(await client.call('/api/profile','PATCH',metadata),400,'PROFILE_NO_CHANGES');assert.equal(await store.get('user_profile',user.id),null);
 assert.equal(validateProfilePatch({_revision:0,display_name:'🙂'.repeat(100),phone:'+12345678'}).display_name.length,200);assert.equal(validateProfilePatch({_revision:0,phone:'+123456789012345'}).phone,'+123456789012345');
});
test('avatar validation accepts bounded raster thumbnails and rejects URLs, SVG, MIME mismatch and invalid containers',()=>{
 for(const image of [images.png,images.jpeg,images.boundary_png,''])assert.equal(validateAvatar(image),image);
 const invalid=['https://example.org/photo.jpg','data:image/svg+xml;base64,'+Buffer.from('<svg/>').toString('base64'),images.png.replace('image/png','image/jpeg'),images.jpeg.replace('image/jpeg','image/png'),images.wide_png,images.tall_jpeg,images.png+'AA',images.jpeg.slice(0,-4),'data:image/png;base64,AAAA====','data:image/png;base64,'+Buffer.from('<svg/>').toString('base64'),null,{}];
 const bytes=Buffer.from(images.png.split(',')[1],'base64');invalid.push('data:image/png;base64,'+Buffer.concat([bytes,Buffer.from('<script>')]).toString('base64'));invalid.push('data:image/png;base64,'+Buffer.concat([bytes.subarray(0,33),bytes.subarray(-12)]).toString('base64'));
 for(const value of invalid)assert.throws(()=>validateAvatar(value),error=>error.code==='PROFILE_AVATAR_INVALID');
 const maximum=paddedPNG(AVATAR_BYTE_LIMIT);assert.equal(validateAvatar(maximum),maximum);assert.throws(()=>validateAvatar(paddedPNG(AVATAR_BYTE_LIMIT+1)),error=>error.code==='PROFILE_AVATAR_INVALID');
});
test('authenticated profile bodies are byte-bounded, streamed safely and origin checked',async t=>{
 const {client,env}=fixture(t);const user=await client.login(),body={_revision:0,_owner_id:String(user.id),phone:''};
 checkError(await client.call('/api/profile','PATCH',body,{Origin:'https://wrong.example'}),403);checkError(await client.call('/api/profile','PATCH',body,{'Content-Type':'text/plain'}),415);
 checkError(await client.call('/api/profile','PATCH',body,{'Content-Length':String(PROFILE_BODY_LIMIT+1)}),413,'PROFILE_BODY_TOO_LARGE');checkError(await client.call('/api/profile','PATCH',{...body,display_name:'я'.repeat(PROFILE_BODY_LIMIT)}),413,'PROFILE_BODY_TOO_LARGE');
 let cancelled=false,chunks=0;const stream=new ReadableStream({pull(controller){chunks++;controller.enqueue(new Uint8Array(16384).fill(65));},cancel(){cancelled=true;}});
 const result=await handleApi(new Request(origin+'/api/profile',{method:'PATCH',duplex:'half',headers:{Origin:origin,Cookie:client.cookie,'Content-Type':'application/json'},body:stream}),env);assert.equal(result.status,413);assert.equal(cancelled,true);assert.ok(chunks<=7);
});
test('directory role changes preserve private profiles and disabled sessions cannot read or save them',async t=>{
 const {client,env}=fixture(t);await client.login();const other=await account(client,env,'profile-survives');assert.equal((await other.client.patch({display_name:'Own private name',phone:'+447700900123',avatar_data_url:images.jpeg})).status,200);
 assert.equal((await client.call('/api/users/'+other.user.id,'PATCH',{name:'Updated directory name',role:'analyst'})).status,200);checkError(await other.client.call('/api/profile'),401);
 await other.client.login('profile-survives');assert.equal((await other.client.call('/api/profile')).data.profile.display_name,'Own private name');assert.equal((await other.client.call('/api/profile')).data.profile.phone,'+447700900123');
 assert.equal((await client.call('/api/users/'+other.user.id,'PATCH',{enabled:false})).status,200);checkError(await other.client.call('/api/profile'),401);checkError(await other.client.call('/api/profile','PATCH',{_owner_id:other.user.id,_revision:1,phone:''}),401);
});
test('profiles persist across a new database connection and remain tied to the session identity',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'qala-profile-')),filename=join(folder,'profile.sqlite');let DB=new D1(filename);const env={DB,QALA_ADMIN_PASSWORD:password},client=new Client(env);
 try{await client.login();const saved=await client.patch({display_name:'Across devices',phone:'+77771234567',avatar_data_url:images.png});assert.equal(saved.status,200);DB.raw.close();DB=new D1(filename,false);env.DB=DB;const another=new Client(env);await another.login();assert.deepEqual((await another.call('/api/profile')).data.profile,saved.data.profile);assert.deepEqual((await another.call('/api/bootstrap')).data.profile,saved.data.profile);}
 finally{DB.raw.close();for(const file of [filename,filename+'-wal',filename+'-shm'])rmSync(file,{force:true});rmdirSync(folder);}
});
