// Original contemporary Grave Digger interpretation from Monster Jam photographs.
// Official class dimensions and tires anchor scale; chassis/body stations are estimates.
import {combustionParts} from './combustion-parts.mjs';
import {T,mesh,box,surface,mappedPolygon,line,curve,lerp,station,roundedContour,panelReturn,newReferenceView,finishMaterial,rod,cylinder,ring,pane,refineReferenceWheel} from './reference-vehicle-kit.mjs';
import {monsterWheel,monsterTire} from './monster-wheels.mjs';
import {printedSkin,fourIntoOne,coolingPack,pennant,bellyPlates} from './monster-hardware.mjs';
import {relief,oval,turned} from './formed-trim.mjs';
import {inscription} from './casting.mjs';
import {drawPanel,drawRoof} from './grave-art.mjs';
import {moldedOptic} from './vehicle-optics.mjs';
export const GRAVE_DIGGER_SPEC={id:'grave-digger',name:'Grave Digger',brand:'Monster Jam',year:2024,trim:'Supercharged methanol V8 / tube chassis / 66-inch tires',bodyStyle:'monster',monsterTruck:1,droopTravel:.42,wheelInertia:48,color:'#111518',powertrain:'combustion',fuelCapacityGallons:30,bodyWidthM:2.0,powerHP:1500,torqueNm:2000,torqueLbFt:2000/1.3558179483,mass:12000*.45359237,curbMass:12000*.45359237,length:17*.3048,width:12.5*.3048,height:10.5*.3048,wheelbase:3.50,track:2.72,trackFront:2.72,trackRear:2.72,frontWeightFraction:.5,cgHeight:1.45,clearance:.65,tireSize:'66X43R25',tireRadius:66*.0254/2,tireWidth:43*.0254,rearTireWidth:43*.0254,tireType:'mud-terrain',rimDiameterInches:25,stockPSI:23,stockPSIFront:23,stockPSIRear:23,transmissionType:'automatic',transmissionName:'Two-speed racing automatic',gears:[1.8,1],reverseRatio:1.8,finalDrive:12,lowRatio:1,defaultMode:'4H',driveModes:['4H'],frontTorqueFraction:.5,dragCoefficient:.70,topSpeedMPH:75,features:{frontLocker:true,rearLocker:true,swayDisconnect:false,tractionControl:false,abs:false,hillDescent:false},engine:{idleRPM:1200,redlineRPM:8500,peakTorqueRPM:5000,peakPowerRPM:7500,curve:[[1200,550],[2500,1250],[4000,1800],[5000,2000],[6500,1820],[7500,1424.2],[8500,1050]],curveStatus:'Simulator curve through representative 1500 hp class output, not a measured Grave Digger dyno'},suspension:{travel:.762,droopTravel:.42,restLength:.94,springRate:105000,damping:12000,antiRoll:14000,frontType:'four-link solid axle with nitrogen shocks',rearType:'four-link solid axle with nitrogen shocks',parameterStatus:'Official class 30-inch travel; estimated spring/damper calibration'},notes:['Reference reconstruction of the modern black/green 1951 Chevy-panel-wagon-inspired body with exposed green tube cage, rear engine and red headlights.','Official class approximate envelope, 12000-pound mass, 1500 hp, 66x43-inch tires and 30-inch travel. Exact chassis number, wheelbase, track, CG, torque, fuel capacity and gearing are estimates.','Stock 66-inch monster tires are retained; the passenger/off-road 50-inch conversion limit does not shrink this truck. Independent rear-steer control is simplified to speed-sensitive coordinated rear steering.'],sources:['https://www.monsterjam.com/en-us/truck/grave-digger/','https://www.monsterjam.com/en-gb/monster-jam-101/']};
const tailZ=-2.24;
const roofFront=.16;
const cowlZ=.68;
const noseZ=2.39;
const gauss=(x,center,width)=>Math.exp(-(((x-center)/width)**2));
const mix=(a,b,t)=>a.map((value,axis)=>lerp(value,b[axis],t));

export const GRAVE_DIGGER_LANDMARKS={
  overallLength:5.1816,overallWidth:3.81,height:3.2004,wheelbase:3.50,
  tireDiameter:1.6764,tireWidth:1.0922,bodyFrontZ:noseZ,bodyRearZ:tailZ,
  bodyWidth:1.98,estimated:true
};

// Black-and-green 2024 fiberglass shell. The lower rear edge follows the
// tire cutout, while the roof rounds down and in toward the open tail.
const roofStations=[
  [tailZ,.796,3.015],[-2.10,.868,3.098],[-1.70,.937,3.161],
  [-.85,.941,3.190],[-.36,.915,3.195],[.03,.858,3.161],[roofFront,.825,3.104]
];
const rockerStations=[
  [tailZ,2.311],[-2.01,2.275],[-1.70,2.413],[-1.39,2.262],
  [-1.13,1.985],[-.68,1.907],[.11,1.910],[.45,1.973],[cowlZ,2.091]
];
const sideWindow=roundedContour([[-.523,2.515],[.527,2.505],[.121,2.904],[-.493,2.990]],.049,9);
const low=z=>station(rockerStations,z,1);
const roofRoll=z=>.157+.052*(1-T.MathUtils.smoothstep(z,tailZ,-.57));
const top=z=>z<=roofFront?station(roofStations,z,2)-roofRoll(z):
  lerp(roofStations.at(-1)[2]-.157,2.467,(z-roofFront)/(cowlZ-roofFront));
const sideWidthStations=[...roofStations,[cowlZ,.765,2.624]];
const width=z=>station(sideWidthStations,z,1);

// The fiberglass corners fold in together above the rear axle.
const tailTuck=(x,y,z)=>z+(1-T.MathUtils.smoothstep(z,tailZ,-1.68))*(
  .046*(Math.abs(x)/.9)**2+.073*(1-T.MathUtils.smoothstep(y,2.26,2.66)));
