// 2022–24 US Sport sedan. Lamp coordinates share the fascia's reference
// plane, before the bumper cheeks, end roll and shoulder draw are applied.
import {combustionParts} from './combustion-parts.mjs';
import {silver} from './driving-mirrors.mjs';
import {nativeGeometry as geo} from './vehicle-geometry.mjs';
import {station,rod,box} from './reference-vehicle-kit.mjs';
import {casting,inscription} from './casting.mjs';
import {roundRect,relief,loft,scaleLoop,turned,oval} from './formed-trim.mjs';
import {moldedOptic,opticFace} from './vehicle-optics.mjs';
const {surface,roundedOutline,perforatedFace,THREE:T}=geo;
const lerp=T.MathUtils.lerp;

export function hondaMark(g,chrome,map,width){
  const loop=roundRect(0,0,.991,.790,.189,9)
    .map(([u,v])=>[u*(1+v*.168)*width,v*width]);
  // The perimeter has an undercut with a polished radial crown.
  loft(g,chrome,'honda-chrome-surround',[[1,-.009],[1.013,.010],[.986,.038],
    [.942,.044],[.911,.033],[.891,.012],[.891,-.008]].map(([k,d])=>
      scaleLoop(loop,0,0,k,1-(1-k)*1.22).map(([x,y])=>map(x,y,d*width))));
  const half=[[0,-.033],[.072,-.039],[.112,-.071],[.136,-.295],[.217,-.295],
    [.263,-.086],[.303,.157],[.32,.294],[.213,.302],[.164,.116],[.144,.081],[.091,.063],[0,.058]];
  const pts=half.concat(half.slice(1,-1).reverse().map(([x,y])=>[-x,y]));
  casting(g,chrome,'honda-bridge',map,pts.map(p=>p.map(v=>v*width)),[],.033*width,.009*width,.001*width);
}

export function civicNose(g,m,front){
  const black=m.glossBlack||m.black;
  // Each louver has a rolled edge and a horizontal return. The lower set
  // stands just in front of a second, perforated, open honeycomb screen.
  const rail=(name,y,w,half,depth,rise)=>{
    const section=[[-1,-.017],[-1,0],[-.66,.003],[.64,.003],[1,0],[1,-.017]];
    const rings=Array.from({length:49},(_,i)=>{
      const t=i/24-1;
      return section.map(([h,z])=>[t*w,y+h*half+rise*t**6,front+z+depth-.002*t*t]);
    });
    loft(g,black,name,rings,true);
  };
  for(const [y,w,rise] of [[.658,.357,.012],[.693,.391,.009],[.728,.406,.004]])
    rail('sport-grille-slat',y,w,.0068,.001,rise);
  for(const z of [-.285,-.152,.152,.285])
    relief(g,m.black,'sport-radiator-brace',(x,y,d)=>[x,y,front+d],
      roundRect(z,.702,.009,.11,.002),-.023,-.012,.1);
  for(let i=0;i<6;i++)rail('sport-lower-blade',.350+i*.037,.566-i*.0150,.0044,-.006,.002);
  const badge=(x,y,d)=>[x,.723+y,front+.016+d];
  relief(g,black,'sport-radar-plinth',badge,roundRect(0,0,.128,.108,.024),-.029,.002,.067);
  hondaMark(g,m.chrome,(x,y,d)=>badge(x,y,d+.002),.112);
}

// Solid shells following the panel, for both the short side marker and
// the triangular extension of the tail light ahead of the bumper crease.
function sideCover(g,side,sidePoint,material,name,coords,offset){
  const outline=roundedOutline(coords.map(([z,y])=>[z,y,0]),.006,5).map(([z,y])=>[z,y]);
  const sheet=perforatedFace(g,material,outline,[],(z,y)=>sidePoint(side,y,z,offset),.016);
  if(side>0){
    const ix=sheet.geometry.index.array;
    for(let i=0;i<ix.length;i+=3)[ix[i+1],ix[i+2]]=[ix[i+2],ix[i+1]];
    sheet.geometry.computeVertexNormals();
  }
  sheet.name=name;
}

