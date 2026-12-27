// Saving and syncing one map. Save: every change is kept on this computer, by itself. Sync: my changes go online and the changes of others come here.
// `base` is the last map this page and the online map agreed on. What differs from it is what still has to be sent. file.js has the same idea for the file: `fileBase`.
const $=q=>document.querySelector(q),LS=(k,v)=>{try{return v===undefined?JSON.parse(localStorage.getItem(k)):v===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch{return null}}
let base=null,room=null,rev=0,ws=null,up=false,wait=0,want=false,look=false,owed=false,failed=false,paused='',stale=false,fails=0,snaps=null,job=null,choosing=false,downAt=Date.now(),beat=Date.now(),changed=false,me=null,people=[],online=null,kept=[],tries=0,sentAt=0,copyT=0,copying=null,bad=false,prev=null,wrong=false,hasLast=false,writing=false,line=Promise.resolve()
// Opened from disk, the page has the same maps and folder, but no online maps.
const LOCAL=location.protocol=='file:'
// The maps this browser knows: {id: {name, file, net: is online, lock: {by, mine}, deleted, from, at: last sync}}, and the one that is open.
let maps=LS('maps')||{},map=LS('map')
const rec=()=>maps[map]||{},put=(id,o)=>{maps[id]={...maps[id],...o};LS('maps',maps);status()},frozen=()=>!!rec().deleted||!!rec().lock&&!rec().lock.mine
// Says who this browser is. Only the server sees it. It decides who holds a lock, so a name alone is not enough.
const token=()=>{let t=LS('token');if(!t)LS('token',t=crypto.randomUUID());return t},named=()=>LS('name')||'Guest'
// How this computer syncs: 0 = off, -1 = only when Sync now is pressed, otherwise the seconds between sends while editing. View, zoom and tools are never sent, only the map.
const mode=()=>LS('sync')??(online?-1:0),auto=()=>mode()>0
const mine=()=>SYNC.quant({...D,H,F,G})

// Copies are kept in this browser's own storage.
const idb=(mode,f)=>new Promise((ok,no)=>{const o=indexedDB.open('valley-map',1);o.onupgradeneeded=()=>o.result.createObjectStore('kv');o.onerror=()=>no(o.error);o.onsuccess=()=>{const t=o.result.transaction('kv',mode),r=f(t.objectStore('kv'));t.oncomplete=()=>{o.result.close();ok(r.result)};t.onerror=t.onabort=()=>{o.result.close();no(t.error)}}})
const store={get:async k=>JSON.parse(await idb('readonly',s=>s.get(k))||'null'),put:(k,v)=>idb('readwrite',s=>s.put(v,k)),list:async()=>(await idb('readonly',s=>s.getAllKeys())).filter(k=>k.startsWith(`snap:${map}:`))}

function content(){return JSON.stringify(SYNC.pack({...D,H,F,G})).slice(0,-1)}
function copySoon(){clearTimeout(copyT);copyT=setTimeout(()=>{copyT=0;copying=(copying||Promise.resolve()).then(copy)},400);status()}
// `back` turns this copy into `base` or `fileBase` again, so changes made offline still combine after the page is closed and opened.
const whole=c=>{const m=mine(),back=base&&SYNC.diff(m,base);owed=!base||!!back;return c+`,"id":${JSON.stringify(map)},"sync":${JSON.stringify(room?{room,rev,back}:null)},"file":${JSON.stringify(fileBase?{back:SYNC.diff(m,fileBase)}:null)}}`}
// A failed save is tried 5 more times, then once at each edit or when the tab comes back. The warning stays until a save works.
async function copy(){if(!D)return;writing=true;const c=content(),s=whole(c)
 try{if(prev&&prev.c!=c){await store.put('last:'+map,prev.s);hasLast=true}await store.put('now:'+map,s);prev={c,s};bad=false;fails=0;if(!copyT)localStorage.removeItem('late')}catch{bad=true;if(fails++<5){clearTimeout(copyT);copyT=setTimeout(copySoon,3000)}}writing=false;status()}
const day=t=>new Date(t).toLocaleString([],{...(new Date(t).toDateString()!=new Date().toDateString()&&{day:'numeric',month:'short'}),hour:'2-digit',minute:'2-digit'})
// The bar says two things: is it saved on this computer, and is it synced. One button beside it when the user has to do something.
// Warnings are only for things that really failed. A short break in the connection is not one: it must last 15 seconds.
function status(){const m=mode(),r=rec(),lost=online&&(m>0||!D)&&map&&!up&&(!ws||wait)&&Date.now()-downAt>15000,theirs=r.lock&&!r.lock.mine
 const warn=bad?fails>5?'Not saved! Use File, Save a copy':'Not saved! Keep this page open':stale?'The editor was updated. Reload this page':fileClash?'You and the file changed the same thing. Not saved to the file':fileFails>4?'Not saved to the file. Choose the folder again':wrong?'Wrong password. Press Settings and type it again':r.deleted?`${r.deleted.by} deleted this map`+(owed&&D?'. Your changes are not sent':''):paused?`You and ${paused} changed the same thing. Sync waits`:theirs&&owed&&D?`Locked by ${r.lock.by}. Your changes are not sent`:failed&&m&&!want?'Sync failed. Saved on this computer':lost?D?'No connection. Saved on this computer':'No connection. Reload this page to try again':''
 const save=copyT||writing||down?.brush||down?.marked||dir&&file&&fileDirty?'Saving…':file?'Saved on this computer':'Saved in this browser only',net=!online||!m?'':want||wait?'Syncing…':theirs?'Locked by '+r.lock.by:!r.net?'Not online yet':owed?'Not synced yet':r.at?'Synced '+day(r.at):''
 const t=warn||(!D?map&&online?'Opening…':'':net?save+' · '+net:save),e=$('#saved');if(e.textContent!=t)e.textContent=e.title=t;e.className=warn?'warn':''
 const a=fileClash?['Choose',fileChoose]:r.deleted?['Restore',()=>act('restore')]:paused?['Choose',syncNow]:theirs&&D?['Make my locked copy',()=>makeCopy(true)]:!D||!window.showDirectoryPicker?null:askDir?['Allow folder',allowFolder]:!file||fileFails>4?['Choose folder',pickFolder]:null,b=$('#act');b.hidden=!a;b.onclick=a?.[1];if(a&&b.textContent!=a[0])b.textContent=a[0]
 const n=map&&r.name?`Map: ${esc(r.name)} ▾<small>${esc(r.file)}.json${r.lock?.mine?', locked by you':''}</small>`:'Maps ▾';if($('#map').dataset.t!=n)$('#map').innerHTML=$('#map').dataset.t=n
 $('#sync').hidden=!online||!m||!D;$('#compare').hidden=$('#sync').hidden||!r.net||frozen();$('#undo').inert=$('#redo').inert=$('#file').inert=$('#snapshot').inert=!D
 const z=frozen();if(D&&status.z!==z){status.z=z;if(z){draft=null;down=null;setTool('select')}else side();for(const b of document.querySelectorAll('#tools button'))b.disabled=z&&!['select','measure'].includes(b.dataset.t);buttons()}}
function save(){if(!changed)sentAt=Date.now();changed=fileDirty=owed=true;copySoon();if(tries>5)connect()} // the interval starts at the first unsent edit
// Closing right after an edit: too late for a normal save, so keep it where it can be written at once.
addEventListener('pagehide',()=>{if(auto())tick(true);if(D&&(copyT||writing||bad))try{localStorage.setItem('late',whole(content()))}catch{}})
addEventListener('beforeunload',e=>{if(bad)e.preventDefault()})

// ---- other people's changes
// Shows a finished, joined map in place of the one on screen. Undo then still takes back only your own work.
function install(d){const op=SYNC.diff(mine(),d);if(!op)return;if(group&&!down)for(const id in op.lines||{})group.pts.delete(+id);for(const s of new Set([...undo,...redo]))SYNC.apply(s,{...op,H:s.H===H?null:op.H,F:s.F===F?null:op.F,G:s.G===G?null:op.G})
 const n=SYNC.apply({...D,H,F,G},op);D.items=n.items;D.lines=n.lines;D.area=n.area;if(sel&&!find(sel)){sel=null;pt=-1;down=null}
 cut();relook();paintLand(view);contours();things();if(!/INPUT|TEXTAREA/.test(document.activeElement?.tagName)||!$('#side').contains(document.activeElement)||!sel)side();changed=fileDirty=true;ask();copySoon()}
function send(m){if(ws?.readyState==1)ws.send(JSON.stringify(m))}
const hex=t=>[...new TextEncoder().encode(t)].map(b=>b.toString(16).padStart(2,'0')).join('') // any letters are allowed in the password
// Everything about the list of maps: list, add, lock, unlock, rename, delete, restore. Throws without a connection.
async function post(m){const r=await(await fetch('/maps',{method:'POST',headers:{'X-Password':hex(online)},body:JSON.stringify({by:named(),token:token(),...m})})).json();if(r.error=='password'){drop(true);throw Error('password')}return r}
const learn=(id,m)=>put(id,{name:m.name,lock:m.lock||null,deleted:m.deleted||null,net:1})
// The only door to the server. With sync off, or between presses of Sync now, it stays shut. A page with no map yet may always fetch it.
async function connect(){if(!online||!map||ws||wrong||stale||paused&&!want||!(auto()||want||!D))return;want||=!D;wait=Date.now();let w=ws={close(){}};status()
 // A map that is not online yet goes there first, exactly as `base`. If the answer is lost, the same map is sent again, so nothing is mixed up.
 if(!rec().net){if(!D){want=false;return hang()}
  try{if(!room){base=SYNC.clone(mine());room=crypto.randomUUID();rev=0;await copy()}const r=rec(),a=await post({do:'add',id:map,room,name:r.name,file:r.file,from:r.from,lock:r.locking,map:SYNC.pack(base)});if(w!=ws)return
   if(a.error=='exists'){base=room=null;put(map,{net:1})}else if(a.error){want=false;hang();return say('This map could not be put online.')}else{learn(map,a);put(map,{locking:0})}}catch(x){if(w==ws)drop();return}}
 try{w=ws=new WebSocket(location.origin.replace('http','ws')+'/live?map='+map,['map',hex(online)])}catch{return drop()}
 w.onopen=()=>send({t:'hello',name:named(),token:token()});w.onmessage=e=>{line=line.then(()=>w==ws&&got(JSON.parse(e.data))).catch(x=>{console.error(x);if(w==ws)drop()})}
 w.onclose=e=>{if(w!=ws)return;if(e.code!=4004)return drop(e.code==4001);want=false;hang();put(map,{net:0});if(D)say('This map is not online any more. Sync now puts it there again.');else{map=null;LS('map',null);openList()}};status()}
function hang(){const j=job;job=null;look=false;if(up)downAt=Date.now();const w=ws;ws=null;up=false;wait=0;people=[];who();try{w?.close()}catch{}status();if(j)jobLost(j)}
// 5 tries in about 30 seconds, then only when something happens: an edit, the internet or the tab coming back, or Sync now
function drop(key){failed=want&&!!D&&!auto()&&!key;want=false;hang();if(key){wrong=true;joinUp()}else if(tries++<5)setTimeout(()=>{if(!document.hidden)connect()},500*2**tries);status()}
// Always starts fresh, so it also gets the other person's changes when the old connection had died unnoticed.
function syncNow(){if(want||wait||!D||!online)return;hang();paused='';want=true;connect()}
function done(){if(job?.sent)return;put(map,{at:Date.now()});if(job){const j=job;if(!frozen()&&!j.last&&SYNC.diff(base,mine())){j.last=1;return tick(true)}
  if(j.run){job=null;want=false;if(!auto())hang();return j.run()}const{t,k,over}=j;j.sent=1;wait=Date.now();send({t,k,over});return status()}want=false;if(!auto())hang();status()}
addEventListener('online',()=>{tries=0;ws?drop():connect()});document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(bad)copySoon();if(!up)downAt=Date.now();tries=0;connect()})
async function got(m){
 if(m.t=='welcome')return welcome(m)
 if(m.t=='state')return learn(map,m)
 if(m.t=='refused'){learn(map,m);want=false;hang();connect();return say(m.deleted?`Not sent: ${m.deleted.by} deleted this map.`:`Not sent: this map is locked by ${m.lock.by}.`)}
 if(m.t=='snaps'){snaps=m.snaps;if(job?.sent&&job.t=='snap'&&m.by==me){job=null;wait=0;if(m.full)choose();else note('Snapshot saved online.');done()}return panel()}
 if(m.t=='opened'&&job?.sent){job=null;wait=0;done();if(m.map)await restore(m.map);else note('This snapshot is no longer online.');return panel()}
 if(m.t=='people'){people=m.people;return who()}
 if(m.t=='op'&&up){const own=m.by==me,hub=SYNC.apply(SYNC.clone(base),m.op),again=()=>{hang();want=true;connect()};if(m.rev>rev+1)return again()
  if(!own){const r=SYNC.merge(base,mine(),hub);if(r.conflicts.length){if(want)return again();paused=people.find(p=>p.id==m.by)?.name||'Somebody';return hang()}install(r.result)}
  base=hub;rev=m.rev;copySoon();if(own&&!job?.sent){wait=0;done()}}}
