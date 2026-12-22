const el=id=>document.getElementById(id);
const say=s=>el('result').textContent=s;
const db=chrome.storage.local;
el('importToken').onclick=async()=>{
  const token=el('token').value.trim();
  if(!/^[a-f0-9]{64}$/.test(token)){
    el('token').focus();
    return say('Copy the 64-character token from your other browser.');
  }
  const old=await db.get('token');
  if(old.token && old.token!==token && !confirm('Replace the token stored in this browser?'))return;
  await db.set({token});
  el('token').value='';
  el('transfer').open=false;
  say('Token saved. Use the same Worker URL in both browsers.');
};
async function render(){
  const {due,pending,error,origin,url}=await db.get(null);
  el('state').textContent=pending?'Registering · keep this browser open':error?'Registration failed':!due?'Waiting for verification':due<=Date.now()?'Deadline passed':'Saved on Cloudflare';
  el('date').textContent=error||((pending||due)?'Estimated expiry · '+new Date(pending||due).toLocaleString():'');
  el('site').textContent=origin?'Watching '+origin:'No site selected';
  if(url)el('url').placeholder=url;
  el('test').disabled=!url;
}
el('copy').onclick=async()=>{
  let {token}=await db.get('token');
  if(!token){
    token=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');
    await db.set({token});
  }
  try{ await navigator.clipboard.writeText(token); say('Copied. Paste into the Cloudflare API_TOKEN secret.'); }
  catch{say('Clipboard blocked. Allow clipboard writing and try again.')}
};
el('save').onclick=async()=>{
  const url=el('url').value.trim().replace(/\/$/,'');
  if(!/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(url)) return say('Paste the workers.dev URL without a path.');
  if(!await chrome.permissions.request({origins:[url+'/*']}))return say('Worker permission declined.');
  await db.set({url});
  say('Saved. Send a test message.');
  chrome.runtime.sendMessage({refresh:true});
};
el('test').onclick=async()=>{
  say('Testing…');
  say(await chrome.runtime.sendMessage({test:true}).catch(()=> 'Test failed.'));
};
async function init(){
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!tab?.url?.startsWith('https://') || new URL(tab.url).hostname==='discord.com'){
    el('watch').disabled=true;
    el('target').textContent='Open the final verification page to enable detection.';
    return;
  }
  const origin=new URL(tab.url).origin;
  const matches=[origin+'/*'];
  el('target').textContent='Enable only on the final verification site · '+origin;
  el('watch').onclick=async()=>{
    try{
      if(!await chrome.permissions.request({origins:matches}))return say('Site permission declined.');
      const old=(await db.get('origin')).origin;
      const config={id:'timer',matches,js:['watch.js'],runAt:'document_idle'};
      if((await chrome.scripting.getRegisteredContentScripts()).length)
        await chrome.scripting.updateContentScripts([config]);
      else await chrome.scripting.registerContentScripts([config]);
      await db.set({origin});
      if(old && old!==origin)await chrome.permissions.remove({origins:[old+'/*']});
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:['watch.js']});
      say('Watching for the success message and remaining time.');
    }catch{say('Could not enable detection. Open the final HTTPS page and try again.')}
  };
}
chrome.storage.onChanged.addListener(render);
render();
init();
