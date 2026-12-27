// The online maps. Each map is one object at Cloudflare: it holds the map, saves it, and passes each change to everyone who has it open.
// One more object of the same kind, called "maps", holds the list of maps.
import{DurableObject}from'cloudflare:workers'
import'../page/sync.js'
const{V,apply,blank,clean,diff,pack,unpack}=globalThis.SYNC,WEEK=7*864e5
const hex=t=>[...new TextEncoder().encode(t)].map(b=>b.toString(16).padStart(2,'0')).join('')
// Stored as bytes: as text, one Japanese letter would double the size, and Cloudflare takes 2 MB at most.
const bytes=o=>new TextEncoder().encode(JSON.stringify(o)),read=v=>JSON.parse(typeof v=='string'?v:new TextDecoder().decode(v))
const word=(v,n)=>typeof v=='string'?v.trim().slice(0,n):'',okId=v=>/^[a-z0-9-]{3,40}$/.test(v)&&v!='maps'

// The password is checked here, before any object is used. It is the secret PASSWORD at Cloudflare; without one, nobody gets in.
export default{async fetch(q,env){const url=new URL(q.url),good=k=>!!env.PASSWORD&&k===hex(env.PASSWORD.trim()),list=env.VALLEY.getByName('maps')
 if(url.pathname=='/live'&&q.headers.get('Upgrade')=='websocket'){
  // It travels in the protocol header, not in the address, so it is not written to logs.
  const[p,key]=(q.headers.get('Sec-WebSocket-Protocol')||'').split(',').map(s=>s.trim()),id=url.searchParams.get('map')||'valley'
  const no=(code,why)=>{const[a,b]=Object.values(new WebSocketPair());b.accept();b.close(code,why);return new Response(null,{status:101,webSocket:a,headers:{'Sec-WebSocket-Protocol':'map'}})}
  if(p!='map'||!good(key))return no(4001,'Wrong password');if(!okId(id)||!await list.has(id))return no(4004,'No such map');return env.VALLEY.getByName(id).fetch(q)}
 if(url.pathname=='/maps'&&q.method=='POST'){
  if(!good(q.headers.get('X-Password')))return Response.json({error:'password'},{status:401})
  const t=await q.text();let m;try{if(t.length>4e6)throw 0;m=JSON.parse(t)}catch{return Response.json({error:'bad'},{status:400})}
  if(m?.do=='list')return Response.json({maps:Object.fromEntries(Object.entries(await list.list()).map(([id,e])=>[id,{...e,lock:e.lock&&{by:e.lock.by,mine:e.lock.token===m.token}}]))});if(!m||!okId(m.id))return Response.json({error:'bad'},{status:400})
  const map=env.VALLEY.getByName(m.id);if(m.do=='add')return Response.json(await map.add(m));return Response.json(await list.has(m.id)?await map.act(m):{error:'none'})}
 return new Response('Not found',{status:404})}}