export function civicCornerLights(g,m,side,sidePoint,front,tail){
  const film=(material,name,points,d)=>sideCover(g,side,sidePoint,material,name,points,d);
  // A single wraparound red leg follows the kink of the quarter stamping.
  film(m.black,'quarter-pocket',[[tail,.849],[-2.158,.876],[-1.920,.886],[-1.970,.847],
    [-2.190,.698],[tail,.661]],.002);
  const ruby=[[tail,.843],[-2.150,.870],[-1.940,.882],[-1.982,.850],[-2.204,.709],[tail,.672]];
  film(m.redPaint,'quarter-ruby',ruby,.004);
  film(m.red,'quarter-upper-guide',[[tail,.835],[-2.138,.861],[-1.979,.869],[-2.063,.854],[-2.150,.846],[tail,.816]],.007);
  film(m.redLens||m.lens,'quarter-lens',ruby,.010);
  // One wrap from the front aperture to the fender. The guide turns
  // across the top of the amber prism. Both ends of the lens share this
  // curved surface, avoiding the hard joint between perpendicular planes.
  const stations=[
    // distance along wrap, half width, forward position, bottom, top
    [0,.758,front+.003,.688,.778],[.048,.805,front+.007,.690,.781],
    [.084,.842,front+.009,.693,.783],[.106,.867,front+.007,.697,.784],
    [.121,.882,front-.003,.701,.785],[.144,.885,front-.035,.708,.786],
    [.231,.882,front-.124,.733,.788],[.314,.881,front-.207,.760,.790],
    [.379,.879,front-.272,.782,.788]
  ];
  const point=(p,v,d)=>{
    if(p<0)return [side*(.758+p),.7645+.088*p+.09*(v-.85),front+.003+d];
    const mix=k=>station(stations,p,k);
    const a=station(stations,p+.0001,1)-station(stations,p-.0001,1);
    const b=station(stations,p-.0001,2)-station(stations,p+.0001,2);
    const r=Math.hypot(a,b),y=lerp(mix(3),mix(4),v);
    const setback=.005*T.MathUtils.smoothstep(y,.736,.79)*T.MathUtils.smoothstep(p,.116,.177);
    return [side*(mix(1)+d*b/r-setback),y,mix(2)+d*a/r];
  };
  const layer=(mtrl,name,nx,ny,sample,flip=side<0)=>{
    const o=surface(g,mtrl,nx,ny,sample,flip);
    o.name='civic-corner-'+name;
    // The radius is already formed here. The full panel draw still
    // carries these parts with the fender, including its final depth.
    o.userData.formedSportLamp=true;
  };
  const wrap=u=>.379*u;
  layer(m.black,'pocket',72,12,(u,v)=>point(wrap(u),v,.0007));
  for(const k of [0,1]){
    layer(m.black,'wall',72,3,(u,v)=>point(wrap(u),k,lerp(-.017,.008,v)),(k===1)===(side>0));
  }
  layer(m.black,'outer-return',4,10,(u,v)=>point(.379,v,lerp(-.017,.008,u)),side>0);
  const amber=(u,v,d)=>{
    const p=lerp(.043+.020*v,.180+.148*v,u);
    return point(p,lerp(.126+.036*u,.696-.028*u,v),d);
  };
  layer(m.civicRetroreflector,'amber',72,9,(u,v)=>amber(u,v,.003));
  // Small diamond-cut facets, grouped into one draw for each reflector.
  layer(m.civicPrism,'prisms',136,24,(u,v)=>{
    const a=Math.cos(Math.PI*34*u)*Math.cos(Math.PI*6*v);
    return amber(.018+.964*u,.056+.888*v,.0036+.00045*a);
  });
  layer(m.dark,'spine',8,4,(u,v)=>point(.049*u+.018*v,.084+.782*v,.0025));
  layer(m.chrome,'blade-liner',64,6,(u,v)=>point(-.306+.650*u,.756+.187*v,.004));
  layer(m.white,'brow',112,4,(u,v)=>point(-.304+.625*u,.799+.102*v,.0056));
  layer(m.white,'blade',6,16,(u,v)=>point(.020+.018*v+.010*u,.066+.799*v,.0055));
  layer(m.lens,'glass',72,16,(u,v)=>{
    const d=.008+.004*Math.sin(Math.PI*v);
    return point(wrap(u),v,d);
  });
}

