import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
import vm from 'node:vm';
import fs from 'node:fs';
const db=new DatabaseSync(':memory:');
const env={DISCORD_USER_ID:'123456789012345678',API_TOKEN:'a'.repeat(64),DISCORD_WEBHOOK:'https://discord.com/api/webhooks/1/dummy',DB:{prepare(sql){
 const s=db.prepare(sql);let args=[];
 return {bind(...a){args=a;return this},run(){return {meta:s.run(...args)}},first(){return s.get(...args)}}
}}};
let now=1800000000000,ok=true,posts=[],jobs=[];
Date.now=()=>now;
global.fetch=async(url,opt)=>{
  assert.equal(opt.redirect,'manual');
  assert.equal(url,env.DISCORD_WEBHOOK+'?wait=true');
  const {content,allowed_mentions}=JSON.parse(opt.body);
  const warning=content.includes('or less left');
  assert.deepEqual(allowed_mentions,{parse:[],users:warning?['123456789012345678']:[]});
  assert.deepEqual(content.match(/<@[^>]+>/g)||[],warning?['<@123456789012345678>']:[]);
  if(ok)posts.push(content);
  return {ok,status:ok?200:503};
};
const ctx={waitUntil:p=>jobs.push(p)};
const call=async(path,due,token=env.API_TOKEN)=>worker.fetch(new Request('https://example.test/'+path,{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify({due})}),env,ctx);
const tick=()=>worker.scheduled({},env);
assert.equal((await call('test',0,'bad')).status,401);
assert.equal((await call('test')).status,200);
const original=global.fetch;
for(const [status,data,expected] of [[404,{code:10015,message:'PRIVATE'},/10015/],[429,{retry_after:2.2},/3 seconds/],[403,{},/403/]]){
  global.fetch=async()=>Response.json(data,{status});
  const {message}=await (await call('test')).json();
  assert.match(message,expected);
  assert(!message.includes('PRIVATE'));
}
global.fetch=async()=>{throw Error(env.DISCORD_WEBHOOK)};
assert.equal((await (await call('test')).json()).message,'No Discord response. Check the channel before retrying.');
global.fetch=original;
posts=[];
const m=60000,due=now+1439*m;
await call('register',due);await Promise.all(jobs);
await call('register',due+30000);await Promise.all(jobs);
assert.equal(posts.length,1);
now=due-60*m;await Promise.all([tick(),tick()]);assert.equal(posts.length,2);
now=due-15*m;ok=false;await assert.rejects(tick());ok=true;
now+=2*m;await tick();assert.equal(posts.length,3);
now=due;await tick();await tick();assert.equal(posts.length,4);
assert.deepEqual(posts.map(s=>s.startsWith('<@123456789012345678>')), [false,true,true,false]);
await call('register',now+90*m);await Promise.all(jobs);
now+=10*m;await call('register',now+1440*m);await Promise.all(jobs);
now+=80*m;await tick();assert.equal(posts.length,6);
let storage={origin:'https://test.example',url:'https://demo.example.workers.dev',token:env.API_TOKEN};
let events={},offline=true;
const chrome={storage:{local:{setAccessLevel(){},get:()=>({...storage}),set:o=>Object.assign(storage,o)}},alarms:{create(){},clear(){},onAlarm:{addListener:f=>events.alarm=f}},action:{setBadgeText(){}},runtime:{onStartup:{addListener(){}},onMessage:{addListener:f=>events.message=f},getURL:()=> 'popup'}};
const sandbox=vm.createContext({chrome,Date,AbortSignal,fetch:(url,opt)=>{
 if(offline)throw Error('offline');
 assert.deepEqual(Object.keys(JSON.parse(opt.body)),['due']);
 return worker.fetch(new Request(url,opt),env,ctx);
}});
const read=name=>fs.readFileSync(new URL('Extension/'+name,import.meta.url),'utf8');
JSON.parse(read('manifest.json'));new vm.Script(read('popup.js'));
vm.runInContext(read('worker.js'),sandbox);
chrome.runtime.sendMessage=msg=>events.message(msg,{origin:storage.origin,frameId:0});
vm.runInNewContext(read('watch.js'),{chrome,document:{body:{innerText:'Successfully whitelisted! You have 23 hours and 59 minutes left. PRIVATE'}},MutationObserver:class{observe(){}disconnect(){}}});
await vm.runInContext('queue',sandbox);assert.equal(storage.pending,now+1439*m);
offline=false;events.alarm({name:'sync'});await vm.runInContext('queue',sandbox);
assert.equal(storage.due,now+1439*m);assert.equal(storage.pending,0);
await Promise.all(jobs);assert(!posts.join('').includes('PRIVATE'));
console.log('Passed: authorization, test message, registration, deduplication, retry, expiration, replacement, Chrome detection and offline recovery.');
