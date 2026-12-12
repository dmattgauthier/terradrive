// Original 1998 JDM 22B STI. Published anchors: STI heritage spec; photo-fitted panels.
import {combustionParts} from './combustion-parts.mjs';
import {silver} from './driving-mirrors.mjs';
import {box} from './cabin-fitting.mjs';
import {T,mesh,surface,mappedPolygon,line,lerp,station,roundedContour,panelReturn,G,newReferenceView,finishMaterial,rod,cylinder,ring,label,pane,refineReferenceWheel} from './reference-vehicle-kit.mjs';
import {diamondMesh} from './formed-grilles.mjs';
import {loft,roundRect,relief,turned} from './formed-trim.mjs';
import {inscription} from './casting.mjs';
import {stiDashboard,stiBuckets} from './gc8-interior.mjs';
import {forgedBBS} from './rg334.mjs';
import {moldedOptic,opticFace} from './vehicle-optics.mjs';
export const SUBARU_22B_SPEC={id:'subaru-22b-sti',name:'Subaru Impreza 22B STI',brand:'Subaru',year:1998,trim:'2.2 turbo boxer / 5-speed / DCCD AWD',bodyStyle:'subaru22b',color:'#075da8',powertrain:'combustion',fuelCapacityGallons:60/3.785411784,powerHP:206000/745.699872,torqueNm:363,torqueLbFt:363/1.3558179483,mass:1270,curbMass:1270,length:4.365,width:1.770,height:1.390,wheelbase:2.520,track:1.49,trackFront:1.48,trackRear:1.50,frontWeightFraction:.58,cgHeight:.50,clearance:.14,tireSize:'235/40R17',tireRadius:.3099,tireWidth:.235,rearTireWidth:.235,tireType:'road-performance',rimDiameterInches:17,stockPSI:32,stockPSIFront:32,stockPSIRear:30,transmissionType:'manual',transmissionName:'5-speed close-ratio manual (automatic shifting in simulator)',gears:[3.083,2.062,1.545,1.151,.825],reverseRatio:3.416,finalDrive:4.444,lowRatio:1,defaultMode:'AWD',driveModes:['AWD'],frontTorqueFraction:.35,dragCoefficient:.36,features:{frontLocker:false,rearLocker:false,centerLocker:true,swayDisconnect:false,tractionControl:false,abs:false,hillDescent:false},engine:{idleRPM:850,redlineRPM:7900,peakTorqueRPM:3200,peakPowerRPM:6000,curve:[[850,90],[1800,190],[2800,350],[3200,363],[5200,350],[6000,327.86],[7200,252],[7900,205]],curveStatus:'Estimated interpolation through manufacturer output peaks'},droopTravel:0,suspension:{strokeFromUnloaded:true,travel:.18,restLength:.30,springRate:29000,damping:3200,antiRoll:16000,frontType:'independent inverted MacPherson struts',rearType:'independent MacPherson struts',parameterStatus:'Estimated 180 mm unloaded-to-stop stroke. Static spring deflection sets rebound with no free droop. Rates, damping and stroke are estimates.'},notes:['Original two-door 1998 JDM 22B, distinct from later WRX STI sedans. Driver-adjustable centre coupling is simplified as a centre-lock control.','Factory dimensions, 17-inch BBS wheel/tire designation, rated output and curb mass. Panel coordinates, CG, pressure, torque interpolation and suspension coefficients are photo/simulation estimates.'],sources:['https://www.subaru.co.jp/news/archives/98_1_3/3_16_1.html','https://www.sti.jp/brand/heritage/1998/impreza-22b/','https://collectingcars.com/for-sale/1998-subaru-impreza-sti-22b-5']};
const frontZ=2.1825;
const rearZ=-frontZ;
const frontAxle=1.26;
const rearAxle=-frontAxle;
const archRadius=.361;
const frontArchRadius=.373;
const innerWheelhouse=.390,rearTub=.590;
const shoulderRadius=.053;
const frontGlass={baseZ:.895,baseY:.895,roofZ:.17};
const rearGlass={baseZ:-1.462,baseY:.952,roofZ:-.745};
const bonnetStart=.957;
const deckEnd=-1.510;

export const SUBARU_22B_LANDMARKS={
  length:4.365,width:1.77,height:1.39,wheelbase:2.52,
  axles:[rearAxle,frontAxle],archRadius,roofFrontZ:frontGlass.roofZ,
  roofRearZ:rearGlass.roofZ,cowlZ:frontGlass.baseZ,frontZ,rearZ
};

const gauss=(x,center,width)=>Math.exp(-(((x-center)/width)**2));
const blend=(a,b,t)=>a.map((value,axis)=>lerp(value,b[axis],t));
const oval=(cx,cy,rx,ry=rx,steps=40)=>Array.from({length:steps},(_,i)=>{
  const a=i*Math.PI*2/steps;
  return [cx+rx*Math.cos(a),cy+ry*Math.sin(a)];
});
const inset=(outline,scale)=>{
  const center=outline.reduce((sum,p)=>sum.map((v,i)=>v+p[i]/outline.length),[0,0]);
  return outline.map(p=>blend(center,p,scale));
};

// Side elevation from the stock gallery, scaled to Subaru's 2520 mm wheelbase.
// The hood falls to the grille, and the deck remains above the front fenders.
const beltStations=[
  [rearZ,.893],[-1.94,.938],[-1.47,.965],[-.90,.943],[-.30,.920],
  [.45,.903],[.89,.898],[1.30,.829],[1.72,.749],[2.01,.682],[frontZ,.665]
];
// The molded skirts sit low between the axles. The bumper rolls up behind
// the rear wheel and the front lip turns back toward the intake.
const sillStations=[[rearZ,.225],[-1.91,.204],[-1.60,.193],[-1.30,.160],[-.83,.142],
  [.82,.143],[1.73,.147],[frontZ,.154]];
const frontReturns=[
  [.153,.075],[.184,.010],[.223,.006],[.269,.045],[.328,.069],[.430,.049],
  [.499,0],[.532,.007],[.550,.028],[.562,.018],[.650,.039],[.710,.084]
];
const rearReturns=[
  [.18,.142],[.236,.067],[.275,.042],[.36,.021],[.49,0],[.55,.014],
  [.582,.042],[.609,.033],[.69,.034],[.81,.050],[.93,.087]
];
const belt=z=>station(beltStations,z,1);
const sill=z=>station(sillStations,z,1);
const sideTop=z=>belt(z)-shoulderRadius;

function endSetback(x,y,front) {
  const corner=Math.abs(x)/.885;
  const sweep=(front?.174:.146)*corner**3.4+.021*corner**8;
  return sweep+station(front?frontReturns:rearReturns,y,1);
}

function contourEnd([x,y,z]) {
  const strength=T.MathUtils.smoothstep(Math.abs(z),1.69,frontZ);
  return [x,y,z-Math.sign(z)*endSetback(x,y,z>0)*strength];
}

function halfWidth(z,y) {
  const frontFlare=gauss(z,1.29,.408);
  const rearFlare=gauss(z,-1.30,.472);
  const section=T.MathUtils.clamp((y-sill(z))/(sideTop(z)-sill(z)),0,1);
  const door=T.MathUtils.smoothstep(z,-1.04,-.68)*(1-T.MathUtils.smoothstep(z,.72,1.10));
  const blisterHeight=.585+.034*rearFlare;
  const fullness=.66+.34*gauss(y,blisterHeight,.138);
  const pressing=.012*Math.sin(Math.PI*section)-.037*(1-section)**2;
  const crease=-door*.007*gauss(y,.535,.017)-door*.014*gauss(y,.382,.081);
  // A broad blister runs over the rear tire. Its rolled outside edge
  // stays outboard as the tread rises inside the wheelhouse.
  const delta=Math.abs(z-rearAxle);
  const bulge=(1-T.MathUtils.smoothstep(delta,.307,.551))*T.MathUtils.smoothstep(y,.21,.365)*
    (1-T.MathUtils.smoothstep(y,.687,.847));
  const flank=Math.min(.881,.803+.083*frontFlare*fullness+.093*rearFlare*fullness+
    .020*gauss(Math.abs(z),2.05,.34)+pressing+crease);
  // Convex returns bring the side into the end sheet at a shallow angle.
  // Keep the fender shoulder full above the horizontal bumper part line.
  const end=T.MathUtils.smoothstep(Math.abs(z),1.66,2.06);
  const shoulder=end*(.016+.010*gauss(y,z>0?.506:.511,.063))-
    .014*T.MathUtils.smoothstep(Math.abs(z),2.084,frontZ);
  return lerp(flank+shoulder,.8815-.0022*(delta/.318)**2,bulge);
}

const sidePoint=(side,z,y,lift=0)=>contourEnd([side*(halfWidth(z,y)+lift),y,z]);

function shoulderPoint(side,z,t=0) {
  const angle=t*Math.PI/2;
  return contourEnd([
    side*(halfWidth(z,sideTop(z))-shoulderRadius+shoulderRadius*Math.sin(angle)),
    sideTop(z)+shoulderRadius*Math.cos(angle),
    z
  ]);
}

