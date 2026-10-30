import test from 'node:test';
import assert from 'node:assert/strict';
import {configureTelegram} from '../scripts/configure-telegram.mjs';
const token='123456789:'+ 'a'.repeat(35),username='qala_test_bot',webhookSecret='b'.repeat(64),siteUrl='https://qala.example.test';
const config={action:'configure',token,username,webhookSecret,siteUrl};
function fixture({wrongBot=false,pending=0,old='',rejectMethod=''}={}){
 const calls=[];let target=old;
 const fetcher=async(url,options)=>{
  const method=url.split('/').at(-1),body=JSON.parse(options.body);calls.push({method,body});
  if(method===rejectMethod)return new Response(JSON.stringify({ok:false,description:'sensitive '+token}),{status:401});
  let result=true;
  if(method==='getMe')result={id:123456789,is_bot:true,username:wrongBot?'different_bot':username};
  if(method==='getWebhookInfo')result={url:target,pending_update_count:pending,max_connections:1,allowed_updates:['message','callback_query']};
  if(method==='setWebhook')target=body.url;
  return new Response(JSON.stringify({ok:true,result}),{status:200});
 };
 return{calls,fetcher};
}
test('inspect does not mutate the bot and never returns credentials',async()=>{
 const {calls,fetcher}=fixture({old:'https://old.example.test/private-webhook'});
 const result=await configureTelegram({...config,action:'inspect'},fetcher);
 assert.equal(result.webhook_host,'old.example.test');assert.equal(result.username,username);
 assert.deepEqual(calls.map(x=>x.method),['getMe','getWebhookInfo']);
 for(const secret of [token,webhookSecret,'private-webhook'])assert.ok(!JSON.stringify(result).includes(secret));
});
test('setup refuses wrong credentials, an unapproved replacement, or queued old messages before mutation',async()=>{
 for(const settings of [{wrongBot:true},{old:'https://other.example.test/hook'},{pending:2}]){
  const {calls,fetcher}=fixture(settings);await assert.rejects(configureTelegram(config,fetcher));
  assert.ok(calls.every(x=>x.method.startsWith('get')));
 }
});
test('configured webhook is authenticated, limited to private-bot update types, and keeps pending messages',async()=>{
 const {calls,fetcher}=fixture({old:'https://old.example.test/hook'});
 const result=await configureTelegram({...config,allowReplace:true},fetcher);
 assert.equal(result.webhook_url,siteUrl+'/api/telegram/webhook');
 const setup=calls.find(x=>x.method==='setWebhook').body;
 assert.equal(setup.secret_token,webhookSecret);assert.equal(setup.max_connections,1);assert.equal(setup.drop_pending_updates,false);
 assert.deepEqual(setup.allowed_updates,['message','callback_query']);
 const menus=calls.filter(x=>x.method==='setMyCommands');assert.deepEqual(menus.map(x=>x.body.language_code),['','ru','kk','en']);
 assert.ok(menus.every(x=>x.body.scope.type==='all_private_chats'&&x.body.commands.some(c=>c.command==='stop')));
 assert.ok(!JSON.stringify(result).includes(token));assert.ok(!JSON.stringify(result).includes(webhookSecret));
 assert.ok(!calls.some(x=>x.method==='sendMessage'));
});
test('provider descriptions and token-bearing URLs are never surfaced on failure',async()=>{
 const {fetcher}=fixture({rejectMethod:'getMe'});
 await assert.rejects(configureTelegram(config,fetcher),error=>!error.message.includes(token)&&error.message==='Telegram API rejected getMe (HTTP 401)');
 await assert.rejects(configureTelegram(config,async()=>{throw Error('https://api.telegram.org/bot'+token)}),error=>error.message==='Telegram API could not be reached');
});
