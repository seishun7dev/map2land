// The map itself: ground height, forest, places and lines. All numbers are metres. x goes east, y goes south.
const{X0,Y0,C,GW,GH,NO}=SYNC
const hyp=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),step=(a,b,v)=>{v=clamp((v-a)/(b-a));return v*v*(3-2*v)}
const RND=Float32Array.from({length:65536},(_,i)=>{const s=Math.sin(i*127.1+311.7)*43758.5453;return s-Math.floor(s)}),cell=(x,y)=>RND[((x&255)<<8)|(y&255)]
function noise(x,y){const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g),a=cell(i,j),b=cell(i+1,j),c=cell(i,j+1),d=cell(i+1,j+1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v}
const fbm=(x,y)=>.53*noise(x,y)+.27*noise(x*2+9,y*2+4)+.13*noise(x*4+3,y*4+7)+.07*noise(x*8,y*8)
function curve(P,closed){if(closed)return P;const o=[];for(let i=0;i<P.length-1;i++){const a=P[i-1]||P[i],b=P[i],c=P[i+1],d=P[i+2]||c
 for(let k=0;k<12;k++){const t=k/12;o.push([0,1].map(j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t)))}}
 o.push(P.at(-1));return o}
// The outline of a closed line. A lake is round, a field has corners.
const ring=l=>{const P=l.p,n=P.length;return l.t=='lake'&&n>2?curve([P[n-1],...P,P[0],P[1]]).slice(12,12*(n+1)):P}
const near=(p,P)=>{let b=1e9,a=0,q=P[0];for(let i=1;i<P.length;i++){const s=P[i-1],e=P[i],d=[e[0]-s[0],e[1]-s[1]],f=clamp(((p[0]-s[0])*d[0]+(p[1]-s[1])*d[1])/(d[0]**2+d[1]**2||1)),m=[s[0]+d[0]*f,s[1]+d[1]*f],D=hyp(p,m);if(D<b){b=D;a=Math.atan2(d[1],d[0]);q=m}}return{d:b,a,p:q}}
const inside=(p,P)=>{let r=false;for(let i=0,j=P.length-1;i<P.length;j=i++)if(P[i][1]>p[1]!=P[j][1]>p[1]&&p[0]<(P[j][0]-P[i][0])*(p[1]-P[i][1])/(P[j][1]-P[i][1])+P[i][0])r=!r;return r}

// What can be put on the map. r = how much room it needs.
const KIND={
 house:{n:'House',r:9},group:{n:'Group of houses',r:70},farm:{n:'Farmhouse',r:26},store:{n:'Storehouse',r:11},long:{n:'Longhouse',r:15},smith:{n:'Smithy',r:12},shrine:{n:'Shrine',r:24},castle:{n:'Castle',r:66},
 tower:{n:'Watchtower',r:7},gate:{n:'Gate',r:9},beacon:{n:'Signal fire',r:8},camp:{n:'Camp',r:25},yard:{n:'Open yard',r:20},well:{n:'Well',r:5},ford:{n:'Ford',r:24},bridge:{n:'Bridge',r:22},weir:{n:'Fish weir',r:16},tree:{n:'Big old tree',r:13},rock:{n:'Rocks',r:13},note:{n:'Name only',r:12}}