// Three stepped reflector wells behind one clear screen. The centre
// chamber has a deep dark surround, the outer pair a bright rolled lip.
// Slit the tool at its optical steps to preserve the specular edges.
export function sportHeadlamps(g,m,side,front){
  const point=(x,y,d)=>[side*x,y,front+d];
  const unit=(mat,name,nx,ny,map)=>{
    const part=surface(g,mat,nx,ny,map,side<0);
    part.name='civic-'+name;
    return part;
  };
  const wells=[
    {x:.495,y:.704,w:.085,h:.039,lean:-.39},
    {x:.596,y:.712,w:.092,h:.043,lean:.15,centre:true},
    {x:.705,y:.720,w:.100,h:.043,lean:.34}
  ];
  for(const {x,y,w,h,lean,centre} of wells){
    const map=(a,b,d)=>point(x+a+b*lean,y+b+a*.065,d);
    const edge=(shrink,depth)=>roundRect(0,0,w*shrink,h*shrink,.008*shrink,7)
      .map(([a,b])=>map(a,b,depth));
    loft(g,m.black,'civic-reflector-wall',[edge(1,-.032),edge(1,-.003),edge(.93,-.002),
      edge(.918,-.005),edge(.855,-.023)],side<0);
    loft(g,centre?m.glossBlack:m.chrome,centre?'civic-centre-surround':'civic-bright-lip',[
      edge(.98,-.0022),edge(.963,-.0004),edge(.93,-.0006),edge(.912,-.003)
    ],side<0);
    // Each half contains fluted upper and lower reflectors in a common
    // well. The steps meet at their edges with different surface normals.
    for(const half of [-1,1]){
      for(let shelf=0;shelf<4;++shelf){
        unit(centre?m.chrome:m.headlampReflector,'split-reflector-facet',16,4,(u,v)=>{
          const b=(shelf+v)/2-1;
          const a=2*u-1;
          const reach=1-.10*Math.pow(b,6);
          const dx=w*.222*(half+a*reach);
          const curve=.0092*a*a+.005*b*b;
          const flute=.00058*(1-Math.cos(8*Math.PI*u))*(1-b*b);
          const glint=.0012*Math.sin(v*Math.PI)*(shelf%2?-1:1);
          return map(dx,h*.434*b,-.028+curve+flute+glint);
        });
      }
    }
    const stop=(mat,name,width,height,r,d)=>relief(g,mat,'civic-'+name,map,
      roundRect(0,0,width,height,r,4),d-.0025,d,.088,side<0);
    stop(m.dark,'cutoff',w*.53,.009,.0025,-.0148);
    stop(centre?m.dark:m.headlampCore,centre?'middle-shield':'low-emitter',w*.296,.0054,.0014,-.0128);
  }
  // Diagonal inner vanes turn towards the grille. A shallow ribbed shelf
  // continues underneath the dark end of the outer chamber.
  for(let i=0;i<4;i++){
    unit(m.satinMetal,'guide-vane',4,8,(u,v)=>point(.423+.0091*i+.006*u-.018*v,
      .689-.003*i+(.011+i*.0061)*v,-.003+.008*u+.003*Math.sin(v*Math.PI)));
  }
  for(let i=0;i<5;i++){
    unit(m.dark,'lower-blind',16,3,(u,v)=>point(.652+u*.103,
      .688+.005*u+.002*v+i*(.0008+.0018*u),-.004+.004*Math.sin(v*Math.PI*.78)));
  }
  // Follow the pointed nose and return into the existing corner glass.
  // These offsets maintain the air gap over the running-light blade.
  const seal=[[.400,.690,.694],[.415,.683,.709],[.450,.667,.745],[.465,.667,.756],
    [.700,.685,.773],[.743,.688,.776],[.758,.688,.778]];
  const cover=unit(m.lens,'sport-headlamp-cover',88,16,(u,v)=>{
    const x=lerp(.400,.758,u);
    const y=lerp(station(seal,x,1),station(seal,x,2),v);
    const d=.011+.007*(1-u)+.004*Math.sin(Math.PI*v);
    return point(x,y,d);
  });
  // The blade and wrap already carry the hood radius. Give the adjoining
  // window the same final draw so the brow stays inside the outer skin.
  cover.userData.formedSportLamp=true;
}