async function keep(text){try{await store.put(`snap:${map}:${Date.now()}`,text);kept=await store.list();return true}catch{return false}}
async function welcome(m){if(m.v!=SYNC.V){stale=true;return hang()}learn(map,m);if(D&&!auto()&&!want)return hang();me=m.you;snaps=m.snaps
 const hub=SYNC.unpack(m.map),other=m.who.map(p=>p[0]).find(n=>n!=named())||'',agree=()=>{base=hub;room=m.room;rev=m.rev}
 if(!D){unpack(m.map);agree();begin();if(dir)link()}
 else if(m.deleted){want=false;return hang()}
 else if(!base||room!=m.room){if(SYNC.diff(mine(),hub)){want=false;hang()
   const n=await question('Which map is the right one?','This map and the online map are different, and this browser does not know which one is newer. The other one is kept under Snapshots.',['Use the online map','Use the map on this computer']);if(!n)return
   const was=SYNC.clone(mine());if(!await keep(n.i?JSON.stringify(m.map):content()+'}'))return say('Could not keep a copy, so nothing was changed.');if(!n.i){if(SYNC.diff(was,mine()))return syncNow();install(hub)};agree();save();return syncNow()}agree()}
 else if(rev<=m.rev){const r=SYNC.merge(base,mine(),hub),n=r.conflicts.length
  if(n&&frozen()){want=false;hang();return say(`${m.lock.by} changed the same things as you. Your map stays as it is. Make a copy to go on with it.`)}
  if(n&&!want){paused=other||'Somebody';return hang()}
  if(n||look){const same=!SYNC.diff(mine(),hub);want=false;hang();if(same){connect();return say('There is nothing to sync. Both maps are the same.')}if(n)paused=other||'Somebody'
   return compare({base,theirs:hub,names:['Mine','After sync',other?other+'’s':'Online'],title:n?'You both changed the same thing':'What Sync now will do',go:'Sync this result',use:d=>{install(d);agree();copySoon();syncNow()}})}
  install(r.result);agree()}
 else agree()
 up=true;wait=0;failed=false;changed=true;tries=0;copySoon();panel();if(want)tick(true)}
