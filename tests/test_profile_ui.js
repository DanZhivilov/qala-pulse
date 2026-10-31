'use strict';
// Profile privacy, image processing and asynchronous editor regressions.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'../dist',name),'utf8');
const source=read('profile.js'),plain=value=>JSON.parse(JSON.stringify(value));
const jpeg='data:image/jpeg;base64,'+Buffer.from([255,216,255,217]).toString('base64');
const base={display_name:'Test profile',phone:'',avatar_data_url:'',_revision:0};
const context=vm.createContext({AbortController,setTimeout,clearTimeout,console,btoa});vm.runInContext(source,context);const P=context.QalaProfile;
const tests=[];const check=(name,run)=>tests.push({name,run});
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return{promise,resolve,reject}};
const storage=()=>{const map=new Map();return{map,getItem:key=>map.get(key)||null,setItem:(key,value)=>map.set(key,value)}};
function element(value=''){
 const listeners=new Map();return {value,files:[],disabled:false,hidden:true,textContent:'',innerHTML:'',attributes:{},classList:{toggle(){}},
 addEventListener(name,fn){listeners.set(name,fn)},removeEventListener(name,fn){if(listeners.get(name)===fn)listeners.delete(name)},
 emit(name){return listeners.get(name)?.({preventDefault(){}})},setAttribute(name,value){this.attributes[name]=value}};
}
function editor({save=async values=>({...values,_revision:1}),makeThumbnail=async()=>jpeg}={}){
 const fields={display_name:element(base.display_name),phone:element(),avatar_file:element()};
 const status=element(),preview=element(),saveButton=element(),refreshButton=element(),removeButton=element(),form=element();
 const nodes={'[data-profile-status]':status,'[data-profile-preview]':preview,'[data-profile-save]':saveButton,'[data-profile-refresh]':refreshButton,'[data-profile-remove]':removeButton};
 form.querySelector=selector=>selector.startsWith('[name=')?fields[selector.slice(6,-1)]:nodes[selector];
 form.querySelectorAll=()=>[...Object.values(fields),saveButton,refreshButton,removeButton];
 let active=true,lang='ru';const saved=[],expired=[];
 const controller=P.bindEditor({form,profile:{...base},isCurrent:()=>active,save,onSaved:value=>saved.push(value),onSessionExpired:()=>expired.push(true),translate:value=>lang+':'+value,previewHTML:value=>JSON.stringify(value),makeThumbnail});
 return {form,fields,status,preview,saveButton,refreshButton,removeButton,controller,saved,expired,setActive:value=>active=value,setLang:value=>lang=value};
}
check('Profile validation is separate from account credentials and permissions',()=>{
 const result=P.validate({...base,display_name:'  New display name  ',phone:'+7 (700) 000-00-00',username:'replacement',role:'admin',enabled:false,user_id:'other'});
 assert.deepEqual(plain(result),{display_name:'New display name',phone:'+77000000000',avatar_data_url:''});
 for(const display_name of ['', ' '.repeat(5),'a'.repeat(101),'name\nsecond'])assert.throws(()=>P.validate({...base,display_name}),/1.*100/);
 for(const phone of ['77000000000','+1234567','+0 12345678','+1234567890123456','+7phone700','+7<svg>'])assert.throws(()=>P.validate({...base,phone}),/Телефон/);
 assert.equal(P.phoneValue('  '),'');assert.equal(P.phoneValue('+12 345 678'),'+12345678');
});
check('Only small inline JPEG or PNG can be rendered as an avatar',()=>{
 assert.equal(P.safeAvatar(jpeg),jpeg);
 for(const value of ['https://example.test/photo.png','data:image/svg+xml;base64,PHN2Zz4=','javascript:alert(1)','data:text/html;base64,YWJjZA==','data:image/jpeg;base64,broken!','data:image/jpeg;base64,'+Buffer.alloc(P.MAX_AVATAR+1).toString('base64')])assert.equal(P.safeAvatar(value),'');
 assert.equal(P.dataBytes(jpeg),4);
});
check('Demo profiles persist by user ID and mode without modifying identities',()=>{
 const store=storage(),user={id:'demo-admin',name:'Original account name',username:'admin',role:'admin'};
 const before=JSON.stringify(user);const result=P.saveDemo(store,'hosted-demo',user,{...base,phone:'+77000000000',avatar_data_url:jpeg});
 assert.equal(result._revision,1);assert.equal(JSON.stringify(user),before);
 assert.deepEqual(plain(P.readDemo(store,'hosted-demo',user)),plain(result));
 assert.equal(P.readDemo(store,'local-demo',user).display_name,user.name);
 assert.equal(P.readDemo(store,'hosted-demo',{id:'demo-viewer',name:'Viewer'}).phone,'');
 assert.throws(()=>P.saveDemo(store,'hosted-demo',user,base),error=>error.status===409);
 assert.throws(()=>P.saveDemo({getItem:()=>null,setItem(){throw Error('quota')}},'local-demo',user,base),/браузере/);
});
check('File admission checks actual raster signatures, not just MIME names',async()=>{
 const validHeader=new Uint8Array([137,80,78,71,13,10,26,10]);
 assert.equal(P.fileType(validHeader),'image/png');assert.equal(P.fileType(new Uint8Array([255,216,255])),'image/jpeg');
 assert.equal(P.fileType(new Uint8Array(Buffer.from('RIFF0000WEBP'))),'image/webp');
 for(const file of [{type:'image/svg+xml',size:100},{type:'image/png',size:P.MAX_FILE+1},{type:'image/png',size:0},{type:'image/png',size:20,slice:()=>({arrayBuffer:async()=>Buffer.from('<svg>evil</svg>')})}])await assert.rejects(P.thumbnail(file),/JPEG, PNG/);
});
check('Photo conversion crops to 160px JPEG from a CSP-safe data URL',async()=>{
 const calls=[],revoked=[];class ImageMock{naturalWidth=800;naturalHeight=400;set src(value){calls.push(['image',value]);this.onload()}}
 const canvas={width:0,height:0,getContext:()=>({fillRect:(...args)=>calls.push(['background',...args]),drawImage:(...args)=>calls.push(['draw',...args.slice(1)])}),toDataURL:(mime,quality)=>{calls.push(['encode',mime,quality]);return jpeg}};
 const env={Image:ImageMock,URL:{createObjectURL:()=> 'blob:private-upload',revokeObjectURL:url=>revoked.push(url)},document:{createElement:tag=>{assert.equal(tag,'canvas');return canvas}}};
 const file={type:'image/jpeg',size:100,slice:()=>({arrayBuffer:async()=>new Uint8Array([255,216,255]).buffer})};
 const output=await P.thumbnail(file,env);assert.equal(output,jpeg);assert.equal(canvas.width,160);assert.equal(canvas.height,160);
 assert.deepEqual(calls.find(call=>call[0]==='draw'),['draw',200,0,400,400,0,0,160,160]);assert.equal(calls.find(call=>call[0]==='encode')[1],'image/jpeg');assert.ok(calls.find(call=>call[0]==='image')[1].startsWith('data:image/jpeg;base64,'),'no blob: URL, which the CSP blocks');assert.deepEqual(revoked,[]);
 class FailedImage{set src(value){this.onerror()}}await assert.rejects(P.thumbnail(file,{...env,Image:FailedImage}),/прочитать/);
});
check('API uses same-origin credentials, no caching and a strict self endpoint',async()=>{
 const calls=[];const result=await P.api('PATCH',{...base,_revision:2,_owner_id:'user-a'},async(url,options)=>{calls.push({url,options});return{ok:true,status:200,json:async()=>({profile:{...base,_revision:3,_owner_id:'user-a'}})}},'user-a');
 assert.equal(result._revision,3);assert.equal(calls[0].url,'/api/profile');assert.equal(calls[0].options.method,'PATCH');assert.equal(calls[0].options.credentials,'same-origin');assert.equal(calls[0].options.cache,'no-store');
 assert.deepEqual(JSON.parse(calls[0].options.body),{...base,_revision:2,_owner_id:'user-a'});
 await assert.rejects(P.api('GET',undefined,async()=>({ok:false,status:403,json:async()=>({error:'SECRET PHONE +77000000000'})})),error=>!error.message.includes('SECRET')&&!error.message.includes('+770'));
 await assert.rejects(P.api('GET',undefined,async()=>({ok:false,status:401,json:async()=>({error:'Unauthorized'})})),error=>error.status===401);
});
check('Session changes reject foreign GET and PATCH results before returning profile data',async()=>{
 const foreign={...base,display_name:'OTHER USER PRIVATE NAME',phone:'+77000000000',_owner_id:'user-b'};
 for(const method of ['GET','PATCH'])await assert.rejects(P.api(method,method==='PATCH'?{...base,_owner_id:'user-a'}:undefined,async()=>({ok:true,status:200,json:async()=>({profile:foreign})}),'user-a'),error=>error.code==='PROFILE_OWNER_CHANGED'&&error.status===409&&!error.message.includes(foreign.phone)&&!error.message.includes(foreign.display_name));
 await assert.rejects(P.api('PATCH',{...base,_owner_id:'user-a'},async()=>({ok:false,status:409,json:async()=>({code:'PROFILE_OWNER_CHANGED',error:'Session changed'})}),'user-a'),error=>error.code==='PROFILE_OWNER_CHANGED'&&/Учётная запись/.test(error.message));
});
check('Hung API requests stop after a bounded timeout with a recoverable message',async()=>{
 let timer,wait;const timed=vm.createContext({AbortController,setTimeout(fn,ms){timer=fn;wait=ms;return 1},clearTimeout(){}});vm.runInContext(source,timed);
 const promise=timed.QalaProfile.api('PATCH',base,(_url,{signal})=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted')))));
 assert.equal(wait,20000);timer();await assert.rejects(promise,/повторно/);
});
check('Validation keeps drafts, prevents duplicate saves and posts only the current revision',async()=>{
 const pending=deferred(),calls=[];const e=editor({save:values=>{calls.push(values);return pending.promise}});
 e.fields.phone.value='invalid';await e.form.emit('submit');assert.equal(calls.length,0);assert.match(e.status.textContent,/Телефон/);
 e.fields.phone.value='+7 700 000 00 00';e.fields.display_name.value='Draft nickname';const task=e.form.emit('submit');await e.form.emit('submit');assert.equal(calls.length,1);assert.equal(calls[0].phone,'+77000000000');assert.equal(calls[0]._revision,0);assert.equal(e.saveButton.disabled,true);
 e.setLang('kk');e.controller.refreshLanguage();assert.equal(e.fields.display_name.value,'Draft nickname');assert.equal(e.fields.phone.value,'+7 700 000 00 00');assert.match(e.status.textContent,/^kk:/);
 pending.resolve({...calls[0],_revision:1});await task;assert.equal(e.saved.length,1);assert.equal(e.saveButton.disabled,false);
});
check('Closing the editor or changing users ignores late save and image results',async()=>{
 for(const close of ['dispose','change-user']){const pending=deferred(),e=editor({save:()=>pending.promise});const task=e.form.emit('submit');if(close==='dispose')e.controller.dispose();else e.setActive(false);pending.resolve({...base,_revision:1});await task;assert.equal(e.saved.length,0,close);}
 const picture=deferred(),e=editor({makeThumbnail:()=>picture.promise});e.fields.avatar_file.files=[{}];const task=e.fields.avatar_file.emit('change');e.controller.dispose();picture.resolve(jpeg);await task;assert.equal(e.preview.innerHTML,'');assert.equal(e.saved.length,0);
});
check('Conflict preserves the edited values and requires an explicit profile reload',async()=>{
 const e=editor({save:async()=>{const error=Error('Профиль изменён. Обновите данные');error.status=409;throw error}});e.fields.display_name.value='Unsaved nickname';await e.form.emit('submit');assert.equal(e.fields.display_name.value,'Unsaved nickname');assert.equal(e.refreshButton.hidden,false);assert.equal(e.saved.length,0);assert.equal(e.saveButton.disabled,false);
});
check('A changed signed-in account offers a full page reload without saving into the stale UI',async()=>{
 const e=editor({save:async()=>{const error=Error('Учётная запись изменилась. Откройте профиль заново');error.status=409;error.code='PROFILE_OWNER_CHANGED';throw error}});e.fields.display_name.value='Unsaved owner A';await e.form.emit('submit');assert.equal(e.saved.length,0);assert.equal(e.refreshButton.attributes['data-action'],'profile-reload');assert.match(e.refreshButton.textContent,/Обновить страницу/);assert.equal(e.fields.display_name.value,'Unsaved owner A');e.setLang('en');e.controller.refreshLanguage();assert.match(e.refreshButton.textContent,/^en:/);
});
check('Photo selection, removal and cancellation remain drafts until Save',async()=>{
 const calls=[],e=editor({save:async values=>{calls.push(values);return {...values,_revision:1}}});e.fields.avatar_file.files=[{}];await e.fields.avatar_file.emit('change');assert.ok(e.preview.innerHTML.includes(jpeg));assert.equal(calls.length,0);e.removeButton.emit('click');assert.ok(!e.preview.innerHTML.includes(jpeg));await e.form.emit('submit');assert.equal(calls[0].avatar_data_url,'');
 const expired=editor({save:async()=>{const error=Error('expired');error.status=401;throw error}});await expired.form.emit('submit');assert.equal(expired.expired.length,1);assert.equal(expired.saved.length,0);
});
check('App profiles do not change demo roles, citizen ownership or account identity',async()=>{
 const store=storage(),window={},document={body:{querySelectorAll:()=>[],style:{}},documentElement:{},querySelector:()=>null,addEventListener(){},querySelectorAll:()=>[],createTreeWalker:()=>({nextNode:()=>null})};window.addEventListener=()=>{};
 const foreign={...base,display_name:'OTHER USER PRIVATE NAME',phone:'+77000000000',_owner_id:'user-b'};
 const c=vm.createContext({window,document,location:{hash:''},NodeFilter:{SHOW_TEXT:4},URL,Intl,console,localStorage:store,AbortController,setTimeout,clearTimeout,fetch:async()=>({ok:true,status:200,json:async()=>({profile:foreign})})});
 for(const file of ['i18n.js','workflow.js','guides.js','profile.js'])vm.runInContext(read(file),c);window.QalaProfile=c.QalaProfile;
 let app=read('app.js');const boot=app.lastIndexOf('UI.apply(document.body);start()');assert.ok(boot>0);app=app.slice(0,boot)+'window.qa={state,preferences,demoIdentity,isCitizen,currentProfile,profileName,profileAvatarButton,profileForm,accountModal,editProfileModal,applyUI};modal=(title,body,footer)=>{window.dialog={title,body,footer};};})();';vm.runInContext(app,c);
 const q=window.qa;q.state.data={departments:[{id:'utilities'}],user:{id:'demo-admin',name:'Original',username:'admin',role:'admin'}};
 const identity=JSON.stringify(q.state.data.user);window.QalaProfile.saveDemo(store,'local-demo',q.state.data.user,{...base,display_name:'My nickname',phone:'+77000000000'});assert.equal(q.profileName(),'My nickname');assert.equal(JSON.stringify(q.state.data.user),identity);
 q.state.data.user=q.demoIdentity('citizen');const citizenId=q.state.data.user.id;window.QalaProfile.saveDemo(store,'local-demo',q.state.data.user,{...base,display_name:'Resident nickname'});window.QalaI18n.set('kk');assert.equal(q.profileName(),'Resident nickname');assert.equal(q.isCitizen(),true);assert.equal(q.state.data.user.id,citizenId);
 q.state.data.user=q.demoIdentity('viewer');assert.notEqual(q.profileName(),'Resident nickname');q.state.data.user=q.demoIdentity('citizen');assert.equal(q.profileName(),'Resident nickname');
 assert.match(q.profileAvatarButton(),/<button type="button"/);assert.match(q.profileAvatarButton(),/data-action="account"/);assert.match(q.profileAvatarButton(),/aria-label="Настройки профиля"/);
 const form=q.profileForm({...base,display_name:'<img src=x onerror=alert(1)>',phone:'+77000000000'});assert.match(form,/&lt;img/);assert.doesNotMatch(form,/<img src=x/);
 for(const lang of ['kk','en'])for(const entry of ['Редактировать профиль','Фотография профиля','Имя в интерфейсе','Сохранить профиль','Телефон: укажите международный номер с + и 8–15 цифрами'])assert.notEqual(window.QalaI18n.text(entry,lang),entry);
 assert.ok(read('index.html').includes('/profile.js?v=19'));
 q.state.api=true;q.state.data.user={id:'user-a',name:'Account A',username:'a',role:'admin'};q.state.data.profile=foreign;assert.equal(q.currentProfile().phone,'');assert.equal(q.profileName(),'Account A');
 const ownProfile={...base,display_name:'Owner A nickname',_owner_id:'user-a'};q.state.data.profile=ownProfile;await q.editProfileModal();assert.equal(q.state.data.profile,ownProfile);assert.ok(!JSON.stringify(window.dialog).includes(foreign.display_name));assert.ok(!JSON.stringify(window.dialog).includes(foreign.phone));assert.match(window.dialog.footer,/data-action="profile-reload"/);
 q.state.data.data_kind='public_news';
 const hint='Телефон — контактная запись. Номер не подтверждается и не используется для входа или связи с обращениями из онлайн-приёмной';
 for(const lang of ['ru','kk','en']){window.QalaI18n.set(lang);const node={nodeValue:hint,parentElement:{closest:selectors=>selectors.split(',').includes('.profile-form')?{}:null}},root={querySelectorAll:()=>[]};document.createTreeWalker=target=>{let used=false;return{nextNode:()=>target===root&&!used?(used=true,node):null}};q.applyUI(root);assert.equal(node.nodeValue,window.QalaI18n.text(hint,lang),'Profile hint keeps the meaning of resident requests in '+lang);assert.ok(!/публикац|жарияланым|publication/i.test(node.nodeValue));}
});
(async()=>{for(const {name,run}of tests){await run();console.log('PASS '+name)}console.log(`${tests.length} profile UI checks passed.`)})().catch(error=>{console.error(error);process.exitCode=1});
