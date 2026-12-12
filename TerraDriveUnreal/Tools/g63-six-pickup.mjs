// Original 2014 six-wheeler pickup details, reconstructed from factory photos.
// Contact-plane metres; Y up, +Z forward. Panel/bar stations are estimates.
import {T,box,mesh,surface,polygon,mappedPolygon,line,station,lerp,smooth} from './body-surface.mjs';
import {loft,relief,roundRect,oval,turned} from './formed-trim.mjs';
import {drilledGuard,sideExhaust} from './g63-squared.mjs';
import {sixPlate} from './six-fascia.mjs';
import {inscription} from './casting.mjs';
import {moldedOptic,opticFace} from './vehicle-optics.mjs';

export const SIX_PICKUP=Object.freeze({
 revision:26,height:2.326,width:2.185,length:5.875,bodyRise:.281,cabRoofY:2.260,
 axles:Object.freeze([2.100,-1.020,-2.120]),tireRadius:.4699,rimInches:18,
 cabRearZ:-.895,bedFrontZ:-.925,bedRearZ:-2.750,bedTopY:1.515,bedFloorY:.985,
 stepRearZ:-.390,stepFrontZ:1.465,
 mainHoopRadius:.0335,braceRadius:.030,hoopTopY:2.2925,hoopTopZ:-1.095,
 // The original rounded arches falsely suggested three small wheel openings.
 // A long, joined rear pressing follows both real tandem tire centres.
 frontOpening:Object.freeze([[1.460,.680],[1.790,1.285],[1.900,1.315],[2.360,1.315],[2.475,1.270],[2.680,.680]]),
 rearOpening:Object.freeze([[-2.775,.680],[-2.575,1.250],[-2.435,1.300],[-1.950,1.300],[-1.775,1.225],[-1.460,1.225],[-1.285,1.300],[-.765,1.300],[-.430,.680]])
});
const named=(o,n)=>{o.name=n;return o;};
export const sixOpeningY=z=>station(z>0?SIX_PICKUP.frontOpening:SIX_PICKUP.rearOpening,z,1);
function tube(g,m,points,r,name){
 // Tangent line/arc bends keep the hoop shoulders round without overshooting
 // its measured envelope or turning straight uprights into bowed splines.
 const path=new T.CurvePath(),v=points.map(p=>new T.Vector3(...p));
 let start=v[0];
 for(let i=1;i<v.length-1;i++){
  const p=v[i],a=v[i-1].clone().sub(p),b=v[i+1].clone().sub(p),d=Math.min(.075,a.length()*.28,b.length()*.28),q=p.clone().add(a.normalize().multiplyScalar(d)),s=p.clone().add(b.normalize().multiplyScalar(d));
  path.add(new T.LineCurve3(start,q));path.add(new T.QuadraticBezierCurve3(q,p,s));start=s;
 }
 path.add(new T.LineCurve3(start,v.at(-1)));
 const segments=points.length===2?1:points.length*(r<.01?5:18);
 const geo=new T.TubeGeometry(path,segments,r,r<.01?10:16,false);
 // Welded tubes terminate inside cast feet / joined tubes, never open in air.
 const o=named(mesh(g,geo,m),name);o.userData.centreline=points.map(p=>[...p]);o.userData.radiusM=r;return o;
}
function arch(g,m,s,profile,name){
 const a=profile[0][0],b=profile.at(-1)[0],outer=SIX_PICKUP.width/2;
 const at=(u,v)=>{
  const z=lerp(a,b,u),end=1-Math.sin(Math.PI*u),top=.095+.039*end;
  const x=outer-.033*end**2-.013*(1-Math.sin(Math.PI*v));
  return[z,station(profile,z,1)+top*v,x,top];
 };
 named(surface(g,m,112,8,(u,v)=>{const[z,y,x]=at(u,v);return[s*x,y,z];},s>0),name+'-outer-'+s);
 named(surface(g,m,112,5,(u,v)=>{const[z,y,x,top]=at(u,1);return[s*lerp(x,.886,v),y-((top-.095)*v)+.014*Math.sin(v*Math.PI),z];},s>0),name+'-crown-'+s);
 named(surface(g,m,112,4,(u,v)=>{const[z,y,x]=at(u,0);return[s*lerp(x,.883,v),y-.012*v,z];},s<0),name+'-inner-return-'+s);
 for(const u of [0,1])named(surface(g,m,5,5,(v,w)=>{const[z,y,x,top]=at(u,v);return[s*lerp(.886,x,w),y-v*(top-.095)*(1-w),z];},s*(u?1:-1)<0),name+'-closed-end-'+s+'-'+u);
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
   const vent=(u,v,d)=>[s*(.884+d-.119*v),1.818+v,-.847-s*u];
   relief(g,m.gTrim,'g63-six-cab-vent',vent,roundRect(0,0,.048,.403,.015),-.019,.013,.063);
   for(let i=-10;i<=10;i++)
     relief(g,m.gGrille,'g63-six-cab-louvre',vent,roundRect(0,i*.016,.036,.007,.002,2),.012,.016,.15);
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

export function buildSixPickup(g,m){
 const r=SIX_PICKUP,front=r.bedFrontZ,rear=r.bedRearZ,top=r.bedTopY,floor=r.bedFloorY;
 const paint=m.paint,trim=m.gTrim,metal=m.gSatin,carbon=new T.MeshPhysicalMaterial({color:'#171d20',roughness:.32,clearcoat:.7});
 carbon.userData.automotive='carbon';carbon.userData.automotiveOwner='g63six';
 const cage=new T.MeshStandardMaterial({color:'#aeb8bb',metalness:.96,roughness:.20});
 cage.userData.automotive='metal';cage.userData.automotiveOwner='g63six';cage.userData.nativeRole='structural';
 const wood=Array.from({length:4},(_,i)=>woodMaterial(i));
 const liner=trim.clone();liner.userData={...trim.userData,automotiveOwner:'g63six',nativeRole:'wheelLiner'};
 // The central floor clears the tires' inboard faces. The old full-width
 // rectangular bed floor and side slabs intersected their upper travel.
 named(box(g,trim,[0,floor-.037,(front+rear)/2],[1.410,.050,front-rear],.010),'g63-six-central-load-floor');
 for(let i=0;i<12;i++)named(box(g,wood[i%4],[-.638+i*.116,floor,(front+rear)/2],[.113,.022,front-rear-.035]),'g63-six-bamboo-floor-board-'+i);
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
  const low=z=>Math.max(.825,sixOpeningY(z)+.096);
  // The pickup bed has a shallow outward draw, a rolled top flange and
  // a wrap into the tailgate. Use the same section for skin and rail.
  const sideX=(z,t)=>.939+.019*Math.sin(Math.PI*t)-.025*(1-smooth(z,rear,rear+.24))*(.55+.45*t);
  named(surface(g,paint,112,16,(u,v)=>{const z=lerp(rear,front,u);return[s*sideX(z,v),lerp(low(z),top,v),z];},s>0),'g63-six-scalloped-bed-side-'+s);
  named(surface(g,paint,112,7,(u,v)=>{const z=lerp(rear,front,u);return[s*.887,lerp(low(z),top,v),z];},s<0),'g63-six-double-wall-bed-inner-'+s);
  named(surface(g,paint,112,5,(u,v)=>{const z=lerp(rear,front,u);return[s*lerp(.887,sideX(z,1),v),top+.009*Math.sin(v*Math.PI),z];},s<0),'g63-six-painted-bed-rail-'+s);
  for(const z of [front,rear])named(surface(g,paint,6,16,(u,v)=>[s*lerp(.887,sideX(z,v),u),lerp(low(z),top,v),z],s*(z===rear?1:-1)>0),'g63-six-bed-rail-closed-end-'+s+'-'+z);
  arch(g,carbon,s,r.frontOpening,'g63-six-carbon-front-arch');
  arch(g,carbon,s,r.rearOpening,'g63-six-carbon-tandem-arch');
  // A dark flexible liner closes the upper engine-side cavity. It remains
  // inboard of the tire and joins the same folded front opening; it does not
  // introduce a second painted arch or a structural collision plate.
  const innerX=z=>.469+.034*smooth(z,1.861,2.051)*(1-smooth(z,2.149,2.339));
  named(surface(g,liner,64,5,(u,v)=>{
    const z=lerp(1.460,2.680,u);
    return[s*innerX(z),lerp(Math.min(.799,sixOpeningY(z)-.021),sixOpeningY(z)-.010,v),z];
  },s>0),'g63-six-front-inner-liner-wall-'+s);
  named(surface(g,liner,96,4,(u,v)=>{
    const z=lerp(1.460,2.680,u);
    return[s*lerp(innerX(z),.884,v),sixOpeningY(z)-.010,z];
  },s>0),'g63-six-front-inner-liner-ceiling-'+s);
  // One continuous formed inner wheel housing spans the tandem, as in the
  // factory cargo-bed photograph; its crown leaves real tire clearance.
  const za=-2.65,zb=-.55,tubY=z=>Math.max(floor,station(r.rearOpening,z,1)-.035);
  named(surface(g,trim,96,5,(u,v)=>{const z=lerp(za,zb,u);return[s*.706,lerp(floor-.015,tubY(z),v),z];},s<0),'g63-six-tandem-inner-tub-wall-'+s);
  named(surface(g,trim,96,5,(u,v)=>{const z=lerp(za,zb,u);return[s*lerp(.706,.887,v),tubY(z),z];},s<0),'g63-six-tandem-inner-tub-crown-'+s);
  // Wheel-facing skin behind the cargo finish. Keep the crown separate
  // from the cargo-board face, with the normals toward the tire.
  named(surface(g,liner,96,5,(u,v)=>{
    const z=lerp(za,zb,u);
    return[s*.712,lerp(floor-.015,tubY(z)-.004,v),z];
  },s>0),'g63-six-tandem-wheel-liner-'+s);
  named(surface(g,liner,96,3,(u,v)=>{
    const z=lerp(za,zb,u);
    return[s*lerp(.712,.887,v),tubY(z)-.004,z];
  },s>0),'g63-six-tandem-wheel-ceiling-'+s);
  for(const z of [za,zb])named(box(g,trim,[s*.795,(floor+tubY(z))/2,z],[.183,Math.max(.02,tubY(z)-floor),.035],.008),'g63-six-tandem-tub-end-'+s+'-'+z);
  // Line the exposed return to the actual matching wheel-tub contour.
  // The rear end descends to meet the sill behind the last wheel.
  const innerY=z=>Math.max(.990,tubY(z)-.007);
  named(surface(g,trim,96,2,(u,v)=>{
    const z=lerp(rear+.017,front-.022,u);
    return[s*.881,lerp(innerY(z),top-.017,v),z];
  },s<0),'g63-six-bed-side-backing-'+s);
  for(let i=0;i<19;i++){
    const z0=lerp(rear+.027,front-.029,i/19),z1=lerp(rear+.027,front-.029,(i+1)/19);
    named(surface(g,wood[(i+1)%4],8,2,(u,v)=>{
      const z=lerp(z0+.001,z1-.001,u);
      return[s*(.869+.002*(2*u-1)**6),lerp(innerY(z),top-.026,v),z];
    },s<0),'g63-six-bamboo-inner-side-'+s+'-'+i);
  }
  box(g,cage,[s*.869,top-.018,(front+rear)*.5],[.034,.025,front-rear-.024],.006)
    .name='g63-six-bed-cap-strip';
  // Close off the space behind the tub (the bed end extends past the last arch).
  for(const z of [front-.035,rear+.041]){
    const low=innerY(z);
    box(g,trim,[s*.789,(top+low)*.5,z],[.195,top-low,.035],.004).name='g63-six-bed-corner';
  }
  // Proper full-height front hoop plus short, dog-legged rear braces.
  tube(g,cage,[[s*.950,1.455,-1.005],[s*.894,2.2925,-1.095],[s*.765,2.2925,-1.095]],r.mainHoopRadius,'g63-six-hoop-upright-'+s);
  tube(g,cage,[[s*.825,2.2925,-1.095],[s*.923,1.920,-2.340],[s*.950,1.455,-2.505]],r.braceRadius,'g63-six-rear-stay-'+s);
  for(const z of [-1.005,-2.505])named(box(g,cage,[s*.950,1.472,z],[.075,.055,.115],.018),'g63-six-cast-rollbar-foot-'+s+'-'+z);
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
   box(step,trim,[s*(.920+i*.027),.753,stepCenter],[.008,.005,stepLength-.130],.002);
  }
  // Seat the straight pickup strip above the tandem wheel openings.
  named(surface(g,trim,80,7,(u,v)=>{
   const z=lerp(rear+.028,front-.018,u),y=1.435+.040*(v-.5),t=(y-low(z))/(top-low(z));
   return[s*(sideX(z,t)+.002+.011*Math.sin(Math.PI*v)),y,z];
  },s>0),'g63-six-bed-protective-molding-'+s);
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
   const board=(x,y,d)=>[i*.093+normal*x,1.238+y,z+normal*d];
   relief(g,wood[(i+7)%4],'g63-six-bamboo-end-board',board,
     roundRect(0,0,.091,.482,.002,2),-.011,.008,.023);
  }
 }
 for(const z of [front-.048,rear+.039])box(g,cage,[0,1.486,z],[1.412,.023,.022],.005);
 const gateBottom=.927,gateWidth=y=>.916-.026*(1-smooth(y,gateBottom,gateBottom+.062));
 const gate=(u,y)=>{
  const x=lerp(-gateWidth(y),gateWidth(y),u),ends=Math.abs(x)/gateWidth(y);
  const pressing=(.010*Math.exp(-(((y-1.103)/.027)**2))+.008*Math.exp(-(((y-1.402)/.024)**2)))*(1-ends**8);
  return[x,y,rear-.063+.034*ends**6+.015*(1-smooth(y,gateBottom,gateBottom+.076))+pressing];
 };
 named(surface(g,paint,58,36,(u,v)=>gate(u,lerp(gateBottom,top,v)),true),'g63-six-sculpted-tailgate');
 named(surface(g,paint,58,15,(u,v)=>{const y=lerp(gateBottom,top,v);return[lerp(-gateWidth(y),gateWidth(y),u),y,rear+.029];}),'g63-six-tailgate-inner-sheet');
 for(const u of [0,1])named(surface(g,paint,28,5,(v,d)=>{const p=gate(u,lerp(gateBottom,top,v));p[2]=lerp(p[2],rear+.029,d);return p;},u===0),'g63-six-tailgate-side-return-'+u);
 for(const y of [gateBottom,top])named(surface(g,paint,58,6,(u,v)=>{const p=gate(u,y);p[2]=lerp(p[2],rear+.029,v);return p;},y===top),'g63-six-tailgate-horizontal-return-'+y);
 const gateAt=(x,y)=>gate(.5+.5*x/gateWidth(y),y);
 const onGate=(x,y)=>(u,v,d)=>{
  const p=gateAt(x-u,y+v);
  p[2]-=d;
  return p;
 };
 const handle=onGate(0,1.255);
 relief(g,trim,'g63-six-tailgate-pocket',handle,roundRect(0,0,.161,.107,.011),-.015,.004,.086);
 relief(g,m.gGrille,'g63-six-latch-escutcheon',handle,roundRect(0,0,.141,.075,.005),.002,.008,.066);
 relief(g,trim,'g63-six-release-flap',handle,roundRect(0,.009,.126,.045,.005),.006,.016,.044);
 line(g,metal,[handle(-.059,-.011,.015),handle(.059,-.011,.015)],.0014);
 const bottom=[];
 for(let i=0;i<=40;i++)bottom.push(onGate(0,.938)((i-20)*.029,0,.002));
 line(g,trim,bottom,.004);
 inscription(g,m.chrome,'g63-six-gate-amg',onGate(.423,1.194),'AMG',.122,.020,
   {slant:.24,gap:.15,depth:.003,bevel:.00038});
 for(let i=0;i<4;i++)line(g,metal,[onGate(.423,1.194)(-.093+i*.007,-.010,.002),
   onGate(.423,1.194)(-.087+i*.007,.010,.002)],.0024);
 for(const s of [-1,1]){
  const gap=onGate(.584*s,0);
  line(g,trim,Array.from({length:36},(_,i)=>gap(0,lerp(.937,top,i/35),.0017)),.0033);
  line(g,trim,[gap(0,top,.001),[s*.584,top+.001,rear+.029]],.0023);
  const hinge=onGate(.398*s,.940);
  relief(g,paint,'g63-six-gate-hinge',hinge,roundRect(0,.022,.073,.081,.009),-.018,.018,.082);
  tube(g,metal,[hinge(-.048,0,.012),hinge(.048,0,.012)],.011,'g63-six-gate-pin');
  for(const x of [-.023,.023])relief(g,metal,'g63-six-hinge-stud',hinge,oval(x,.036,.006,.006,6),.016,.022);
  inscription(g,m.chrome,'g63-six-rear-script',onGate(s*.708,1.189),s>0?'G 63':'6X6',
    .117,.025,{slant:.12,gap:.15,depth:.0035,bevel:.00049});
  const x=s*.749,z=rear-.079,cy=1.017;
  named(box(g,trim,[x,cy,z],[.307,.126,.047],.023),'g63-six-horizontal-rear-lamp-housing-'+s);
  const cell=(mat,name,dx,dy,w,h,d,cells,horizontal=false)=>{
    moldedOptic(g,mat,'g63-six-'+name,opticFace([x+s*dx,cy+dy,z-d],w,h,
      Math.min(.011,h*.264),.0015),{cells,rows:6,relief:.0011,horizontal});
  };
  cell(m.gReflector,'passive-ruby-cell',0,0,.290,.108,.024,12,true);
  cell(m.red,'rear-brake-lamp-'+s,-.050,0,.178,.093,.028,10,true);
  cell(m.gIndicatorLens,'turn-lens',.090,.025,.091,.044,.028,9);
  cell(m.reverse,'clear-reverse-cell',.090,-.025,.091,.043,.028,10);
  cell(m.amber,'turn-insert',.090,.026,.053,.017,.031,9);
  cell(m.red,'tail-bar',0,0,.266,.014,.034,21);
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
  relief(g,s>0?m.gIndicatorLens:m.gReflector,'g63-six-bumper-lamp',seat,
    roundRect(0,0,.131,.064,.015),.002,.009,.072);
  for(const y of [-.016,-.008,0,.008,.016]){
    line(g,s>0?metal:m.gReflector,[seat(-.055,y,.009),seat(.055,y,.009)],.0018);
  }
  const block=(u,v,d)=>rearFace(s*.347-u,.822+v,d);
  relief(g,metal,'g63-six-step-guard',block,roundRect(0,0,.068,.159,.009),-.028,.026,.123);
  const sensor=(u,v,d)=>rearFace(s*.886-u,.827+v,d);
  relief(g,trim,'g63-six-bumper-plug',sensor,oval(0,0,.013,.013,24),-.012,.005,.18);
  for(const z of [-2.648,-2.598]){
    box(g,trim,[s*.475,.649-(z+2.648)*.31,z],[.092,.203,.038],.006).name='g63-six-sump-cleat';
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
 named(surface(g,m.paint,48,40,(u,v)=>{const x=lerp(-.861,.861,u),z=lerp(-.889,1.115,v);return[x,2.254+.006*(1-(x/.861)**4),z];},true),'g63-six-solid-ribbed-metal-roof');
 for(let i=-3;i<=3;i++){
  const rib=named(mesh(g,new T.CylinderGeometry(.006,.006,1.695,12),m.paint,[i*.190,2.257,.10]),'g63-six-longitudinal-roof-pressing-'+i);rib.rotation.x=Math.PI/2;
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