// Runs on this computer only. It sends what changed, at most once per interval, and sends nothing when nothing changed. `now` skips the interval.
function tick(now){const t=Date.now();if(t-beat>5000){downAt=t;tries=0;if(!document.hidden)connect()}beat=t;status() // a long gap means the computer slept: start the 15 seconds again
 if(wait&&Date.now()-wait>20000)return drop() // no answer
 if(!up||!D||!(auto()||want)||!now&&(wait||Date.now()-sentAt<mode()*1000||!changed))return
 changed=frozen();const op=changed?null:SYNC.diff(base,mine());if(!op){if(want)done();return status()}
 wait=sentAt=Date.now();send({t:'tick',rev,op});status()}
setInterval(()=>tick(),250)
function who(){$('#who').textContent=people.length?'Working now: '+people.map(p=>p.id==me?'You':p.name).join(', '):''}

// ---- snapshots
const note=t=>{if(t)say(t);$('#s-say').textContent=t},shared=()=>online&&mode()&&!wrong&&!stale&&rec().net&&!frozen()
// The newest edits are sent first, then the request. Without a connection it opens one, and closes it again when sync is only by button. `run` is called after a sync that worked.
function request(j){if(job)return;job=j;want=true;paused='';if(j.t)note(j.t=='snap'?'Saving…':'Loading…');panel();if(!ws)connect();else if(up&&!wait)tick(true)}
function choose(){choosing=true;note('5 snapshots are online. Choose the one to replace.')}
function jobLost(j){if(j.run)say('Not done, because the map could not be synced first.');else if(j.t=='snap')snapshot('The online map could not be used. ');else{note('The online map could not be used. The snapshot was not loaded.');panel()}}
async function snapshot(why=''){if(!D)return;note(why+(await keep(content()+'}')?'Snapshot saved on this computer.':'The snapshot was not saved.'));panel()}
function panel(){const on=shared(),pick=on&&choosing,row=(k,h,sub,o)=>`<div class="snap"><div><b>${h}</b>${sub}</div><button data-k="${esc(k)}"${o?' data-on="1"':''}${job||frozen()?' disabled':''}>${pick?'Replace':'Load'}</button></div>`
 $('#s-about').textContent=(on?'Loading one replaces your map. The others get it at your next sync.':'Loading one replaces your map.')+' The map you have now is copied to this computer first.'
 $('#s-save').textContent=pick?'Cancel':on?'Save snapshot online':'Save snapshot on this computer';$('#s-save').disabled=!!job
 $('#s-list').innerHTML=(on?`<h2>Online, 5 at most</h2>${!snaps?'<p>Press Sync now to see them.</p>':snaps.map(s=>row(s.k,day(s.at),`<p>Saved by ${esc(s.by)}</p><p>${s.who.length?'Edited by '+s.who.map(([n,t])=>`${esc(n)} (last ${day(t)})`).join(', '):'No edits since the snapshot before'}</p>`,1)).join('')||'<p>None yet.</p>'}`:'')
  +(pick?'':`<h2>On this computer</h2>${hasLast?row('last:'+map,'Last save','<p>The map before your last change</p>'):''}${[...kept].sort().reverse().map(k=>row(k,day(+k.split(':')[2]),'')).join('')}`)}
