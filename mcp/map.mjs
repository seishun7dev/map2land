// Reads and changes a map file with the editor's own code (page/sync.js and page/land.js), so both always give the same land.
import fs from'node:fs';import path from'node:path';import zlib from'node:zlib';import'../page/sync.js'
const S=globalThis.SYNC,{X0,Y0,C,GW,NO}=S,js=JSON.stringify
export const L=new Function('SYNC',fs.readFileSync(new URL('../page/land.js',import.meta.url),'utf8')+`;return{KIND,LINE,GROUND,unpack,cut,fill,moveLand,fresh,ground,sample,surface,waterAt,steep,checks,houses,trees,walkable,walkStart,facing,tied,sees,distances,near,inside,hyp,step,fbm,walk,levels,fieldLevel,lakeLevel,ring,steps,unrealArea,way,water,deep,cells,within,clamp,
 get D(){return D},get H(){return H},set H(v){H=v},get F(){return F},set F(v){F=v},get G(){return G},set G(v){G=v}}`)(S)
const now=()=>S.clone(S.quant({...L.D,H:L.H,F:L.F,G:L.G})),fresh=d=>{L.H=null;L.unpack(S.pack(d))},show=d=>{fresh(d);L.cut()} // H=null: no land of the map before stays
const parse=f=>{let t;try{t=fs.readFileSync(f,'utf8')}catch{throw Error(`There is no file ${f}. Ask the user for the full path of the map file.`)}try{return S.unpack(JSON.parse(t))}catch{throw Error(`${f} is not a map file. It was not changed.`)}}
// `id` says which map of the editor the file is. It stays in the file.
const save=(f,d)=>{let id;try{id=JSON.parse(fs.readFileSync(f)).id}catch{}const t=f+'.tmp';fs.writeFileSync(t,js({...S.pack(d),id}));fs.renameSync(t,f)}
let file=null;const undo=[]
const need=()=>{if(!file)throw Error('No map is open. Call map_open first with the path of the map file.')}
export{openMap as open}
function openMap(f,create){f=path.resolve(f);if(!f.endsWith('.json'))throw Error('A map file ends in .json.');if(create){if(fs.existsSync(f))throw Error(`${f} exists already. Open it without create, or choose another name.`);fresh({...S.blank(),H:S.blank().H.fill(3*50)});fs.mkdirSync(path.dirname(f),{recursive:true});save(f,now())}
 parse(f);if(f!=file)undo.length=0;file=f;load();return f}
export function load(){need();show(parse(file))}
// Every change goes through here: read the newest file, change it, and write it only if nobody else wrote in between.
export function edit(what,change){need();for(let n=0;n<5;n++){const at=fs.statSync(file).mtimeMs;load();const a=now(),r=change(),b=now(),op=S.diff(a,b);if(!op)return{...r,changed:false};if(fs.statSync(file).mtimeMs!=at)continue
  save(file,b);L.cut();undo.push({what,op:S.diff(b,a),after:b});if(undo.length>30)undo.shift();return{...r,changed:true,warnings:L.checks()}}throw Error('The map changes all the time, so nothing was written. Try again.')}
export function back(){const u=undo.at(-1);if(!u)throw Error('There is nothing to undo. Only changes made in this session can be undone.');const r=edit('undo',()=>{const d=now();S.apply(d,u.op,u.after);show(d);return{undone:u.what}});if(r.changed)undo.pop();undo.pop();return r}

// ---- places and lines
const short=o=>Object.fromEntries(Object.entries(o).filter(([k,v])=>v!==''&&v!==null&&!(k=='s'&&v==1)))
export function list({types,ids,box,limit=60,offset=0}){load();const all=[...L.D.items,...L.D.lines].filter(o=>(!types||types.includes(o.t))&&(!ids||ids.includes(o.id))&&(!box||(o.p||[[o.x,o.y]]).some(p=>L.within(...p,box))))
 return{total:all.length,offset,has_more:offset+limit<all.length,things:all.slice(offset,offset+limit).map(o=>o.p?{...short(o),length_m:L.LINE[o.t].closed?undefined:Math.round(L.walk(o).at(-1)[2]),...(L.way(o)&&{steepest_deg:L.steep(o).top}),...(o.t=='rice'&&{z:L.fieldLevel(o)}),...(o.t=='lake'&&{z:L.lakeLevel(o)})}:{...short(o),height:+L.ground(o.x,o.y).toFixed(1)})}}