const LINE={road:{n:'Road',w:8},path:{n:'Foot path',w:3.5},stairs:{n:'Stairs',w:4},river:{n:'River',w:30},stream:{n:'Stream',w:8},lake:{n:'Lake',closed:1},wall:{n:'Stone wall',w:5},fence:{n:'Fence',w:2},rice:{n:'Rice field',closed:1},crop:{n:'Dry field',closed:1},cliff:{n:'Cliff',w:4}}
// Ground types. 0 means the map chooses by itself: see surface().
const GROUND=['Automatic','Grass','Earth','Rock','Gravel','Sand','Mud','Paving','Leaves']
let D,H,F,G=new Uint8Array(GW*GH),E=new Float32Array(GW*GH),uid=1
// First and last column and row of cells of the map (or of a box). The edge can fall between two cells: then the one just past it counts too.
const cells=(b=D.area)=>[Math.max(0,Math.floor((b[0]-X0)/C)),Math.max(0,Math.floor((b[1]-Y0)/C)),Math.min(GW-1,Math.ceil((b[2]-X0)/C)),Math.min(GH-1,Math.ceil((b[3]-Y0)/C))]
const within=(x,y,b=D.area)=>x>=b[0]&&x<=b[2]&&y>=b[1]&&y<=b[3]
// Takes over other heights and forest. Land that exists is never lost: where the other one has none, the land from now stays.
function over(h,f,g){if(H)for(let n=0,own=false;n<h.length;n++)if(h[n]==NO&&H[n]!=NO){if(!own){h=h.slice();f=f.slice();g=g.slice();own=true}h[n]=H[n];f[n]=F[n];g[n]=G[n]}H=h;F=f;G=g}
// Gives cells of the map without land the average of the land near them, ring after ring, starting at the land. `bump` is a fixed pattern of hills: high land gets it, flat land stays flat, and very high edges come down slowly. Values are rounded as they are sent, so two people get the same land.
const bump=n=>.5+fbm((n%GW*C)/75+5,((n/GW|0)*C)/75+30)
function fill(){const[i0,j0,i1,j1]=cells(),r=(v,m)=>Math.round(v*m)/m,R=3;let todo=[];for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)if(H[j*GW+i]==NO)todo.push(j*GW+i)
 const near1=n=>{const i=n%GW,j=n/GW|0;for(let b=-1;b<2;b++)for(let a=-1;a<2;a++)if(i+a>=0&&i+a<GW&&j+b>=0&&j+b<GH&&H[n+b*GW+a]!=NO)return true}
 while(todo.length){const next=[],set=[];for(const n of todo){if(!near1(n)){next.push(n);continue}const i=n%GW,j=n/GW|0;let h=0,f=0,c=0;for(let b=-R;b<=R;b++)for(let a=-R;a<=R;a++){const k=n+b*GW+a;if(i+a<0||i+a>=GW||j+b<0||j+b>=GH||H[k]==NO)continue;h+=r(H[k],50)/bump(k);f+=r(F[k],255);c++}h/=c;set.push(n,(h>75?75+(h-75)*.95:h)*bump(n),f/c)}
  if(!set.length)return;for(let k=0;k<set.length;k+=3){H[set[k]]=r(set[k+1],50);F[set[k]]=r(set[k+2],255)}todo=next}}
// Moves the land in a box by whole cells. Inside the box heights stay exact; a band of 40 m around it blends in; the old place is filled from the land around it.
function moveLand(box,dx,dy){if(!dx&&!dy)return;const h=H,f=F,g=G,[i0,j0,i1,j1]=cells(),B=40,to=dy/C*GW+dx/C;H=H.slice();F=F.slice();G=G.slice();const[a,b,c,d]=cells([box[0]-B,box[1]-B,box[2]+B,box[3]+B]),each=go=>{for(let j=Math.max(b,j0);j<=Math.min(d,j1);j++)for(let i=Math.max(a,i0);i<=Math.min(c,i1);i++){const x=X0+i*C,y=Y0+j*C;go(j*GW+i,Math.hypot(Math.max(box[0]-x,0,x-box[2]),Math.max(box[1]-y,0,y-box[3])),i+dx/C,j+dy/C)}}
 each((n,out)=>{if(!out){H[n]=NO;G[n]=0}});fill()
 each((n,out,i,j)=>{if(out>=B||i<i0||i>i1||j<j0||j>j1)return;const w=1-step(0,B,out),m=n+to;H[m]=h[n]*w+H[m]*(1-w);F[m]=f[n]*w+F[m]*(1-w);if(!out)G[m]=g[n]})}
