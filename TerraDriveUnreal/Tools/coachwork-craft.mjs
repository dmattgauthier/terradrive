// Original, compact coachwork tooling. Reference photographs are not textures.
import {T,mesh,surface} from './body-surface.mjs';
import {faceAt,oval,relief,roundRect,turned} from './formed-trim.mjs';

/** Filleted press-tool corners with genuinely straight runs between them. */
export function panelJoint(points,radius=.018,closed=false){
 const p=points.map(v=>new T.Vector3(...(v.length===2?[...v,0]:v))),path=new T.CurvePath();
 if(closed)p.push(p[0].clone());
 let from=p[0];
 for(let i=1;i<p.length-1;i++){
  const here=p[i],r=Math.min(radius,here.distanceTo(p[i-1])*.28,here.distanceTo(p[i+1])*.28);
  const a=here.clone().add(p[i-1].clone().sub(here).normalize().multiplyScalar(r));
  const b=here.clone().add(p[i+1].clone().sub(here).normalize().multiplyScalar(r));
  if(from.distanceTo(a)>1e-8)path.add(new T.LineCurve3(from,a));
  path.add(new T.QuadraticBezierCurve3(a,here,b));from=b;
 }
 if(from.distanceTo(p.at(-1))>1e-8)path.add(new T.LineCurve3(from,p.at(-1)));
 return path;
}

/** Open hexagonal radiator mesh, including inward-facing cell walls. */
export function cellularGrille(g,material,contour,map,{pitch=.035,web=.0020,depth=.008,flip=false,name='formed-open-cell-grille'}={}){
 const inside=(x,y)=>{let yes=false;for(let i=0,j=contour.length-1;i<contour.length;j=i++){
  const a=contour[i],b=contour[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])yes=!yes;
 }return yes;};
 const lo=[Math.min(...contour.map(p=>p[0])),Math.min(...contour.map(p=>p[1]))],hi=[Math.max(...contour.map(p=>p[0])),Math.max(...contour.map(p=>p[1]))];
 const r=pitch/Math.sqrt(3),inner=r-web,p=[],uv=[],ix=[];let cells=0;
 const add=(vertices,reverse=false)=>{const k=p.length/3;p.push(...vertices.flat());uv.push(0,0,1,0,1,1,0,1);ix.push(...((flip!==reverse)?[k,k+2,k+1,k,k+3,k+2]:[k,k+1,k+2,k,k+2,k+3]));};
 for(let col=0,x=lo[0]+r;x<hi[0]-r;col++,x+=r*1.5)for(let y=lo[1]+pitch*.5+(col%2)*pitch*.5;y<hi[1]-pitch*.5;y+=pitch){
  const outer=Array.from({length:6},(_,i)=>[x+r*Math.cos(i*Math.PI/3),y+r*Math.sin(i*Math.PI/3)]);
  if(!outer.every(v=>inside(...v)))continue;cells++;
  const hole=outer.map(([a,b])=>[x+(a-x)*inner/r,y+(b-y)*inner/r]);
  for(let i=0;i<6;i++){
   const j=(i+1)%6,o=map(...outer[i]),oo=map(...outer[j]),a=map(...hole[i]),b=map(...hole[j]);
   add([o,oo,b,a]);
   const aa=[a[0],a[1],a[2]-depth],bb=[b[0],b[1],b[2]-depth];add([a,b,bb,aa]);
  }
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals();
 const result=mesh(g,geo,material);result.name=name;result.userData.openCells=cells;result.userData.cellDepth=depth;return result;
}

