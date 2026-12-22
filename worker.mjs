const minute = 60000;
class DeliveryError extends Error {}

async function discord(env, content, ping=false) {
  const reminderUser = env.DISCORD_USER_ID
  ping = ping && /^[0-9]{17,20}$/.test(reminderUser || "")
  let response;
  try {
    response = await fetch(env.DISCORD_WEBHOOK+'?wait=true',{
    method:'POST',redirect:'manual',signal:AbortSignal.timeout(10000),
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({
      content:ping ? '<@'+reminderUser+'> '+content : content,
      allowed_mentions:{parse:[],users:ping ? [reminderUser] : []}
    })
    });
  } catch (e) {
    throw new DeliveryError(e.name==='TimeoutError'?'Discord timed out. Check the channel before retrying.':'No Discord response. Check the channel before retrying.');
  }
  if(response.ok) return;
  // Only expose numeric diagnostics. Never forward raw errors or webhook URLs.
  let data;
  try {data=await response.json()} catch {}
  const code=Number.isSafeInteger(data?.code)?data.code:null;
  const wait=Number(data?.retry_after ?? response.headers?.get('Retry-After'));
  let hint='Check the Discord channel and webhook settings.';
  if(response.status===429) hint=Number.isFinite(wait)&&wait>0?'Retry in '+Math.ceil(wait)+' seconds.':'Wait before retrying.';
  else if(code===10015 || response.status===401 || response.status===404) hint='Copy the webhook again into DISCORD_WEBHOOK and deploy.';
  else if(response.status>=500) hint='Discord service error. Try again later.';
  throw new DeliveryError('Discord HTTP '+response.status+(code===null?'':' (code '+code+')')+'. '+hint);
}
async function tick(env) {
  const db=env.DB, now=Date.now();
  const row=await db.prepare('SELECT * FROM reminder WHERE id=1').first();
  if(!row || row.stage===3 || row.next>now) return;
  const remaining=row.due-now;
  const stage=remaining<=0?3:remaining<=15*minute?2:remaining<=60*minute?1:0;
  if(stage<=row.stage) return;
  const lock=now+2*minute;
  const result=await db.prepare('UPDATE reminder SET next=? WHERE id=1 AND due=? AND stage=? AND next<=?')
    .bind(lock,row.due,row.stage,now).run();
  if(!result.meta.changes) return;
  const t=Math.floor(row.due/1000);
  const title=['Timer registered','One hour or less left','15 minutes or less left','Timer ended'][stage];
  await discord(env,'**UGPhone · '+title+'**\n'+(stage===3?
    'The estimated deadline passed <t:'+t+':R>. You may need to renew when you rejoin.':
    'Estimated expiry <t:'+t+':F> (<t:'+t+':R>).'),stage===1 || stage===2);
  const next=[row.due-60*minute,row.due-15*minute,row.due,0][stage];
  await db.prepare('UPDATE reminder SET stage=?, next=? WHERE due=? AND next=?').bind(stage,next,row.due,lock).run();
}
async function init(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS reminder (id INTEGER PRIMARY KEY,due INTEGER,stage INTEGER,next INTEGER)').run();
}
export default {
  async fetch(request,env,ctx){
    const reply=(message,status=200)=>Response.json({message},{status});
    if(request.method!=='POST') return reply('Reminder service. Use the browser extension.',405);
    if(!env.DB || !/^[a-f0-9]{64}$/.test(env.API_TOKEN||'') ||
       !/^https:\/\/discord\.com\/api\/webhooks\/\d+\/[\w.-]+$/.test(env.DISCORD_WEBHOOK||'')) return reply('Check DB and Worker secrets.',503);
    if(request.headers.get('Authorization')!=='Bearer '+env.API_TOKEN) return reply('Check API_TOKEN.',401);
    const {pathname}=new URL(request.url);
    await init(env.DB);
    if(pathname==='/test'){
      try { await discord(env,'UGPhone reminder test. Cloudflare can reach Discord.'); }
      catch(e){return reply(e instanceof DeliveryError?e.message:'Delivery failed.',502)}
      return reply('Test delivered.');
    }
    if(pathname!=='/register') return reply('Unknown endpoint.',404);
    const due=(await request.json().catch(()=>null))?.due;
    if(!Number.isSafeInteger(due)||due<=Date.now()||due>Date.now()+1450*minute) return reply('Check the PC clock and deadline.',400);
    await env.DB.prepare('INSERT INTO reminder(id,due,stage,next) VALUES(1,?,-1,0) ON CONFLICT(id) DO UPDATE SET due=excluded.due,stage=-1,next=0 WHERE excluded.due>reminder.due+120000').bind(due).run();
    const current=await env.DB.prepare('SELECT due FROM reminder WHERE id=1').first();
    ctx.waitUntil(tick(env));
    return Response.json(current);
  },
  async scheduled(event,env){
    if(!env.DB) return;
    await init(env.DB);
    await tick(env);
  }
};