const I=(t,name,x,y,o={})=>({id:uid++,t,name,x,y,r:0,s:1,...o}),L=(t,name,p,o={})=>({id:uid++,t,name,p,w:LINE[t].w,...o})
// The example map: what a new map file and Start again begin with. example-map.json is the same map.
function fresh(){uid=1;D={area:[...SYNC.AREA],lines:[L('river','River',[[930,0],[915,150],[960,300],[940,430],[900,580],[930,740],[960,900]]),
 L('road','West road',[[0,440],[200,420],[380,410],[520,420]]),L('road','Castle road',[[520,420],[430,370],[345,320]]),L('road','East road',[[520,420],[700,440],[940,430],[1060,440],[1200,420]]),L('road','South road',[[520,420],[530,520],[540,600],[560,760],[570,900]]),
 L('path','Shrine path',[[520,420],[600,330],[660,240],[700,195]]),L('rice','Rice field',[[680,500],[830,500],[830,590],[690,600]]),L('lake','Lake',[[730,690],[810,680],[840,740],[780,780],[725,750]])],
 items:[I('castle','Castle',300,300,{main:1}),I('group','Village',520,420,{n:14,size:70,main:1}),I('farm','Farmhouse',540,600,{main:1}),I('ford','Ford',940,430,{main:1}),I('shrine','Shrine',700,180,{main:1}),I('tree','Old tree',640,385)]}
 const h=new Float32Array(GW*GH).fill(NO),f=new Float32Array(GW*GH),[i0,j0,i1,j1]=cells(),hills=[[170,110,170,110,70],[500,70,190,90,60],[1090,150,130,150,75],[1090,720,140,170,80],[650,870,130,70,45],[170,770,200,140,75]],keep=D.lines.filter(l=>way(l)||water(l)).flatMap(l=>curve(l.p))
 for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=X0+i*C,y=Y0+j*C,wx=x+(fbm(x/80,y/80)-.5)*50,wy=y+(fbm(x/80+40,y/80+17)-.5)*50;let v=0;for(const[a,b,r,s,t]of hills)v=Math.max(v,t*Math.max(0,1-((wx-a)/r)**2-((wy-b)/s)**2)**1.3)
  let d=1e9;for(const p of keep)d=Math.min(d,hyp(p,[x,y]));const top=(a,b,t,r0,r1)=>3+t*(1-step(r0,r1,Math.hypot(x-a,y-b))),z=Math.max(3+v*step(12,75,d)*(.8+.4*fbm(x/40,y/40)),top(300,300,16,50,125),top(700,180,24,25,120)),q=fbm(x/48+70,y/48)
  h[j*GW+i]=z;f[j*GW+i]=Math.hypot(x-300,y-300)<120||Math.hypot(x-700,y-180)<45?0:clamp((step(9,22,z)*.95+step(.6,.68,q)*.8)*(.6+.6*q))}
 over(h,f,new Uint8Array(GW*GH))}
