// Original 2014 six-wheeler pickup details, reconstructed from factory photos.
// Contact-plane metres; Y up, +Z forward. Panel/bar stations are estimates.
import {T,box,mesh,surface,polygon,mappedPolygon,line,station,lerp,smooth} from './body-surface.mjs';
import {loft,relief,roundRect,oval,turned,stepRib} from './formed-trim.mjs';
import {drilledGuard,sideExhaust} from './g63-squared.mjs';
import {sixPlate} from './six-fascia.mjs';
import {inscription} from './casting.mjs';
import {moldedOptic,opticFace} from './vehicle-optics.mjs';

export const SIX_PICKUP=Object.freeze({
 revision:27,height:2.326,width:2.110,length:5.875,bodyRise:.281,cabRoofY:2.260,
 axles:Object.freeze([2.100,-1.020,-2.120]),tireRadius:.4699,rimInches:18,
 cabRearZ:-.895,bedFrontZ:-.925,bedRearZ:-2.750,bedTopY:1.642,bedFloorY:.985,
 stepRearZ:-.390,stepFrontZ:1.465,
 mainHoopRadius:.0335,braceRadius:.030,hoopTopY:2.2925,hoopTopZ:-.94,
 // The original rounded arches falsely suggested three small wheel openings.
 // A long, joined rear pressing follows both real tandem tire centres.
 frontOpening:Object.freeze([[1.460,.680],[1.805,1.156],[1.900,1.168],[2.360,1.168],[2.481,1.136],[2.680,.680]]),
 rearOpening:Object.freeze([[-2.775,.680],[-2.498,1.139],[-2.412,1.174],[-1.944,1.174],[-1.845,1.115],[-1.442,1.115],[-1.327,1.174],[-.825,1.174],[-.741,1.127],[-.430,.680]])
});
const named=(o,n)=>{o.name=n;return o;};
export const sixOpeningY=z=>station(z>0?SIX_PICKUP.frontOpening:SIX_PICKUP.rearOpening,z,1);
function tube(g,m,points,r,name,bendLimit=.28){
 // Tangent line/arc bends keep the hoop shoulders round without overshooting
 // its measured envelope or turning straight uprights into bowed splines.
 const path=new T.CurvePath(),v=points.map(p=>new T.Vector3(...p));
 let start=v[0];
 for(let i=1;i<v.length-1;i++){
  const p=v[i],a=v[i-1].clone().sub(p),b=v[i+1].clone().sub(p),d=Math.min(.075,a.length()*bendLimit,b.length()*bendLimit),q=p.clone().add(a.normalize().multiplyScalar(d)),s=p.clone().add(b.normalize().multiplyScalar(d));
  path.add(new T.LineCurve3(start,q));path.add(new T.QuadraticBezierCurve3(q,p,s));start=s;
 }
 path.add(new T.LineCurve3(start,v.at(-1)));
 const segments=points.length===2?1:points.length*(r<.01?5:18);
 const geo=new T.TubeGeometry(path,segments,r,r<.01?10:16,false);
 // Terminate inside the rolled bed edge or the next tube.
 const o=named(mesh(g,geo,m),name);o.userData.centreline=points.map(p=>[...p]);o.userData.radiusM=r;return o;
}
// On the production bed the steel turns into the rolled edge. Its
// outside end is a point, with no exposed cut end or bolted socket.
// Swage the tube across the truck as it enters the double wall. Leave
// the round section intact above the lip and on the upper returns.
function rolledFoot(tubeMesh,side){
 const geo=tubeMesh.geometry;
 const saved=geo.attributes.normal.clone(),p=geo.attributes.position;
 const stride=geo.parameters.radialSegments+1;
 for(let i=0;i<p.count;i++){
   const t=smooth(p.getY(i),1.407,1.573);
   const x=side*p.getX(i);
   p.setX(i,side*lerp(.915+.60*(x-.915),x,t));
 }
 geo.computeVertexNormals();
 const n=geo.attributes.normal;
 // TubeGeometry splits the UV seam. Join its shading again after the
 // swage and retain the smooth path normals beyond the forming tool.
 for(let i=0;i<p.count;i+=stride){
   const end=i+stride-1;
   const at=j=>new T.Vector3().fromBufferAttribute(n,j);
   const a=at(i).add(at(end)).normalize();
   for(const j of [i,end])n.setXYZ(j,a.x,a.y,a.z);
   for(let j=i;j<=end;j++){
     const t=smooth(p.getY(j),1.590,1.630);
     if(t===0)continue;
     const q=at(j).lerp(new T.Vector3().fromBufferAttribute(saved,j),t).normalize();
     n.setXYZ(j,q.x,q.y,q.z);
   }
 }
}
function arch(g,m,s,profile,name){
 const a=profile[0][0],b=profile.at(-1)[0],outer=SIX_PICKUP.width/2;
 const at=(u,v)=>{
  const z=lerp(a,b,u),end=1-Math.sin(Math.PI*u),top=.071+.025*end;
  const x=outer-.033*end**2-.013*(1-Math.sin(Math.PI*v));
  return[z,station(profile,z,1)+top*v,x,top];
 };
 named(surface(g,m,112,8,(u,v)=>{const[z,y,x]=at(u,v);return[s*x,y,z];},s>0),name+'-outer-'+s);
 named(surface(g,m,112,5,(u,v)=>{const[z,y,x,top]=at(u,1);return[s*lerp(x,.886,v),y-((top-.071)*v)+.014*Math.sin(v*Math.PI),z];},s>0),name+'-crown-'+s);
 named(surface(g,m,112,1,(u,v)=>{const[z,y,x]=at(u,0);return[s*lerp(x,.883,v),y-.012*v,z];},s<0),name+'-inner-return-'+s);
 for(const u of [0,1])named(surface(g,m,5,5,(v,w)=>{const[z,y,x,top]=at(u,v);return[s*lerp(.886,x,w),y-v*(top-.071)*(1-w),z];},s*(u?1:-1)<0),name+'-closed-end-'+s+'-'+u);
}
function woodMaterial(i){
 const colors=['#b78450','#c89760','#c18f59','#b58651'];
 const m=new T.MeshStandardMaterial({color:colors[i%colors.length],roughness:.64,metalness:0});
 m.userData.automotive='wood';m.userData.automotiveOwner='g63six';return m;
}
// A recessed rear screen surrounded by a folded aperture, stepped pillars
// and an independent pressed back panel. Feed the same contour into the seal.
export function sixWall(g,m){
 const z=SIX_PICKUP.cabRearZ,cy=1.927;
 const press=roundRect(0,1.884,1.604,.554,.093,8);
 const pane=roundRect(0,cy,1.334,.317,.062,8);
 const spot=(x,y,d=0)=>[x,y,z-d];
 const shell=[[-.899,1.388],[-.699,1.388],[-.699,.803],[.699,.803],[.699,1.388],
   [.899,1.388],[.899,1.480],[.878,1.873],[.855,2.231],[-.855,2.231],[-.878,1.873],[-.899,1.480]];
 mappedPolygon(g,m.paint,shell,spot,[press],true,4).name='g63-six-closed-cab-rear-wall';
 const fold=(loop,c,w,h,d)=>loop.map(([x,y])=>spot(x*w,c+h*(y-c),d));
 const outer=(w,h,d)=>fold(press,1.884,w,h,d),inner=(w,h,d)=>fold(pane,cy,w,h,d);
 loft(g,m.paint,'g63-six-backlight-draw',[outer(1,1,0),outer(.993,.98,-.003),
   outer(.982,.949,-.018),outer(.976,.934,-.021),inner(1,1,-.021)],true);
 loft(g,m.gTrim,'g63-six-backlight-seal',[inner(1,1,-.021),inner(.999,.997,-.016),
   inner(.991,.967,-.013),inner(.983,.929,-.015),inner(.982,.922,-.026)],true);
 mappedPolygon(g,m.privacyGlass,pane,(x,y)=>spot(x*.984,cy+(y-cy)*.924,-.025),[],true,5)
   .name='g63-six-rear-cab-glass';
 box(g,m.paint,[0,2.235,z+.016],[1.73,.046,.060],.016);
 for(const s of [-1,1]){
   // Follow the stampings at the same heights as the cropped cab.
   const vent=(u,v,d)=>{
     const sy=1.342+((1.818+v-SIX_PICKUP.bodyRise)-1.270)*(.516/.515);
     return [s*(.899-.043*smooth(sy,1.285,1.947)+d),1.818+v,-.848-s*u+.112*v];
   };
   relief(g,m.gTrim,'g63-six-cab-vent',vent,roundRect(0,0,.041,.441,.015),-.012,.010,.063);
   for(let i=-12;i<=12;i++)
     relief(g,m.gGrille,'g63-six-cab-louvre',vent,roundRect(0,i*.016,.031,.007,.002,2),.009,.013,.15);
   const intake=(u,v,d)=>[s*(.898+d),1.359+v,1.610-s*u];
   relief(g,m.gTrim,'g63-six-cowl-vent',intake,roundRect(0,0,.238,.065,.009),-.025,.007);
   for(const y of [-.018,-.006,.006,.018]){
     line(g,m.gGrille,[intake(-.107,y,.007),intake(.107,y,.007)],.0023);
   }
 }
}

