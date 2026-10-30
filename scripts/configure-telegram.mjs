// Operator helper: credentials arrive on hidden stdin, never as command arguments.
// Uses only the official Telegram Bot API. It does not send messages to residents.
import {pathToFileURL} from 'node:url';

export async function readHiddenInput(){
  return new Promise((resolve,reject)=>{
    let input='';const terminal=Boolean(process.stdin.isTTY);
    const clean=()=>{process.stdin.removeListener('data',data);process.stdin.removeListener('end',end);if(terminal)process.stdin.setRawMode(false);process.stdin.pause();};
    const finish=()=>{clean();try{resolve(JSON.parse(input.trim()));}catch{reject(Error('Expected one JSON object on stdin'));}};
    const data=chunk=>{if(chunk.includes('\u0003')){clean();reject(Error('Cancelled'));return;}input+=chunk;if(input.length>32768){clean();reject(Error('Input too large'));return;}if(input.includes('\n')||input.includes('\r'))finish();};
    const end=()=>finish();
    if(terminal)process.stdin.setRawMode(true);
    process.stderr.write('Ready for Telegram setup JSON on stdin (input is hidden).\n');
    process.stdin.setEncoding('utf8');process.stdin.on('data',data);process.stdin.once('end',end);process.stdin.resume();
  });
}

export function validateSetup(input){
  if(!input||typeof input!=='object'||!/^\d{5,20}:[A-Za-z0-9_-]{20,100}$/.test(input.token||''))throw Error('Invalid bot token format');
  if(!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(input.username||'')||!input.username.toLowerCase().endsWith('bot'))throw Error('Invalid bot username');
  if(!['inspect','configure','verify'].includes(input.action))throw Error('Invalid action');
  if(input.action!=='inspect'){
    const site=new URL(input.siteUrl);if(site.protocol!=='https:'||site.username||site.password||site.search||site.hash||!['','/'].includes(site.pathname))throw Error('Use the HTTPS site origin');
    if(!/^[A-Za-z0-9_-]{32,128}$/.test(input.webhookSecret||''))throw Error('Invalid webhook secret');
  }
  return input;
}

export async function configureTelegram(raw,fetcher=fetch){
  const input=validateSetup(raw);
  async function api(method,body={}){
    let response,payload;
    try{response=await fetcher('https://api.telegram.org/bot'+input.token+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});payload=await response.json();}
    catch{throw Error('Telegram API could not be reached');}
    // Telegram descriptions can contain user input: deliberately do not print them.
    if(!response.ok||payload?.ok!==true)throw Error('Telegram API rejected '+method+' (HTTP '+response.status+')');
    return payload.result;
  }
  const me=await api('getMe');
  if(me?.is_bot!==true||String(me.username).toLowerCase()!==input.username.toLowerCase())throw Error('The token belongs to a different bot');
  const before=await api('getWebhookInfo');
  if(input.action==='inspect')return{ok:true,username:me.username,bot_id:me.id,webhook_configured:Boolean(before.url),webhook_host:before.url?new URL(before.url).hostname:null,pending_updates:before.pending_update_count||0};
  const target=new URL('/api/telegram/webhook',input.siteUrl).href;
  if(input.action==='configure'){
    if(before.url&&before.url!==target&&input.allowReplace!==true)throw Error('A different webhook exists; explicitly authorize replacement first');
    if((before.pending_update_count||0)>0&&input.allowPending!==true)throw Error('Pending updates exist; review how to handle them before reconnecting');
    await api('setWebhook',{url:target,secret_token:input.webhookSecret,max_connections:1,allowed_updates:['message','callback_query'],drop_pending_updates:false});
    const menus={
      ru:[['start','Начать и выбрать язык'],['new','Подать обращение'],['my','Мои обращения'],['status','Проверить статус'],['language','Выбрать язык'],['cancel','Отменить ввод'],['stop','Отключить уведомления'],['help','Помощь']],
      kk:[['start','Бастау және тілді таңдау'],['new','Өтініш жіберу'],['my','Менің өтініштерім'],['status','Мәртебені тексеру'],['language','Тілді таңдау'],['cancel','Енгізуден бас тарту'],['stop','Хабарландыруларды өшіру'],['help','Көмек']],
      en:[['start','Start and choose a language'],['new','Submit a request'],['my','My requests'],['status','Check status'],['language','Choose a language'],['cancel','Cancel input'],['stop','Stop notifications'],['help','Help']]
    };
    for(const language of ['', 'ru','kk','en'])await api('setMyCommands',{scope:{type:'all_private_chats'},language_code:language,commands:menus[language||'ru'].map(([command,description])=>({command,description}))});
  }
  const after=await api('getWebhookInfo');
  if(after.url!==target)throw Error('The expected webhook is not configured');
  return{ok:true,username:me.username,webhook_url:target,pending_updates:after.pending_update_count||0,max_connections:after.max_connections,allowed_updates:after.allowed_updates||[],last_error_at:after.last_error_date||null};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{const result=await configureTelegram(await readHiddenInput());process.stdout.write(JSON.stringify(result)+'\n');}
  catch(error){process.stderr.write(String(error.message).replace(/\d{5,20}:[A-Za-z0-9_-]{20,100}/g,'[REDACTED]')+'\n');process.exitCode=1;}
}