const sample=(A,x,y)=>{const a=D.area;x=clamp((clamp(x,a[0],a[2])-X0)/C,0,GW-1.001);y=clamp((clamp(y,a[1],a[3])-Y0)/C,0,GH-1.001);const i=x|0,j=y|0,f=x-i,g=y-j,k=j*GW+i;return(A[k]*(1-f)+A[k+1]*f)*(1-g)+(A[k+GW]*(1-f)+A[k+GW+1]*f)*g}
const ground=(x,y)=>sample(E,x,y)
// Points about 4 m apart along a line, with the distance from its start.
function walk(l){const o=[];let s=0,q=null;for(const p of curve(l.p)){if(q){const d=hyp(q,p),k=Math.ceil(d/C);for(let i=1;i<=k;i++)o.push([q[0]+(p[0]-q[0])*i/k,q[1]+(p[1]-q[1])*i/k,s+d*i/k]);s+=d}else o.push([...p,0]);q=p}return o}
const water=l=>l.t=='river'||l.t=='stream',way=l=>l.t=='road'||l.t=='path'||l.t=='stairs',cover=l=>l.g||(l.t=='stairs'?7:2),deep=l=>l.dep??(l.t=='river'?1.2:.4)
// Height of the water at each of those points: an even fall from l0 at the start to l1 at the end.
// A stream also follows the land down, so it never hangs in the air.
const levels=(l,P)=>{let low=1e9;return P.map(p=>{const z=(l.l0??0)+((l.l1??0)-(l.l0??0))*p[2]/(P.at(-1)[2]||1);return l.t=='stream'?low=Math.min(low,z,sample(H,p[0],p[1])-.2):z})}
const fieldLevel=l=>{if(l.z!=null)return l.z;let s=0,n=0;const X=l.p.map(p=>p[0]),Y=l.p.map(p=>p[1]);for(let y=Math.min(...Y);y<=Math.max(...Y);y+=C)for(let x=Math.min(...X);x<=Math.max(...X);x+=C)if(inside([x,y],l.p)){s+=sample(H,x,y);n++}return n?Math.round(s/n*10)/10:sample(H,...l.p[0])}
// Height of a lake's water. If nobody set it: 0.3 m under the lowest point of its shore, so it cannot run out.
const lakeLevel=l=>l.z??Math.round((Math.min(...ring(l).map(p=>sample(H,...p)))-.3)*10)/10
// The finished land E: the painted land H, then rice fields made level, then roads cut into the slope, then lakes and river beds.
function cut(){E.set(H)
 const box=(x0,y0,x1,y1,go)=>{for(let j=Math.max(0,Math.ceil((y0-Y0)/C));j<=Math.min(GH-1,(y1-Y0)/C);j++)for(let i=Math.max(0,Math.ceil((x0-X0)/C));i<=Math.min(GW-1,(x1-X0)/C);i++)if(H[j*GW+i]!=NO)go(j*GW+i,X0+i*C,Y0+j*C)}
 // side(l) = [flat half width, where the old land starts again]; the nearest point of all lines wins
 const along=(L,side,height,low)=>{const B=new Float32Array(GW*GH).fill(9),Z=new Float32Array(GW*GH);for(const l of L){const P=walk(l),h=height(l,P),[r,R]=side(l);P.forEach((p,n)=>box(p[0]-R,p[1]-R,p[0]+R,p[1]+R,(k,x,y)=>{const v=step(r,R,Math.hypot(x-p[0],y-p[1]));if(v<B[k]){B[k]=v;Z[k]=h[n]}}))}
  for(let k=0;k<B.length;k++)if(B[k]<1){const z=low?Math.min(E[k],Z[k]):Z[k];E[k]=z+(E[k]-z)*B[k]}}
 for(const l of D.lines)if(l.t=='rice'){const z=fieldLevel(l),X=l.p.map(p=>p[0]),Y=l.p.map(p=>p[1]),e=[...l.p,l.p[0]];box(Math.min(...X)-8,Math.min(...Y)-8,Math.max(...X)+8,Math.max(...Y)+8,(k,x,y)=>{E[k]=z+(E[k]-z)*(inside([x,y],l.p)?0:step(0,8,near([x,y],e).d))})}
 along(D.lines.filter(way),l=>[l.w/2+1,l.w/2+7],(l,P)=>{const z=P.map(p=>sample(E,p[0],p[1]));return z.map((_,i)=>{const q=z.slice(Math.max(0,i-3),i+4);return q.reduce((a,b)=>a+b)/q.length})})
 for(const l of D.lines)if(l.t=='lake'){const z=lakeLevel(l),P=ring(l),e=[...P,P[0]],X=P.map(p=>p[0]),Y=P.map(p=>p[1]);box(Math.min(...X)-14,Math.min(...Y)-14,Math.max(...X)+14,Math.max(...Y)+14,(k,x,y)=>{const d=near([x,y],e).d;E[k]=Math.min(E[k],inside([x,y],P)?z-(l.dep??3)*step(0,16,d):z+.3+Math.max(0,E[k]-z-.3)*step(0,14,d))})}
 const fords=D.items.filter(o=>o.t=='ford')
 along(D.lines.filter(water),l=>[l.w/2,l.w/2+(l.t=='river'?34:14)],(l,P)=>levels(l,P).map((z,i)=>z-(fords.some(o=>hyp(P[i],[o.x,o.y])<20*o.s)?Math.min(.35,deep(l)):deep(l))),true)}