function roofPoint(u,z) {
  const a=(2*u-1)*Math.PI/2;
  const x=Math.sin(a)*width(z),y=station(roofStations,z,2)-roofRoll(z)*(1-Math.cos(a));
  return [x,y,tailTuck(x,y,z)];
}

export function graveSidePaintBase(side,z,y) {
  const t=(y-low(z))/(top(z)-low(z));
  const bulge=.029*Math.sin(Math.PI*t)-.042*(1-t)**2;
  const x=side*(width(z)+bulge);
  return [x,y,tailTuck(x,y,z)];
}

const hoodStations=[
  [cowlZ,.765,2.473,.118],[.94,.725,2.456,.158],
  [1.45,.654,2.403,.190],[1.98,.565,2.323,.196],
  [2.26,.505,2.228,.170],[noseZ,.467,2.116,.111]
];

export function graveHoodPaintBase(x,z) {
  const width=station(hoodStations,z,1);
  const u=x/width;
  const crown=station(hoodStations,z,3)*(1-u*u);
  const corner=.107*u*u*T.MathUtils.smoothstep(z,1.70,noseZ);
  return [x,station(hoodStations,z,2)+crown,z-corner];
}

function hoodPoint(u,z) {
  return graveHoodPaintBase((2*u-1)*station(hoodStations,z,1),z);
}

const fenderStations=[
  [.58,.712,.871,2.422,2.154],[.92,.675,.951,2.409,2.195],
  [1.31,.638,.987,2.418,2.223],[1.73,.571,1.000,2.382,2.203],
  [2.12,.519,.968,2.318,2.157],[2.384,.476,.909,2.212,2.059]
];
function fenderPoint(side,u,t) {
  const z=lerp(fenderStations[0][0],fenderStations.at(-1)[0],u);
  const a=t*Math.PI/2;
  const inner=station(fenderStations,z,1),outer=station(fenderStations,z,2);
  return [
    side*lerp(inner,outer,Math.sin(a)),
    lerp(station(fenderStations,z,4),station(fenderStations,z,3),Math.cos(a)),
    z-.058*t*t*T.MathUtils.smoothstep(z,1.79,noseZ)
  ];
}


function paintNormal(base,u,v,flip){const e=.00001,du=new T.Vector3(...base(u+e,v)).sub(new T.Vector3(...base(u-e,v))),dv=new T.Vector3(...base(u,v+e)).sub(new T.Vector3(...base(u,v-e)));return du.cross(dv).normalize().multiplyScalar(flip?-1:1);}
function smoothPath(points,steps=32,closed=false){const c=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(p[0],p[1],0)),closed,'centripetal');return Array.from({length:steps+(closed?0:1)},(_,i)=>{const p=c.getPoint(i/steps);return[p.x,p.y];});}
const triangleArea=([a,b,c])=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);

function clipPaintOpening(artwork,opening) {
  const geometry=artwork.geometry;
  const {index,attributes:{uv}}=geometry;
  const points=Array.from({length:uv.count},(_,i)=>[uv.getX(i),uv.getY(i)]);
  const winding=Math.sign(T.ShapeUtils.area(opening.map(p=>new T.Vector2(...p))));
  const edges=opening.map(([x,y],i)=>{
    const [nextX,nextY]=opening[(i+1)%opening.length];
    const length=Math.hypot(nextX-x,nextY-y);
    // Leave a 2 mm margin for the paint's outward normal offset.
    return ([px,py])=>winding*((nextX-x)*(py-y)-(nextY-y)*(px-x))/length+.002;
  });
  const keptPoints=[],keptIndices=[],pointIds=new Map();
  let trimmed=false;
  const emit=triangle=>{
    if(Math.abs(triangleArea(triangle))<1e-12)return;
    for(const point of triangle){
      if(!pointIds.has(point)){
        pointIds.set(point,keptPoints.length);
        keptPoints.push(point);
      }
      keptIndices.push(pointIds.get(point));
    }
  };
  for(let i=0;i<index.count;i+=3) {
    let inside=[points[index.getX(i)],points[index.getX(i+1)],points[index.getX(i+2)]];
    if(edges.some(distance=>inside.every(point=>distance(point)<=0))){
      emit(inside);
      continue;
    }
    trimmed=true;
    // The aperture is convex. Keep the part outside each edge and pass
    // only the remainder to the next edge. The final remainder is the hole.
    for(const distance of edges) {
      if(inside.length<3)break;
      const next=[],outside=[];
      let previous=inside.at(-1),previousDistance=distance(previous);
      for(const point of inside) {
        const currentDistance=distance(point);
        if((previousDistance<0)!==(currentDistance<0)){
          const crossing=mix(previous,point,previousDistance/(previousDistance-currentDistance));
          next.push(crossing);
          outside.push(crossing);
        }
        (currentDistance<0?outside:next).push(point);
        previous=point;
        previousDistance=currentDistance;
      }
      for(let j=1;j+1<outside.length;j++)emit([outside[0],outside[j],outside[j+1]]);
      inside=next;
    }
  }
  if(!trimmed)return;
  const {base,offset,flip}=artwork.userData.gravePaint;
  const positions=[],normals=[];
  for(const point of keptPoints) {
    const normal=paintNormal(base,...point,flip);
    positions.push(...new T.Vector3(...base(...point)).addScaledVector(normal,offset).toArray());
    normals.push(...normal.toArray());
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(keptPoints.flat(),2));
  geometry.setIndex(keptIndices);
}

