const enc=new TextEncoder();
export const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
export const randomToken=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
export async function sha(text){return hex(await crypto.subtle.digest('SHA-256',enc.encode(text)));}
export async function passwordHash(password,salt=randomToken().slice(0,32)){
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:100000},key,256);
 return salt+':'+hex(bits);
}
export async function verifyPassword(password,hash){const computed=await passwordHash(password,String(hash).split(':')[0]);return equal(computed,hash);}
export function equal(a,b){a=String(a);b=String(b);let d=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return d===0;}
export function mask(text){return String(text??'').replace(/\b\d{12}\b/g,'[ИИН скрыт]').replace(/(?:\+?7|8)[\s()-]*(?:\d[\s()-]*){10}/g,'[телефон скрыт]').replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,'[email скрыт]');}
export const publicUser=u=>{if(!u)return null;const{password_hash,...safe}=u;return safe;};
export function validOrigin(request){const origin=request.headers.get('origin');return origin===new URL(request.url).origin;}
export function cookieToken(request){const match=(request.headers.get('cookie')||'').match(/(?:^|;\s*)qala_session=([a-f0-9]{64})(?:;|$)/);return match?.[1]||'';}
export function sessionCookie(token,request,clear=false){return `qala_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${clear?0:28800}${new URL(request.url).protocol==='https:'?'; Secure':''}`;}