// The class keeps its first name: another name would cut the website off from the maps that are saved.
export class Valley extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.doc=null;this.rev=0;this.who=[];this.snaps=[];this.about={}
  ctx.blockConcurrencyWhile(async()=>{const s=await ctx.storage.get('map');if(s){const m=read(s);this.doc=unpack(m);this.rev=m.rev;this.room=m.room;this.who=m.who||[]}this.snaps=await ctx.storage.get('snaps')||[];this.about=await ctx.storage.get('about')||{}})}
 // When the map cannot be stored, this object starts again from what is stored, so nobody is told that a change was saved when it was not.
 async store(o){try{await this.ctx.storage.put(o)}catch(x){console.error(x);this.ctx.abort('not stored')}}
 fetch(q){const[a,b]=Object.values(new WebSocketPair());if(!this.doc)return new Response('Not found',{status:404});if(this.ctx.getWebSockets().length>=12)return new Response('Full',{status:503})
  this.ctx.acceptWebSocket(b);return new Response(null,{status:101,webSocket:a,headers:{'Sec-WebSocket-Protocol':'map'}})}

 // ---- the list of maps (only in the object "maps")
 async list(){let l=await this.ctx.storage.get('list');if(!l){l=await this.env.VALLEY.getByName('valley').has('')?{valley:{name:'Valley',file:'valley'}}:{};await this.ctx.storage.put('list',l)} // the website had one map before it had a list
  for(const e of Object.values(l))if(e.lock&&Date.now()-e.lock.at>WEEK)delete e.lock;return l}
 async has(id){return id?!!(await this.list())[id]:!!this.doc}
 // Two maps never have the same name: the second gets a number.
 async put(id,e){const l=await this.list(),used=n=>Object.entries(l).some(([k,o])=>k!=id&&!o.deleted&&o.name.toLowerCase()==n.toLowerCase());let name=e.name;for(let n=2;used(name);n++)name=e.name.endsWith(')')?`${e.name.slice(0,-1)} ${n})`:`${e.name} ${n}`
  l[id]={...l[id],...e,name};await this.ctx.storage.put('list',l);return name}

 // ---- lock, rename, delete. The token is a secret of one browser. It says who holds the lock and is never sent to anybody.
 // A lock ends 7 days after the last sync of its holder.
 mine(token){const k=this.about.lock;if(k&&Date.now()-k.at>WEEK){delete this.about.lock;return false}return!!k&&!!token&&k.token===token}
 state(token){const mine=this.mine(token),k=this.about.lock;return{name:this.about.name||'Valley',lock:k?{by:k.by,mine}:null,deleted:this.about.deleted||null}}
 closed(token){const s=this.state(token);return!!s.deleted||!!s.lock&&!s.lock.mine}
 async tell(){const{name='Valley',file='valley',from,lock,deleted}=this.about;this.about.name=await this.env.VALLEY.getByName('maps').put(this.about.id||'valley',{name,file,from,lock,deleted})
  await this.ctx.storage.put('about',this.about);for(const w of this.ctx.getWebSockets()){const a=w.deserializeAttachment();if(a)this.say(w,{t:'state',...this.state(a.token)})}}
 // A new map. Sent again after a lost answer, it is not made twice.
 async add(m){const by=word(m.by,30)||'Guest',token=word(m.token,60),room=word(m.room,60),name=word(m.name,80),file=word(m.file,80);if(!room||!name)return{error:'bad'}
  if(this.doc){if(this.room!=room)return{error:'exists'}}
  else{let doc;try{doc=unpack(m.map)}catch{return{error:'bad'}}this.doc=apply(blank(),clean(diff(blank(),doc)||{},blank()));this.rev=1;this.room=room;this.about={id:m.id,name,file,from:word(m.from,80)||undefined,...(m.lock&&token&&{lock:{by,token,at:Date.now()}})};await this.store({map:this.text(),about:this.about})}
  await this.tell();return{ok:1,...this.state(token)}}
 async act(m){const by=word(m.by,30)||'Guest',token=word(m.token,60),s=this.state(token),k=s.lock,no=error=>({error,...s})
  if(!this.doc)return no('none');if(k&&!k.mine&&m.do!='restore')return no('locked');if(s.deleted&&m.do!='restore')return no('deleted')
  if(m.do=='lock'){if(token.length<20)return no('bad');this.about.lock={by,token,at:Date.now()}}
  else if(m.do=='unlock')delete this.about.lock
  else if(m.do=='rename'){if(!k)return no('unlocked');this.about.name=word(m.name,80)||s.name}
  else if(m.do=='delete'){this.about.deleted={by,at:Date.now()};delete this.about.lock}
  else if(m.do=='restore')delete this.about.deleted
  else return no('bad')
  await this.tell();return{ok:1,...this.state(token)}}

 // ---- people who have the map open
 say(ws,m){try{ws.send(JSON.stringify(m))}catch{}}
 all(m,but){const s=JSON.stringify(m);for(const w of this.ctx.getWebSockets())if(w!=but&&w.deserializeAttachment()){try{w.send(s)}catch{}}}
 people(gone){this.all({t:'people',people:this.ctx.getWebSockets().filter(w=>w!=gone).map(w=>w.deserializeAttachment()).filter(Boolean).map(({id,name})=>({id,name}))},gone)}
 text(){return bytes({...pack(this.doc),room:this.room,rev:this.rev,who:this.who})}
 // Who changed the map since the last snapshot, and when each of them last did.
 worked(name){this.who=[[name,Date.now()],...this.who.filter(w=>w[0]!=name)].slice(0,12)}
 welcome(ws){const a=ws.deserializeAttachment();this.say(ws,{t:'welcome',v:V,you:a.id,room:this.room,rev:this.rev,who:this.who,snaps:this.snaps,...this.state(a.token),map:pack(this.doc)})}
 async webSocketMessage(ws,raw){let m;try{m=JSON.parse(raw)}catch{return}const who=ws.deserializeAttachment();if(!m||typeof m!='object')return
  if(m.t=='hello'){const token=word(m.token,60);ws.serializeAttachment({id:who?.id||crypto.randomUUID().slice(0,8),name:word(m.name,30)||'Guest',token});if(this.mine(token)){this.about.lock.at=Date.now();await this.tell()}if(!who)this.welcome(ws);return this.people()}
  if(!who)return
  // A refusal is always said clearly, so it can never look like a success.
  if((m.t=='tick'||m.t=='snap')&&this.closed(who.token))return this.say(ws,{t:'refused',...this.state(who.token)})
  if(m.t=='tick'&&m.op){if(m.rev!==this.rev)return this.welcome(ws) // made on an older map: this page must join the changes first
   const op=clean(m.op,this.doc);if(Object.keys(op).length){apply(this.doc,op);this.rev++;this.worked(who.name)
   if(this.about.lock)this.about.lock.at=Date.now();await this.store({map:this.text(),about:this.about})}this.all({t:'op',by:who.id,op,rev:this.rev})}
  // Five at most. When all five are used, the person chooses which one to replace (`over`); nothing is removed otherwise.
  if(m.t=='snap'){const rest=this.snaps.filter(s=>s.k!=m.over);if(rest.length>4)return this.say(ws,{t:'snaps',by:who.id,full:1,snaps:this.snaps});const at=Date.now(),k='snap-'+at,gone=rest.length<this.snaps.length;this.snaps=[{k,at,by:who.name,who:this.who},...rest];this.who=[]
   await this.store({[k]:bytes(pack(this.doc)),snaps:this.snaps,map:this.text()});if(gone)this.ctx.storage.delete(m.over);this.all({t:'snaps',by:who.id,snaps:this.snaps})}
  if(m.t=='open'){const s=this.snaps.some(s=>s.k==m.k)&&await this.ctx.storage.get(m.k);this.say(ws,{t:'opened',map:s?read(s):null})}}
 webSocketClose(ws){this.people(ws);try{ws.close()}catch{}}
 webSocketError(ws){this.people(ws)}}
