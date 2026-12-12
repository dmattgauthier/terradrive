// Native additions only. Every mesh is generated from inspectable geometry.
import * as THREE from '../../TerraDrive-v1.13/dist/vendor/three.module.js';
import {attachmentPoints} from './recovery-points.mjs';
import {inQuarry} from './offroad-courses.mjs';
import {SIX_PICKUP} from './g63-six-pickup.mjs';
const hash=(i,s=0)=>{const v=Math.sin(i*127.1+s*311.7)*43758.5453;return v-Math.floor(v);};
const steel=new THREE.MeshStandardMaterial({color:'#343d40',metalness:.72,roughness:.48});
const rubber=new THREE.MeshStandardMaterial({color:'#22282a',roughness:.91});
const chrome=new THREE.MeshStandardMaterial({color:'#a4b4b9',metalness:.88,roughness:.25});
const amber=new THREE.MeshStandardMaterial({color:'#edb45f',roughness:.30});
function add(g,geo,mat,p=[0,0,0]){const m=new THREE.Mesh(geo,mat);m.position.set(...p);g.add(m);return m;}
function box(g,mat,p,s){return add(g,new THREE.BoxGeometry(...s),mat,p);}
function rod(g,mat,a,b,r=.025,segments=12){const va=new THREE.Vector3(...a),vb=new THREE.Vector3(...b);const m=add(g,new THREE.CylinderGeometry(r,r,va.distanceTo(vb),segments),mat);m.position.copy(va).add(vb).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),vb.sub(va).normalize());return m;}

// Optional protection uses the area between adjacent axles. Stations in
// body-local metres are shared with the folded floors and native frame.
//   rear, front, half tray, lower face, mount x/y, slider x/y, radius
const shields={
  jeep:        [-.771,.757,.624,.293,.526,.424,.903,.409,.032],
  bronco:      [-.752,.730,.647,.291,.543,.417,.925,.408,.034],
  sedan:       [-.866,.851,.685,.153,.57,.192,.84,.177,.016],
  van:         [-1.211,1.185,.646,.245,.52,.320,.970,.391,.035],
  hummer:      [-.860,.853,.792,.243,.65,.268,1.027,.363,.037],
  urus:        [-.864,.855,.727,.163,.57,.198,.942,.203,.018],
  earthcruiser:[-.921,.914,.673,.359,.43,.545,1.004,.491,.040],
  g580:        [-.724,.716,.742,.237,.56,.271,.929,.377,.031],
  g63:         [-.694,.676,.689,.451,.56,.657,.99,.588,.035],
  g63six:      [SIX_PICKUP.stepRearZ+.035,SIX_PICKUP.stepFrontZ-.035,.691,.501,.543,.681,1.035,.616,.038],
  monster:     [-.577,.565,.531,.708,.46,.822,.71,.786,.035],
  subaru22b:   [-.739,.722,.614,.131,.54,.162,.788,.173,.019]
};

