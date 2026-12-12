// Independent projected coverage checks for the reconstructed coachwork.
// This is source geometry evidence, not a substitute for the cooked art review.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {T} from './body-surface.mjs';
import {urusRearSurface,urusView} from './urus-body.mjs';
import {URUS} from './native-vehicles.mjs';
import {bodyRefinement} from './body-refinement.mjs';
// Insets sample each region of the connected mouth without grazing its rim.
const mouthRegions=[
 [[-.35,.831],[.35,.831],[.43,.748],[-.43,.748]],
 [[-.44,.625],[.44,.625],[.39,.302],[-.39,.302]],
 [[-.89,.811],[-.54,.786],[-.49,.64],[-.77,.418],[-.882,.404],[-.918,.493]],
 [[.89,.811],[.54,.786],[.49,.64],[.77,.418],[.882,.404],[.918,.493]]
];
const inside=(polygon,x,y)=>{
 let hit=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
  const a=polygon[i],b=polygon[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit;
 }return hit;
};
const edgeDistance=(polygon,x,y)=>Math.min(...polygon.map((a,i)=>{
 const b=polygon[(i+1)%polygon.length],dx=b[0]-a[0],dy=b[1]-a[1],u=T.MathUtils.clamp(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy),0,1);
 return Math.hypot(x-a[0]-dx*u,y-a[1]-dy*u);
}));
const view=urusView(URUS);
// Sample the actual interpolated mesh above the plate before the separate
// whole-body warp. Smooth vertex normals alone miss the large skinny
// triangles that made the reflected horizon ripple across the hatch.
const hatchGeometry=view.body.getObjectByName('urus-sculpted-hatch-sheet').geometry;
const {index:hatchIndex,attributes:{position:hatchPosition,normal:hatchNormal,uv:hatchUV}}=hatchGeometry;
const hatchNormalErrors=[],hatchChordErrorsM=[];
const interpolated=new T.Vector3(),sample=new T.Vector3();
for(let i=0;i<hatchIndex.count;i+=3){
 const a=hatchIndex.getX(i),b=hatchIndex.getX(i+1),c=hatchIndex.getX(i+2);
 const x=(hatchUV.getX(a)+hatchUV.getX(b)+hatchUV.getX(c))/3;
 const y=(hatchUV.getY(a)+hatchUV.getY(b)+hatchUV.getY(c))/3;
 if(Math.abs(x)>.86||y<.855||y>1.015)continue;
 const h=.00002;
 const dx=(urusRearSurface(x+h,y)-urusRearSurface(x-h,y))/(2*h);
 const dy=(urusRearSurface(x,y+h)-urusRearSurface(x,y-h))/(2*h);
 interpolated.fromBufferAttribute(hatchNormal,a)
  .add(sample.fromBufferAttribute(hatchNormal,b))
  .add(sample.fromBufferAttribute(hatchNormal,c));
 hatchNormalErrors.push(T.MathUtils.radToDeg(interpolated.angleTo(sample.set(dx,dy,-1))));
 const chord=(hatchPosition.getZ(a)+hatchPosition.getZ(b)+hatchPosition.getZ(c))/3;
 hatchChordErrorsM.push(Math.abs(chord-urusRearSurface(x,y)));
}
const hatchNormalMaxDeg=Math.max(...hatchNormalErrors),hatchChordMaxM=Math.max(...hatchChordErrorsM);
assert.ok(hatchNormalErrors.length>1000&&hatchNormalMaxDeg<2&&hatchChordMaxM<.0015,
  `hatch reflection needs a smooth panel: ${hatchNormalMaxDeg} degrees, ${hatchChordMaxM} metres`);