// What the ground is made of, one value for each `s` metres of the map. Painted ground wins; the rest follows from slope, forest, fields, roads and rivers.
function surface(s=C){const[x0,y0,x1,y1]=D.area,w=Math.round((x1-x0)/s)+1,h=Math.round((y1-y0)/s)+1,A=new Uint8Array(w*h),own=(x,y)=>G[Math.round((y-Y0)/C)*GW+Math.round((x-X0)/C)]
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){const x=x0+i*s,y=y0+j*s,a=Math.hypot(ground(x+2,y)-ground(x-2,y),ground(x,y+2)-ground(x,y-2))/4;A[j*w+i]=a>.84?3:sample(F,x,y)>.45?8:1}
 const put=(X0_,Y0_,X1_,Y1_,f)=>{for(let j=Math.max(0,Math.ceil((Y0_-y0)/s));j<=Math.min(h-1,(Y1_-y0)/s);j++)for(let i=Math.max(0,Math.ceil((X0_-x0)/s));i<=Math.min(w-1,(X1_-x0)/s);i++){const v=f(x0+i*s,y0+j*s);if(v)A[j*w+i]=v}}
 for(const l of D.lines)if(LINE[l.t].closed){const P=ring(l),X=P.map(p=>p[0]),Y=P.map(p=>p[1]);put(Math.min(...X),Math.min(...Y),Math.max(...X),Math.max(...Y),(x,y)=>inside([x,y],P)&&({rice:6,lake:4}[l.t]||2))}
 for(const[L,r,v]of[[D.lines.filter(way),l=>Math.max(l.w/2,s*.7),cover],[D.lines.filter(water),l=>l.w/2+3,()=>4]])for(const l of L)for(const p of walk(l).flatMap((p,i,a)=>i?[p,[(p[0]+a[i-1][0])/2,(p[1]+a[i-1][1])/2]]:[p]))put(p[0]-r(l),p[1]-r(l),p[0]+r(l),p[1]+r(l),(x,y)=>Math.hypot(x-p[0],y-p[1])<=r(l)&&v(l))
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){const v=own(x0+i*s,y0+j*s);if(v)A[j*w+i]=v}return{w,h,A,s}}
// Height of the water at a point, or null where it is dry.
function waterAt(x,y){let b=null,d0=1e9;for(const l of D.lines)if(l.t=='lake'&&inside([x,y],ring(l))){b=lakeLevel(l);d0=0}for(const l of D.lines)if(water(l)){const P=walk(l),h=levels(l,P);P.forEach((p,i)=>{const d=Math.hypot(p[0]-x,p[1]-y);if(d<l.w/2+8&&d<d0){d0=d;b=h[i]}})}return b!=null&&b>ground(x,y)?b:null}
// Metres of a road or path that are too steep to walk (Unreal's usual limit is 44 degrees), and its steepest slope.
function steep(l){const P=walk(l);let bad=0,top=0;for(let i=1;i<P.length;i++){const d=hyp(P[i-1],P[i])||1,a=Math.atan(Math.abs(ground(P[i][0],P[i][1])-ground(P[i-1][0],P[i-1][1]))/d)*57.3;if(a>44)bad+=d;top=Math.max(top,a)}return{bad:Math.round(bad),top:Math.round(top)}}
// Where people can walk, one value for each 2 m: 0 too steep, 1 can be reached on foot, 2 walkable but cut off, 3 water deeper than 1 m, 4 wall, fence or cliff.
// It starts from the first group of houses, else from a main place. Bridges and gates are open. Houses and trees are not counted.
const WALK=['Too steep','You can walk here','Walkable, but no way to it','Deep water','Wall, fence or cliff']
const walkStart=()=>D.items.find(o=>o.t=='group'&&within(o.x,o.y))||D.items.find(o=>o.main&&within(o.x,o.y))||D.items.find(o=>within(o.x,o.y))
function walkable(){const s=2,[x0,y0,x1,y1]=D.area,w=Math.round((x1-x0)/s)+1,h=Math.round((y1-y0)/s)+1,A=new Uint8Array(w*h),i_=x=>Math.round((x-x0)/s),j_=y=>Math.round((y-y0)/s)
 const disc=(x,y,r,f)=>{for(let j=Math.max(0,j_(y-r));j<=Math.min(h-1,j_(y+r));j++)for(let i=Math.max(0,i_(x-r));i<=Math.min(w-1,i_(x+r));i++)if(Math.hypot(x0+i*s-x,y0+j*s-y)<=r)f(j*w+i,x0+i*s,y0+j*s)}
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){const x=x0+i*s,y=y0+j*s;if(Math.hypot(ground(x+2,y)-ground(x-2,y),ground(x,y+2)-ground(x,y-2))/4<=.966)A[j*w+i]=2}
 for(const l of D.lines){if(water(l)){const P=walk(l),z=levels(l,P);P.forEach((p,n)=>disc(p[0],p[1],l.w/2+8,(k,x,y)=>{if(z[n]-ground(x,y)>1)A[k]=3}))}
  else if(l.t=='lake'){const P=ring(l),z=lakeLevel(l),X=P.map(p=>p[0]),Y=P.map(p=>p[1]);for(let j=Math.max(0,j_(Math.min(...Y)));j<=Math.min(h-1,j_(Math.max(...Y)));j++)for(let i=Math.max(0,i_(Math.min(...X)));i<=Math.min(w-1,i_(Math.max(...X)));i++){const p=[x0+i*s,y0+j*s];if(z-ground(...p)>1&&inside(p,P))A[j*w+i]=3}}}
 for(const l of D.lines)if(['wall','fence','cliff'].includes(l.t)){const P=walk(l);P.forEach((p,n)=>{const q=P[n+1]||p;for(const f of[0,.5])disc(p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f,Math.max(1.5,l.w/2),k=>{A[k]=4})})}
 for(const o of D.items)if(o.t=='bridge'||o.t=='gate'){const a=(o.r||0)/57.3+(o.t=='gate'?1.571:0),n=(o.t=='gate'?8:21)*o.s;for(let d=-n;d<=n;d+=2)disc(o.x+Math.cos(a)*d,o.y+Math.sin(a)*d,3.5*o.s,k=>{A[k]=2})}
 const o=walkStart(),go=[];if(o)for(let r=2;r<60&&!go.length;r+=4)disc(o.x,o.y,r,k=>{if(A[k]==2&&!go.length){A[k]=1;go.push(k)}})
 while(go.length){const k=go.pop(),i=k%w;for(const n of[i?k-1:-1,i<w-1?k+1:-1,k-w,k+w])if(A[n]==2){A[n]=1;go.push(n)}}
 return{w,h,A,s,near:(x,y,r)=>{let ok=false;disc(x,y,r,k=>{ok||=A[k]==1});return ok}}}
