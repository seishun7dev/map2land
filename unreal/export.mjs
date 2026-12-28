// Run: node unreal/export.mjs [map file]. Writes unreal/out/map.json for import.py: the land every 1 m, the ground types, and every place, line and tree.
import fs from'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';import{L,open}from'../mcp/map.mjs';import'../page/sync.js'
const here=p=>fileURLToPath(new URL(p,import.meta.url)),map=process.argv[2]||here('../example-map.json');open(map)
const[x0,y0,x1,y1]=L.D.area,parts=[Math.ceil((x1-x0)/63),Math.ceil((y1-y0)/63)],w=parts[0]*63+1,h=parts[1]*63+1,{X0,Y0,C,GW}=globalThis.SYNC,[ci,cj,di,dj]=L.cells()
// The map has a height every 4 m. This curve goes exactly through them (Catmull-Rom), so slopes are round and not folded.
const E=new Float32Array(GW*globalThis.SYNC.GH);for(let j=cj;j<=dj;j++)for(let i=ci;i<=di;i++)E[j*GW+i]=L.ground(X0+i*C,Y0+j*C)
const k4=f=>[(-f+2*f*f-f*f*f)/2,(2-5*f*f+3*f*f*f)/2,(f+4*f*f-3*f*f*f)/2,(f*f*f-f*f)/2],at=(i,j)=>E[L.clamp(j,cj,dj)*GW+L.clamp(i,ci,di)]
const H=new Float32Array(w*h);for(let j=0;j<h;j++)for(let i=0;i<w;i++){const u=(Math.min(x0+i,x1)-X0)/C,v=(Math.min(y0+j,y1)-Y0)/C,a=Math.floor(u),b=Math.floor(v),A=k4(u-a),B=k4(v-b);let z=0;for(let n=0;n<4;n++)for(let m=0;m<4;m++)z+=B[n]*A[m]*at(a+m-1,b+n-1);H[j*w+i]=z*100}
const height=(x,y)=>H[Math.round(L.clamp(y-y0,0,h-1))*w+Math.round(L.clamp(x-x0,0,w-1))]
// Ground weights, with soft edges about 2 m wide
const s=L.surface(1),ground={};for(let t=1;t<L.GROUND.length;t++){const W=new Uint8Array(w*h);let any=false;for(let j=0;j<h;j++)for(let i=0;i<w;i++){let c=0;for(const[a,b]of[[0,0],[1,0],[-1,0],[0,1],[0,-1]])c+=s.A[L.clamp(j+b,0,s.h-1)*s.w+L.clamp(i+a,0,s.w-1)]==t;if(c){W[j*w+i]=c*51;any=true}}ground[L.GROUND[t]]=any?Buffer.from(W.buffer).toString('base64'):null}
const cm=v=>Math.round(v*100),put=(x,y,z,r,scale=[1,1,1],pitch=0)=>[cm(x),cm(y),Math.round(z),+r.toFixed(1),scale.map(v=>+v.toFixed(3)),+pitch.toFixed(1)]
// Height in m between the 1 m points, for steps
const fine=(x,y)=>{const u=L.clamp(x-x0,0,w-1.001),v=L.clamp(y-y0,0,h-1.001),i=u|0,j=v|0,f=u-i,g=v-j,k=j*w+i;return((H[k]*(1-f)+H[k+1]*f)*(1-g)+(H[k+w]*(1-f)+H[k+w+1]*f)*g)/100}
const items=[],many={forest:[],water:[],wall:[],fence:[],cliff:[],stairs:[]}
for(const l of L.D.lines)if(l.t=='stairs')for(const[x,y,top,turn,d]of L.steps(l,fine))if(L.within(x,y))many.stairs.push(put(x,y,top*100-18,turn*57.3,[d,l.w,.18]))
for(const o of L.D.items){if(o.t=='note'||!L.within(o.x,o.y))continue;const one=(id,t,x,y,r,s)=>{const w=t=='bridge'?L.waterAt(x,y):null;items.push({id,type:t,name:o.name,at:put(x,y,w==null?height(x,y):w*100+60,r,[s,s,s])})};if(o.t=='group')L.houses(o).forEach((q,i)=>one(`${o.id}-${i}`,'house',o.x+q[0]*o.s,o.y+q[1]*o.s,q[2]*57.3,o.s));else one(''+o.id,o.t,o.x,o.y,o.r||0,o.s)}
for(const l of L.D.lines){const P=L.LINE[l.t].closed?[]:L.walk(l),z=L.water(l)&&L.levels(l,P);for(let i=1;i<P.length;i++){const[a,b]=[P[i-1],P[i]],m=[(a[0]+b[0])/2,(a[1]+b[1])/2],d=L.hyp(a,b),r=Math.atan2(b[1]-a[1],b[0]-a[0])*57.3;if(!d||!L.within(...m))continue
 // each piece is a 1 m block, scaled to length, width and height
 if(z)many.water.push(put(...m,(z[i]+z[i-1])*50,r,[d*1.7,l.w+(l.t=='river'?16:5),1],Math.atan2(z[i]-z[i-1],d)*57.3));else if(l.t=='wall')many.wall.push(put(...m,height(...m),r,[d*1.05,l.w||2,3]));else if(l.t=='fence')many.fence.push(put(...m,height(...m),r,[d,.25,1.4]));else if(l.t=='cliff')many.cliff.push(put(...m,height(...m),r,[d*1.3,l.w||4,l.h??10]))}}
