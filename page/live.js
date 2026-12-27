// Saving and working together. Every change is kept in this browser first ("now" and "last"), then sent online.
// `base` is the last map this page and the online server agreed on. What differs from it is what still has to be sent.
const $=q=>document.querySelector(q),LS=(k,v)=>{try{return v===undefined?JSON.parse(localStorage.getItem(k)):v===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch{return null}}
let base=null,room=null,rev=0,ws=null,up=false,wait=0,want=false,owed=false,failed=false,stale=false,fails=0,snaps=null,job=null,choosing=false,downAt=Date.now(),beat=Date.now(),changed=false,me=null,people=[],online=null,kept=[],tries=0,sentAt=0,copyT=0,copying=null,bad=false,prev=null,wrong=false,hasLast=false,writing=false,line=Promise.resolve()
// Opened from disk, the page uses a file and not the online map: see file.js.
const LOCAL=location.protocol=='file:'
let file=null,fileFails=0,filing=false
// How this computer syncs: 0 = off, -1 = only when Sync now is pressed, otherwise the seconds between sends while editing. View, zoom and tools are never sent, only the map.
const mode=()=>LS('sync')??(online?-1:0),auto=()=>mode()>0
const mine=()=>SYNC.quant({...D,H,F,G})

// Copies are kept in this browser's own storage.
const idb=(mode,f)=>new Promise((ok,no)=>{const o=indexedDB.open('valley-map',1);o.onupgradeneeded=()=>o.result.createObjectStore('kv');o.onerror=()=>no(o.error);o.onsuccess=()=>{const t=o.result.transaction('kv',mode),r=f(t.objectStore('kv'));t.oncomplete=()=>{o.result.close();ok(r.result)};t.onerror=t.onabort=()=>{o.result.close();no(t.error)}}})
const store={get:async k=>JSON.parse(await idb('readonly',s=>s.get(k))||'null'),put:(k,v)=>idb('readwrite',s=>s.put(v,k)),list:()=>idb('readonly',s=>s.getAllKeys())}

function content(){return JSON.stringify(SYNC.pack({...D,H,F,G})).slice(0,-1)}
function copySoon(){clearTimeout(copyT);copyT=setTimeout(()=>{copyT=0;copying=(copying||Promise.resolve()).then(copy)},400);status()}
// `back` turns this copy into `base` again, so changes made offline still combine after the page is closed and opened.
const whole=c=>{const back=base&&SYNC.diff(mine(),base);owed=!base||!!back;return c+`,"sync":${JSON.stringify(room?{room,rev,back}:null)}}`}
// A failed save is tried 5 more times, then once at each edit or when the tab comes back. The warning stays until a save works.
async function copy(){if(!D)return;writing=true;const c=content(),s=whole(c)
 try{if(prev&&prev.c!=c){await store.put('last',prev.s);hasLast=true}await store.put('now',s);prev={c,s};bad=false;fails=0;if(!copyT)localStorage.removeItem('late')}catch{bad=true;if(fails++<5){clearTimeout(copyT);copyT=setTimeout(copySoon,3000)}}writing=false;status()}
// Warnings are only for things that really failed. A short break in the connection is not one: it must last 15 seconds.
function status(){const m=mode(),lost=online&&(m>0||!D)&&!up&&(!ws||wait)&&Date.now()-downAt>15000
 const warn=fileFails>4?'Not saved to the file. Press File, Choose map file':bad?fails>5?'Not saved! Use File, Save a copy':'Not saved! Keep this page open':stale?'The editor was updated. Reload this page':wrong?'Wrong password. Press Settings and type it again':failed&&m&&!want?'Sync failed. Saved on this computer':lost?D?'No connection. Saved on this computer':'No connection. Reload this page to try again':''
 const t=warn||(!D?online?'Connecting…':'':copyT||writing||down?.brush||down?.marked?'Saving…':LOCAL?!file?'Saved in this browser only':changed||filing?'Saving…':'Saved to '+file.name:!online||!m&&!ws?'Saved':!up||want?m<0&&!want?owed?'Saved. Not synced yet':'Saved and synced':'Syncing…':changed||wait?'Saved. Not synced yet':'Saved online')
 const e=$('#saved');if(e.textContent!=t)e.textContent=t;e.className=warn?'warn':'';$('#sync').hidden=!online||!m}
function save(){if(!changed)sentAt=Date.now();changed=true;copySoon();if(tries>5)connect()} // the interval starts at the first unsent edit
// Closing right after an edit: too late for a normal save, so keep it where it can be written at once.
addEventListener('pagehide',()=>{if(auto())tick(true);if(D&&(copyT||writing||bad))try{localStorage.setItem('late',whole(content()))}catch{}})
addEventListener('beforeunload',e=>{if(bad)e.preventDefault()})

// ---- other people's changes
function remote(op){if(group&&!down)for(const id in op.lines||{})group.pts.delete(+id);for(const s of new Set([...undo,...redo]))SYNC.apply(s,{...op,H:s.H===H?null:op.H,F:s.F===F?null:op.F,G:s.G===G?null:op.G}) // undo then takes back only your own work
 const d=SYNC.apply({...D,H,F,G},op,base);D.items=d.items;D.lines=d.lines;D.area=d.area;if(sel&&!find(sel)){sel=null;pt=-1;down=null}
 cut();relook();paintLand(view);contours();things();if(!/INPUT|TEXTAREA/.test(document.activeElement?.tagName)||!$('#side').contains(document.activeElement)||!sel)side();changed=true;ask()}
function send(m){if(ws?.readyState==1)ws.send(JSON.stringify(m))}
const hex=t=>[...new TextEncoder().encode(t)].map(b=>b.toString(16).padStart(2,'0')).join('') // any letters are allowed in the password
// The only door to the server. With sync off, or between presses of Sync now, it stays shut. A page with no map yet may always fetch it.
function connect(){if(!online||ws||wrong||stale||!(auto()||want||!D))return;want||=!D;wait=Date.now();let w;try{w=ws=new WebSocket(location.origin.replace('http','ws')+'/live',['map',hex(online)])}catch{return drop(true)}
 w.onopen=()=>send({t:'hello',name:LS('name')||'Guest'});w.onmessage=e=>{line=line.then(()=>w==ws&&got(JSON.parse(e.data))).catch(x=>{console.error(x);if(w==ws)drop()})};w.onclose=e=>{if(w==ws)drop(e.code==4001)};status()}
function hang(){const j=job;job=null;if(up)downAt=Date.now();const w=ws;ws=null;up=false;wait=0;people=[];who();try{w?.close()}catch{}status();if(j)jobLost(j)}
// 5 tries in about 30 seconds, then only when something happens: an edit, the internet or the tab coming back, or Sync now
function drop(key){failed=want&&!!D&&!auto()&&!key;want=false;hang();if(key){wrong=true;joinUp()}else if(tries++<5)setTimeout(()=>{if(!document.hidden)connect()},500*2**tries);status()}
// Always starts fresh, so it also gets the other person's changes when the old connection had died unnoticed.
function syncNow(){if(want||wait||!D)return;hang();want=true;connect()}
function done(){if(job?.sent)return;if(job){if(!job.last&&SYNC.diff(base,mine())){job.last=1;return tick(true)}const{t,k,over}=job;job.sent=1;wait=Date.now();send({t,k,over});return status()}want=false;if(!auto())hang();status()}
addEventListener('online',()=>{tries=0;ws?drop():connect()});document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(bad)copySoon();if(!up)downAt=Date.now();tries=0;connect()})
async function got(m){
 if(m.t=='welcome')return welcome(m)
 if(m.t=='snaps'){snaps=m.snaps;if(job?.sent&&job.t=='snap'&&m.by==me){job=null;wait=0;if(m.full)choose();else note('Snapshot saved online.');done()}return panel()}
 if(m.t=='opened'&&job?.sent){job=null;wait=0;done();if(m.map)await restore(m.map);else note('This snapshot is no longer online.');return panel()}
 if(m.t=='people'){people=m.people;return who()}
 if(m.t=='op'&&up){const own=m.by==me,my=!own&&SYNC.diff(base,mine()),w=ws;if(my&&clash(m.op,my)&&!await keepTheirs(SYNC.apply(SYNC.clone(base),m.op),w))return;if(!own)remote(m.op);SYNC.apply(base,m.op);rev=m.rev;copySoon();if(own&&!job?.sent){wait=0;done()}}}