// The steps of stairs, each 18 cm high: [x, y, height of the top, turn, length]. Steep land gives short steps, flat land gives long ones. h(x, y) is the height of the land.
function steps(l,h=ground){const P=walk(l),R=.18,out=[];let top=null,from,turn;const end=(x,y)=>{const d=hyp(from,[x,y]);if(d>.01)out.push([(from[0]+x)/2,(from[1]+y)/2,top,turn,d+.05])}
 for(let i=1;i<P.length;i++){const[a,b]=[P[i-1],P[i]],d=hyp(a,b),n=Math.ceil(d/.1);if(!d)continue;const t=Math.atan2(b[1]-a[1],b[0]-a[0]),s=l.w/2-.1
  for(let k=0;k<n;k++){const x=a[0]+(b[0]-a[0])*k/n,y=a[1]+(b[1]-a[1])*k/n,z=Math.max(...[-s,0,s].map(q=>h(x-Math.sin(t)*q,y+Math.cos(t)*q))),up=top==null||z>top+1e-6||z<top-1.5*R
   if(up||t!=turn){if(top!=null)end(x,y);if(up)top=Math.ceil(z/R-1e-6)*R;from=[x,y];turn=t}}}
 if(top!=null)end(...P.at(-1));return out}
// The side that Unreal takes and that is nearest to this map, for the east and south edge.
const unrealArea=(a=D.area)=>[a[0],a[1],...[0,1].map(k=>{const B=SYNC.BLOCK,room=(k?Y0+(GH-1)*C:X0+(GW-1)*C)-a[k];return a[k]+clamp(Math.round((a[k+2]-a[k])/B),7,Math.floor(room/B))*B})]
// Things that look wrong on the map, in plain words.
function checks(){const w=[],R=D.lines.filter(water),X=D.items.filter(o=>['ford','bridge'].includes(o.t)),name=o=>o.name||(KIND[o.t]||LINE[o.t]).n
 for(const l of D.lines.filter(way)){for(const r of R)if(r.t=='river'&&curve(l.p).some(p=>near(p,curve(r.p)).d<4&&!X.some(o=>hyp(p,[o.x,o.y])<34)))w.push(`${name(l)} crosses the river with no ford or bridge.`);const s=steep(l);if(s.bad)w.push(`${name(l)} is too steep to walk for ${s.bad} m. The steepest part is ${s.top}°.`)}
 for(const r of R)if((r.l1??0)>(r.l0??0))w.push(`${name(r)} flows uphill. Its water is higher at the end than at the start.`)
 for(const r of R)if(r.t=='river'){const P=walk(r),h=levels(r,P);let m=0;for(let i=1;i<P.length;i++){const[a,b]=P[i],[c,d]=P[i-1],q=hyp(P[i],P[i-1])||1,s=(r.w/2+16)/q;if([1,-1].some(k=>within(a+(b-d)*s*k,b-(a-c)*s*k)&&ground(a+(b-d)*s*k,b-(a-c)*s*k)<h[i]))m+=q}if(m>12)w.push(`${name(r)}: the water is higher than its banks for ${Math.round(m)} m.`)}
 for(const l of D.lines)if(l.t=='lake'){const P=ring(l),z=lakeLevel(l),low=Math.min(...P.map(p=>sample(H,...p)));if(low<z)w.push(`${name(l)}: the water is ${(z-low).toFixed(1)} m higher than the lowest part of its shore.`);for(const r of D.lines.filter(way))if(walk(r).some(p=>inside(p,P)))w.push(`${name(r)} goes through ${name(l)}.`)}
 const c=D.items.find(o=>o.t=='castle'),k=D.items.find(o=>o.t=='camp'&&o.main);if(c&&k)for(const o of D.items)if(o.main&&o!=k&&o!=c){if(!sees(o,c))w.push(`${name(o)}: the castle is hidden from here.`);if(sees(o,k))w.push(`${name(o)}: the camp can be seen from here.`)}return[...new Set(w)]}
