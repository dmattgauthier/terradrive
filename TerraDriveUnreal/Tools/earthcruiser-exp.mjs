// Original reconstruction of the single-cab 2022 EarthCruiser EXP98.
// Reference: the manufacturer's EC98 sales flyer and April 2022 platform release.
// No downloaded vehicle mesh, image texture, manufacturer CAD or browser edit.
// Source axes: X width, Y up from the ground, +Z forward; axle midpoint Z=0.
import * as T from '../../TerraDrive-v1.13/dist/vendor/three.module.js';
import {wheelFace} from './mounted-wheel.mjs';
import {floorPressing} from './formed-floor.mjs';
import {instrumentDial,instrumentDisplay} from './cabin-controls.mjs';
import {VEHICLES as BrowserVehicles} from '../../TerraDrive-v1.13/dist/src/vehicles.js';
import {VehicleView} from '../../TerraDrive-v1.13/dist/src/vehicle-view.js';
import {nativeGeometry as G,mergeStaticMeshes} from './vehicle-geometry.mjs';
import {box,mesh,surface,mappedPolygon,line,curve,station,lerp,clamp} from './body-surface.mjs';
import {expeditionWheel,nprFace,expProtection,nprDoor,nprTrim,coachWindows,expTail} from './exp98-hardware.mjs';
import {refineFactoryTire} from './vehicle-fidelity.mjs';

const IN=.0254,LB=.45359237,LBFT=1.3558179483;
export const EARTHCRUISER_EXP_LANDMARKS=Object.freeze({
  length:254*IN,width:83*IN,height:109*IN,roofRaisedHeight:133*IN,wheelbase:132.5*IN,
  tireRadius:37*IN/2,rimDiameter:17*IN,
  // Asymmetric overhangs and all sub-panel landmarks below are photo-fitted.
  frontZ:2.70,rearZ:2.70-254*IN,cabFrontZ:2.50,cabRearZ:.96,cabRoofY:2.53,
  houseFrontZ:.99,houseRearZ:-3.30,houseFloorY:.86,houseWallTopY:2.615,
  frontAxleZ:132.5*IN/2,rearAxleZ:-132.5*IN/2,
  cabHalfWidth:.997,houseHalfWidth:83*IN/2,estimatedMirrorWidth:2.50,
  drivingRoof:'closed',parameterStatus:'Published overall envelope/WB/tire/rim dimensions; body panel positions and overhang split are fitted estimates.'
});
export const EARTHCRUISER_EXP_SPEC={
  ...BrowserVehicles[3],id:'earthcruiser-exp',name:'EarthCruiser EXP',brand:'EarthCruiser',year:2022,
  trim:'EXP98 single cab / Isuzu NPR / 6.6 V8 / roof down',bodyStyle:'earthcruiser',color:'#e5e4dc',
  powertrain:'combustion',powerHP:350,torqueLbFt:425,torqueNm:425*LBFT,
  mass:5600,curbMass:5600,massStatus:'5600kg simulator operating-mass estimate; EC98 flyer supplies no curb weight.',
  length:254*IN,width:83*IN,height:109*IN,wheelbase:132.5*IN,track:1.78,trackFront:1.78,trackRear:1.78,
  tireSize:'37X13.50R17',tireRadius:37*IN/2,tireWidth:13.5*IN,tireType:'mud-terrain',stockPSI:55,stockPSIFront:55,stockPSIRear:60,
  pressureStatus:'Simulation cold-pressure setup for estimated axle loads, not a verified EC98 tire placard.',
  transmissionType:'automatic',transmissionName:'GM 6L90 6-speed automatic',gears:[4.027,2.364,1.532,1.152,.852,.667],reverseRatio:3.064,finalDrive:5.38,lowRatio:3.0,
  gearingStatus:'6L90 family ratios; final-drive and Atlas low ratio are simulator calibration, unverified for EXP98.',
  defaultMode:'2H',driveModes:['2H','4H','4L'],frontTorqueFraction:.5,
  features:{frontLocker:true,rearLocker:true,swayDisconnect:false,tractionControl:false,abs:true,hillDescent:false,winch:true},
  interlocks:{lowRangeMaxSpeed:1.34,lowRangeRequiresNeutral:true,lockerMaxSpeed:4.47,frontLockerModes:['4L'],rearLockerModes:['4L'],frontLockerRequiresRear:false},
  engine:{idleRPM:650,redlineRPM:5400,peakTorqueRPM:3800,peakPowerRPM:4500,curve:[[650,200],[1200,365],[2000,490],[3000,555],[3800,425*LBFT],[4500,350*745.699872/(4500*Math.PI/30)],[5400,350]],curveStatus:'Estimated interpolation through published350hp/425lb-ft; RPM landmarks are simulation estimates.'},
  suspension:{travel:.27,restLength:.48,springRate:78000,damping:9500,antiRoll:28000,frontType:'solid axle with leaf springs',rearType:'solid axle with leaf springs',parameterStatus:'Simulation wheel-rate/rest/travel/damping calibration, not measured EC98 suspension.'},
  frontWeightFraction:.45,cgHeight:1.12,clearance:.32,dragCoefficient:.66,
  geometryStatus:'Overall83x254x109in roof-down and132.5in WB are official; track, overhang split, CG and clearance are photo/physics estimates.',
  sources:['https://earthcruiser.com/wp-content/uploads/2023/11/EC98_Sales_Flyer-1.pdf','https://earthcruiser.com/earthcruiser-announces-next-generation-overland-vehicle-platform/'],
  notes:['2022 EXP98 Isuzu NPR/GM6.6L configuration; not the older Fuso/6.0L truck, dual cab or fixed-roof FX.','Atlas two-speed transfer case and Fusion axles with electronically locking differentials; manual locking front hubs.','Roof remains down for driving. Mass, pressure, CG, tire width, axle ratios and chassis responses are estimates, not real vehicle setup advice.']
};

