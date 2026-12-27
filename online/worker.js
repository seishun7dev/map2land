// The online map: one object at Cloudflare holds the map, saves it, and passes each change to everyone who has it open.
import{DurableObject}from'cloudflare:workers'
import'../page/sync.js'
import start from'../example-map.json' // the map a new, empty server begins with
const{V,apply,clean,pack,unpack}=globalThis.SYNC
const hex=t=>[...new TextEncoder().encode(t)].map(b=>b.toString(16).padStart(2,'0')).join('')
const word=(v,n)=>typeof v=='string'?v.trim().slice(0,n):''

export default{async fetch(q,env){
 if(new URL(q.url).pathname!='/live'||q.headers.get('Upgrade')!='websocket')return new Response('Not found',{status:404})
 return env.VALLEY.get(env.VALLEY.idFromName('valley')).fetch(q)}}

export class Valley extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.rev=0;this.who=[];this.snaps=[]
  ctx.blockConcurrencyWhile(async()=>{const s=await ctx.storage.get('map');if(s){const m=JSON.parse(s);this.doc=unpack(m);this.rev=m.rev;this.room=m.room;this.who=m.who||[]}else{this.doc=unpack(start);this.rev=1;this.room=crypto.randomUUID();await ctx.storage.put('map',this.text())}this.snaps=await ctx.storage.get('snaps')||[]})}
 // The password travels in the protocol header, not in the address, so it is not written to logs. It is the secret PASSWORD at Cloudflare; without one, nobody gets in.
 fetch(q){const[a,b]=Object.values(new WebSocketPair()),ok=()=>new Response(null,{status:101,webSocket:a,headers:{'Sec-WebSocket-Protocol':'map'}}),[p,key]=(q.headers.get('Sec-WebSocket-Protocol')||'').split(',').map(s=>s.trim())
  if(p!='map'||!this.env.PASSWORD||key!==hex(this.env.PASSWORD.trim())){b.accept();b.close(4001,'Wrong password');return ok()}
  if(this.ctx.getWebSockets().length>=12)return new Response('Full',{status:503});this.ctx.acceptWebSocket(b);return ok()}
 say(ws,m){try{ws.send(JSON.stringify(m))}catch{}}
 all(m,but){const s=JSON.stringify(m);for(const w of this.ctx.getWebSockets())if(w!=but&&w.deserializeAttachment()){try{w.send(s)}catch{}}}
 people(gone){this.all({t:'people',people:this.ctx.getWebSockets().filter(w=>w!=gone).map(w=>w.deserializeAttachment()).filter(Boolean)},gone)}
 text(){return JSON.stringify({...pack(this.doc),room:this.room,rev:this.rev,who:this.who})}
 // Who changed the map since the last snapshot, and when each of them last did.
 worked(name){this.who=[[name,Date.now()],...this.who.filter(w=>w[0]!=name)].slice(0,12)}
 welcome(ws){this.say(ws,{t:'welcome',v:V,you:ws.deserializeAttachment().id,room:this.room,rev:this.rev,snaps:this.snaps,map:pack(this.doc)})}
 async webSocketMessage(ws,raw){let m;try{m=JSON.parse(raw)}catch{return}const who=ws.deserializeAttachment();if(!m||typeof m!='object')return
  if(m.t=='hello'){ws.serializeAttachment({id:who?.id||crypto.randomUUID().slice(0,8),name:word(m.name,30)||'Guest'});if(!who)this.welcome(ws);return this.people()}
  if(!who)return
  if(m.t=='tick'){if(m.op){const op=clean(m.op,this.doc);if(!Object.keys(op).length)return this.say(ws,{t:'op',by:who.id,op,rev:this.rev});apply(this.doc,op);this.rev++;this.worked(who.name)
   // Cloudflare holds the message back until the map is stored
   this.ctx.storage.put('map',this.text());this.all({t:'op',by:who.id,op,rev:this.rev})}}
  // Five at most. When all five are used, the person chooses which one to replace (`over`); nothing is removed otherwise.
  if(m.t=='snap'){const rest=this.snaps.filter(s=>s.k!=m.over);if(rest.length>4)return this.say(ws,{t:'snaps',by:who.id,full:1,snaps:this.snaps});const at=Date.now(),k='snap-'+at,gone=rest.length<this.snaps.length;this.snaps=[{k,at,by:who.name,who:this.who},...rest];this.who=[]
   this.ctx.storage.put({[k]:JSON.stringify(pack(this.doc)),snaps:this.snaps,map:this.text()});if(gone)this.ctx.storage.delete(m.over);this.all({t:'snaps',by:who.id,snaps:this.snaps})}
  if(m.t=='open'){const s=this.snaps.some(s=>s.k==m.k)&&await this.ctx.storage.get(m.k);this.say(ws,{t:'opened',map:s?JSON.parse(s):null})}}
 webSocketClose(ws){this.people(ws);try{ws.close()}catch{}}
 webSocketError(ws){this.people(ws)}}
