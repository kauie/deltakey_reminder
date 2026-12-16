const db=chrome.storage.local;
db.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
async function request(path,body){
  const {url,token}=await db.get(['url','token']);
  if(!url||!token) throw Error('Save the Worker URL first.');
  const r=await fetch(url+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify(body),redirect:'error',credentials:'omit',signal:AbortSignal.timeout(15000)});
  const json=await r.json().catch(()=>({}));
  if(!r.ok) throw Error(json.message||'Worker error '+r.status);
  return json;
}
async function sync(){
  const {pending}=await db.get('pending');
  if(!pending) return;
  if(pending<=Date.now()){
    await db.set({pending:0,error:'Deadline passed before registration.'});
    return chrome.alarms.clear('sync');
  }
  await chrome.alarms.create('sync',{delayInMinutes:1});
  try{
    const {due}=await request('/register',{due:pending});
    if(!Number.isSafeInteger(due)) throw Error('Check the Worker URL.');
    await db.set({due,pending:0,error:''});
    await chrome.alarms.clear('sync');
    await chrome.action.setBadgeText({text:'OK'});
  }catch(e){
    await db.set({error:e.message});
    await chrome.action.setBadgeText({text:'!'});
  }
}
let queue=Promise.resolve();
function run(fn){ queue=queue.then(fn).catch(()=>chrome.action.setBadgeText({text:'!'})); }
chrome.runtime.onStartup.addListener(()=>run(sync));
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='sync')run(sync)});
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(sender.url===chrome.runtime.getURL('popup.html')){
    if(msg.test){
      request('/test',{}).then(r=>reply(r.message||'Unexpected response.'),e=>reply(e.message));
      return true;
    }
    run(sync);
    return;
  }
  run(async()=>{
    const {origin,due,pending}=await db.get(['origin','due','pending']);
    if(!origin||sender.origin!==origin||sender.frameId!==0||!Number.isInteger(msg.minutes)||msg.minutes<1||msg.minutes>1440)return;
    const target=Date.now()+msg.minutes*60000;
    if(target<=Math.max(due||0,pending||0)+120000)return;
    await db.set({pending:target,error:''});
    await chrome.action.setBadgeText({text:'...'});
    await sync();
  });
});
