import {checkStockChassis} from './validate-stock-chassis.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Terrain} from './native-terrain.mjs';
import {makePerimeterTrail,perimeterMask} from './perimeter-trail.mjs';
import {waterColumn} from './floodplain.mjs';
import {terrainChallengeRelief,terrainChallengeSurface} from './terrain-challenges.mjs';
import {inQuarry} from './offroad-courses.mjs';
import {slateRimWorkingProfile} from './slate-rim-pilot.mjs';
import {validateGardenGeology} from './garden-geology.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const gardenGeology=validateGardenGeology(path.join(root,'Content/NativeData'));
const b=fs.readFileSync(path.join(root,'Content/NativeData/terrain.bin'));
const data=JSON.parse(fs.readFileSync(path.join(root,'SourceAssets/import.json')));
assert.equal(data.nativeRevision,'boulders-mud-park-21');
assert.ok(data.vehicles.every(v=>v.nativeModel.referenceCraftRevision===24));
assert.equal(new Set(data.materials.map(m=>m.id)).size,data.materials.length,'stable material IDs stay unique');
// All four prints are generated from original artwork during export. Check
// the names against the bytes to catch stale artwork on incremental cooks.
const truck=data.vehicles.find(v=>v.id==='grave-digger');
const painted=data.assets.find(a=>a.name===truck.asset+'_body');
for(const [sheet,w,h] of [['PanelNight',4096,2048],['Crown',2048,2048],['Belly',2048,1024],['Pirate',1024,768]]){
 const base='vehicle/TD_'+sheet+'_';
 const slots=data.materials.filter(m=>painted.slots.includes(m.id)&&m.diffuse?.startsWith(base));
 assert.equal(slots.length,1,'visible print on body '+sheet);
 const material=slots[0],file=material.diffuse;
 const png=fs.readFileSync(path.join(root,'SourceAssets',file));
 assert.equal(file,base+crypto.createHash('sha256').update(png).digest('hex').slice(0,16)+'.png');
 assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);
 assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20),png[24],png[25]],[w,h,8,2]);
 assert.equal(material.automotive,'','keep print on the imported material');
 assert.equal(material.clearcoat>0,sheet!=='Pirate','fabric and paint use distinct finishes');
}
// Circularity is tested against a fixed centre/radius, independently of the
// course generator. Both axial extrema and intermediate profile points matter.
assert.equal(data.loopFrames.length,25);
for(const f of data.loopFrames){assert.ok(Math.abs(Math.hypot(f.p[0]-5800,f.p[2]-2472)-2000)<1e-6);assert.ok(Math.abs(Math.hypot(...f.n)-1)<1e-6);}
assert.ok(Math.abs(data.loopFrames[6].p[0]-7800)<1e-6);
assert.ok(Math.abs(data.loopFrames[18].p[0]-3800)<1e-6);
assert.equal(data.vehicles[5].nativeModel.bodyShape.version,15);
assert.ok(data.vehicles[5].nativeModel.bodyShape.wrappedHeadlamps);
assert.ok(data.vehicles[5].nativeModel.bodyShape.sculptedBonnetRidges&&data.vehicles[5].nativeModel.bodyShape.foldedRearHatch);
assert.equal(data.vehicles[2].nativeModel.construction.bodySurfaceRevision,12);
assert.ok(data.vehicles[2].nativeModel.construction.straightAPillarEdges&&data.vehicles[2].nativeModel.construction.formedBonnetAndTrunk);
assert.ok(data.vehicles[5].nativeModel.bodyShape.physicalHeightDoorGrid&&data.vehicles[5].nativeModel.bodyShape.continuousDoorSections);
assert.ok(data.vehicles[5].nativeModel.bodyShape.camberedClosedSpoiler&&data.vehicles[5].nativeModel.bodyShape.crownedGreenhouse);
assert.equal(data.vehicles[5].nativeModel.bodyShape.landmarks.wheelbase,3.006);
for(const v of data.vehicles.slice(0,5)){assert.ok(v.nativeModel.bodyShape.vertices>10000);assert.ok(v.nativeModel.bodyShape.maximumSurfaceChangeM>.01&&v.nativeModel.bodyShape.maximumSurfaceChangeM<.12);}
assert.equal(data.fabScenery.groups.length,19);
for(const asset of ['Snow_Chunk03','Snow_Chunk05','Snow_Chunk07'])assert.ok(data.fabScenery.groups.some(g=>g.asset===asset&&g.kind==='snowbank'&&!g.solid&&g.instances.length>0));
assert.ok(data.fabScenery.groups.filter(g=>g.kind==='grass').reduce((n,g)=>n+g.instances.length,0)>=1000);
assert.ok(data.fabScenery.groups.reduce((sum,g)=>sum+g.instances.length,0)>100);
assert.equal(b.readUInt32LE(0),0x54445256);assert.equal(b.readUInt32LE(4),1601);
assert.equal(b.length,16+1601*1601*9);
const terrain=new Terrain(),perimeter=makePerimeterTrail((x,y)=>terrain.heightAt(-y,x));let maxError=0;
const expectedHeightAt=(x,y,at,surface=b[at+8])=>{
 const h=terrain.heightAt(-y,x);
 return perimeter.grade(x,y,h,surface,waterColumn(x,y,h))+terrainChallengeRelief(x,y);
};
const workingsAt=slateRimWorkingProfile(data);
for(let i=0;i<1000;i++){
 const row=(i*383+19)%1601,col=(i*701+31)%1601,offset=16+(row*1601+col)*9;
 const x=400-col*.5,z=-400+row*.5,s=terrain.sample(x,z);
 const surface=terrainChallengeSurface(z,-x,data.surfaces.indexOf(s.surface));
 const working=surface!==1&&b.readFloatLE(offset+4)<=.09?workingsAt(z,-x):null;
 const expectedHeight=expectedHeightAt(z,-x,offset,surface)+(working?.relief??0);
 maxError=Math.max(maxError,Math.abs(b.readFloatLE(offset)-expectedHeight));
 assert.equal(b[offset+8],working?.relief>.41&&working.rock>.65?4:surface);
 assert.ok(Math.abs(b.readFloatLE(offset+4)-waterColumn(z,-x,expectedHeight))<1e-5);
}
assert.ok(maxError<1e-4);assert.equal(data.vehicles.length,12);assert.equal(data.zones.length,9);
// Existing garage IDs retain their positions; new reference models append.
assert.deepEqual(data.vehicles.map(v=>v.id),['wrangler-rubicon','bronco-badlands','civic-sport','sprinter-2500','hummer-ev-suv-3x','urus-performante','earthcruiser-exp','mercedes-g580-ev','mercedes-amg-g63','mercedes-amg-g63-6x6','grave-digger','subaru-22b-sti']);
const world=JSON.parse(fs.readFileSync(path.join(root,'Content/NativeData/world.json')));
for(const v of data.vehicles){
 const w=world.vehicles.find(x=>x.id===v.id);assert.ok(w,'matching native vehicle');
 assert.deepEqual(w.tireFits,v.tireFits,'source/native tire fitting parity');
 if(v.monsterTruck){assert.deepEqual(v.tireFits,[]);continue;}
 assert.ok(v.tireFits.length>=3,'multiple body-derived tire fitting stages');
 let previousDiameter=v.tireRadius*2/.0254,previousSuspension=1;
 for(const [i,f] of v.tireFits.entries()){
  assert.equal(f.stage,i+1);assert.ok(f.diameterInches>previousDiameter&&f.diameterInches<=50);
  assert.equal(f.liftM,0,'local wheelhouse clearance adds no chassis lift');
  assert.ok(f.minimumSuspensionStage>=previousSuspension&&f.minimumSuspensionStage<=3,'progressive suspension requirements');
  assert.ok(f.trackExtraM>0&&f.trackExtraM<=.18,'bounded fitting track');
  assert.ok(f.marginM>=.02&&f.maximumBumpFrontM>=.10&&f.maximumBumpRearM>=.10&&f.maximumSteeringDegrees>=27,'usable suspension and steering movement');
  assert.ok(data.assets.some(a=>a.name===f.bodyAsset),'corresponding relieved wheelhouse body');
  assert.equal(f.axleOffsetsM.length,v.wheelCount===6?3:2);
  previousDiameter=f.diameterInches;previousSuspension=f.minimumSuspensionStage;
 }
}
checkStockChassis(data.vehicles);
assert.ok(data.vehicles[10].monsterTruck&&data.vehicles[10].droopTravel>.4&&data.vehicles[10].bodyWidthM<2.1);
assert.ok(Math.abs(data.vehicles[11].fuelCapacityGallons*3.785411784-60)<1e-6);
const squared=data.vehicles[8],six=data.vehicles[9];
assert.equal(squared.gClassVariant,'squared');assert.equal(squared.rimDiameterInches,22);
assert.ok(Math.abs(squared.tireRadius-.45815)<1e-7&&Math.abs(squared.clearance-.351)<1e-7);
assert.equal(six.wheelCount,6);assert.equal(six.axleCount,3);assert.equal(six.nativeModel.wheelCount,6);
assert.deepEqual(six.axleOffsetsM,[2.10,-1.02,-2.12]);
assert.ok(Math.abs(six.axleOffsetsM[0]-six.axleOffsetsM[1]-3.12)<1e-7);
assert.ok(Math.abs(six.axleOffsetsM[1]-six.axleOffsetsM[2]-1.10)<1e-7);
assert.ok(Math.abs(six.axleOffsetsM[0]-six.axleOffsetsM[2]-six.wheelbase)<1e-7);
const axleLoads=[six.frontWeightFraction,(1-six.frontWeightFraction)/2,(1-six.frontWeightFraction)/2];
assert.ok(axleLoads.every(v=>v>0&&v<.5));
assert.ok(Math.abs(axleLoads.reduce((sum,load,i)=>sum+load*six.axleOffsetsM[i],0))<1e-6,'three static axle shares balance the chassis CG');
assert.deepEqual(six.axleTorqueShares,[.30,.40,.30]);assert.ok(Math.abs(six.axleTorqueShares.reduce((a,b)=>a+b)-1)<1e-7);
assert.equal(six.defaultMode,'6WD');assert.deepEqual(six.driveModes,['6WD']);
assert.equal(six.features.frontLocker,true);assert.equal(six.features.rearLocker,true);
assert.equal(six.factoryTireAirStage,3);assert.ok(six.factoryPortalLiftM>.1&&six.clearance>.4);
assert.ok(Math.abs(six.tireRadius-.4699)<1e-7);assert.equal(six.rimDiameterInches,18);
assert.equal(six.gears.length,7);assert.equal(six.nativeModel.construction.threeAxleBody,true);
assert.equal(data.routes.length,18);assert.equal(data.constructed.length,2);
assert.deepEqual(data.terrainChallenges.map(c=>[c.routeIndex,c.surface]),[[14,0],[15,5],[16,6],[17,4]]);
assert.deepEqual(world.terrainChallenges,data.terrainChallenges,'source and native challenge metadata agree');
let challengeTerrainSamples=0;
for(const course of data.terrainChallenges){
 const route=data.routes[course.routeIndex];
 assert.deepEqual(world.routes[course.routeIndex],route,route.name+' source and native route agree');
 assert.ok(course.changedCells>300);
 assert.equal(route.gates.length,6);
 assert.equal(route.gateNotes.length,6);
 assert.equal(route.gateHeadings.length,6);
 const [startX,startY]=route.spawn.map(v=>v/100),finishX=route.gates.at(-1)[0]/100;
 for(let x=startX;x<=finishX;x++)for(let y=startY-2;y<=startY+2;y+=.5){
  const at=16+(Math.round((x+400)*2)*1601+Math.round((y+400)*2))*9;
  assert.equal(b[at+8],terrainChallengeSurface(x,y,course.surface),route.name+' surface across the tire lanes');
  assert.ok(b.readFloatLE(at+4)<.02,route.name+' dry lane');
 }
 for(const [x,y,z] of [route.spawn,...route.gates]){
  const at=16+(Math.round((x/100+400)*2)*1601+Math.round((y/100+400)*2))*9;
  assert.equal(b[at+8],terrainChallengeSurface(x/100,y/100,course.surface),route.name+' native surface');
  assert.ok(Math.abs(b.readFloatLE(at)*100-z)<.51,route.name+' marker height');
 }
 for(let x=course.minX;x<=course.maxX;x+=.5)for(let y=course.minY;y<=course.maxY;y+=.5){
  const sample=terrain.sample(-y,x),at=16+(Math.round((x+400)*2)*1601+Math.round((y+400)*2))*9;
  const cell=route.name+' at '+x+','+y;
  assert.equal(b[at+8],terrainChallengeSurface(x,y,data.surfaces.indexOf(sample.surface)),cell+' surface');
  assert.ok(Math.abs(b.readFloatLE(at+4)-sample.waterDepth)<1e-5,cell+' water depth');
  assert.ok(Math.abs(b.readFloatLE(at)-expectedHeightAt(x,y,at))<1e-4,cell+' relief is applied once');
  challengeTerrainSamples++;
 }
}
const fault=data.terrainChallenges.at(-1),faultRoute=data.routes[fault.routeIndex];
const [faultX,faultY]=faultRoute.spawn.map(v=>v/100);
const faultSample=(s,t)=>16+(Math.round((faultX+s+400)*2)*1601+Math.round((faultY+t+400)*2))*9;
const faultHeight=(s,t=0)=>b.readFloatLE(faultSample(s,t));
assert.ok(fault.paintRock&&fault.paintedCells>1000,'exposed bedrock is present in the native field');
assert.ok(faultHeight(30)-faultHeight(0)>6,'fault-line climb rises over six metres');
const apronGrade=(faultHeight(6)-faultHeight(2))/4;
assert.ok(apronGrade>.14&&apronGrade<.24,'moderate lead-in before the shelves');
for(const s of [10,13.5,17,20.5,24]){
 const grade=faultHeight(s+.5)-faultHeight(s-.5);
 assert.ok(grade>.37&&grade<.62,'ledge has a steep but continuous face');
}
for(const [s,side] of [[12,-1],[15,1],[18.5,-1],[22,1]]){
 const front=faultHeight(s+1.5,1)-faultHeight(s+1.5,-1);
 const rear=faultHeight(s-1.5,1)-faultHeight(s-1.5,-1);
 assert.ok(side*(front-rear)>.90,'alternating ledges unload opposite diagonal pairs');
}
// Granite uses the ordinary metre-mesh diagonal at both driving lines.
function faultMeshHeight(x,y){
 const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
 const a=faultHeight(i,j),b=faultHeight(i+1,j),c=faultHeight(i,j+1),d=faultHeight(i+1,j+1);
 return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
}
const stockRubicon=data.vehicles[0],halfBase=stockRubicon.wheelbase/2,halfTrack=stockRubicon.track/2;
const stockAxleStep=(s,t)=>faultMeshHeight(s,t+halfTrack)-faultMeshHeight(s,t-halfTrack);
const notchTwist=(s,t)=>stockAxleStep(s+halfBase,t)-stockAxleStep(s-halfBase,t);
for(let s=11;s<=12.5;s+=.25)for(const t of [-.55,-.25,0]){
 assert.ok(notchTwist(s,t)<-1.08,'the center notch sustains opposing low corners');
}
for(let s=9;s<=11.5;s+=.5)assert.equal(b[faultSample(s,-1)+8],2,'rear low corner has continuous clay');
for(let s=12;s<=15;s+=.5)assert.equal(b[faultSample(s,.5)+8],2,'front low corner has continuous clay');
for(const [s,t] of [[10,.5],[13,-1]])assert.equal(b[faultSample(s,t)+8],4,'high corner retains its bedrock grip');
const benchCenter=2.15;
for(let s=5;s<=26;s+=.25){
 assert.ok(Math.abs(notchTwist(s,benchCenter))<.46,'right bench maintains paired wheel support');
 assert.ok(Math.abs(stockAxleStep(s,benchCenter)/stockRubicon.track)<.28,'right bench limits off-camber tilt');
 for(const t of [benchCenter-halfTrack,benchCenter+halfTrack]){
  assert.equal(b[faultSample(s,t)+8],4,'right bench remains on dry bedrock');
  assert.ok(faultMeshHeight(s+.5,t)-faultMeshHeight(s-.5,t)<.72,'right bench eases the climb face');
 }
}
const benchStakes=data.nativeDetails.find(g=>g.asset==='trail_challenge_blue');
assert.ok(benchStakes.snapToGround&&!benchStakes.solid);
for(const lateral of [1.14,3.44]){
 const shortBlue=benchStakes.instances.filter(p=>Math.abs(p.p[1]/100-faultY-lateral)<.001&&p.s[2]<1);
 assert.deepEqual(shortBlue.map(p=>p.p[0]/100-faultX),[5,9,13,17,21,25]);
}
for(const id of ['lockers','bench']){
 const group=data.nativeDetails.find(g=>g.asset==='granite_line_'+id);
 assert.ok(group?.snapToGround&&!group.solid&&group.instances.length===1,'each route line has one non-blocking approach sign');
}
assert.equal(data.slateRimWorkings.sections.length,8);
assert.ok(data.slateRimWorkings.minimumAdditionalRouteClearanceM>2.15);
assert.ok(data.slateRimWorkings.sections.every(s=>s.maxRiseM>1.5&&s.changedCells>50));
const expedition=data.perimeterTrail,expeditionRoute=data.routes[expedition.routeIndex];
assert.equal(expedition.routeIndex,13);
assert.equal(expeditionRoute.name,'Perimeter Expedition');
assert.equal(expedition.sectors.length,11);
assert.equal(expeditionRoute.gates.length,Math.ceil((expedition.samples.length-1)/10));
assert.equal(expeditionRoute.gates.length,expeditionRoute.gateHeadings.length);
assert.equal(expeditionRoute.gates.length,expeditionRoute.gateNotes.length);
assert.ok(expeditionRoute.gateHeadings.every(Number.isFinite));
assert.deepEqual(expeditionRoute.gates.at(-1),expeditionRoute.spawn);
assert.ok(expedition.lengthM>3700&&expedition.lengthM<4050);
assert.ok(expedition.changedHeightCells>200000);
const expeditionSurfaces=new Set(),rimCorners=new Set();
for(const p of expedition.samples){
 const row=Math.round((p.x+400)*2),col=Math.round((p.y+400)*2),at=16+(row*1601+col)*9;
 const x=-400+row*.5,y=-400+col*.5;
 assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<369);
 assert.equal(p.z,b.readFloatLE(at));
 assert.ok(Math.abs(p.z-expectedHeightAt(x,y,at))<1e-4,'staged expedition grade');
 assert.ok(perimeterMask(perimeter.locate,p.x,p.y)>75);
 expeditionSurfaces.add(data.surfaces[b[at+8]]);
 if(Math.abs(p.x)>270&&Math.abs(p.y)>270)rimCorners.add(`${Math.sign(p.x)},${Math.sign(p.y)}`);
}
assert.equal(rimCorners.size,4,'expedition reaches all four perimeter corners');
assert.deepEqual([...expeditionSurfaces].sort(),[...data.surfaces].sort());
assert.equal(perimeterMask(perimeter.locate,390,390),0);
assert.ok(data.quarryTrail.lengthM>280&&data.quarryTrail.lengthM<420);
assert.equal(data.quarryTrail.routeIndex,8);assert.equal(data.routes[8].gates.length,20);
assert.ok(data.quarryTrail.assetCounts.grass>2000);
assert.equal(data.rockFidelity.dryVariants,18);assert.equal(data.rockFidelity.snowVariants,6);
assert.ok(data.rockFidelity.replacedBoulders>1000);
for(const g of data.nativeDetails.filter(g=>/^native_boulder_|^scan_mountainside_/.test(g.asset)))assert.equal(g.instances.length,0,'retired crude/free cliff placements');
for(const g of data.fabScenery.groups.filter(g=>g.asset.includes('Ice')||g.asset.startsWith('Winter_')||['outcrop','ledge'].includes(g.kind)))assert.equal(g.instances.length,0,'no freestanding partial cliffs');
assert.equal(data.nativeDetails.filter(g=>g.snapBoulder&&g.instances.length).length,24);
assert.ok(data.deepMud.maxSinkM>.5&&data.deepMud.maxSinkM<.7);
for(const prefix of ['rhythm-launch','rhythm-landing','crossaxle','banked-hairpin'])assert.ok(data.challengeFeatures.some(f=>f.id.startsWith(prefix)&&f.triangles>0));
const trailReference=new Terrain();
for(const p of data.quarryTrail.samples){assert.ok([p.x,p.y,p.z,p.tx,p.ty,p.d].every(Number.isFinite));assert.ok(Math.abs(p.z-trailReference.heightAt(-p.y,p.x))<1e-5);}
// Cover the narrow graded corridor explicitly: the broad random sample can
// miss it, and physics reads terrain.bin rather than route metadata.
assert.equal(data.terrainGrade,'slate-rim-heightfield-1');
let gradedSamples=0;
for(const p of data.quarryTrail.samples)for(const side of [-2,0,2]){
 const row=Math.round((p.x-p.ty*side+400)*2),col=Math.round((p.y+p.tx*side+400)*2);
 const ux=-400+row*.5,uy=-400+col*.5,offset=16+(row*1601+col)*9;
 assert.ok(Math.abs(b.readFloatLE(offset)-expectedHeightAt(ux,uy,offset))<1e-4,'staged quarry grade');
 gradedSamples++;
}
function metreHeight(x,y,vertex){
 const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy;
 const alongX=vertex(ix+1,iy),alongY=vertex(ix,iy+1);
 return u+v<=1
  ? vertex(ix,iy)*(1-u-v)+alongX*u+alongY*v
  : vertex(ix+1,iy+1)*(u+v-1)+alongX*(1-v)+alongY*(1-u);
}
const originalVertex=(x,y)=>terrain.heightAt(-y,x);
const bakedVertex=(x,y)=>b.readFloatLE(16+((x+400)*2*1601+(y+400)*2)*9);
const gradeDelta=(x,y)=>metreHeight(x,y,(sx,sy)=>bakedVertex(sx,sy)-originalVertex(sx,sy));
const start=expedition.samples[0];
const finishPoint=(along,side)=>[start.x+start.tx*along-start.ty*side,start.y+start.ty*along+start.tx*side];
const finishGrade=(along,side)=>{
 const [x,y]=finishPoint(along,side),s=terrain.sample(-y,x);
 return perimeter.grade(x,y,s.height,data.surfaces.indexOf(s.surface),s.waterDepth);
};
const finishJoinJumpM=Math.max(...[-2,0,2].map(side=>Math.abs(finishGrade(-.001,side)-finishGrade(.001,side))));
assert.ok(finishJoinJumpM<.01,'start and finish share a continuous grade across the lane');
const finishClimb=vertex=>metreHeight(...finishPoint(0,0),vertex)-metreHeight(...finishPoint(-.75,0),vertex);
const finishClimbM=finishClimb(bakedVertex);
assert.ok(finishClimbM<finishClimb(originalVertex)+.05,'finish approach avoids an added collision ledge');