function bonnetHeight(x,z) {
  const t=(z-bonnetStart)/(frontZ-bonnetStart);
  const width=halfWidth(z,sideTop(z))-shoulderRadius;
  return belt(z)+.011+.025*(1-(x/width)**2)+.009*gauss(Math.abs(x),.44,.13)*Math.sin(t*Math.PI);
}

function deckHeight(x,z) {
  const width=halfWidth(z,sideTop(z))-shoulderRadius;
  return belt(z)+.011+.022*(1-(x/width)**2);
}

const bonnet=(u,t)=>{
  const z=lerp(bonnetStart,frontZ,t);
  const x=(2*u-1)*(halfWidth(z,sideTop(z))-shoulderRadius);
  return contourEnd([x,bonnetHeight(x,z),z]);
};
const deck=(u,t)=>{
  const z=lerp(rearZ,deckEnd,t);
  const x=(2*u-1)*(halfWidth(z,sideTop(z))-shoulderRadius);
  return contourEnd([x,deckHeight(x,z),z]);
};

function roofPoint(u,t) {
  const edge=2*u-1;
  const crown=1-edge**2;
  const z=lerp(rearGlass.roofZ,frontGlass.roofZ,t);
  const width=.568+.020*Math.sin(t*Math.PI)+.006*(1-t);
  return [
    edge*width,
    1.354+.036*crown-.035*(2*t-1)**4,
    z+crown*lerp(.015,-.018,t)
  ];
}

const cabinBase=z=>lerp(rearGlass.baseY,frontGlass.baseY,
  T.MathUtils.clamp((z-rearGlass.baseZ)/(frontGlass.baseZ-rearGlass.baseZ),0,1));
const baseGlassWidth=z=>lerp(.745,.731,(z-rearGlass.baseZ)/(frontGlass.baseZ-rearGlass.baseZ));

function sideCabin(side,z,y) {
  const t=T.MathUtils.clamp((z-rearGlass.roofZ)/(frontGlass.roofZ-rearGlass.roofZ),0,1);
  const [topWidth,topY,topZ]=roofPoint(1,t);
  const slope=(baseGlassWidth(topZ)-topWidth)/(topY-cabinBase(topZ));
  return [side*(baseGlassWidth(z)-(y-cabinBase(z))*slope),y,z];
}

function screenPoint(front,u,t) {
  const section=front?frontGlass:rearGlass;
  const edgeRoof=roofPoint(1,front?1:0);
  const top=roofPoint((u+1)/2,front?1:0);
  const camber=1-u*u;
  const y=lerp(section.baseY,edgeRoof[1],t)+(front?.0115:.020)*Math.sin(t*Math.PI);
  const z=lerp(section.baseZ,edgeRoof[2],t);
  const x=sideCabin(1,z,y)[0];
  return [
    x*u,
    y+(top[1]-edgeRoof[1])*t+.013*camber*(1-t),
    z+(top[2]-edgeRoof[2])*t+(front?.039:-.030)*camber*(1-t)
  ];
}

function addSidePanels(g,m,spec,side) {
  const archRun=axle=>axle===frontAxle?frontArchRadius:archRadius;
  const arch=(axle,u,lip=0)=>{
    const angle=u*Math.PI;
    const end=Math.cos(angle);
    // Span the wheel with a low visible lip. The return behind the lip
    // goes up into a deeper tub to make room for compression.
    const rise=axle===frontAxle?.377:.350;
    return [axle-(archRun(axle)+lip)*end,
      spec.tireRadius+(rise+lip)*Math.sin(angle)];
  };
  const flat=(a,b,u)=>{
    const z=lerp(a,b,u);
    return [z,sill(z)];
  };
  const spans=[
    [rearZ,rearAxle-archRadius,null,40],
    [0,0,rearAxle,72],
    [rearAxle+archRadius,frontAxle-frontArchRadius,null,86],
    [0,0,frontAxle,72],
    [frontAxle+frontArchRadius,frontZ,null,40]
  ];
  for(const [a,b,axle,segments] of spans) {
    surface(g,m.paint,segments,20,(u,t)=>{
      const [z,low]=axle===null?flat(a,b,u):arch(axle,u);
      return sidePoint(side,z,lerp(low,sideTop(z),t));
    },side>0).name='22b-continuous-widebody-quarter';
  }
  surface(g,m.paint,210,10,(u,t)=>shoulderPoint(side,lerp(rearZ,frontZ,u),t),side<0)
    .name='22b-rounded-quarter-shoulder-'+side;
  for(const axle of [rearAxle,frontAxle]) {
    surface(g,m.paint,72,5,(u,t)=>{
      const [z,y]=arch(axle,lerp(1+.09/Math.PI,-.09/Math.PI,u),lerp(0,.015,t));
      return sidePoint(side,z,y,.0038*Math.sin(t*Math.PI)+.0007);
    },side<0).name='22b-rolled-open-arch';
    const innerWheelhouseX=side*(axle===rearAxle?rearTub:innerWheelhouse);
    const inside=(u,t)=>{
      const [z,y]=arch(axle,u);
      const cornerMass=.5*spec.mass*(axle===frontAxle?spec.frontWeightFraction:1-spec.frontWeightFraction);
      const bump=spec.suspension.travel-9.81*cornerMass/spec.suspension.springRate;
      const shoulder=spec.tireRadius+bump+.349*Math.sin(Math.PI*u);
      const p=sidePoint(side,z,y);
      const height=Math.max(y,shoulder);
      const recessedX=side*(Math.min(Math.abs(p[0]),halfWidth(z,height))-.0026);
      return blend([recessedX,height,z],[innerWheelhouseX,height,z],t);
    };
    surface(g,m.dark,72,7,(u,t)=>{
      const [z,y]=arch(axle,u);
      const p=blend(sidePoint(side,z,y),inside(u,0),t);
      p[0]=side*Math.min(Math.abs(p[0]),halfWidth(z,p[1])-.0026*t);
      return p;
    },side<0).name='22b-arch-lip-return';
    // Both cross-sections are straight rulings. Keep all 73 stations around the arch.
    surface(g,m.dark,72,1,inside,side<0).name='22b-wheelhouse-return';
    surface(g,m.dark,72,1,(u,t)=>{
      const [,y,z]=inside(u,1);
      return [innerWheelhouseX,lerp(sill(z),y,t),z];
    },side>0).name='22b-wheelhouse-inner-wall';
    for(const u of [0,1]){
      const [z]=arch(axle,u),y=inside(u,0)[1];
      surface(g,m.dark,6,6,(v,t)=>{
        const h=lerp(sill(z),y,v);
        return blend(sidePoint(side,z,h),[innerWheelhouseX,h,z],t);
      },(side>0)!==!!u).name='22b-wheelhouse-hem';
    }
  }
  // Rounded sills follow the lower press line to the edge of each well.
  const from=rearAxle+archRadius,to=frontAxle-frontArchRadius;
  surface(g,m.paint,68,12,(u,t)=>{
    const z=lerp(from,to,u);
    const y=sill(z)+.112*t-.014*Math.sin(t*Math.PI);
    const roll=.008+.022*Math.sin(t*Math.PI)**.63+.010*gauss(t,.71,.22);
    return sidePoint(side,z,y,roll*(1-.39*(2*u-1)**10));
  },side>0).name='22b-molded-side-skirt';
  const flank=(u,v,d)=>sidePoint(side,-side*u,v,d);
  const part=(z,y)=>(u,v,d)=>flank(-side*z+u,v+y,d);
  const lineOnPanel=(name,path,r=.00138,depth=.001)=>{
    const points=[];
    for(let i=0;i<path.length-1;i++){
      const a=path[i],b=path[i+1],n=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/.027);
      for(let j=0;j<n;j++)points.push(sidePoint(side,...blend(a,b,j/n),depth));
    }
    points.push(sidePoint(side,...path.at(-1),depth));
    line(g,m.glossBlack,points,r).name=name;
  };
  // The bumper cuts meet the ends of their respective wheel openings.
  lineOnPanel('22b-bumper-join',[[frontZ,.550],[1.566,.550]],.00186,.0012);
  const door=roundedContour([[-.477,.890],[-.514,.761],[-.507,.337],[-.474,.266],
    [-.433,.249],[.735,.248],[.792,.294],[.819,.613],[.789,.781],[.742,.873]],.046,5);
  lineOnPanel('22b-long-door-reveal',[...door,door[0]]);
  // Three breaks in the rubbing strip, at the shut lines and front wing.
  for(const [a,b,n] of [[from+.025,-.514,24],[-.507,.806,64],[.813,to-.016,10]]){
    surface(g,m.paint,n,7,(u,t)=>{
      const z=lerp(a,b,u);
      const y=.537-.010*z;
      const end=Math.min(z-from-.025,to-.016-z);
      const ease=.20+.80*T.MathUtils.smoothstep(end,0,.027);
      return sidePoint(side,z,y+(t-.5)*.026*ease,.0004+.009*ease*Math.sin(Math.PI*t)**.6);
    },side>0).name='22b-body-side-molding';
  }
  // Painted pull above the recess. The key cylinder faces the rear of the car.
  const handle=part(-.333,.748);
  const outline=roundRect(0,0,.181,.066,.030,4);
  const pull=roundRect(-side*.014,.012,.120,.025,.010,3);
  relief(g,m.glossBlack,'22b-handle-seal',handle,outline,-.002,.003,.035);
  turned(g,m.paint,'22b-handle-cup',handle,0,0,[[.091,.001],[.087,.007],[.078,.010],[.066,.007],[.054,.004]],
    {aspect:.36,n:48});
  relief(g,m.glossBlack,'22b-grip-pocket',handle,roundRect(-side*.011,-.004,.121,.039,.016),.002,.007,.047);
  relief(g,m.paint,'22b-painted-paddle',handle,pull,.006,.019,.118);
  relief(g,m.satinMetal,'22b-key-barrel',handle,oval(side*.064,.005,.010,.010,20),.003,.012,.12);
  relief(g,m.dark,'22b-key-slot',handle,roundRect(side*.064,.005,.0025,.010,.001,2),.012,.0129,.09);

  const repeater=part(.925,.691);
  relief(g,m.glossBlack,'22b-repeater-seal',repeater,roundRect(0,0,.106,.049,.022),-.001,.004,.072);
  relief(g,m.amber,'22b-repeater',repeater,roundRect(0,0,.096,.041,.018),.003,.010,.087);
  for(let i=-7;i<=7;i++){
    const u=i*.0052,h=.015-.004*(i/7)**8;
    rod(g,m.amber,repeater(u,-h,.010),repeater(u,h,.010),.00165,5).name='22b-marker-prism';
  }
  const badge=part(.882,.475);
  relief(g,m.dark,'22b-fender-emblem-seat',badge,oval(0,0,.032,.020,28),-.001,.003,.095);
  relief(g,m.badge,'22b-titanium-oval',badge,oval(0,0,.030,.018,28),.002,.006,.096);
  inscription(g,m.satinMetal,'22b-side-script',(u,v,d)=>badge(u,v,.006+d),'STI',.039,.010,
    {slant:.26,bevel:0,depth:.0009,gap:.141});
  if(side<0){
    const lid=roundRect(-1.455,.731,.167,.124,.028,5);
    lineOnPanel('22b-fuel-door',[...lid,lid[0]],.00174,.0007);
  }
}