function fitProtection(armor,spec,offset){
  const style=spec.bodyStyle,six=style==='g63six';
  const [aft,fore,w,base,anchor,top,rail,level,r]=shields[style];
  const a=aft+offset,b=fore+offset,y=base-spec.cgHeight;
  const mid=(a+b)*.5,run=b-a;
  const flat=['sedan','subaru22b','urus'].includes(style);
  const closed=style==='g580'||style==='hummer';
  // Brake-formed tray with clipped corners, turned edge and drain slots.
  // The existing front guards stay with the vehicle. A second full-width
  // ramp cannot articulate with the front tires.
  const sheet=new THREE.Shape();
  const dz=run*.5-.012,cut=flat?.054:.086;
  const points=[[-w+cut,-dz],[w-cut,-dz],[w,-dz+cut],[w,dz-cut],
                [w-cut,dz],[-w+cut,dz],[-w,dz-cut],[-w,-dz+cut]];
  points.forEach(([x,z],i)=>sheet[i?'lineTo':'moveTo'](x,z));
  sheet.closePath();
  if(!closed)for(const side of [-1,1])for(const f of [-.305,.305]){
    const hole=new THREE.Path(),x=side*(anchor-.127),z=run*f;
    hole.absarc(x-.036,z,.009,Math.PI/2,3*Math.PI/2,false);
    hole.absarc(x+.036,z,.009,-Math.PI/2,Math.PI/2,false);
    hole.closePath();
    sheet.holes.push(hole);
  }
  const press=add(armor,new THREE.ExtrudeGeometry(sheet,{depth:.007,bevelSegments:2,
    curveSegments:6,bevelEnabled:true,bevelSize:.0014,bevelThickness:.0014}),steel,[0,y,mid]);
  press.rotation.x=-Math.PI/2;
  press.name='optional-formed-undertray';

  const rise=top-base,sill=level-spec.cgHeight;
  const count=closed?5:3;
  // Form continuous returned flanges on the long edges. The battery
  // shield has a solid centre, additional cross stays and no drain holes.
  for(const side of [-1,1]){
    const x=side*rail,sx=side*anchor;
    const height=Math.min(flat?.018:.044,rise);
    box(armor,steel,[side*(w-.004),y+height*.5,mid],[.009,height,run-2*cut-.025]);
    const stiff=box(armor,steel,[side*(anchor-.044),y+.016,mid],[.033,.027,run-.081]);
    stiff.name='undertray-flange-'+side;
    const slider=flat?box(armor,steel,[x,sill,mid],[r*2.7,r*1.57,run]):
      rod(armor,steel,[x,sill,a],[x,sill,b],r,20);
    const tag=six?'g63-six-armor-':'optional-';
    slider.name=tag+'slider-'+side;
    for(let j=0;j<count;j++){
      const z=THREE.MathUtils.lerp(a+.145,b-.145,j/(count-1));
      const upright=box(armor,steel,[sx,y+rise*.5+.005,z],[.055,rise+.002,.063]);
      upright.name='tray-attachment-'+side+'-'+j;
      const mount=rod(armor,steel,[sx,y+rise*.66,z],[x,sill,z],Math.min(.023,.66*r),12);
      mount.name=tag+'slider-mount-'+side;
      // Captive washers and shallow hex heads visible from below.
      add(armor,new THREE.CylinderGeometry(.019,.016,.004,20),steel,[sx,y-.002,z]);
      add(armor,new THREE.CylinderGeometry(.011,.010,.006,6),chrome,[sx,y-.005,z])
        .name='tray-fastener-'+side+'-'+j;
    }
    for(const z of [a,b]){
      const dz=z===a?.084:-.084;
      if(!flat)rod(armor,steel,[x,sill,z],[x-side*.073,sill+.021,z+dz],r*.94,20);
      else box(armor,steel,[x-side*.024,sill+.006,z],[.092,.024,.025]);
    }
  }
}

