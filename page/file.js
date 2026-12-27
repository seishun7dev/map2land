// Used only when this page is opened from disk: the map is then one file on this computer, and an AI can edit the same file.
// The file takes the place of the online map: `base` is the last map that this page and the file agreed on.
let seen=0,busy=false

// Once a second: take in what somebody else changed in the file, then write what was changed here.
async function fileTick(){if(!file||busy||!D||down||fileFails>4&&!changed)return;busy=true
 try{const h=file,f=await h.getFile()
  if(f.lastModified!=seen){const hub=SYNC.unpack(JSON.parse(await f.text())),op=SYNC.diff(base,hub),my=op&&SYNC.diff(base,mine())
   if(my&&clash(op,my)){if(!await keep(JSON.stringify(SYNC.pack(hub))))throw Error('no copy');say('You both changed the same thing. Yours is used. The other version is under Snapshots.')}
   if(op)remote(op);base=hub;seen=f.lastModified;copySoon()}
  if(changed){filing=true;changed=false;const next=SYNC.clone(mine());if(SYNC.diff(base,next)){const w=await h.createWritable();await w.write(JSON.stringify(SYNC.pack(next)))
   if((await h.getFile()).lastModified!=seen){await w.abort();changed=true}else{await w.close();base=next;seen=0;copySoon()}}} // seen=0: read it back, which also catches a change made at the same moment
  fileFails=0}catch(x){console.warn(x);changed=++fileFails<5}
 busy=filing=false;status()} // after 5 failures it waits for the next edit

// Starts to use a file. `same`: it is the file from last time, so changes made on both sides since then are combined.
async function link(h,same){const hub=SYNC.unpack(JSON.parse(await(await h.getFile()).text()));file=null;while(busy)await new Promise(r=>setTimeout(r,50))
 if(!(same&&D&&base&&room=='file')){if(D&&SYNC.diff(mine(),hub)&&!await keep(content()+'}'))throw Error('no copy');const h=H;H=null;try{unpack(SYNC.pack(hub))}catch(x){H=h;throw x}base=SYNC.clone(mine());undo=[];redo=[];sel=null;$('#side').inert?begin():all()}
 room='file';rev=0;seen=0;fileFails=0;changed=true;file=h;await idb('readwrite',s=>s.put(h,'file'));copySoon();$('#mapfile').close()}
const rights=(h,ask)=>h[ask?'requestPermission':'queryPermission']({mode:'readwrite'}).then(r=>r=='granted')
const TYPE={types:[{description:'Map',accept:{'application/json':['.json']}}]}
async function choose_(how,old){const no=t=>$('#f-say').textContent=t;no('');try{
  const h=how=='old'?old:how=='new'?await showSaveFilePicker({...TYPE,suggestedName:'my-map.json'}):(await showOpenFilePicker(TYPE))[0]
  if(!await rights(h,true))return no('The browser did not allow it. Try again, and allow the editor to save changes.')
  if(how=='new'){if(!D)fresh();const w=await h.createWritable();await w.write(content()+'}');await w.close()}
  await link(h,how=='old')}catch(x){if(x.name!='AbortError')no(x.name=='NotFoundError'?'The file is not there any more. Choose another one.':'This file could not be opened as a map. It was not changed.')}}
function fileAsk(old){const d=$('#mapfile'),can=!!window.showOpenFilePicker;$('#f-about').textContent=can?'The map is one file on this computer. The editor saves each change to it.':'This browser cannot save to a file. Open this page in Chrome or Edge.'
 $('#f-old').hidden=!can||!old;if(old)$('#f-old').textContent='Open '+old.name;$('#f-open').hidden=$('#f-new').hidden=!can;$('#f-say').textContent='';$('#f-old').onclick=()=>choose_('old',old);if(!d.open)d.showModal()}
async function fileStart(){$('#share').hidden=true;$('#link').hidden=false;setInterval(fileTick,1000);let old;try{old=await idb('readonly',s=>s.get('file'))}catch{}
 if(old)try{if(await rights(old))return await link(old,true)}catch{}
 fileAsk(old)}
$('#f-open').onclick=()=>choose_('open');$('#f-new').onclick=()=>choose_('new');$('#link').onclick=()=>fileAsk(file)
$('#mapfile').addEventListener('cancel',e=>{if($('#side').inert)e.preventDefault()})