function addCoupeCabin(g,m,side) {
  const rearTop=roofPoint(1,0),frontTop=roofPoint(1,1);
  const top=z=>{
    if(z<rearTop[2]||z>frontTop[2]){
      const front=z>frontTop[2];
      const section=front?frontGlass:rearGlass;
      const roof=front?frontTop:rearTop;
      return screenPoint(front,1,(z-section.baseZ)/(roof[2]-section.baseZ))[1];
    }
    return roofPoint(1,(z-rearTop[2])/(frontTop[2]-rearTop[2]))[1];
  };
  const windows=[
    [[-1.204,.976],[-1.196,.997],[-1.139,1.065],[-1.039,1.158],[-.940,1.233],
      [-.850,1.276],[-.769,1.298],[-.673,1.306],[-.513,1.311]],
    [[-.480,1.311],[-.305,1.317],[-.128,1.310],[.001,1.282],[.130,1.221],
      [.342,1.123],[.555,1.003],[.716,.939],[.744,.926]]
  ];
  const pieces=new T.Group();
  const strip=(a,b,rows,bottom,upper)=>{
    const edges=[a,...[rearTop[2],frontTop[2]].filter(z=>z>a&&z<b),b];
    for(let i=1;i<edges.length;i++){
      const start=edges[i-1],end=edges[i];
      const steps=Math.max(2,Math.ceil(rows*(end-start)/(b-a)));
      surface(pieces,m.paint,steps,5,(u,t)=>{
        const z=lerp(start,end,u);
        return fitted(z,lerp(bottom(z),upper(z),t));
      },side>0);
    }
  };
  // Both panes meet a slim forward-raked centre pillar. The outer roof
  // and screen seams stay on their original stations.
  const fitted=(z,y)=>{
    const falloff=1-T.MathUtils.smoothstep(Math.abs(z+.497),.053,.229);
    if(!falloff)return sideCabin(side,z,y);
    const r=z+.084*(y-1.105)*falloff;
    // Follow the roof and waist at the shifted station. Moving an edge
    // only along Z pries the surrounding sheet off the crown.
    const t=(y-cabinBase(z))/(top(z)-cabinBase(z));
    return sideCabin(side,r,lerp(cabinBase(r),top(r),t));
  };
  let previous=rearGlass.baseZ;
  for(const stations of windows) {
    const a=stations[0][0],b=stations.at(-1)[0];
    const low=z=>cabinBase(z)+.014;
    // Round the top rear corner and the run into the windscreen. One
    // combined curve keeps the glazing, reveal and painted flange coincident.
    const high=z=>{
      const windowHeight=(station(stations,z-.045,1)+2*station(stations,z,1)+station(stations,z+.045,1))*.25;
      return Math.min(top(z)-.020,Math.max(low(z)+.018,windowHeight));
    };
    strip(previous,a,34,cabinBase,top);
    strip(a,b,90,cabinBase,low);
    strip(a,b,90,high,top);
    // The inner and outer seals use the same longitudinal samples as the
    // panes. A fan triangulated in unit coordinates would span the curved
    // quarter with long chords and show a second line under the rubber.
    const first=a+.010,last=b-.010;
    const edge=(z,upper)=>{
      const radius=Math.min(.022,(high(z)-low(z)-.013)*.275);
      const run=Math.min(z-first,last-z);
      const h=radius-Math.sqrt(Math.max(0,radius**2-Math.max(0,radius-run)**2));
      return upper?high(z)-.007-h:low(z)+.006+h;
    };
    const glass=surface(g,a<-.8?m.privacyGlass:m.glass,96,7,(u,v)=>{
      const z=lerp(first,last,u);
      return fitted(z,lerp(edge(z,false),edge(z,true),v));
    },side>0);
    glass.name='reference-open-window';
    for(const upper of [false,true]){
      surface(g,m.glossBlack,96,4,(u,v)=>{
        const z=lerp(first,last,u),lip=edge(z,upper);
        const y=upper?lerp(lip,high(z)+.0018,v):lerp(low(z)-.0015,lip,v);
        const p=fitted(z,y);
        p[0]+=side*(.00167*Math.sin(Math.PI*v)+.0008*(upper?v:1-v));
        return p;
      },side>0).name='22b-curved-weatherstrip';
    }
    for(const [left,right] of [[a,first],[last,b]]){
      surface(g,m.glossBlack,3,6,(u,v)=>{
        const z=lerp(left,right,u);
        return fitted(z,lerp(low(z),high(z),v));
      },side>0).name='22b-pillar-seal';
    }
    previous=b;
  }
  strip(previous,frontGlass.baseZ,34,cabinBase,top);
  // Weld the paint strips into one section. The two lower corner ends
  // collapse onto the belt rail, so omit their zero-area triangles.
  const vertices=[],normals=[],uvs=[],indices=[];
  const p0=new T.Vector3(),p1=new T.Vector3(),p2=new T.Vector3();
  for(const piece of pieces.children) {
    const geometry=piece.geometry;
    const {position,normal,uv}=geometry.attributes;
    const offset=vertices.length/3;
    for(let i=0;i<position.count;i++){
      vertices.push(position.getX(i),position.getY(i),position.getZ(i));
      normals.push(normal.getX(i),normal.getY(i),normal.getZ(i));
      uvs.push(uv.getX(i),uv.getY(i));
    }
    for(let i=0;i<geometry.index.count;i+=3) {
      const a=geometry.index.getX(i),b=geometry.index.getX(i+1),c=geometry.index.getX(i+2);
      p0.fromBufferAttribute(position,a);
      p1.fromBufferAttribute(position,b).sub(p0);
      p2.fromBufferAttribute(position,c).sub(p0);
      if(p1.cross(p2).lengthSq()>1e-18)indices.push(a+offset,b+offset,c+offset);
    }
    geometry.dispose();
  }
  const frame=new T.BufferGeometry();
  frame.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  frame.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  frame.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  frame.setIndex(indices);
  mesh(g,frame,m.paint).name='22b-stamped-side-window-frame-'+side;
  surface(g,m.paint,104,7,(u,t)=>{
    const z=lerp(rearGlass.baseZ,frontGlass.baseZ,u);
    return blend(shoulderPoint(side,z),sideCabin(side,z,cabinBase(z)),t);
  },side>0).name='22b-greenhouse-belt-return-'+side;

  // A gloss black B pillar fills the gap between the two gasket lips.
  surface(g,m.glossBlack,6,14,(u,v)=>{
    const z=lerp(-.515,-.478,u);
    const y=lerp(cabinBase(z)+.006,1.316,v);
    const p=fitted(z,y);
    p[0]+=side*.0024;
    return p;
  },side>0).name='22b-black-pillar';
  // The anchor must seat inside the pillar for the entire radius of its
  // bolt. The upper belt retracts inboard of the glass as the roof narrows.
  const pad=(u,v,d)=>{
    const h=1.223+v,p=fitted(-.497+side*u,h);
    p[0]-=side*d;
    return p;
  };
  relief(g,m.interior,'22b-belt-boss',pad,roundRect(0,0,.035,.094,.012,3),.002,.026,.077);
  const gutter=Array.from({length:36},(_,i)=>{
    const p=roofPoint(.5+side*.464,i/35);p[1]+=.002;return p;
  });
  line(g,m.glossBlack,gutter,.005).name='22b-roof-channel';
  const mirrorX=side*.871;
  // The previous glass centre fell directly behind the weatherstrip
  // from the right-hand eye. Bring the pod back onto the lower sail.
  const mirrorY=.969;
  const mirrorZ=.675;
  rod(g,m.glossBlack,[side*.693,.939,.681],[side*.835,.941,.675],.022,16);
  rod(g,m.glossBlack,[side*.733,.943,.621],[side*.811,.940,.668],.017,16);
  const sail=roundedContour([[.548,.935],[.747,.912],[.567,1.036]],.014);
  mappedPolygon(g,m.glossBlack,sail,(z,y)=>{
    const p=sideCabin(side,z,y);p[0]+=side*.004;return p;
  },[],side>0,5).name='22b-mirror-sail';
  const mirrorOutline=roundedContour([
    [-.085,-.043],[.064,-.051],[.090,-.024],[.086,.021],
    [.052,.061],[-.057,.057],[-.089,.019]
  ],.023,7);
  const mirrorBack=(u,v,depth=0)=>[mirrorX+side*u,mirrorY+v,mirrorZ-.065-.20*u+depth];
  const surround=inset(mirrorOutline,1.08);
  const lens=inset(mirrorOutline,.87);
  const mirrorNose=inset(mirrorOutline,.57);
  // Both sheets need the same short chords along the curved nose rim.
  const edgeSteps=mirrorNose.map(([u,v],i)=>{
    const [nextU,nextV]=mirrorNose[(i+1)%mirrorNose.length];
    return Math.ceil(Math.hypot(nextU-u,nextV-v)/.008);
  });
  const sampleRim=outline=>outline.flatMap((p,i)=>Array.from({length:edgeSteps[i]},(_,j)=>
    blend(p,outline[(i+1)%outline.length],j/edgeSteps[i])));
  const rim=sampleRim(mirrorNose);
  const mirrorDepth=.136;
  const crown=(u,v,depth)=>mirrorBack(u,v,depth+.012*(depth/mirrorDepth)**2*(1-(u/.09)**2));
  panelReturn(g,m.paint,sampleRim(surround),rim,crown,mirrorDepth,side<0).name='22b-rounded-mirror-shell-'+side;
  mappedPolygon(g,m.paint,rim,(u,v)=>crown(u,v,mirrorDepth),[],side<0,6).name='22b-crowned-mirror-cap-'+side;
  mappedPolygon(g,m.glossBlack,surround,mirrorBack,[lens],side>0,5);
  mappedPolygon(g,silver(side),lens,(u,v)=>mirrorBack(u,v,.004),[],side>0,5);
}

