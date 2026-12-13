// One-way conversion from the supplied, untouched browser source. Node is a
// development tool only; the packaged game contains native assets and C++.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {withRoadData} from './road-calibration.mjs';
import {measureFrontal} from './road-projection.mjs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import * as THREE from '../../TerraDrive-v1.13/dist/vendor/three.module.js';
import {mountedOn} from './mounted-wheel.mjs';
import {exportPrint} from './paint-raster.mjs';
import {Terrain} from './native-terrain.mjs';
import {buildGardenGeology} from './garden-geology.mjs';
import {signFaces} from './park-signs.mjs';
import {restock} from './high-country.mjs';
import {bunchGrass} from './bunch-grass.mjs';
import {addRanges} from './park-ridges.mjs';
import {VEHICLES} from './native-vehicles.mjs';
import {prepareNativeVehicle as assembleVehicle} from './vehicle-realism.mjs';
import {refineExpRoof} from './refine-exp-roof.mjs';
import {exportWipers} from './windscreen.mjs';
import {bodyRefinement} from './body-refinement.mjs';
import {fabScenery} from './fab-scenery.mjs';
import {scannedEnvironment} from './scanned-environment.mjs';
import {quarryTrail} from './quarry-trail.mjs';
import {addPerimeterTrail} from './perimeter-trail.mjs';
import {addTerrainChallenges} from './terrain-challenges.mjs';
import {geometryText} from './vehicle-fidelity.mjs';
import {bakePrints,splitBelt} from './soil-imprint.mjs';
import {applySlateRimExtension,applySlateRimPilot,applySlateRimWorkings} from './slate-rim-pilot.mjs';
import {refineRockPlacements} from './rock-fidelity.mjs';
import {DEEP_MUD,adventureRoutes} from './deep-mud.mjs';
import {fillBasins} from './standing-water.mjs';
import {OffroadWorld} from '../../TerraDrive-v1.13/dist/src/world.js';
import {createTrackModule as createBelt} from '../../TerraDrive-v1.13/dist/src/track-view.js';
import {SURFACE_RESPONSE_PROFILES} from '../../TerraDrive-v1.13/dist/src/surface-response.js';
import {createChallengeCourse,challengeLoopFrame} from './native-challenge-course.mjs';
import {createChallengeView} from '../../TerraDrive-v1.13/dist/src/challenge-view.js';
import {buildRockCourses,challengeCollisionMesh,inQuarry} from './offroad-courses.mjs';
import {vehicleAdditions,suspensionModels,environmentModels} from './native-models.mjs';
import {refineVehicle,staggeredRearRim} from './vehicle-fidelity.mjs';
import {brakeSpec,brakeRotor,brakeCaliper,exportBrakes} from './brake-assembly.mjs';
import {beginSourceExport,publishSourceExport} from './source-export-state.mjs';
import {skySet} from './park-skies.mjs';
import {bakeTireFits} from './tire-fit.mjs';
import {readCachedJson} from './read-cached-json.mjs';
import {fitRoadLights} from './passing-lamps.mjs';