function material(color,role,roughness=.5,metalness=0){
  const m=new T.MeshPhysicalMaterial({color,roughness,metalness,clearcoat:role==='paint'?1:0,clearcoatRoughness:.14,side:T.DoubleSide});
  m.userData.automotive=role;m.userData.automotiveOwner='earthcruiser';return m;
}
function palette(color){
  const m={paint:material(color||'#e5e4dc','paint',.25),whiteShell:material('#e6e5dd','paint',.40),black:material('#111719','plastic',.69),dark:material('#1d2426','plastic',.65),
    glossBlack:material('#11191d','black',.24),redPaint:material('#a92522','plastic',.65),chrome:material('#adb6b8','metal',.30,.84),satinMetal:material('#8b9599','satinMetal',.43,.73),grille:material('#292f32','plastic',.68),
    rubber:material('#101516','rubber',.94),tread:material('#171c1d','rubber',.97),rim:material('#141b20','wheel',.31,.65),brakeDisc:material('#687175','metal',.45,.80),
    interior:material('#444e53','plastic',.85),upholstery:material('#555e62','alcantara',.94),headliner:material('#a5aaa6','alcantara',.96),hardtop:material('#24292b','plastic',.83),badge:material('#c5c9c5','metal',.35,.64),
    screen:material('#14262d','black',.30),solar:material('#152838','plastic',.36),solarGrid:material('#667781','metal',.60,.35),canvas:material('#817e79','alcantara',.97),wood:material('#948773','plastic',.84)};
  for(const key of ['glass','windscreen','privacyGlass']){m[key]=new T.MeshPhysicalMaterial({color:key==='privacyGlass'?'#263338':'#3d4e55',roughness:.045,transparent:true,opacity:key==='privacyGlass'?.78:.40,depthWrite:false,side:T.DoubleSide,clearcoat:.45});m[key].userData.vehicleGlass=true;m[key].userData.nativeRole='glass';}
  for(const key of ['lens','redLens']){m[key]=new T.MeshPhysicalMaterial({color:key==='redLens'?'#a22529':'#9cb0b7',roughness:.07,transparent:true,opacity:key==='redLens'?.42:.16,depthWrite:false,side:T.DoubleSide,clearcoat:.7});m[key].userData.vehicleLampLens=true;m[key].userData.vehicleTintedLens=key==='redLens';}
  const emit=(color,intensity,role)=>{const x=new T.MeshStandardMaterial({color,roughness:.27,emissive:color,emissiveIntensity:intensity});x.userData.nativeRole=role;return x;};
  m.red=emit('#b82d27',.25,'brake');m.reverse=emit('#d4e1df',0,'reverse');m.white=emit('#dce3d6',.18,'');m.amber=emit('#dc9d31',.28,'');m.headlampCore=emit('#dce4df',0,'');m.headlampReflector=m.chrome.clone();
  for(const key of ['interior','upholstery','headliner','screen','wood'])m[key].userData.vehicleInterior=true;
  return m;
}
function rod(g,m,a,b,r=.008,n=12){const A=new T.Vector3(...a),B=new T.Vector3(...b),v=B.clone().sub(A),o=mesh(g,new T.CylinderGeometry(r,r,v.length(),n),m,A.clone().add(B).multiplyScalar(.5).toArray());o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());return o;}
function cylinder(g,m,p,r,d,axis='y',n=32){const o=mesh(g,new T.CylinderGeometry(r,r,d,n),m,p);if(axis==='x')o.rotation.z=Math.PI/2;if(axis==='z')o.rotation.x=Math.PI/2;return o;}
function round(points,r=.025,n=5){return G.roundedOutline(points.map(p=>[...p,0]),r,n).map(p=>p.slice(0,2));}
function inset(points,amount){const c=points.reduce((a,p)=>[a[0]+p[0],a[1]+p[1]],[0,0]).map(x=>x/points.length);return points.map(p=>p.map((v,i)=>lerp(v,c[i],amount)));}
function trimRing(g,m,outer,inner,map,flip=false){mappedPolygon(g,m,outer,map,[inner],flip,8);}
function aperture(g,m,contour,map,{flip=false,depth=.016,glass=m.glass,frame=.12}={}){
  const inner=inset(contour,frame),back=(u,v)=>{const p=map(u,v);return[p[0],p[1],p[2]];};
  trimRing(g,m.black,contour,inner,map,flip);
  const geo=mappedPolygon(g,glass,inner,back,[],flip,5);geo.name='exp98-real-glass-opening';return geo;
}