function paintStroke(g,m,points,width,base,flip,name,layer=0){
 // A conforming ribbon grid avoids the long, near-collinear ear triangles
 // produced by triangulating a thin curved outline as one large polygon.
 const rows=[];for(let i=0;i<points.length-1;i++){const a=points[i],b=points[i+1],steps=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.014));for(let j=0;j<steps;j++)rows.push({q:a.map((v,k)=>lerp(v,b[k],j/steps)),t:(i+j/steps)/(points.length-1)});}rows.push({q:points.at(-1),t:1});
 const widest=Math.max(...rows.map(row=>typeof width==='function'?width(row.t):width)),columns=Math.max(1,Math.ceil(widest/.018)),stride=columns+1;
 const offset=.0008+layer*.0002,p=[],n=[],uv=[],ix=[];
 for(let i=0;i<rows.length;i++){const a=rows[Math.max(0,i-1)].q,b=rows[Math.min(rows.length-1,i+1)].q,d=Math.hypot(b[0]-a[0],b[1]-a[1]),r=(typeof width==='function'?width(rows[i].t):width)*.5;
  for(let column=0;column<=columns;column++){const side=lerp(-1,1,column/columns),q=[rows[i].q[0]-side*(b[1]-a[1])/d*r,rows[i].q[1]+side*(b[0]-a[0])/d*r],normal=paintNormal(base,...q,flip),v=new T.Vector3(...base(...q)).addScaledVector(normal,offset);p.push(...v.toArray());n.push(...normal.toArray());uv.push(...q);}
 }
 for(let i=0;i<rows.length-1;i++)for(let column=0;column<columns;column++)for(const ids of [[i*stride+column,i*stride+column+1,(i+1)*stride+column],[i*stride+column+1,(i+1)*stride+column+1,(i+1)*stride+column]]){const det=triangleArea(ids.map(j=>uv.slice(j*2,j*2+2)));if(Math.abs(det)<1e-12)continue;if((det>0)===flip)[ids[1],ids[2]]=[ids[2],ids[1]];ix.push(...ids);}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('normal',new T.Float32BufferAttribute(n,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix);
 const o=mesh(g,geo,m);o.name='grave-painted-'+name;o.castShadow=false;o.userData.gravePaint={base,offset,flip};return o;
}
const titleGlyphs={
 A:[[[0,0],[.5,1],[1,0]],[[.23,.43],[.77,.43]]],D:[[[0,0],[0,1],[.62,1],[1,.75],[1,.25],[.62,0],[0,0]]],
 E:[[[1,1],[0,1],[0,0],[1,0]],[[0,.52],[.78,.52]]],G:[[[1,.82],[.8,1],[.2,1],[0,.75],[0,.25],[.2,0],[1,0],[1,.48],[.57,.48]]],
 I:[[[.5,0],[.5,1]]],R:[[[0,0],[0,1],[.75,1],[1,.78],[.75,.55],[0,.55]],[[.50,.55],[1,0]]],V:[[[0,1],[.5,0],[1,1]]]
};

