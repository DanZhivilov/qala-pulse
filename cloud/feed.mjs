import { pavlodarSources } from './catalog.mjs';
const allowed=new Set(pavlodarSources.map(s=>s.url));
const unescape=s=>String(s||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]*>/g,' ').replace(/&(?:amp|lt|gt|quot|apos|nbsp);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&nbsp;':' '})[x]).replace(/&#(x[0-9a-f]+|\d+);/gi,(_,n)=>{const cp=n[0].toLowerCase()==='x'?parseInt(n.slice(1),16):Number(n);return cp>0&&cp<=0x10ffff?String.fromCodePoint(cp):''}).replace(/\s+/g,' ').trim();
export function parseFeed(xml,source,current=new Date()){
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('DTD и XML-сущности запрещены');
 if(!/<rss\b/i.test(xml))throw Error('Источник не является RSS-лентой');
 const rows=[];
 for(const match of xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)){
  const raw=match[1];const field=name=>unescape(raw.match(new RegExp('<'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+name+'>','i'))?.[1]);
  const title=field('title').split(/\s+/).slice(0,25).join(' ').slice(0,220),description=field('description').slice(0,160),url=field('link');
  if(!title||!/^https:\/\//i.test(url))continue;
  const time=new Date(field('pubDate'));const valid=!Number.isNaN(time.getTime());
  const excerpt=(title+(description&&!description.startsWith(title)?' — '+description:'')).split(/\s+/).slice(0,25).join(' ').slice(0,380);
  rows.push({text:excerpt,title,url,published_at:valid?time.toISOString():current.toISOString(),date_inferred:!valid,content_kind:source.content_kind||'news',is_private:false});
  if(rows.length>=30)break;
 }
 return rows;
}
export const RSS_TIMEOUT_MS=25000;
function abortable(promise,signal){return new Promise((resolve,reject)=>{const abort=()=>{cleanup();reject(signal.reason||new DOMException('RSS timeout','TimeoutError'))},cleanup=()=>signal.removeEventListener('abort',abort);if(signal.aborted){abort();return}signal.addEventListener('abort',abort,{once:true});Promise.resolve(promise).then(value=>{cleanup();resolve(value)},reason=>{cleanup();reject(reason)})})}
export async function fetchFeed(source,fetcher=fetch,options={}){
 if(!allowed.has(source.url))throw Error('В облачной базе доступны только проверенные RSS-ленты Павлодара. Другие источники подключаются в локальной версии.');
 const timeoutMs=Number.isInteger(options.timeoutMs)?Math.max(1,Math.min(RSS_TIMEOUT_MS,options.timeoutMs)):RSS_TIMEOUT_MS,signal=AbortSignal.timeout(timeoutMs);
 const response=await abortable(fetcher(source.url,{redirect:'manual',signal,headers:{Accept:'application/rss+xml, application/xml, text/xml','User-Agent':'QalaPulse/2.0 public RSS reader'}}),signal);
 if(!response.ok)throw Error('Источник вернул HTTP '+response.status);
 const reader=response.body?.getReader();let size=0,parts=[];
 if(!reader)throw Error('Пустой ответ источника');
 try{while(true){const next=await abortable(reader.read(),signal);if(next.done)break;size+=next.value.length;if(size>2097152){await reader.cancel();throw Error('Ответ превышает 2 МБ')}parts.push(next.value);}}catch(reason){reader.cancel().catch(()=>{});throw reason}finally{reader.releaseLock()}
 const bytes=new Uint8Array(size);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.length;}
 return parseFeed(new TextDecoder().decode(bytes),source);
}