/** Two different factory round-lamp families, with physical bowls and covers. */
export function roundSUVLamp(g,m,x,y,z,r,bronco=false){
 const group=new T.Group();group.position.set(x,y,z);group.name=(bronco?'bronco':'wrangler')+'-layered-led-headlamp';g.add(group);
 const map=faceAt(0),dir=Math.sign(x);
 const ring=(material,profile,name)=>turned(group,material,name,map,0,0,profile.map(([a,b])=>[a*r,b]),{n:72});
 ring(m.black,[[1.025,.016],[1.021,.036],[.995,.041],[.917,.041],[.845,.031],[.79,.022]],'headlight-carrier');
 ring(m.satinMetal,[[1,.041],[.993,.043],[.98,.044],[.968,.042]],'headlight-silver-rim');
 ring(m.white,[[.96,.042],[.945,.046],[.873,.046],[.859,.043],[.854,.040]],'daylight-light-pipe');
 ring(m.dark,[[.86,.040],[.84,.041],[.81,.040],[.80,.034]],'headlight-divider');
 // Two banks of reflector flutes below and above the LED bridge. Each
 // pressed facet has its own normal. There is no opaque disc in front.
 for(let k=0;k<24;k++){
   surface(group,k%3===0?m.satinMetal:m.headlampReflector,3,5,(u,v)=>{
     const a=(k+u)*Math.PI/12,t=.19+.65*(1-v);
     return [Math.cos(a)*r*t,Math.sin(a)*r*t,.005+.044*t*t+.003*(u-.5)];
   }).name='reflector-facet';
 }
 if(bronco){
   const bridge=(a,b,d)=>[a,b,.005*Math.cos(a/.24)+d];
   const px=-dir*r*.451;
   relief(group,m.black,'bronco-optic-housing',bridge,roundRect(px,.005,r*2.62,.060,.019),.014,.044);
   relief(group,m.satinMetal,'bronco-guide-trim',bridge,roundRect(px,.005,r*2.54,.044,.018),.042,.0475);
   relief(group,m.headlampCore,'bronco-optic-shutter',bridge,roundRect(px,.005,r*2.50,.037,.016),.046,.050);
   relief(group,m.white,'bronco-light-bridge',bridge,roundRect(px,.005,r*2.42,.017,.007),.049,.052);
   for(const v of [-1,1]){
     const cy=.003+v*.0485;
     relief(group,m.grille,'bronco-reflector-divider',map,roundRect(0,cy,.090,.030,.014),.007,.027);
     for(let i=-1;i<=1;i++)turned(group,m.headlampReflector,'bronco-collector',map,i*.028,cy,[[.012,.028],[.009,.032],[.003,.028]],{n:20});
   }
 }else{
   relief(group,m.black,'jl-projector-frame',map,roundRect(0,0,.193,.065,.022),.003,.030);
   relief(group,m.chrome,'jl-projector-lip',map,roundRect(0,0,.167,.050,.016),.029,.035);
   relief(group,m.headlampCore,'jl-projector-window',map,roundRect(0,0,.154,.041,.014),.034,.037);
   for(const k of [-1,0,1]){
     const u=k*.044;
     turned(group,m.satinMetal,'jl-projector-cup',map,u,0,[[.020,.037],[.018,.041],[.014,.041],[.012,.038]],{aspect:.72,n:24});
     relief(group,m.headlampCore,'jl-iris',map,oval(u,0,.012,.009,24),.037,.042,.17);
   }
   for(const v of [-1,1]){
     const yy=v*.052;
     for(const u of [-1,1]){
       relief(group,m.dark,'jl-cutoff',map,roundRect(u*.023,yy,.041,.034,.011),.009,.022);
       turned(group,m.headlampReflector,'jl-beam',map,u*.023,yy,[[.017,.023],[.015,.030],[.008,.024]],{n:24});
     }
     relief(group,m.satinMetal,'jl-level',map,roundRect(0,v*.035,.168,.006,.002),.025,.035);
   }
 }
 // The entire cover is closed at the pole without collapsed triangles.
 const cap=new T.SphereGeometry(r*.984,64,14,0,Math.PI*2,0,Math.PI*.5);
 cap.rotateX(Math.PI/2);cap.scale(1,1,.018/(r*.984));cap.translate(0,0,.047);
 mesh(group,cap,m.lens).name='headlamp-dome';
 return group;
}