export const things=edits=>edit('changed places or lines',()=>{const made=[],op={items:{},lines:{}};for(const[k,e]of edits.entries()){const d=L.D,fail=t=>{throw Error(`Edit ${k+1}: ${t} Nothing was changed.`)},old=[...d.items,...d.lines].find(o=>o.id==e.id)
  if(e.do!='add'&&!old)fail(`there is no thing with id ${e.id}. Use map_read to find the id.`)
  const K=(old?old.p:L.LINE[e.fields?.t])?'lines':'items';if(op[K][e.id])fail(`id ${e.id} is used twice in one call. Put its changes in one edit.`);if(e.do=='delete'){op[K][old.id]=null;continue}
  let f={...e.fields};delete f.id;if(e.do=='add'){if(!L.KIND[f.t]&&!L.LINE[f.t])fail(`"${f.t}" is not a type. Types: ${[...Object.keys(L.KIND),...Object.keys(L.LINE)].join(', ')}.`)
   if(K=='items'&&!(Number.isFinite(f.x)&&Number.isFinite(f.y)))fail('a place needs x and y.');const id=1000+Math.floor(Math.random()*2e9);f=K=='items'?{id,name:'',r:L.facing(f.t,[f.x,f.y]),s:1,...(f.t=='group'&&{n:6,size:45}),...f}:{id,name:'',...(L.LINE[f.t].w&&{w:L.LINE[f.t].w}),...f};made.push({id,t:f.t,name:f.name})}
  else if(f.t&&f.t!=old.t&&!(old.p?L.LINE:L.KIND)[f.t])fail(`a ${old.t} cannot become a ${f.t}.`)
  const id=old?.id??f.id,ok=S.clean({[K]:{[id]:f}},d)[K]?.[id]||{},bad=Object.keys(f).filter(n=>js(ok[n])!==js(f[n]));if(bad.length)fail(`these fields are not allowed or have a wrong value: ${bad.join(', ')}. See the fields in the answer of map_open.`)
  for(const p of f.p||[[f.x??old?.x??L.D.area[0],f.y??old?.y??L.D.area[1]]])if(!L.within(...p))fail(`${p} is outside the map ${js(d.area)}. Make the map larger with map_size, or use another place.`)
  op[K][id]=f}
 const d=now();S.apply(d,op);show(d);return{added:made}})

// ---- land. A shape says where, an action says what.
function reach(s){const far=p=>Math.max(0,p);if(s.circle)return(x,y)=>[far(L.hyp([x,y],s.circle)-s.circle[2]),0];if(s.box){const[a,b,c,d]=s.box;return(x,y)=>[Math.hypot(Math.max(a-x,0,x-c),Math.max(b-y,0,y-d)),0]}
 if(s.outline)return(x,y)=>[L.inside([x,y],s.outline)?0:L.near([x,y],[...s.outline,s.outline[0]]).d,0]
 const l=s.line_id?L.D.lines.find(l=>l.id==s.line_id):{p:s.line};if(!l)throw Error(`There is no line with id ${s.line_id}.`);const P=L.LINE[l.t]?.closed?[...l.p,l.p[0]].map((p,i,a)=>[...p,a.slice(1,i+1).reduce((t,q,k)=>t+L.hyp(a[k],q),0)]):L.walk(l),w=(s.width??l.w??10)/2,T=P.at(-1)[2]||1
 return(x,y)=>{let b=1e9,t=0;for(const p of P){const d=Math.hypot(p[0]-x,p[1]-y);if(d<b){b=d;t=p[2]/T}}return[far(b-w),t]}}