function addUpperPanels(g,m) {
  surface(g,m.paint,80,68,bonnet,true).name='22b-crowned-bonnet';
  surface(g,m.paint,64,36,deck,true).name='22b-rounded-trunk-deck';
  surface(g,m.paint,56,48,roofPoint,true).name='22b-crowned-short-coupe-roof';
  for(const front of [true,false]) {
    const outline=[[-1,0],[1,0],[1,1],[-1,1]];
    const window=roundedContour([[-.955,.033],[.955,.033],[.964,.95],[-.964,.95]],.054,8);
    const map=(u,t)=>screenPoint(front,u,t);
    mappedPolygon(g,m.paint,outline,map,[window],!front,8)
      .name=front?'22b-formed-front-window-surround':'22b-formed-rear-window-surround';
    const glass=pane(g,{...m,glass:front?m.windscreen:m.privacyGlass},window,map,!front);
    glass.userData.screenSide=front?'front':'rear';

    const panel=front?bonnet:deck;
    const end=front?0:1;
    surface(g,m.paint,84,8,(u,t)=>blend(screenPoint(front,2*u-1,0),panel(u,end),t),front)
      .name=front?'22b-closed-cowl':'22b-closed-rear-window-sill';
    for(const side of [-1,1]) {
      surface(g,m.paint,14,6,(u,t)=>{
        const a=screenPoint(front,side,0);
        const b=panel((side+1)/2,end);
        const z=lerp(a[2],b[2],u);
        return blend(shoulderPoint(side,z),blend(a,b,u),t);
      },side>0).name=(front?'22b-cowl-corner-return-':'22b-rear-sill-corner-return-')+side;
    }
  }
  for(const side of [-1,1]) {
    for(const [name,panel,low,high] of [
      ['22b-bonnet-edge-return-',bonnet,bonnetStart,frontZ],
      ['22b-boot-edge-return-',deck,rearZ,deckEnd]
    ]) {
      surface(g,m.paint,125,5,(u,t)=>blend(
        shoulderPoint(side,lerp(low,high,u)),panel((side+1)/2,u),t
      ),side>0).name=name+side;
      const seam=Array.from({length:81},(_,i)=>{
        const p=panel((side+1)/2,i/80);
        p[1]+=.00045;
        return p;
      });
      line(g,m.glossBlack,seam,.0012);
    }
  }
  for(const [front,a,b] of [[true,-.81,-.12],[true,-.09,.63],[false,.650,-.045]]) {
    const blade=Array.from({length:16},(_,i)=>{
      const t=i/15;
      const p=screenPoint(front,lerp(a,b,t),.070+.035*t);
      p[1]+=.006;
      p[2]+=front?.006:-.006;
      return p;
    });
    line(g,m.black,blade,.0034).name=front?'22b-front-wiper':'22b-parked-rear-blade';
    const pivot=screenPoint(front,front?a+.09:b,.022);
    const tip=blade[8];
    rod(g,m.glossBlack,pivot,tip,.0057,8);
    cylinder(g,m.black,pivot,.016,.027,'z',16).name='22b-wiper-spindle';
    for(const index of [3,13])rod(g,m.glossBlack,tip,blade[index],.003,6);
  }
}

function addBonnetDetails(g,m) {
  // Nearly flat across the top with rounded shoulders. The mouth is
  // wider than the heel. Turn the rolled front skin back inside the duct.
  const scoop=(u,t)=>{
    const s=2*u-1;
    const x=s*lerp(.254,.304,t);
    const z=lerp(.997,1.425,t)-.019*s*s*t;
    const roll=Math.max(0,(Math.abs(s)-.810)/.19);
    const rise=.065*(.05+.95*t**1.29)*(.134+.866*Math.sqrt(Math.max(0,1-roll**2)));
    return [x,bonnetHeight(x,z)+rise+.0019,z];
  };
  surface(g,m.paint,66,26,scoop,true).name='22b-open-scoop-roof';
  for(const edge of [0,1]){
    surface(g,m.paint,26,3,(u,t)=>{
      const p=scoop(edge,u);
      p[1]=lerp(bonnetHeight(p[0],p[2])-.0004,p[1],t);
      return p;
    },edge===1);
  }
  const lip=(u,t)=>{
    const p=scoop(u,1),k=2*u-1;
    return [p[0]-.022*k*t,p[1]-.0096*t,p[2]+.003*Math.sin(t*Math.PI)-.009*t];
  };
  surface(g,m.paint,66,7,lip,true).name='22b-intercooler-rolled-inlet';
  const throat=(u,t)=>{
    const p=lip(u,1);
    return [p[0],p[1]-.004*t,p[2]-.050*t];
  };
  surface(g,m.black,66,4,throat,true).name='22b-mouth-liner';
  surface(g,m.glossBlack,66,6,(u,t)=>{
    const p=throat(u,1);
    p[1]=lerp(bonnetHeight(p[0],p[2])+.001,p[1],t);
    return p;
  }).name='22b-recessed-intercooler-mouth';
  surface(g,m.glossBlack,40,4,(u,v)=>{
    const x=(2*u-1)*.281,z=lerp(1.364,1.411,v)-.014*(2*u-1)**2;
    return [x,bonnetHeight(x,z)+.0022,z];
  },true).name='22b-intake-floor';
  for(const x of [-.203,-.067,.067,.203]){
    const [,y,z]=throat((x/.282+1)/2,.266);
    const h=bonnetHeight(x,z);
    box(g,m.dark,[x,(y+h)*.5,z], [.004,y-h,.020]).name='22b-inlet-guide';
  }
  const y=bonnetHeight(0,1.411);
  relief(g,m.paint,'22b-lower-tab',(u,v,d)=>[u,y+v,1.396+d],oval(0,.003,.013,.014,18),0,.021,.13);
  for(const side of [-1,1]) {
    // Two banks of screened slits under one painted bridge per opening.
    const outline=roundedContour([[.413,1.180],[.629,1.196],[.606,1.372],[.433,1.380]],.034,4);
    const aperture=inset(outline,.846);
    const hood=(x,z,d=0)=>[side*x,bonnetHeight(x,z)+d,z];
    loft(g,m.paint,'22b-vent-frame',[[.997,-.0007],[1,.004],[.954,.010],[.878,.011],[.846,.005]]
      .map(([size,d])=>inset(outline,size).map(([x,z])=>hood(x,z,d))),side>0);
    mappedPolygon(g,m.black,aperture,(x,z)=>hood(x,z,.002),[],side>0,4);
    diamondMesh(g,m.satinMetal,'22b-vent-mesh',(x,z,d)=>hood(x,z,.0047+d),aperture,.010,.0015,1.24);
    surface(g,m.paint,12,7,(u,t)=>{
      const x=lerp(.429,.612,u),z=1.257+.027*t+.007*u;
      return hood(x,z,.008+.008*Math.sin(t*Math.PI));
    },side>0).name='22b-vent-bridge';
    const jet=(u,v,d)=>hood(.259+side*u,1.061-v,d);
    relief(g,m.glossBlack,'22b-washer-jet',jet,oval(0,0,.009,.014,14),-.002,.010,.14);
  }
}