// Axle with separate winding, motor and reduction housings. The hawse
// and the cable use exactly the same centre. Keep the drum below the grille.
function frontKit(g,spec,offset){
  const [,height,tip]=attachmentPoints(spec)[2],y=height-spec.cgHeight,z=tip+offset;
  const dark=new THREE.MeshStandardMaterial({color:'#15191b',metalness:.46,roughness:.42});
  const spool=new THREE.MeshStandardMaterial({color:'#526572',metalness:.08,roughness:.69});
  const ys=y+.044,zs=z-.139;
  box(g,steel,[0,y-.055,zs],[.644,.026,.218]).name='recovery-bed';
  rod(g,spool,[-.1145,ys,zs],[.1145,ys,zs],.057,32).name='rope-drum';
  for(let i=0;i<23;i++){
    const ring=add(g,new THREE.TorusGeometry(.057,.0047,6,36),spool,[(i-11)*.00968,ys,zs]);
    ring.rotation.y=Math.PI*.5;
  }
  for(const s of [-1,1]){
    const end=(r,l,h,m,n)=>rod(g,m,[s*l,ys,zs],[s*h,ys,zs],r,n);
    end(.086,.113,.13,dark,32);
    end(.0908,.126,.277,steel,36);
    end(.087,.277,.3,dark,36);
    end(.067,.3,.30795,steel,36);
    const saddle=box(g,steel,[s*.157,y+.036,zs],[.061,.174,.174]);
    saddle.name='winch-upright';
    for(let i=0;i<5;i++)end(.094,.179+i*.019,.185+i*.019,dark,32);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,yp=ys+.073*Math.sin(a),zp=zs+.073*Math.cos(a);
      rod(g,chrome,[s*.298,yp,zp],[s*.305,yp,zp],.0047,6);
    }
    // Two short webs return to the bumper and hold the lip ahead of the drum.
    box(g,steel,[s*.115,y-.038,z-.053],[.038,.030,.104]);
  }
  box(g,dark,[0,y+.156,zs],[.244,.063,.142]);
  box(g,steel,[0,y+.192,zs],[.238,.013,.134]);
  for(const x of [-.094,.094]){
    box(g,steel,[x,y+.117,zs],[.025,.075,.086]);
    rod(g,dark,[x,y+.197,zs],[x,y+.201,zs],.0055,6);
  }
  const outer=new THREE.Shape(),slot=new THREE.Path();
  for(const [shape,l,r] of [[outer,.112,.042],[slot,.085,.014]]){
    shape.absarc(l,0,r,-Math.PI/2,Math.PI/2,false);
    shape.absarc(-l,0,r,Math.PI/2,Math.PI*1.5,false);
    shape.closePath();
  }
  outer.holes.push(slot);
  add(g,new THREE.ExtrudeGeometry(outer,{depth:.022,bevelEnabled:true,
    bevelSegments:3,curveSegments:12,bevelSize:.003,bevelThickness:.003}),
    chrome,[0,y,z-.025]).name='winch-hawse';
  for(const x of [-.127,.127])
    rod(g,dark,[x,y,z-.005],[x,y,z+.004],.009,6);
  rod(g,spool,[0,y,z-.139],[0,y,z-.004],.00475,12);
}

function rearKit(g,spec,offset){
  const [x,h,f]=attachmentPoints(spec)[2],y=h-spec.cgHeight,z=f+offset;
  if(x){
    // Small paired eyes at the rear cage rail or valance.
    for(const s of [-1,1]){
      rod(g,steel,[s*x,y,z+.037],[s*x,y,z+.104],.015,16);
      const eye=add(g,new THREE.TorusGeometry(.022,.006,10,32),chrome,[s*x,y,z+.024]);
      eye.rotation.y=Math.PI/2;
      eye.name='rear-draw-loop';
    }
    return;
  }
  const [,,mount]=attachmentPoints(spec)[1];
  const y0=attachmentPoints(spec)[1][1]-spec.cgHeight;
  box(g,steel,[0,y0,mount+offset+.037],[.344,.082,.117]).name='receiver-bridge';
  for(const s of [-1,1]){
    const x0=s*.113;
    box(g,steel,[x0,(y+y0)*.5,z+.082],[.048,Math.abs(y0-y)+.042,.095]);
    box(g,steel,[s*.033,y,z+.063],[.010,.076,.122]);
    box(g,steel,[0,y+s*.033,z+.063],[.056,.010,.122]);
    box(g,chrome,[s*.036,y,z+.006],[.014,.086,.012]);
    box(g,chrome,[0,y+s*.036,z+.006],[.060,.014,.012]);
  }
  rod(g,chrome,[-.055,y,z+.057],[.055,y,z+.057],.008,18);
  box(g,steel,[0,y,z+.076],[.32,.044,.024]);
}