// Twelve-port black wheel and machined lip. The front axle dial is an
// additional runtime part. No fixed rotor inside the spinning dish.
export function earthCruiserRim(spec=EARTHCRUISER_EXP_SPEC){
  const g=new T.Group(),w=spec.tireWidth,r=17*IN/2,m=palette(spec.color);
  const profile=[[.96,-.455],[1.0,-.440],[1.01,-.405],[.955,-.365],[.93,-.335],[.93,-.15],[.86,-.10],[.86,.10],[.93,.15],[.93,.335],[.955,.365],[1.01,.405],[1.0,.440],[.96,.455],[.941,.41],[.912,.33],[.912,.15],[.842,.105],[.842,-.105],[.912,-.15],[.912,-.33],[.941,-.41],[.96,-.455]];
  const barrel=mesh(g,new T.LatheGeometry(profile.map(([a,b])=>new T.Vector2(a*r,b*w)),72),m.rim);barrel.rotation.z=Math.PI/2;
  barrel.geometry.normalizeNormals();
  barrel.name='earthcruiser-rim-with-closed-inner-barrel';
  barrel.userData.innerBarrelProfile=true;
  for(const s of [-1,1]){
    const face=wheelFace(g,s);
    expeditionWheel(face,m,s,w,r);
    mergeStaticMeshes(face);
  }
  g.userData.runningGearRevision=14;
  g.userData.wheelDesign='17in black twelve-port Method-style truck rim';return g;
}