function fasciaOutline(z,height) {
  const side=Array.from({length:21},(_,i)=>sidePoint(1,z,lerp(sill(z),sideTop(z),i/20)).slice(0,2));
  const radius=Array.from({length:10},(_,i)=>shoulderPoint(1,z,1-i/9).slice(0,2)).slice(1);
  const width=shoulderPoint(1,z)[0];
  const top=Array.from({length:65},(_,i)=>{
    const x=lerp(width,-width,i/64);
    return [x,height(x,z)];
  });
  const shoulder=[...side,...radius];
  return {
    contour:[...shoulder,...top,...shoulder.slice().reverse().map(([x,y])=>[-x,y])],
    side:[-1,1].flatMap(sign=>side.map(([x,y])=>[sign*x,y])),
    upper:top
  };
}

const nose=(x,y,depth=0)=>[x,y,frontZ-endSetback(x,y,true)-depth];
const tail=(x,y,depth=0)=>[x,y,rearZ+endSetback(x,y,false)+depth];

function recessed(g,m,hole,map,depth,flip=false) {
  const inside=inset(hole,.94);
  panelReturn(g,m.paint,hole,inside,map,depth*.39,flip);
  mappedPolygon(g,m.grille,inside,(x,y)=>map(x,y,depth),[],flip,6);
  panelReturn(g,m.black,inside,inset(hole,.91),(x,y,d)=>map(x,y,depth*.39+d),depth*.61,flip);
}

// Hand-drawn connected stencil on the blue caps and on the embroidery.
const fogCoverSti=[
  [[.037,.139],[.399,.139],[.454,.205],[.454,.510],[.425,.577],[.174,.577],[.158,.613],
    [.158,.695],[.184,.745],[.889,.745],[.889,.857],[.145,.857],[.078,.750],[.078,.548],
    [.134,.460],[.374,.460],[.384,.421],[.384,.308],[.359,.263],[.037,.263]],
  [[.269,.640],[.777,.640],[.777,.521],[.664,.521],[.664,.139],[.592,.139],[.592,.521],[.555,.521],[.555,.139],[.479,.139],[.479,.521],[.269,.521]],
  [[.747,.136],[.819,.136],[1,.975],[.926,.975]]
];

function stiScript(g,ink,map,w,h,name){
  for(const glyph of fogCoverSti){
    const path=glyph.map(([u,v])=>[(u-.45+.081*(v-.5))*w,(v-.5)*h]);
    mappedPolygon(g,ink,path,(u,v)=>map(u,v,.00055),[],false,3).name=name;
  }
}

function addFront(g,m) {
  const outline=fasciaOutline(frontZ,bonnetHeight);
  const grille=roundedContour([[-.353,.661],[.353,.661],[.308,.558],[-.308,.558]],.028,7);
  const lower=roundedContour([[-.444,.469],[.444,.469],[.378,.254],[-.378,.254]],.043,8);
  const lenses=[-1,1].map(side=>roundedContour([
    [side*.366,.562],[side*.801,.562],[side*.811,.626],
    [side*.786,.658],[side*.701,.670],[side*.524,.664],[side*.412,.647]
  ],.022,7));
  const corners=[-1,1].map(side=>roundedContour([
    [side*.625,.455],[side*.822,.455],[side*.815,.403],
    [side*.755,.298],[side*.657,.283],[side*.631,.359]
  ],.025,7));
  const openings=[grille,lower,...lenses,...corners];
  const fascia=mappedPolygon(g,m.paint,outline.contour,nose,openings,false,6);
  fascia.name='22b-perforated-curved-front-bumper';
  fascia.userData.contours={outline:outline.contour,openings};
  recessed(g,m,grille,nose,.042);
  recessed(g,m,lower,nose,.067);
  for(const hole of corners)recessed(g,m,hole,nose,.051);
  // Black diamond screens, a recessed horn, and the two stepped returns
  // of the number plate bracket sit behind the paint at the aperture edge.
  diamondMesh(g,m.dark,'22b-upper-diamond-screen',(x,y,d)=>nose(x,y,.023-d),inset(grille,.952),.019,.0026,1.05);
  diamondMesh(g,m.grille,'22b-lower-diamond-screen',(x,y,d)=>nose(x,y,.032-d),inset(lower,.928),.025,.0024,.874);
  for(const x of [-.344,0,.344]){
    rod(g,m.glossBlack,nose(x,.281,.046),nose(x,.445,.046),.009,8);
  }
  const horn=(u,v,d)=>nose(.233+u,.603+v,.038-d);
  turned(g,m.glossBlack,'22b-horn-ring',horn,0,0,[[.034,0],[.034,.007],[.031,.011],[.026,.011],[.022,.006],[.011,.002]],{n:32});
  relief(g,m.black,'22b-radiator-horn',horn,oval(0,0,.014,.014,20),-.002,.006,.07);
  const bracket=(u,v,d)=>nose(u,v,-d);
  relief(g,m.black,'22b-number-plinth',bracket,roundRect(0,.437,.264,.034,.005,2),-.030,-.005,.04);
  for(const s of [-1,1]){
    relief(g,m.dark,'22b-plate-bolt',bracket,oval(.101*s,.440,.005,.005,8),-.006,-.002);
  }
  const amberGlass=finishMaterial('#ae460f','paint',.22);
  for(const [i,side] of [-1,1].entries()) {
    // One fluted main reflector and a separate wraparound sidelight.
    // Keep the flutes behind a clear cover. The fine trim follows the
    // sloping lower seam without creeping into the body opening.
    const rim=lenses[i],face=inset(rim,.974);
    panelReturn(g,m.glossBlack,rim,face,nose,.008);
    mappedPolygon(g,m.dark,face,(x,y)=>nose(x,y,.044),[],false,6);
    const bright=roundedContour([[.383,.569],[.673,.570],[.677,.661],
      [.521,.656],[.415,.638]],.016,5);
    const corner=roundedContour([[.690,.571],[.791,.574],[.798,.625],
      [.775,.654],[.688,.660]],.019,5);
    for(const [field,x,w,h] of [[bright,.539,.158,.049],[corner,.741,.061,.048]]){
      mappedPolygon(g,m.chrome,field,(a,b)=>{
        const dist=((a-x)/w)**2+((b-.615)/h)**2;
        return nose(side*a,b,.009+.032*Math.max(0,1-dist));
      },[],side<0,5).name='22b-parabolic-reflector';
      cylinder(g,m.white,nose(side*x,.613,.025),.013,.012,'z',20).name='22b-headlight-bulb';
    }
    for(let j=0;j<41;j++){
      const u=j/40,x=side*(.415+.364*u),height=.062+.025*Math.sin(u*2.55);
      // Each prism has two exposed slopes. The cavity hides its back.
      surface(g,j%4?m.satinMetal:m.badge,2,4,(a,b)=>
        nose(x+.0021*(a-.5),.576+b*height,.005-.00105*Math.sin(Math.PI*a)))
        .name='22b-glass-prism';
    }
    for(const y of [.582,.615,.649]){
      const start=side*(y<.630?.401:.512);
      line(g,m.satinMetal,Array.from({length:20},(_,j)=>nose(lerp(start,side*.765,j/19),y,.004)),.00095);
    }
    for(const [x,paint,w] of [[.679,m.glossBlack,.0031],[.684,m.satinMetal,.0019]]){
      rod(g,paint,nose(side*x,.567,.002),nose(side*x,.665,.002),w,8).name='22b-corner-seal';
    }
    mappedPolygon(g,m.lens,face,(x,y)=>nose(x,y,-.0021),[],false,5).name='22b-clear-fluted-headlamp-cover';
    const amber=roundedContour([[side*.656,.395],[side*.804,.391],[side*.818,.443],[side*.638,.443]],.009);
    mappedPolygon(g,amberGlass,amber,(x,y)=>nose(x,y,.007),[],false,6).name='22b-amber-chamber';
    for(let rib=0;rib<21;rib++){
      const x=side*lerp(.663,.797,rib/20);
      surface(g,m.amber,2,3,(u,v)=>nose(x+.0029*(u-.5),.401+.036*v,
        .006-.00144*Math.sin(Math.PI*u))).name='22b-amber-prism';
    }
    mappedPolygon(g,m.lens,amber,(x,y)=>nose(x,y,.003),[],false,5).name='22b-indicator-lens';
    const divider=Array.from({length:16},(_,j)=>nose(side*lerp(.654,.8,j/15),.389,.010));
    line(g,m.paint,divider,.006);

    const centerX=side*.534,centerY=.345;
    const cap=roundedContour([
      [-.101,-.047],[-.084,-.084],[-.068,-.082],[-.038,-.102],[.040,-.102],
      [.067,-.082],[.084,-.084],[.102,-.047],[.092,-.028],[.092,.023],
      [.064,.069],[.032,.086],[.021,.106],[-.021,.106],[-.033,.086],
      [-.064,.069],[-.092,.023],[-.092,-.028]
    ].map(([u,v])=>[centerX+u,centerY+v]),.011,2);
    mappedPolygon(g,m.glossBlack,inset(cap,1.071),(x,y)=>nose(x,y,-.003),[],false,4);
    const capFace=(x,y,d=0)=>nose(x,y,-.006-.014*(1-((x-centerX)/.111)**2)-d);
    mappedPolygon(g,m.paint,cap,capFace,[],false,6).name='22b-contoured-sti-fog-cover';
    stiScript(g,m.white,(a,b,d)=>capFace(centerX+a,centerY+.005+b,.001+d),.149,.070,'22b-fog-cover-sti-inlay');
    relief(g,m.satinMetal,'22b-fog-cover-stud',capFace,oval(centerX,centerY+.095,.004,.004,12),0,.003,.114);
  }
  const edge=halfWidth(frontZ,.550);
  const belt=Array.from({length:75},(_,i)=>nose(lerp(-edge,edge,i/74),.550,-.0028));
  line(g,m.glossBlack,belt,.00186).name='22b-upper-bumper-join';
  // The rolled lip follows the lower intake first and then curls back.
  surface(g,m.paint,56,8,(u,v)=>{
    const x=1.565*(u-.5),c=1-(2*u-1)**2;
    return nose(x,.171+.024*c+v*.016,-.002-.007*Math.sin(v*Math.PI));
  }).name='22b-lower-spoiler-edge';
  // The GC8 crest sits on a body-colour pad between the grille rails.
  // The bright web crosses a crowned cloisonne field. Form four tapered
  // rays per star so they stay distinct from the surrounding chrome lip.
  const badge=(u,v,d)=>nose(u,.612+v,-d);
  const silver=finishMaterial('#ebedec','satinMetal',.25,.79);
  const pink=finishMaterial('#b62959','paint',.24);
  for(const mat of [pink,silver])mat.userData.automotiveOwner='subaru22b';
  rod(g,m.paint,nose(0,.546,.013),nose(0,.668,.014),.0117,16);
  relief(g,m.paint,'22b-crest-plinth',badge,oval(0,0,.048,.031,48),-.011,.003,.072);
  relief(g,silver,'22b-crest-bezel',badge,oval(0,0,.043,.027,52),.002,.006,.073);
  const crown=(u,v,d=0)=>badge(u,v,.0063+d+.0012*(1-(u/.0397)**2-(v/.0238)**2));
  mappedPolygon(g,pink,oval(0,0,.0397,.0238,52),crown,[],false,6).name='22b-crest-enamel';
  for(const [v,start,end] of [[.005,-.038,.010],[.010,.007,.034],[-.0005,-.003,.039],
    [-.010,-.016,.030]]){
    const points=Array.from({length:10},(_,i)=>crown(lerp(start,end,i/9),v,.00039));
    line(g,silver,points,.00063).name='22b-crest-bridge';
  }
  for(const [x,y,r] of [[-.014,.005,.013],[.020,.010,.0055],[.008,-.0005,.0057],
    [.026,-.0005,.0063],[-.006,-.010,.006],[.014,-.010,.0066]]){
    const star=[[1,0],[.19,.15],[0,.84],[-.19,.15],[-1,0],[-.19,-.15],[0,-.84],[.19,-.15]];
    mappedPolygon(g,silver,star.map(([a,b])=>[x+a*r,y+b*r]),(u,v)=>crown(u,v,.00125),[],false,2)
      .name='22b-crest-star';
  }
  return {front:true,side:outline.side.map(([x,y])=>nose(x,y)),upper:outline.upper.map(([x,y])=>nose(x,y))};
}

