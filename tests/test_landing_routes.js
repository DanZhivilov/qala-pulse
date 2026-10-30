'use strict';
// Legacy deep links, route mode separation and authored asset preservation.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const {spawnSync}=require('node:child_process');
const project=path.resolve(__dirname,'..');
const router=fs.readFileSync(path.join(project,'dist/landing-router.js'),'utf8');
const legacyPages=['overview','items','problems','departments','analytics','chat','sources','residents','admin'];
const tests=[];function check(name,run){tests.push({name,run});}

function routeBrowser({pathname='/',search='',hash=''}={}){
 const replacements=[],listeners={};
 const location={pathname,search,hash,replace(value){replacements.push(value);}};
 const window={location,addEventListener(name,listener){(listeners[name]??=[]).push(listener);}};
 vm.runInNewContext(router,{window},{filename:'landing-router.js'});
 return{location,replacements,changeHash(value){location.hash=value;for(const listener of listeners.hashchange||[])listener();}};
}
function handler(relativePath,documents){
 const source=fs.readFileSync(path.join(project,relativePath),'utf8').replace(/^import .+;\r?\n/gm,'').replace(/export const /g,'const ').replace(/export function /g,'function ');
 return vm.runInNewContext(source+'\nGET;',{Response,...documents},{filename:relativePath});
}