function cab(view){
  const g=view.body,m=view.materials,L=EARTHCRUISER_EXP_LANDMARKS,half=L.cabHalfWidth,frontAxle=L.frontAxleZ,wy=view.spec.tireRadius;
  const frontZ=(x,y)=>station([[.70,2.47],[1.02,2.50],[1.40,2.47],[1.58,2.44],[2.43,2.18],[2.53,2.14]],y,1)-.112*(Math.abs(x)/half)**4
    +.027*(1-(x/half)**2)*Math.exp(-(((y-1.43)/.13)**2));
  const face=(x,y,off=0)=>[x,y,frontZ(x,y)+off];
  // Use a common station table on both sides of the A-pillar return.
  // The cheek must turn back, never cross behind the outer door skin.
  const roll=[[.700,.947,2.341],[1.020,.956,2.352],[1.40,.955,2.339],
    [1.58,.945,2.294],[1.93,.929,2.183],[2.390,.910,2.040],[2.505,.894,2.000]];
  const edge=Array.from({length:65},(_,i)=>{
    const y=lerp(roll[0][0],roll.at(-1)[0],i/64);
    return [station(roll,y,1),y,station(roll,y,2)];
  });
  const frontEdge=[...edge.map(([x,y])=>[x,y]),...edge.map(([x,y])=>[-x,y]).reverse()];
  const windshield=round([[-.914,1.60],[-.875,2.39],[-.809,2.46],[.809,2.46],[.875,2.39],[.914,1.60],[.799,1.54],[-.799,1.54]],.035,6);
  const grille=round([[-.617,.875],[.617,.875],[.617,1.142],[.411,1.208],
    [-.411,1.208],[-.617,1.142]],.016,5);
  const lamps=[-1,1].map(s=>{
    const loop=[[.622,.89],[.916,.896],[.928,1.372],[.904,1.390],[.622,1.271]];
    return round(loop.map(([x,y])=>[s*x,y]),.016,6);
  });
  mappedPolygon(g,m.paint,frontEdge,(x,y)=>face(x,y),[windshield,grille,...lamps],false,8).name='exp98-perforated-isuzu-cab-front';
  aperture(g,m,windshield,(x,y)=>face(x,y,-.002),{glass:m.windscreen,frame:.055});
  // Window reveal thickness, dashboard and a narrow painted cowl remain
  // separated; there is no opaque body panel behind the windscreen.
  for(let j=0;j<windshield.length;j++){const a=windshield[j],b=windshield[(j+1)%windshield.length];surface(g,m.black,4,2,(u,v)=>face(lerp(a[0],b[0],u),lerp(a[1],b[1],u),-.002-v*.028));}
  nprFace(g,m,face,grille,lamps,windshield);
  // Cab side sheets have a real open front arch and the NPR's downward
  // sweeping window sill. Their door seams run into the separate front cowl.
  for(const side of [-1,1]){
    const sx=(z,y)=>side*(half-.025*clamp((y-1.55)/.98,0,1)-.018*clamp((z-2.1)/.4,0,1)
      +.022*Math.exp(-(((y-1.40)/.29)**2))*Math.sin(clamp((z-.96)/1.52,0,1)*Math.PI)
      -.021*T.MathUtils.smoothstep(y,1.78,2.50));
    const sideMap=(z,y,off=0)=>[sx(z,y)+side*off,y,z];
    const lower=Array.from({length:73},(_,i)=>{
      const z=lerp(.96,roll[0][2],i/72),d=z-frontAxle;
      return [z,Math.max(.70,Math.abs(d)<.603?wy+.623*Math.sqrt(1-(d/.603)**2):.70)];
    });
    const outline=[...lower,...edge.slice(1).map(([,y,z])=>[z,y]),[.96,2.505]];
    const window=round([[1.107,1.836],[1.107,2.363],[1.178,2.419],[1.861,2.420],
      [1.939,2.380],[2.115,1.896],[2.159,1.613],[1.429,1.802]],.042,5);
    const pull=round([[1.085,1.194],[1.211,1.194],[1.211,1.434],[1.085,1.434]],.016,5);
    mappedPolygon(g,m.paint,outline,(z,y)=>sideMap(z,y),[window,pull],side>0,10).name='exp98-open-arch-cab-side';
    const corner=(u,v)=>{
      const [x,y,z]=edge[Math.round(v*64)],a=face(side*x,y),b=sideMap(z,y),control=[b[0],y,a[2]];
      return a.map((value,k)=>(1-u)**2*value+2*u*(1-u)*control[k]+u*u*b[k]);
    };
    surface(g,m.paint,12,64,corner,side<0).name='exp98-formed-cab-corner-'+side;
    // Split on the centerline. Both halves run continuously around the
    // front radius until they reach the top of the door.
    surface(g,m.paint,60,24,(u,v)=>{
      const k=u*60,lip=k<=48?face(side*roll.at(-1)[1]*k/48,2.505):corner((k-48)/12,1);
      const z=lerp(.96,lip[2],v);
      return [lerp(sx(.96,2.505)*u,lip[0],v),2.505+.025*(1-u**4)*Math.sin(Math.PI*v),z];
    },side>0);
    aperture(g,m,window,(z,y)=>sideMap(z,y,.002),{flip:side>0,glass:m.glass,frame:.058});
    const seam=round([[1.035,1.119],[1.035,2.389],[1.115,2.467],[1.91,2.465],
      [1.991,2.369],[2.222,1.714],[2.268,1.570],[2.282,.792],[2.240,.796],
      [2.121,.975],[1.959,1.091],[1.796,1.156],[1.539,1.159]],.017,4);
    line(g,m.dark,[...seam,seam[0]].map(([z,y])=>sideMap(z,y,.002)),.0025);
    nprDoor(g,m,sideMap,side,window,pull,lower);
    // Scrub bars protect the front corners and cross over the cab roof.
    curve(g,m.black,[[side*1.015,1.48,2.47],[side*1.015,2.37,2.24],[side*1.00,2.64,2.18],[side*.99,2.683,1.98],[side*.99,2.683,1.02]],.024);
    box(g,m.dark,[side*.823,2.519,1.943],[.073,.026,.093],.009);
    const marker=mesh(g,new T.SphereGeometry(1,20,10),m.amber,[side*.823,2.538,1.943]);
    marker.scale.set(.031,.033,.043);
  }
  box(g,m.headliner,[0,2.485,1.482],[1.776,.025,.979],.012);
  nprTrim(g,m,face);
  // Rear cab wall has a real crawl-through opening into the house.
  const pass=round([[-.51,1.18],[-.51,1.92],[.51,1.92],[.51,1.18]],.055,6);
  mappedPolygon(g,m.paint,[[-.965,.83],[-.965,2.50],[.965,2.50],[.965,.83]],(x,y)=>[x,y,.97],[pass],true,4);
  trimRing(g,m.dark,pass,inset(pass,.08),(x,y)=>[x,y,.964],true);
  // Broad frontal roof rack rails stay below the closed camper roof.
  for(const z of [1.09,1.46,1.85,2.18])rod(g,m.black,[-.994,2.674,z],[.994,2.674,z],.019);
  for(const side of [-1,1])for(const z of [1.09,1.85]){
    rod(g,m.dark,[side*.915,2.495,z],[side*.979,2.674,z],.020);
    box(g,m.black,[side*.918,2.514,z],[.061,.025,.111],.008);
  }
  // Seat both crossmembers in the pillars. Gussets sit above the cowl.
  rod(g,m.black,[-1.010,1.506,2.468],[1.010,1.506,2.468],.021);
  rod(g,m.black,[-1.010,2.548,2.241],[1.010,2.548,2.241],.019);
  for(const s of [-1,1]){
    rod(g,m.black,[s*.979,1.536,2.342],[s*1.012,1.536,2.463],.016);
    rod(g,m.black,[s*.980,2.548,2.183],[s*1.006,2.548,2.244],.019);
    rod(g,m.black,[s*.989,2.672,2.033],[s*.989,2.672,2.193],.019);
  }
  const bumper=round([[-.55,.548],[-.917,.641],[-.982,.701],[-.982,.879],
    [.982,.879],[.982,.701],[.917,.641],[.55,.548]],.027,6);
  const bumperFace=(x,y,offset=0)=>[x,y,2.679-.111*(Math.abs(x)/.987)**2.6
    -.041*(1-T.MathUtils.smoothstep(y,.548,.705))+offset];
  expProtection(g,m,bumper,bumperFace);
  for(let j=0;j<bumper.length;j++){
    const a=bumper[j],b=bumper[(j+1)%bumper.length];
    surface(g,m.dark,5,4,(u,v)=>{
      const x=lerp(a[0],b[0],u),y=lerp(a[1],b[1],u);
      return bumperFace(x*(1-.018*v),y,-.218*v);
    }).name='exp98-formed-front-bumper-return';
  }
  const apron=box(g,m.grille,[0,.553,2.365],[1.196,.034,.380],.009);
  apron.rotation.x=-.34;
  for(const x of [-.455,-.238,.238,.455])line(g,m.dark,[[x,.476,2.201],[x,.589,2.523]],.012);
  // Visible cab interior follows the large NPR glazing: two high-back seats,
  // low horizontal dash, steering wheel, console/cupholders and door cards.
  box(g,m.interior,[0,1.457,2.093],[1.77,.242,.34],.035);
  // Painted floor behind the axle, dash return and central engine tunnel.
  box(g,m.black,[0,1.034,1.607],[1.186,.049,1.248],.022);
  box(g,m.dark,[0,1.203,2.184],[1.753,.282,.182],.032);
  box(g,m.dark,[0,.969,1.596],[.644,.128,1.071],.028);
  box(g,m.dark,[0,1.552,2.038],[.40,.099,.014],.008);
  box(g,m.screen,[0,1.553,2.024],[.228,.071,.009],.005);
  instrumentDisplay(g,m.satinMetal,[0,1.553,2.017],[.228,.071],'status');
  box(g,m.dark,[.510,1.574,2.032],[.302,.115,.093],.019).name='exp98-driver-instrument-binnacle';
  for(const [x,radius,angle] of [[.437,.043,-1.28],[.573,.039,-.73]]){
    instrumentDial(g,{face:m.black,bezel:m.satinMetal,marks:m.headliner,center:[x,1.575,1.983],radius,angle});
  }
  for(const x of [-.70,-.50,.49,.70])box(g,m.black,[x,1.553,2.025],[.125,.057,.012],.006);
  for(const s of [-1,1]){
    box(g,m.upholstery,[s*.507,1.135,1.480],[.449,.110,.50],.045);
    surface(g,m.upholstery,32,28,(u,v)=>{
      const x=(u*2-1)*.222,bolster=.034*Math.exp(-(((Math.abs(x)-.178)/.043)**2));
      return[s*.507+x,1.187+.017*Math.sin(v*Math.PI)+bolster,lerp(1.25,1.73,v)];
    },true).name='exp98-contoured-seat-cushion-'+s;
    const seat=mesh(g,new T.SphereGeometry(1,44,32),m.upholstery),p=seat.geometry.attributes.position;
    const signed=(x,p)=>Math.sign(x)*Math.abs(x)**p;
    for(let i=0;i<p.count;i++){
      const qx=p.getX(i),qy=p.getY(i),qz=p.getZ(i),t=(signed(qy,.64)+1)*.5,x=signed(qx,.60)*(.224-.030*t),front=qz>0?.040*Math.exp(-(((Math.abs(x)-.165)/.046)**2))*Math.sin(t*Math.PI):0;
      p.setXYZ(i,s*.507+x,1.195+t*.645,1.187-.070*t+signed(qz,.67)*.071+front);
    }
    seat.geometry.computeVertexNormals();seat.name='exp98-formed-scheel-mann-seat-'+s;
    box(g,m.upholstery,[s*.507,1.928,1.115],[.268,.190,.136],.044);
    for(const dx of [-.073,.073])cylinder(g,m.satinMetal,[s*.507+dx,1.833,1.119],.005,.085,'y',12);
    // The cab sits over the front wheels. The outer seat rail bears on
    // the arched pressing and the inner one on the engine tunnel.
    box(g,m.dark,[s*.298,.959,1.449],[.124,.334,.392],.021);
    box(g,m.dark,[s*.501,1.120,1.456],[.486,.052,.407],.019);
    for(const x of [.323,.687])box(g,m.satinMetal,[s*x,1.149,1.455],[.028,.021,.403],.005);
    box(g,m.interior,[s*.926,1.455,1.58],[.049,.299,.77],.020);
    box(g,m.dark,[s*.873,1.570,1.44],[.07,.055,.30],.018);
    for(const y of [1.36,1.48,1.60])line(g,m.interior,[[s*.507-.135,y,1.258-(y-1.195)*.11],[s*.507+.135,y,1.258-(y-1.195)*.11]],.0008);
  }
  box(g,m.interior,[0,1.230,1.382],[.358,.29,.79],.045);
  box(g,m.dark,[0,1.410,1.372],[.258,.021,.42],.023);
  for(const z of [1.58,1.76])cylinder(g,m.black,[0,1.386,z],.050,.012,'y',32);
  rod(g,m.dark,[.15,1.32,1.63],[.15,1.48,1.66],.013);cylinder(g,m.black,[.15,1.49,1.66],.027,.045,'y',20);
  const steering=new T.Group();steering.position.set(.51,1.564,1.901);steering.rotation.x=-.35;g.add(steering);
  mesh(steering,new T.TorusGeometry(.156,.017,10,48),m.dark);box(steering,m.interior,[0,0,0],[.113,.095,.040],.018);
  rod(g,m.dark,[.510,1.564,1.909],[.510,1.503,2.041],.032).name='exp98-steering-column';
  for(const a of [.40,Math.PI-.40,Math.PI*1.5])rod(steering,m.dark,[0,0,0],[Math.cos(a)*.145,Math.sin(a)*.145,0],.014);
}