// The front rail turns inboard ahead of the footwell. A full-length
// straight frame cut through the steered wheel on each side.
export function sixFrame(g,m){
 for(const s of [-1,1]){
   const stations=[[-2.748,.543,.733],[-2.507,.543,.727],[-1.128,.543,.709],[-.404,.543,.681],
     [.973,.543,.681],[1.155,.518,.683],[1.459,.411,.691],[1.610,.395,.703],[2.647,.395,.703],[2.761,.395,.738]];
   const shape=roundRect(0,0,.092,.139,.011);
   const rings=stations.map(([z,x,y])=>shape.map(([u,v])=>[s*x+u,y+v,z]));
   loft(g,m.gTrim,'g63-six-formed-frame-rail',rings);
   for(const i of [0,stations.length-1]){
     const [z,x,y]=stations[i];
     mappedPolygon(g,m.gTrim,shape,(u,v)=>[s*x+u,y+v,z],[],i===0,1);
   }
   sideExhaust(g,m,s,.640,-.183,1.063);
 }
 for(const [z,y,w] of [[-2.683,.73,1.108],[-1.575,.717,1.115],[-.577,.685,1.115],
   [.718,.681,1.115],[1.554,.703,.833],[2.584,.702,.879]])
   box(g,m.gTrim,[0,y,z],[w,.111,.095],.012).name='g63-six-frame-crossmember';
}