export function civicTailLights(g,m,side,tail,rearPatch,rearApertures,rearReveal,sidePoint){
  const lamp=points=>roundedOutline(points.map(([x,y])=>[side*x,y,tail]),.006,6);
  const outer=lamp([[.601,.857],[.790,.861],[.853,.844],[.859,.829],[.841,.683],
    [.803,.662],[.527,.664]]);
  const inner=lamp([[.318,.802],[.353,.833],[.431,.846],[.589,.856],
    [.516,.666],[.453,.691],[.378,.739],[.305,.773]]);
  const field=lamp([[.596,.795],[.784,.803],[.778,.678],[.550,.681]]);
  const reverse=lamp([[.376,.781],[.557,.792],[.521,.682],[.469,.705]]);
  for(const [rim,clear] of [[outer,field],[inner,reverse]]){
    rearApertures.push(rim.map(([x,y])=>[x,y]));
    rearReveal(rim);
    rearPatch(m.redPaint,rim,[clear],.002);
    rearPatch(m.dark,clear,[],-.020);
    rearPatch(m.redLens||m.lens,rim,[clear],.011);
    rearPatch(m.lens,rim,[],.016);
  }
  // An angled cut separates the boot from the fender. The clear chambers
  // have stepped, divided reflectors under a continuous red upper guide.
  const band=(points,mat,d)=>rearPatch(mat,lamp(points),[],d);
  band([[.326,.801],[.363,.821],[.438,.831],[.580,.840],[.572,.817],[.420,.808]],m.red,.007);
  band([[.602,.840],[.785,.844],[.844,.829],[.813,.683],[.790,.679],[.805,.807],[.778,.822],[.594,.818]],m.red,.007);
  const chrome=m.satinMetal||m.chrome;
  for(const [k,x0,x1] of [[0,.393,.553],[1,.553,.775]]){
    for(let j=0;j<3;j++){
      const where=(u,v,d)=>{
        const s=(j+v*.917)/3;
        const x=k?lerp(x0+.046*s,x1,u):lerp(lerp(.478,x0,s),x1-.042*(1-s),u);
        const bottom=k?.686:.709-.020*u,top=k?.790+.008*u:.774+.011*u;
        return [side*x,lerp(bottom,top,s),tail+.010-d];
      };
      moldedOptic(g,j===0?m.grille:chrome,'civic-stepped-reflector',where,
        {cells:k?21:13,rows:3,relief:.0027});
    }
  }
  const map=(x,y,d)=>[side*x,y,tail-d];
  for(const [mat,x,y,rad] of [[m.civicIndicatorBulb,.710,.748,.014],[m.reverse,.492,.749,.016]]){
    turned(g,chrome,'sport-reflector-bowl',map,x,y,[[.037,-.013],[.034,.001],[.031,.003],[.027,.001],[.016,-.006]],
      {n:40,aspect:.85,flip:side>0});
    relief(g,m.dark,'sport-bulb-seat',map,oval(x,y,.020,.017,28),-.013,-.004,.03,side>0);
    moldedOptic(g,mat,'civic-inset-optic',opticFace([side*x,y,tail+.001],rad*1.6,rad*1.4,.006,.003),
      {cells:8,rows:6,relief:.0008});
  }
  const join=(mat,offset,low,high)=>{
    surface(g,mat,6,28,(u,v)=>{
      const y=lerp(low,high,v),x=.840+.015*v;
      const p=sidePoint(side,y,tail,offset*.63);
      return [lerp(side*x,p[0],u),y,lerp(tail-offset,p[2],u)];
    },side>0);
  };
  join(m.redPaint,.004,.679,.839);
  join(m.redLens||m.lens,.014,.679,.839);
}