// Where the houses of a group stand: [x, y, turn, number] from its centre. They turn to the nearest road and keep off water, fields and buildings.
function houses(g){const roads=D.lines.filter(way).map(l=>[curve(l.p),l.w]),solid=D.items.filter(o=>o.t!='group'&&o.t!='note'),wet=D.lines.filter(l=>!way(l)),out=[],R=g.size||60
 for(let k=0;k<1800&&out.length<g.n;k++){const t=cell(k,21+g.id)*6.283,r=Math.sqrt(cell(k,34+g.id))*R,p=[g.x+Math.cos(t)*r,g.y+Math.sin(t)*r*.85];let b=1e9,a=(g.r||0)/57.3+t+1.57
  for(const[P,w]of roads){const q=near(p,P);if(q.d-w/2<b){b=q.d-w/2;if(q.d<48)a=q.a}}
  if(b<7||r<17&&g.n>7||out.some(o=>hyp(o,p)<18)||solid.some(o=>hyp([o.x,o.y],p)<KIND[o.t].r*o.s+9)||wet.some(l=>LINE[l.t].closed?inside(p,ring(l))||near(p,[...ring(l),l.p[0]]).d<8:near(p,curve(l.p)).d<l.w/2+9))continue;out.push([...p,a+(cell(k,50)-.5)*.2,k])}
 return out.map(p=>[(p[0]-g.x)/g.s,(p[1]-g.y)/g.s,p[2],p[3]])}
