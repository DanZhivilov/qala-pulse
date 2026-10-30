'use strict';
// Browser-independent regressions for the public portal's credential lifecycle.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../dist/resident.js'),'utf8');
const rawId='12345678-1234-4234-8234-123456789abc';
const number='QP-'+rawId.toUpperCase();
const plain=value=>JSON.parse(JSON.stringify(value));
const anchors=html=>[...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(match=>({href:match[1].match(/\bhref="([^"]*)"/)?.[1],label:match[2].replace(/<[^>]+>/g,'').trim(),attributes:match[1],body:match[2]}));
const valid={text:'The pavement needs repair.',address:'Pavlodar, Test street 1',district:'',consent:true};
const response=(status=201,request={})=>({ok:status<400,status,json:async()=>status<400?{request:{id:rawId,request_id:rawId,request_number:number,text:valid.text,address:valid.address,district:'',status:'new',public_response:'',created_at:'2026-10-30T08:00:00.000Z',updated_at:'2026-10-30T08:00:00.000Z',...request}}:{code:request.code||'ACCESS_DENIED',message:'Private server detail'}});
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const botURL='https://t.me/QalaPulse_test_bot';
const telegramURL=botURL+'?start=b_'+'b'.repeat(48);
const jsonResponse=(body,status=200)=>({ok:status<400,status,json:async()=>body});
let checks=0;
function check(name,fn){fn();checks++;console.log('PASS '+name);}
async function asyncCheck(name,fn){await fn();checks++;console.log('PASS '+name);}
function setup({hash='',search='',stored={lang:'ru',dark:false,role:'admin',city:'Павлодар'},telegramStatus={enabled:false,bot_url:null}}={}){
 const listeners={},windowListeners={},calls=[],statusCalls=[],writes=[],intervals=[],copies=[],blobs=[],downloads=[],timers=[];
 const storage=new Map([['qala-pulse-preferences-v3',JSON.stringify(stored)]]);
 const element={innerHTML:'',addEventListener(name,fn){(listeners[name]??=[]).push(fn);},querySelector(){return null;}};
 const stub={focus(){},select(){}};
 const document={documentElement:{lang:'ru'},title:'',visibilityState:'visible',body:{classList:{toggle(){}},appendChild(){}},getElementById(id){return id==='resident-app'?element:stub;},createElement(){const el={click(){downloads.push({href:this.href,download:this.download});},remove(){}};return el;}};
 class PortalURL extends URL{}
 PortalURL.createObjectURL=blob=>{blobs.push(blob);return 'blob:receipt';};PortalURL.revokeObjectURL=()=>{};
 let cryptoCalls=0;
 let now=Date.now();class PortalDate extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
 const crypto={randomUUID(){cryptoCalls++;return rawId;},getRandomValues(bytes){for(let i=0;i<bytes.length;i++)bytes[i]=i;return bytes;}};
 const context=vm.createContext({document,window:{addEventListener(name,fn){windowListeners[name]=fn;}},location:{hash,search,origin:'https://qala.example'},localStorage:{getItem:key=>storage.get(key)||null,setItem(key,value){writes.push({key,value});storage.set(key,value);}},navigator:{clipboard:{async writeText(value){copies.push(value);}}},crypto,URL:PortalURL,URLSearchParams,Blob,AbortController,Date:PortalDate,setTimeout(fn,delay){timers.push({fn,at:now+delay,active:true});return timers.length;},clearTimeout(id){if(timers[id-1])timers[id-1].active=false;},setInterval(fn,delay){intervals.push({fn,delay});return 1;},fetch(url,options){if(url==='/api/telegram/status'){return new Promise((resolve,reject)=>{statusCalls.push({url,options,resolve,reject});if(telegramStatus!==null)resolve({ok:true,json:async()=>telegramStatus});});}return new Promise((resolve,reject)=>calls.push({url,options,resolve,reject}));},console});
 vm.runInContext(source,context,{filename:'resident.js'});
 const dispatch=(name,target)=>{for(const fn of listeners[name]||[])fn({target,preventDefault(){}});};
 const input=(form,name,value)=>dispatch('input',{form:{id:form},name,value,checked:value===true});
 const fill=()=>{for(const [name,value]of Object.entries(valid))input('rp-submit-form',name,value);};
 const change=(id,value)=>dispatch('change',{id,value,checked:value===true});
 const action=action=>{const button={dataset:{action},disabled:false};dispatch('click',{closest:selector=>selector==='button'?button:null});};
 const tab=tab=>{const button={dataset:{tab},disabled:false};dispatch('click',{closest:selector=>selector==='button'?button:null});};
 const submit=form=>dispatch('submit',{id:form});
 const link=id=>{let prevented=false;const target={closest:selector=>selector==='a'?{id}:null};for(const fn of listeners.click||[])fn({target,preventDefault(){prevented=true;}});return prevented;};
 const advance=milliseconds=>{now+=milliseconds;for(const timer of timers){if(timer.active&&timer.at<=now){timer.active=false;timer.fn();}}};
 return {context,utils:context.QalaResidentPortalUtils,element,calls,statusCalls,writes,storage,intervals,copies,blobs,downloads,document,input,fill,change,action,tab,submit,link,advance,cryptoCalls:()=>cryptoCalls,guard(){let prevented=false;windowListeners.beforeunload({preventDefault(){prevented=true;}});return prevented;}};
}
function modelFields(s,definitions){
 let html=s.element.innerHTML,fields=[];
 const focusCalls=[];
 function replace(){fields=definitions.map(definition=>{
  const field={id:'',name:'',selectionStart:null,selectionEnd:null,selectionDirection:null,...definition,
   focus(options){s.document.activeElement=this;focusCalls.push({field:this,options});},
   setSelectionRange(start,end,direction){this.selectionStart=start;this.selectionEnd=end;this.selectionDirection=direction;}
  };
  if(definition.noSelection)Object.defineProperty(field,'selectionStart',{get(){throw Error('Selection is unsupported for this control');}});
  return field;
 });}
 replace();s.element.contains=node=>fields.includes(node);s.element.querySelectorAll=()=>fields;
 Object.defineProperty(s.element,'innerHTML',{get(){return html;},set(value){if(fields.includes(s.document.activeElement))s.document.activeElement=s.document.body;html=value;replace();}});
 return {get fields(){return fields;},focusCalls};
}
async function main(){
 const helpersContext=vm.createContext({URL,URLSearchParams});vm.runInContext(source,helpersContext);const u=helpersContext.QalaResidentPortalUtils;
 check('All UI and server error messages exist in three languages',()=>{const keys=Object.keys(u.translations.ru);for(const lang of ['ru','kk','en']){assert.deepEqual(Object.keys(u.translations[lang]),keys);for(const key of keys)assert.ok(u.translations[lang][key]?.trim(),lang+':'+key);for(const key of Object.values(u.errorKeys))assert.ok(u.translations[lang][key]);}});
 check('The resident brand returns home accessibly while the separate demo link keeps its destination in every language',()=>{
  for(const lang of ['ru','kk','en']){
   const s=setup({stored:{lang}}),links=anchors(s.element.innerHTML),brand=links.find(link=>/class="rp-brand"/.test(link.attributes)),demos=links.filter(link=>link.label===u.translations[lang].demo);
   assert.ok(brand);assert.equal(brand.href,'/');assert.ok(brand.attributes.includes(`aria-label="${u.translations[lang].home}"`));assert.ok(brand.body.includes('Qala Pulse'));assert.match(brand.body,/aria-hidden="true"/);assert.equal(demos.length,1);assert.equal(demos[0].href,'/demo/');assert.equal(s.link('home'),false);
   const asset=brand.body.match(/<use\b[^>]*href="([^"]+)"/)?.[1];assert.ok(asset,'The brand must reference its local symbol');const url=new URL(asset,'https://qala.example');assert.equal(url.origin,'https://qala.example');assert.equal(url.pathname,'/landing-icons.svg');assert.equal(url.hash,'#brand');const sprite=fs.readFileSync(path.join(__dirname,'../dist',url.pathname.slice(1)),'utf8');assert.match(sprite,/<symbol\b[^>]*id="brand"/);
  }
 });
 check('Telegram URLs allow only the configured bot and an opaque one-time token',()=>{
  assert.equal(u.safeTelegramURL(botURL),botURL);assert.equal(u.safeTelegramURL(telegramURL,true,botURL),telegramURL);
  for(const url of ['http://t.me/QalaPulse_test_bot','https://t.me.evil.test/QalaPulse_test_bot','https://user@t.me/QalaPulse_test_bot','//t.me/QalaPulse_test_bot','https://t.me/QalaPulse_test_bot/','https://t.me/QalaPulse_test_bot#x','javascript:alert(1)',botURL+'?start=x','https://t.me/abc','https://t.me/QalaPulse_test_bot\n'])assert.equal(u.safeTelegramURL(url),'',url);
  for(const url of [telegramURL+'&code=x',telegramURL+'#x',telegramURL.replace('QalaPulse_test_bot','Another_test_bot'),botURL+'?start='+('a'.repeat(64)),botURL+'?start=b_%3Cscript%3E',telegramURL+'" onclick="alert(1)',telegramURL.replace('b_','b%5f')])assert.equal(u.safeTelegramURL(url,true,botURL),'',url);
 });
 await asyncCheck('Public Telegram status is fetched without credentials and disabled or invalid configurations stay quiet',async()=>{
  for(const status of [{enabled:false,bot_url:botURL},{enabled:true,bot_url:'https://evil.test/bot'},{enabled:'true',bot_url:botURL},null]){
   const s=setup({telegramStatus:status});s.fill();assert.equal(s.statusCalls.length,1);const call=s.statusCalls[0];assert.equal(call.url,'/api/telegram/status');assert.equal(call.options.method,'GET');assert.equal(call.options.credentials,'omit');assert.equal(call.options.referrerPolicy,'no-referrer');assert.equal(call.options.cache,'no-store');assert.equal(call.options.body,undefined);if(status===null)call.reject(Error('Offline'));await flush();assert.doesNotMatch(s.element.innerHTML,/rp-telegram/);assert.equal(s.calls.length,0);assert.equal(s.writes.length,0);s.change('rp-language','en');assert.ok(s.element.innerHTML.includes(valid.text));assert.ok(s.element.innerHTML.includes(valid.address));
  }
  const s=setup({telegramStatus:{enabled:true,bot_url:botURL}});s.fill();await flush();assert.ok(s.element.innerHTML.includes(`href="${botURL}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer"`));assert.ok(s.element.innerHTML.includes(valid.text));assert.doesNotMatch(s.element.innerHTML,/data-action="telegram-open"/);s.action('telegram-open');assert.equal(s.calls.length,0);
 });
 await asyncCheck('Late Telegram status preserves the current draft field, selection and scroll position',async()=>{
  const s=setup({telegramStatus:null});s.fill();const dom=modelFields(s,[{tagName:'TEXTAREA',name:'text',form:{id:'rp-submit-form'}}]);const previous=dom.fields[0];previous.focus();previous.setSelectionRange(4,12,'backward');
  s.statusCalls[0].resolve(jsonResponse({enabled:true,bot_url:botURL}));await flush();
  assert.notEqual(s.document.activeElement,previous);assert.equal(s.document.activeElement,dom.fields[0]);assert.deepEqual([dom.fields[0].selectionStart,dom.fields[0].selectionEnd,dom.fields[0].selectionDirection],[4,12,'backward']);assert.deepEqual(plain(dom.focusCalls.at(-1).options),{preventScroll:true});assert.ok(s.element.innerHTML.includes(valid.text));assert.ok(s.element.innerHTML.includes(valid.address));assert.ok(s.element.innerHTML.includes(botURL));
 });
 await asyncCheck('Telegram status respects focus changes made while its request was pending',async()=>{
  for(const leaveForm of [false,true]){
   const s=setup({telegramStatus:null});const dom=modelFields(s,[{tagName:'TEXTAREA',name:'text',form:{id:'rp-submit-form'}},{tagName:'INPUT',name:'address',form:{id:'rp-submit-form'}}]);dom.fields[0].focus();
   const other={tagName:'BUTTON'};if(leaveForm)s.document.activeElement=other;else{dom.fields[1].focus();dom.fields[1].setSelectionRange(2,2,'none');}const callsBefore=dom.focusCalls.length;
   s.statusCalls[0].resolve(jsonResponse({enabled:true,bot_url:botURL}));await flush();
   if(leaveForm){assert.equal(s.document.activeElement,other);assert.equal(dom.focusCalls.length,callsBefore);}else{assert.equal(s.document.activeElement,dom.fields[1]);assert.equal(dom.fields[1].selectionStart,2);assert.equal(dom.focusCalls.length,callsBefore+1);}
  }
 });
 await asyncCheck('Telegram status restores ID-only controls safely when selection is unsupported',async()=>{
  const s=setup({telegramStatus:null});const dom=modelFields(s,[{tagName:'INPUT',id:'rp-receipt-kept',noSelection:true}]);dom.fields[0].focus();s.statusCalls[0].resolve(jsonResponse({enabled:true,bot_url:botURL}));await flush();assert.equal(s.document.activeElement,dom.fields[0]);assert.equal(dom.focusCalls.length,2);assert.ok(s.element.innerHTML.includes(botURL));
 });
 async function trackedTelegram(lang='en'){
  const s=setup({hash:'#track',stored:{lang},telegramStatus:{enabled:true,bot_url:botURL}});await flush();s.input('rp-track-form','request_id',number);s.input('rp-track-form','access_code','a'.repeat(64));s.submit('rp-track-form');s.calls[0].resolve(response(200));await flush();return s;
 }
 await asyncCheck('Linking requires a verified record, a separate consent and an explicit link click in all languages',async()=>{
  for(const lang of ['ru','kk','en']){
   const s=await trackedTelegram(lang);assert.ok(s.element.innerHTML.includes(u.translations[lang].telegramTitle));s.action('telegram-open');assert.ok(s.element.innerHTML.includes(u.translations[lang].telegramInfo));assert.ok(s.element.innerHTML.includes(u.translations[lang].telegramInstructions));assert.doesNotMatch(s.element.innerHTML,/id="rp-telegram-consent"[^>]*checked/);s.action('telegram-generate');assert.equal(s.calls.length,1);assert.ok(s.element.innerHTML.includes(u.translations[lang].telegramErrorConsent));s.change('rp-telegram-consent',true);s.action('telegram-generate');s.action('telegram-generate');assert.equal(s.calls.length,2);const call=s.calls[1];assert.equal(call.url,'/api/resident/telegram-link');assert.deepEqual(JSON.parse(call.options.body),{request_id:rawId,access_code:'a'.repeat(64),language:lang});assert.equal(call.options.credentials,'omit');assert.equal(call.options.referrerPolicy,'no-referrer');assert.equal(call.options.cache,'no-store');call.resolve(jsonResponse({url:telegramURL,expires_in:600}));await flush();assert.ok(s.element.innerHTML.includes(`href="${telegramURL}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer"`));assert.equal(s.link('rp-telegram-link'),false);assert.equal(s.context.location.origin,'https://qala.example');assert.equal(s.context.location.hash,'#track');assert.ok(!s.downloads.length&&!s.writes.length);assert.ok(!telegramURL.includes('a'.repeat(64))&&!telegramURL.includes(rawId));
  }
 });
 await asyncCheck('Submission receipt retains its private code while Telegram opens separately and no credentials or token persist',async()=>{
  const s=setup({telegramStatus:{enabled:true,bot_url:botURL}});await flush();s.fill();s.submit('rp-submit-form');const payload=JSON.parse(s.calls[0].options.body);s.calls[0].resolve(response());await flush();s.action('telegram-open');s.change('rp-telegram-consent',true);s.action('telegram-generate');assert.equal(JSON.parse(s.calls[1].options.body).access_code,payload.access_code);s.calls[1].resolve(jsonResponse({url:telegramURL,expires_in:600}));await flush();assert.equal(s.guard(),true);assert.equal(s.link('rp-telegram-link'),false);assert.ok(s.element.innerHTML.includes('rp-receipt-code'));assert.ok(s.element.innerHTML.includes(payload.access_code));s.change('rp-language','kk');assert.ok(s.element.innerHTML.includes(telegramURL));assert.ok(s.element.innerHTML.includes(u.translations.kk.telegramLink));for(const write of s.writes)assert.ok(!write.value.includes(payload.access_code)&&!write.value.includes('b'.repeat(48)));s.action('telegram-close');assert.ok(s.element.innerHTML.includes(payload.access_code));assert.ok(!s.element.innerHTML.includes(telegramURL));
 });
 await asyncCheck('Expired Telegram links cannot be followed and can be explicitly regenerated',async()=>{
  const s=await trackedTelegram();s.action('telegram-open');s.change('rp-telegram-consent',true);s.action('telegram-generate');s.calls[1].resolve(jsonResponse({url:telegramURL,expires_in:600}));await flush();s.advance(600000);assert.ok(!s.element.innerHTML.includes(telegramURL));assert.ok(s.element.innerHTML.includes(u.translations.en.telegramExpired));assert.equal(s.link('rp-telegram-link'),true);s.action('telegram-generate');assert.equal(s.calls.length,3);assert.deepEqual(JSON.parse(s.calls[2].options.body),JSON.parse(s.calls[1].options.body));s.calls[2].resolve(jsonResponse({url:telegramURL.replace('b'.repeat(48),'c'.repeat(48)),expires_in:600}));await flush();assert.ok(s.element.innerHTML.includes('?start=b_'+'c'.repeat(48)));
 });
 await asyncCheck('Unsafe or malformed link replies and server errors never expose a URL or server detail',async()=>{
  for(const body of [{url:'https://evil.test/?start=bad',expires_in:600},{url:telegramURL.replace('QalaPulse_test_bot','Other_test_bot'),expires_in:600},{url:telegramURL+'" onmouseover="bad',expires_in:600},{url:telegramURL,expires_in:0},{url:telegramURL,expires_in:601},{url:telegramURL,expires_in:'600'}]){
   const s=await trackedTelegram();s.action('telegram-open');s.change('rp-telegram-consent',true);s.action('telegram-generate');s.calls[1].resolve(jsonResponse(body));await flush();assert.ok(!s.element.innerHTML.includes('id="rp-telegram-link"'));assert.ok(s.element.innerHTML.includes(u.translations.en.errorGeneric));assert.ok(!s.element.innerHTML.includes('onmouseover='));
  }
  for(const code of ['TELEGRAM_UNAVAILABLE','ACCESS_DENIED','RATE_LIMITED','ORIGIN_FORBIDDEN']){const s=await trackedTelegram('kk');s.action('telegram-open');s.change('rp-telegram-consent',true);s.action('telegram-generate');s.calls[1].resolve(jsonResponse({code,message:'Secret server detail'},503));await flush();assert.ok(s.element.innerHTML.includes(u.translations.kk[u.errorKeys[code]]));assert.ok(!s.element.innerHTML.includes('Secret server detail'));assert.ok(s.element.innerHTML.includes('rp-tracking-card'));assert.ok(!s.element.innerHTML.includes('id="rp-telegram-link"'));}
 });
 await asyncCheck('Closing, changing credentials, ending a session or switching tabs discards pending link responses',async()=>{
  for(const transition of [s=>s.action('telegram-close'),s=>s.input('rp-track-form','request_id','QP-87654321-1234-4234-8234-123456789abc'),s=>s.action('forget'),s=>s.tab('submit')]){
   const s=await trackedTelegram();s.action('telegram-open');s.change('rp-telegram-consent',true);s.action('telegram-generate');transition(s);s.change('rp-language','ru');s.calls[1].resolve(jsonResponse({url:telegramURL,expires_in:600}));await flush();assert.ok(!s.element.innerHTML.includes(telegramURL));assert.ok(!s.element.innerHTML.includes('rp-telegram-panel'));s.advance(600000);assert.ok(!s.element.innerHTML.includes(telegramURL));
  }
 });
 await asyncCheck('A tracking response for another request never grants Telegram-link access',async()=>{
  const s=setup({hash:'#track',telegramStatus:{enabled:true,bot_url:botURL}});await flush();s.input('rp-track-form','request_id',number);s.input('rp-track-form','access_code','a'.repeat(64));s.submit('rp-track-form');s.calls[0].resolve(response(200,{request_id:'87654321-1234-4234-8234-123456789abc',text:'Another resident private text'}));await flush();assert.ok(!s.element.innerHTML.includes('rp-tracking-card'));assert.ok(!s.element.innerHTML.includes('Another resident private text'));assert.ok(!s.element.innerHTML.includes('data-action="telegram-open"'));s.action('telegram-open');s.change('rp-telegram-consent',true);s.action('telegram-generate');assert.equal(s.calls.length,1);
 });
 check('Category prefills use only the allowlist, preserve existing drafts and add no new payload fields',()=>{
  const categories=['heating','water','electricity','gas','elevator','waste','lighting','other'];
  for(const lang of ['ru','kk','en'])for(const category of categories){
   const draft={address:'Existing place',district:'District',text:'',consent:false},result=u.prefillCategory(draft,'?category='+category,lang);
   assert.equal(result.text,u.translations[lang]['category.'+category]+': ');assert.equal(draft.text,'');assert.deepEqual(Object.keys(result),Object.keys(draft));assert.equal(result.address,draft.address);assert.equal(result.district,draft.district);assert.equal(result.consent,false);
  }
  for(const text of ['Written by the resident',' ']){const draft={...valid,text};assert.equal(u.prefillCategory(draft,'?category=gas','en'),draft);}
  for(const query of ['', '?category=unknown','?category=__proto__','?category=constructor','?category=HEATING','?category=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E','?category=unknown&category=gas']){const draft={...valid,text:''};assert.equal(u.prefillCategory(draft,query,'en'),draft);}
 });
 check('Opening a category fills only the initial description in the saved language without consent or submission',()=>{
  for(const lang of ['ru','kk','en'])for(const category of ['heating','water','electricity','gas','elevator','waste','lighting','other']){
   const s=setup({search:'?category='+category,stored:{lang}}),prefix=u.translations[lang]['category.'+category]+': ';
   assert.ok(s.element.innerHTML.includes('>'+prefix+'</textarea>'));assert.doesNotMatch(s.element.innerHTML,/name="consent"[^>]*checked/);assert.equal(s.calls.length,0);assert.equal(s.cryptoCalls(),0);assert.equal(s.writes.length,0);
   assert.equal(anchors(s.element.innerHTML).find(link=>link.label===u.translations[lang].demo)?.href,'/demo/');assert.ok(s.element.innerHTML.includes('href="/workspace/#residents"'));
  }
 });
 check('Changing language, tabs or the URL after startup never overwrites or restores the description prefix',()=>{
  const s=setup({search:'?category=heating'});s.input('rp-submit-form','text','My own issue description');s.context.location.search='?category=gas';s.change('rp-language','en');assert.ok(s.element.innerHTML.includes('My own issue description'));
  s.input('rp-submit-form','text','');s.tab('track');s.tab('submit');assert.match(s.element.innerHTML,/<textarea name="text"[^>]*><\/textarea>/);s.change('rp-language','kk');assert.match(s.element.innerHTML,/<textarea name="text"[^>]*><\/textarea>/);assert.equal(s.calls.length,0);
 });
 check('Tracking links ignore category and credential query parameters and never prefill tracking secrets',()=>{
  const s=setup({hash:'#track',search:'?category=lighting&request_id='+number+'&access_code='+'f'.repeat(64)});
  assert.ok(s.element.innerHTML.includes('rp-track-form'));assert.ok(!s.element.innerHTML.includes(number));assert.ok(!s.element.innerHTML.includes('f'.repeat(64)));assert.equal(s.calls.length,0);s.tab('submit');assert.match(s.element.innerHTML,/<textarea name="text"[^>]*><\/textarea>/);
 });
 await asyncCheck('Category submission still requires explicit consent and uses the unchanged API schema only once',async()=>{
  const s=setup({search:'?category=water',stored:{lang:'en'}});s.input('rp-submit-form','address',valid.address);s.input('rp-submit-form','text','Water supply: A pipe is leaking near the building.');s.submit('rp-submit-form');assert.equal(s.calls.length,0);assert.ok(s.element.innerHTML.includes(u.translations.en.errorConsent));
  s.input('rp-submit-form','consent',true);s.submit('rp-submit-form');assert.equal(s.calls.length,1);assert.equal(s.calls[0].url,'/api/resident/submit');const payload=JSON.parse(s.calls[0].options.body);assert.deepEqual(Object.keys(payload).sort(),['access_code','address','district','request_id','text']);assert.equal(payload.text,'Water supply: A pipe is leaking near the building.');
  s.calls[0].resolve(response());await flush();s.change('rp-receipt-kept',true);s.action('new-request');assert.match(s.element.innerHTML,/<textarea name="text"[^>]*><\/textarea>/);assert.doesNotMatch(s.element.innerHTML,/name="consent"[^>]*checked/);assert.equal(s.calls.length,1);
 });
 check('Submission bounds, trimming and explicit consent',()=>{assert.deepEqual(plain(u.validateSubmission({...valid,text:'  '+valid.text+' ',address:' '+valid.address+' '})),{data:{text:valid.text,address:valid.address,district:''}});for(const [field,value,error]of [['text','short','errorText'],['text','x'.repeat(4001),'errorText'],['address','aa','errorAddress'],['address','x'.repeat(201),'errorAddress'],['district','x'.repeat(81),'errorDistrict'],['consent',false,'errorConsent']])assert.equal(u.validateSubmission({...valid,[field]:value}).error,error);});
 check('Tracking accepts full QP number or UUID, never links or malformed codes',()=>{for(const id of [rawId,number,number.toLowerCase()])assert.equal(u.validTracking(id,'a'.repeat(64)),true);for(const id of ['12345678','https://example.test/'+number,number+'?code=x'])assert.equal(u.validTracking(id,'a'.repeat(64)),false);for(const code of ['a'.repeat(63),'z'.repeat(64),'a'.repeat(65)])assert.equal(u.validTracking(number,code),false);});
 check('Generated key uses 32 random bytes and the submission is immutable',()=>{let bytes=0;const payload=u.createSubmission(valid,{randomUUID:()=>rawId,getRandomValues(array){bytes=array.length;array.fill(255);return array;}});assert.equal(bytes,32);assert.equal(payload.access_code,'f'.repeat(64));assert.equal(payload.request_id,rawId);assert.ok(Object.isFrozen(payload));assert.throws(()=>u.createSubmission(valid,{}),/errorSecure/);});
 check('Receipt contains number and private key, with a clean portal URL',()=>{for(const lang of ['ru','kk','en']){const receipt=u.receiptText({request_id:rawId,request_number:number,access_code:'a'.repeat(64),portal:'https://qala.example/resident/?code=unsafe#track',text:'PRIVATE DESCRIPTION'},lang);assert.ok(receipt.includes(number));assert.ok(receipt.includes('a'.repeat(64)));assert.ok(receipt.includes('https://qala.example/resident/'));assert.ok(!receipt.includes('?')&&!receipt.includes('#')&&!receipt.includes('PRIVATE DESCRIPTION'));assert.ok(!receipt.includes(rawId));}});
 check('Dates remain readable when browser locale data is absent',()=>{vm.runInContext("Intl=undefined; Date.prototype.toLocaleString=function(){throw Error('Locale unavailable')}",helpersContext);const value='2026-10-30T19:22:00';assert.equal(u.formatPortalDate(value,'kk'),'30.10.2026 19:22');assert.equal(u.formatPortalDate(value,'ru'),'30 окт. 2026, 19:22');assert.equal(u.formatPortalDate(value,'en'),'30 Oct 2026, 19:22');assert.equal(u.formatPortalDate('2026-01-02T03:04:00','kk'),'02.01.2026 03:04');assert.equal(u.formatPortalDate('not-a-date','kk'),'—');assert.equal(u.formatPortalDate(null,'kk'),'—');});
 check('Untrusted response content is HTML escaped',()=>assert.equal(u.esc('<script a="x">&\'</script>'),'&lt;script a=&quot;x&quot;&gt;&amp;&#39;&lt;/script&gt;'));
 await asyncCheck('Draft survives language changes and only preferences persist',async()=>{const s=setup();s.fill();s.change('rp-language','kk');assert.ok(s.element.innerHTML.includes(valid.text));assert.ok(s.element.innerHTML.includes(valid.address));assert.match(s.element.innerHTML,/name="consent" required checked/);assert.equal(s.document.documentElement.lang,'kk');s.action('theme');const preferences=JSON.parse(s.storage.get('qala-pulse-preferences-v3'));assert.deepEqual(preferences,{lang:'kk',dark:true,role:'admin',city:'Павлодар'});assert.ok(!s.writes.some(write=>write.value.includes(valid.text)));});
 await asyncCheck('Failed submit retries identical credentials and payload; receipt survives translation',async()=>{const s=setup();s.fill();s.submit('rp-submit-form');assert.equal(s.calls.length,1);assert.equal(s.guard(),true);assert.equal(s.link('home'),true);assert.match(s.element.innerHTML,/readonly/);const first=s.calls[0];const payload=JSON.parse(first.options.body);assert.equal(first.options.credentials,'omit');assert.equal(first.options.referrerPolicy,'no-referrer');assert.equal(first.options.cache,'no-store');s.change('rp-language','kk');s.input('rp-submit-form','text','Changed while request is frozen');first.reject(Error('Disconnected'));await flush();assert.ok(!s.element.innerHTML.includes('rp-receipt-code'));s.submit('rp-submit-form');assert.equal(s.calls.length,2);assert.equal(s.calls[1].options.body,first.options.body);assert.equal(s.cryptoCalls(),1);s.calls[1].resolve(response());await flush();assert.ok(s.element.innerHTML.includes(payload.access_code));assert.ok(s.element.innerHTML.includes(number));assert.equal(s.guard(),true);assert.equal(s.link('home'),true);s.change('rp-language','en');assert.ok(s.element.innerHTML.includes(payload.access_code));assert.ok(s.element.innerHTML.includes(number));s.action('new-request');assert.ok(s.element.innerHTML.includes('rp-receipt-code'));s.action('copy-id');await flush();assert.deepEqual(s.copies,[number]);s.action('download-receipt');const receipt=await s.blobs[0].text();assert.ok(receipt.includes(payload.access_code));assert.ok(receipt.includes('https://qala.example/resident/'));assert.equal(s.downloads[0].href,'blob:receipt');s.change('rp-receipt-kept',true);assert.equal(s.guard(),false);assert.equal(s.link('home'),false);s.action('receipt-track');assert.ok(!s.element.innerHTML.includes('rp-receipt-code'));assert.ok(s.element.innerHTML.includes(number));assert.ok(s.element.innerHTML.includes('type="password"'));for(const write of s.writes)assert.ok(!write.value.includes(payload.access_code)&&!write.value.includes(rawId)&&!write.value.includes(valid.text));s.action('forget');assert.ok(!s.element.innerHTML.includes(payload.access_code));assert.ok(!s.element.innerHTML.includes('rp-tracking-card'));});
 await asyncCheck('Lost submit reply can be recovered with the same private key',async()=>{const s=setup();s.fill();s.submit('rp-submit-form');const payload=JSON.parse(s.calls[0].options.body);s.calls[0].reject(Error('Lost reply'));await flush();s.action('check-pending');assert.equal(s.calls[1].url,'/api/resident/track');assert.deepEqual(JSON.parse(s.calls[1].options.body),{request_id:rawId,access_code:payload.access_code});s.calls[1].resolve(response(200));await flush();assert.ok(s.element.innerHTML.includes('rp-receipt-code'));assert.equal(s.cryptoCalls(),1);});
 await asyncCheck('Malformed success cannot discard a pending private key',async()=>{const s=setup();s.fill();s.submit('rp-submit-form');const body=s.calls[0].options.body;s.calls[0].resolve(response(201,{request_id:'wrong-id'}));await flush();assert.ok(!s.element.innerHTML.includes('rp-receipt-code'));assert.equal(s.guard(),true);s.submit('rp-submit-form');assert.equal(s.calls[1].options.body,body);s.calls[1].resolve(response(503,{code:'DB_UNAVAILABLE'}));await flush();assert.ok(!s.element.innerHTML.includes('Private server detail'));});
 await asyncCheck('Tracking is manual by default; visible-page polling is opt-in',async()=>{const s=setup({hash:'#track'});assert.ok(s.element.innerHTML.includes('rp-track-form'));assert.equal(s.calls.length,0);s.input('rp-track-form','request_id',number);s.input('rp-track-form','access_code','a'.repeat(64));s.submit('rp-track-form');s.calls[0].resolve(response(200,{status:'in_progress',public_response:'<img src=x onerror=alert(1)> Team update'}));await flush();assert.ok(s.element.innerHTML.includes('&lt;img src=x onerror=alert(1)&gt;'));assert.ok(s.element.innerHTML.includes('aria-current="step"'));assert.equal(s.intervals[0].delay,30000);s.intervals[0].fn();assert.equal(s.calls.length,1);s.change('rp-auto',true);s.document.visibilityState='hidden';s.intervals[0].fn();assert.equal(s.calls.length,1);s.document.visibilityState='visible';s.intervals[0].fn();assert.equal(s.calls.length,2);s.calls[1].resolve(response(403));await flush();assert.ok(!s.element.innerHTML.includes('rp-tracking-card'));assert.ok(!s.element.innerHTML.includes('Private server detail'));s.intervals[0].fn();assert.equal(s.calls.length,2);});
 console.log(`${checks} resident portal checks passed.`);
}
main().catch(error=>{console.error(error);process.exitCode=1;});
