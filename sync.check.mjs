// Run: node sync.check.mjs (about 80 s). Faster: start it 4 times at once with 15 at the end, for 15 runs each. Two people edit at random, with delays and lost connections. Everyone must end with the same map.
import assert from'node:assert';import fs from'node:fs';import'./page/sync.js'
const{diff,apply,clean,quant,clone,blank,pack,unpack,TYPES}=SYNC,rnd=n=>Math.random()*n|0,src=fs.readFileSync(new URL('page/land.js',import.meta.url),'utf8')
for(const[K,c]of[['items','KIND'],['lines','LINE']]){const body=src.split(`const ${c}={`)[1].split('}}')[0];assert.deepEqual([...body.matchAll(/(\w+):\{n:/g)].map(m=>m[1]).sort(),[...TYPES[K]].sort(),c+' and TYPES differ')}
const start=unpack(JSON.parse(fs.readFileSync(new URL('example-map.json',import.meta.url))));assert.equal(diff(start,unpack(pack(start))),null)
const b0=blank(),kept=apply(blank(),clean(diff(b0,start),b0));assert.equal(diff(kept,start),null,'the real map must pass the checks unchanged')
// ---- land: the page's own code, run here
const{GW,GH,NO,X0,Y0,okArea,renumber}=SYNC,cellAt=(x,y)=>Math.round((y-Y0)/4)*GW+Math.round((x-X0)/4)
const L=new Function('SYNC',src+';return{setMap:d=>{D={items:d.items,lines:d.lines,area:d.area};H=d.H.slice();F=d.F.slice();G=(d.G||new Uint8Array(GW*GH)).slice()},H:()=>H,F:()=>F,G:()=>G,fill,moveLand,over,cells,unpack,D:()=>D,fresh}')(SYNC)
const file=JSON.parse(fs.readFileSync(new URL('example-map.json',import.meta.url))),oldH=new Int16Array(Uint8Array.from(atob(file.H),c=>c.charCodeAt(0)).buffer)
const holes=()=>{const[a,b,c,e]=L.cells(),h=L.H();let n=0;for(let j=b;j<=e;j++)for(let i=a;i<=c;i++)n+=h[j*GW+i]==NO;return n}
for(let n=0;n<oldH.length;n++)assert.equal(start.H[cellAt(n%301*4,(n/301|0)*4)],oldH[n],'an old map must open with the same heights')
{const op={H:[0,5,301*226-1,7]};renumber(op);assert.deepEqual(op.H,[cellAt(0,0),5,cellAt(1200,900),7])}
L.unpack(file);assert.equal(holes(),0);const h0=L.H(),f0=L.F()
// larger in every direction, by steps that do not fall on a cell: nothing known changes, no holes, same result for two people
L.D().area=[-550,-450,1750,1350];assert(okArea(L.D().area));L.setMap({...L.D(),H:h0,F:f0});L.fill();assert.equal(holes(),0);const big=L.H();h0.forEach((v,n)=>v==NO||assert.equal(big[n],v))
L.setMap({...L.D(),H:h0.map(v=>v==NO?v:v+.004),F:f0});L.fill();big.forEach((v,n)=>h0[n]==NO&&assert.equal(L.H()[n],v))
{const d={...L.D(),H:big,F:L.F(),G:L.G()};assert.equal(diff(quant(d),unpack(JSON.parse(JSON.stringify(pack(d))))),null,'a larger map must save and open the same')}
// undo of a larger size keeps the land
L.over(h0,f0,L.G());assert.equal(holes(),0)
// moving land: exact in the box, no holes, nothing changes far away. Also at the edge, and off the 40 m band
L.unpack(file);for(const[box,dx,dy]of[[[300,100,500,260],120,80],[[300,100,500,260],4,0],[[0,0,150,150],80,60],[[1000,700,1200,900],-200,-40],[[100,100,300,300],-100,-100]]){L.setMap({items:[],lines:[],area:[0,0,1200,900],H:h0,F:f0});L.moveLand(box,dx,dy);const h=L.H(),f=L.F();assert.equal(holes(),0);let low=1e9;for(let j=0;j<GH;j++)for(let i=0;i<GW;i++){const x=X0+i*4,y=Y0+j*4,n=j*GW+i;if(x>=box[0]&&x<=box[2]&&y>=box[1]&&y<=box[3]){assert.equal(h[cellAt(x+dx,y+dy)],h0[n]);assert.equal(f[cellAt(x+dx,y+dy)],f0[n])}if(h0[n]==NO)assert.equal(h[n],NO);else low=Math.min(low,h[n])}assert(low>=0,'no trench')}
L.setMap({items:[],lines:[],area:[0,0,1200,900],H:h0,F:f0});L.moveLand([0,0,1200,900],0,0);assert.equal(holes(),0)
L.fresh();assert.equal(holes(),0)

let id=1e6;const edit=d=>{const o=d.items[rnd(d.items.length)],l=d.lines[rnd(d.lines.length)];[()=>{o.x=rnd(1200)},()=>{o.name='n'+rnd(99)},()=>{l.p[rnd(l.p.length)]=[rnd(1200),rnd(900)]},()=>d.items.push({id:id++,t:'house',name:'',x:rnd(1200),y:9,r:0,s:1}),()=>{if(d.items.length>5)d.items.splice(rnd(d.items.length),1)},()=>{const n=cellAt(rnd(1200),9);for(let k=0;k<40;k++)d.H[n+k%5]=rnd(5000)/50+.003},()=>{d.F[cellAt(rnd(1200),9)]=Math.random()},()=>{const a=[-50*rnd(9),-50*rnd(9),1200+50*rnd(9),900+50*rnd(9)];d.area=a;L.setMap(d);L.fill();d.H=L.H();d.F=L.F();d.G=L.G()},()=>{d.G[cellAt(rnd(1200),9)]=rnd(9)},()=>{l.l0=rnd(9);l.g=1+rnd(8)},()=>{if(o.note)delete o.note;else o.note='x'}][rnd(11)]()}
const sorted=d=>{const q=quant(d);return{...q,items:[...q.items].sort((a,b)=>a.id-b.id),lines:[...q.lines].sort((a,b)=>a.id-b.id)}}
for(let run=0;run<(+process.argv[2]||60);run++){const hub=clone(start),P=[0,1].map(()=>({d:{...clone(start),H:Float32Array.from(start.H,v=>v/50),F:Float32Array.from(start.F,v=>v/255)},base:clone(start),inbox:[],out:null,on:true}))
 const send=p=>{if(!p.on||p.out)return;const op=diff(p.base,quant(p.d));if(op)p.out=JSON.parse(JSON.stringify(op))},serve=p=>{if(!p.on||!p.out||p.sent)return;p.sent=true;const op=clean(p.out,hub);apply(hub,op);for(const q of P)if(q.on)q.inbox.push({op:JSON.stringify(op),mine:q==p})}
 const read=p=>{const m=p.inbox.shift();if(!m)return;const op=JSON.parse(m.op);if(m.mine){p.out=null;p.sent=false}else apply(p.d,op,p.base);apply(p.base,op)}
 const drop=p=>{p.on=false;p.out=null;p.sent=false;p.inbox=[]},join=p=>{if(p.on)return;const h=clone(hub),op=diff(p.base,h);if(op)apply(p.d,op,p.base);p.base=h;p.on=true}
 for(let i=0;i<250;i++){const p=P[rnd(2)];[()=>edit(p.d),()=>edit(p.d),()=>send(p),()=>serve(p),()=>read(p),()=>read(p),()=>rnd(8)||drop(p),()=>join(p)][rnd(8)]()}
 for(let i=0;i<30;i++)for(const p of P){join(p);send(p);serve(p);while(p.inbox.length)read(p)}
 for(const p of P)assert.equal(diff(sorted(hub),sorted(p.d)),null,'maps differ after run '+run)}
// one person deletes a place, the other changed it offline: it stays, with the change
{const base=clone(start),me=clone(start),hub=clone(start),x=me.items[0];x.name='Mine';hub.items.shift();apply(me,diff(base,hub),base);apply(hub,clean(diff(hub,me),hub));assert.equal(hub.items.find(o=>o.id==x.id).name,'Mine')}
// bad input
const h=clone(start);assert.deepEqual(clean({items:{5:{id:5,t:'<img>',name:'a',x:1,y:1,r:0,s:1},'-1':null,x:3},H:[1,'a',9e9,1,2,99999],lines:{1:{p:[[1]]}}},h),{});assert.deepEqual(clean(JSON.parse('{"items":{"__proto__":{"x":1}}}'),h),{});assert.deepEqual(clean(null,h),{});for(const a of[[0,0,1200],[0,0,1210,900],[-9000,0,1200,900],[0,0,300,900],'x'])assert.deepEqual(clean({area:a},h),{})
console.log('ok')