// Compare the exported collider centers with the original landmark layout
// and with the corresponding visible box centers in the same export.
const landmarkBoxes=data.obstacles.filter(o=>o.type==='sign'||o.type==='building');
const signBoards=new Map(landmarkBoxes.filter(o=>o.id.endsWith('-board')).map(o=>[o.id,o.center]));
const visiblePlacements=data.placements.flatMap(g=>g.instances.map(i=>i.p));
let shiftedLandmarkBoxes=0;
assert.ok(signBoards.size>=data.zones.length-1&&landmarkBoxes.length===signBoards.size*3+1);
for(const box of landmarkBoxes){
 const {id,center,halfExtents,type}=box;
 const anchor=type==='sign'?signBoards.get(id.replace(/-(left|right)$/,'-board')):center;
 const localY=type==='building'?halfExtents.y:id.endsWith('-board')?halfExtents.y*1.93/.62:halfExtents.y*.98/.985;
 const delta=gradeDelta(anchor.z,-anchor.x);
 assert.ok(Math.abs(center.y-(originalVertex(anchor.z,-anchor.x)+localY+delta))<1e-4,id+' shares its landmark anchor');
 const p=[center.z*100,-center.x*100,center.y*100];
 assert.ok(visiblePlacements.some(v=>v.every((c,k)=>Math.abs(c-p[k])<.01)),id+' collider follows its mesh');
 if(Math.abs(delta)>.01)shiftedLandmarkBoxes++;
}
assert.ok(shiftedLandmarkBoxes>0,'fixture exercises moved landmark colliders');