export function civicFinishers(g,m,tail,rearFacePoint){
  // Continuous valance with a real upturned recess around the passenger
  // side rolled finisher. Both walls of the pipe remain visible from below.
  const low=x=>.264+.025*Math.pow(Math.abs(x)/.831,3);
  const high=x=>.317+.018*Math.pow(Math.abs(x)/.831,2)
    +.043*Math.exp(-Math.pow((x+.612)/.073,4));
  const throat=x=>Math.sqrt(Math.max(0,.057**2-(x+.612)**2));
  const rim=x=>throat(x)>.001?.294+throat(x):low(x);
  surface(g,m.black,184,10,(u,v)=>{
    const x=lerp(-.82,.82,u),y=lerp(rim(x),high(x),v);
    return [x,y,tail-.012-.022*Math.sin(v*2.46)];
  },true);
  surface(g,m.dark,118,6,(u,v)=>{
    const x=lerp(-.82,.82,u);
    return [x,rim(x)+.052*v*v,tail-.012+.108*v];
  });
  const assemblyStart=g.children.length;
  const face=(u,v,d)=>[-.612-u,.294+v,tail-d];
  turned(g,m.chrome,'sport-rolled-tip',face,0,0,
    [[.041,-.135],[.041,-.067],[.050,-.040],[.050,.048],[.049,.055],[.047,.057],[.044,.056],[.043,.052],[.043,.027]],{n:64});
  turned(g,m.dark,'sport-inner-tip',face,0,0,[[.043,.027],[.041,.009],[.038,.003],[.036,.001]]);
  relief(g,m.black,'sport-exhaust-throat',face,oval(0,0,.038),-.012,.003,.04);
  combustionParts(g,assemblyStart);
  const mount=(u,y,d)=>{
    const [x,,z]=rearFacePoint(-u,y);
    return [x,y,z-d];
  };
  for(const s of [-1,1]){
    const center=s*.659;
    const patch=(mat,name,h,w,d)=>relief(g,mat,name,(u,v,t)=>mount(u+center,v+.475-s*u*.041,t),
      roundRect(0,0,w,h,h*.41),d-.003,d,.12);
    patch(m.dark,'sport-bumper-pocket',.037,.256,.0045);
    patch(m.redPaint,'sport-passive-reflector',.027,.242,.008);
    moldedOptic(g,m.redLens||m.lens,'sport-return-prisms',(u,v,t)=>{
      const dx=(u-.5)*.215;
      return mount(center+dx,.475-s*dx*.041+(v-.5)*.024,.0084+t);
    },{cells:35,rows:3,relief:.0013});
  }
  for(const x of [-.112,.112]){
    const lamp=(a,b,d)=>[x+a,.727+b,tail+.042-d];
    relief(g,m.black,'sport-number-light',lamp,roundRect(0,0,.060,.013,.005),-.010,.004,.16);
    relief(g,m.badge,'sport-number-lens',lamp,roundRect(0,0,.046,.007,.002),.0035,.005,.14);
  }
  inscription(g,m.dark,'model-plate',(u,v,d)=>[-u,.650+v,tail+.0387-d],
    'CIVIC',.219,.033,{depth:.0012,bevel:.00018,slant:.22,gap:.36});
  for(const x of [-.088,.088])relief(g,m.chrome,'sport-plate-screw',
    (a,b,d)=>[x-a,.686+b,tail+.039-d],oval(0,0,.0048,.0048,12),-.001,.003,.21);
  const seat=(u,v,d)=>[-u,.830+v,tail-.003-d];
  relief(g,m.black,'honda-trunk-seat',seat,roundRect(0,0,.102,.079,.018),-.010,.001,.04);
  hondaMark(g,m.chrome,(x,y,d)=>seat(x,y,d+.002),.107);
}