export const land=({shape,action:a,edge=12})=>edit(`land: ${a.do}`,()=>{const R=reach(shape),[i0,j0,i1,j1]=L.cells(),hit=[];for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=X0+i*C,y=Y0+j*C,[d,t]=R(x,y),n=j*GW+i;if(d<=(edge||0)&&L.H[n]!=NO)hit.push([n,x,y,edge?1-L.step(0,edge,d):1,t,d])}
 const core=hit.filter(h=>!h[5]);if(!core.length)throw Error('The shape covers no point of the map. Points are 4 m apart: use a larger shape, and check that it is inside the map.')
 const H=L.H.slice(),F=L.F.slice(),G=L.G.slice(),old=L.H,mean=core.reduce((s,h)=>s+old[h[0]],0)/core.length,line=shape.line||shape.line_id
 if(a.do=='slope'&&!line&&!(a.from&&a.to))throw Error('A slope in this shape needs from and to: the points [x, y] where it starts and ends.')
 const go=a.do=='slope'&&!line&&((x,y)=>L.clamp(((x-a.from[0])*(a.to[0]-a.from[0])+(y-a.from[1])*(a.to[1]-a.from[1]))/((a.to[0]-a.from[0])**2+(a.to[1]-a.from[1])**2||1)))
 for(const[n,x,y,w,t,d]of hit){const mix=v=>{H[n]=L.clamp(old[n]+(v-old[n])*w,-50,300)}
  if(a.do=='set')mix(a.height);else if(a.do=='raise')mix(old[n]+a.by);else if(a.do=='level')mix(mean)
  else if(a.do=='slope'){let q=go?go(x,y):t;if(a.steps>1)q=Math.min(a.steps-1,Math.floor(q*a.steps))/(a.steps-1);mix(a.start_height+(a.end_height-a.start_height)*q)}
  else if(a.do=='hills')mix(old[n]+a.height*L.step(.35,.75,L.fbm(x/a.size+(a.variant||0)*7,y/a.size)));else if(a.do=='forest')F[n]=L.clamp(F[n]+(a.density-F[n])*w);else if(a.do=='ground'){if(!d)G[n]=L.GROUND.indexOf(a.type)}}
 if(a.do=='smooth'){let A=old;for(let k=0;k<(a.strength||3);k++){const B=A.slice();for(const[n,,,w]of hit){let s=0,c=0;for(const q of[-GW-1,-GW,-GW+1,-1,0,1,GW-1,GW,GW+1])if(A[n+q]>NO){s+=A[n+q];c++}B[n]=A[n]+(s/c-A[n])*w}A=B}H.set(A)}
 L.H=H;L.F=F;L.G=G;let lo=1e9,hi=-1e9;for(const h of core){lo=Math.min(lo,H[h[0]]);hi=Math.max(hi,H[h[0]])}return{points_changed:hit.length,painted_height_now:[+lo.toFixed(1),+hi.toFixed(1)],height_before_average:+mean.toFixed(1)}})
const names=()=>{const s=L.surface();return(x,y)=>L.GROUND[s.A[Math.round((y-L.D.area[1])/s.s)*s.w+Math.round((x-L.D.area[0])/s.s)]]}
export function look({points,box,step=20}){load();if(box){points=[];const[a,b,c,d]=box;if(((c-a)/step+1)*((d-b)/step+1)>900)throw Error('More than 900 points. Use a larger step or a smaller box.');for(let y=b;y<=d;y+=step)for(let x=a;x<=c;x+=step)points.push([x,y])}
 const g=names();return points.map(([x,y])=>{if(!L.within(x,y))return{x,y,outside:true};const w=L.waterAt(x,y),s=Math.atan(Math.hypot(L.ground(x+2,y)-L.ground(x-2,y),L.ground(x,y+2)-L.ground(x,y-2))/4)*57.3;return{x,y,height:+L.ground(x,y).toFixed(1),slope_deg:Math.round(s),ground:g(x,y),forest:+L.sample(L.F,x,y).toFixed(2),...(w!=null&&{water_height:+w.toFixed(1)})}})}