// Original Slate Rim markers keep their embedment outside the quarry deck.
let shiftedQuarryMarkers=0;
for(const [asset,embed] of [['quarry_trail_stake',6],['quarry_trail_sign',12]]){
 const markers=data.nativeDetails.filter(g=>g.asset===asset&&g.solid).flatMap(g=>g.instances);
 if(asset==='quarry_trail_sign')assert.equal(markers.length,1,'Slate Rim sign preserved');
 for(const {p:[px,py,z]} of markers){
  const x=px/100,y=py/100;
  if(inQuarry(x,y,0))continue;
  const delta=gradeDelta(x,y);
  assert.ok(Math.abs(z-((terrain.heightAt(-y,x)+delta)*100-embed))<.01,asset+' remains grounded');
  if(Math.abs(delta)>.01)shiftedQuarryMarkers++;
 }
}
assert.ok(shiftedQuarryMarkers>0,'fixture exercises moved Slate Rim markers');
assert.equal(data.routes[0].gateDirections[2],-1);assert.ok(data.routes[0].gates[2][2]>4400);
for(const route of data.routes){assert.ok(route.spawn.every(Number.isFinite));assert.ok(route.gates.length>=3);assert.ok(route.gates.every(g=>g.every(Number.isFinite)));}
for(const id of ['loop','tabletop','gap-launch','gap-landing'])assert.ok(data.challengeFeatures.some(f=>f.id===id&&f.triangles>0),id);
// Exercise the native addressing convention in world coordinates, not just
// the export loop's row/column convention. Source Z maps to Unreal X (row).
const zoneSamples=data.zones.map(zone=>{
 const {x,z}=zone.spawn,ux=z,uy=-x;
 const row=Math.round((ux+400)/.5),col=Math.round((uy+400)/.5);
 const offset=16+(row*1601+col)*9,reference=terrain.sample(x,z);
 assert.equal(data.surfaces[b[offset+8]],reference.surface,zone.name+' surface');
 assert.ok(Math.abs(b.readFloatLE(offset)-expectedHeightAt(-400+row*.5,-400+col*.5,offset))<1e-4,zone.name+' height');
 return {name:zone.name,unrealXM:ux,unrealYM:uy,surface:reference.surface,heightM:b.readFloatLE(offset)};
});
for(const a of data.assets){const obj=fs.readFileSync(path.join(root,'SourceAssets',a.name+'.obj'));assert.ok(obj.length>50);assert.ok(/^f /m.test(obj.toString()),a.name+' contains renderable triangles');assert.ok(!/\b(?:NaN|Infinity)\b/.test(obj.toString()),a.name+' has finite geometry');assert.ok(a.slots.length>0,a.name+' has material slots');assert.equal(crypto.createHash('sha256').update(obj).digest('hex'),a.sha256);for(const slot of a.slots)assert.ok(data.materials.some(m=>m.id===slot));}
for(const group of data.placements)for(const i of group.instances){assert.ok([...i.p,...i.q,...i.s].every(Number.isFinite));assert.ok(Math.abs(Math.hypot(...i.q)-1)<1e-5);}
for(const t of data.trees)for(const p of t.parts){assert.ok(data.placements[p.group].instances.some(i=>i.index===p.index));}
assert.equal(data.displayUnits,'imperial');
for(const v of data.vehicles)for(const part of ['armor','equipment'])assert.ok(data.assets.some(a=>a.name===v.asset+'_'+part));
for(const v of data.vehicles){
 const slots=v.combustionSlots;
 const fitted=v.bodyStyle!=='monster';
 const tail=['jeep','bronco','g580','g63','subaru22b'].includes(v.bodyStyle);
 const screens=data.materials.filter(m=>v.glassSlots.includes(m.id)&&m.rain&&!m.rain.rear);
 const rear=data.materials.filter(m=>v.glassSlots.includes(m.id)&&m.rain?.rear);
 assert.equal(rear.length,Number(tail));
 assert.equal(Boolean(v.rearWiperSlot),tail);
 if(tail){
   const arm=data.materials.find(m=>m.id===v.rearWiperSlot);
   assert.ok(arm?.rain?.rear&&arm.role==='wiper'&&arm.rain.frames===64&&v.rearWiperSlot!==v.wiperSlot);
   assert.ok(rear[0].rain.width>1&&rear[0].rain.height>.42);
   for(const [file,rows] of [[rear[0].rain.sweep,512],[arm.rain.poses,arm.rain.height]]){
     const png=fs.readFileSync(path.join(root,'SourceAssets',file));
     const stamp=crypto.createHash('sha256').update(png).digest('hex').slice(0,16);
     assert.ok(file.endsWith('_Rear_'+v.asset+'_'+stamp+'.png'));
     assert.equal(png.readUInt32BE(16),1024);
     assert.equal(png.readUInt32BE(20),rows);
   }
 }
 assert.equal(screens.length,1,v.id+' single front pane');
 const {width,height,sweep}=screens[0].rain;
 assert.ok(width>1.25&&width<2&&height>.50&&height<1.1);
 const rig=data.materials.find(m=>m.id===v.wiperSlot);
 assert.equal(Boolean(sweep&&rig),fitted);
 if(fitted){
   assert.equal(rig.role,'wiper');
   assert.equal(rig.rain.frames,64);
   for(const [file,rows] of [[sweep,512],[rig.rain.poses,rig.rain.height]]){
     const png=fs.readFileSync(path.join(root,'SourceAssets',file));
     const stamp=crypto.createHash('sha256').update(png).digest('hex').slice(0,16);
     assert.ok(file.endsWith('_'+v.asset+'_'+stamp+'.png'));
     assert.equal(png.readUInt32BE(16),1024);
     assert.equal(png.readUInt32BE(20),rows);
   }
 }else assert.ok(!rig&&!sweep);
 const removable=['jeep','bronco','sedan','van','urus','g63','g63six','monster','subaru22b'].includes(v.bodyStyle);
 assert.equal(new Set(slots).size,slots.length,v.id+' hardware IDs');
 assert.ok(removable?slots.length>=2:slots.length===0,v.id+' removable powertrain');
 for(const name of new Set([v.asset+'_body',...(v.tireFits||[]).map(f=>f.bodyAsset).filter(Boolean)])){
   const body=data.assets.find(a=>a.name===name);
   assert.deepEqual(body.slots.filter(id=>data.materials.find(m=>m.id===id).role==='glass').sort(),
     [...v.glassSlots].sort(),name+' has intact glazing for panel impacts');
   if(tail)assert.ok(body.slots.includes(v.rearWiperSlot)&&!v.weatherSlots.includes(v.rearWiperSlot));
   if(fitted)assert.ok(body.slots.includes(v.wiperSlot)&&!v.weatherSlots.includes(v.wiperSlot));
   assert.deepEqual(body.slots.filter(id=>['combustion','exhaust'].includes(data.materials.find(m=>m.id===id).role)).sort(),
     [...slots].sort(),name+' resolves the same ICE slots');
 }
 for(const id of slots)assert.ok(!v.weatherSlots.includes(id)&&!v.lamps.some(l=>l.material===id)&&
   v.cockpit.material!==id,v.id+' powertrain slots do not share cockpit, lamp or weather overrides');
 if(v.bodyStyle==='monster'){
   assert.ok(v.exhaustSlots.length===2&&v.exhaustSlots.every(id=>slots.includes(id))&&slots.length>=7);
 }
 const refined=['g63six','monster','subaru22b'].includes(v.bodyStyle)||v.gClassVariant==='squared';
 assert.equal(v.nativeModel.version,refined?4:3);
 assert.equal(v.nativeModel.splitTireAndRim,true);
 assert.equal(v.nativeModel.beveledTread,true);
 assert.equal(v.nativeModel.handedRims,true);
 for(const part of ['tire','rim','rim_right'])assert.ok(data.assets.some(a=>a.name===v.asset+'_'+part));
 const rimRadius=Number(v.tireSize.match(/R(\d+)/)[1])*.0254*.5*100;
 assert.equal(v.staggeredRims,v.id==='urus-performante');
 const axles=v.staggeredRims?['','_rear']:[''];
 for(const axle of axles)for(const side of [-1,1]){
  const file=v.asset+axle+(side>0?'_rim.obj':'_rim_right.obj');
  const vertices=fs.readFileSync(path.join(root,'SourceAssets',file),'utf8').split('\n')
    .filter(l=>l.startsWith('v ')).map(l=>l.slice(2).split(' ').map(Number));
  const maximum=vertices.reduce((maximum,p)=>Math.max(maximum,Math.hypot(p[0],p[2])),0);
  assert.ok(data.assets.some(a=>a.name+'.obj'===file),file+' has a current manifest entry');
  if(v.staggeredRims){
    const bead=vertices.filter(([x,y,z])=>Math.abs(Math.hypot(x,z)/rimRadius-1.004)<1e-4);
    const station=(axle?11.5:10)*1.27;
    assert.ok([-station,station].every(t=>bead.some(p=>Math.abs(p[1]-t)<.01)),file+' correct 22-inch front and rear bead widths');
  }
  assert.ok(maximum>rimRadius*.97&&maximum<rimRadius*1.06,file+' matches its factory diameter');
  // OBJ Y is the axle and flips on import. Look between the hub and
  // barrel for a second spoke or plate on the brake side.
  const webs=vertices.filter(([x,y,z])=>{
    const r=Math.hypot(x,z)/rimRadius;
    return r>.38&&r<.67;
  });
  assert.ok(webs.length>12&&webs.every(p=>side*p[1]>=-.001),file+' outboard casting only');
  for(const sign of [-1,1]){
    assert.ok(vertices.some(([x,y,z])=>sign*y>v.tireWidth*25&&Math.hypot(x,z)>.80*rimRadius),
      file+' continuous barrel to each bead');
  }
 }
 assert.equal(v.nativeModel.upgradeTireBeads,true);
 assert.ok(!data.assets.some(a=>[1,2,3].some(stage=>a.name===v.asset+'_tire_'+stage)),v.name+' compounds share factory size geometry');
}
// Explicit diameter kits retain the real stock wheel bead; compound stage
// changes width/traction and shares one immutable mesh per axle fit and size.
for(const v of data.vehicles)for(const end of v.rearTireSize?['','_rear']:['']){
 if(v.id==='urus-performante')assert.equal(v.rearTireSize,'325/35R22');
 const stockIn=v.tireRadius*2/.0254;if(stockIn>=50)continue;
 const bead=Number(v.tireSize.match(/R(\d+)/)[1])*.0254*.5*.97*100;
 const stockText=fs.readFileSync(path.join(root,'SourceAssets',v.asset+end+'_tire.obj'),'utf8');
 assert.ok(stockText.includes('# factory size'),'raised factory size on '+v.asset+end);
 const stock=stockText.split('\n').filter(l=>l.startsWith('v ')).map(l=>l.slice(2).split(' ').map(Number));
 const stockMin=stock.reduce((a,p)=>Math.min(a,Math.hypot(p[0],p[2])),Infinity),stockWidth=stock.reduce((a,p)=>[Math.min(a[0],p[1]),Math.max(a[1],p[1])],[Infinity,-Infinity]);
 for(const fit of v.tireFits){
  const name=v.asset+end+'_tire_size'+fit.stage+'_0';assert.ok(data.assets.some(a=>a.name===name),'explicit tire mesh '+name);
  const kitText=fs.readFileSync(path.join(root,'SourceAssets',name+'.obj'),'utf8');
  assert.ok(!kitText.includes('# factory size'),'no stock size on '+name);
  const positions=kitText.split('\n').filter(l=>l.startsWith('v ')).map(l=>l.slice(2).split(' ').map(Number));
  assert.ok(positions.length<stock.length,'stock size geometry was omitted');
  const radial=positions.map(p=>Math.hypot(p[0],p[2])),min=radial.reduce((a,b)=>Math.min(a,b),Infinity),max=radial.reduce((a,b)=>Math.max(a,b),0),diameter=fit.diameterInches,width=positions.reduce((a,p)=>[Math.min(a[0],p[1]),Math.max(a[1],p[1])],[Infinity,-Infinity]);
  assert.ok(Math.abs(min-stockMin)<.02,v.name+' explicit kit bead stays seated');assert.ok(Math.abs(max-diameter*.0254*50)<.6,v.name+' explicit kit reaches selected diameter');assert.deepEqual(width,stockWidth,v.name+' size mesh avoids applying width scale twice');assert.ok(min<=bead+.05,v.name+' unchanged bead seat');
 }
}
for(const v of data.vehicles){
 assert.ok(v.wheelSeatCM>0&&v.rearSeatCM>0&&v.journalRadiusCM>0,v.name+' machined hub data');
 assert.ok(v.caliperPorts.length===2&&v.caliperPorts.every(p=>p.length===3&&p.every(Number.isFinite)),v.name+' brake hose anchors');
 for(const axle of ['front','rear'])for(const part of ['disc','caliper','caliper_right']){
  const name=v.asset+'_'+axle+'_'+part;
  assert.ok(data.assets.some(a=>a.name===name&&a.slots.length>=2),name+' brake geometry has its friction and hardware materials');
 }
}
for(const name of ['detail_pinion_disc','detail_pinion_caliper'])assert.ok(data.assets.some(a=>a.name===name));
// Civic's coachwork already owns its molded front lip. The separate equipment
// component must not reintroduce a straight bar ahead of the bumper.
const civicEquipment=fs.readFileSync(path.join(root,'SourceAssets/civic_sport_equipment.obj'),'utf8').split('\n').filter(l=>l.startsWith('v ')).map(l=>Number(l.split(' ')[1]));
assert.ok(civicEquipment.length>0&&Math.max(...civicEquipment)<0,'Civic equipment has no duplicate front strip');
assert.ok(data.materials.filter(m=>m.role==='paint'&&m.clearcoat>0).length>=5);
assert.ok(data.materials.filter(m=>m.role==='glass'&&m.opacity<.95).length>=10);
assert.ok(data.materials.some(m=>m.emissive?.some(v=>v>0)));
for(const group of [...data.placements,...data.nativeDetails])for(const i of group.instances){assert.equal(i.color.length,3);assert.ok(i.color.every(c=>Number.isFinite(c)&&c>=0));}
const details=data.nativeDetails.reduce((n,g)=>n+g.instances.length,0),solid=data.nativeDetails.filter(g=>g.solid).reduce((n,g)=>n+g.instances.length,0);
const tinted=new Set();for(const group of [...data.placements,...data.nativeDetails])
 if(group.instances.some(i=>i.color.some(c=>Math.abs(c-1)>.00001)))for(const slot of data.assets.find(a=>a.name===group.asset).slots)tinted.add(slot);