export function vehicleAdditions(spec){
  const armor=new THREE.Group(),equipment=new THREE.Group(),half=spec.width*.50;
  const datum=spec.cgHeight,offset=spec.bodyStyle==='g63six'?0:(.5-spec.frontWeightFraction)*spec.wheelbase;
  fitProtection(armor,spec,offset);
  const pack=attachmentPoints(spec)[2];
  if(pack&&pack[2]<0){
    rearKit(equipment,spec,offset);
    return {armor,equipment};
  }
  if(pack){
    frontKit(equipment,spec,offset);
    // Use the actual model roof, including the body-to-CG offset. Catalogue
    // height and a shared forward position put the SUV bar ahead of its roof.
    const roof={jeep:[1.86,.16],bronco:[1.873,.24],van:[2.407,1.10],hummer:[1.948,.42]}[spec.bodyStyle];
    const roofY=roof[0]-datum,lightY=roofY+.09,lightZ=roof[1]+offset;
    for(const side of [-1,1]){
      const x=side*half*.55;
      box(equipment,steel,[x,roofY+.006,lightZ],[.105,.035,.14]);
      box(equipment,steel,[x,roofY+.047,lightZ],[.035,.105,.075]);
      box(equipment,chrome,[x,roofY+.025,lightZ+.045],[.018,.012,.018]);
    }
    box(equipment,steel,[0,lightY,lightZ],[half*1.3,.095,.11]);
    for(let i=0;i<12;i++)box(equipment,amber,[(i-5.5)*half*.10,lightY,lightZ+.058],[half*.075,.065,.018]);
  }else if(spec.bodyStyle==='sedan'){
    // Push fasteners and returned jambs beneath the Sport valance. Its
    // exterior stays smooth between the reflectors and the turned exhaust.
    for(const x of [-.44,-.217,0,.217,.44]){
      const z=-2.141+offset,y=.262+.004*(x/.44)**2-datum;
      box(equipment,rubber,[x,y+.022,z],[.054,.048,.071]);
      add(equipment,new THREE.CylinderGeometry(.014,.014,.007,18),rubber,[x,y,z]);
      add(equipment,new THREE.CylinderGeometry(.006,.006,.008,6),steel,[x,y-.004,z]);
    }
    for(const side of [-1,1]){
      const edge=box(equipment,rubber,[side*.433,.275-datum,-2.093+offset],[.038,.045,.204]);
      edge.rotation.x=-.262;
    }
  }else{
    for(let i=0;i<24;i++){
      const x0=(i/24*2-1)*.93,x1=((i+1)/24*2-1)*.93;
      const p=x=>[x,.282-datum,2.5685-.18*(Math.abs(x)/.99)**2+offset];
      rod(equipment,rubber,p(x0),p(x1),.008,8);
    }
    for(let i=-2;i<=2;i++)box(equipment,steel,[i*.19,.18-datum,-spec.length*.47],[.025,.10,.28]);
  }
  return {armor,equipment};
}

