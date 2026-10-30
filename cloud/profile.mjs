import {validOrigin} from './security.mjs';

const KIND='user_profile';
export const PROFILE_BODY_LIMIT=72*1024,AVATAR_BYTE_LIMIT=48*1024;
const fields=new Set(['display_name','phone','avatar_data_url','_revision','_owner_id']);
const error=(status,code,message)=>Object.assign(Error(message),{status,code});
const conflict=()=>error(409,'PROFILE_REVISION_CONFLICT','Профиль изменён. Обновите данные');
const invalidAvatar=()=>error(400,'PROFILE_AVATAR_INVALID','Фото профиля: только JPEG или PNG до 48 КБ и 256 × 256 пикселей');
const json=data=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const u16=(b,i)=>b[i]*256+b[i+1];
const u32=(b,i)=>b[i]*16777216+b[i+1]*65536+b[i+2]*256+b[i+3];
const dimensions=(width,height)=>Number.isInteger(width)&&Number.isInteger(height)&&width>0&&height>0&&width<=256&&height<=256;

function png(bytes){
 if(bytes.length<45||![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return false;
 let position=8,header=false,data=false;
 while(position+12<=bytes.length){
  const size=u32(bytes,position),type=String.fromCharCode(...bytes.slice(position+4,position+8)),end=position+12+size;
  if(end>bytes.length||!/^[A-Za-z]{4}$/.test(type))return false;
  if(!header){if(type!=='IHDR'||size!==13||!dimensions(u32(bytes,position+8),u32(bytes,position+12)))return false;const depth=bytes[position+16],color=bytes[position+17];if(!({0:[1,2,4,8,16],2:[8,16],3:[1,2,4,8],4:[8,16],6:[8,16]}[color]?.includes(depth))||bytes[position+18]!==0||bytes[position+19]!==0||bytes[position+20]>1)return false;header=true;}
  else if(type==='IHDR')return false;
  if(type==='IDAT'&&size>0)data=true;
  if(type==='IEND')return size===0&&data&&end===bytes.length;
  position=end;
 }
 return false;
}
function jpeg(bytes){
 if(bytes.length<4||bytes[0]!==255||bytes[1]!==216)return false;
 let position=2,frame=false,scan=false;
 while(position<bytes.length){
  if(bytes[position++]!==255)return false;while(bytes[position]===255)position++;
  const marker=bytes[position++];
  if(marker===217)return frame&&scan&&position===bytes.length;
  if(marker===undefined||marker===0||marker===216||marker>=208&&marker<=215||position+2>bytes.length)return false;
  const size=u16(bytes,position),end=position+size;if(size<2||end>bytes.length)return false;
  if(marker>=192&&marker<=207&&![196,200,204].includes(marker)){
   if(size<11||!dimensions(u16(bytes,position+5),u16(bytes,position+3)))return false;
   const components=bytes[position+7];if(![1,3,4].includes(components)||size!==8+3*components||bytes[position+2]!==8)return false;frame=true;
  }
  position=end;
  if(marker===218){
   if(!frame||size<6)return false;scan=true;
   while(position<bytes.length){if(bytes[position]!==255){position++;continue;}const next=bytes[position+1];if(next===0||next>=208&&next<=215){position+=2;continue;}break;}
  }
 }
 return false;
}
export function validateAvatar(value){
 if(value==='')return '';
 if(typeof value!=='string'||value.length>AVATAR_BYTE_LIMIT*4/3+32)throw invalidAvatar();
 const match=value.match(/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/);
 if(!match||match[2].length%4)throw invalidAvatar();
 let binary;try{binary=atob(match[2]);if(btoa(binary)!==match[2])throw Error();}catch{throw invalidAvatar();}
 const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
 if(bytes.length>AVATAR_BYTE_LIMIT||!(match[1]==='png'?png(bytes):jpeg(bytes)))throw invalidAvatar();
 return value;
}
export function validateProfilePatch(body){
 if(!body||Array.isArray(body)||typeof body!=='object'||Object.keys(body).some(key=>!fields.has(key)))throw error(400,'PROFILE_INVALID_FIELDS','Профиль содержит неподдерживаемые поля');
 if(!Number.isSafeInteger(body._revision)||body._revision<0)throw error(400,'PROFILE_REVISION_REQUIRED','Для сохранения нужна версия профиля');
 const patch={};
 if(Object.hasOwn(body,'display_name')){const name=typeof body.display_name==='string'?body.display_name.trim():'';if(!name||Array.from(name).length>100||/[\u0000-\u001f\u007f-\u009f\ud800-\udfff]/u.test(name))throw error(400,'PROFILE_NAME_INVALID','Имя профиля: от 1 до 100 символов');patch.display_name=name;}
 if(Object.hasOwn(body,'phone')){if(typeof body.phone!=='string'||body.phone.length>100)throw error(400,'PROFILE_PHONE_INVALID','Телефон: укажите международный номер с + и 8–15 цифрами');const phone=body.phone.replace(/[\s().-]/gu,'');if(phone&&!/^\+[1-9][0-9]{7,14}$/.test(phone))throw error(400,'PROFILE_PHONE_INVALID','Телефон: укажите международный номер с + и 8–15 цифрами');patch.phone=phone;}
 if(Object.hasOwn(body,'avatar_data_url'))patch.avatar_data_url=validateAvatar(body.avatar_data_url);
 if(!Object.keys(patch).length)throw error(400,'PROFILE_NO_CHANGES','Нет поддерживаемых изменений профиля');
 return patch;
}
function present(record,user){return{display_name:record?.display_name??user.name??user.username??'',phone:record?.phone??'',avatar_data_url:record?.avatar_data_url??'',_revision:record?._revision??0,_owner_id:String(user.id)};}
export async function ownProfile(store,user){return present(await store.get(KIND,user.id),user);}
async function bodyOf(request){
 const size=request.headers.get('content-length');if(size!==null&&(!/^\d+$/.test(size)||Number(size)>PROFILE_BODY_LIMIT))throw error(413,'PROFILE_BODY_TOO_LARGE','Профиль превышает допустимый размер запроса');
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))throw error(415,'INVALID_CONTENT_TYPE','Требуется application/json');
 if(!request.body)throw error(400,'INVALID_JSON','Ожидается JSON-объект');
 const reader=request.body.getReader(),parts=[];let length=0;
 try{while(true){const next=await reader.read();if(next.done)break;length+=next.value.byteLength;if(length>PROFILE_BODY_LIMIT){await reader.cancel();throw error(413,'PROFILE_BODY_TOO_LARGE','Профиль превышает допустимый размер запроса');}parts.push(next.value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(length);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.byteLength;}
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw error(400,'INVALID_JSON','Некорректный JSON');}
}
export async function handleProfile(request,store,user,audit){
 if(!user)throw error(401,'AUTH_REQUIRED','Требуется вход');
 if(new URL(request.url).search)throw error(400,'PROFILE_INVALID_FIELDS','Профиль содержит неподдерживаемые поля');
 if(request.method==='GET')return json({profile:await ownProfile(store,user)});
 if(request.method!=='PATCH')throw error(405,'METHOD_NOT_ALLOWED','Метод не поддерживается');
 if(!validOrigin(request))throw error(403,'ORIGIN_FORBIDDEN','Недопустимый Origin');
 const body=await bodyOf(request);
 if(typeof body?._owner_id!=='string'||body._owner_id!==String(user.id))throw error(409,'PROFILE_OWNER_CHANGED','Учётная запись изменилась. Откройте профиль заново');
 const patch=validateProfilePatch(body),previous=await store.get(KIND,user.id);
 if(body._revision!==(previous?._revision??0))throw conflict();
 const {_owner_id,...current}=present(previous,user),profile={...current,...patch,id:user.id};
 if(previous){try{await store.update(KIND,profile);}catch(exc){if(exc.status===409)throw conflict();throw exc;}}
 else{const {_revision,...stored}=profile;const result=await store.db.prepare('INSERT OR IGNORE INTO qala_records(kind,id,data,revision) VALUES(?,?,?,1)').bind(KIND,String(user.id),JSON.stringify(stored)).run();if(result.meta.changes!==1)throw conflict();}
 if(audit)await audit(store,user,'profile.update',user.id);
 return json({profile:await ownProfile(store,user)});
}