// The turn a new place gets: along the nearest road, or across it for a gate, and across the water for a bridge or ford.
function facing(t,p){if(!['house','long','store','smith','farm','gate','bridge','ford'].includes(t))return 0;const over=t=='bridge'||t=='ford';let b={d:40};for(const l of D.lines)if(over?water(l):way(l)){const q=near(p,curve(l.p));if(q.d<b.d)b=q}return b.a==null?0:Math.round(b.a*57.3+(over||t=='gate'?90:0))}
// Road and path points at a place: they move with it.
const tied=o=>D.lines.filter(way).flatMap(l=>l.p.filter(q=>hyp(q,[o.x,o.y])<Math.max(20,o.t=='group'?20:KIND[o.t].r*o.s+8)).map(q=>[q,...q]))
// Every tree of the forest: [x, y, size, column, row]. blocked(x, y) says where something is built.
function trees(blocked){const[x0,y0,x1,y1]=D.area,o=[];for(let j=Math.floor(y0/8)-1;j<=Math.ceil(y1/8);j++)for(let i=Math.floor(x0/8)-1;i<=Math.ceil(x1/8);i++){const a=i*8+(j&1)*4+(cell(i+1,j+1)-.5)*7,b=j*8+(cell(i+60,j+90)-.5)*7;if(!blocked(a,b)&&cell(i+140,j+33)<sample(F,a,b))o.push([a,b,22+cell(i+9,j+77)*13,i,j])}return o}
const eye=o=>ground(o.x,o.y)+({castle:19,tower:8,beacon:5}[o.t]||1.7),tall=o=>({castle:22,shrine:9,tower:9,camp:4,group:7,farm:8,long:7,beacon:7,tree:16}[o.t]||4)
function clear(x0,y0,z0,x1,y1,z1){const n=Math.ceil(Math.hypot(x1-x0,y1-y0)/5);for(let i=1;i<n;i++){const f=i/n;if(ground(x0+(x1-x0)*f,y0+(y1-y0)*f)>z0+(z1-z0)*f)return false}return true}
const sees=(a,b)=>clear(a.x,a.y,eye(a),b.x,b.y,ground(b.x,b.y)+tall(b))
// Shortest way along roads and paths. Roads join where they come within 7 m of each other.
function distances(from,lines){const N=[],G=[];for(const l of lines){const P=curve(l.p);P.forEach((p,i)=>{N.push([p[0],p[1],l.id]);G.push([]);const k=N.length-1;if(i){const d=hyp(P[i-1],p);G[k].push([k-1,d]);G[k-1].push([k,d])}})}
 for(let i=0;i<N.length;i++)for(let j=i+1;j<N.length;j++)if(N[i][2]!=N[j][2]){const d=hyp(N[i],N[j]);if(d<7){G[i].push([j,d]);G[j].push([i,d])}}
 const close=o=>N.reduce((b,p,i)=>hyp(p,[o.x,o.y])<b[1]?[i,hyp(p,[o.x,o.y])]:b,[-1,1e9]),[s,d0]=close(from),dist=N.map(()=>1e9),done=[];if(s<0)return()=>null;dist[s]=d0
 for(;;){let u=-1;for(let i=0;i<N.length;i++)if(!done[i]&&dist[i]<1e9&&(u<0||dist[i]<dist[u]))u=i;if(u<0)break;done[u]=1;for(const[v,d]of G[u])if(dist[u]+d<dist[v])dist[v]=dist[u]+d}
 return o=>{const[i,d]=close(o);return dist[i]<1e9?dist[i]+d:null}}
function unpack(d){const m=SYNC.unpack(d);if(m.items.some(o=>!KIND[o.t])||m.lines.some(l=>!LINE[l.t]||!Array.isArray(l.p)))throw Error('This is not a map file.')
 D={items:m.items,lines:m.lines,area:m.area};over(Float32Array.from(m.H,v=>v/50),Float32Array.from(m.F,v=>v/255),m.G);fill()}