// Curved strips and disks have a regular parameter domain. Sampling that
// domain keeps vertices on the shell without subdividing long polygon ears.
function paintGrid(g,material,base,flip,name,layer,columns,rows,domain) {
  const offset=.0008+layer*.0002;
  const coordinates=[],positions=[],normals=[],indices=[];
  for(let row=0;row<=rows;row++) {
    for(let column=0;column<=columns;column++) {
      const point=domain(column/columns,row/rows);
      const normal=paintNormal(base,...point,flip);
      const position=new T.Vector3(...base(...point)).addScaledVector(normal,offset);
      coordinates.push(point);
      positions.push(...position.toArray());
      normals.push(...normal.toArray());
    }
  }
  const triangle=(a,b,c)=>{
    const p=coordinates[a],q=coordinates[b],r=coordinates[c];
    const area=(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
    if(Math.abs(area)<1e-12)return;
    indices.push(a,...((area>0)!==flip?[b,c]:[c,b]));
  };
  const stride=columns+1;
  for(let row=0;row<rows;row++) {
    for(let column=0;column<columns;column++) {
      const a=row*stride+column,b=a+1,c=a+stride,d=c+1;
      triangle(a,b,c);
      triangle(b,d,c);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(coordinates.flat(),2));
  geometry.setIndex(indices);
  const artwork=mesh(g,geometry,material);
  artwork.name='grave-painted-'+name;
  artwork.castShadow=false;
  artwork.userData.gravePaint={base,offset,flip};
  return artwork;
}
function paintWords(g,inks,text,project,base,flip) {
  for(const [material,width,layer] of inks) {
    for(const [i,letter] of [...text].entries()) {
      for(const path of titleGlyphs[letter]||[]) {
        const points=path.map(([x,y])=>project(i,x,y));
        for(let segment=1;segment<points.length;segment++) {
          const a=points[segment-1],b=points[segment];
          const extension=Math.min(.37,width*.37/Math.hypot(b[0]-a[0],b[1]-a[1]));
          const start=mix(a,b,segment>1?-extension:0);
          const end=mix(a,b,segment<points.length-1?1+extension:1);
          paintStroke(g,material,[start,end],width,base,flip,'wordmark',layer);
        }
      }
    }
  }
}

function sidePrint(){
  const sill=x=>3200-1000*low(x*.001-2.27);
  return printedSkin('TD_PanelNight',()=>drawPanel(sill));
}

function paintSide(g,inks,side) {
  const firstPaint=g.children.length;
  const base=(z,y)=>graveSidePaintBase(side,z,y);
  const flip=side>0;
  // Fine violet keylines continue across the darker airbrushed trails.
  // The lower ones follow the wheel cutout and skirt the two large motifs.
  for(let j=0;j<6;j++){
    const path=smoothPath([
      [-2.16,2.495+j*.045],[-1.95,2.531+j*.046],[-1.67,2.507+j*.046],
      [-1.35,2.460+j*.019],[-1.05,2.425+j*.023],[-.74,2.361+j*.024],
      [-.46,2.315+j*.031],[-.18,2.342+j*.022],[.067,2.287+j*.021]
    ].map(([z,y])=>[z,y+.039*Math.sin(6.4*z+j*1.16)]),75);
    paintStroke(g,j%3?inks.purple:inks.violet,path,
      t=>.002+.009*Math.sin(t*Math.PI)**.69*(.69+.31*Math.sin(25*t+j*1.64)),
      base,flip,'spectral-trail',1);
  }
  const title='GRAVE DIGGER';
  const start=-2.119,span=1.074;
  paintWords(g,[[inks.black,.065,1],[inks.red,.055,2],[inks.bone,.0295,3]],title,(i,x,y)=>{
    const t=(i+.76*x+.12*y)/title.length;
    const z=start+span*(side>0?1-t:t);
    return [z,top(z)-.221+.130*y-.004*Math.sin(i*13.8)];
  },base,flip);
  for(const artwork of g.children.slice(firstPaint))clipPaintOpening(artwork,sideWindow);
}

function paintFlames(g,inks) {
  for(const [ink,name,edge,layer] of [
    [inks.yellow,'nose-flame-rim',0,0],
    [inks.flame,'nose-flame-fill',.012,1]
  ])paintGrid(g,ink,graveHoodPaintBase,true,name,layer,128,30,(u,t)=>{
    const side=2*u-1;
    const rear=2.10+.036*Math.cos(10*u*Math.PI)+.058*side*side+edge;
    const front=2.384-.021*side*side-edge*.32;
    const z=lerp(rear,front,t);
    return [side*(.968-edge)*station(hoodStations,z,1),z];
  });
  for(const side of [-1,1]) {
    const tips=[
      [[.068,2.243],[.085,1.995],[.044,1.823],[.092,1.655],[.057,1.413]],
      [[.219,2.231],[.211,2.035],[.254,1.882],[.192,1.694],[.203,1.457],[.177,1.222]],
      [[.393,2.249],[.353,2.057],[.397,1.928],[.350,1.758],[.364,1.563],[.310,1.360]]
    ];
    for(const tip of tips) {
      const path=smoothPath(tip.map(([x,z])=>[side*x,z]),54);
      for(const [ink,base,layer] of [[inks.yellow,.108,2],[inks.flame,.091,3]]) {
        paintStroke(g,ink,path,t=>base*(1-t)**.64,graveHoodPaintBase,true,'bonnet-flame',layer);
      }
    }
    const fender=(u,t)=>fenderPoint(side,u,t);
    for(const [layer,ink] of [inks.yellow,inks.flame].entries()){
      paintGrid(g,ink,fender,side<0,'front-flame',layer,44,16,(u,t)=>{
        const w=lerp(.014,.985,u);
        const aft=.748+.067*Math.cos(3.4*Math.PI*w)+.029*Math.cos(7.6*w)+.008*layer;
        return [lerp(aft,.999,t),w];
      });
    }
    for(const points of [
      [[.930,.74],[.820,.64],[.676,.48],[.544,.68],[.379,.56],[.188,.39]],
      [[.922,.42],[.778,.29],[.634,.27],[.535,.17],[.388,.23]]
    ]) {
      const path=smoothPath(points,38);
      for(const [ink,width,layer] of [[inks.yellow,.148,2],[inks.flame,.121,3]]) {
        paintStroke(g,ink,path,t=>width*(1-t)**.66,fender,side<0,'fender-flame',layer);
      }
    }
  }
  // The tapered center stripe and short trailing bands follow the hood crown.
  for(const [ink,scale,layer] of [[inks.red,1,4],[inks.stripe,.88,5]]) {
    paintGrid(g,ink,graveHoodPaintBase,true,'bonnet-center-stripe',layer,12,96,(u,t)=>{
      const z=lerp(1.117,2.342,t);
      return [(2*u-1)*lerp(.109,.057,t)*scale,z];
    });
    for(const z of [.840,.928,1.017]) {
      paintGrid(g,ink,graveHoodPaintBase,true,'bonnet-stripe-band',layer,12,4,(u,t)=>{
        const x=(2*u-1)*.109*scale;
        return [x,z+lerp(-.021,.021,t)*scale+.036*(1-(x/.109)**2)];
      });
    }
  }
}

function paintRoof(g,inks) {
  const map=(u,z)=>roofPoint((u+1)/2,z);
  // The roof reads from the rear of the truck with the hood ahead.
  for(const [line,z] of [['GRAVE',-.666],['DIGGER',-1.026]]) {
    paintWords(g,[[inks.red,.058,1],[inks.bone,.036,2]],line,(i,x,y)=>[
      Math.asin((.5-(i+.78*x+.13*y)/line.length)*1.765)*2/Math.PI,z+.251*y
    ],map,true);
  }
  for(const [ink,layer,inset] of [[inks.yellow,0,0],[inks.flame,1,.012]]) {
    paintGrid(g,ink,map,true,'roof-leading-flame',layer,80,22,(u,t)=>{
      const edge=2*u-1;
      const rear=-.088+.024*Math.cos(u*14*Math.PI)+.049*edge*edge+inset;
      return [edge*(.746-inset),lerp(rear,.147-inset*.23,t)];
    });
    for(const [index,x] of [-.64,-.445,-.235,0,.235,.445,.64].entries()) {
      const depth=.305+.048*(index%3);
      const tip=smoothPath([[x,.030],[x-.024,-.092],[x+.024,-.178],[x-.016,-depth]],36);
      paintStroke(g,ink,tip,t=>(.110-1.7*inset)*(1-t)**.63,map,true,'roof-flame-tip',layer+2);
    }
  }
}

function addChassis(g,m,green) {
  // Draw the lower rails inboard as they approach each axle. At full
  // hydraulic steer the inner shoulder of a 66-inch tire sweeps back into
  // the formerly straight frame rails. Upper roll-cage pickups are retained.
  const bays=[
    [-2.16,.323,.985,.456,1.525],[-1.56,.309,.896,.413,1.857],
    [-.89,.350,.775,.507,1.718],[-.12,.689,.775,.707,1.751],
    [.67,.436,.835,.612,1.842],[1.44,.276,.959,.407,1.949],[2.073,.282,1.143,.390,1.899]
  ];
  const rearMetal=m.satinMetal.clone(),rearCollar=m.dark.clone(),rearHose=m.black.clone();
  rearMetal.userData.nativeRole=rearCollar.userData.nativeRole=rearHose.userData.nativeRole='rearReservoir';
  const point=(bay,side,upper)=>[side*bay[upper?3:1],bay[upper?4:2],bay[0]];
  for(const side of [-1,1]) {
    for(let i=0;i<bays.length;i++) {
      const bay=bays[i];
      rod(g,green,point(bay,side,false),point(bay,side,true),.033);
      if(i===0)continue;
      const prior=bays[i-1];
      for(const upper of [false,true])rod(g,green,point(prior,side,upper),point(bay,side,upper),.036);
      rod(g,green,point(prior,side,i%2===0),point(bay,side,i%2!==0),.031);
      if(i!==3)rod(g,green,point(prior,side,i%2!==0),point(bay,side,i%2===0),.028);
    }
    const rearFoot=[side*.422,1.733,-1.65],rearHoop=[side*.778,2.996,-.69];
    const frontHoop=[side*.730,2.979,.139],frontFoot=[side*.581,1.825,.786];
    for(const [a,b,r] of [
      [rearFoot,rearHoop,.037],[rearHoop,frontHoop,.036],[frontHoop,frontFoot,.036],
      // Keep the driver's exit clear. The diagonals meet at the sill
      // below the aperture, then continue up the B pillar.
      [[side*.676,1.702,-.31],[side*.741,2.458,-.561],.035],
      [[side*.741,2.458,-.561],rearHoop,.036],
      [[side*.676,1.702,-.31],[side*.708,2.456,.477],.032],
      [[side*.612,1.842,.67],[side*.741,2.458,-.561],.032],
      [[side*.741,2.458,-.561],[side*.708,2.456,.477],.029],
      [[side*.406,1.772,1.39],[side*.725,2.409,.532],.032],
      [[side*.423,1.509,-2.13],[side*.458,1.990,-1.690],.031],
      [[side*.458,1.990,-1.690],[side*.755,2.413,-1.155],.031]
    ])rod(g,green,a,b,r);
    // The paired damper eyes share these four stations with the animated
    // nitrogen assemblies. At the rear the bridge sits on the fan triangulation.
    for(const front of [false,true]){
      const sign=front?1:-1,x=side*(front?.305:.390),z=sign*1.750,y=1.992;
      const pin=(d=0)=>[x,y+.067,z+d];
      rod(g,green,pin(-.119),pin(.119),.029,14).name='monster-top-bridge';
      for(const a of [-1,1]){
        const h=z+.067*a;
        rod(g,m.dark,[x-.050,y,h],[x+.050,y,h],.014,14).name='monster-top-pivot';
        for(const s of [-1,1]){
          const foot=x+s*.034;
          rod(g,green,[foot,y,h],[foot,y+.067,h],.022,12).name='monster-mount-ear';
          rod(g,m.satinMetal,[x+s*.044,y,h],[x+s*.055,y,h],.019,6).name='monster-top-fastener';
        }
        const base=front?point(a<0?bays[5]:bays[6],side,true):
          a<0?[side*.458,1.990,-1.690]:point(bays[1],side,true);
        rod(g,green,pin(a*.112),base,.027,14).name='monster-tower-rail';
      }
      const low=[side*(front?.436:.350),front?.835:.775,front?.67:-.89];
      const node=[side*.176,low[1]+.214,low[2]];
      rod(g,green,low,node,.028,14).name='monster-inboard-tie';
      rod(g,green,node,[side*.176,low[1],low[2]],.027,14);
      rod(g,green,node,point(front?bays[4]:bays[2],side,true),.025,12);
    }

    // Mount the rear reservoirs and their lines inboard of the steered tires.
    const x=side*.300,y=1.728,z=-1.475;
    cylinder(g,rearMetal,[x,y,z],.047,.256,'y',18).name='monster-rear-reservoir';
    for(const offset of [-.082,.079])cylinder(g,rearCollar,[x,y+offset,z],.049,.033,'y',18)
      .name='monster-rear-reservoir-collar';
    rod(g,rearCollar,[x,y+.079,z-.040],[x,1.857,-1.560],.017,12).name='monster-rear-reservoir-mount';
    curve(g,rearHose,[[x,y+.126,z],[x,1.924,-1.493],
      [side*.207,1.918,-1.542],[side*.180,1.857,-1.560]],.011).name='monster-rear-reservoir-hose';

    const frontZ=1.381,frontX=side*.335;
    cylinder(g,m.satinMetal,[frontX,1.564,frontZ],.047,.256,'y',18);
    for(const y of [1.482,1.643])cylinder(g,m.dark,[frontX,y,frontZ],.049,.033,'y',18);
    rod(g,m.dark,[frontX,1.643,frontZ],[side*.365,1.67,1.421],.017,12).name='monster-front-reservoir-mount';
    curve(g,m.black,[[frontX,1.693,frontZ],[side*.344,1.758,frontZ+.10],
      [side*.352,1.629,frontZ+.21],[side*.356,1.508,frontZ+.19]],.011);
  }
  for(const bay of bays) {
    for(const upper of [false,true])rod(g,green,point(bay,-1,upper),point(bay,1,upper),.034);
  }
  for(const [z,y,w] of [[-.69,2.996,.778],[.139,2.979,.730],[-.51,2.44,.729],[.47,2.438,.70]]) {
    rod(g,green,[-w,y,z],[w,y,z],.033);
  }
  rod(g,green,point(bays.at(-1),-1,false),point(bays.at(-1),1,true),.030);
  rod(g,green,point(bays[0],1,false),point(bays[0],-1,true),.031);
  box(g,m.dark,[0,1.104,-2.131],[.98,.079,.146],.027).name='grave-rear-tube-bumper-plate';
  box(g,m.dark,[0,1.287,2.081],[.73,.055,.093],.016);
}

function addPowertrain(g,m) {
  const assemblyStart=g.children.length;
  box(g,m.dark,[0,1.193,-.652],[.596,.591,.864],.066).name='grave-rear-mounted-v8';
  box(g,m.satinMetal,[0,.950,-.586],[.466,.158,.656],.044);
  const header=m.chrome.clone(),outlet=m.glossBlack.clone();
  header.userData.nativeRole=outlet.userData.nativeRole='exhaust';
  for(const side of [-1,1]) {
    const cover=box(g,m.chrome,[side*.283,1.506,-.667],[.269,.177,.813],.044);
    cover.rotation.z=side*.393;
    for(let rib=0;rib<6;rib++) {
      const z=-.997+rib*.132;
      rod(g,m.satinMetal,[side*.186,1.589,z],[side*.364,1.526,z],.009,8);
    }
    fourIntoOne(g,header,outlet,side);
  }
  box(g,m.chrome,[0,1.719,-.640],[.382,.234,.657],.039);
  for(let fin=0;fin<10;fin++)box(g,m.satinMetal,[0,1.740,-.911+fin*.061],[.397,.237,.013]);
  box(g,m.black,[0,1.889,-.667],[.354,.118,.477],.037);
  for(const x of [-.103,0,.103])cylinder(g,m.satinMetal,[x,1.920,-.919],.040,.014,'z',24);
  for(const [y,radius] of [[1.633,.069],[1.264,.089]]) {
    cylinder(g,m.dark,[0,y,-1.106],radius,.033,'z',32);
    ring(g,m.satinMetal,[0,y,-1.125],radius*.85,.004,'z');
  }
  for(const x of [-.069,.069])rod(g,m.rubber,[x,1.263,-1.126],[x,1.633,-1.126],.013,9);
  combustionParts(g,assemblyStart);
  const cooler=box(g,m.satinMetal,[0,1.342,-1.808],[.705,.403,.114],.040);
  cooler.rotation.x=.102;
  for(let fin=0;fin<14;fin++) {
    const x=lerp(-.299,.299,fin/13);
    rod(g,m.dark,[x,1.181,-1.875],[x,1.498,-1.842],.008,8);
  }
  for(const side of [-1,1]) {
    const hoseStart=g.children.length;
    curve(g,m.dark,[[side*.284,1.456,-1.826],[side*.370,1.442,-1.600],
      [side*.337,1.362,-1.298],[side*.261,1.405,-1.028]],.027);
    combustionParts(g,hoseStart);
    // Both hydraulic locks can be selected independently. Keep the two
    // lenses and their backing strap inside the rear upper frame rail.
    const stopX=side*.398,backX=side*.300,y=1.605;
    box(g,m.dark,[side*.346,y,-2.074],[.177,.070,.036],.014).name='grave-tail-lamp-bracket';
    cylinder(g,m.satinMetal,[stopX,y,-2.114],.054,.048,'z',32);
    cylinder(g,m.red,[stopX,y,-2.144],.043,.014,'z',32);
    ring(g,m.black,[stopX,y,-2.139],.046,.0025,'z');
    cylinder(g,m.black,[backX,y,-2.124],.033,.070,'z',24);
    cylinder(g,m.reverse,[backX,y,-2.165],.027,.014,'z',24);
  }
}

function addShell(g,m,inks) {
  const roof=surface(g,printedSkin('TD_Crown',drawRoof),64,100,(u,t)=>roofPoint(u,lerp(tailZ,roofFront,t)),true);
  roof.name='grave-digger-domed-wagon-roof';
  const {position,uv:topUV}=roof.geometry.attributes;
  for(let i=0;i<topUV.count;i++)topUV.setXY(i,.5-position.getX(i)/2.4,topUV.getY(i));
  const skin=sidePrint();
  const range=Array.from({length:77},(_,i)=>lerp(tailZ,cowlZ,i/76));
  const outline=[...range.map(z=>[z,low(z)]),...range.slice().reverse().map(z=>[z,top(z)])];
  for(const side of [-1,1]) {
    const map=(z,y,depth=0)=>{
      const p=graveSidePaintBase(side,z,y);
      p[0]-=side*depth;
      return p;
    };
    const panel=mappedPolygon(g,skin,outline,map,[sideWindow],side>0,9);
    // Reuse the unrolled panel coordinates. Projecting the finished
    // positions would stretch the checked flag across the rolled corners.
    const uv=panel.geometry.attributes.uv;
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,(uv.getX(i)+2.27)/3,(uv.getY(i)-1.70)/1.50);
    }
    panel.name='grave-digger-panel-wagon-side';
    panel.userData.windowContour=sideWindow;
    panelReturn(g,m.black,sideWindow,sideWindow,map,.021,side>0).name='grave-open-side-window-edge';
    line(g,m.glossBlack,[...sideWindow,sideWindow[0]].map(([z,y])=>map(z,y,-.002)),.005);
    surface(g,m.dark,104,5,(u,t)=>{
      const z=lerp(tailZ,cowlZ,u);
      return map(z,low(z),t*.028);
    },side<0).name='grave-wagon-lower-return';
  }

  // Only the edge of the composite tail closes. The open rear still exposes
  // the sloped roof liner, cage, cooler and bracing.
  const rearTop=Array.from({length:65},(_,i)=>roofPoint(i/64,tailZ).slice(0,2));
  const lipBottom=low(tailZ);
  const rearOutline=[
    ...rearTop,
    [graveSidePaintBase(1,tailZ,lipBottom)[0],lipBottom],
    [graveSidePaintBase(-1,tailZ,lipBottom)[0],lipBottom]
  ];
  const inner=rearOutline.map(([x,y])=>[x*.935,lerp(2.585,y,.91)]);
  const rim=(x,y,d=0)=>[x,y,tailTuck(x,y,tailZ)+d];
  panelReturn(g,m.paint,rearOutline,inner,rim,.038,true).name='grave-digger-open-tail-surround';
  panelReturn(g,m.dark,inner,inner,(x,y,d)=>rim(x,y,.038+d),.107,true).name='grave-tail-inner-return';

  const screen=(x,y)=>[x,y,lerp(cowlZ,roofFront,(y-2.467)/(top(roofFront)-2.467))+.060*(1-(x/.82)**2)];
  const glassOutline=roundedContour([
    [-.761,2.464],[.761,2.464],[.822,top(roofFront)],[-.822,top(roofFront)]
  ],.060,10);
  pane(g,{...m,glass:m.windscreen},glassOutline,screen).name='reference-open-window';
  const glassBorder=glassOutline.map(([x,y])=>[x*1.025,lerp(2.69,y,1.030)]);
  mappedPolygon(g,m.paint,glassBorder,screen,[glassOutline],false,8).name='grave-rolled-windshield-frame';
  // Small red brow across the front of the cab.
  inscription(g,inks.red,'monster-screen-type',(u,v,d)=>{
    const p=screen(u,2.909+v);
    p[2]+=.005+d;
    return p;
  },'GRAVE DIGGER',1.10,.051,{bevel:0,slant:.133});
  // Join the horizontal panel crown to the windshield instead of leaving
  // a slit between the glass and the leading roof edge.
  surface(g,m.paint,64,8,(u,t)=>{
    const roof=roofPoint(u,roofFront);
    const x=(2*u-1)*.817;
    return mix(roof,screen(x,top(roofFront)-.019),t);
  },true).name='grave-roof-header';
  surface(g,m.paint,64,10,(u,t)=>{
    const x=(2*u-1)*.748;
    return mix(screen(x,2.466),hoodPoint(u,cowlZ),t);
  },true).name='grave-closed-cowl';
  surface(g,m.paint,64,96,(u,t)=>hoodPoint(u,lerp(cowlZ,noseZ,t)),true)
    .name='grave-digger-domed-narrow-bonnet';
  surface(g,m.paint,64,8,(u,v)=>{
    const p=hoodPoint(u,noseZ);
    p[1]-=.047*Math.sin(v*Math.PI*.62);
    p[2]-=.039*v*v;
    return p;
  },true).name='grave-bonnet-rolled-leading-lip';

  for(const side of [-1,1]) {
    // Round the trailing end down into the door panel. Join the hood
    // shoulder to the cowl along the same line as the side graphic.
    surface(g,m.paint,21,14,(u,t)=>{
      const a=fenderPoint(side,0,u);
      const b=graveSidePaintBase(side,.514-.109*u,a[1]-.072*u);
      const p=mix(b,a,t);
      p[0]+=side*.024*Math.sin(Math.PI*t);
      return p;
    },side>0).name='grave-fender-cowl-return';
    surface(g,m.paint,92,32,(u,t)=>fenderPoint(side,u,t),side<0)
      .name='grave-digger-separate-rounded-front-fender';
    surface(g,m.paint,94,8,(u,t)=>{
      const z=lerp(cowlZ,noseZ,u),fender=(z-.58)/(2.384-.58);
      return mix(hoodPoint((side+1)/2,z),fenderPoint(side,T.MathUtils.clamp(fender,0,1),.033),t);
    },side<0).name='grave-formed-fender-inner-seam';
    surface(g,m.paint,76,7,(u,t)=>{
      const p=fenderPoint(side,u,1);
      p[0]-=side*.024*t;
      const rollDepth=lerp(.031,.014,T.MathUtils.smoothstep(u,.62,.80));
      p[1]-=rollDepth*Math.sin(t*Math.PI*.53);
      return p;
    },side<0).name='grave-fender-rolled-edge';
    surface(g,inks.flame,30,7,(u,t)=>{
      const p=fenderPoint(side,1,u);
      p[1]-=.064*t;
      p[2]-=.028*t;
      return p;
    },side>0).name='grave-front-fender-lamp-apron';
    // Radiused edge of the fiberglass at the rear. The corners end at the
    // same lower body cut as the rear suspension's opening.
    surface(g,m.paint,24,8,(u,t)=>{
      const p=graveSidePaintBase(side,tailZ,lerp(low(tailZ),top(tailZ),u));
      p[0]-=side*.029*t;
      p[2]+=.046*t;
      return p;
    },side>0).name='grave-tail-quarter-return';
  }
}