for(const m of data.materials)assert.equal(m.instanceTint??false,tinted.has(m.id));
assert.ok(details>500&&solid>20);
for(const group of data.nativeDetails)for(const i of group.instances){assert.ok([...i.p,...i.q,...i.s].every(Number.isFinite));assert.ok(i.s.every(s=>s>0));assert.ok(Math.abs(Math.hypot(...i.q)-1)<1e-5);}
const report={terrainSamples:1000,maximumHeightExportErrorM:maxError,vehicles:data.vehicles.length,zones:data.zones.length,zoneSamples,meshSources:data.assets.length,constructedGroups:data.constructed.length,challengeRoutes:data.routes.length,quarryDeckHeightM:data.quarryBaseM,trees:data.trees.length,placements:data.placements.reduce((n,g)=>n+g.instances.length,0),detailInstances:details,solidDetailInstances:solid,tintedMaterials:tinted.size,preservedInstanceColors:true,pass:true};
report.challengeTerrainSamples=challengeTerrainSamples;
report.vehicleTopology=data.vehicles.map(v=>({id:v.id,wheels:v.wheelCount??4,axles:v.axleCount??2,referenceCraftRevision:v.nativeModel.referenceCraftRevision}));
report.gradedTrailSamples=gradedSamples;report.terrainGrade=data.terrainGrade;
report.shiftedQuarryMarkers=shiftedQuarryMarkers;
report.landmarkBoxes={checked:landmarkBoxes.length,shifted:shiftedLandmarkBoxes};
report.finishGrade={joinJumpM:finishJoinJumpM,climbM:finishClimbM,originalClimbM:finishClimb(originalVertex)};
report.perimeterTrail={lengthM:expedition.lengthM,sectors:expedition.sectors.length,gates:expeditionRoute.gates.length,terrainCells:expedition.changedHeightCells,surfaces:[...expeditionSurfaces]};
report.gardenGeology=gardenGeology;
report.slateRimWorkings=data.slateRimWorkings;
fs.mkdirSync(path.join(root,'docs'),{recursive:true});fs.writeFileSync(path.join(root,'docs/export-validation.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