// Both changed the same thing, to different values.
const clash=(a,b)=>a.area&&b.area&&''+a.area!=''+b.area||['items','lines'].some(K=>Object.keys(a[K]||{}).some(id=>b[K]&&id in b[K]&&JSON.stringify(a[K][id])!=JSON.stringify(b[K][id])))||['H','F','G'].some(g=>{const v=a[g]||[],w=b[g]||[],s=new Map();for(let i=0;i<v.length;i+=2)s.set(v[i],v[i+1]);for(let i=0;i<w.length;i+=2)if(s.has(w[i])&&s.get(w[i])!=w[i+1])return true})
async function keep(text){try{await store.put('snap-'+Date.now(),text);kept=await store.list();return true}catch{return false}}
// Yours will replace theirs, so their version is kept first. False: do not go on.
async function keepTheirs(d,w){if(!await keep(JSON.stringify(SYNC.pack(d)))){if(w==ws)drop();return false}if(w!=ws)return false;say('You both changed the same thing. Yours is used. The other version is under Snapshots.');panel();return true}
async function welcome(m){if(m.v!=SYNC.V){stale=true;return hang()}if(D&&!auto()&&!want)return hang();me=m.you;snaps=m.snaps;panel()
 const hub=SYNC.unpack(m.map),w=ws
 if(!D){unpack(m.map);begin()}
 else if(base&&room==m.room){if(rev<=m.rev){const op=SYNC.diff(base,hub),my=op&&SYNC.diff(base,mine())
   if(my&&clash(op,my)&&!await keepTheirs(hub,w))return
   if(op)remote(op)}}
 else{if(SYNC.diff(mine(),hub)){if(!await keep(content()+'}')){drop();return say('Could not keep a copy of your map, so the online map was not opened.')}if(w!=ws)return
  base=SYNC.clone(mine());remote(SYNC.diff(base,hub));say('Now showing the online map. Your own map is kept under Snapshots.')}}
 base=hub;room=m.room;rev=m.rev;up=true;wait=0;failed=false;changed=true;tries=0;copySoon();panel();if(want)tick(true)}
