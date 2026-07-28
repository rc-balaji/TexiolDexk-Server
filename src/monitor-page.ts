export function monitorPage(serviceName: string, serviceVersion: string): string {
  const safeName = serviceName.replace(/[<>&"']/g, "");
  const safeVersion = serviceVersion.replace(/[<>&"']/g, "");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<title>${safeName} Monitor</title>
<style>
:root{font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#eaf0ff;background:#07101f;line-height:1.45}*{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at 5% 0%,#172451 0,transparent 31rem),#07101f;color:#eaf0ff}.shell{width:min(1500px,calc(100% - 32px));margin:0 auto;padding:24px 0 56px}.top{display:flex;gap:20px;align-items:flex-start;justify-content:space-between;margin-bottom:20px}.eyebrow{font-size:12px;font-weight:800;letter-spacing:.16em;color:#9da9ff}.title{font-size:clamp(28px,4vw,48px);line-height:1.05;margin:7px 0 9px}.sub{color:#9fb0cc;max-width:800px;margin:0}.status{display:flex;gap:9px;align-items:center;border:1px solid #253654;border-radius:999px;padding:9px 13px;background:#0f1a2e;font-size:13px}.dot{width:9px;height:9px;border-radius:50%;background:#71809a;box-shadow:0 0 0 4px #71809a22}.dot.live{background:#24d48b;box-shadow:0 0 0 4px #24d48b22}.panel{border:1px solid #243754;background:#0d192d;border-radius:19px;box-shadow:0 18px 60px #0003}.login{padding:18px;display:grid;grid-template-columns:minmax(240px,1fr) auto auto;gap:10px;align-items:end;margin-bottom:16px}.field label{display:block;font-size:11px;font-weight:800;letter-spacing:.11em;color:#93a4c2;margin:0 0 7px}.field input{width:100%;height:44px;border:1px solid #304466;background:#071326;color:#fff;border-radius:12px;padding:0 13px;font:inherit;outline:none}.field input:focus{border-color:#755bff;box-shadow:0 0 0 3px #755bff24}button{height:44px;border:0;border-radius:12px;padding:0 18px;color:#fff;background:linear-gradient(135deg,#4f46e5,#7c3aed);font-weight:800;cursor:pointer}button.secondary{background:#172641;border:1px solid #304466}button.danger{background:#351525;border:1px solid #69314b;color:#ffdce9}button:disabled{opacity:.55;cursor:not-allowed}.notice{padding:13px 16px;margin-bottom:16px;background:#112b27;border:1px solid #215c4d;border-radius:15px;color:#bcebdc;font-size:13px}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin-bottom:16px}.card{padding:16px;min-height:112px}.card span{display:block;color:#91a5c6;font-size:11px;font-weight:800;letter-spacing:.09em;text-transform:uppercase}.card strong{display:block;font-size:28px;margin-top:11px}.card small{display:block;color:#6f84a8;margin-top:4px}.toolbar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:14px 16px;border-bottom:1px solid #243754}.toolbar .grow{flex:1}.filter{height:38px;border:1px solid #304466;background:#071326;color:#eaf0ff;border-radius:10px;padding:0 10px}.table-wrap{overflow:auto;max-height:65vh}.events{width:100%;border-collapse:collapse;min-width:1180px}.events th{position:sticky;top:0;z-index:1;background:#142139;color:#9fb0cc;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.08em;padding:12px;border-bottom:1px solid #2b4163}.events td{padding:11px 12px;border-bottom:1px solid #1d304c;font-size:12px;vertical-align:top}.events tr:hover td{background:#12213a}.mono{font-family:"SFMono-Regular",Consolas,monospace}.pill{display:inline-flex;border-radius:999px;padding:3px 8px;border:1px solid #31486d;background:#14243e;white-space:nowrap}.pill.session{color:#d7c9ff;border-color:#6848ae}.pill.webrtc{color:#a6dbff;border-color:#246f9c}.pill.relay{color:#ffd28a;border-color:#9b651f}.pill.diagnostic{color:#b9f6d2;border-color:#277651}.pill.error{color:#ffc1d1;border-color:#9c3557}.detail{max-width:420px;white-space:pre-wrap;overflow-wrap:anywhere;color:#b6c5dd}.empty{padding:42px;text-align:center;color:#7e91b0}.footer{margin-top:14px;color:#7285a4;font-size:12px}.hidden{display:none!important}@media(max-width:1250px){.cards{grid-template-columns:repeat(4,1fr)}}@media(max-width:720px){.shell{width:min(100% - 20px,1500px);padding-top:14px}.top{display:block}.status{width:max-content;margin-top:14px}.login{grid-template-columns:1fr}.cards{grid-template-columns:repeat(2,1fr)}.card strong{font-size:24px}}
</style>
</head>
<body>
<main class="shell">
  <header class="top">
    <div><div class="eyebrow">REAL-TIME OPERATIONS</div><h1 class="title">${safeName} monitor</h1><p class="sub">Live visibility for signalling, WebRTC, same-LAN routing, Showcase Relay fallback, screen-frame progress, cleanup and client diagnostics.</p></div>
    <div class="status"><span id="statusDot" class="dot"></span><span id="statusText">Not connected</span></div>
  </header>

  <section class="panel login">
    <div class="field"><label>SERVER ADMIN TOKEN</label><input id="token" type="password" autocomplete="off" placeholder="Enter the Worker ADMIN_TOKEN"></div>
    <button id="connect">Connect monitor</button>
    <button id="forget" class="secondary">Forget token</button>
  </section>

  <div class="notice"><strong>Privacy boundary:</strong> the monitor stores operational metadata only. Direct LAN/WebRTC traffic bypasses the Worker. Showcase Relay forwards frame/control messages transiently through the Worker but does not write their contents to the monitor log or Durable Object storage.</div>

  <section class="cards">
    <article class="panel card"><span>Server</span><strong id="serverVersion">v${safeVersion}</strong><small id="serverClock">Waiting</small></article>
    <article class="panel card"><span>Registered devices</span><strong id="devices">0</strong><small>Permanent identities</small></article>
    <article class="panel card"><span>Active 24h</span><strong id="active">0</strong><small>Recently seen</small></article>
    <article class="panel card"><span>Online sockets</span><strong id="online">0</strong><small>Estimated live links</small></article>
    <article class="panel card"><span>Session requests</span><strong id="requests">0</strong><small>Connection attempts</small></article>
    <article class="panel card"><span>Offers / answers</span><strong id="offers">0 / 0</strong><small>SDP routing events</small></article>
    <article class="panel card"><span>ICE events</span><strong id="ice">0</strong><small>Candidate messages</small></article>
    <article class="panel card"><span>Relay fallbacks</span><strong id="relay">0</strong><small>Showcase relay starts</small></article>
    <article class="panel card"><span>First-frame path</span><strong id="frames">0 / 0 / 0</strong><small>Sent / received / rendered</small></article>
    <article class="panel card"><span>Frame failures</span><strong id="frameErrors">0</strong><small>Send, assembly or decode</small></article>
    <article class="panel card"><span>Errors</span><strong id="errors">0</strong><small>All reported failures</small></article>
  </section>

  <section class="panel">
    <div class="toolbar">
      <select id="category" class="filter"><option value="">All categories</option><option>connection</option><option>session</option><option>webrtc</option><option>relay</option><option>diagnostic</option><option>control</option><option>error</option></select>
      <input id="search" class="filter grow" placeholder="Filter type, session, status or detail">
      <button id="pause" class="secondary">Pause</button>
      <button id="clearLocal" class="secondary">Clear view</button>
      <button id="clearServer" class="danger">Clear server log</button>
    </div>
    <div class="table-wrap">
      <table class="events"><thead><tr><th>Time</th><th>Category</th><th>Event</th><th>From</th><th>To</th><th>Session</th><th>Status</th><th>Safe detail</th></tr></thead><tbody id="rows"></tbody></table>
      <div id="empty" class="empty">Enter the admin token and connect.</div>
    </div>
  </section>
  <div class="footer">Dashboard v${safeVersion}. Refreshes every 1.5 seconds while connected. The token is kept only in this browser tab’s session storage.</div>
</main>
<script>
(()=>{'use strict';
const $=id=>document.getElementById(id);let token=sessionStorage.getItem('dexk.monitor.token')||'';let after=0,paused=false,running=false,timer=0;const events=[];$('token').value=token;
function count(counters,key){return Number(counters&&counters[key]||0)}
function setStatus(text,live=false){$('statusText').textContent=text;$('statusDot').className='dot'+(live?' live':'')}
function detailText(value){if(value==null)return'';try{return typeof value==='string'?value:JSON.stringify(value,null,2)}catch{return String(value)}}
function formatTime(ms){try{return new Date(ms).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit',fractionalSecondDigits:3})}catch{return new Date(ms).toLocaleTimeString()}}
function render(){const category=$('category').value.toLowerCase(),query=$('search').value.trim().toLowerCase();const selected=events.filter(event=>{if(category&&event.category!==category)return false;if(!query)return true;return [event.type,event.source,event.target,event.sessionId,event.status,detailText(event.detail)].join(' ').toLowerCase().includes(query)}).slice(-500).reverse();const body=$('rows');body.textContent='';for(const event of selected){const tr=document.createElement('tr');const values=[formatTime(event.at),event.category,event.type,event.source||'—',event.target||'—',event.sessionId?event.sessionId.slice(0,12):'—',event.status||'—',detailText(event.detail)||'—'];values.forEach((value,index)=>{const td=document.createElement('td');if([2,3,4,5,6].includes(index))td.classList.add('mono');if(index===1){const pill=document.createElement('span');pill.className='pill '+(event.category||'');pill.textContent=value;td.appendChild(pill)}else{td.textContent=value}if(index===7)td.classList.add('detail');tr.appendChild(td)});body.appendChild(tr)}$('empty').classList.toggle('hidden',selected.length>0);$('empty').textContent=running?(selected.length?'':'No matching events yet.'):'Enter the admin token and connect.'}
function updateCards(data){const c=data.counters||{};$('serverVersion').textContent='v'+(data.serviceVersion||'${safeVersion}');$('serverClock').textContent='Updated '+new Date(data.serverTime).toLocaleTimeString();$('devices').textContent=data.totalDevices||0;$('active').textContent=data.activeDevices24h||0;$('online').textContent=count(c,'connections.online');$('requests').textContent=count(c,'type.session.request');$('offers').textContent=count(c,'type.signal.offer')+' / '+count(c,'type.signal.answer');$('ice').textContent=count(c,'type.signal.ice');$('relay').textContent=count(c,'type.relay.start');$('frames').textContent=count(c,'type.diag.first-frame-sent')+' / '+count(c,'type.diag.first-frame-received')+' / '+count(c,'type.diag.first-frame-rendered');$('frameErrors').textContent=['frame-send-error','frame-receive-error','frame-decode-error','frame-assembly-drop','first-frame-timeout'].reduce((sum,key)=>sum+count(c,'type.diag.'+key),0);$('errors').textContent=count(c,'events.errors')}
async function api(path,options={}){const response=await fetch(path,{...options,headers:{...(options.headers||{}),'x-admin-token':token,'content-type':'application/json'},cache:'no-store'});if(response.status===401)throw new Error('Admin token is invalid');if(!response.ok)throw new Error((await response.text())||('HTTP '+response.status));return response.json()}
async function poll(){clearTimeout(timer);if(!running)return;if(paused){timer=setTimeout(poll,1500);return}try{const data=await api('/v2/admin/monitor/snapshot?after='+after+'&limit=300');updateCards(data);for(const event of data.events||[]){if(!events.some(existing=>existing.seq===event.seq))events.push(event);after=Math.max(after,Number(event.seq||0))}while(events.length>1000)events.shift();setStatus('Live · '+(data.events||[]).length+' new event(s)',true);render()}catch(error){setStatus(error.message||'Monitor unavailable',false);if(String(error.message).includes('token'))running=false}timer=setTimeout(poll,1500)}
$('connect').onclick=()=>{token=$('token').value.trim();if(!token){setStatus('Enter the admin token',false);return}sessionStorage.setItem('dexk.monitor.token',token);running=true;after=0;events.length=0;setStatus('Connecting…');poll()};
$('forget').onclick=()=>{sessionStorage.removeItem('dexk.monitor.token');token='';$('token').value='';running=false;clearTimeout(timer);setStatus('Token forgotten');render()};
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Resume':'Pause';setStatus(paused?'Paused':'Live',!paused&&running);if(!paused)poll()};
$('clearLocal').onclick=()=>{events.length=0;after=0;render()};
$('clearServer').onclick=async()=>{if(!token||!confirm('Clear all stored monitor events and counters?'))return;try{await api('/v2/admin/monitor/clear',{method:'POST',body:'{}'});events.length=0;after=0;render();setStatus('Server monitor log cleared',true)}catch(error){setStatus(error.message,false)}};
$('category').onchange=render;$('search').oninput=render;if(token){running=true;poll()}else render();
})();
</script>
</body></html>`;
}