export const move=({ids=[],box,dx,dy,with_land})=>edit('moved a group',()=>{if(with_land&&(!box||dx%C||dy%C))throw Error('To move land, give a box, and use steps of 4 m for dx and dy.');const D=L.D,I=D.items.filter(o=>ids.includes(o.id)||box&&L.within(o.x,o.y,box)),P=new Set(D.lines.flatMap(l=>l.p.filter(p=>ids.includes(l.id)||box&&L.within(...p,box))));if(!I.length&&!P.size&&!with_land)throw Error('Nothing is selected. Check the ids or the box.')
 for(const o of I)if(o.t!='note')for(const[q]of L.tied(o))P.add(q);const out=[...I.map(o=>[o.x,o.y]),...P,...(with_land?[[box[0],box[1]],[box[2],box[3]]]:[])].find(p=>!L.within(p[0]+dx,p[1]+dy));if(out)throw Error(`${[out[0]+dx,out[1]+dy]} would be outside the map. Nothing was moved.`)
 for(const o of I){o.x+=dx;o.y+=dy}for(const q of P){q[0]+=dx;q[1]+=dy}if(with_land)L.moveLand(box,dx,dy);return{moved:I.map(o=>o.name||o.t),line_points_moved:P.size}})
export const size=area=>edit('map size',()=>{if(!S.okArea(area))throw Error('Sides must be whole metres, at least 400 m apart, and inside x -600 to 1800, y -500 to 1400.');L.D.area=area;L.H=L.H.slice();L.F=L.F.slice();L.fill();const best=L.unrealArea();return{area,...(best+''!=area+''&&{unreal_does_not_fit:`Unreal takes sides of 63, 126, 189 ... m. Nearest: ${JSON.stringify(best)}`}),outside:L.D.items.filter(o=>!L.within(o.x,o.y)).map(o=>o.name||o.t)}})
export function check({from,to}){load();const r={problems:L.checks(),roads:L.D.lines.filter(L.way).map(l=>({id:l.id,name:l.name,steepest_deg:L.steep(l).top,too_steep_m:L.steep(l).bad})),...(()=>{const w=L.walkable(),n=v=>Math.round(w.A.filter(a=>a==v).length/w.A.length*100);return{on_foot:{from:L.walkStart()?.name,reached_percent_of_map:n(1),walkable_but_cut_off_percent:n(2),places_not_reached:L.D.items.filter(o=>o.t!='note'&&L.within(o.x,o.y)&&!w.near(o.x,o.y,L.KIND[o.t].r*o.s*.6+4)).map(o=>({id:o.id,name:o.name||o.t}))}}})()};if(from==null)return r;const f=i=>L.D.items.find(o=>o.id==i)||(()=>{throw Error(`There is no place with id ${i}.`)})(),a=f(from),b=f(to),d=L.distances(a,L.D.lines.filter(L.way))(b);return{straight_m:Math.round(L.hyp([a.x,a.y],[b.x,b.y])),by_road_m:d&&Math.round(d),walk_seconds:d&&Math.round(d/1.5),run_seconds:d&&Math.round(d/5),from_sees_to:L.sees(a,b),to_sees_from:L.sees(b,a)}}

// ---- copies of the map, in a folder beside it
const folder=()=>file.replace(/\.json$/,'')+' copies'
export function copies({action,name}){need();const dir=folder(),all=fs.existsSync(dir)?fs.readdirSync(dir).filter(f=>f.endsWith('.json')):[];if(action=='list')return{folder:dir,copies:all}
 if(!name||/[\\/:]/.test(name))throw Error('Give a simple name without / or :.');const f=path.join(dir,name.replace(/\.json$/,'')+'.json');if(action=='save'){if(fs.existsSync(f))throw Error('A copy with this name exists. Choose another name. Copies are never replaced.');fs.mkdirSync(dir,{recursive:true});fs.copyFileSync(file,f);return{saved:f}}
 const d=parse(f);return edit('opened copy '+name,()=>{show(d);L.D.area=d.area;return{opened:f}})}