function addWing(g,m) {
  // Fixed at the standard of the two factory settings. At the mounting
  // face the chord grows forward into the thick foot of each support.
  const support=roundedContour([
    [-1.591,.973],[-1.617,.939],[-1.931,.930],[-1.968,.974],[-1.984,1.019],
    [-2.081,1.205],[-2.107,1.267],[-2.101,1.294],[-1.911,1.285],
    [-1.846,1.264],[-1.739,1.163]
  ],.026,5);
  for(const side of [-1,1]){
    const point=(z,y,d=0)=>{
      const k=T.MathUtils.clamp((y-.988)/.310,0,1);
      const x=.682+.042*k-.132*k*k+.004*Math.cos((z+1.86)*15)+.011*Math.sin(k*Math.PI);
      return [side*(x+d),y,z];
    };
    const outer=inset(support,.935),inner=inset(support,.915);
    mappedPolygon(g,m.paint,outer,(z,y)=>point(z,y,.024),[],side>0,6).name='22b-wing-endplate';
    mappedPolygon(g,m.paint,inner,(z,y)=>point(z,y,-.024),[],side<0,6).name='22b-wing-inboard';
    loft(g,m.paint,'22b-wing-rolled-edge',[[.915,-.024],[.980,-.019],[1,-.011],
      [1,.010],[.982,.019],[.935,.024]].map(([s,d])=>inset(support,s).map(([z,y])=>point(z,y,d))),side>0);
    for(const [z,y] of [[-1.912,1.247],[-2.022,1.250]]){
      const map=(u,v,d)=>point(z+side*u,y+v,-.023-d);
      relief(g,m.dark,'22b-foil-pivot',map,oval(0,0,.012,.012,18),-.003,.006,.138);
      relief(g,m.satinMetal,'22b-foil-lock',map,oval(0,0,.007,.007,6),.005,.010,.136);
    }
  }
  const foil=(u,t,under=false)=>{
    const edge=2*u-1;
    const angle=Math.PI*t,chord=(1-Math.cos(angle))*.5;
    const thickness=.029*Math.sin(angle)*(1-.54*chord)+.0032*chord;
    const z=lerp(-1.884,-2.065,chord)+.015*(1-edge**2);
    const camber=1.247+.006*Math.sin(angle)+.006*chord**2-.009*edge**2;
    return[edge*.626,camber+(under?-thickness:thickness),z];
  };
  surface(g,m.paint,56,20,foil).name='22b-adjustable-rear-wing';
  surface(g,m.paint,56,20,(u,t)=>foil(u,t,true),true);
  surface(g,m.paint,56,2,(u,d)=>blend(foil(u,1),foil(u,1,true),d));
  for(const edge of [0,1])surface(g,m.paint,20,3,(t,d)=>blend(foil(edge,t),foil(edge,t,true),d),edge===1);
  // The high stop lamp is part of the lower moulding above the deck.
  const rear=(x,y,d=0)=>[-x,.990+y-.020*(x/.684)**2,-2.006-d+.031*(x/.684)**2];
  const trough=roundRect(0,0,1.383,.064,.025,5);
  const perimeter=trough.flatMap(([x,y],i)=>{
    const [a,b]=trough[(i+1)%trough.length];
    const n=Math.ceil(Math.hypot(a-x,b-y)/.037);
    return Array.from({length:n},(_,j)=>[lerp(x,a,j/n),lerp(y,b,j/n)]);
  });
  loft(g,m.paint,'22b-wing-lower-bridge',[[.928,-.286],[.988,-.267],[1,-.181],
    [1,-.005],[.984,.001]].map(([s,d])=>inset(perimeter,s).map(([u,v])=>rear(u,v,d))));
  for(const d of [-.286,.001]){
    mappedPolygon(g,m.paint,inset(trough,d===.001?.984:.928),(u,v)=>rear(u,v,d),[],d<0,6);
  }
  const edge=roundRect(0,0,.451,.057,.020,4);
  relief(g,m.glossBlack,'22b-bridge-lamp-seal',rear,edge,0,.005,.041);
  relief(g,m.paint,'22b-bridge-lamp-panel',rear,inset(edge,.972),.004,.007,.028);
  const light=roundRect(0,-.005,.385,.021,.008);
  relief(g,m.glossBlack,'22b-bridge-stop-seat',rear,light,.005,.010,.04);
  moldedOptic(g,m.red,'22b-bridge-stop-light',(u,v,d)=>rear(.371*(u-.5),-.005+.014*(v-.5),.011+d),
    {cells:34,rows:3,relief:.0008});
}