// a lake is flat strips, 4 m apart. They reach 3 m into the shore, and the land hides that part
for(const l of L.D.lines)if(l.t=='lake'){const P=L.ring(l),X=P.map(p=>p[0]),Y=P.map(p=>p[1]),z=L.lakeLevel(l)*100;for(let y=Math.min(...Y);y<=Math.max(...Y)+2;y+=4){let a=null;for(let x=Math.min(...X)-2;x<=Math.max(...X)+4;x+=2){const q=[-2,0,2].some(d=>L.inside([x,y+d],P));if(q&&a==null)a=x;if(!q&&a!=null){many.water.push(put((a+x)/2,y,z,0,[x-a+6,4.2,1]));a=null}}}}
// trees keep off places, fields, water and roads
const rings=L.D.lines.filter(l=>L.LINE[l.t].closed).map(l=>({P:L.ring(l)})),ways=L.D.lines.filter(l=>!L.LINE[l.t].closed).flatMap(l=>L.walk(l).map(p=>[p[0],p[1],(l.w||2)/2+4])),near=new Map;for(const p of ways)for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const k=Math.floor(p[0]/50)+i+','+(Math.floor(p[1]/50)+j);near.has(k)?near.get(k).push(p):near.set(k,[p])}
const solid=[...L.D.items.filter(o=>o.t!='note'&&o.t!='tree'&&o.t!='group').map(o=>[o.x,o.y,L.KIND[o.t].r*o.s+3]),...L.D.items.filter(o=>o.t=='group').flatMap(o=>L.houses(o).map(q=>[o.x+q[0]*o.s,o.y+q[1]*o.s,11*o.s]))]
for(const[x,y,size]of L.trees((x,y)=>!L.within(x,y)||L.waterAt(x,y)!=null||solid.some(o=>Math.hypot(o[0]-x,o[1]-y)<o[2])||(near.get(Math.floor(x/50)+','+Math.floor(y/50))||[]).some(p=>Math.hypot(p[0]-x,p[1]-y)<p[2])||rings.some(l=>L.inside([x,y],l.P)||L.near([x,y],[...l.P,l.P[0]]).d<4))){const k=size/28;many.forest.push(put(x,y,height(x,y),(x*37+y*91)%360,[k,k,k]))}
const roads=L.D.lines.filter(L.way).map(l=>({name:l.name||l.t,map_steepest:L.steep(l).top,at:L.walk(l).filter(p=>L.within(p[0],p[1])).map(p=>[cm(p[0]),cm(p[1])])})),start=L.D.items.find(o=>o.t=='group')||L.D.items[0]||{x:(x0+x1)/2,y:(y0+y1)/2}
fs.mkdirSync(here('out'),{recursive:true});fs.writeFileSync(here('out/map.json'),JSON.stringify({name:path.basename(map,'.json').replace(/\W/g,'_').replace(/^./,c=>c.toUpperCase()),corner:[x0*100,y0*100],parts,w,h,heights:Buffer.from(H.buffer).toString('base64'),ground,items,many,roads,start:[cm(start.x),cm(start.y),Math.round(height(start.x,start.y))]}))
console.log(`${w} x ${h} m, ${items.length} places, ${Object.entries(many).map(([k,v])=>v.length+' '+k).join(', ')}, height ${(H.reduce((a,b)=>Math.min(a,b))/100).toFixed(1)} to ${(H.reduce((a,b)=>Math.max(a,b))/100).toFixed(1)} m`)
const fit=L.unrealArea();if(fit+''!=L.D.area+'')console.log(`Unreal cannot make ${x1-x0} x ${y1-y0} m, so the east and south edge get a flat strip. In the editor, choose Map size and press "Use ${fit[2]-fit[0]} × ${fit[3]-fit[1]} m".`)