function prepareNativeVehicle(spec){
 const result=assembleVehicle(spec), {view}=result;
 view.root.userData.nativeFidelity.roadLights=fitRoadLights(view,spec,THREE,matId);
 return result;
}

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const out=path.join(root,'SourceAssets'),data=path.join(root,'Content','NativeData');
const manifestPath=path.join(out,'import.json');
fs.mkdirSync(out,{recursive:true});fs.mkdirSync(data,{recursive:true});
beginSourceExport(root);
buildGardenGeology(data);
globalThis.document={createElement(){return {width:0,height:0,getContext:()=>({fillRect(){},fillText(){},putImageData(){},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),createRadialGradient:()=>({addColorStop(){}}),createLinearGradient:()=>({addColorStop(){}})})}}};
const mats=[],matIds=new Map(),assets=[],tints=new Map();
function createTrackModule(spec,materials){
 const pod=createBelt(spec,materials);
 splitBelt(THREE,pod.root,assets,exportObj);
 return pod;
}
// Retain existing material IDs when geometry changes. Otherwise adding one
// seat fabric renumbers every scenery OBJ and forces unrelated bulk imports.
const materialKeys=['color','roughness','metallic','opacity','vertexColors','diffuse','alpha','alphaTest','clearcoat','coatRoughness','emissive','role','automotive','automotiveOwner','bodyCoat','rain','normal','roughMap'];
const materialKey=d=>JSON.stringify(materialKeys.map(k=>d[k]??null)),previousMaterials=new Map();
let nextMaterial=0;
const cachedMaterials=readCachedJson(manifestPath)?.materials;
if(Array.isArray(cachedMaterials)){
 for(const m of cachedMaterials){
  if(typeof m?.id!=='string'||!/^M_\d+$/.test(m.id))continue;
  const key=materialKey(m);if(!previousMaterials.has(key))previousMaterials.set(key,[]);
  previousMaterials.get(key).push(m.id);nextMaterial=Math.max(nextMaterial,Number(m.id.slice(2))+1);
 }
}
const automotiveRoles=new Set(['paint','carbon','black','rubber','metal','satinMetal','plastic','alcantara','wheel','rotor','brakeSteel','wood','canvas']);
function matId(m){
 if(m.userData.automotive&&!automotiveRoles.has(m.userData.automotive))throw new Error('Unmapped automotive finish: '+m.userData.automotive);
 if(matIds.has(m.uuid))return matIds.get(m.uuid);
 if(m.map?.userData?.print&&!m.map.userData.source)m.map.userData.source=exportPrint(out,m.map);
 const record={color:m.color?.toArray()||[1,1,1],roughness:m.roughness??.85,metallic:m.metalness??0,opacity:m.transparent?m.opacity:1,vertexColors:!!m.vertexColors,diffuse:m.map?.userData?.source||null,alpha:m.alphaMap?.userData?.source||null,alphaTest:m.alphaTest||0,clearcoat:m.clearcoat||0,coatRoughness:m.clearcoatRoughness??.15,emissive:m.emissive?.toArray().map(v=>v*(m.emissiveIntensity??1))||[0,0,0],role:m.userData.nativeRole||'',automotive:m.userData.automotive||'',automotiveOwner:m.userData.automotiveOwner||'',normal:m.normalMap?.userData?.source||null,roughMap:m.roughnessMap?.userData?.source||null};
 if(m.userData.rain)record.rain=m.userData.rain;
 if(m.userData.bodyCoat)record.bodyCoat=m.userData.bodyCoat;
 const available=previousMaterials.get(materialKey(record));
 const id=available?.length?available.shift():'M_'+String(nextMaterial++).padStart(3,'0');
 matIds.set(m.uuid,id);mats.push({id,...record});return id;
}
function exportObj(name,group,excludeCanvas=false,rimSide=0){
 let sizeMark=false;
 group.updateMatrixWorld(true);let lines=['# Converted directly from Terra Drive 1.15 source. Metres baked to Unreal centimetres.'],offset=1,slots=[];
 group.traverse(obj=>{if(!obj.isMesh||!obj.visible||(rimSide&&!mountedOn(obj,rimSide)))return;const n=obj.isInstancedMesh?obj.count:1;
 if(name.endsWith('_tire')){
   // The last group uses the same rubber material as the tread. Taller
   // replacements inherit everything except the factory size mark.
   if(obj.userData.factorySize&&!sizeMark){lines.push('# factory size');sizeMark=true;}
   if(sizeMark&&!obj.userData.factorySize)throw Error(name+' factory size must be the final group');
 }
 for(let instance=0;instance<n;instance++){
 const matrix=obj.matrixWorld.clone();if(obj.isInstancedMesh){const im=new THREE.Matrix4();obj.getMatrixAt(instance,im);matrix.multiply(im);}
 const geo=obj.geometry,pa=geo.attributes.position,na=geo.attributes.normal,uv=geo.attributes.uv,normalMatrix=new THREE.Matrix3().getNormalMatrix(matrix);
 // UE 5.8's Interchange OBJ translator flips OBJ Y itself. Emit a
 // right-handed (Z,X,Y) basis so the imported mesh becomes (Z,-X,Y).
 const v=new THREE.Vector3();for(let i=0;i<pa.count;i++){v.fromBufferAttribute(pa,i).applyMatrix4(matrix);lines.push(`v ${v.z*100} ${v.x*100} ${v.y*100}`);}
 for(let i=0;i<pa.count;i++){v.set(0,1,0);if(na)v.fromBufferAttribute(na,i);v.applyMatrix3(normalMatrix).normalize();lines.push(`vn ${v.z} ${v.x} ${v.y}`);}
 for(let i=0;i<pa.count;i++)lines.push(`vt ${uv?uv.getX(i):0} ${uv?uv.getY(i):0}`);
 const materials=Array.isArray(obj.material)?obj.material:[obj.material],idx=geo.index;
 const groups=Array.isArray(obj.material)&&geo.groups.length?geo.groups:[{start:0,count:idx?idx.count:pa.count,materialIndex:0}];
 for(const g of groups){const mat=materials[g.materialIndex]||materials[0];
 // Browser-generated canvas lettering has no pixels in this one-way exporter.
 // Exclude unavailable raster planes; native lettering is real geometry.
 if(excludeCanvas&&mat.map?.isCanvasTexture&&!mat.map?.userData?.source)continue;
 const mid=matId(mat);if(!slots.includes(mid))slots.push(mid);lines.push('usemtl '+mid);for(let k=g.start;k<g.start+g.count;k+=3){const ids=[0,1,2].map(t=>offset+(idx?idx.getX(k+t):k+t));lines.push('f '+ids.map(i=>`${i}/${i}/${i}`).join(' '));
 // OBJ has no vertex-color stream in this importer. Preserve the source's
 // mean tint per material instead of turning white-base foliage white.
 if(mat.vertexColors&&geo.attributes.color){const c=geo.attributes.color,s=tints.get(mid)||[0,0,0,0];for(const id of ids){const j=id-offset;s[0]+=c.getX(j);s[1]+=c.getY(j);s[2]+=c.getZ(j);s[3]++;}tints.set(mid,s);}
 }}
 offset+=pa.count;
 }});
 const obj=lines.join('\n');fs.writeFileSync(path.join(out,name+'.obj'),obj);assets.push({name,slots,sha256:crypto.createHash('sha256').update(obj).digest('hex')});return name;
}
const terrain=new Terrain(),surfaces=['dirt','asphalt','mud','wetland','rock','sand','snow'];
// Start each export from the source samples, including on a retry after an
// interrupted publication. Course grades and painted surfaces are applied once.
const n=1601,step=.5,origin=-400,field=Buffer.alloc(16+n*n*9);
field.writeUInt32LE(0x54445256,0);
field.writeUInt32LE(n,4);
field.writeFloatLE(step,8);
field.writeFloatLE(origin,12);
let offset=16;
for(let row=0;row<n;row++){
 const x=origin+row*step;
 for(let col=0;col<n;col++,offset+=9){
  const y=origin+col*step,sample=terrain.sample(-y,x);
  field.writeFloatLE(sample.height,offset);
  field.writeFloatLE(sample.waterDepth,offset+4);
  field[offset+8]=surfaces.indexOf(sample.surface);
 }
 if(row%400===0)console.log('Terrain row',row,'/',n);
}
const vehicles=[];for(const spec of VEHICLES.map(withRoadData)){const {view,parts}=prepareNativeVehicle(spec);
 const frontal=measureFrontal(spec,view,parts);
 spec.stockFrontalAreaM2=frontal.area;
 spec.stockExposedWheelsM2=frontal.wheels;
 if(spec.bodyStyle==='earthcruiser')view.root.userData.nativeFidelity.roofDamageTopology=refineExpRoof(view.body);
 const prefix=spec.id.replaceAll('-','_');
 // Isolate the moving steering assembly. The body retains the column,
 // gauges and fixed switch stalks. Preserve the analytical hub transform
 // and export the wheel in shaft coordinates for arbitrary turns.
 const {wheel,slot,config}=view.cockpit;
 const {parent}=wheel,center=wheel.position.clone(),tilt=wheel.quaternion.clone();
 wheel.removeFromParent();
 wheel.position.set(0,0,0);wheel.quaternion.identity();
 exportWipers(view,prefix,out);
 exportObj(prefix+'_body',view.root,true);
 exportObj(prefix+'_steering',wheel,true);
 parent.add(wheel);wheel.position.copy(center);wheel.quaternion.copy(tilt);
 wheel.updateWorldMatrix(true,true);
 const mirrors=view.cockpit.mirrors.map(({panes,...optics})=>({
   ...optics,slots:panes.map(p=>matId(p.material))
 }));
 const cockpit={...config,material:matId(slot),mirrors};
 exportObj(prefix+'_wheel',view.wheels[0].root,true,1);
 exportObj(prefix+'_tire',parts.tire,true);
 if(parts.rearTire)exportObj(prefix+'_rear_tire',parts.rearTire,true);
 exportObj(prefix+'_rim',parts.rim,true,1);
 exportObj(prefix+'_rim_right',parts.rim,true,-1);
 const rearRim=staggeredRearRim(spec);
 if(rearRim){
   exportObj(prefix+'_rear_rim',rearRim,true,1);
   exportObj(prefix+'_rear_rim_right',rearRim,true,-1);
 }
 const caliperPorts=exportBrakes(exportObj,prefix,spec.id);
 const {hub,bore}=brakeSpec(spec.id);
 const track=createTrackModule({...spec,tracks:{length:1.35,width:.48}},view.materials);track.track.update({rotation:0});exportObj(prefix+'_track',track.root);
 const bodyMaterials=assets.find(a=>a.name===prefix+'_body').slots.map(id=>mats.find(m=>m.id===id));
 const lamps=bodyMaterials.filter(m=>['brake','reverse'].includes(m.role)).map(m=>({material:m.id,role:m.role}));
 // Reference the source slot, not an importer's numeric section order.
 // The monster truck has separately UV-mapped exterior artwork.
 const weatherSlots=bodyMaterials.filter(m=>m.opacity===1&&(!m.role||m.role==='paint'||m.role==='carbon')&&
   (['paint','plastic','black','satinMetal','metal','carbon','rubber','canvas'].includes(m.automotive)||
    m.diffuse?.startsWith('vehicle/TD_'))).map(m=>m.id);
 if(!weatherSlots.length)throw Error('Missing exterior finishes on '+prefix);
 const combustionSlots=bodyMaterials.filter(m=>m.role==='exhaust'||m.role==='combustion').map(m=>m.id);
 const exhaustSlots=bodyMaterials.filter(m=>m.role==='exhaust').map(m=>m.id);
 const rearReservoirSlots=bodyMaterials.filter(m=>m.role==='rearReservoir').map(m=>m.id);
 const glassSlots=bodyMaterials.filter(m=>m.role==='glass').map(m=>m.id);
 const wiperSlot=bodyMaterials.find(m=>m.role==='wiper'&&!m.rain?.rear)?.id;
 const rearWiperSlot=bodyMaterials.find(m=>m.role==='wiper'&&m.rain?.rear)?.id;
 vehicles.push({...spec,asset:prefix,cockpit,lamps,weatherSlots,glassSlots,wiperSlot,rearWiperSlot,combustionSlots,caliperPorts,wheelSeatCM:100*hub,rearSeatCM:100*brakeSpec(spec.id,false).hub,
   staggeredRims:!!rearRim,journalRadiusCM:100*bore,...(exhaustSlots.length?{exhaustSlots}:{}),
  ...(rearReservoirSlots.length?{rearReservoirSlots}:{}),nativeModel:{...view.root.userData.nativeFidelity,construction:view.root.userData.nativeConstruction,handedRims:true,upgradeTireBeads:true,bodyShape:spec.bodyStyle==='urus'?{...view.root.userData.visualModel,refinement:view.root.userData.bodyRefinement}:view.root.userData.bodyRefinement}});
 view.dispose();console.log('Vehicle exported',spec.name);}