// Runs on this computer only. It sends what changed, at most once per interval, and sends nothing when nothing changed. `now` skips the interval.
function tick(now){const t=Date.now();if(t-beat>5000){downAt=t;tries=0;if(!document.hidden)connect()}beat=t;status(); // a long gap means the computer slept: start the 15 seconds again
 if(wait&&Date.now()-wait>20000)return drop() // no answer
 if(!up||!D||!(auto()||want)||!now&&(wait||Date.now()-sentAt<mode()*1000||!changed))return
 changed=false;const op=SYNC.diff(base,mine());if(!op){if(want)done();return status()}
 wait=sentAt=Date.now();send({t:'tick',op});status()}
setInterval(()=>tick(),250)
function who(){$('#who').textContent=people.length?'Working now: '+people.map(p=>p.id==me?'You':p.name).join(', '):''}

// ---- snapshots
const day=t=>new Date(t).toLocaleString([],{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
const note=t=>{if(t)say(t);$('#s-say').textContent=t},shared=()=>online&&mode()&&!wrong&&!stale
// Online snapshots: the newest edits are sent first, then the request. Without a connection it opens one, and closes it again when sync is only by button.
function request(j){if(job)return;job=j;want=true;note(j.t=='snap'?'Saving…':'Loading…');panel();if(!ws)connect();else if(up&&!wait)tick(true)}
function choose(){choosing=true;note('5 snapshots are online. Choose the one to replace.')}
function jobLost(j){if(j.t=='snap')snapshot('The online map could not be used. ');else{note('The online map could not be used. The snapshot was not loaded.');panel()}}
async function snapshot(why=''){if(!D)return;note(why+(await keep(content()+'}')?'Snapshot saved on this computer.':'The snapshot was not saved.'));panel()}
function panel(){const on=shared(),pick=on&&choosing,row=(k,h,sub,o)=>`<div class="snap"><div><b>${h}</b>${sub}</div><button data-k="${esc(k)}"${o?' data-on="1"':''}${job?' disabled':''}>${pick?'Replace':'Load'}</button></div>`
 $('#s-about').textContent=(on?'Loading one changes the map for both of you.':'Loading one replaces your map.')+' The map you have now is copied to this computer first.'
 $('#s-save').textContent=pick?'Cancel':on?'Save snapshot online':'Save snapshot on this computer';$('#s-save').disabled=!!job
 $('#s-list').innerHTML=(on?`<h2>Online, 5 at most</h2>${!snaps?'<p>Press Sync now to see them.</p>':snaps.map(s=>row(s.k,day(s.at),`<p>Saved by ${esc(s.by)}</p><p>${s.who.length?'Edited by '+s.who.map(([n,t])=>`${esc(n)} (last ${day(t)})`).join(', '):'No edits since the snapshot before'}</p>`,1)).join('')||'<p>None yet.</p>'}`:'')
  +(pick?'':`<h2>On this computer</h2>${hasLast||kept.includes('last')?row('last','Last save','<p>The map before your last change</p>'):''}${kept.filter(k=>k.startsWith('snap-')).sort().reverse().map(k=>row(k,day(+k.slice(5)),'')).join('')}`)}
async function restore(m){try{SYNC.unpack(m)}catch{return note('This copy could not be opened.')}if(!await keep(content()+'}'))return note('Not loaded, because the map you have now could not be copied first.');mark();unpack(m);sel=null;all();save();note('Loaded. The map you had is in the list on this computer. Undo also brings it back.');panel()}
$('#s-save').onclick=()=>{if(!shared())return snapshot();if(choosing){choosing=false;note('');return panel()}if(snaps?.length>4){choose();return panel()}request({t:'snap'})};$('#s-close').onclick=()=>$('#snaps').close()
$('#s-list').onclick=async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.on){const k=b.dataset.k,over=choosing;choosing=false;return request(over?{t:'snap',over:k}:{t:'open',k})}let m;try{m=await store.get(b.dataset.k)}catch{}m?restore(m):note('This copy could not be opened.')}