async function restore(m){if(frozen())return;try{SYNC.unpack(m)}catch{return note('This copy could not be opened.')}if(!await keep(content()+'}'))return note('Not loaded, because the map you have now could not be copied first.');mark();unpack(m);sel=null;all();save();note('Loaded. The map you had is in the list on this computer. Undo also brings it back.');panel()}
$('#s-save').onclick=()=>{if(!shared())return snapshot();if(choosing){choosing=false;note('');return panel()}if(snaps?.length>4){choose();return panel()}request({t:'snap'})};$('#s-close').onclick=()=>$('#snaps').close()
$('#s-list').onclick=async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.on){const k=b.dataset.k,over=choosing;choosing=false;return request(over?{t:'snap',over:k}:{t:'open',k})}let m;try{m=await store.get(b.dataset.k)}catch{}m?restore(m):note('This copy could not be opened.')}

// ---- password, name and sync setting
function joinUp(){const j=$('#join'),f=j.firstElementChild,ready=online&&!wrong;f.name.value=LS('name')||'';f.pass.value='';$('#j-pass').hidden=ready;$('#j-sync').hidden=!ready;f.sync.value=mode();$('#j-h').textContent=ready?'Settings':'map2land';$('#j-ok').textContent=ready?'Done':'Open';$('#j-say').textContent=wrong?'Wrong password. Try again.':'';if(!j.open)j.showModal()}
$('#join').addEventListener('cancel',e=>{if(!D)e.preventDefault()});$('#join').addEventListener('close',()=>{if(!D&&(wrong||!online))setTimeout(joinUp)})
$('#join form').onsubmit=e=>{e.preventDefault();const f=e.target;LS('name',f.name.value.trim()||'Guest')
 if(!$('#j-pass').hidden){online=f.pass.value.trim();if(!online)return $('#j-say').textContent='Type the password.';LS('password',online);wrong=false;tries=0;downAt=Date.now();connect()}
 else if(up)send({t:'hello',name:named(),token:token()});$('#join').close();if(!map&&!$('#list').open)openList();status()}