// Export the actual shared scenery geometry and original placements.
const world=Object.create(OffroadWorld.prototype);Object.assign(world,{terrain,scene:new THREE.Scene(),groundMeshes:new Map(),spec:VEHICLES[0],clock:0,_textureLoader:{load(url){return new THREE.Texture();}}});
terrain.obstacles=[];world._createVegetation();world._createLandmarks();
signFaces(world);
restock(world);
world.scene.updateMatrixWorld(true);
const placements=[],meshMap=new Map();let counter=0;
world.scene.traverse(obj=>{if(!obj.isMesh||!obj.visible)return;if(obj.name==='broken-tree-stumps')return;
 const key=obj.geometry.uuid+':'+(Array.isArray(obj.material)?obj.material.map(m=>m.uuid).join(','):obj.material.uuid);let asset=meshMap.get(key);
 if(!asset){asset='scenery_'+String(counter++).padStart(3,'0');meshMap.set(key,asset);const mesh=new THREE.Mesh(obj.geometry,obj.material);exportObj(asset,mesh);}
 const count=obj.isInstancedMesh?obj.count:1,instances=[];for(let i=0;i<count;i++){const m=obj.matrixWorld.clone();if(obj.isInstancedMesh){const im=new THREE.Matrix4();obj.getMatrixAt(i,im);m.multiply(im);}const p=new THREE.Vector3(),q=new THREE.Quaternion(),s=new THREE.Vector3();m.decompose(p,q,s);if(Math.max(s.x,s.y,s.z)<.0001)continue;
 // Conjugation by (old Z,-old X,old Y), including the handedness reversal.
 const color=new THREE.Color(1,1,1);if(obj.isInstancedMesh&&obj.instanceColor)obj.getColorAt(i,color);
 instances.push({index:i,p:[p.z*100,-p.x*100,p.y*100],q:[-q.z,q.x,-q.y,q.w],s:[s.z,s.x,s.y],color:color.toArray()});}
 const id=placements.length;obj.userData.nativeGroup=id;placements.push({asset,crushable:/grass|sedges|tussock|cattail/.test(obj.name),instances:instances.filter(i=>!inQuarry(i.p[0]/100,i.p[1]/100))});
});
// Keep each rigid landmark's mesh parts and collision boxes on one anchor.
function landmark(group,colliders){
 const parts=[];
 group.traverse(obj=>{
  const placement=placements[obj.userData.nativeGroup];
  if(placement)parts.push(...placement.instances);
 });
 return {x:group.position.z,y:-group.position.x,parts,colliders};
}
const landmarks=world.signRecords.map(sign=>landmark(sign.group,sign.obstacles.map(({obstacle})=>obstacle)));
const station=terrain.obstacles.find(o=>o.id==='building-field-station');
const stationGroup=world.scene.children.find(obj=>obj.isGroup&&obj.position.x===station.x&&obj.position.z===station.z);
if(!stationGroup)throw Error('Field Station mesh group is missing');
landmarks.push(landmark(stationGroup,[station]));
const trees=(world.treeRecords||[]).filter(t=>!inQuarry(t.z,-t.x)).map(t=>({id:t.id,p:[t.z*100,-t.x*100,terrain.heightAt(t.x,t.z)*100],radius:t.obstacle.radius*100,height:t.height*100,parts:Object.values(t.meshes).filter(m=>m?.isMesh).map(m=>({group:m.userData.nativeGroup,index:t.meshes.index}))}));
const course=createChallengeCourse(),view=createChallengeView(course),quarry=buildRockCourses(terrain);
const constructed=[
 {asset:exportObj('summit_park',view.group),collision:exportObj('summit_park_collision',challengeCollisionMesh(course)),surface:1},
 {asset:exportObj('granite_trials',quarry.group),surface:4}
];
const routes=[
 {name:'Summit full loop',hint:'Long run-up: build speed and hold a smooth line. Grip requires real tire contact even upside down.',zone:6,yaw:0,spawn:[-16900,23600,472],gateWidth:8.8,gateDirections:[1,1,-1,1],gates:[[-14000,23600,472],[0,23600,472],[5800,22900,4472],[14300,22200,472]]},
 {name:'Tabletop jump',hint:'Progressive take-off and landing. Lift before the lip to control pitch.',zone:6,yaw:0,spawn:[-14400,18300,460],gateWidth:9,gates:[[-12500,18300,483],[-10000,18300,715],[-6800,18300,460]]},
 {name:'Gap jump',hint:'33-foot gap with no hidden support. Approach square and land with the wheels aligned.',zone:6,yaw:0,spawn:[-6000,18300,460],gateWidth:9,gates:[[-2000,18300,481],[-100,18300,781],[3300,18300,481]]},
 {name:'Balance and articulation',hint:'Narrow ramp, then seven alternating bumps. Try open axles against locked axles.',zone:6,yaw:0,spawn:[-13500,15700,460],gateWidth:3.5,gates:[[-10000,15700,615],[-5400,15700,460],[4500,15700,460]]},
 ...quarry.routes
];
for(const spec of VEHICLES){const prefix=spec.id.replaceAll('-','_'),parts=vehicleAdditions(spec);exportObj(prefix+'_armor',parts.armor);exportObj(prefix+'_equipment',parts.equipment);}
const suspension=suspensionModels();exportObj('detail_coil',suspension.coil);exportObj('detail_airstrut',suspension.air);exportObj('detail_nitrogenstrut',suspension.nitrogen);
const pinion=brakeSpec('pinion');
exportObj('detail_pinion_disc',brakeRotor(pinion));
exportObj('detail_pinion_caliper',brakeCaliper(pinion));
const clod=new THREE.Group();clod.add(new THREE.Mesh(new THREE.IcosahedronGeometry(.5,1),new THREE.MeshStandardMaterial({color:'#766858',roughness:.96})));exportObj('detail_soil_clod',clod);
for(let i=0;i<3;++i){
 const stand=bunchGrass(i);
 exportObj(stand.name,stand);
}
const environment=environmentModels(terrain,routes,terrain.zones),scans=scannedEnvironment(root,terrain,routes),trail=quarryTrail(terrain,scans,quarry.base);routes.push(trail.route);
routes.push(...adventureRoutes(terrain));
const fab=fabScenery(root,terrain,routes,quarry.base),rockFidelity=refineRockPlacements(terrain,scans,environment,fab);
environment.assets.push(...scans.assets);environment.placements.push(...scans.placements);for(const a of environment.assets)exportObj(a.name,a.group);
const trailDistance=p=>Math.min(...trail.samples.map(s=>Math.hypot(s.x*100-p[0],s.y*100-p[1])));
for(let i=trees.length-1;i>=0;--i)if(trailDistance(trees[i].p)<340+trees[i].radius){
 for(const part of trees[i].parts)placements[part.group].instances=placements[part.group].instances.filter(p=>p.index!==part.index);
 trees.splice(i,1);
}
for(const group of placements)if(group.crushable)group.instances=group.instances.filter(p=>trailDistance(p.p)>300);
for(const group of environment.placements)if(!/^scan_(?:mountainside|boulder_01|grass_medium_01)_/.test(group.asset))group.instances=group.instances.filter(p=>trailDistance(p.p)>(group.solid?500:300));
for(const [name,color] of [['amber','#ffae43'],['blue','#40b6e3']]){
 const post=new THREE.Group();
 const base=new THREE.Mesh(new THREE.CylinderGeometry(.044,.065,.80,12),new THREE.MeshStandardMaterial({color:'#30383a',roughness:.71}));
 base.position.y=.40;
 const cap=new THREE.Mesh(new THREE.CylinderGeometry(.052,.052,.25,12),new THREE.MeshStandardMaterial({color,roughness:.46}));
 cap.position.y=.68;
 post.add(base,cap);
 exportObj('trail_challenge_'+name,post);
}
function exportGraniteLineSign(name,text,color,direction){
 const sign=new THREE.Group();
 const stem=new THREE.Mesh(new THREE.CylinderGeometry(.036,.055,1.28,12),
  new THREE.MeshStandardMaterial({color:'#333a3a',roughness:.78}));
 stem.position.y=.64;sign.add(stem);
 const board=new THREE.Mesh(new THREE.BoxGeometry(1.26,.37,.065),
  new THREE.MeshStandardMaterial({color,roughness:.57}));
 board.position.y=1.30;sign.add(board);
 const ink=new THREE.MeshStandardMaterial({color:'#f4eee1',roughness:.68});
 const label=geometryText(sign,text,1.00,.119,ink);
 label.position.set(0,1.255,-.037);label.rotation.y=Math.PI;
 for(const [x,y,angle]of [[.625,1.332,-direction*Math.PI/4],[.625,1.266,direction*Math.PI/4]]){
  const arrow=new THREE.Mesh(new THREE.BoxGeometry(.085,.026,.018),ink);
  arrow.position.set(direction*x,y,-.035);arrow.rotation.z=angle;sign.add(arrow);
 }
 exportObj(name,sign);
}
exportGraniteLineSign('granite_line_lockers','LOCKERS','#7b430e',1);
exportGraniteLineSign('granite_line_bench','BENCH','#245a77',-1);
const tinted=new Set();
for(const g of [...placements,...environment.placements])if(g.instances.some(i=>i.color.some(c=>Math.abs(c-1)>.00001)))
 for(const slot of assets.find(a=>a.name===g.asset).slots)tinted.add(slot);
