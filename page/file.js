// The folder and the list of maps. Each map is one file in the folder, and an AI edits the same file. Without a folder the maps stay in this browser.
// `fileBase` is the last map that this page and the file agreed on. It has nothing to do with `base`, which belongs to the online map.
let dir=null,askDir=null,file=null,fileBase=null,fileDirty=false,fileClash=false,fileFails=0,seen=0,busy=false
const slug=n=>n.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,60)||'map'

// Asks one thing. Gives {i: number of the button, text}, or null when the user closes it.
function question(title,text,buttons,value){const d=$('#q'),f=d.firstElementChild,i=f.elements.text;$('#q-h').textContent=title;$('#q-text').textContent=text;$('#q-in').hidden=value==null;i.value=value??'';$('#q-row').innerHTML=[...buttons,'Cancel'].map((b,i)=>`<button value="${i}">${esc(b)}</button>`).join('')
 return new Promise(ok=>{d.returnValue='';d.onclose=()=>{const n=d.returnValue;ok(n===''||+n==buttons.length||value!=null&&!i.value.trim()?null:{i:+n,text:i.value.trim()})};d.showModal();if(value!=null)i.select()})}

// ---- the map file
async function write(h,d,at,id=map){const w=await h.createWritable();await w.write(JSON.stringify({...SYNC.pack(d),id}));if(at!=null&&(await h.getFile()).lastModified!=at){await w.abort();return false}await w.close();return true}
// Once a second: take in what somebody else changed in the file, then write what was changed here.
async function fileTick(){if(!file||busy||!D||down||fileClash||$('#cmp').open||fileFails>4&&!fileDirty)return;busy=true
 try{const h=file,f=await h.getFile()
  if(f.lastModified!=seen){const m=JSON.parse(await f.text());if(m.id&&m.id!=map){file=null;throw Error('another map')}
   const hub=SYNC.unpack(m),r=SYNC.merge(fileBase,mine(),hub);if(r.conflicts.length){fileClash=true;busy=false;return status()}
   const news=!!SYNC.diff(fileBase,hub);install(r.result);fileBase=hub;seen=f.lastModified;if(news)copySoon()}
  if(fileDirty){fileDirty=false;const next=SYNC.clone(mine());if(SYNC.diff(fileBase,next)){if(await write(h,next,seen)){fileBase=next;seen=0;copySoon()}else fileDirty=true}} // seen=0: read it back, which also catches a change made at the same moment
  fileFails=0}catch(x){console.warn(x);fileDirty=++fileFails<5}
 busy=false;status()} // after 5 failures it waits for the next edit
setInterval(fileTick,1000)
// The page and the file changed the same thing. Until the user chooses, the file is not written.
async function fileChoose(){try{const f=await file.getFile(),hub=SYNC.unpack(JSON.parse(await f.text())),use=d=>{install(d);fileBase=hub;seen=f.lastModified;fileDirty=true;fileClash=false;copySoon();fileTick()}
 const r=SYNC.merge(fileBase,mine(),hub);r.conflicts.length?compare({base:fileBase,theirs:hub,names:['Mine','Result','The file'],title:'You and the file changed the same thing',go:'Use this result',use}):use(r.result)}catch(x){console.warn(x);say('The map file could not be read.')}}

// ---- the folder
async function scan(){const o={maps:[],names:new Set};for await(const[n,h]of dir.entries()){o.names.add(n.toLowerCase());if(h.kind=='file'&&n.endsWith('.json')&&!n.endsWith('.start.json'))try{const f=await h.getFile(),m=JSON.parse(await f.text());SYNC.unpack(m);o.maps.push({n,h,m,id:m.id,at:f.lastModified})}catch{}}return o}
// Most computers see Valley.json and valley.json as the same file.
const freeFile=(name,names)=>{const used=n=>names?.has(n+'.json')||Object.entries(maps).some(([id,r])=>id!=map&&r.file?.toLowerCase()==n);let n=slug(name),k=n;for(let i=2;used(k);i++)k=n+'-'+i;return k}
// Finds or makes the file of the open map. A file is never written over without asking.
async function link(){file=null;fileClash=false;fileFails=0;while(busy)await new Promise(r=>setTimeout(r,50))
 try{const s=await scan();let r=rec(),f=s.maps.find(f=>f.id==map&&f.n==r.file+'.json')||s.maps.find(f=>f.id==map)||s.maps.find(f=>!f.id&&f.n==r.file+'.json'),ok=true
  if(f){const hub=SYNC.unpack(f.m);if(!D){unpack(f.m);begin()}
   if(!f.id||!fileBase){fileBase=null;if(SYNC.diff(mine(),hub)){const n=await question('Which map is the right one?',`${f.n} is already in this folder, and it is not the same as the map on the screen. The one you do not use is kept under Snapshots.`,['Use the map on the screen','Use the file',...(f.id?[]:['Keep both'])]);if(!n)return status()
     if(n.i==2)f=null;else{const was=SYNC.clone(mine());if(!await keep(n.i?content()+'}':JSON.stringify(f.m)))return say('Could not keep a copy, so nothing was changed.');if(n.i){if(SYNC.diff(was,mine()))return link();install(hub);save()}}}
    if(f){const d=SYNC.clone(mine());if(!await write(f.h,d,f.at))return link();fileBase=d}}
   if(f)put(map,{file:f.n.slice(0,-5)})}
  if(!f){if(!D)return;fileBase=null;if(s.names.has(r.file.toLowerCase()+'.json'))put(map,{file:freeFile(r.file,s.names)});f={h:await dir.getFileHandle(rec().file+'.json',{create:true})};const d=SYNC.clone(mine());await write(f.h,d);fileBase=d
   const start=await idb('readonly',s=>s.get('start:'+map));if(start){const w=await(await dir.getFileHandle(rec().file+'.start.json',{create:true})).createWritable();await w.write(start);await w.close()}}
  file=f.h;seen=0;fileDirty=true;copySoon();fileTick()}catch(x){console.warn(x);say('The folder could not be used. Choose it again.')}status()}