$('#join form').sync.onchange=e=>{LS('sync',+e.target.value);tries=0;failed=false;paused='';downAt=Date.now();if(auto()||!D)connect();else if(!up||!wait){want=false;hang()}status()}
$('#share').onclick=joinUp;$('#sync').onclick=syncNow;$('#compare').onclick=()=>{if(want||wait)return;syncNow();look=true};$('#snapshot').onclick=()=>{choosing=false;note('');panel();$('#snaps').showModal()}

// ---- start
// Before there was a list, this browser had one map. It becomes "Valley", the first online map; opened from disk, it is a map of its own. Old copies are removed last.
async function moveOld(){if(map||LS('maps'))return;const keys=await idb('readonly',s=>s.getAllKeys());if(!keys.includes('now'))return;const id=LOCAL?crypto.randomUUID():'valley',old=LOCAL&&await idb('readonly',s=>s.get('file')),t=k=>k.startsWith('snap-')?`snap:${id}:${k.slice(5)}`:k+':'+id,mv=keys.filter(k=>k=='now'||k=='last'||k.startsWith('snap-'))
 for(const k of mv){let v=await idb('readonly',s=>s.get(k));if(LOCAL&&k=='now')v=JSON.stringify({...JSON.parse(v),sync:null});await store.put(t(k),v)}
 const late=LS('late');if(late&&!late.id)LS('late',{...late,id,...(LOCAL&&{sync:null})})
 const file=old?old.name.replace(/\.json$/,''):LOCAL?'my-map':'valley';put(id,{name:LOCAL?file:'Valley',file,net:LOCAL?0:1});LS('map',map=id);for(const k of mv)await idb('readwrite',s=>s.delete(k))}