export function suspensionModels(){
  class Helix extends THREE.Curve {getPoint(t,target=new THREE.Vector3()){const a=t*Math.PI*16;return target.set(Math.cos(a)*.067,t-.5,Math.sin(a)*.067);}}
  const coil=new THREE.Group();add(coil,new THREE.TubeGeometry(new Helix(),160,.0085,8,false),steel);
  const air=new THREE.Group();
  const profile=[[.031,-.50],[.043,-.46],[.060,-.43]];
  for(let i=0;i<6;i++){const y=-.42+i*.09;profile.push([.071,y],[.077,y+.025],[.066,y+.058],[.064,y+.083]);}
  profile.push([.052,.15],[.033,.19],[.033,.22]);
  add(air,new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),32),rubber);
  rod(air,chrome,[0,.16,0],[0,.48,0],.018);
  for(const y of [-.48,.48])add(air,new THREE.CylinderGeometry(.038,.038,.04,24),steel,[0,y,0]);
  // Pair of remote-reservoir cylinders on the racing chassis. This mesh
  // stays at unit scale. Native sliding rods run up through the two glands,
  // spaced 134 mm apart along the wheelbase. The eye line is the origin.
  const nitrogen=new THREE.Group();
  for(const s of [-1,1]){
    const z=s*.067;
    const shaft=(mat,name,a,b,r,n=28,x=0)=>{
      const part=rod(nitrogen,mat,[x,a,z],[x,b,z],r,n);
      part.name='monster-'+name;
      return part;
    };
    shaft(steel,'nitrogen-cylinder',-.877,-.051,.044);
    shaft(steel,'piston-neck',-.071,-.023,.024);
    shaft(chrome,'lower-ferrule',-.890,-.846,.047);
    shaft(rubber,'wiper-seal',-.895,-.887,.034);
    shaft(chrome,'upper-ferrule',-.084,-.049,.046);
    for(const h of [-.816,-.415,-.285,-.105]){
      shaft(h===-.105?rubber:chrome,'retaining-band',h-.008,h+.008,.0454);
    }
    // A transverse pivot, shoulders and the two circular rubber bushes.
    const eye=add(nitrogen,new THREE.TorusGeometry(.029,.012,10,28),steel,[0,0,z]);
    eye.rotation.y=Math.PI/2;
    eye.name='monster-damper-eye';
    for(const sign of [-1,1]){
      rod(nitrogen,rubber,[0,0,z],[sign*.018,0,z],.021,20);
      rod(nitrogen,chrome,[sign*.016,0,z],[sign*.024,0,z],.016,6);
    }
    // The bypasses return oil above the main chamber. The hose to the
    // external reservoir leaves from a separate banjo below the eye.
    const x=s*.057;
    shaft(steel,'bypass',-.575,-.195,.012,16,x);
    for(const h of [-.574,-.196]){
      rod(nitrogen,chrome,[0,h,z],[x,h,z],.014,12);
      shaft(chrome,'bypass-union',h-.013,h+.013,.017,6,x);
    }
    shaft(chrome,'flow-adjuster',-.181,-.152,.013,6,x);
    rod(nitrogen,chrome,[0,-.134,z],[0,-.134,z+s*.061],.014,12);
    rod(nitrogen,steel,[0,-.134,z+s*.060],[0,-.134,z+s*.071],.012,6);
  }
  for(const h of [-.417,-.286]){
    box(nitrogen,steel,[0,h,0],[.069,.022,.134]);
    for(const s of [-1,1])rod(nitrogen,chrome,[-.039,h,s*.023],[.039,h,s*.023],.008,6);
  }
  return {coil,air,nitrogen};
}