function finishFront(g,m,inks) {
  const redGlass=new T.MeshStandardMaterial({
    color:'#74030e',emissive:'#c90409',emissiveIntensity:.21,roughness:.14,metalness:.04
  });
  const focus=new T.MeshStandardMaterial({
    color:'#ce262b',emissive:'#fc1417',emissiveIntensity:1.33,roughness:.18,metalness:.017
  });
  const hot=new T.MeshStandardMaterial({color:'#fcafb2',emissive:'#ff5858',emissiveIntensity:1.63,roughness:.16});
  for(const side of [-1,1]) {
    const x=side*.849,y=2.181,z=2.342;
    // Swept eyebrow and its return. Roll the lower edge back towards the
    // lamp apron, with a green point and gold edge on the black fender.
    const bucket=(a,v,d=0)=>{
      const c=Math.cos(a),s=Math.sin(a),outer=T.MathUtils.smoothstep(v,0,.78);
      return[x+c*(lerp(.101,.129,outer)+d)-side*.010*outer,
        y+s*(lerp(.099,.104,outer)+d)+outer*(.010+.016*Math.max(0,s)),
        z+.024-.165*v+.010*outer*s];
    };
    surface(g,inks.flame,64,10,(u,v)=>bucket(2*Math.PI*u,v),true)
      .name='grave-fiberglass-headlamp-bucket-'+side;
    const map=(u,v,d)=>[x+u,y+v,z+d];
    turned(g,m.dark,'monster-beam-seat',map,0,0,[[.093,-.065],[.103,.018],[.102,.025],[.087,.029]]);
    turned(g,m.chrome,'monster-sealed-trim',map,0,0,[
      [.100,.020],[.099,.026],[.096,.032],[.093,.034],[.087,.034],[.083,.031],[.080,.027]
    ],{n:64});
    ring(g,m.glossBlack,[x,y,z+.027],.079,.004,'z');
    // Clear rib spacing over a dark red lens around a smaller hot spot.
    const dome=(u,v,d=0)=>[x+u,y+v,z+.026+.018*(1-(u*u+v*v)/.078**2)+d];
    const glass=(radius,d)=> (u,v,depth)=>{
      const a=(2*v-1)*.996,b=(2*u-1)*Math.sqrt(1-a*a);
      return dome(b*radius,a*radius,d+depth);
    };
    moldedOptic(g,redGlass,'monster-sealed-beam',glass(.078,0),
      {cells:15,rows:18,relief:.0011,facing:1});
    moldedOptic(g,focus,'monster-constant-red-headlight',glass(.048,.0014),
      {cells:9,rows:13,relief:.0008,facing:1});
    relief(g,hot,'monster-focus',dome,oval(-.003,.003,.015,.012,24),.0018,.0042,.156);
    for(const angle of [.75,2.391,4.712]){
      const u=.090*Math.cos(angle),v=.090*Math.sin(angle);
      relief(g,m.dark,'monster-sealed-screw',map,oval(u,v,.004,.004,8),.032,.035,.12);
    }
    // A split under the beam lets the crew remove each fiberglass wing.
    for(const [j,paint] of [inks.yellow,inks.flame].entries()){
      surface(g,paint,26,5,(u,v)=>{
        const a=j*.037+(Math.PI-.074*j)*u;
        const p=bucket(Math.PI+a,.039-j*.017,.0015+j*.0006);
        const q=[x-.011*side+.162*(u-.5),2.018+.112*(2*u-1)**2+j*.006,
          2.339-.029*(2*u-1)**2+j*.006];
        return mix(p,q,v);
      },true).name='monster-lamp-bib';
    }
  }
  const plate=(u,v,d)=>[u,2.111+v,2.374+.132*v+d-.008*(u/.156)**2];
  const shield=roundedContour([[-.147,.081],[-.148,.032],[-.017,-.106],
    [.017,-.106],[.148,.032],[.147,.081]],.012,4);
  for(const [i,[ink,scale]] of [[m.black,1],[m.satinMetal,.943],[m.black,.833]].entries()){
    relief(g,ink,'monster-nose-shield',plate,shield.map(([u,v])=>[u*scale,v*scale]),
      -.031+.019*i,.005+.004*i,.038);
  }
  for(const [word,v,w,h] of [['MONSTER',.038,.211,.033],['JAM',-.009,.106,.040]]){
    inscription(g,inks.bone,'monster-nose-type',(x,y,d)=>plate(x,y+v,d+.013),word,w,h,{bevel:0});
  }
}