check('All legacy dashboard hashes keep their destination and query on the new demo path',()=>{
 for(const pathname of ['/','/index.html'])for(const page of legacyPages){
  const browser=routeBrowser({pathname,hash:'#'+page,search:'?lang=kk&view=map'});
  assert.deepEqual(browser.replacements,['/demo/?lang=kk&view=map#'+page]);
 }
});
check('Landing anchors and unrecognised hashes stay on the landing page',()=>{
 for(const hash of ['','#top','#categories','#city','#how','#faq','#missing','#__proto__','#toString','#ITEMS','#items/other','#overview%20'])assert.deepEqual(routeBrowser({hash}).replacements,[],hash);
});
check('Old links clicked after loading the landing page also redirect without claiming new anchors',()=>{
 const browser=routeBrowser({hash:'#faq',search:'?lang=en'});
 browser.changeHash('#city');assert.deepEqual(browser.replacements,[]);
 browser.changeHash('#items');assert.deepEqual(browser.replacements,['/demo/?lang=en#items']);
 browser.changeHash('#categories');assert.equal(browser.replacements.length,1);
});
check('The compatibility router cannot redirect workspace, portal or demo pages into a loop',()=>{
 for(const pathname of ['/demo/','/demo','/workspace/','/workspace','/resident/','/resident','/landing.html'])for(const page of legacyPages){
  const browser=routeBrowser({pathname,hash:'#'+page});browser.changeHash('#overview');assert.deepEqual(browser.replacements,[],pathname);
 }
});
check('Cloud root, demo, workspace and resident routes keep distinct documents and mode flags',async()=>{
 const documents={documentHtml:'<!doctype html><html><head><title>PANEL</title></head><body>dashboard<script src="/app.js" defer></script></body></html>',landingHtml:'<!doctype html><html><head><title>LANDING</title></head><body>landing</body></html>',residentHtml:'<!doctype html><html><head><title>RESIDENT</title></head><body>resident</body></html>'};
 const home=handler('app/route.ts',documents)(),demo=handler('app/demo/route.ts',documents)(),workspace=handler('app/workspace/route.ts',documents)(),resident=handler('app/resident/route.ts',documents)();
 assert.equal(await home.text(),documents.landingHtml);
 assert.equal(await demo.text(),documents.documentHtml.replace('</head>','<script>window.__QALA_PUBLIC_DEMO__=true</script></head>'));
 assert.equal(await workspace.text(),documents.documentHtml.replace('</head>','<script>window.__QALA_SHARED__=true</script></head>'));
 assert.equal(await resident.text(),documents.residentHtml);
 for(const response of [home,demo,workspace,resident]){assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/text\/html/);assert.equal(response.headers.get('cache-control'),'no-store');}
 assert.equal(resident.headers.get('referrer-policy'),'no-referrer');assert.match(resident.headers.get('content-security-policy'),/script-src 'self'/);
});
check('The local canonical dashboard keeps absolute assets and does not force cloud authentication modes',()=>{
 const html=fs.readFileSync(path.join(project,'dist/index.html'),'utf8');
 assert.match(html,/<div id="app">/);assert.match(html,/src="\/app\.js(?:\?[^\"]*)?"/);
 assert.doesNotMatch(html,/__QALA_SHARED__|__QALA_PUBLIC_DEMO__|landing-router\.js/);
 for(const match of html.matchAll(/(?:src|href)="([^"]+)"/g))assert.ok(match[1].startsWith('/'),'Dashboard asset depends on its route: '+match[1]);
});
check('Cloud preparation generates separate documents and preserves fonts, licenses and scripts through restoration',()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'qala-landing-routes-'));
 try{
  fs.mkdirSync(path.join(temp,'dist'));
  const authored={
   'index.html':'<!doctype html><html><head></head><body>Панель</body></html>',
   'resident.html':'<!doctype html><html><head></head><body>Resident portal</body></html>',
   'landing.html':'<!doctype html><html><head><script src="/landing-router.js"></script></head><body>Қала "landing"</body></html>',
   'landing-router.js':router,'landing.css':'body { color: #008080; }',
   'font.woff2':Buffer.from([0,255,17,25,48]),'font.ttf':Buffer.from([0,1,0,0,0,255]),'FONT-LICENSE.txt':'Font license preserved verbatim\n'
  };
  for(const [name,content]of Object.entries(authored))fs.writeFileSync(path.join(temp,'dist',name),content);
  fs.writeFileSync(path.join(temp,'dist','ignored.bin'),'not an authored web asset');
  const prepare=spawnSync(process.execPath,[path.join(project,'scripts/prepare-cloud.mjs')],{cwd:temp,encoding:'utf8'});assert.equal(prepare.status,0,prepare.stderr);
  for(const [filename,symbol,original]of [['document.ts','documentHtml','index.html'],['resident-document.ts','residentHtml','resident.html'],['landing-document.ts','landingHtml','landing.html']]){
   const generated=fs.readFileSync(path.join(temp,'cloud',filename),'utf8').replace('export const ','const ');
   assert.equal(vm.runInNewContext(generated+'\n'+symbol+';'),authored[original]);
  }
  assert.equal(fs.existsSync(path.join(temp,'public','index.html')),false,'The canonical dashboard must not shadow the root route');
  assert.equal(fs.existsSync(path.join(temp,'public','ignored.bin')),false);
  for(const [name,content]of Object.entries(authored)){
   assert.deepEqual(fs.readFileSync(path.join(temp,'.sites-runtime/authored-dist',name)),Buffer.from(content));
   if(name!=='index.html')assert.deepEqual(fs.readFileSync(path.join(temp,'public',name)),Buffer.from(content));
   fs.unlinkSync(path.join(temp,'dist',name));
  }
  fs.mkdirSync(path.join(temp,'dist','server'));fs.writeFileSync(path.join(temp,'dist','server','worker.js'),'generated-worker');
  const restore=spawnSync(process.execPath,[path.join(project,'scripts/restore-ui.mjs')],{cwd:temp,encoding:'utf8'});assert.equal(restore.status,0,restore.stderr);
  for(const [name,content]of Object.entries(authored))assert.deepEqual(fs.readFileSync(path.join(temp,'dist',name)),Buffer.from(content),name);
  assert.equal(fs.readFileSync(path.join(temp,'dist/server/worker.js'),'utf8'),'generated-worker');
  assert.ok(fs.readFileSync(path.join(project,'.gitignore'),'utf8').split(/\r?\n/).includes('cloud/landing-document.ts'));
 }finally{
  const relative=path.relative(fs.realpathSync(os.tmpdir()),fs.realpathSync(temp));
  assert.ok(relative&&!relative.startsWith('..')&&!path.isAbsolute(relative)&&path.basename(temp).startsWith('qala-landing-routes-'),'Refusing cleanup outside the allocated test directory');
  fs.rmSync(temp,{recursive:true,force:true});
 }
});

(async()=>{for(const {name,run}of tests){await run();console.log('PASS '+name);}console.log(`\n${tests.length} landing route and build checks passed.`);})().catch(error=>{console.error(error);process.exitCode=1;});