async function useFolder(h){dir=h;askDir=null;if(map)await link();if($('#list').open)showList()}
async function pickFolder(){let h;try{h=await showDirectoryPicker({id:'map2land',mode:'readwrite'})}catch(x){if(x.name!='AbortError')say('This folder could not be used.');return}const old=await idb('readonly',s=>s.get('folder'));if(old&&!await old.isSameEntry(h))fileBase=null;await idb('readwrite',s=>s.put(h,'folder'));await useFolder(h)}
async function allowFolder(){if(await askDir.requestPermission({mode:'readwrite'})=='granted')await useFolder(askDir)}
async function folderStart(){let h;try{h=await idb('readonly',s=>s.get('folder'))}catch{}if(!h)return;if(await h.queryPermission({mode:'readwrite'})=='granted')return useFolder(h);askDir=h}

// ---- the list
let found=[],listSay=''
async function openList(){$('#l-say').textContent='';listSay='';showList();if(!$('#list').open)$('#list').showModal()
 if(online&&!wrong)try{const r=await post({do:'list'});for(const[id,e]of Object.entries(r.maps)){learn(id,e);put(id,{file:maps[id].file??e.file,from:e.from})}}catch{listSay='No connection. You can open the maps that are on this computer.'}
 if(dir)try{found=(await scan()).maps}catch{}showList()}
function showList(){const live=[],gone=[],seen=new Set;for(const[id,r]of Object.entries(maps)){const f=found.find(f=>f.id==id&&f.n==r.file+'.json')||found.find(f=>f.id==id)||found.find(f=>!f.id&&f.n==r.file+'.json');if(f)seen.add(f.n);(r.deleted?gone:live).push([id,r])}
 const own=id=>{const r=maps[id],L=r.lock;return`<div class="row">${L&&!L.mine?'<button data-do="mylock">Make my locked copy</button>':L?'<button data-do="unlock">Unlock</button>':online?'<button data-do="lock">Lock</button>':''}<button data-do="rename"${r.net&&!L?.mine?' disabled title="Lock the map first"':''}>Rename</button><button data-do="copy">Copy</button><button data-do="delete"${L&&!L.mine?' disabled':''}>Delete</button></div>`}
 const row=([id,r],b,more='')=>`<div class="snap"><div><b>${esc(r.name)}</b><p>${[esc(r.file)+'.json',r.lock?r.lock.mine?'locked by you':'locked by '+esc(r.lock.by):'',r.from?'copy of '+esc(r.from):'',r.net?'':online?'not online yet':''].filter(Boolean).join(', ')}</p>${more}</div>${b}</div>`
 $('#l-say').textContent=listSay;$('#l-maps').innerHTML=live.sort((a,b)=>a[1].name.localeCompare(b[1].name)).map(e=>e[0]==map?row(e,'<span>Open now</span>',D?own(map):''):row(e,`<button data-open="${esc(e[0])}">Open</button>`)).join('')
  +found.filter(f=>!seen.has(f.n)).map(f=>row([0,{name:f.n.slice(0,-5),file:f.n.slice(0,-5),net:1}],`<button data-file="${esc(f.n)}">Open</button>`)).join('')
  +(gone.length?'<h2>Deleted maps</h2>'+gone.map(e=>row(e,`<button data-back="${esc(e[0])}">Restore</button>`)).join(''):'')||'<p>There are no maps yet. Make one here.</p>'
 $('#l-folder').textContent=dir?`Your maps are files in the folder "${dir.name}". The AI edits the files in it.`:window.showDirectoryPicker?'Choose a folder for your maps. The AI edits the files in it.':'This browser cannot save files in a folder. Your maps stay in this browser. Chrome and Edge can do it.'
 $('#l-pick').hidden=!window.showDirectoryPicker;$('#l-pick').textContent=askDir?'Allow folder':dir?'Choose another folder':'Choose folder';$('#l-close').hidden=!D}