function addCab(g,m) {
  box(g,m.dark,[0,2.031,.071],[1.277,.082,.936],.031);
  box(g,m.interior,[0,2.122,.046],[.545,.151,.551],.056);
  const seat=box(g,m.interior,[0,2.414,-.180],[.518,.637,.148],.065);
  seat.rotation.x=-.14;
  box(g,m.upholstery,[0,2.383,-.107],[.337,.451,.076],.048);
  for(const side of [-1,1]) {
    box(g,m.interior,[side*.232,2.433,-.132],[.101,.472,.157],.041);
    const strap=box(g,m.dark,[side*.133,2.417,.005],[.047,.527,.008],.003);
    strap.rotation.x=-.408;strap.rotation.z=side*.055;
    const slider=box(g,m.satinMetal,[side*.136,2.367,.027],[.053,.034,.011],.004);
    slider.rotation.copy(strap.rotation);
  }
  box(g,m.black,[0,2.730,-.206],[.329,.205,.146],.052);
}

export function graveDiggerView(spec=GRAVE_DIGGER_SPEC) {
  const view=newReferenceView(spec),g=view.body,m=view.materials;
  const green=finishMaterial('#39c413','paint',.35);
  const inks={
    black:m.black,flame:finishMaterial('#18b43d','paint',.34),yellow:finishMaterial('#f3db39','paint',.36),
    red:finishMaterial('#d72c21','paint',.41),bone:finishMaterial('#f2f0ed','paint',.43),
    purple:finishMaterial('#521b7c','paint',.36),
    violet:finishMaterial('#683594','paint',.39),stripe:finishMaterial('#eae8ee','paint',.40)
  };
  m.paint.color.set('#080c10');
  m.windscreen.color.set('#28363b');
  m.windscreen.opacity=.32;
  addChassis(g,m,green);
  addPowertrain(g,m);
  coolingPack(g,m);
  bellyPlates(g,m);
  pennant(g,m);
  addShell(g,m,inks);
  addCab(g,m);
  finishFront(g,m,inks);
  for(const side of [-1,1])paintSide(g,inks,side);
  paintFlames(g,inks);
  paintRoof(g,inks);
  Object.assign(view.root.userData,{
    nativeConstruction:{
      version:4,bodySurfaceRevision:5,paintedLivery:true,originalReferenceGeometry:true,
      realWindowApertures:true,exposedTubeChassis:true,geometryLettering:true
    },
    bodyRefinement:{
      version:4,style:'monster',
      method:'2024 photo-matched fiberglass shell, open tail and cab, tapered spaceframe and original painted details',
      preservedHardpoints:true
    },
    visualModel:{version:2,landmarks:GRAVE_DIGGER_LANDMARKS},
    nativeFidelity:{
      version:4,bodyClearcoat:true,printedLivery:true,geometryLettering:true,factorySpokeProfile:'monster-deep-beadlock',
      monsterChevronTread:true,flatPaintedLivery:true
    }
  });
  return view;
}

export const refineGraveDigger=(view,spec=view.spec)=>refineReferenceWheel(view,spec,monsterWheel,monsterTire);