// 76620-T20-A01 / 76630-T20-A01. Project the blade onto the actual
// windscreen triangles, then sweep each rubber and spring-steel profile
// in its own tangent frame. The wipe lengths include the glass crown.
export function civicWipers(g,m,windscreen){
  const glass=new T.Mesh(windscreen.geometry,windscreen.material);
  const up=new T.Vector3(0,.87,.49).normalize(),down=new T.Vector3(0,-1,0);
  const sample=(x,z)=>{
    const hit=new T.Raycaster(new T.Vector3(x,1.5,z),down,0,1).intersectObject(glass,false)[0];
    if(!hit)throw Error('Civic wiper misses windscreen at '+x+', '+z);
    return hit.point;
  };
  const base=(x,z)=>[x,.972-.014*(x/.75)**2,z];
  for(const [length,cx,cz,slope,pivot] of [
    [.600,.354,1.015,-.175,.564],[.475,-.316,1.034,.089,-.094]
  ]){
    const points=half=>Array.from({length:41},(_,j)=>{
      const dx=(j/20-1)*half;
      return sample(cx+dx,cz+slope*dx-.027*dx*dx);
    });
    let half=length*.5,path;
    for(let k=0;k<3;k++){
      path=points(half);
      let total=0;
      for(let i=1;i<path.length;i++)total+=path[i].distanceTo(path[i-1]);
      half*=length/total;
    }
    const at=(i,v,d)=>{
      const tangent=path[Math.min(i+1,40)].clone().sub(path[Math.max(i-1,0)]).normalize();
      const cross=new T.Vector3().crossVectors(up,tangent).normalize();
      const normal=new T.Vector3().crossVectors(tangent,cross);
      return path[i].clone().addScaledVector(cross,v).addScaledVector(normal,d).toArray();
    };
    const rubber=[[-.001,-.0004],[.001,-.0004],[.002,.004],[.005,.0055],[.005,.007],
      [-.005,.007],[-.005,.0055],[-.002,.004]];
    loft(g,m.rubber,'civic-wiper-edge',path.map((_,i)=>rubber.map(([v,d])=>at(i,v,d))));
    const strip=roundRect(0,.010,.016,.007,.002,2);
    loft(g,m.black,'civic-wiper-spine',path.map((_,i)=>strip.map(([v,d])=>
      at(i,v,d+.003*Math.sin(Math.PI*i/40)**2))));
    for(const i of [0,40]){
      const cap=box(g,m.black,at(i,0,.009),[.009,.012,.017],.003);
      cap.rotation.x=.514;
    }
    const joint=at(20,0,.018),boss=box(g,m.black,joint,[.052,.019,.022],.004);
    boss.rotation.x=.514;
    const root=base(pivot,1.098),pin=sample(pivot,1.067).addScaledVector(up,.018);
    const neck=pin.clone().lerp(new T.Vector3(...joint),.287).addScaledVector(up,.012);
    rod(g,m.black,root,pin.toArray(),.013,16);
    rod(g,m.dark,pin.toArray(),neck.toArray(),.008,12);
    rod(g,m.black,neck.toArray(),joint,.005,10);
    rod(g,m.satinMetal,pin.toArray(),pin.clone().addScaledVector(up,.003).toArray(),.006,6);
  }
  surface(g,m.black,56,8,(u,v)=>{
    const x=(2*u-1)*.749;
    const z=lerp(1.063,1.114-.028*(x/.749)**2,v);
    return base(x,z);
  },true).name='civic-screen-drain';
}

export function civicDoorMirror(g,m,side){
  // A short closed plinth under a two-piece gloss-black mirror pod. The
  // optical face leans towards the driver and sits inside a turned lip.
  const base=(u,v,d)=>[side*(.827+d),.965+v,.781-side*u];
  relief(g,m.black,'sport-door-gasket',base,roundRect(0,0,.139,.061,.024),-.043,.048,.17);
  const plinth=[[.843,.974,.776,.067,.029],[.873,.981,.777,.061,.024],[.901,.993,.772,.048,.021],
    [.918,1.018,.764,.043,.020],[.920,1.041,.762,.045,.024]];
  loft(g,m.black,'sport-mirror-support',plinth.map(([x,y,z,a,b])=>oval(0,0,a,b,32)
    .map(([u,v])=>[side*x+v,y,z+u])));
  const skin=(u,v,d)=>[side*.941-u+side*d*.195,1.053+v-u*side*.089,.753-d-side*u*.195];
  const shell=roundRect(0,0,.221,.110,.044,10);
  const ring=(sx,sy,d)=>shell.map(([x,y])=>skin(x*sx,y*sy+(d<0?.003:0),d));
  relief(g,m.black,'sport-mirror-end',skin,scaleLoop(shell,0,0,.045),-.111,-.103,.15);
  loft(g,m.black,'sport-mirror-lower-shell',[ring(.03,.04,-.110),ring(.53,.52,-.092),
    ring(.82,.87,-.060),ring(.965,.975,-.024),ring(.970,.992,-.014)]);
  loft(g,m.glossBlack||m.black,'sport-mirror-shell',[ring(.966,.98,-.014),ring(.99,1,-.011),
    ring(1,1,.013),ring(.994,.992,.026),ring(.965,.945,.031),ring(.940,.882,.032)]);
  loft(g,m.black,'sport-mirror-return',[ring(.940,.882,.032),ring(.916,.826,.031),ring(.900,.805,.018)]);
  relief(g,silver(side),'sport-mirror-face',skin,scaleLoop(shell,0,0,.906,.809),.015,.021,.025);
}