// Wheel-well plumbing. Mercedes quotes four 20 litre stores. Their aspect
// ratio and saddle positions, and the six remote dampers, are estimated from
// the front and rear wheel-well photographs. Keep the moving spring and piston in Unreal.
function wheelWellHardware(g,m,s,anodized,black){
 const strip=m.gSatin,rubber=m.gTrim;
 const pipe=(x,y,z)=>(a,b,d)=>[s*x+a,y+b,z+d];
 const lineTo=(name,points,r=.006)=>{
  const path=new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(s*x,y,z)));
  named(mesh(g,new T.TubeGeometry(path,17,r,8,false),rubber),name);
 };
 const band=(mt,name,profile,z,w,r,n)=>{
  // Flanges turn back under the rubber seat on both sides.
  turned(g,mt,name,profile,0,0,[[r-.005,z-w],[r,z-w],[r,z+w],[r-.005,z+w]],{n});
 };
 const airName='g63-six-accumulator-';
 const center=[-1.369,-2.171],y=1.224;
 for(const [i,z]of center.entries()){
  const label=s+'-'+i,profile=pipe(.685,y,z);
  // Two ellipsoidal 45 mm heads over a 576.6 mm straight section.
  // A 0.2 mm allowance on the radius compensates for the faceted shell.
  const dome=Array.from({length:9},(_,k)=>{
   const angle=k*Math.PI/16;
   return [Math.max(.002,.1002*Math.cos(angle)),.2883+.045*Math.sin(angle)];
  });
  turned(g,black,airName+label,profile,0,0,[...dome.map(([r,d])=>[r,-d]).reverse(),...dome],{n:48});
  for(const sign of [-1,1]){
   const t=sign*.177;
   box(g,rubber,[s*.586,y,z+t],[.034,.154,.036]).name='g63-six-tank-saddle';
   band(rubber,'g63-six-tank-pad',profile,t,.017,.103,36);
   band(strip,'g63-six-tank-strap-'+label,profile,t,.013,.106,36);
   const d=.334*sign;
   turned(g,strip,'g63-six-pressure-union',profile,0,0,[[.006,d-.016],[.012,d-.012],[.012,d+.012],[.006,d+.016]],{n:6});
  }
 }
 lineTo('g63-six-charge-bridge-'+s,[[.685,y,-1.71],[.685,y-.044,-1.745],
   [.695,y-.044,-1.792],[.685,y,-1.829]],.009);
 for(const [i,z]of center.entries()){
  const sign=i?-1:1;
  lineTo('g63-six-charge-feed-'+s+'-'+i,[[.685,y,z+sign*.342],[.660,y+.012,z+sign*.367],
    [.606,y+.045,z+sign*.370],[.557,y+.049,z+sign*.361]]);
 }
 for(const [i,hub]of SIX_PICKUP.axles.entries()){
  const front=!i,x=front?.546:.654,y=front?1.086:1.063,z=hub+(front?.008:-.094);
  const label=s+'-'+i,profile=pipe(x,y,z);
  turned(g,anodized,'g63-six-damper-reservoir-'+label,profile,0,0,[
    [.002,-.116],[.024,-.116],[.028,-.111],[.028,-.103],[.027,-.101],
    [.027,.102],[.028,.104],[.028,.111],[.025,.115],[.003,.115]
  ],{n:24});
  for(const sign of [-1,1]){
   const t=sign*.066,back=front?.495:.567;
   box(g,rubber,[s*(x+back-.019)/2,y,z+t],[x-back-.014,.053,.032]).name='g63-six-damper-mount';
   band(rubber,'g63-six-damper-sleeve',profile,t,.012,.030,24);
   band(strip,'g63-six-damper-clamp',profile,t,.006,.032,24);
   const d=sign*.117;
   turned(g,black,'g63-six-reservoir-end',profile,0,0,[[.005,d-.004],[.023,d-.003],[.023,d+.003],[.005,d+.004]],{n:14});
  }
  // The hose ends at the body-fixed upper eye of the live damper.
  const a=front?-1:1;
  lineTo('g63-six-damper-hose-'+label,[[x,y,z+a*.116],[x+.008,y-.010,z+a*.136],
    [x+.013,y-.029,z+a*.139],[front?.560:.638,1.020,hub+a*(front?.058:.019)]],.0055);
 }
}