view.root.updateMatrixWorld(true);
const wing=view.body.getObjectByName('urus-cambered-spoiler-upper');
const wingPositions=wing.geometry.attributes.position;
let centreTrailing=Infinity,tipTrailing=Infinity;
for(let i=0;i<wingPositions.count;i++){
 const span=Math.abs(wingPositions.getX(i)),z=wingPositions.getZ(i);
 if(span<.025)centreTrailing=Math.min(centreTrailing,z);
 if(span>.80)tipTrailing=Math.min(tipTrailing,z);
}
assert.ok(tipTrailing-centreTrailing>.09,'the ends of the roof spoiler sweep forward of the centre lip');
const fins=view.body.children.filter(o=>o.name==='urus-spoiler-side-fin');
assert.equal(fins.length,2);
for(const fin of fins){
 const {position,normal}=fin.geometry.attributes;
 // The longitudinal midpoint lies halfway along a row of this ruled surface.
 const rowLength=33,mid=2*rowLength+Math.floor(rowLength/2);
 assert.ok(Math.sign(position.getX(mid))*normal.getX(mid)>.8,'the visible fin faces outwards');
 const bounds=new T.Box3().setFromBufferAttribute(position);
 assert.ok(bounds.max.y-bounds.min.y>.075,'the fin has a deep return under the outboard wing');
}
const fascia=view.body.getObjectByName('urus-perforated-front-fascia'),frame=view.body.getObjectByName('urus-lower-composite-intake-frame');
assert.ok(fascia&&frame);
const counts=[0,0,0,0];
for(let row=0;row<=30;row++)for(let col=0;col<=95;col++){
 const x=-.95+col*.020,y=.30+row*.020,index=mouthRegions.findIndex(h=>inside(h,x,y)&&edgeDistance(h,x,y)>.008);if(index<0)continue;
 const origin=view.body.localToWorld(new T.Vector3(x,y,3)),direction=new T.Vector3(0,0,-1).transformDirection(view.body.matrixWorld);
 const hits=new T.Raycaster(origin,direction,0,2).intersectObjects([fascia,frame],true);
 assert.equal(hits.length,0,`solid outer skin intrudes into the intake at ${x},${y}`);counts[index]++;
}
assert.ok(counts.every(n=>n>65),`all four regions of the intake sampled densely: ${counts}`);
const paintMeshes=[];view.body.traverse(object=>{if(object.isMesh&&object.material===view.materials.paint)paintMeshes.push(object);});
// The broad ray grid misses inverted faces at the narrow leading corners.
const bonnet=view.body.getObjectByName('urus-partitioned-carbon-bonnet');
assert.ok(bonnet,'the carbon bonnet is a separate mesh');
const {attributes:{position,normal},index}=bonnet.geometry;
const vertex=new T.Vector3(),edgeA=new T.Vector3(),edgeB=new T.Vector3();
let bonnetMinFaceNormalY=1,bonnetMinVertexNormalY=1;
for(let i=0;i<index.count;i+=3){
 vertex.fromBufferAttribute(position,index.getX(i));
 edgeA.fromBufferAttribute(position,index.getX(i+1)).sub(vertex);
 edgeB.fromBufferAttribute(position,index.getX(i+2)).sub(vertex);
 const up=edgeA.cross(edgeB).normalize().y;
 assert.ok(up>0,`carbon bonnet triangle ${i/3} must face up, got ${up}`);
 bonnetMinFaceNormalY=Math.min(bonnetMinFaceNormalY,up);
}
for(let i=0;i<normal.count;i++){
 const up=normal.getY(i);
 assert.ok(up>0,`carbon bonnet vertex normal ${i} must face up, got ${up}`);
 bonnetMinVertexNormalY=Math.min(bonnetMinVertexNormalY,up);
}
let bonnetGridProbes=0;
for(const [z,half]of [[.95,.61],[1.12,.59],[1.28,.58],[1.46,.56],[1.64,.54],[1.82,.51],[1.99,.47],[2.12,.39],[2.19,.29],[2.23,.17]])for(let i=-4;i<=4;i++){
 const x=half*i/4,origin=view.body.localToWorld(new T.Vector3(x,2,z)),direction=new T.Vector3(0,-1,0).transformDirection(view.body.matrixWorld);
 const paintHits=new T.Raycaster(origin,direction,0,2).intersectObjects(paintMeshes,true).filter(h=>view.body.worldToLocal(h.point.clone()).y>.94);
 assert.equal(paintHits.length,0,`hidden painted bonnet overlaps carbon at ${x},${z}`);bonnetGridProbes++;
}
const probe=(start,dir,target=view.body)=>new T.Raycaster(view.body.localToWorld(new T.Vector3(...start)),new T.Vector3(...dir).transformDirection(view.body.matrixWorld),0,1.25).intersectObject(target,true);
const firstSolid=(start,dir)=>probe(start,dir).find(h=>!h.object.material.transparent)?.object;
const paint=view.materials.paint;
assert.equal(firstSolid([0,2,2.285],[0,-1,0])?.material,paint,'body-color panel closes the leading nose beyond the exposed carbon');
assert.equal(firstSolid([.12,.36,3],[0,0,-1])?.name,'urus-main-intake-back','the lower opening exposes a recessed backing behind the beam');
assert.equal(firstSolid([.46,.69,3],[0,0,-1])?.name,'urus-swept-grille-blade','a continuous blade crosses the old inlet divider');
const duct=view.body.getObjectByName('urus-open-vent-bonnet');
for(const s of [-1,1]){
 for(const [x,z] of [[.72,1.20],[.70,1.40],[.69,1.60],[.675,1.82]]){
  assert.equal(probe([s*x,2,z],[0,-1,0],duct).length,0,'both cooling outlets are cut out of the bonnet skin');
  assert.ok(firstSolid([s*x,2,z],[0,-1,0])?.name.startsWith('urus-bonnet-vent-'),'the cooling opening has a physical return');
 }
 for(const [x,y] of [[.55,.55],[.70,.40],[.90,.38]])assert.equal(firstSolid([s*x,y,3],[0,0,-1])?.name,'urus-painted-chin-hook','the colored chin hook is uninterrupted on each side');
 assert.equal(firstSolid([s*.938,.70,3],[0,0,-1])?.name,'urus-air-curtain-upright','vertical air curtain wraps the side intake');
 assert.equal(firstSolid([s*.165,.36,3],[0,0,-1])?.name,'urus-splitter-vertical-strake','splitter fins have a closed front edge');
}
const hatch=view.body.getObjectByName('urus-sculpted-hatch-sheet'),diffuser=view.body.getObjectByName('urus-open-outlet-diffuser');
assert.ok(hatch&&diffuser,'painted hatch and diffuser are independently formed');
const opticalDepthM=[],exhaustDepthM=[];
for(const s of [-1,1]){
 for(const x of [.12,.28,.46,.61,.70,.82])assert.equal(probe([s*x,1.08,-3],[0,0,1],hatch).length,0,'paint is cut away throughout the rear light bridge');
 const optics=probe([s*.70,1.08,-3],[0,0,1]),cover=optics.find(h=>h.object.name==='urus-moulded-tail-lamp-cover'),emitter=optics.find(h=>h.object.material===view.materials.red),housing=optics.find(h=>h.object.name==='urus-recessed-full-width-lamp-housing');
 assert.ok(cover&&emitter&&housing&&cover.distance<emitter.distance&&emitter.distance<housing.distance,'each Y guide is recessed behind its lens and in front of a closed housing');
 opticalDepthM.push(emitter.distance-cover.distance);
 for(const x of [.706,.816]){
  assert.equal(probe([s*x,.344,-3],[0,0,1],diffuser).length,0,'each exhaust throat is open through the diffuser skin');
  const bore=probe([s*x,.344,-3],[0,0,1])[0],rim=probe([s*x,.384,-3],[0,0,1]).find(h=>h.object.name==='urus-oval-titanium-tip-rim');
  assert.ok(bore&&rim&&bore.distance-rim.distance>.040,'oval rolled tips have visible depth to their backing');
  exhaustDepthM.push(bore.distance-rim.distance);
 }
 for(const axle of [-1.503,1.503]){
  // The previous sample at +460 mm now lies inside the jounce path.
  // It must reach an inboard splash shield. Check the carbon return
  // both at the crown and on either shoulder above that opening.
  const inside=probe([s*1.6,URUS.tireRadius+.460,axle],[-s,0,0])[0];
  assert.equal(inside?.object.name,'urus-wheelhouse-splash-shield','open well under the crown');
  for(const dz of [-.225,.225]){
    const flank=probe([s*1.6,URUS.tireRadius+.474,axle+dz],[-s,0,0])[0];
    assert.equal(flank?.object.name,'urus-formed-carbon-wheel-arch','visible forward and rear flare returns');
  }
  const flare=probe([s*1.6,URUS.tireRadius+.528,axle],[-s,0,0])[0];
  assert.equal(flare?.object.name,'urus-formed-carbon-wheel-arch','each flare faces outward and is fitted to its wheel well');
  const bounds=new T.Box3().setFromBufferAttribute(flare.object.geometry.attributes.position);
  const halfWidth=s<0?-bounds.min.x:bounds.max.x;
  assert.ok(Math.abs(halfWidth-URUS.width*.5)<.007,`finished flare matches factory half-width within 7 mm: ${halfWidth}`);
 }
}
const radiator=view.body.getObjectByName('urus-recessed-radiator-mesh');
assert.ok(radiator?.userData.openCells>50,'center intake has a substantial cellular grille');
let openRadiatorProbes=0,solidRadiatorProbes=0;
for(let row=0;row<=11;row++)for(let col=0;col<=17;col++){
 const x=-.42+col*.048,y=.552+row*.016;
 if(probe([x,y,3],[0,0,-1],radiator).length)solidRadiatorProbes++;
 else if(probe([x,y,3],[0,0,-1]).some(h=>h.object.name==='urus-main-intake-back'))openRadiatorProbes++;
}
assert.ok(openRadiatorProbes>80&&solidRadiatorProbes>20,'radiator mesh has physical webbing with holes exposing the recessed intake');
const sideSection=(s,y,z)=>probe([s*1.6,y,z],[-s,0,0]).find(h=>h.object.name===('urus-continuous-door-sheet-'+(s>0?'left':'right')));
const shoulderReliefM=[];
for(const s of [-1,1]){
 const waist=sideSection(s,.80,-.12),shoulder=sideSection(s,1.006,-.12);
 assert.ok(waist&&shoulder,'door character surfaces are continuous');
 const delta=waist.distance-shoulder.distance;
 assert.ok(delta>.020,'raised side shoulder remains distinct from drawn waist');
 shoulderReliefM.push(delta);
 const rearJoint=view.body.children.filter(o=>o.name==='urus-rear-bumper-joint');
 assert.equal(rearJoint.length,2,'both rear bumper seams follow the folded end closure');
}
const pocketDepthM=[];
for(const side of [-1,1]){
 const headlamp=probe([side*1.6,.943,2.220],[-side,0,0]);
 assert.equal(headlamp[0]?.object.name,'urus-outboard-lamp-lens','fender visibly wraps the lamp around the front corner');
 assert.equal(headlamp[1]?.object.name,'urus-outboard-headlamp-recess','side lamp replaces the solid paint sheet with an optical pocket');
 pocketDepthM.push(headlamp[1].distance-headlamp[0].distance);
 assert.ok(pocketDepthM.at(-1)>.030&&pocketDepthM.at(-1)<.045,'formed lamp pocket has measurable depth');
 assert.equal(firstSolid([side*1.6,.550,2.213],[-side,0,0])?.name,'urus-front-air-curtain-recess',
  'corner intake has an unobstructed side aperture and a formed inner wall');
}
const cornerSeamsM=[];
for(const side of [-1,1]){
 const lens=name=>view.body.children.find(o=>o.name===name&&Math.sign(o.geometry.attributes.position.getX(0))===side).geometry;
 const sideLens=lens('urus-outboard-lamp-lens'),frontLens=lens('urus-formed-clear-headlamp-cover');
 for(const y of [.931,.974]){
  const corner=geometry=>{
   const {position,uv}=geometry.attributes;
   const cornerU=geometry===sideLens?2.48:T.MathUtils.lerp(.955,.843,(y-.883)/(1.025-.883));
   for(let i=0;i<uv.count;i++)if(Math.abs(uv.getX(i)-cornerU)<.00001&&Math.abs(uv.getY(i)-y)<.00001){
    return new T.Vector3().fromBufferAttribute(position,i);
   }
   assert.fail('lens extends to both corner seam endpoints');
  };
  const gap=corner(sideLens).distanceTo(corner(frontLens));
  assert.ok(gap<.0001,'outboard and front lens cover meet at the same fender corner');
  cornerSeamsM.push(gap);
 }
}
const sectionBounds=name=>new T.Box3().setFromBufferAttribute(view.body.getObjectByName(name).geometry.attributes.position);
const frontGlass=sectionBounds('urus-side-glass-seal-0');
const quarterGlass=sectionBounds('urus-side-glass-seal-2');
const greenhouse={roofFrontM:view.root.userData.visualModel.landmarks.roofFrontZ,
 frontDoorGlazingM:frontGlass.max.z-frontGlass.min.z,quarterGlazingM:quarterGlass.max.z-quarterGlass.min.z,
 quarterTrailingM:quarterGlass.min.z};