// ---- merging two versions. `start` is the map both began with: only with it can one tell "I deleted it" from "they added it".
// The joining itself is S.merge, the same as in the editor, so both ask the same questions. A rule is applied first: it gives both versions the chosen side, so nothing is left to ask there.
export function merge({mine,theirs,start,out,prefer='ask',choose=[],preview}){const time=fs.statSync(mine).mtimeMs,M=parse(mine),T=parse(theirs),B=start?parse(start):null,used=new Set,did=[];if(!preview&&!out)throw Error('Give out: the path for the result.');out=out&&path.resolve(out);const into=out==path.resolve(mine);if(!preview&&!into&&fs.existsSync(out))throw Error(`${out} exists already. Give a new file name, or the path of mine to change mine itself.`)
 const label=o=>`${o.name||(L.KIND[o.t]||L.LINE[o.t]).n} (${o.t}, id ${o.id})`,at=(d,K,id)=>d[K].find(o=>o.id==id),m0=S.clone(M),t0=S.clone(T),eq=(u,v)=>js(Object.entries(u||{}).sort())==js(Object.entries(v||{}).sort())
 for(const[i,c]of choose.entries()){const from=c.take=='mine'?m0:t0,hit=t=>{used.add(i);did.push(`${t}: ${c.take}`)}
  if(c.size){if(js(m0.area)!=js(t0.area)){M.area=[...from.area];T.area=[...from.area];hit('map size')}continue}
  if(c.land){fresh(m0);const R=reach(c.land);let k=0;for(let n=0;n<M.H.length;n++)if(['H','F','G'].some(g=>m0[g][n]!=t0[g][n])&&!R(X0+n%GW*C,Y0+(n/GW|0)*C)[0]){k++;for(const g of['H','F','G'])M[g][n]=T[g][n]=from[g][n]}if(k)hit(`land in ${k} points`);continue}
  for(const K of['items','lines'])for(const id of new Set([...m0[K],...t0[K]].map(o=>o.id))){const u=at(m0,K,id),v=at(t0,K,id),w=at(from,K,id),n=v||u;if(eq(u,v)||!(c.id==id||c.type==n.t||c.name&&[u?.name,v?.name].includes(c.name)))continue
   if(c.field){const F=c.field=='pos'?['x','y']:[c.field];if(!u||!v||F.every(k=>js(u[k])==js(v[k])))continue;for(const D of[M,T])for(const k of F){const o=at(D,K,id);if(w[k]===undefined)delete o[k];else o[k]=structuredClone(w[k])}}
   else for(const D of[M,T]){D[K]=D[K].filter(o=>o.id!=id);if(w)D[K].push(structuredClone(w))}
   hit(label(n)+(c.field?' '+c.field:''))}}
 const idle=choose.filter((_,i)=>!used.has(i));if(idle.length)throw Error(`These rules match nothing, so nothing was written: ${js(idle)}. Check names, types and ids with map_read.`)
 const first=S.merge(B,M,T),r=prefer=='ask'?first:S.merge(B,M,T,Object.fromEntries(first.conflicts.map(c=>[c.key,prefer]))),d=r.result,open=prefer=='ask'?first.conflicts:[]
 for(let n=0;n<d.H.length;n++)if(d.H[n]==NO*50){const o=M.H[n]!=NO*50?M:T;for(const g of['H','F','G'])d[g][n]=o[g][n]} // land is never lost
 if(prefer!='ask'&&first.conflicts.length)did.push(`${first.conflicts.length} things that both changed: ${prefer}`)
 const thing=c=>at(m0,c.kind,c.id)||at(t0,c.kind,c.id),none=v=>v===undefined?'not there':v,spot=c=>c.kind=='land'?[(c.box[0]+c.box[2])/2,(c.box[1]+c.box[3])/2]:c.kind=='area'?null:(o=>o.p?o.p[o.p.length>>1]:[o.x,o.y])(thing(c))
 const questions=open.map((c,i)=>({number:i+1,...(c.kind=='land'?{what:'land that '+(start?'both changed':'is different'),box:c.box,points:c.cells,rule:{land:{box:c.box}}}:c.kind=='area'?{what:'map size',mine:c.mine,theirs:c.theirs,rule:{size:true}}:{what:label(thing(c)),...(c.field!='*'&&{field:c.field}),mine:none(c.mine),theirs:none(c.theirs),rule:{id:c.id,...(c.field!='*'&&{field:c.field})}})}))
 const told={start_map_used:!!start,rules_used:did,joined_without_a_question:r.from}
 if(preview){const marks=open.map((c,i)=>[spot(c),i+1]).filter(q=>q[0]).slice(0,99),w=460,P=[m0,d,t0].map(x=>{show(x);L.D.area=x.area;L.cut();return paint({box:d.area,width:w,marks})}),h=P[0].h,W=w*3+20,px=Buffer.alloc(W*h*3,20);P.forEach((p,i)=>{for(let y=0;y<h;y++)p.px.copy(px,(y*W+i*(w+10))*3,y*w*3,(y+1)*w*3)});if(file)load()
  return{png:png(px,W,h),told:{picture:'left = mine, middle = the result now, right = theirs. The numbers are the questions.',...told,questions:questions.slice(0,40),questions_total:questions.length}}}
 if(open.length)return{written:false,...told,questions:questions.slice(0,40),questions_total:questions.length,next:'Ask the user about these questions. preview shows them as a picture. Then call again: put `take` in the rule of each question and give them in choose, or use prefer if the user wants one side for all of them.'}
 const put=()=>{if(into&&fs.statSync(mine).mtimeMs!=time)throw Error('The map changed in the meantime, so nothing was written. Try again.');fresh(d);L.D.area=d.area;L.fill();L.cut();return{written:out,...told,problems_in_result:L.checks()}};if(into){openMap(mine);return edit('merge',put)}const a=put();save(out,now());if(file)load();return a}