$('#map').onclick=openList;$('#l-close').onclick=()=>$('#list').close();$('#list').addEventListener('cancel',e=>{if(!D)e.preventDefault()});$('#l-pick').onclick=()=>askDir?allowFolder():pickFolder()
// Every map starts with a clean page, so nothing of the map before can get into it. The open one is saved first, and not left when that fails.
async function go(id){if(D){clearTimeout(copyT);copyT=0;await copying;await copy();await fileTick();if(bad)return say('This map is not saved yet, so the other one was not opened.')}LS('map',id);location.reload()}
// Makes a map in this browser. `d` is a packed map.
async function make(name,d,o={}){const id=crypto.randomUUID(),taken=n=>Object.values(maps).some(r=>!r.deleted&&r.name.toLowerCase()==n.toLowerCase());let n=name;for(let i=2;taken(n);i++)n=name.endsWith(')')?`${name.slice(0,-1)} ${i})`:`${name} ${i}`
 await store.put('now:'+id,JSON.stringify({...d,id,...o.keep}));put(id,{name:n,file:o.file||freeFile(n,dir&&(await scan()).names),from:o.from});return id}
$('#l-new').onsubmit=async e=>{e.preventDefault();const f=e.target,n=f.elements.name.value.trim();if(!n)return;let d;if(e.submitter?.value=='example'){const old=[D,H,F,G];H=null;fresh();d=SYNC.pack({...D,H,F,G});[D,H,F,G]=old}else d=SYNC.pack(SYNC.flat());go(await make(n,d))}
$('#l-maps').onclick=async e=>{const b=e.target.closest('button');if(!b)return;const t=b.dataset;if(t.open){if(!maps[t.open].net||online||await idb('readonly',s=>s.getKey('now:'+t.open)))return go(t.open);return}
 if(t.back)return act('restore',t.back)
 // A file that is not in the list yet: it gets its own id, also when it is a second copy of a map's file.
 if(t.file)try{const h=found.find(f=>f.n==t.file).h,f=await h.getFile(),n=t.file.slice(0,-5),d=SYNC.unpack(JSON.parse(await f.text())),id=await make(n,SYNC.pack(d),{file:n,keep:{file:{back:null}}});await write(h,d,f.lastModified,id);return go(id)}catch(x){console.warn(x);return say('This file could not be opened.')}
 const L=$('#list');if(t.do=='copy'||t.do=='mylock'){L.close();return makeCopy(t.do=='mylock')}
 if(t.do=='rename'){const q=await question('Rename the map',`The file keeps its name: ${rec().file}.json`,['Rename'],rec().name);if(q)await act('rename',map,{name:q.text});return}
 if(t.do=='delete'){if(await question(`Delete "${rec().name}"?`,(rec().net?'It goes away for everybody.':'It goes away from this list.')+' The files on your computers stay. You can bring it back under "Deleted maps".',['Delete']))await act('delete');return}
 if(t.do=='lock'&&named()=='Guest'){L.close();say('Type your name first, so others can see who locked the map.');return joinUp()}
 L.close();if(t.do=='lock'&&!rec().net)put(map,{locking:1});request({run:async()=>{if(!rec().lock?.mine||t.do!='lock')await act(t.do)}})}
// Lock, unlock, rename, delete and restore. A map that is not online yet has only this browser to ask.
async function act(what,id=map,o={}){const r=maps[id];if(!r.net){if(what=='rename')put(id,o);else put(id,{deleted:what=='delete'?{by:named()}:null});return showList()}
 try{const a=await post({do:what,id,...o});if(a.name)learn(id,a)
  if(a.error=='locked'){if(what!='lock')say(`Not done: the map is locked by ${a.lock.by}.`);else if(await question(`Locked by ${a.lock.by}`,`${a.lock.by} works on this map now. You can make your own copy, locked for you. Your changes go with it.`,['Make my locked copy']))return makeCopy(true)}
  else if(a.error)say('Not done. Sync now, then try again.');else say({lock:'Locked. Only you can change this map now. The lock ends 7 days after your last sync.',unlock:'Unlocked. Everybody can change this map again.',rename:'Renamed.',delete:'Deleted. Maps, Deleted maps brings it back.',restore:'Restored.'}[what])}catch{say('No connection. Nothing was changed.')}
 if($('#list').open)showList()}
// The copy has everything on the screen, also what was not synced. The first map then goes back to its online version, so the changes are in one place only.
async function makeCopy(locked){await fileTick();const r=rec(),start=JSON.stringify(SYNC.pack(base||mine())),id=await make(locked?`${r.name} (${named()})`:r.name+' copy',JSON.parse(content()+'}'),{from:r.name});await store.put('start:'+id,start)
 if(r.net&&base&&SYNC.diff(base,mine())){const c=content();if(!await keep(c+'}'))return say('Could not keep a copy of your map, so the first map was not changed.');if(content()==c){fileClash=false;install(SYNC.clone(base))}}
 if(locked){put(id,{locking:1});LS('syncAfter',1)}await go(id)}