async function open_(){if(navigator.locks&&!await new Promise(ok=>navigator.locks.request('valley-map',{ifAvailable:true},l=>{ok(!!l);return l&&new Promise(()=>{})})))return say('The editor is already open in another tab. Close one of them, then reload this page.')
 navigator.storage?.persist?.();$('.end').inert=false
 let m=null,broken=false;try{await moveOld();if(map){kept=await store.list();hasLast=!!await idb('readonly',s=>s.getKey('last:'+map));m=await store.get('now:'+map)}}catch{broken=true}
 const late=LS('late');if(late&&!broken&&late.id==map)m=late
 if(m)try{unpack(m);const s=m.sync,at=mine(),from=k=>{const b=SYNC.clone(at);if(k&&!m.grid)SYNC.renumber(k);return k?SYNC.apply(b,k):b};owed=true;if(s?.room){owed=!!s.back;room=s.room;rev=s.rev;base=from(s.back)}if(m.file)fileBase=from(m.file.back);prev={c:content(),s:JSON.stringify(m)}}catch{D=undefined;broken=true}
 if(broken){bad=true;online=null;$('#map').disabled=true;return say('The saved map could not be read. It was not changed.')}
 if(D){begin();if(late)copySoon()}
 if(LOCAL)$('#share').hidden=true;else{online=LS('password');if('serviceWorker'in navigator&&location.protocol=='https:')navigator.serviceWorker.register('sw.js').catch(()=>{})}
 await folderStart();if(!LOCAL&&(!online||!LS('name')))joinUp();else if(!map)openList();else if(LS('syncAfter')){LS('syncAfter',null);syncNow()}connect();status()}
