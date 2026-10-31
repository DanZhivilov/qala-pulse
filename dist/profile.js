'use strict';
(() => {
  const MAX_FILE=5*1024*1024,MAX_AVATAR=48*1024,THUMBNAIL=160;
  const messages={name:'Имя профиля: от 1 до 100 символов',phone:'Телефон: укажите международный номер с + и 8–15 цифрами',image:'Выберите фотографию JPEG, PNG или WebP размером до 5 МБ',decode:'Не удалось прочитать фотографию. Выберите другой файл',large:'Не удалось уменьшить фотографию до допустимого размера',conflict:'Профиль изменён. Обновите данные',owner:'Учётная запись изменилась. Откройте профиль заново',storage:'Не удалось сохранить профиль в браузере. Проверьте свободное место',load:'Не удалось загрузить профиль. Попробуйте ещё раз',save:'Не удалось подтвердить сохранение. Откройте профиль повторно и проверьте данные'};
  const knownErrors=new Set([...Object.values(messages),'Профиль содержит неподдерживаемые поля','Для сохранения нужна версия профиля','Фото профиля: только JPEG или PNG до 48 КБ и 256 × 256 пикселей','Профиль превышает допустимый размер запроса','Нет поддерживаемых изменений профиля']);
  const trim=value=>String(value??'').trim();
  function failure(message,status,code){const error=new Error(message);if(status)error.status=status;if(code)error.code=code;return error;}
  function dataBytes(value){const body=String(value||'').split(',')[1]||'';return Math.floor(body.length*3/4)-(body.endsWith('==')?2:body.endsWith('=')?1:0);}
  function safeAvatar(value){return typeof value==='string'&&/^data:image\/(?:jpeg|png);base64,[a-z0-9+/]+={0,2}$/i.test(value)&&value.split(',')[1].length%4===0&&dataBytes(value)<=MAX_AVATAR?value:'';}
  function phoneValue(value){const raw=trim(value);if(!raw)return '';if(!/^[+\d\s().-]+$/.test(raw))throw failure(messages.phone);const clean=raw.replace(/[\s().-]/g,'');if(!/^\+[1-9]\d{7,14}$/.test(clean))throw failure(messages.phone);return clean;}
  function validate(value){const display_name=trim(value.display_name);if(display_name.length<1||display_name.length>100||/[\u0000-\u001f\u007f]/.test(display_name))throw failure(messages.name);const avatar_data_url=value.avatar_data_url||'';if(avatar_data_url&&!safeAvatar(avatar_data_url))throw failure(messages.large);return {display_name,phone:phoneValue(value.phone),avatar_data_url};}
  function normalise(value={},fallbackName=''){return {display_name:trim(value.display_name)||trim(fallbackName),phone:typeof value.phone==='string'?value.phone:'',avatar_data_url:safeAvatar(value.avatar_data_url),_revision:Number.isInteger(value._revision)&&value._revision>=0?value._revision:0,...(typeof value._owner_id==='string'?{_owner_id:value._owner_id}:{})};}
  function demoKey(namespace,userId){return 'qala-pulse-profile-v1:'+encodeURIComponent(namespace)+':'+encodeURIComponent(String(userId));}
  function readDemo(storage,namespace,user){try{return normalise(JSON.parse(storage.getItem(demoKey(namespace,user.id))||'null')||{},user.name)}catch{return normalise({},user.name)}}
  function saveDemo(storage,namespace,user,values){const current=readDemo(storage,namespace,user);if(values._revision!==current._revision)throw failure(messages.conflict,409);const profile={...validate(values),_revision:current._revision+1};try{storage.setItem(demoKey(namespace,user.id),JSON.stringify(profile))}catch{throw failure(messages.storage)}return profile;}
  function fileType(bytes){if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';if([137,80,78,71,13,10,26,10].every((byte,i)=>bytes[i]===byte))return 'image/png';if(bytes[0]===82&&bytes[1]===73&&bytes[2]===70&&bytes[3]===70&&bytes[8]===87&&bytes[9]===69&&bytes[10]===66&&bytes[11]===80)return 'image/webp';return '';}
  async function thumbnail(file,environment=globalThis){
    if(!file||file.size<1||file.size>MAX_FILE||!['image/jpeg','image/png','image/webp'].includes(file.type))throw failure(messages.image);
    let header;try{header=new Uint8Array(await file.slice(0,16).arrayBuffer())}catch{throw failure(messages.decode)}
    if(fileType(header)!==file.type)throw failure(messages.image);
    // A data: URL, not blob:, so the page's CSP (img-src 'self' data:) needs no exception.
    let url;try{const bytes=new Uint8Array(await file.slice(0,file.size).arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode.apply(null,bytes.subarray(i,i+32768));url='data:'+file.type+';base64,'+btoa(binary)}catch{throw failure(messages.decode)}
    try{
      const picture=await new Promise((resolve,reject)=>{const image=new environment.Image();image.onload=()=>resolve(image);image.onerror=()=>reject(failure(messages.decode));image.src=url;});
      const width=picture.naturalWidth,height=picture.naturalHeight;
      if(!width||!height||width>16384||height>16384||width*height>32000000)throw failure(messages.decode);
      const canvas=environment.document.createElement('canvas');canvas.width=THUMBNAIL;canvas.height=THUMBNAIL;
      const context=canvas.getContext('2d');if(!context)throw failure(messages.decode);
      context.fillStyle='#ffffff';context.fillRect(0,0,THUMBNAIL,THUMBNAIL);
      const crop=Math.min(width,height);context.drawImage(picture,(width-crop)/2,(height-crop)/2,crop,crop,0,0,THUMBNAIL,THUMBNAIL);
      for(const quality of [.88,.76,.62,.48]){const result=canvas.toDataURL('image/jpeg',quality);if(safeAvatar(result)&&result.startsWith('data:image/jpeg;'))return result;}
      throw failure(messages.large);
    }catch(error){throw knownErrors.has(error.message)?error:failure(messages.decode)}finally{url=''}
  }
  async function api(method='GET',values,fetcher=globalThis.fetch,expectedOwner){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
    try{
      const response=await fetcher('/api/profile',{method,credentials:'same-origin',cache:'no-store',headers:values?{'Content-Type':'application/json','Accept':'application/json'}:{'Accept':'application/json'},body:values?JSON.stringify(values):undefined,signal:controller.signal});
      let body;try{body=await response.json()}catch{throw failure(method==='GET'?messages.load:messages.save,response.status)}
      if(!response.ok)throw failure(body.code==='PROFILE_OWNER_CHANGED'?messages.owner:knownErrors.has(body.error)?body.error:response.status===409?messages.conflict:method==='GET'?messages.load:messages.save,response.status,body.code);
      const profile=body.profile;
      if(!profile||typeof profile.display_name!=='string'||typeof profile.phone!=='string'||typeof profile.avatar_data_url!=='string'||typeof profile._owner_id!=='string'||!Number.isInteger(profile._revision)||profile._revision<0)throw failure(method==='GET'?messages.load:messages.save);
      if(expectedOwner!==undefined&&profile._owner_id!==String(expectedOwner))throw failure(messages.owner,409,'PROFILE_OWNER_CHANGED');
      return normalise(profile);
    }catch(error){if(knownErrors.has(error.message))throw error;throw failure(method==='GET'?messages.load:messages.save,error.status)}finally{clearTimeout(timer)}
  }
  function errorText(error,fallback='save'){return knownErrors.has(error?.message)?error.message:messages[fallback];}
  function bindEditor({form,profile,isCurrent,save,onSaved,onSessionExpired,translate,previewHTML,makeThumbnail=thumbnail}){
    let alive=true,busy=false,imageVersion=0,avatar=profile.avatar_data_url||'',message='',isError=false,refreshLabel='Обновить профиль';
    const field=name=>form.querySelector('[name='+name+']');
    const status=form.querySelector('[data-profile-status]');
    const saveButton=form.querySelector('[data-profile-save]');
    const refreshButton=form.querySelector('[data-profile-refresh]');
    const current=()=>alive&&isCurrent();
    function setMessage(value,error=false){message=value;isError=error;if(!current())return;status.textContent=translate(message);status.classList.toggle('error-message',isError);status.setAttribute('role',isError?'alert':'status');}
    function updatePreview(){if(current())form.querySelector('[data-profile-preview]').innerHTML=previewHTML({display_name:field('display_name').value,avatar_data_url:avatar});}
    function setBusy(value,kind='save'){busy=value;if(!current())return;form.setAttribute('aria-busy',String(value));form.querySelectorAll('input,[data-profile-remove],[data-profile-save],[data-profile-refresh]').forEach(el=>el.disabled=value);saveButton.textContent=translate(value&&kind==='save'?'Сохранение…':'Сохранить профиль');}
    const onInput=()=>{if(!busy&&current())updatePreview();};
    const onFile=async()=>{if(busy||!current())return;const file=field('avatar_file').files?.[0];if(!file)return;const version=++imageVersion;setBusy(true,'image');setMessage('Подготавливаем фотографию…');try{const result=await makeThumbnail(file);if(!current()||version!==imageVersion)return;avatar=result;updatePreview();setMessage('Фотография готова. Сохраните профиль')}catch(error){if(current()&&version===imageVersion)setMessage(errorText(error,'load'),true)}finally{if(current()&&version===imageVersion){field('avatar_file').value='';setBusy(false)}}};
    const onRemove=()=>{if(busy||!current())return;imageVersion++;avatar='';updatePreview();setMessage('Фотография будет удалена после сохранения')};
    const onSubmit=async event=>{event.preventDefault();if(busy||!current())return;let values;try{values={...validate({display_name:field('display_name').value,phone:field('phone').value,avatar_data_url:avatar}),_revision:profile._revision}}catch(error){setMessage(errorText(error),true);return}setBusy(true);setMessage('Сохраняем профиль. Если закроете окно, проверьте результат при повторном открытии');try{const result=await save(values);if(current()){setBusy(false);onSaved(result)}}catch(error){if(!current())return;if(error.status===401){setBusy(false);onSessionExpired();return}setMessage(errorText(error),true);const ownerChanged=error.code==='PROFILE_OWNER_CHANGED';refreshLabel=ownerChanged?'Обновить страницу':'Обновить профиль';refreshButton.setAttribute('data-action',ownerChanged?'profile-reload':'edit-profile');refreshButton.textContent=translate(refreshLabel);refreshButton.hidden=error.status!==409;}finally{if(current())setBusy(false)}};
    field('display_name').addEventListener('input',onInput);field('avatar_file').addEventListener('change',onFile);form.querySelector('[data-profile-remove]').addEventListener('click',onRemove);form.addEventListener('submit',onSubmit);
    return {get busy(){return busy},refreshLanguage(){if(!current())return;saveButton.textContent=translate(busy?'Сохранение…':'Сохранить профиль');refreshButton.textContent=translate(refreshLabel);setMessage(message,isError);updatePreview();},dispose(){alive=false;imageVersion++;field('display_name').removeEventListener('input',onInput);field('avatar_file').removeEventListener('change',onFile);form.querySelector('[data-profile-remove]').removeEventListener('click',onRemove);form.removeEventListener('submit',onSubmit);}};
  }
  globalThis.QalaProfile=Object.freeze({MAX_FILE,MAX_AVATAR,THUMBNAIL,dataBytes,safeAvatar,phoneValue,validate,normalise,demoKey,readDemo,saveDemo,fileType,thumbnail,api,errorText,bindEditor});
})();