assert.ok(greenhouse.roofFrontM>.27&&greenhouse.roofFrontM<.34,'windshield upper edge reaches the front roof bow');
assert.ok(greenhouse.quarterTrailingM> -1.54&&greenhouse.quarterGlazingM<.61&&greenhouse.frontDoorGlazingM>.97,
 'narrow quarter glazing leaves the rear shoulder and D-pillar while the front door opening remains full-size');
// Evaluate the final profile after the shared panel-and-trim deformation.
bodyRefinement(view,URUS);view.root.updateMatrixWorld(true);
// Measure the actual post-warp surface in the vehicle frame. Its rolled
// lower edge bends forward and up through the outer two sockets.
const backs=view.body.children.filter(o=>o.name==='urus-outlet-backing');
assert.equal(backs.length,2);
for(const s of [-1,1])for(const [x,socket] of [[.706,-2.374],[.816,-2.355]]){
 let closest=Infinity;
 for(let j=0;j<64;j++){
  const a=2*Math.PI*j/64;
  const p=new T.Vector3(x*s+.026*Math.cos(a),-.268+.026*Math.sin(a),-3);
  const hit=new T.Raycaster(p,new T.Vector3(0,0,1),0,1).intersectObjects(backs)[0];
  assert.ok(hit,'the full pipe section fits behind a recessed backing');
  closest=Math.min(closest,socket-hit.point.z);
 }
 assert.ok(closest>.045&&closest<.08,'feed depth behind the finished outlet '+x+' / '+closest);
}
const splitter=view.body.getObjectByName('urus-splitter-closed-leading-edge');
const endZ=(mesh,height,accept,foremost=true)=>{
 const positions=mesh.geometry.attributes.position;
 let limit=foremost?-Infinity:Infinity;
 for(let i=0;i<positions.count;i++){
  if(!accept(positions.getY(i),height))continue;
  limit=foremost?Math.max(limit,positions.getZ(i)):Math.min(limit,positions.getZ(i));
 }
 return limit;
};
const frontTip=endZ(splitter,0,(y,h)=>y>h);
const upperBrow=endZ(fascia,.93,(y,h)=>y>h);
const hatchLip=endZ(hatch,0,(y,h)=>y>h,false);
const lowDiffuser=endZ(diffuser,.37,(y,h)=>y<h,false);
const profile={upperBrowSetbackM:frontTip-upperBrow,lowerRearTuckM:lowDiffuser-hatchLip,overallM:frontTip-hatchLip};
assert.ok(profile.upperBrowSetbackM>.13&&profile.upperBrowSetbackM<.23,'upper nose rolls back above the projecting splitter');
assert.ok(profile.lowerRearTuckM>.20&&profile.lowerRearTuckM<.30,'the bottom of the valance tucks forward below the hatch');
assert.ok(Math.abs(profile.overallM-URUS.length)<.035,'rounded fascia stays within the body length tolerance');
const passiveReflectors=view.body.children.filter(o=>o.name==='urus-bumper-reflector');
assert.ok(passiveReflectors.length===2&&passiveReflectors.every(o=>o.material!==view.materials.red&&
 o.material.emissive.getHex()===0),'bumper reflectors remain passive when applying the brakes');
const {version:revision,artPilot}=view.root.userData.visualModel;
const report={kind:'source-geometry',nativeAcceptance:false,revision,artPilot,profile,greenhouse,pocketDepthM,cornerSeamsM,intakeGridProbes:counts.reduce((a,b)=>a+b,0),perRegion:counts,bonnetGridProbes,bonnetTriangles:index.count/3,bonnetVertexNormals:normal.count,bonnetMinFaceNormalY,bonnetMinVertexNormalY,paintedIntrusions:0,opticalDepthM,exhaustDepthM,radiatorOpenCells:radiator.userData.openCells,openRadiatorProbes,solidRadiatorProbes,shoulderReliefM,hatchReflection:{sampledTriangles:hatchNormalErrors.length,maxNormalErrorDeg:hatchNormalMaxDeg,maxChordErrorM:hatchChordMaxM},pass:true};
fs.writeFileSync(new URL('../docs/urus-panel-validation.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));view.dispose();
