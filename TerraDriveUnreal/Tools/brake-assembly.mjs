// Dimensions in mm. See docs/reference-coachwork.md for the axles and donor
// references. X is the bearing axis, positive toward the driver's wheel face.
// Hat offsets and clearances are fits to the measured in-game rim sections.
import {mounts,mountingFace} from './mounted-wheel.mjs';
import {T,mesh} from './body-surface.mjs';
import {roundRect} from './formed-trim.mjs';
import {urusScript} from './urus-script.mjs';
import {casting,inscription} from './casting.mjs';

function axle(diameter,thickness,type,pistons,height,angle=0){
  return {diameter,thickness,type,pistons,height,angle};
}
function set(seat,color,front,rear,stamp=''){
  return {seat,color,front,rear,stamp};
}
export const brakeSets={
  'wrangler-rubicon':set(54,'#777b78',axle(330,28,'vented',2,56,8),axle(342,14,'solid',1,77,-7)),
  'bronco-badlands':set(61,'#686e6d',axle(311,34,'vented',2,66.35,169),axle(308,24,'vented',1,80.75,-6)),
  'civic-sport':set(54,'#858782',axle(282,22.9,'vented',1,47.5,4),axle(260,9,'solid',1,39.4,-8)),
  'sprinter-2500':set(70,'#686b68',axle(300,28,'vented',2,69,0),axle(298,16,'solid',1,71,-7)),
  'hummer-ev-suv-3x':set(82,'#5e6567',axle(355,40,'vented',2,86.7,173),axle(357,20,'vented',1,59,-5)),
  'urus-performante':set(62,'#aeb2b6',axle(440,40,'ceramic',10,67,3),axle(370,30,'ceramic',6,64,174),'LAMBORGHINI'),
  'earthcruiser-exp':set(81,'#737678',axle(330,32,'vented',2,71,0),axle(330,32,'vented',2,71,178)),
  'mercedes-g580-ev':set(64,'#1660aa',axle(353,34,'vented',4,61,6),axle(353,26,'vented',2,57,173),'MERCEDES BENZ'),
  'mercedes-amg-g63':set(77,'#b41e16',axle(400,38,'drilled',6,56.7,7),axle(370,32,'drilled',1,56,174),'AMG'),
  'mercedes-amg-g63-6x6':set(72,'#aa1914',axle(375,36,'drilled',6,59.5,0),axle(330,22,'drilled',1,91.7,176),'AMG'),
  // Electric retrofit replaces the paired pinion brakes with hub assemblies.
  'grave-digger':set(75,'#282f33',axle(380,38,'vented',6,120,0),axle(380,38,'vented',6,120,180)),
  'subaru-22b-sti':set(59,'#bd1c17',axle(294,24,'vented',4,57,3),axle(290,18,'vented',2,68,-5),'SUBARU'),
};
const shaft=set(0,'#292e32',axle(12.19*25.4,.5*25.4,'pinion',4,0,90));
export function brakeSpec(id,front=true){
  const b=id==='pinion'?shaft:brakeSets[id];
  const {diameter,thickness,type,pistons,height,angle}=front?b.front:b.rear;
  const hub=id==='pinion'?0:mountingFace(id,front);
  const bore=id==='pinion'?.034:mounts[id].bore/1000;
  // Overall disc height runs from the inboard friction face to the wheel pad.
  const x=id==='pinion'?0:hub-(height-thickness*.5)/1000;
  const fixed=(pistons>2&&!(id==='urus-performante'&&!front))||id==='subaru-22b-sti';
  const stamp=!front&&id==='mercedes-g580-ev'?'':b.stamp;
  return {id,front,type,pistons,angle:angle*Math.PI/180,x,
    radius:diameter/2000,half:thickness/2000,hub,seat:b.seat/1000,bore,
    color:b.color,fixed,stamp,solid:type==='solid'||type==='pinion',
    drilled:type==='drilled'||type==='ceramic'};
}

const metal=(color,roughness=.46,metalness=.7)=>new T.MeshStandardMaterial({color,roughness,metalness});
const vent=metal('#4c5154',.60),hat=metal('#666b6e'),hardware=metal('#a6aba9',.31);
const lining=metal('#22201f',.88,.04),paint=metal('#e5e6e2',.45,.06);
const steel=metal('#8c9498',.42,.84),ceramic=metal('#55595b',.57,.69);
steel.userData.automotive='brakeSteel';
ceramic.userData={automotive:'rotor',automotiveOwner:'urus'};
const tau=2*Math.PI;
const circle=(r,n,y=0,z=0)=>Array.from({length:n},(_,i)=>[y+r*Math.cos(i*tau/n),z+r*Math.sin(i*tau/n)]);