function house(view){
  const g=view.body,m=view.materials,L=EARTHCRUISER_EXP_LANDMARKS,half=L.houseHalfWidth,rear=L.houseRearZ,front=L.houseFrontZ,wy=view.spec.tireRadius,axle=L.rearAxleZ;
  // The molded end and side sheets meet at the same rounded edge station.
  const rearBlend=z=>1-T.MathUtils.smoothstep(z,rear,rear+.49);
  const shellLower=z=>.983+.074*rearBlend(z)+.009*T.MathUtils.smoothstep(z,front-.41,front);
  const skirtLower=z=>.648+.284*rearBlend(z)+.134*T.MathUtils.smoothstep(z,front-.43,front);
  // Keep the molded wall flat across the hatches. Tuck the underside into
  // the skirt below the body line so the wall doesn't acquire stamped dents.
  const w=(z,y)=>half-.033*T.MathUtils.smoothstep(y,2.46,2.62)
    -.032*(1-T.MathUtils.smoothstep(y,.73,shellLower(z)+.06))
    -.035*rearBlend(z)-.027*T.MathUtils.smoothstep(z,front-.15,front);
  const rearSetback=(x,y)=>.053*(Math.abs(x)/half)**3
    +.145*(1-T.MathUtils.smoothstep(y,.825,1.24));
  const tail=(x,y,depth=0)=>[x,y,rear+rearSetback(x,y)-depth];
  const rearWallTop=x=>2.615-.060*Math.abs(x)**8;
  const rearWallRows=64,skirtRows=8,skirtOffset=.004;
  // Both surfaces share the same edge heights. Long independent chords
  // otherwise cut through the curved rear corner at different depths.
  const rearWallEdge=Array.from({length:rearWallRows+1},(_,i)=>lerp(shellLower(rear),rearWallTop(1),i/rearWallRows));
  const rearSkirtEdge=Array.from({length:skirtRows+1},(_,i)=>lerp(skirtLower(rear),shellLower(rear)+.005,i/skirtRows));
  for(const side of [-1,1]){
    const map=(z,y,off=0)=>{
      const x=side*(w(z,y)+off);
      return [x,y,z+rearBlend(z)*rearSetback(x,y)];
    };
    const bottom=Array.from({length:105},(_,i)=>{
      const z=lerp(rear,front,i/104),d=z-axle;
      const arch=Math.abs(d)<.612?wy+Math.sqrt(.612**2-d*d):0;
      return [z,Math.max(shellLower(z),arch)];
    });
    const outline=[...bottom,[front,2.555],[front-.04,2.615],[rear+.06,2.615],
      ...rearWallEdge.slice(1).reverse().map(y=>[rear,y])];
    const windows=[[-2.581,2.239,.940,.418],[.347,2.239,.936,.418]].map(([z,y,w,h])=>
      [z,y,w,h,round([[z-w/2,y-h/2],[z+w/2,y-h/2],[z+w/2,y+h/2],[z-w/2,y+h/2]],.020,5)]);
    const door=round([[-1.213,1.034],[-.615,1.034],[-.615,2.414],[-1.213,2.414]],.022,5);
    const holes=windows.map(row=>row.at(-1));
    if(side<0)holes.push(door);
    mappedPolygon(g,m.whiteShell,outline,(z,y)=>map(z,y),holes,side>0,12).name='exp98-camper-wall-with-real-openings';
    coachWindows(g,m,map,side,windows,door);
    // Kinetic-mount skirts sit below the molded house; the rear tire has
    // an open arch and a flexible mudflap, never an opaque rectangular cover.
    const skirtBottom=Array.from({length:105},(_,i)=>{
      const z=lerp(rear,front,i/104),d=z-axle;
      return [z,Math.max(skirtLower(z),Math.abs(d)<.588?wy+Math.sqrt(.588**2-d*d):0)];
    });
    const skirtTop=[...bottom].reverse().map(([z,y])=>[z,y+.005]);
    const skirtOutline=[...skirtBottom,...skirtTop,...rearSkirtEdge.slice(1,-1).reverse().map(y=>[rear,y])];
    mappedPolygon(g,m.dark,skirtOutline,(z,y)=>map(z,y,skirtOffset),[],side>0,5)
      .name='exp98-shaped-camper-skirt';
    // Return the inner arch to the floor. The lower edge follows the same
    // circular cut as the skirt and stops where it meets the sill.
    surface(g,m.rubber,skirtBottom.length-1,6,(u,v)=>{
      const [z,y]=skirtBottom[Math.round(u*(skirtBottom.length-1))];
      return map(z,y+.012*v,skirtOffset-v*.406);
    },side<0);
    line(g,m.black,skirtBottom.map(([z,y])=>map(z,y+.006,.009)),.008);
    box(g,m.amber,map(-3.188,.934,.012),[.021,.038,.081],.006);
    const start=side>0?-1.064:-.624;
    line(g,m.black,[[side*1.025,.628,start],[side*1.025,.628,.571],[side*1.018,.690,.875]],.019);
    for(const k of [start,.379,.780])line(g,m.dark,[[side*.947,.717,k],[side*1.026,k>.6?.671:.628,k]],.017);
  }
  // Molded end walls and roof returns close the shell around the side sheets.
  surface(g,m.whiteShell,45,rearWallRows,(u,v)=>{
    const centered=2*u-1,y=lerp(shellLower(rear),rearWallTop(centered),v);
    return tail(centered*w(rear,y),y);
  },true).name='exp98-molded-rear-camper-closure';
  surface(g,m.whiteShell,45,8,(u,v)=>{
    const centered=2*u-1,y=rearWallTop(centered);
    const panel=tail(centered*w(rear,y),y);
    const gasket=[centered*1.010,2.615,rear+.025+.032*Math.abs(centered)**4];
    return panel.map((value,axis)=>lerp(value,gasket[axis],v));
  },true).name='exp98-rear-roof-gasket-return';
  surface(g,m.dark,40,skirtRows,(u,v)=>{
    const centered=2*u-1,y=lerp(rearSkirtEdge[0],rearSkirtEdge.at(-1),v);
    return tail(centered*(w(rear,y)+skirtOffset),y);
  },true).name='exp98-tapered-rear-skirt-return';
  const pass=round([[-.51,1.18],[-.51,1.92],[.51,1.92],[.51,1.18]],.055,6);
  mappedPolygon(g,m.whiteShell,[[-1.03,.985],[-1.03,2.555],[1.03,2.555],[1.03,.985]],(x,y)=>[x,y,front-.012],[pass],false,4);
  trimRing(g,m.dark,pass,inset(pass,.08),(x,y)=>[x,y,front-.028]);
  // Floor beams turn inboard either side of the rear axle. A pressed
  // housing rises under the kitchen and the opposite wall, allowing the
  // solid axle to articulate below the living quarters.
  floorPressing(g,m.interior,'exp98-house-floor',[
    [-3.135,.990,.888],[axle-.472,.987,.888],[axle-.405,.636,.888],
    [axle+.405,.636,.888],[axle+.472,.987,.888],[.935,.990,.888]
  ],.056);
  for(const s of [-1,1]){
    const tub=Array.from({length:43},(_,i)=>{
      const t=i*Math.PI/42;
      return [.468*Math.cos(t),.857+.240*Math.sin(t)**.76];
    });
    surface(g,m.interior,tub.length-1,8,(u,v)=>{
      const [z,y]=tub[Math.round(u*(tub.length-1))];
      return [s*lerp(.631,1.018,v),y+.018*Math.sin(v*Math.PI),axle+z];
    },s<0);
    mappedPolygon(g,m.interior,tub,(z,y)=>[s*.631,y,axle+z],[],s<0,2);
  }
  // The closed pop-top has an inset seam/gasket and a softly cambered cap,
  // not the tall fixed roof or raised fabric canopy of the FX/camping view.
  box(g,m.black,[0,2.625,-1.15],[2.084,.020,4.30],.035);
  box(g,m.whiteShell,[0,2.6825,-1.15],[2.1082,.125,4.322],.048);
  for(const side of [-1,1]){
    rod(g,m.whiteShell,[side*1.042,2.720,rear+.06],[side*1.042,2.720,front-.05],.013);
    for(const z of [-3.19,.875])box(g,m.dark,[side*1.05,2.554,z],[.028,.117,.060],.008);
  }
  // Five flush solar panels with bounded geometric cells, no photograph.
  for(let j=0;j<5;j++){
    const z=-2.83+j*.778;box(g,m.satinMetal,[0,2.752,z],[1.78,.012,.68],.010);box(g,m.solar,[0,2.762,z],[1.742,.008,.642],.005);
    for(let c=1;c<12;c++)box(g,m.solarGrid,[-.871+c*1.742/12,2.768,z],[.0017,.001,.636]);
    for(let r=1;r<4;r++)box(g,m.solarGrid,[0,2.768,z-.321+r*.642/4],[1.735,.001,.0017]);
  }
  // Rear utilities are asymmetric: storage box to vehicle left, covered
  // spare to vehicle right, paired upper brake/reverse/indicator lamps.
  expTail(g,m,tail,L.rearZ);
  // Camper fittings seen through the genuine side apertures. No raised-roof
  // headroom is invented while the vehicle is in its driving configuration.
  box(g,m.headliner,[0,2.555,-1.15],[1.93,.028,4.13],.012);
  box(g,m.whiteShell,[.72,1.338,-1.955],[.47,.418,1.94],.024);
  box(g,m.whiteShell,[.547,1.022,-1.955],[.124,.222,1.940],.011);
  for(const [z,length] of [[-2.548,.745],[-1.091,.211]]){
    box(g,m.whiteShell,[.776,1.022,z],[.348,.217,length],.010);
  }
  box(g,m.wood,[.72,1.565,-1.955],[.54,.040,1.96],.017);
  box(g,m.glossBlack,[.72,1.590,-1.78],[.44,.012,.45],.011);
  for(const z of [-1.65,-1.90])cylinder(g,m.grille,[.72,1.600,z],.068,.005,'y',32);
  box(g,m.chrome,[.72,1.588,-2.485],[.35,.013,.35],.022);
  curve(g,m.chrome,[[.86,1.59,-2.58],[.86,1.78,-2.58],[.81,1.82,-2.58],[.73,1.78,-2.58]],.009);
  for(const s of [-1,1]){box(g,m.whiteShell,[s*.72,1.132,.30],[.46,.50,1.13],.025);box(g,m.upholstery,[s*.72,1.403,.30],[.46,.101,1.14],.028);box(g,m.upholstery,[s*.925,1.598,.30],[.09,.40,1.14],.025);}
  box(g,m.wood,[0,1.51,.20],[.53,.040,.82],.020);cylinder(g,m.chrome,[0,1.18,.20],.035,.60,'y',16);
  box(g,m.upholstery,[0,1.607,-2.94],[1.89,.12,.57],.030);
}