// ---- password, name and sync setting
function joinUp(){const j=$('#join'),f=j.firstElementChild,ready=online&&!wrong;f.name.value=LS('name')||'';f.pass.value='';$('#j-pass').hidden=ready;$('#j-sync').hidden=!ready;f.sync.value=mode();$('#j-h').textContent=ready?'Settings':'map2land';$('#j-ok').textContent=ready?'Done':'Open';$('#j-say').textContent=wrong?'Wrong password. Try again.':'';if(!j.open)j.showModal()}
$('#join').addEventListener('cancel',e=>{if(!D)e.preventDefault()});$('#join').addEventListener('close',()=>{if(!D&&(wrong||!online))setTimeout(joinUp)})
$('#join form').onsubmit=e=>{e.preventDefault();const f=e.target;LS('name',f.name.value.trim()||'Guest')
 if(!$('#j-pass').hidden){online=f.pass.value.trim();if(!online)return $('#j-say').textContent='Type the password.';LS('password',online);wrong=false;tries=0;downAt=Date.now();connect()}
 else if(up)send({t:'hello',name:LS('name')});$('#join').close();status()}
$('#join form').sync.onchange=e=>{LS('sync',+e.target.value);tries=0;failed=false;downAt=Date.now();if(auto()||!D)connect();else if(!up||!wait){want=false;hang()}status()}
$('#share').onclick=joinUp;$('#sync').onclick=syncNow;$('#snapshot').onclick=()=>{choosing=false;note('');panel();$('#snaps').showModal()}

// ---- start
async function open_(){if(navigator.locks&&!await new Promise(ok=>navigator.locks.request('valley-map',{ifAvailable:true},l=>{ok(!!l);return l&&new Promise(()=>{})})))return say('The map is already open in another tab. Close one of them, then reload this page.')
 try{kept=await store.list()}catch{}navigator.storage?.persist?.()
 let m=null,broken=false;try{m=await store.get('now')}catch{broken=true}
 const late=LS('late');if(late&&!broken)m=late
 if(m)try{unpack(m);const s=m.sync;owed=true;if(s?.room){owed=!!s.back;room=s.room;rev=s.rev;base=SYNC.clone(mine());if(s.back&&!m.grid)SYNC.renumber(s.back);if(s.back)SYNC.apply(base,s.back)}const c=content();prev={c,s:JSON.stringify(m)}}catch{D=undefined;broken=true}
 if(broken){bad=true;online=null;return say('The saved map could not be read. It was not changed.')}
 if(LOCAL){if(D)begin();if(late)copySoon();return fileStart()}
 online=LS('password');if('serviceWorker'in navigator&&location.protocol=='https:')navigator.serviceWorker.register('sw.js').catch(()=>{})
 if(D){begin();if(late)copySoon()}if(!online||!LS('name'))joinUp();connect();status()}