function stud(g,m,name,x,y,z,r,depth,n=12){
  const part=mesh(g,new T.CylinderGeometry(r,r,depth,n),m,[x,y,z]);
  part.rotation.z=Math.PI/2;part.name=name;
  return part;
}

// Polygon triangulation around the cast bores can leave an isolated zero-area
// triangle. Never send that triangle to Interchange's tangent builder.
function stripDegenerates(part){
  const geometry=part.geometry,p=geometry.attributes.position;
  const keep=[],a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  for(let i=0;i<p.count;i+=3){
    a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1).sub(a);c.fromBufferAttribute(p,i+2).sub(a);
    if(b.cross(c).lengthSq()>1e-23)keep.push(i,i+1,i+2);
  }
  if(keep.length!==p.count){
    geometry.setIndex(keep);part.geometry=geometry.toNonIndexed();geometry.dispose();
  }
  part.geometry.computeVertexNormals();
}

// Revolve an axial section around the bearing. Each band retains its own
// tangent at a machined shoulder. Radius,X pairs run counterclockwise.
function turn(g,m,name,section,steps=80){
  const points=[],uv=[],ids=[];
  for(let i=0;i<section.length;i++){
    const a=section[i],b=section[(i+1)%section.length],start=points.length/3;
    for(let j=0;j<=steps;j++){
      const angle=j*tau/steps;
      for(const [r,x] of [a,b]){
        const y=r*Math.cos(angle),z=r*Math.sin(angle);
        points.push(x,y,z);uv.push(y+.5,z+.5);
      }
      if(j<steps){
        const k=start+j*2;
        ids.push(k,k+2,k+1,k+2,k+3,k+1);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(ids);geo.computeVertexNormals();
  mesh(g,geo,m).name=name;
}

export function brakeRotor(b){
  const g=new T.Group(),{radius:r,half:h,x,bore,seat,hub}=b;
  const shaft=b.type==='pinion',inner=r*(shaft?.655:.556);
  const gap=b.solid?0:h*.44,material=b.type==='ceramic'?ceramic:steel;
  const holes=[circle(inner,96)];
  // Through bores sit between adjacent vanes, never on top of a vane.
  if(b.drilled)for(let i=0;i<24;i++)for(const row of [-1,0,1]){
    const a=i*tau/24+row*.016,d=r*(.79+row*.131);
    holes.push(circle(.0027,10,d*Math.cos(a),d*Math.sin(a)));
  }
  function ring(lo,hi){
    const map=(u,v,d)=>[x+lo+d,u,v];
    const part=casting(g,material,'friction-ring',map,circle(r,128),holes,hi-lo,0);
    stripDegenerates(part);
    // Planar mapping preserves the material's radial striations on both faces.
    const {position:p,uv}=part.geometry.attributes;
    for(let i=0;i<p.count;i++)uv.setXY(i,.5+.5*p.getY(i)/r,.5+.5*p.getZ(i)/r);
  }
  if(b.solid)ring(-h,h);
  else{
    ring(-h,-gap);ring(gap,h);
    for(let i=0;i<48;i++){
      const a=(i+.5)*tau/48;
      const vane=mesh(g,new T.BoxGeometry(2*gap,.387*r,.0032),vent,
        [x,Math.cos(a)*r*.783,Math.sin(a)*r*.783]);
      vane.rotation.x=a;vane.name='cooling-vane';
    }
  }
  // Hat reaches the inside mounting pad of this specific wheel. An open
  // bore receives the bearing journal. Only two-piece bells need bobbins.
  if(shaft){
    turn(g,hat,'pinion-flange',[[bore,x-.014],[inner+.004,x-.014],[inner+.004,x-.005],
      [.722*r,x-.005],[.722*r,x+.005],[bore,x+.005]]);
    for(let i=0;i<8;i++){
      const a=i*tau/8;
      stud(g,hardware,'flange-bolt',x+.009,.09684*Math.cos(a),.09684*Math.sin(a),.008,.009,6);
    }
  }else{
    const land=Math.min(seat,.495*r);
    const root=x-gap;
    const flange=Math.min(hub-.004,Math.max(x+h+.006,hub-.026));
    turn(g,hat,'bearing-bell',[
      [bore,x-.032],[land-.006,x-.032],[land,x-.024],[land,root-.003],
      [inner+.005,root-.003],[inner+.005,x+gap+.001],[land+.008,x+gap+.001],
      [land,flange-.008],[land,hub-.002],[land-.002,hub],[bore,hub],
    ]);
    if(b.type==='ceramic'||b.id==='mercedes-amg-g63'){
      for(let i=0;i<12;i++){
        const a=(i+.5)*tau/12,y=.531*r*Math.cos(a),z=.531*r*Math.sin(a);
        stud(g,vent,'bobbin-seat',x+gap+.001,y,z,.008,.003);
        stud(g,hardware,'bell-bobbin',x+gap+.004,y,z,.005,.006,8);
      }
    }
  }
  g.name=b.id+'-brake-'+b.type;g.userData.brake=b;
  return g;
}

// A caliper follows the steering knuckle. Only the disc rotates. All cross
// members lie beyond the swept OD, including the chords between arc samples.
export function brakeCaliper(b,side=1){
  const g=new T.Group(),{radius:r,half:h,fixed,pistons,stamp}=b;
  const coat=stamp?new T.MeshPhysicalMaterial({color:b.color,roughness:.32,metalness:.28,
    clearcoat:.68,clearcoatRoughness:.18}):metal(b.color,.56,.56);
  const length=fixed?(pistons===10?.69:pistons===6?.602:pistons===4?.55:.43):pistons===2?.54:.438;
  const extra=b.type==='pinion'?.032:fixed?.030:b.id==='sprinter-2500'?.021:.024;
  const center=side*b.x;
  const padGap=h+.0008,padEnd=padGap+.010,bridge=h+extra;
  const arc=(name,m,lo,hi,start,end,r0,r1,bevel=.0006)=>{
    const outer=[],n=Math.ceil((end-start)*32);
    const bevelEnd=i=>{
      const q=Math.abs(2*i/n-1);
      return (name==='piston-housing'||name==='slider-yoke')?r*.074*q**9:0;
    };
    for(let i=0;i<=n;i++){
      const a=start+(end-start)*i/n;
      const rim=r1-bevelEnd(i);
      outer.push([rim*Math.sin(a),-rim*Math.cos(a)]);
    }
    for(let i=n;i>=0;i--){
      const a=start+(end-start)*i/n;
      const heel=r0+bevelEnd(i);
      outer.push([heel*Math.sin(a),-heel*Math.cos(a)]);
    }
    const shape=casting(g,m,name,(u,v,d)=>[center+Math.min(lo,hi)+d,u,v],outer,[],Math.abs(hi-lo),bevel);
    stripDegenerates(shape);
  };
  const rally=b.id==='subaru-22b-sti';
  const flat=b.type==='pinion'?.710:.603;
  for(const outward of [1,-1]){
    const k=side*outward;
    arc('friction-pad',lining,k*padGap,k*padEnd,-length*.81,length*.81,r*flat,r*.98,.00018);
    arc('backing-plate',vent,k*padEnd,k*(padEnd+.003),-length*.905,length*.905,r*(flat-.008),r+.0004,.0002);
    const moves=fixed||outward<0;
    if(moves){
      arc('piston-housing',coat,k*(padEnd+.003),k*bridge,-length,length,r*(rally?.665:flat+.014),r+.003,.0026);
      if(fixed&&outward>0){
        arc('cast-outer-lip',coat,k*(bridge-.002),k*(bridge+.003),-length*.855,length*.855,.939*r,.967*r,.0012);
      }
      const count=fixed?pistons/2:pistons;
      for(let j=0;j<count;j++){
        const a=(j+.5-count*.5)*1.62*length/count;
        const centerRadius=r*(rally?.793:.806);
        const y=Math.sin(a)*centerRadius,z=-Math.cos(a)*centerRadius;
        const rad=rally?.186*r:Math.min(r*(b.type==='pinion'?.145:.181),r*length*.624/count);
        stud(g,coat,'piston-boss',center+k*(bridge+.0025),y,z,rad,.011,26);
        if(!stamp||outward<0||rally)stud(g,coat,'casting-step',center+k*(bridge+.008),y,z,rad*.77,.003,24);
      }
    }else{
      // A sliding caliper has the hydraulic piston inboard, and reaction
      // fingers on the outside face. Do not mirror a second piston there.
      arc('slider-yoke',coat,k*(padEnd+.003),k*bridge,-length,length,.801*r,r+.004,.0017);
      for(const a of [-.66,.66])
        arc('reaction-finger',coat,k*(padEnd+.002),k*(bridge+.004),(a-.224)*length,(a+.224)*length,.628*r,.873*r,.0020);
    }
    // The guide bolts on a floating caliper sit behind the piston.
    // Its outer reaction fingers have no projecting through bolts.
    if(moves)for(const sign of [-1,1]){
      const a=sign*length*.916,y=Math.sin(a)*r*.939,z=-Math.cos(a)*r*.939;
      stud(g,coat,'end-lug',center+k*(bridge-.003),y,z,.012,.014,18);
      stud(g,rally?lining:hardware,'tie-bolt',center+k*(bridge+.006),y,z,.0055,.006,rally?12:6);
      if(rally&&outward>0)
        stud(g,lining,'pin-recess',center+k*(bridge+.003),y*.81,z*.827,.004,.005,14);
    }
  }
  for(const sign of [-1,1]){
    const a=sign*length*.67;
    arc('cast-bridge',coat,-bridge,bridge,a-.103,a+.103,r+.0023,r+.0063,.00072);
    stud(g,hardware,'pad-pin',center,Math.sin(a)*(r+.004),-Math.cos(a)*(r+.004),.00195,bridge*2+.004);
  }
  if(stamp){
    const subaru=stamp==='SUBARU',amg=stamp==='AMG',urus=stamp==='LAMBORGHINI';
    const w=subaru?(b.front?.099:.078):urus?(b.front?.146:.108):amg?(b.front?.119:.084):.117;
    const height=subaru?w*.135:amg?w*.131:urus?w*.196:w*.093;
    const band=height*(subaru?2.01:amg?2.27:urus?1.42:2.75);
    const reach=w*(subaru?.65:.68);
    const radius=r*(subaru?.78:.815);
    const start=bridge-.001,thickness=fixed?.012:.0095,fillet=.00124;
    // The 22B carries a straight, raised nameplate across the two round
    // bosses. The other pads follow the arc of the caliper casting.
    const face=(u,v,d)=>{
      const angle=side*u/radius,dist=radius-v;
      return [center+side*(start+d),
        subaru?side*u:dist*Math.sin(angle),subaru?-dist:-dist*Math.cos(angle)];
    };
    const outline=[[-1,-.32],[-.96,-.46],[-.77,-.50],[.77,-.50],[.96,-.46],
      [1,-.32],[1,.21],[.92,.39],[.75,.50],[-.75,.50],[-.92,.39],[-1,.21]];
    const pad=casting(g,coat,'lettering-pad',face,outline.map(([u,v])=>[u*reach,v*band]),[],thickness,fillet);
    stripDegenerates(pad);
    const map=(u,v,d=0)=>face(u,v,d+thickness+fillet);
    const logo=new T.Group();logo.name='caliper-mark';g.add(logo);
    const options={gap:.16,depth:.00053,bevel:.00005};
    if(urus){
      const draw=points=>{
        const path=points.map(([x,y])=>new T.Vector3(...map((x-.455)*w/.91,(y-.354)*height,.00026)));
        const geo=new T.TubeGeometry(new T.CatmullRomCurve3(path),Math.max(3,Math.ceil(points.length*1.7)),.00083,6,false);
        mesh(logo,geo,lining).name='caliper-script';
      };
      urusScript(draw,draw);
    }else if(subaru){
      inscription(logo,paint,'subaru-cast',map,stamp,w,height,options);
      for(const s of [-1,1]){
        const line=(u,v,d)=>map(u,v+s*.768*height,d);
        casting(logo,paint,'subaru-keyline',line,roundRect(0,0,w*1.10,.0026,.00055,2),[],.00053,.00005);
      }
    }else if(amg){
      const label=(u,v,d)=>map(u+.176*w,v,d);
      inscription(logo,lining,'amg-letters',label,stamp,.70*w,height,{...options,gap:.068,slant:.13});
      for(let i=0;i<5;i++){
        const pos=(-.520+i*.067)*w,t=(.029-.003*i)*w;
        casting(logo,lining,'amg-stripe',map,[
          [pos-t,-height*.5],[pos+t,-height*.5],[pos+t+height*.49,height*.5],[pos-t+height*.49,height*.5]
        ],[],.0005,0);
      }
    }else inscription(logo,lining,'electric-caliper',map,stamp,w,height,options);
  }
  const port=new T.Vector3(center-side*(bridge+.014),.16*r,-.811*r);
  stud(g,hardware,'banjo',port.x+side*.005,port.y,port.z,.008,.013,8);
  stud(g,vent,'hose-socket',port.x,port.y,port.z,.005,.006);
  g.name=b.id+'-fixed-caliper';g.rotation.x=b.angle;
  g.userData.port=port.applyQuaternion(g.quaternion).toArray();
  return g;
}

export function exportBrakes(exportObj,prefix,id){
  const ports=[];
  for(const front of [true,false]){
    const b=brakeSpec(id,front),base=prefix+(front?'_front':'_rear');
    exportObj(base+'_disc',brakeRotor(b));
    const left=brakeCaliper(b,1);
    exportObj(base+'_caliper',left);
    exportObj(base+'_caliper_right',brakeCaliper(b,-1));
    // Same component space as Unreal. Local offsets in centimetres.
    const [x,y,z]=left.userData.port;
    ports.push([100*z,-100*x,100*y]);
  }
  return ports;
}