function underbody(view){
  const g=view.body,m=view.materials;
  for(const s of [-1,1]){
    const path=[[-3.065,.430],[-1.557,.43],[.660,.430],[1.09,.315],[2.239,.315],[2.565,.375]];
    for(let i=1;i<path.length;i++){
      const [z,x]=path[i-1],[end,outer]=path[i];
      const rail=box(g,m.dark,[s*(x+outer)/2,.545,(z+end)/2],[.105,.21,Math.hypot(end-z,outer-x)+.008],.006);
      rail.rotation.y=s*Math.atan2(outer-x,end-z);
    }
    for(const z of [-2.9,-1.8,-.7,.4,1.5,2.2]){
      box(g,m.satinMetal,[s*(z>1?.315:.43),.445,z],[.126,.013,.048],.002);
    }
  }
  for(const z of [-2.95,-2.15,-1.01,.1,1.12,2.16])box(g,m.dark,[0,.553,z],[z>1?.712:.86,.077,.078],.005);
  box(g,m.satinMetal,[-.70,.575,-.25],[.48,.343,1.15],.065);box(g,m.dark,[.70,.585,-.25],[.45,.36,1.04],.035);
  for(const z of [-.66,.15])box(g,m.dark,[-.70,.574,z],[.49,.358,.032],.008);
  box(g,m.dark,[0,.644,1.61],[.63,.34,.65],.050);
  for(const x of [-.58,.58])cylinder(g,m.black,[x,.612,.70],.09,.37,'z',24);
  // Cab/house isolation blocks expose the kinetic mounting interface.
  for(const z of [-2.9,-2.264,-1.096,-.22,.78]){
    box(g,m.dark,[0,.695,z],[1.384,.090,.177],.014);
    for(const x of [-.599,.599]){
      box(g,m.dark,[x,.765,z],[.15,.095,.23],.008);
      box(g,m.rubber,[x,.837,z],[.16,.051,.24],.008);
    }
  }
}