function addRear(g,m) {
  const outline=fasciaOutline(rearZ,deckHeight);
  const plate=roundedContour([[-.292,.489],[.292,.489],[.268,.287],[-.268,.287]],.027,7);
  const lampShape=side=>roundedContour([
    [side*.386,.611],[side*.816,.610],[side*.819,.680],
    [side*.791,.748],[side*.728,.773],[side*.441,.771],[side*.395,.746]
  ],.024,8);
  const lamps=[-1,1].map(lampShape);
  // Roll the lower edge inward around the exposed silencer and differential.
  // This is an open notch all the way down to the underbody.
  const valance=[[-.653,.215],[-.558,.207],[-.528,.215],[-.515,.253],[-.493,.268],
    [-.459,.269],[-.260,.267],[.030,.267],[.230,.267],[.286,.268],[.310,.271],
    [.326,.283],[.342,.304],[.356,.315],[.371,.323],[.389,.325],[.407,.323],
    [.425,.316],[.440,.304],[.454,.281],[.468,.265],[.481,.254],
    [.487,.219],[.514,.210],[.655,.215]];
  mappedPolygon(g,m.paint,[...outline.contour,...valance],tail,[plate,...lamps],true,6)
    .name='22b-formed-rear-closure';
  recessed(g,m,plate,tail,.065,true);
  const plateInset=roundedContour([[-.213,.433],[.213,.433],[.213,.315],[-.213,.315]],.011);
  // The plate itself is flat inside the rolled bumper's pocket. Lettering
  // and mounting screws share its plane across the whole visible height.
  const plateZ=tail(0,.374,.051)[2];
  mappedPolygon(g,m.white,plateInset,(x,y)=>[x,y,plateZ],[],true,5).name='22b-flat-rear-plate';
  label(g,m.black,'22B STI',.285,.045,[0,.339,plateZ-.0018],Math.PI).name='22b-rear-plate-characters';
  for(const x of [-.18,.18])cylinder(g,m.satinMetal,[x,.415,plateZ-.0008],.004,.004,'z',12);

  const unlitRed=finishMaterial('#ac0916','paint',.26);
  const redPrism=finishMaterial('#dc1b22','paint',.20);
  for(const mat of [redPrism,unlitRed])mat.userData.automotiveOwner='subaru22b';
  const tailCover=m.lens.clone();
  tailCover.color.set('#ba071c');
  tailCover.userData.nativeRole='lens';
  tailCover.opacity=.52;
  const band=finishMaterial('#d0cebf','satinMetal',.289,.56);
  band.userData.automotiveOwner='subaru22b';
  for(const [i,side] of [-1,1].entries()) {
    const rim=lamps[i],lens=inset(rim,.967);
    panelReturn(g,m.glossBlack,rim,lens,tail,.008,true);
    mappedPolygon(g,unlitRed,lens,(x,y)=>tail(x,y,.011),[],true,6);
    const clear=roundedContour([
      [side*.402,.618],[side*.804,.616],[side*.794,.649],
      [side*.772,.667],[side*.706,.676],[side*.411,.676]
    ],.013,4);
    mappedPolygon(g,band,clear,(x,y)=>tail(x,y,.005),[],true,5);
    // The red chamber follows the shoulder across the top of the white
    // strip. Only the short clear inboard lens lights up in reverse.
    const reverse=opticFace([side*.46,.6465,0],.107,.045,.007,.0018,1);
    moldedOptic(g,m.reverse,'22b-period-clear-reverse-cell',(u,v,depth)=>{
      const [x,y,convex]=reverse(u,v,depth);
      return tail(x,y,.003-convex);
    },{cells:10,rows:6,relief:.0013});
    const stop=opticFace([side*.590,.718,0],.377,.080,.013,.0031,1);
    moldedOptic(g,m.red,'22b-period-incandescent-stop-cell',(u,v,depth)=>{
      const [x,y,convex]=stop(u,v,depth);
      const uOut=T.MathUtils.smoothstep(Math.abs(x),.693,.78);
      return tail(x,y-.011*uOut*T.MathUtils.smoothstep(y,.700,.758),.007-convex);
    },{cells:27,rows:7,relief:.0013});
    // Two short red prisms over the reversing chamber, plus the taller
    // vertical cuts of the clear indicator. Leave the filament fields open.
    for(const h of [.699,.737]){
      surface(g,unlitRed,18,4,(u,v)=>{
        const x=side*lerp(.418,.510,u);
        return tail(x,h+.010*(v-.5),.0011-.0019*Math.sin(v*Math.PI));
      },side>0).name='22b-inner-ruby-bar';
    }
    for(let j=0;j<29;j++){
      const q=j/29,x=side*lerp(.523,.786,q);
      surface(g,m.satinMetal,2,4,(u,v)=>tail(x+(u-.5)*.002,
        .620+(.052-.015*q**4)*v,.003-.0016*Math.sin(u*Math.PI)),true).name='22b-indicator-cut';
    }
    for(const h of [.625,.636,.648,.661]){
      const first=.522,last=h>.658?.756:.779;
      const points=Array.from({length:14},(_,j)=>tail(side*lerp(first,last,j/13),h,.002));
      line(g,m.satinMetal,points,.00081);
    }
    line(g,m.glossBlack,[tail(side*.519,.618,.001),tail(side*.519,.674,.001)],.0017);
    mappedPolygon(g,tailCover,lens,(x,y)=>tail(x,y,-.0023),[clear],true,5);
    mappedPolygon(g,m.lens,clear,(x,y)=>tail(x,y,-.0023),[],true,6).name='22b-colorless-reverse-and-indicator-cover';
    // The lens wraps around the quarter and tapers into a rounded point
    // ahead of the boot shut line. Carry both rows around the corner.
    const wrap=(u,t,d=0)=>{
      const z=lerp(rearZ,-1.789,u);
      const h=.609+.036*u**5+(.153-.021*u)*Math.sqrt(1-.997*u**3)*t;
      const p=sidePoint(side,z,h,.003+d);
      p[2]-=.006*(1-u)**6;
      return p;
    };
    surface(g,m.glossBlack,36,14,wrap,side>0).name='22b-tail-return-seal';
    // Pressed metal trunk recess hides the reverse faces of the optics.
    surface(g,m.interior,18,7,(u,t)=>{
      const q=wrap(u,t,-.017);
      q[1]=.586+.196*t;
      return q;
    },side<0).name='22b-tail-pocket';
    surface(g,unlitRed,36,14,(u,t)=>wrap(u*.988,.024+.953*t,.0027),side>0)
      .name='22b-red-corner-return';
    surface(g,band,30,7,(u,t)=>wrap(.592*u,.046+t*.315*Math.sqrt(1-.993*u**3),.0036),side>0)
      .name='22b-clear-corner-return';
    // The side has a tapered, ribbed clear indicator inside a red lens.
    // Do not cover the red return with the blue glass of the headlamps.
    const clearTop=u=>.046+.315*Math.sqrt(Math.max(0,1-(u/.592)**3));
    const glass=(u,t)=>wrap(u,t,.0052+.0008*Math.sin(t*Math.PI));
    surface(g,m.lens,32,16,(u,t)=>glass(.592*u,.046+t*(clearTop(.592*u)-.046)),side>0)
      .name='22b-lens-on-quarter';
    surface(g,tailCover,45,14,(u,t)=>glass(.993*u,lerp(clearTop(.993*u),.981,t)),side>0)
      .name='22b-ruby-shoulder';
    for(let j=0;j<24;j++){
      const u=.012+.564*j/24;
      surface(g,m.badge,2,4,(a,b)=>{
        const t=u+.0051*(a-.5);
        return wrap(t,lerp(.060,clearTop(t)-.013,b),.00361+.00128*Math.sin(a*Math.PI));
      },side>0).name='22b-indicator-flute';
    }
    for(const level of [.485,.566,.644,.748,.830]){
      surface(g,redPrism,28,2,(a,b)=>wrap(.967*a,level+.011*(b-.5),
        .00276+.00143*Math.sin(b*Math.PI)),side>0).name='22b-ruby-flute';
    }
    // Carry the optical surfaces over the rounded bumper corner.
    const cornerEdge=[[.609,.791],[.642,.795],[.678,.802],[.720,.784],[.747,.766],[.762,.723]];
    const corner=(u,t,d)=>{
      const p=wrap(0,t,d),x=station(cornerEdge,p[1],1);
      const q=tail(side*x,p[1],-.002-d);
      const r=blend(q,p,u);
      r[0]+=side*.002*Math.sin(u*Math.PI);
      r[2]-=.004*Math.sin(u*Math.PI);
      return r;
    };
    surface(g,unlitRed,6,18,(u,t)=>corner(u,t,.003),side>0).name='22b-turn-red';
    surface(g,band,6,6,(u,t)=>corner(u,.045+t*.315,.004),side>0).name='22b-turn-clear';
    surface(g,m.lens,6,6,(u,t)=>corner(u,.045+t*.315,.0056),side>0).name='22b-turn-optic';
    surface(g,tailCover,6,10,(u,t)=>corner(u,.36+t*.63,.0056),side>0).name='22b-turn-shoulder';
    line(g,m.glossBlack,Array.from({length:25},(_,j)=>sidePoint(side,lerp(rearZ,-1.568,j/24),.574,.001)),.0022);
    const reveal=[[.376,.573],[.385,.609],[.390,.725],[.397,.753],
      [.421,.774],[.455,.778],[.616,.778],[.617,.919]];
    for(let j=0;j<reveal.length-1;j++){
      const points=Array.from({length:13},(_,k)=>{
        const [a,b]=blend(reveal[j],reveal[j+1],k/12);
        return tail(a*side,b,-.0008);
      });
      line(g,m.glossBlack,points,.00165).name='22b-boot-edge';
    }
  }
  const rear=(x,y,d)=>tail(-x,y,-d);
  const lip=[outline.contour.at(-1),...valance,outline.contour[0]];
  surface(g,m.paint,(lip.length-1)*4,5,(u,v)=>{
    const r=u*(lip.length-1),j=Math.min(Math.floor(r),lip.length-2);
    const [x,y]=blend(lip[j],lip[j+1],r-j);
    const p=tail(x,y,.061*v);
    p[1]-=.006*Math.sin(v*Math.PI);
    return p;
  }).name='22b-rolled-valance';
  for(const side of [-1,1]){
    const path=Array.from({length:24},(_,j)=>tail(side*lerp(.293,.811,j/23),.45,-.001));
    line(g,m.glossBlack,path,.00138).name='22b-lower-bumper-channel';
    surface(g,m.paint,22,4,(u,v)=>{
      const x=side*lerp(.583,.793,u),y=.263+.028*u+.021*v;
      return tail(x,y,-.001-.004*Math.sin(Math.PI*u)*Math.sin(Math.PI*v));
    },side>0).name='22b-rear-bumper-corner-ridge';
  }
  const half=halfWidth(rearZ,.574);
  line(g,m.glossBlack,Array.from({length:81},(_,j)=>rear(lerp(-half,half,j/80),.574,.004)),.0023);
  surface(g,m.paint,44,5,(u,v)=>{
    const x=lerp(-.389,.389,u);
    return rear(x,.774+.013*v,.001+.005*Math.sin(v*Math.PI)*Math.sin(u*Math.PI)**.22);
  }).name='22b-boot-pressed-line';
  const mount=(u,v,d)=>rear(-.274+u,.644+v,d);
  relief(g,m.badge,'22b-badge-rim',mount,roundRect(0,0,.103,.054,.004,2),-.002,.003,.031);
  relief(g,m.glossBlack,'22b-badge-field',mount,roundRect(0,0,.099,.050,.003,2),.002,.005,.029);
  const gilding=finishMaterial('#ca9358','satinMetal',.268,.66);
  gilding.userData.automotiveOwner='subaru22b';
  inscription(g,gilding,'22b-boot-lettering',(u,v,d)=>mount(u,v+.008,d+.005),'22B',.083,.019,
    {gap:.112,slant:.364,depth:.0015,bevel:.00014});
  stiScript(g,m.thread,(u,v,d)=>mount(u-.025,v-.014,d+.005),.032,.010,'22b-badge-ink');
  inscription(g,m.badge,'22b-boot-credit',(u,v,d)=>mount(u+.018,v-.014,d+.005),'SUBARU',.054,.0068,
    {depth:.0009,bevel:0});
  relief(g,m.badge,'22b-boot-lock',rear,oval(.276,.646,.014,.014,22),-.001,.006,.09);
  relief(g,m.dark,'22b-boot-lock-slot',rear,roundRect(.276,.646,.003,.015,.001,2),.005,.0069);
  const assemblyStart=g.children.length;
  const pipe=(u,v,d)=>[.390-u,.262+v,-2.162-d];
  turned(g,m.satinMetal,'22b-left-side-tailpipe',pipe,0,0,[
    [.046,-.240],[.046,-.019],[.047,-.002],[.046,0],[.043,.001],[.041,-.002],[.041,-.013]
  ]);
  turned(g,m.glossBlack,'22b-exhaust-socket',pipe,0,0,[[.041,-.011],[.040,-.038],[.037,-.059]]);
  relief(g,m.glossBlack,'22b-exhaust-bore',pipe,oval(0,0,.040),-.068,-.056);
  rod(g,m.satinMetal,[.348,.254,-1.806],[.348,.254,-2.040],.079,24).name='22b-muffler';
  combustionParts(g,assemblyStart);
  addWing(g,m);
  return {front:false,side:outline.side.map(([x,y])=>tail(x,y)),upper:outline.upper.map(([x,y])=>tail(x,y))};
}

