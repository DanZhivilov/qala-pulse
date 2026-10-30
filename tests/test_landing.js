'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,'../dist',file),'utf8');
const html=read('landing.html'),script=read('landing.js'),css=read('landing.css');
const context=vm.createContext({URL,AbortController,setTimeout,clearTimeout});vm.runInContext(script,context);const L=context.QalaLanding;
const keys=[...html.matchAll(/data-lp(?:-label)?="([^"]+)"/g)].map(match=>match[1]);
const tests=[];function check(name,run){tests.push({name,run})}
function attributes(source){return Object.fromEntries([...source.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)].map(match=>[match[1],match[2]??'']))}
function setup({preferences={lang:'ru',role:'analyst',dark:true,filters:{period:'14'}},blockedStorage=false,fetcher=async()=>({ok:true,json:async()=>({enabled:false,bot_url:null})})}={}){
 const nodes=[],events={},media={},writes=[];let focused=null;
 function node(tag,attrs={}){const classes=new Set((attrs.class||'').split(' ').filter(Boolean));const object={tag,attributes:{...attrs},dataset:{},hidden:Object.hasOwn(attrs,'hidden'),textContent:'',open:Object.hasOwn(attrs,'open'),id:attrs.id||'',classList:{add:name=>classes.add(name),remove:name=>classes.delete(name),contains:name=>classes.has(name),toggle(name,on){if(on===undefined)on=!classes.has(name);if(on)classes.add(name);else classes.delete(name);return on}},setAttribute(name,value){this.attributes[name]=String(value)},removeAttribute(name){delete this.attributes[name]},focus(){focused=this},scrollIntoView(options){this.scrolled=options},closest(selector){if(selector==='[data-lp-lang]'&&this.dataset.lpLang)return this;if(selector==='[data-lp-filter]'&&this.dataset.lpFilter)return this;if(selector==='[data-map-point]'&&this.dataset.mapPoint)return this;if(selector==='.lp-menu-button'&&classes.has('lp-menu-button'))return this;if(selector==='#landing-nav a'&&this.navLink)return this;return null;}};for(const [key,value]of Object.entries(attrs))if(key.startsWith('data-'))object.dataset[key.slice(5).replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase())]=value;return object;}
 for(const match of html.matchAll(/<([a-z][\w-]*)\b([^>]*)>/gi))nodes.push(node(match[1],attributes(match[2])));
 function select(selector){if(selector.startsWith('.'))return nodes.filter(el=>el.classList.contains(selector.slice(1)));if(selector.startsWith('#'))return nodes.filter(el=>el.id===selector.slice(1));if(selector==='meta[name="description"]')return nodes.filter(el=>el.tag==='meta'&&el.attributes.name==='description');const exact=selector.match(/^\[([\w-]+)="([^"]+)"\]$/);if(exact)return nodes.filter(el=>el.attributes[exact[1]]===exact[2]);const match=selector.match(/^\[([^\]]+)\]$/);if(match)return nodes.filter(el=>Object.hasOwn(el.attributes,match[1]));return [];}
 const nav=select('#landing-nav')[0],navLink=node('a',{href:'#categories'});navLink.navLink=true;nav.querySelector=()=>navLink;
 const document={documentElement:node('html'),title:'',querySelector:selector=>select(selector)[0]||null,querySelectorAll:select,getElementById:id=>nodes.find(el=>el.id===id)||null,addEventListener(type,fn){events[type]=fn}};
 const stored=new Map([['qala-pulse-preferences-v3',JSON.stringify(preferences)]]);
 const sandbox={document,URL,AbortController,setTimeout,clearTimeout,fetch:fetcher,matchMedia:query=>({matches:false,addEventListener(type,fn){media[query]=fn}})};
 if(blockedStorage)Object.defineProperty(sandbox,'localStorage',{get(){throw Error('Storage blocked')}});else sandbox.localStorage={getItem:key=>stored.get(key)||null,setItem(key,value){writes.push({key,value});stored.set(key,value)}};
 const runtime=vm.createContext(sandbox);vm.runInContext(script,runtime);
 return{document,nodes,events,media,stored,writes,nav,navLink,select,focused:()=>focused,click(el){let prevented=false;events.click({target:el,preventDefault(){prevented=true}});return prevented;}};
}
check('All landing text and accessible labels have RU, KK and EN translations',()=>{
 const base=Object.keys(L.translations.ru);assert.ok(base.length>100);for(const lang of ['ru','kk','en']){assert.deepEqual(Object.keys(L.translations[lang]),base);for(const key of keys)assert.ok(L.translations[lang][key]?.trim(),lang+':'+key);for(const key of ['pageTitle','pageDescription','menuClose','faqFutureQ','faqFutureA'])assert.ok(L.translations[lang][key]);}
});
check('The landing uses local assets and excludes mockup runtime scripts',()=>{
 assert.doesNotMatch(html+script,/support\.js|vendor\/react|text\/x-dc|<x-dc|googleapis|gstatic/);assert.doesNotMatch(script,/\bfetch\s*\(|XMLHttpRequest/);
 assert.ok(html.indexOf('/landing-router.js?v=18')<html.indexOf('/landing.js?v=18'));
 for(const asset of ['landing.css','landing.js','landing-city.svg','landing-map.svg','landing-icons.svg','landing-onest.ttf','landing-unbounded.ttf'])assert.ok(fs.existsSync(path.join(__dirname,'../dist',asset)),asset);
 assert.match(css,/html:lang\(kk\).*\.lp-display/);assert.match(css,/font-family:Onest,system-ui,sans-serif;font-weight:800/);
 for(const file of ['landing-city.svg','landing-map.svg','landing-icons.svg'])assert.doesNotMatch(read(file),/<script|onload=|https?:\/\/(?!www\.w3\.org)/i);
});
check('All links lead to implemented routes, valid anchors or the national emergency number',()=>{
 const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]));const categories=[];
 for(const match of html.matchAll(/<a\b[^>]*href="([^"]+)"/g)){const href=match[1];if(href.startsWith('#'))assert.ok(ids.has(href.slice(1)),href);else if(href.startsWith('/resident/?category='))categories.push(href.split('=')[1]);else assert.ok(['/resident/','/resident/#track','/workspace/','/demo/#overview','/demo/#problems','tel:112'].includes(href),href);assert.doesNotMatch(href,/access_code|private_code|token=/);}
 assert.deepEqual(categories,['heating','water','electricity','gas','elevator','waste','lighting','other']);
 assert.match(html,/data-lp="synthetic"/);assert.match(html,/data-lp="examplesNote"/);assert.match(html,/data-lp="finalScope"/);assert.doesNotMatch(html,/<(?:input|form)\b/);
});
check('Shared preferences survive language changes without affecting roles or filters',()=>{
 const s=setup();s.click(s.select('[data-lp-lang]').find(el=>el.dataset.lpLang==='kk'));
 assert.equal(s.document.documentElement.lang,'kk');assert.equal(s.document.title,L.translations.kk.pageTitle);
 const preferences=JSON.parse(s.stored.get('qala-pulse-preferences-v3'));assert.deepEqual(preferences,{lang:'kk',role:'analyst',dark:true,filters:{period:'14'}});
 assert.equal(s.writes.length,1);assert.equal(s.writes[0].key,'qala-pulse-preferences-v3');
 for(const el of s.select('[data-lp]'))assert.equal(el.textContent,L.translations.kk[el.dataset.lp]);
});
check('Unavailable or malformed storage still leaves a functional landing',()=>{
 const blocked=setup({blockedStorage:true});blocked.click(blocked.select('[data-lp-lang]').find(el=>el.dataset.lpLang==='en'));assert.equal(blocked.document.documentElement.lang,'en');
 assert.equal(L.readLanguage({getItem:()=>'{broken'}),'ru');assert.equal(L.readLanguage({getItem:()=>'{"lang":"unknown"}'}),'ru');
 let saved;L.saveLanguage({getItem:()=> 'null',setItem(_key,value){saved=value}},'en');assert.deepEqual(JSON.parse(saved),{lang:'en'});
});
check('Opening the demo map selects map view without changing language, role or filters',()=>{
 let value=JSON.stringify({lang:'kk',role:'citizen',problemsView:'cards',filters:{district:'Central'}});L.selectDemoMap({getItem:()=>value,setItem(_key,next){value=next}});assert.deepEqual(JSON.parse(value),{lang:'kk',role:'citizen',problemsView:'map',filters:{district:'Central'}});assert.match(html,/<a[^>]*href="\/demo\/#problems"[^>]*data-open-demo-map/);
});
check('Demo filter controls both the examples and matching map markers',()=>{
 const s=setup();for(const filter of ['water','heating','lighting','yard','all']){s.click(s.select('[data-lp-filter]').find(el=>el.dataset.lpFilter===filter));const expected=filter==='all'?4:1;assert.equal(s.select('[data-example]').filter(el=>!el.hidden).length,expected);assert.equal(s.select('[data-map-point]').filter(el=>!el.hidden).length,expected);assert.equal(s.select('[data-example-count]')[0].textContent,String(expected));assert.equal(s.select('[data-lp-filter]').filter(el=>el.attributes['aria-pressed']==='true').length,1);}
});
check('Language changes preserve filters, native FAQ state and example selection',()=>{
 const s=setup();const faq=s.nodes.filter(el=>el.tag==='details');faq[2].open=true;
 s.click(s.select('[data-lp-filter]').find(el=>el.dataset.lpFilter==='lighting'));const point=s.select('[data-map-point]').find(el=>el.dataset.mapPoint==='lighting');assert.equal(s.click(point),true);const example=s.document.getElementById('example-lighting');assert.equal(s.focused(),example);assert.equal(point.attributes['aria-current'],'true');
 s.click(s.select('[data-lp-lang]').find(el=>el.dataset.lpLang==='en'));assert.equal(faq[2].open,true);assert.equal(example.hidden,false);assert.equal(example.classList.contains('is-selected'),true);assert.equal(s.select('[data-example-count]')[0].textContent,'1');assert.equal(s.select('[data-lp-filter]').find(el=>el.dataset.lpFilter==='lighting').attributes['aria-pressed'],'true');
});
check('Mobile menu exposes its state, moves focus to links and closes with Escape',()=>{
 const s=setup(),menu=s.select('.lp-menu-button')[0];assert.equal(menu.hidden,false);s.click(menu);assert.equal(menu.attributes['aria-expanded'],'true');assert.equal(s.nav.classList.contains('is-open'),true);assert.equal(s.focused(),s.navLink);
 s.events.keydown({key:'Escape'});assert.equal(menu.attributes['aria-expanded'],'false');assert.equal(s.focused(),menu);s.click(menu);s.click(s.navLink);assert.equal(menu.attributes['aria-expanded'],'false');s.click(menu);s.media['(min-width: 1001px)']({matches:true});assert.equal(menu.attributes['aria-expanded'],'false');
});
check('Demo examples are fixed illustrations and planned integrations have no fake actions',()=>{
 assert.equal((html.match(/<details[ >]/g)||[]).length,7);assert.match(L.translations.ru.faqFutureA,/Telegram: не подключён/);assert.match(L.translations.ru.faqFutureA,/не подключён/);assert.match(L.translations.ru.faqFutureA,/платный провайдер/);
 for(const lang of ['ru','kk','en'])assert.ok(L.translations[lang].examplesNote.length>80);
 assert.doesNotMatch(html,/<(?:a|button)[^>]*>[^<]*(?:eGov|WhatsApp|SMS|Telegram)/i);assert.doesNotMatch(html,/12 480|94%|3 ч 40|\[номер\]|\[адрес/);
});
check('Telegram links accept only direct HTTPS t.me usernames without credentials or codes',()=>{
 assert.equal(L.telegramBotURL('https://t.me/example_test_bot'),'https://t.me/example_test_bot');
 for(const url of ['http://t.me/example_bot','https://evil.test/example_bot','https://t.me.evil.test/example_bot','https://t.me/example_bot?start=private_code','https://t.me/example_bot#secret','https://t.me/example_bot/extra','https://user:password@t.me/example_bot','javascript:alert(1)','https://t.me/a','https://t.me/+private_invite'])assert.equal(L.telegramBotURL(url),'',url);
});
check('Telegram is enabled only after a successful public status response',async()=>{
 let options;const live=await L.telegramStatus(async(url,request)=>{assert.equal(url,'/api/telegram/status');options=request;return{ok:true,json:async()=>({enabled:true,bot_url:'https://t.me/example_test_bot'})}});assert.equal(live,'https://t.me/example_test_bot');assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');assert.equal(options.method,'GET');assert.equal(options.body,undefined);
 for(const fetcher of [async()=>{throw Error('offline')},async()=>({ok:false}),async()=>({ok:true,json:async()=>{throw Error('bad JSON')}}),async()=>({ok:true,json:async()=>({enabled:false,bot_url:live})}),async()=>({ok:true,json:async()=>({enabled:'true',bot_url:live})}),async()=>({ok:true,json:async()=>({enabled:true,bot_url:'https://evil.test/bot'})})])assert.equal(await L.telegramStatus(fetcher),'');
});
check('Connected Telegram card and FAQ localize, while failed configuration shows no link',async()=>{
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 const s=setup({fetcher:async()=>({ok:true,json:async()=>({enabled:true,bot_url:'https://t.me/example_test_bot'})})});const link=s.select('[data-telegram-link]')[0];assert.equal(link.hidden,true);await flush();assert.equal(link.hidden,false);assert.equal(link.attributes.href,'https://t.me/example_test_bot');assert.equal(link.attributes.rel,'noopener noreferrer');assert.equal(s.select('[data-lp="faqFutureA"]')[0].textContent,L.translations.ru.faqFutureConnected);
 s.click(s.select('[data-lp-lang]').find(el=>el.dataset.lpLang==='kk'));assert.equal(link.hidden,false);assert.equal(s.select('[data-lp="faqFutureA"]')[0].textContent,L.translations.kk.faqFutureConnected);assert.equal(s.select('[data-lp="channelTelegram"]')[0].textContent,L.translations.kk.channelTelegram);
 const unavailable=setup({fetcher:async()=>{throw Error('offline')}});await flush();assert.equal(unavailable.select('[data-telegram-link]')[0].hidden,true);assert.equal(unavailable.select('[data-telegram-link]')[0].attributes.href,undefined);assert.equal(unavailable.select('[data-lp="faqFutureA"]')[0].textContent,L.translations.ru.faqFutureA);
});
(async()=>{for(const {name,run}of tests){await run();console.log('PASS '+name)}console.log(`${tests.length} landing checks passed.`)})().catch(error=>{console.error(error);process.exitCode=1});