/** Export adapter. Do not run generic bodyRefinement on this new style. */
export function buildEarthCruiser(spec=EARTHCRUISER_EXP_SPEC){
  const scene=new T.Scene(),root=new T.Group(),body=new T.Group(),materials=palette(spec.color);
  root.name='vehicle-chassis-earthcruiser-exp98';body.name='earthcruiser-exp98-original-body';scene.add(root);root.add(body);
  body.position.set(0,-spec.cgHeight,(.5-spec.frontWeightFraction)*spec.wheelbase);
  const view={spec,scene,root,body,materials,wheels:[],links:[],driveLinks:[],lamps:[],_wheel:VehicleView.prototype._wheel};
  for(let i=0;i<4;i++){const wheel=view._wheel();scene.add(wheel.root);view.wheels.push(wheel);}
  cab(view);house(view);underbody(view);
  // Batch by material only after openings, split body seams and trim are built.
  mergeStaticMeshes(body);
  root.userData.nativeConstruction={version:3,bodySurfaceRevision:16,automotiveFinishes:true,originalReferenceGeometry:true,sourceConfiguration:'2022 EXP98 single-cab Isuzu NPR GM6.6V8',cabOver:true,closedPopTop:true,asymmetricOverhangs:true,realWindowApertures:true,geometryLettering:true};
  root.userData.bodyRefinement={version:26,style:'earthcruiser',method:'Original formed cab-over, deeper NPR front-sheet crown and rolled corners, molded camper shell',preservedHardpoints:true};
  root.userData.visualModel={type:'Original primary-reference reconstruction; no OEM CAD',version:14,landmarks:EARTHCRUISER_EXP_LANDMARKS};
  root.userData.nativeFidelity={version:3,splitTireAndRim:true,factorySpokeProfile:'Method-style twelve-port',bodyClearcoat:true,geometryLettering:true,matchingCoveredSpare:true,measuredManufacturerCAD:false};
  view.dispose=()=>{const gs=new Set(),ms=new Set();for(const group of [root,...view.wheels.map(w=>w.root)])group.traverse(o=>{if(o.geometry)gs.add(o.geometry);if(o.material)for(const mat of Array.isArray(o.material)?o.material:[o.material])ms.add(mat);});view.wheels.forEach(w=>w.deformation?.dispose?.());gs.forEach(x=>x.dispose());ms.forEach(x=>x.dispose());scene.clear();};
  return view;
}

/** Use instead of refineVehicle: preserve the original cab and Method wheel. */
export function refineEarthCruiser(view,spec=view.spec){
  // Use the established carcass and a separate truck rim.
  for(const wheel of view.wheels){
    refineFactoryTire(wheel,spec,view.materials);
    wheel.rimSpin.clear();wheel.rimSpin.add(earthCruiserRim(spec));
    wheel.root.userData.factoryWheelRevision=3;
  }
  for(const [key,mat]of Object.entries(view.materials)){if(!mat?.isMaterial)continue;mat.userData.nativeRole=key==='red'?'brake':key==='reverse'?'reverse':mat.userData.vehicleGlass?'glass':mat.userData.vehicleLampLens?'lens':['paint','whiteShell'].includes(key)?'paint':['rubber','tread'].includes(key)?'rubber':mat.userData.nativeRole||'';}
  Object.assign(view.root.userData.nativeFidelity,{upgradeTireBeads:true,formedCarcass:true,beveledTread:true});
  return{tire:view.wheels[0].tireShape,rim:view.wheels[0].rimSpin};
}