// ---- picture
const DIG=[31599,9362,29671,29391,23497,31183,31215,29257,31727,31695] // the digits 0 to 9, 3 x 5 dots each
const png=(px,w,h)=>{const raw=Buffer.alloc((w*3+1)*h);for(let j=0;j<h;j++)px.copy(raw,j*(w*3+1)+1,j*w*3,(j+1)*w*3);const part=(t,d)=>{const b=Buffer.concat([Buffer.from(t),d]),o=Buffer.alloc(b.length+8);o.writeUInt32BE(d.length);b.copy(o,4);o.writeUInt32BE(zlib.crc32(b),b.length+4);return o},hd=Buffer.alloc(13);hd.writeUInt32BE(w);hd.writeUInt32BE(h,4);hd[8]=8;hd[9]=2
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),part('IHDR',hd),part('IDAT',zlib.deflateSync(raw)),part('IEND',Buffer.alloc(0))])}
export function picture(o){load();const{px,w,h,legend,k,a}=paint(o);return{png:png(px,w,h),legend,scale:`1 pixel = ${(1/k).toFixed(2)} m. North is up. The top left corner is x ${a[0]}, y ${a[1]}.`}}
// Paints the map that is loaded now. `marks` = [[place, number], ...] are drawn in place of the numbers of the places.
function paint({box,width=900,view='map',marks}){const a=box||L.D.area,k=width/(a[2]-a[0]),w=width,h=Math.round((a[3]-a[1])*k);if(h>1600||h<20)throw Error('This box is too narrow for a picture. Use a box with sides that are more alike.');const px=Buffer.alloc(w*h*3),soil=L.surface(2),col={1:[143,174,98],2:[176,134,88],3:[150,147,136],4:[196,186,160],5:[226,205,146],6:[112,92,70],7:[206,198,182],8:[104,122,62]},A=L.D.area,feet=view=='walk'&&L.walkable(),lakes=L.D.lines.filter(l=>l.t=='lake').map(L.ring)
 const ramp=[[0,92,158,112],[8,160,196,120],[20,232,222,138],[38,228,176,92],[60,190,116,72],[85,142,84,72],[110,240,234,230]],hue=z=>{let i=0;while(i<5&&z>ramp[i+1][0])i++;const f=L.clamp((z-ramp[i][0])/(ramp[i+1][0]-ramp[i][0]));return[1,2,3].map(c=>ramp[i][c]+(ramp[i+1][c]-ramp[i][c])*f)}
 const dot=(x,y,c)=>{x|=0;y|=0;if(x>=0&&y>=0&&x<w&&y<h)for(let q=0;q<3;q++)px[(y*w+x)*3+q]=c[q]},disc=(x,y,r,c)=>{for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++)if(i*i+j*j<=r*r)dot(x+i,y+j,c)}
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){const x=a[0]+i/k,y=a[1]+j/k;if(!L.within(x,y)){dot(i,j,[20,32,28]);continue}const z=L.ground(x,y),l=L.clamp(1+(L.ground(x+3,y)-L.ground(x-3,y)+L.ground(x,y+3)-L.ground(x,y-3))*.05,.55,1.25),c=lakes.some(P=>L.inside([x,y],P))?[70,135,156]:view=='height'?hue(z):view=='walk'?[[196,64,54],[150,200,120],[240,190,80],[70,135,170],[60,60,66]][feet.A[Math.round((y-A[1])/2)*feet.w+Math.round((x-A[0])/2)]]:col[soil.A[Math.round((y-A[1])/2)*soil.w+Math.round((x-A[0])/2)]];dot(i,j,c.map(v=>Math.min(255,v*l)))}
 for(const l of L.D.lines){const c={river:[70,135,156],stream:[70,135,156],road:[236,214,164],path:[236,214,164],stairs:[224,220,208],wall:[60,60,60],fence:[94,68,44],cliff:[50,50,54]}[l.t],P=L.LINE[l.t].closed?null:L.walk(l);if(P)P.forEach((p,i)=>{if(i)for(let f=0;f<1;f+=.1)disc((P[i-1][0]+(p[0]-P[i-1][0])*f-a[0])*k,(P[i-1][1]+(p[1]-P[i-1][1])*f-a[1])*k,Math.max(1,Math.round(l.w*k/2)),c)})}
 const legend=[],sign=(x,y,n,bg,ink)=>{const s=String(n),W=s.length*8+3;for(let v=-8;v<8;v++)for(let u=0;u<W;u++)dot(x-W/2+u,y+v,bg);[...s].forEach((d,e)=>{for(let b=0;b<15;b++)if(DIG[d]>>(14-b)&1)for(let v=0;v<2;v++)for(let u=0;u<2;u++)dot(x-W/2+2+e*8+b%3*2+u,y-5+(b/3|0)*2+v,ink)})}
 for(const o of L.D.items){if(!L.within(o.x,o.y,a))continue;const x=(o.x-a[0])*k,y=(o.y-a[1])*k;if(o.t=='group')for(const q of L.houses(o))disc((o.x+q[0]*o.s-a[0])*k,(o.y+q[1]*o.s-a[1])*k,Math.max(2,Math.round(5*k)),[141,75,50]);if(marks){if(o.t!='note'&&o.t!='group')disc(x,y,3,[60,30,24]);continue}
  sign(x,y,legend.push(`${legend.length+1} = ${o.name||L.KIND[o.t].n} (id ${o.id})`),[30,30,36],[255,230,120])}
 for(const[p,n]of marks||[])sign((p[0]-a[0])*k,(p[1]-a[1])*k,n,[196,63,44],[255,255,255])
 return{px,w,h,legend,k,a}}
export const info=()=>{load();return{file,area:L.D.area,places:L.D.items.length,lines:L.D.lines.length,problems:L.checks()}}