export function buildSixPickup(g,m){
 const r=SIX_PICKUP,front=r.bedFrontZ,rear=r.bedRearZ,top=r.bedTopY,floor=r.bedFloorY;
 const paint=m.paint,trim=m.gTrim,metal=m.gSatin,carbon=new T.MeshPhysicalMaterial({color:'#171d20',roughness:.32,clearcoat:.7});
 carbon.userData.automotive='carbon';carbon.userData.automotiveOwner='g63six';
 const cage=new T.MeshStandardMaterial({color:'#aeb8bb',metalness:.96,roughness:.20});
 cage.userData.automotive='metal';cage.userData.automotiveOwner='g63six';cage.userData.nativeRole='structural';
 const anodized=new T.MeshStandardMaterial({color:'#d79e32',roughness:.29,metalness:.64});
 const black=new T.MeshStandardMaterial({color:'#222625',roughness:.31,metalness:.32});
 const wood=Array.from({length:4},(_,i)=>woodMaterial(i));
 const liner=trim.clone();liner.userData={...trim.userData,automotiveOwner:'g63six',nativeRole:'wheelLiner'};
 // The central floor clears the tires' inboard faces. The old full-width
 // rectangular bed floor and side slabs intersected their upper travel.
 named(box(g,trim,[0,floor-.037,(front+rear)/2],[1.130,.050,front-rear],.010),'g63-six-central-load-floor');
 for(let i=0;i<12;i++)named(box(g,wood[i%4],[-.5115+i*.093,floor,(front+rear)/2],[.090,.022,front-rear-.035]),'g63-six-bamboo-floor-board-'+i);
 // Stainless channels run fore and aft on the bamboo, with a dark sliding
 // track and a folding lashing eye at each end. The rivets sit on the lip.
 for(const s of [-1,1]){
  const track=(u,v,d)=>[s*.464+u,floor+d,(front+rear)*.5-v];
  relief(g,metal,'g63-six-floor-channel',track,roundRect(0,0,.036,1.688,.007),.006,.016,.031);
  relief(g,trim,'g63-six-channel-inlay',track,roundRect(0,0,.013,1.670,.004),.015,.017,.027);
  for(const t of [-.677,.677]){
    relief(g,metal,'g63-six-tie-seat',track,roundRect(0,t,.047,.058,.006),.015,.024,.085);
    tube(g,cage,[track(-.014,t-.012,.022),track(-.022,t+.027,.039),
      track(.022,t+.027,.039),track(.014,t-.012,.022)],.0048,'g63-six-lashing-eye');
  }
  for(let i=-4;i<=4;i++)for(const v of [-1,1]){
    relief(g,metal,'g63-six-channel-rivet',track,oval(.012*v,i*.194,.003,.003,8),.015,.017,.117);
  }
 }
 for(const s of [-1,1]){
  const low=z=>Math.max(.825,sixOpeningY(z)+.070);
  // The pickup bed has a shallow outward draw, a rolled top flange and
  // a wrap into the tailgate. Use the same section for skin and rail.
  const sideX=(z,t)=>{
   const y=lerp(low(z),top,t);
   const lip=.043*smooth(y,1.515,top);
   const corner=.023*(1-smooth(z,rear,rear+.133));
   return .939+.006*Math.sin(Math.PI*t)-lerp(corner,.0,smooth(y,1.515,top))-lip;
  };
  named(surface(g,paint,112,16,(u,v)=>{const z=lerp(rear,front,u);return[s*sideX(z,v),lerp(low(z),top,v),z];},s>0),'g63-six-scalloped-bed-side-'+s);
  named(surface(g,paint,112,1,(u,v)=>{const z=lerp(rear,front,u);return[s*.887,lerp(low(z),top,v),z];},s<0),'g63-six-double-wall-bed-inner-'+s);
  named(surface(g,paint,112,5,(u,v)=>{const z=lerp(rear,front,u);return[s*lerp(.887,sideX(z,1),v),top+.009*Math.sin(v*Math.PI),z];},s<0),'g63-six-painted-bed-rail-'+s);
  for(const z of [front,rear])named(surface(g,paint,6,16,(u,v)=>[s*lerp(.887,sideX(z,v),u),lerp(low(z),top,v),z],s*(z===rear?1:-1)>0),'g63-six-bed-rail-closed-end-'+s+'-'+z);
  arch(g,carbon,s,r.frontOpening,'g63-six-carbon-front-arch');
  arch(g,carbon,s,r.rearOpening,'g63-six-carbon-tandem-arch');
  // A dark flexible liner closes the upper engine-side cavity. It remains
  // inboard of the tire and joins the same folded front opening; it does not
  // introduce a second painted arch or a structural collision plate.
  const innerX=z=>.469-.015*smooth(z,1.861,2.051)*(1-smooth(z,2.149,2.339));
  named(surface(g,liner,64,1,(u,v)=>{
    const z=lerp(1.460,2.680,u);
    return[s*innerX(z),lerp(Math.min(.799,sixOpeningY(z)-.021),sixOpeningY(z)-.010,v),z];
  },s>0),'g63-six-front-inner-liner-wall-'+s);
  named(surface(g,liner,96,1,(u,v)=>{
    const z=lerp(1.460,2.680,u);
    return[s*lerp(innerX(z),.884,v),sixOpeningY(z)-.010,z];
  },s>0),'g63-six-front-inner-liner-ceiling-'+s);
  // The two pressure vessels sit above each tandem. Carry an inner
  // housing over them and roll the end behind the last wheel.
  const za=-2.65,zb=-.55,tubY=z=>1.351-.353*(1-smooth(z,za,-2.548))-.365*smooth(z,-.870,zb);
  const inside=.565;
  named(surface(g,trim,72,1,(u,v)=>{const z=lerp(za,zb,u);return[s*inside,lerp(floor-.015,tubY(z),v),z];},s<0),'g63-six-tandem-inner-tub-wall-'+s);
  named(surface(g,trim,72,1,(u,v)=>{const z=lerp(za,zb,u);return[s*lerp(inside,.887,v),tubY(z),z];},s<0),'g63-six-tandem-inner-tub-crown-'+s);
  // These faces look toward the tire, the bamboo and the cargo over
  // the upper surface sit on the reverse side of the same pressing.
  named(surface(g,liner,72,1,(u,v)=>{
    const z=lerp(za,zb,u);
    return[s*(inside+.007),lerp(floor-.015,tubY(z)-.004,v),z];
  },s>0),'g63-six-tandem-wheel-liner-'+s);
  named(surface(g,liner,72,1,(u,v)=>{
    const z=lerp(za,zb,u);
    return[s*lerp(inside+.007,.887,v),tubY(z)-.004,z];
  },s>0),'g63-six-tandem-wheel-ceiling-'+s);
  for(const z of [za,zb])named(box(g,trim,[s*.726,(floor+tubY(z))/2,z],[.322,Math.max(.02,tubY(z)-floor),.035],.008),'g63-six-tandem-tub-end-'+s+'-'+z);
  wheelWellHardware(g,m,s,anodized,black);
  // Line the exposed return to the actual matching wheel-tub contour.
  // The rear end descends to meet the sill behind the last wheel.
  const innerY=z=>Math.max(.990,tubY(z)-.007);
  named(surface(g,trim,72,1,(u,v)=>{
    const z=lerp(rear+.017,front-.022,u);
    return[s*.881,lerp(innerY(z),top-.017,v),z];
  },s<0),'g63-six-bed-side-backing-'+s);
  // The liner has long horizontal planks. Their joints run parallel
  // to the rails and only the lowest board follows the wheel tub.
  for(let i=0;i<4;i++){
   named(surface(g,wood[i],i===3?72:4,6,(u,v)=>{
    const z=lerp(rear+.027,front-.029,u);
    const end=top-.026-i*.068;
    const start=i===3?innerY(z):end-.068;
    return[s*(.869+.003*(2*v-1)**8),lerp(start+.0013,end-.0013,v),z];
   },s<0),'g63-six-bamboo-inner-side-'+s+'-'+i);
  }
  box(g,cage,[s*.869,top-.018,(front+rear)*.5],[.034,.025,front-rear-.024],.006)
    .name='g63-six-bed-cap-strip';
  // Close off the space behind the tub (the bed end extends past the last arch).
  for(const z of [front-.035,rear+.041]){
    const low=innerY(z);
    box(g,trim,[s*.789,(top+low)*.5,z],[.195,top-low,.035],.004).name='g63-six-bed-corner';
  }
  // The front foot is just behind the middle hub. The long rear
  // member turns above the rear hub. Both run into the raised rail.
  const hoop=(x,y,z)=>[s*x,y,z];
  const leg=tube(g,cage,[hoop(.915,1.450,-1.251),hoop(.928,1.676,-1.159),
    hoop(.850,r.hoopTopY,r.hoopTopZ),hoop(.765,r.hoopTopY,r.hoopTopZ)],
    r.mainHoopRadius,'g63-six-hoop-upright-'+s,.80);
  const stay=tube(g,cage,[hoop(.754,r.hoopTopY,r.hoopTopZ),hoop(.890,1.935,-1.965),
    hoop(.928,1.676,-2.101),hoop(.915,1.450,-2.223)],r.braceRadius,'g63-six-rear-stay-'+s);
  rolledFoot(leg,s);
  rolledFoot(stay,s);
  // Straight lower cabin repair matches the *new* tandem opening, without
  // the old SUV notch/paint triangle between the middle tire and rear door.
  named(surface(g,paint,52,10,(u,v)=>{
    const z=lerp(-.895,-.403,u),low=Math.max(.746,sixOpeningY(z)+.074),y=lerp(low,1.466,v);
    const draw=.012*smooth(y,1.350,1.414)*(1-smooth(y,1.416,1.466));
    const joint=Math.max(.0,1-Math.abs(z+.495)/.016);
    const pocket=.016*(1-smooth(Math.hypot((z+.331)/.095,(y-1.276)/.090),.60,1));
    return[s*(.899+draw*(1-joint)-pocket),y,z];
  },s>0),'g63-six-cab-lower-rear-closure-'+s);
  // Fit the closed running board between the two wheel openings, with
  // room for the larger garage tires to move vertically past its ends.
  const step=new T.Group();step.name='g63-six-double-cab-step-'+s;g.add(step);
  const stepLength=r.stepFrontZ-r.stepRearZ,stepCenter=(r.stepFrontZ+r.stepRearZ)/2;
  box(step,metal,[s*.965,.718,stepCenter],[.165,.057,stepLength],.016);
  box(step,trim,[s*.961,.747,stepCenter],[.128,.009,stepLength-.072],.004);
  for(let i=0;i<4;i++){
   stepRib(step,trim,'g63-six-step-flute',[s*(.920+i*.027),.753,stepCenter],[.008,.005,stepLength-.130],.002);
  }
  // Seat the straight pickup strip above the tandem wheel openings.
  named(surface(g,trim,80,7,(u,v)=>{
   const z=lerp(rear+.028,front-.018,u),y=1.276+.034*(v-.5),t=(y-low(z))/(top-low(z));
   return[s*(sideX(z,t)+.002+.011*Math.sin(Math.PI*v)),y,z];
  },s>0),'g63-six-bed-protective-molding-'+s);
  // Single fuel door at the back of the right rail.
  if(s<0){
   const joint=roundRect(-2.636,1.174,.148,.117,.021,6);
   const gap=joint.map(([z,y])=>[-2.636+(z+2.636)*.956,1.174+(y-1.174)*.951]);
   const seam=(z,y,d=0)=>[s*(sideX(z,(y-low(z))/(top-low(z)))+d),y,z];
   mappedPolygon(g,trim,joint,(z,y)=>seam(z,y,.002),[gap],false,4).name='g63-six-filler-seal';
   mappedPolygon(g,paint,gap,(z,y)=>seam(z,y,.003),[],false,6).name='g63-six-filler-cap';
  }
  for(const z of [r.stepRearZ+.018,r.stepFrontZ-.018]){
   box(step,paint,[s*.967,.719,z],[.181,.078,.036],.009).name='g63-six-step-endcap';
  }
 }
 tube(g,cage,[[-.765,r.hoopTopY,r.hoopTopZ],[.765,r.hoopTopY,r.hoopTopZ]],r.mainHoopRadius,'g63-six-transverse-main-hoop');
 named(box(g,paint,[0,(floor+top)/2,front-.008],[1.400,top-floor,.058],.018),'g63-six-bed-front-bulkhead');
 named(box(g,paint,[0,(1.397+top)/2,front-.008],[1.775,top-1.397,.058],.018),'g63-six-bed-front-bulkhead-shoulders');
 for(let i=-7;i<=7;i++){
  for(const z of [front-.047,rear+.039]){
   // Only the chamfered face and two side bevels of each plank are
   // exposed. Its back terminates in the solid inner steel pressing.
   const normal=z< -2?1:-1;
   const board=(x,y,d)=>[i*.093+normal*x,(floor+top)*.5+y,z+normal*d];
   relief(g,wood[(i+7)%4],'g63-six-bamboo-end-board',board,
     roundRect(0,0,.091,top-floor-.054,.002,2),-.011,.008,.023);
  }
 }
 for(const z of [front-.048,rear+.039])box(g,cage,[0,top-.028,z],[1.412,.023,.022],.005);
 const gateBottom=.927,gateWidth=y=>.916-.026*(1-smooth(y,gateBottom,gateBottom+.062))-.020*smooth(y,1.515,top);
 const gate=(u,y)=>{
  const x=lerp(-gateWidth(y),gateWidth(y),u),ends=Math.abs(x)/gateWidth(y);
  const crease=(h,w)=>smooth(y,h-w,h+w);
  // The cross member carrying the release and lettering stands forward
  // of two recessed planes. Roll the top edge back towards the load.
  const pressing=.014*(crease(1.051,.012)-crease(1.213,.009))+.009*crease(1.439,.009)
    +.029*crease(1.589,.060);
  return[x,y,rear-.063+.034*ends**6+.015*(1-smooth(y,gateBottom,gateBottom+.076))+pressing];
 };
 named(surface(g,paint,58,36,(u,v)=>gate(u,lerp(gateBottom,top,v)),true),'g63-six-sculpted-tailgate');
 named(surface(g,paint,4,15,(u,v)=>{const y=lerp(gateBottom,top,v);return[lerp(-gateWidth(y),gateWidth(y),u),y,rear+.029];}),'g63-six-tailgate-inner-sheet');
 for(const u of [0,1])named(surface(g,paint,28,1,(v,d)=>{const p=gate(u,lerp(gateBottom,top,v));p[2]=lerp(p[2],rear+.029,d);return p;},u===0),'g63-six-tailgate-side-return-'+u);
 for(const y of [gateBottom,top])named(surface(g,paint,58,1,(u,v)=>{const p=gate(u,y);p[2]=lerp(p[2],rear+.029,v);return p;},y===top),'g63-six-tailgate-horizontal-return-'+y);
 const gateAt=(x,y)=>gate(.5+.5*x/gateWidth(y),y);
 const onGate=(x,y)=>(u,v,d)=>{
  const p=gateAt(x-u,y+v);
  p[2]-=d;
  return p;
 };
 const handle=onGate(0,1.321);
 relief(g,trim,'g63-six-tailgate-pocket',handle,roundRect(0,0,.161,.107,.011),-.015,.004,.086);
 relief(g,m.gGrille,'g63-six-latch-escutcheon',handle,roundRect(0,0,.141,.075,.005),.002,.008,.066);
 relief(g,trim,'g63-six-release-flap',handle,roundRect(0,.009,.126,.045,.005),.006,.016,.044);
 line(g,metal,[handle(-.059,-.011,.015),handle(.059,-.011,.015)],.0014);
 const bottom=[];
 for(let i=0;i<=40;i++)bottom.push(onGate(0,.938)((i-20)*.029,0,.002));
 line(g,trim,bottom,.004);
 inscription(g,m.chrome,'g63-six-gate-amg',onGate(.408,1.263),'AMG',.157,.024,
   {slant:.24,gap:.15,depth:.003,bevel:.00038});
 for(let i=0;i<4;i++)line(g,metal,[onGate(.408,1.263)(-.108+i*.007,-.010,.002),
   onGate(.408,1.263)(-.102+i*.007,.010,.002)],.0024);
 for(const s of [-1,1]){
  const gap=onGate(.584*s,0);
  line(g,trim,Array.from({length:36},(_,i)=>gap(0,lerp(.937,top,i/35),.0017)),.0033);
  line(g,trim,[gap(0,top,.001),[s*.584,top+.001,rear+.029]],.0023);
  const hinge=onGate(.398*s,.940);
  relief(g,paint,'g63-six-gate-hinge',hinge,roundRect(0,.022,.073,.081,.009),-.018,.018,.082);
  tube(g,metal,[hinge(-.048,0,.012),hinge(.048,0,.012)],.011,'g63-six-gate-pin');
  for(const x of [-.023,.023])relief(g,metal,'g63-six-hinge-stud',hinge,oval(x,.036,.006,.006,6),.016,.022);
  inscription(g,m.chrome,'g63-six-rear-script',onGate(s*.714,1.265),s>0?'G 63':'6X6',
    .135,.030,{slant:.12,gap:.15,depth:.0035,bevel:.00049});
  const x=s*.749,z=rear-.079,cy=1.017;
  named(box(g,trim,[x,cy,z],[.307,.126,.047],.023),'g63-six-horizontal-rear-lamp-housing-'+s);
  const cell=(mat,name,dx,dy,w,h,d,cells,horizontal=false)=>{
    moldedOptic(g,mat,'g63-six-'+name,opticFace([x+s*dx,cy+dy,z-d],w,h,
      Math.min(.011,h*.264),.0015),{cells,rows:6,relief:.0011,horizontal});
  };
  // A single ruby blade runs through the oval. The large inboard
  // chambers light under braking. The clear U wraps the outer corner.
  cell(m.gReflector,'passive-ruby-cell',0,0,.296,.114,.024,12,true);
  cell(m.red,'rear-brake-lamp-'+s,-.034,.030,.165,.029,.028,15,true);
  cell(m.red,'rear-brake-return',-.034,-.030,.165,.029,.028,15,true);
  cell(m.gIndicatorLens,'turn-lens',.077,.028,.056,.024,.028,9);
  cell(m.reverse,'clear-reverse-cell',.077,-.027,.059,.025,.028,10);
  cell(m.amber,'turn-insert',.080,.026,.042,.017,.031,9);
  const ring=(side,u,v,d)=>{
   const theta=(u-.5)*Math.PI,rad=lerp(.028,.045,v);
   return [x+s*side*(.086+rad*Math.cos(theta)),cy+rad*Math.sin(theta),z-.030-d];
  };
  for(const side of [-1,1]){
    const shell=(u,v,d)=>ring(side,u,v,d);
    moldedOptic(g,side>0?metal:m.gReflector,'g63-six-folded-reflector',shell,{cells:31,rows:5,relief:.0012});
    for(let i=0;i<7;i++)surface(g,side>0?m.gIndicatorLens:m.gReflector,16,2,
      (u,v)=>shell((i+u*.88+.06)/7,.16+.66*v,.0025),s*side<0).name='g63-six-perimeter-prism';
  }
  const blade=opticFace([x,cy,z-.034],.201,.025,.012,.001);
  moldedOptic(g,m.red,'g63-six-tail-bar',blade,{cells:17,rows:8,relief:.0007});
  for(const t of [.02,.98])line(g,metal,Array.from({length:18},(_,i)=>blade(i/17,t,.001)),.0009);
  const cover=opticFace([x,cy,z-.038],.295,.113,.019,.0033);
  surface(g,m.lens,22,12,(u,v)=>cover(u,v,0),true).name='g63-six-molded-clear-cover';
 }
 // Close the lower seam below the tailgate sill and leave a rubber shadow
 // line between that stamping and the separate bumper cover.
 box(g,paint,[0,.924,-2.770],[1.799,.050,.095],.009).name='g63-six-gate-sill';
 box(g,trim,[0,.894,-2.773],[1.799,.026,.069],.007).name='g63-six-gate-seal';
 // Keep the flat license landing and wrap the bumper forward beneath
 // the rear lights, with the deeper mounting section at its center.
 const rearBar=(u,v)=>{
  const x=lerp(-1.0075,1.0075,u),corner=smooth(Math.abs(x),.69,1.0075);
  const angle=2*Math.PI*v,section=t=>Math.sign(t)*Math.abs(t)**.47;
  return[x,.821+.012*corner+(.0725-.013*corner)*section(Math.sin(angle)),
    rear-.061+.087*corner+(.087-.020*corner)*section(Math.cos(angle))];
 };
 named(surface(g,paint,48,24,rearBar),'g63-six-independent-rear-bumper');
 for(const edge of [0,1]) {
  const outline=Array.from({length:24},(_,i)=>rearBar(edge,i/24));
  const cap=polygon(g,paint,outline,0);
  if(!edge){const ids=cap.geometry.index.array;
   for(let i=0;i<ids.length;i+=3)[ids[i+1],ids[i+2]]=[ids[i+2],ids[i+1]];
   cap.geometry.computeVertexNormals();
  }
  named(cap,'g63-six-bumper-end-'+edge);
 }
 // The bumper wraps forward at the overhang. Its outer lamps stay seated
 // on that sweep with white and red cells on opposite sides.
 const rearFace=(x,y,d)=>[x,y,rear-.148+.107*smooth(Math.abs(x),.69,1.0075)-d];
 sixPlate(g,m,(u,v,d)=>[-u,.799+v,rear-.157-d]);
 for(const s of [-1,1]){
  const seat=(u,v,d)=>rearFace(s*.695-u,.827+v,d);
  relief(g,trim,'g63-six-recessed-bumper-light',seat,roundRect(0,0,.152,.084,.020),-.018,.004,.060);
  relief(g,s>0?m.gReflector:m.gIndicatorLens,'g63-six-bumper-lamp',seat,
    roundRect(0,0,.131,.064,.015),.002,.009,.072);
  for(const y of [-.016,-.008,0,.008,.016]){
    line(g,s>0?m.gReflector:metal,[seat(-.055,y,.009),seat(.055,y,.009)],.0018);
  }
  const block=(u,v,d)=>rearFace(s*.347-u,.822+v,d);
  relief(g,metal,'g63-six-step-guard',block,roundRect(0,0,.068,.159,.009),-.028,.026,.123);
  const sensor=(u,v,d)=>rearFace(s*.886-u,.827+v,d);
  relief(g,trim,'g63-six-bumper-plug',sensor,oval(0,0,.013,.013,24),-.012,.005,.18);
  for(const z of [-2.648,-2.598]){
    box(g,trim,[s*.475,.649-(z+2.648)*.31,z],[.092,.203,.038],.006).name='g63-six-sump-cleat';
  }
 }
 // Two polished cross-tubes ahead of the original drilled rear skid.
 // Keep their supports at the frame, clear of all pan apertures.
 for(const s of [-1,1]){
  const cleat=(u,v,d)=>[s*(.481+d),.644+v,-2.777-s*u];
  relief(g,metal,'g63-six-tube-cleat',cleat,[
   [-s*.148,.113],[s*.078,.113],[s*.126,-.108],[s*.103,-.146],[-s*.020,-.146]
  ],-.022,.022,.087);
  for(const y of [.553,.663]){
   relief(g,trim,'g63-six-bracket-recess',cleat,oval(s*.041,y-.644,.017,.017,16),.021,.023,.05);
   relief(g,cage,'g63-six-bracket-fastener',cleat,oval(s*.041,y-.644,.010,.010,6),.023,.030,.07);
  }
 }
 for(const [y,z] of [[.563,-2.900],[.508,-2.909]]){
  tube(g,cage,[[-.971,y,z],[.971,y,z]],.021,'g63-six-rear-tube');
  for(const s of [-1,1]){
   const cap=(u,v,d)=>[s*(.971+d),y+v,z-s*u];
   turned(g,cage,'g63-six-guard-end',cap,0,0,[[.021,-.002],[.021,0],[.020,.002],[.017,.004],[.011,.005],[.003,.0055]]);
   relief(g,cage,'g63-six-guard-button',cap,oval(0,0,.004,.004,16),.004,.0055,.01);
   const weld=(u,v,d)=>[s*.481+u,y+v,z+.008+d];
   relief(g,metal,'g63-six-guard-pad',weld,roundRect(0,0,.060,.031,.010),0,.047,.076);
  }
 }
 const tuck=(u,t,d)=>[-u,.578+.889*t-.458*d,-2.768-.458*t-.889*d];
 const pan=(u,t,d)=>[-u,.578+.306*t-.952*d,-2.768-.952*t-.306*d];
 drilledGuard(g,metal,trim,'g63-six-rear-apron',tuck,
   [[-.659,0],[.659,0],[.733,.141],[.733,.212],[-.733,.212],[-.733,.141]],
   [-1,0,1].map(i=>[i*.179,.083,.051]),.014);
 drilledGuard(g,metal,trim,'g63-six-rear-pan',pan,
   [[-.531,-.320],[.531,-.320],[.661,.006],[-.661,.006]],
   [-2,-1,0,1,2].map(i=>[i*.181,-.126,.043]),.014);
}
export function buildSixRoof(g,m){
 named(surface(g,m.paint,48,3,(u,v)=>{const x=lerp(-.861,.861,u),z=lerp(-.889,1.115,v);return[x,2.254+.006*(1-(x/.861)**4),z];},true),'g63-six-solid-ribbed-metal-roof');
 // Closed steel sliding panel, narrow seal and folded drainage lip.
 // The shorter pressings behind the cassette stop before the joint.
 const hatch=roundRect(0,.576,1.083,.593,.036,6);
 const roofPoint=(x,z,d)=>[x,2.254+.006*(1-(x/.861)**4)+d,z];
 const inside=hatch.map(([x,z])=>[x*.986,.576+.976*(z-.576)]);
 mappedPolygon(g,m.gTrim,hatch,(x,z)=>roofPoint(x,z,.002),[inside],true,2).name='g63-six-hatch-seal';
 surface(g,m.paint,48,16,(u,v)=>{
   const h=.576+.289*(v*2-1),edge=Math.max(0,Math.abs(h-.576)-.262);
   const w=.506+.027*Math.sqrt(Math.max(0,1-(edge/.027)**2));
   return roofPoint(w*(2*u-1),h,.002+.003*Math.sin(Math.PI*u)*Math.sin(Math.PI*v));
 },true).name='g63-six-closed-hatch';
 for(let i=-4;i<=4;i++){
  const length=Math.abs(i)>=3?1.695:.938,at=-.748+length/2;
  const rib=named(mesh(g,new T.CylinderGeometry(.006,.006,length,12),m.paint,[i*.190,2.257,at]),'g63-six-longitudinal-roof-pressing-'+i);
  rib.rotation.x=Math.PI/2;
 }
 const c=new T.MeshPhysicalMaterial({color:'#141b20',roughness:.30,clearcoat:.6});c.userData.automotive='carbon';c.userData.automotiveOwner='g63six';
 // The fairing slopes from the roof and rolls round both lamp pods.
 const visor=(u,v,d)=>[u,2.269+v,1.206+d-.077*v-.045*(u/.883)**8];
 relief(g,c,'g63-six-full-width-roof-spoiler',visor,roundRect(0,0,1.751,.103,.041,7),-.183,0,.035);
 for(const s of [-1,1]){
  const pod=(u,v,d)=>visor(u+s*.622,v,d);
  relief(g,m.gTrim,'g63-six-roof-pocket-'+s,pod,
    roundRect(0,0,.281,.057,.013),-.022,.005,.051).name='g63-six-roof-carbon-light-housing-'+s;
  for(let i=0;i<6;i++){
    const x=(i-2.5)*.041;
    turned(g,m.gSatin,'g63-six-roof-lamp-cup',pod,x,0,
      [[.019,.004],[.019,.006],[.017,.007],[.012,.005]],{n:20});
    relief(g,m.drl,'g63-six-roof-emitter',pod,oval(x,0,.0125,.0125,20),.004,.008,.12);
  }
  relief(g,m.lens,'g63-six-roof-lamp-glass',pod,roundRect(0,0,.261,.046,.006),.004,.010,.041);
 }
}
