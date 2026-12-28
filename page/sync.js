// What changed between two maps, and how to combine it with another person's changes. Used by the page and by the online server.
// A map here is {items, lines, area, H, F}. H is height * 50, F is forest * 255, G is painted ground (0 = automatic, else a number from GROUND in land.js). The page's own H and F are plain numbers (Float32Array).
globalThis.SYNC=(()=>{
const V=6 // raise this when an older open page could no longer work with the online server
// One large grid of 4 m cells that never moves. `area` [west, north, east, south] in metres is the part that is the map. A cell that never had land has the height NO.
const X0=-600,Y0=-500,C=4,GW=601,GH=476,NO=-600,N=GW*GH,AREA=[0,0,1197,882],OLD=[150,125,301,226]
// Unreal land is made of blocks of 63 m, so a side of 63, 126, 189 ... m fits it exactly. Other sizes are allowed.
const BLOCK=63
const okArea=a=>Array.isArray(a)&&a.length==4&&a.every(v=>Number.isInteger(v))&&a[0]>=X0&&a[1]>=Y0&&a[2]<=X0+(GW-1)*C&&a[3]<=Y0+(GH-1)*C&&a[2]-a[0]>=400&&a[3]-a[1]>=400
const js=JSON.stringify,copy=v=>v&&typeof v=='object'?structuredClone(v):v,KINDS=['items','lines']
const MUL={H:50,F:255},whole=(g,v)=>Math.round((g=='F'?Math.max(0,Math.min(1,v)):v)*MUL[g]),plain=a=>a instanceof Float32Array
const quant=d=>({items:d.items,lines:d.lines,area:d.area,H:plain(d.H)?Int16Array.from(d.H,v=>whole('H',v)):d.H,F:plain(d.F)?Uint8Array.from(d.F,v=>whole('F',v)):d.F,G:d.G})
const clone=d=>({items:copy(d.items),lines:copy(d.lines),area:[...d.area],H:d.H.slice(),F:d.F.slice(),G:d.G.slice()})
const blank=()=>({items:[],lines:[],area:[...AREA],H:new Int16Array(N).fill(NO*50),F:new Uint8Array(N),G:new Uint8Array(N)})

// {items:{id: null = deleted | whole new thing | only its changed fields}, lines:{...}, H:[cell,value,...], F:[...]}, or null when equal
function diff(a,b){const op={};for(const K of KINDS){const old=new Map(a[K].map(o=>[o.id,o])),c={}
  for(const o of b[K]){const p=old.get(o.id);if(!p){c[o.id]=copy(o);continue}old.delete(o.id);const d={};for(const k in{...p,...o})if(js(p[k])!==js(o[k]))d[k]=o[k]===undefined?null:copy(o[k]);if(Object.keys(d).length)c[o.id]=d}
  for(const id of old.keys())c[id]=null;if(Object.keys(c).length)op[K]=c}
 for(const g of['H','F','G']){const v=[],A=a[g],B=b[g];for(let n=0;n<N;n++)if(A[n]!==B[n])v.push(n,B[n]);if(v.length)op[g]=v}
 if(js(a.area)!==js(b.area))op.area=[...b.area]
 return Object.keys(op).length?op:null}

// Puts op into the map.
function apply(d,op){for(const K of KINDS)for(const id in op[K]||{}){const v=op[K][id],L=d[K],i=L.findIndex(o=>o.id==id),o=L[i]
  if(v===null){if(o)L.splice(i,1)}else if(!o){if('id'in v)L.push(copy(v))}else for(const k in v){if(v[k]===null)delete o[k];else o[k]=copy(v[k])}}
 for(const g of['H','F','G']){const v=op[g]||[],A=d[g],p=plain(A);for(let i=0;i<v.length;i+=2)A[v[i]]=p?v[i+1]/MUL[g]:v[i+1]}
 if(op.area)d.area=[...op.area]
 return d}

// Joins two versions that both began as `base`. Nothing is guessed: where both changed the same thing to different values there is a conflict, and `pick[key]` ('mine' or 'theirs') decides it. Without a pick, mine is shown.
// Used for syncing, for the map file and by the AI, so all three ask the same questions. Without `base` nobody can know who changed a thing, so every difference is a conflict.
// A position (x and y) is one thing. Land that both changed is grouped into patches.
function merge(base,mine,theirs,pick={}){const m=quant(mine),t=quant(theirs),b=base&&quant(base),out={...clone(t)},conflicts=[],from={mine:[],theirs:[]},side=k=>pick[k]=='theirs'?'theirs':'mine'
 const moved=(a,c)=>[...new Set([...Object.keys(a||{}),...Object.keys(c||{})])].filter(k=>js(a?.[k])!==js(c?.[k])) // the order of the fields does not count
 for(const K of KINDS){const A=new Map(m[K].map(o=>[o.id,o])),B=new Map(t[K].map(o=>[o.id,o])),Z=new Map((b?.[K]||[]).map(o=>[o.id,o])),list=[]
  for(const id of new Set([...B.keys(),...A.keys()])){const u=A.get(id),v=B.get(id),z=Z.get(id);if(!moved(u,v).length){list.push(copy(v));continue}
   const ask=(field,a,c)=>{const key=K+':'+id+':'+field;conflicts.push({key,kind:K,id,field,mine:copy(a),theirs:copy(c)});return side(key)=='mine'}
   const a=b?moved(z,u):[],c=b?moved(z,v):[];if(b&&!a.length){from.theirs.push({kind:K,id,what:!v?'deleted':z?'changed':'added'});if(v)list.push(copy(v));continue}if(b&&!c.length){from.mine.push({kind:K,id,what:!u?'deleted':z?'changed':'added'});if(u)list.push(copy(u));continue}
   if(!u||!v||!b){const w=ask('*',u,v)?u:v;if(w)list.push(copy(w));continue}
   const o=copy(v),done=new Set;for(const k of a){const unit=k=='x'||k=='y'?['x','y']:[k];if(done.has(k))continue;unit.forEach(q=>done.add(q));if(unit.every(q=>js(u[q])===js(v[q])))continue
    if(!unit.some(q=>c.includes(q))||ask(unit[1]?'pos':k,unit[1]?[u.x,u.y]:u[k],unit[1]?[v.x,v.y]:v[k]))for(const q of unit){if(u[q]===undefined)delete o[q];else o[q]=copy(u[q])}}
   if(a.some(k=>js(u[k])!==js(v[k])))from.mine.push({kind:K,id,what:'changed'});if(c.some(k=>js(u[k])!==js(v[k])))from.theirs.push({kind:K,id,what:'changed'});list.push(o)}
  out[K]=list}
 // land: cells that only I changed are mine; cells that both changed go into patches of blocks of 40 m that touch
 const both=new Map,B10=Math.ceil(GW/10);let own=0,their=0;for(const g of['H','F','G'])for(let n=0;n<N;n++){const u=m[g][n],v=t[g][n];if(u===v)continue;if(b&&u===b[g][n]){their++;continue}if(b&&v===b[g][n]){out[g][n]=u;own++;continue}
  const k=((n/GW|0)/10|0)*B10+(n%GW/10|0);if(!both.has(k))both.set(k,[]);both.get(k).push(g,n)}
 if(own)from.mine.push({kind:'land',cells:own});if(their)from.theirs.push({kind:'land',cells:their})
 for(const first of[...both.keys()]){if(!both.has(first))continue;const todo=[first],cells=[];while(todo.length){const k=todo.pop(),c=both.get(k);if(!c)continue;both.delete(k);cells.push(...c);for(const d of[-B10-1,-B10,-B10+1,-1,1,B10-1,B10,B10+1])if(both.has(k+d))todo.push(k+d)}
  const key='land:'+first,box=[1e9,1e9,-1e9,-1e9],seen=new Set;for(let i=1;i<cells.length;i+=2){const n=cells[i],x=X0+n%GW*C,y=Y0+(n/GW|0)*C;seen.add(n);box[0]=Math.min(box[0],x);box[1]=Math.min(box[1],y);box[2]=Math.max(box[2],x);box[3]=Math.max(box[3],y)}
  conflicts.push({key,kind:'land',box,cells:seen.size});if(side(key)=='mine')for(let i=0;i<cells.length;i+=2)out[cells[i]][cells[i+1]]=m[cells[i]][cells[i+1]]}
 if(js(m.area)!==js(t.area)){const a=b&&js(b.area);if(a===js(t.area)){out.area=[...m.area];from.mine.push({kind:'area'})}else if(a===js(m.area))from.theirs.push({kind:'area'});else{conflicts.push({key:'area',kind:'area',mine:[...m.area],theirs:[...t.area]});if(side('area')=='mine')out.area=[...m.area]}}
 return{result:out,conflicts,from}}

// Never trust what comes over the network: unknown fields and odd values are dropped.
const TYPES={items:'house group farm store long smith shrine castle tower gate beacon camp yard well ford bridge weir tree rock note'.split(' '),lines:'road path river stream wall fence rice crop cliff lake stairs'.split(' ')}
const num=(a,b)=>v=>Number.isFinite(v)&&v>=a&&v<=b,text=n=>v=>typeof v=='string'&&v.length<=n,flag=v=>v===0||v===1||typeof v=='boolean',opt=f=>Object.assign(v=>v===null||f(v),{opt:1}),pos=num(-5000,5000)
const both={id:v=>Number.isSafeInteger(v)&&v>0,name:text(200),note:opt(text(5000))}
const FIELD={items:{...both,t:v=>TYPES.items.includes(v),x:pos,y:pos,r:num(-1e6,1e6),s:num(.1,5),n:opt(num(0,100)),size:opt(num(1,500)),main:opt(flag),left:opt(flag),right:opt(flag)},
 lines:{...both,t:v=>TYPES.lines.includes(v),w:opt(num(.5,200)),l0:opt(num(-50,300)),l1:opt(num(-50,300)),dep:opt(num(0,20)),z:opt(num(-50,300)),h:opt(num(1,80)),g:opt(v=>Number.isInteger(v)&&v>0&&v<9),p:v=>Array.isArray(v)&&v.length>1&&v.length<=1000&&v.every(q=>Array.isArray(q)&&q.length==2&&q.every(pos))}}
function clean(op,d){const out={};if(!op||typeof op!='object')return out
 for(const K of KINDS){const c={},have=new Set(d[K].map(o=>o.id));for(const id of Object.keys(op[K]||{})){const v=op[K][id],n=+id;if(!both.id(n))continue;if(v===null){if(have.has(n))c[n]=null;continue}if(typeof v!='object')continue
   const o={};for(const k in FIELD[K])if(Object.hasOwn(v,k)&&FIELD[K][k](v[k]))o[k]=v[k]
   const fresh='id'in o;if(fresh&&(o.id!=n||Object.keys(FIELD[K]).some(k=>!FIELD[K][k].opt&&!(k in o))||have.size>4000)||!fresh&&!have.has(n)||!Object.keys(o).length)continue;have.add(n);c[n]=o}
  if(Object.keys(c).length)out[K]=c}
 for(const[g,lo,hi]of[['H',-32768,32767],['F',0,255],['G',0,8]])if(Array.isArray(op[g])){const v=[];for(let i=0;i+1<op[g].length&&i<2*N;i+=2){const n=op[g][i],h=op[g][i+1];if(Number.isInteger(n)&&n>=0&&n<N&&Number.isInteger(h)&&h>=lo&&h<=hi)v.push(n,h)}if(v.length)out[g]=v}
 if(okArea(op.area))out.area=[...op.area]
 return out}

const b64=a=>{const b=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)},un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
// Only the rectangle that has land is written. Maps from before the size could change have no `grid`: they are the rectangle OLD.
const pack=d=>{const q=quant(d);let a=GW,b=GH,c=-1,e=-1;for(let n=0;n<N;n++)if(q.H[n]!=NO*50){const i=n%GW,j=n/GW|0;if(i<a)a=i;if(i>c)c=i;if(j<b)b=j;if(j>e)e=j}
 const w=Math.max(0,c-a+1),h=Math.max(0,e-b+1),cut=A=>{const o=new A.constructor(w*h);for(let j=0;j<h;j++)o.set(A.subarray((b+j)*GW+a,(b+j)*GW+a+w),j*w);return b64(o)}
 return{version:2,area:q.area,grid:[a,b,w,h],cell:C,items:q.items,lines:q.lines,H:cut(q.H),F:cut(q.F),...(q.G.some(v=>v)&&{G:cut(q.G)})}}
// Files can come from anybody: a thing with an unknown type, or with text where a number belongs, is refused.
const sound=(K,o)=>!!o&&['id','t',...(K=='items'?['x','y']:['p'])].every(k=>k in o)&&Object.keys(o).every(k=>o[k]===undefined||!Object.hasOwn(FIELD[K],k)||FIELD[K][k](o[k]))
const unpack=m=>{const[a,b,w,h]=m.grid||OLD,d={items:copy(m.items),lines:copy(m.lines),area:[...(m.area||[0,0,1200,900])],H:blank().H,F:blank().F,G:blank().G},P=new Int16Array(un64(m.H).buffer),Q=un64(m.F),S=m.G?un64(m.G):null
 if(![a,b,w,h].every(v=>Number.isInteger(v)&&v>=0)||a+w>GW||b+h>GH||P.length!=w*h||Q.length!=w*h||S&&S.length!=w*h||!okArea(d.area)||!Array.isArray(d.items)||!Array.isArray(d.lines)||KINDS.some(K=>!d[K].every(o=>sound(K,o))))throw Error('This is not a map file.')
 for(let j=0;j<h;j++){d.H.set(P.subarray(j*w,j*w+w),(b+j)*GW+a);d.F.set(Q.subarray(j*w,j*w+w),(b+j)*GW+a);if(S)d.G.set(S.subarray(j*w,j*w+w),(b+j)*GW+a)}return d}
// Cell numbers from before the size could change, in place.
const renumber=op=>{for(const g of['H','F'])for(let v=op[g]||[],i=0;i<v.length;i+=2)v[i]=(OLD[1]+(v[i]/OLD[2]|0))*GW+OLD[0]+v[i]%OLD[2]}
// New flat land, 3 m high.
const flat=()=>{const d=blank();for(let j=0;j<=AREA[3]/C;j++)d.H.fill(150,(j-Y0/C)*GW-X0/C,(j-Y0/C)*GW-X0/C+AREA[2]/C+1);return d}
return{V,X0,Y0,C,GW,GH,NO,AREA,BLOCK,okArea,renumber,flat,diff,apply,merge,clean,quant,clone,blank,pack,unpack,TYPES}})()