function floorPanel(g,material,y,thickness,side) {
  const outline=roundedContour([...side,...side.slice().reverse().map(([x,z])=>[-x,z])],.020);
  const map=(x,z,depth=0)=>[x,y+depth,z];
  mappedPolygon(g,material,outline,map,[],false,1);
  mappedPolygon(g,material,outline,(x,z)=>map(x,z,thickness),[],true,1);
  panelReturn(g,material,outline,outline,map,thickness,true);
}

function addInterior(g,m) {
  floorPanel(g,m.interior,.2595,.061,[
    [rearTub,-1.250],[rearTub,rearAxle+archRadius],[.695,rearAxle+archRadius],[.695,.650]
  ]);
  box(g,m.interior,[0,.824,.635],[1.42,.135,.415],.060).name='22b-curved-dash';
  surface(g,m.interior,24,8,(u,v)=>[
    (2*u-1)*.763,.825+.102*v,-1.074-.415*v
  ]).name='22b-rear-parcel-shelf';
  surface(g,m.interior,16,8,(u,v)=>[
    (2*u-1)*.773,.756+.175*v,-1.490
  ]).name='22b-luggage-divider';
  box(g,m.upholstery,[0,.435,-.91],[1.15,.144,.429],.053);
  box(g,m.upholstery,[0,.655,-1.092],[1.15,.355,.139],.065);
  surface(g,m.interior,18,8,(u,v)=>[(2*u-1)*.578,.202+.587*v,-1.167-.134*v])
    .name='22b-boot-bulkhead';
  for(const side of [-1,1])surface(g,m.interior,16,6,(u,v)=>[
    side*(.723-.044*u),.739+.167*v,-1.492+.995*u
  ],side<0).name='22b-quarter-trim';
  stiBuckets(g,m,stiScript);
  const driver=-.342;
  box(g,m.black,[driver,.893,.566],[.312,.145,.189],.054);
  stiDashboard(g,m);
  box(g,m.interior,[0,.492,.035],[.196,.235,.581],.032);
  rod(g,m.dark,[0,1.243,.307],screenPoint(true,0,.862),.012,10).name='22b-mirror-stem';
  box(g,m.dark,[0,1.234,.298],[.172,.047,.026],.015);
  box(g,silver(),[0,1.234,.282],[.148,.031,.006],.009);
}

export function subaru22bView(spec=SUBARU_22B_SPEC) {
  const view=newReferenceView(spec);
  const g=view.body,m=view.materials;
  m.paint.color.set('#15548b');
  m.paint.metalness=.34;
  m.upholstery.color.set('#1f528f');
  m.thread=finishMaterial('#c22d49','alcantara',.78);
  m.glass.color.set('#263844');
  m.glass.opacity=.45;
  m.windscreen.color.set('#33434e');
  m.windscreen.opacity=.39;
  m.privacyGlass.color.set('#24303c');
  m.privacyGlass.opacity=.61;
  m.lens.userData.nativeRole='lens';
  m.amber.emissiveIntensity=.022;
  for(const side of [-1,1]) {
    addSidePanels(g,m,spec,side);
    addCoupeCabin(g,m,side);
  }
  addUpperPanels(g,m);
  addBonnetDetails(g,m);
  const front=addFront(g,m),rear=addRear(g,m);
  addInterior(g,m);
  floorPanel(g,m.dark,.1505,.037,[
    [rearTub,-1.775],[rearTub,rearAxle+archRadius],[.690,rearAxle+archRadius],
    [.690,frontAxle-frontArchRadius],[innerWheelhouse,frontAxle-frontArchRadius],[innerWheelhouse,1.775]
  ]);
  Object.assign(view.root.userData,{
    nativeConstruction:{
      version:4,endClosureRevision:4,greenhouseClosureRevision:3,bodySurfaceRevision:3,
      automotiveFinishes:true,originalReferenceGeometry:true,realWindowApertures:true,geometryLettering:true
    },
    bodyRefinement:{
      version:4,style:'subaru22b',
      method:'Stock photo-matched coupe profile, rounded bumper returns, split lens optics and molded wing',
      preservedHardpoints:true
    },
    visualModel:{version:2,landmarks:SUBARU_22B_LANDMARKS},
    nativeFidelity:{version:4,factorySpokeProfile:'22b-17in-gold-BBS',bodyClearcoat:true,geometryLettering:true},
    endClosureSamples:[front,rear]
  });
  return view;
}

export const refineSubaru22b=(view,spec=view.spec)=>refineReferenceWheel(view,spec,forgedBBS);