for(const m of mats){const t=tints.get(m.id);if(t?.[3])m.vertexTint=t.slice(0,3).map(v=>v/t[3]);m.instanceTint=tinted.has(m.id);}
const manifest={version:'1.15.0',nativeRevision:'body-circle-fab-2',displayUnits:'imperial',meshSchema:2,coordinates:'Unreal cm: X=source Z, Y=-source X, Z=source Y; terrain rows are Unreal X',assets,materials:mats,vehicles,surfaces,profiles:SURFACE_RESPONSE_PROFILES,zones:[...terrain.zones,quarry.zone],placements,nativeDetails:environment.placements,trees,obstacles:terrain.obstacles,constructed,routes,challengeFeatures:course.features.map(f=>({id:f.id,triangles:f.triangles.length})),quarryBaseM:quarry.base,fabScenery:fab,rockFidelity,loopFrames:Array.from({length:25},(_,i)=>{const f=challengeLoopFrame(i*Math.PI*2/24),p=f.point,n=f.normal,t=f.tangent;return {p:[p.z*100,-p.x*100,p.y*100],n:[n.z,-n.x,n.y],t:[t.z,-t.x,t.y]};})};
manifest.nativeRevision='boulders-mud-park-21';manifest.deepMud=DEEP_MUD;
manifest.terrainGrade=terrain.gradeVersion;
manifest.quarryTrail={samples:trail.samples,lengthM:trail.lengthM,widthM:trail.widthM,
 assetCounts:{cliffs:0,boulders:environment.placements.filter(g=>g.snapBoulder).flatMap(g=>g.instances).filter(p=>trailDistance(p.p)<3000).length,grass:trail.assetCounts.grass},
 retiredOpenCliffPlacements:trail.assetCounts.cliffs,routeIndex:8};
addPerimeterTrail(manifest,field,(x,y)=>terrain.heightAt(-y,x),landmarks);
bakePrints(root,manifest);
applySlateRimPilot(manifest,field);
applySlateRimExtension(manifest,field);
addTerrainChallenges(manifest,field);
applySlateRimWorkings(manifest,field);
fillBasins(manifest,field,exportObj);
// Fit the exact exported coachwork before publishing either manifest.
await bakeTireFits(root,manifest);
addRanges(manifest,field,exportObj);
fs.copyFileSync(path.join(root,'..','TerraDrive-v1.13','dist','assets','terrain','manifest.json'),path.join(data,'texture-credits.json'));
manifest.parkSkies=skySet();
publishSourceExport(root,manifest,field);
console.log('Export complete:',assets.length,'meshes,',placements.length,'instance groups,',trees.length,'trees');
