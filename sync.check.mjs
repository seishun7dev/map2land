// Run: node sync.check.mjs (about 80 s). Faster: start it 4 times at once with 15 at the end, for 15 runs each. Two people edit at random, with delays and lost connections. Everyone must end with the same map.
import assert from'node:assert';import fs from'node:fs';import'./page/sync.js'
const{diff,apply,merge,clean,quant,clone,blank,pack,unpack,TYPES}=SYNC,rnd=n=>Math.random()*n|0,src=fs.readFileSync(new URL('page/land.js',import.meta.url),'utf8')
for(const[K,c]of[['items','KIND'],['lines','LINE']]){const body=src.split(`const ${c}={`)[1].split('}}')[0];assert.deepEqual([...body.matchAll(/(\w+):\{n:/g)].map(m=>m[1]).sort(),[...TYPES[K]].sort(),c+' and TYPES differ')}
const start=unpack(JSON.parse(fs.readFileSync(new URL('example-map.json',import.meta.url))));assert.equal(diff(start,unpack(pack(start))),null)
const b0=blank(),kept=apply(blank(),clean(diff(b0,start),b0));assert.equal(diff(kept,start),null,'the real map must pass the checks unchanged')
// ---- land: the page's own code, run here
const{GW,GH,NO,X0,Y0,okArea,renumber}=SYNC,cellAt=(x,y)=>Math.round((y-Y0)/4)*GW+Math.round((x-X0)/4)
const L=new Function('SYNC',src+';return{setMap:d=>{D={items:d.items,lines:d.lines,area:d.area};H=d.H.slice();F=d.F.slice();G=(d.G||new Uint8Array(GW*GH)).slice()},H:()=>H,F:()=>F,G:()=>G,fill,moveLand,over,cells,unpack,D:()=>D,fresh,steps,unrealArea}')(SYNC)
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
// sizes that Unreal takes, also at the limit of the grid
for(const[a,b]of[[[0,0,1200,900],[0,0,1197,882]],[[0,0,1197,882],[0,0,1197,882]],[[-600,-500,1800,1400],[-600,-500,1794,1390]],[[0,0,400,400],[0,0,441,441]]])assert.deepEqual(L.unrealArea(a),b)
// stairs up an even slope: 18 cm each, never under the land, no gap
{const S=L.steps({t:'stairs',w:4,p:[[100,100],[150,100]]},x=>(x-100)*.5);S.forEach((s,i)=>{const lo=(s[0]-s[4]/2-100)*.5,hi=(s[0]+s[4]/2-100)*.5;assert(s[2]>=hi-.08&&s[2]<=lo+.24,'step on the land');if(i)assert(s[2]-S[i-1][2]<.181&&s[0]-s[4]/2<=S[i-1][0]+S[i-1][4]/2)});assert(S.length>130)}

let id=1e6;const edit=d=>{const o=d.items[rnd(d.items.length)],l=d.lines[rnd(d.lines.length)];[()=>{o.x=rnd(1200)},()=>{o.name='n'+rnd(99)},()=>{l.p[rnd(l.p.length)]=[rnd(1200),rnd(900)]},()=>d.items.push({id:id++,t:'house',name:'',x:rnd(1200),y:9,r:0,s:1}),()=>{if(d.items.length>5)d.items.splice(rnd(d.items.length),1)},()=>{const n=cellAt(rnd(1200),9);for(let k=0;k<40;k++)d.H[n+k%5]=rnd(5000)/50+.003},()=>{d.F[cellAt(rnd(1200),9)]=Math.random()},()=>{const a=[-50*rnd(9),-50*rnd(9),1200+50*rnd(9),900+50*rnd(9)];d.area=a;L.setMap(d);L.fill();d.H=L.H();d.F=L.F();d.G=L.G()},()=>{d.G[cellAt(rnd(1200),9)]=rnd(9)},()=>{l.l0=rnd(9);l.g=1+rnd(8)},()=>{if(o.note)delete o.note;else o.note='x'}][rnd(11)]()}
const sorted=d=>{const q=quant(d);return{...q,items:[...q.items].sort((a,b)=>a.id-b.id),lines:[...q.lines].sort((a,b)=>a.id-b.id)}}
// ---- joining two versions
const same=(a,b,t)=>assert.equal(diff(sorted(a),sorted(b)),null,t),busy=(d,n)=>{const f={...clone(d),H:Float32Array.from(d.H,v=>v/50),F:Float32Array.from(d.F,v=>v/255)};for(let i=0;i<n;i++)edit(f);return clone(quant(f))},all=(r,w)=>Object.fromEntries(r.conflicts.map(c=>[c.key,w]))
for(let i=0;i<(+process.argv[2]||60);i++){const a=busy(start,14),b=busy(start,14),r=merge(start,a,b),M=all(r,'mine'),T=all(r,'theirs')
 same(merge(start,a,start).result,a,'only mine changed');same(merge(start,start,b).result,b,'only theirs changed');assert.equal(merge(start,a,a).conflicts.length,0,'equal changes are no conflict')
 same(merge(start,a,b,M).result,merge(start,b,a,T).result,'both sides get the same map');same(merge(start,a,b,T).result,merge(start,b,a,M).result,'both sides get the same map')
 same(merge(null,a,b,all(merge(null,a,b),'mine')).result,a,'no start, all mine');same(merge(null,a,b,all(merge(null,a,b),'theirs')).result,b,'no start, all theirs')
 // a conflict gives what was chosen, and nothing else changes
 for(const c of r.conflicts){const x=merge(start,a,b,{...M,[c.key]:'theirs'}).result;if(c.kind=='items'||c.kind=='lines'){const o=x[c.kind].find(o=>o.id==c.id),t=b[c.kind].find(o=>o.id==c.id);c.field=='*'?assert.deepEqual(o,t):c.field=='pos'?assert.deepEqual([o.x,o.y],[t.x,t.y]):assert.deepEqual(o[c.field],t[c.field])}}}
for(const bad of[{t:'windmill'},{id:'<b>'},{s:'<img>'}]){const m=structuredClone(pack(start));Object.assign(m.items[0],bad);assert.throws(()=>unpack(m),/not a map file/)}
{const b=clone(start);b.items=b.items.map(o=>Object.fromEntries(Object.entries(o).reverse()));assert.deepEqual(merge(start,start,b).from,{mine:[],theirs:[]},'the order of fields is no change')}
{const a=clone(start),b=clone(start),k=start.items[0].id,at=(d)=>d.items.find(o=>o.id==k);at(a).x+=50;at(b).y+=50;at(a).name='A';at(b).note='B';let r=merge(start,a,b);assert.deepEqual(r.conflicts.map(c=>c.field),['pos']);const o=at(merge(start,a,b,{[r.conflicts[0].key]:'theirs'}).result);assert.deepEqual([o.x,o.y,o.name,o.note],[at(b).x,at(b).y,'A','B'])
 b.items=b.items.filter(o=>o.id!=k);r=merge(start,a,b);assert.equal(r.conflicts[0].field,'*');assert(at(r.result));assert(!at(merge(start,a,b,{[r.conflicts[0].key]:'theirs'}).result))}
// ---- two people, delays and lost connections. The server takes a change only when it was made on the newest map.
for(let run=0;run<(+process.argv[2]||60);run++){let hub=clone(start),rev=1;const P=[0,1].map(()=>({d:clone(start),base:clone(start),rev:1,inbox:[],wait:false,on:true}))
 const take=(p,h,r)=>{const q=merge(p.base,p.d,h),k=Object.fromEntries(q.conflicts.map(c=>[c.key,rnd(2)?'mine':'theirs']));p.d=merge(p.base,p.d,h,k).result;p.base=clone(h);p.rev=r}
 const send=p=>{if(!p.on||p.wait)return;const op=diff(p.base,p.d);if(!op)return;p.wait=true;if(p.rev!=rev)return p.inbox.push({map:JSON.stringify(pack(hub)),rev});const c=clean(JSON.parse(JSON.stringify(op)),hub);apply(hub,c);rev++;for(const q of P)if(q.on)q.inbox.push({op:JSON.stringify(c),own:q==p,rev})}
 const read=p=>{const m=p.inbox.shift();if(!m)return;if(m.map){if(m.rev>p.rev)take(p,unpack(JSON.parse(m.map)),m.rev);p.wait=false}else if(m.rev>p.rev){const h=apply(clone(p.base),JSON.parse(m.op));if(m.own){p.base=h;p.rev=m.rev;p.wait=false}else take(p,h,m.rev)}else if(m.own)p.wait=false}
 const drop=p=>{p.on=false;p.wait=false;p.inbox=[]},join=p=>{if(p.on)return;p.on=true;take(p,clone(hub),rev)}
 for(let i=0;i<200;i++){const p=P[rnd(2)];[()=>{p.d=busy(p.d,1)},()=>{p.d=busy(p.d,1)},()=>send(p),()=>read(p),()=>read(p),()=>rnd(8)||drop(p),()=>join(p)][rnd(7)]()}
 for(let i=0;i<30;i++)for(const p of P){join(p);send(p);for(const q of P)while(q.inbox.length)read(q)}
 for(const p of P)assert.equal(diff(sorted(hub),sorted(p.d)),null,'maps differ after run '+run)}
// bad input
const h=clone(start);assert.deepEqual(clean({items:{5:{id:5,t:'<img>',name:'a',x:1,y:1,r:0,s:1},'-1':null,x:3},H:[1,'a',9e9,1,2,99999],lines:{1:{p:[[1]]}}},h),{});assert.deepEqual(clean(JSON.parse('{"items":{"__proto__":{"x":1}}}'),h),{});assert.deepEqual(clean(null,h),{});for(const a of[[0,0,1200],[0,0,1210.5,900],[-9000,0,1200,900],[0,0,300,900],'x'])assert.deepEqual(clean({area:a},h),{})
console.log('ok')