export function environmentModels(terrain,routes,zones){
  const assets=[],placements=[];
  const rock=new THREE.MeshStandardMaterial({color:'#777b70',roughness:.96});
  const bark=new THREE.MeshStandardMaterial({color:'#514b3d',roughness:.98});
  const wood=new THREE.MeshStandardMaterial({color:'#a49168',roughness:.95});
  const leaves=['#4c6641','#697c48','#7f8752'].map(color=>new THREE.MeshStandardMaterial({color,roughness:.92,side:THREE.DoubleSide}));
  function asset(name,group,solid=false,surface=0){assets.push({name,group,solid,surface});placements.push({asset:name,solid,surface,instances:[]});return placements.at(-1);}
  for(let k=0;k<4;k++){
    const g=new THREE.Group(),geo=new THREE.IcosahedronGeometry(1,2),p=geo.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const r=1+.13*Math.sin(x*8+k)*Math.cos(y*7-z*3)+.08*Math.sin(z*11+x*3);
      p.setXYZ(i,x*r*(.80+k*.13),Math.max(-.20,y*r*.68)+.21,z*r*(.75+k*.07));
    }geo.computeVertexNormals();add(g,geo,rock);asset('native_boulder_'+k,g,true,4);
  }
  const log=new THREE.Group();rod(log,bark,[0,.27,-1.8],[0,.27,1.8],.27,18);
  for(let i=0;i<14;i++){
    const a=i*Math.PI*2/14,x=Math.cos(a)*.255,y=.27+Math.sin(a)*.255;
    rod(log,i%3?bark:wood,[x,y,-1.79],[x,y,1.79],.015,5);
  }
  for(const side of [-1,1]){
    rod(log,wood,[0,.27,side*1.79],[0,.27,side*1.81],.244,24);
    for(const r of [.06,.12,.18,.225])add(log,new THREE.TorusGeometry(r,.004,4,32),bark,[0,.27,side*1.815]);
  }
  rod(log,bark,[0,.38,-.35],[.58,.70,-.16],.075,9);asset('native_deadwood',log,true,4);
  const shrub=new THREE.Group();
  const leafGeometry=new THREE.BufferGeometry();
  leafGeometry.setAttribute('position',new THREE.Float32BufferAttribute([
    0,0,0, -.030,.008,.040, .030,.008,.040,
    -.025,.015,.100, .025,.015,.100, 0,.008,.165],3));
  leafGeometry.setIndex([0,1,2,1,3,2,2,3,4,3,5,4]);leafGeometry.computeVertexNormals();
  for(let i=0;i<18;i++){
    const a=i*2.399,h=.25+hash(i,5)*.75,r=.15+hash(i,9)*.55;
    const end=[Math.cos(a)*r,h,Math.sin(a)*r];rod(shrub,bark,[0,.01,0],end,.009,5);
    for(let j=0;j<4;j++){
      const t=.60+j*.12;
      const leaf=add(shrub,leafGeometry,leaves[(i+j)%3],end.map(v=>v*t));
      leaf.rotation.set((hash(i,j+10)-.5)*.35,Math.PI/2-a+(j%2?-.65:.65),0);
    }
  }asset('native_shrub',shrub);
  const reeds=new THREE.Group();
  for(let i=0;i<13;i++){
    const a=i*2.399,x=Math.cos(a)*.32,z=Math.sin(a)*.32,h=.8+hash(i,29)*.7;
    rod(reeds,leaves[1],[x,0,z],[x+.10,h,z],.007,5);
    rod(reeds,bark,[x+.10,h-.12,z],[x+.10,h+.04,z],.026,8);
    const leaf=add(reeds,new THREE.PlaneGeometry(.065,h*.75,1,4),leaves[i%3],[x+.13,h*.39,z]);leaf.rotation.set(.12,a,-.25);
  }asset('native_reeds',reeds);
  const safe=(x,y,r)=>!inQuarry(x,y,6)&&!(x>-180&&x<170&&y>145&&y<245)&&!zones.some(z=>Math.hypot(x-z.spawn.z,y+z.spawn.x)<r+10)&&
    !routes.some(route=>[route.spawn,...route.gates].some(p=>Math.hypot(x-p[0]/100,y-p[1]/100)<r+9));
  function place(group,x,y,scale,seed){
    const sample=terrain.sample(-y,x);if(!safe(x,y,group.solid?6:1))return;
    const angle=hash(seed,52)*Math.PI*2;
    group.instances.push({index:group.instances.length,p:[x*100,y*100,sample.height*100-2],
      q:[0,0,Math.sin(angle/2),Math.cos(angle/2)],s:[scale,scale*(.8+hash(seed,54)*.4),scale],
      color:[.75+hash(seed,61)*.25,.78+hash(seed,62)*.20,.72+hash(seed,63)*.22]});
  }
  // Deterministic clusters preserve clear tarmac and all marked course starts.
  for(let i=0;i<5200;i++){
    const x=-345+hash(i,100)*690,y=-345+hash(i,101)*690,s=terrain.sample(-y,x);
    if(s.surface==='asphalt'||s.surface==='snow')continue;
    if(i<700&&(s.surface==='rock'||s.surface==='dirt')&&s.waterDepth<.04)
      place(placements[i%4],x,y,.30+hash(i,105)*.60,i);
    else if(i<900&&s.surface==='dirt'&&s.waterDepth<.02)
      place(placements[4],x,y,.65+hash(i,109)*.35,i);
    else if(s.surface==='wetland'||s.waterDepth>.02)
      place(placements[6],x,y,.7+hash(i,111)*.7,i);
    else if(s.surface==='dirt'&&hash(i,113)>.35)
      place(placements[5],x,y,.55+hash(i,115)*.8,i);
  }
  // A legible boulder/log exercise beside Pine Ridge, off the main spawn line.
  const start=zones[0].spawn;
  for(let i=0;i<10;i++)place(placements[i%4],start.z+18+i*2.1,-start.x+11+(i%2)*.55,.35+hash(i,117)*.25,7000+i);
  place(placements[4],start.z+43,-start.x+13,.75,7011);
  return {assets,placements};
}
