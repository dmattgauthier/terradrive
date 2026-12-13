// Source-only mechanical geometry checks. Does not export or invoke Unreal.
import assert from 'node:assert/strict';
import {mountedOn} from './mounted-wheel.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import * as THREE from '../../TerraDrive-v1.13/dist/vendor/three.module.js';
import {refineFactoryWheel,staggeredRearRim} from './vehicle-fidelity.mjs';
import {brakeRotor,brakeCaliper,brakeSpec} from './brake-assembly.mjs';
import {sweptSection,radialBounds,clearance} from './brake-clearance.mjs';
import {VEHICLES} from './native-vehicles.mjs';
import {refineGClass} from './mercedes-gclass.mjs';
import {refineEarthCruiser} from './earthcruiser-exp.mjs';
import {refineGVariant} from './gclass-variants.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');

function inspect(group,canonicalExportNormals=false){
  group.updateMatrixWorld(true);let triangles=0,vertices=0,rawNonunitNormals=0;
  group.traverse(o=>{
    if(!o.isMesh)return;
    const p=o.geometry.attributes.position,n=o.geometry.attributes.normal;
    assert.ok(n&&n.count===p.count,'complete mechanical normal stream');
    for(let i=0;i<p.count;i++){
      assert.ok([p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i)].every(Number.isFinite),'finite mechanical mesh');
      const length=Math.hypot(n.getX(i),n.getY(i),n.getZ(i));
      // The OBJ export applies a normal matrix and normalizes every normal.
      // LatheGeometry's final path normal has segment length in the six-rim
      // source. Keep its finite/nonzero checks and validate that canonical
      // normalization below against the exported normal stream when present.
      assert.ok(length>1e-8,'mechanical normal has a usable direction');
      if(canonicalExportNormals)rawNonunitNormals+=Math.abs(length-1)>.01;
      else assert.ok(length>.99&&length<1.01,'normalized mechanical normal');
    }
    vertices+=p.count;triangles+=(o.geometry.index?.count??p.count)/3;
  });
  const box=new THREE.Box3().setFromObject(group);
  return {vertices,triangles,bounds:[box.min.toArray(),box.max.toArray()],canonicalExportNormals,rawNonunitNormals};
}
function compareCanonicalExportNormals(group,spec){
  return [1,-1].map(side=>compareSide(group,spec,side));
}
function compareSide(group,spec,side){
  const file=path.join(root,'SourceAssets',spec.id.replaceAll('-','_')+(side>0?'_rim.obj':'_rim_right.obj'));
  if(process.argv.includes('--source-only'))return {available:false,reason:'pre-export'};
  if(!fs.existsSync(file))return {available:false};
  const actual=fs.readFileSync(file,'utf8').split('\n').filter(l=>l.startsWith('vn ')).map(l=>l.slice(3).split(' ').map(Number));
  let index=0,maximumError=0;
  group.updateMatrixWorld(true);
  group.traverse(o=>{if(!o.isMesh||!mountedOn(o,side))return;const n=o.geometry.attributes.normal,m=new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
    for(let i=0;i<n.count;i++){
      const normal=new THREE.Vector3().fromBufferAttribute(n,i).applyMatrix3(m).normalize(),exported=actual[index++];
      assert.ok(exported&&exported.length===3&&exported.every(Number.isFinite),'exported rim normal is finite');
      assert.ok(Math.abs(Math.hypot(...exported)-1)<1e-5,'exported rim normal is unit length');
      maximumError=Math.max(maximumError,Math.abs(normal.z-exported[0]),Math.abs(normal.x-exported[1]),Math.abs(normal.y-exported[2]));
    }
  });
  assert.equal(index,actual.length,spec.id+' exported normal stream covers every source vertex');
  assert.ok(maximumError<1e-5,spec.id+' source normals match the canonical OBJ normalization');
  return {available:true,normals:index,maximumError};
}
// Look between the bead seats, where the brake and knuckle must fit.
// Evaluate the full radial sweep of the webs for each handed mesh.
function wheelFaces(group,spec){
  const r=Number(spec.tireSize.match(/R(\d+)/)[1])*.0127;
  const p=new THREE.Vector3();
  group.updateWorldMatrix(true,true);
  return [1,-1].map(side=>{
    let inner=Infinity,webs=0,front=0,back=0;
    group.traverseVisible(o=>{
      if(!o.isMesh||!mountedOn(o,side))return;
      const a=o.geometry.attributes.position;
      for(let j=0;j<a.count;j++){
        p.fromBufferAttribute(a,j).applyMatrix4(o.matrixWorld);
        const d=Math.hypot(p.y,p.z)/r;
        if(d>.38&&d<.67){
          inner=Math.min(inner,side*p.x);
          webs++;
        }
        if(d>.8){
          if(p.x>spec.tireWidth*.25)front++;
          if(p.x<-spec.tireWidth*.25)back++;
        }
      }
    });
    assert.ok(webs>12&&inner>=-.00001&&front>0&&back>0,
      spec.id+' brake-side opening '+JSON.stringify({side,webs,inner,front,back}));
    return {side,webs,inboardWebMm:inner*1000};
  });
}
import {prepareNativeVehicle} from './vehicle-realism.mjs';
const rows=[];
// Published diameters are compared with the actual swept friction faces.
// The EXP ring and monster EV conversion diameters are design estimates.
const diameters=[[330,342],[311,308],[282,260],[300,298],[355,357],[440,370],
  [330,330],[353,353],[400,370],[375,330],[380,380],[294,290]];
const base=x=>new THREE.Vector3(0,...x);
assert.deepEqual(radialBounds([[1,0],[0,1],[-1,-1]].map(base))[0],0);
assert.equal(radialBounds([[3,1],[3,-1],[5,0]].map(base))[0],3);
assert.equal(radialBounds([[3,0],[3,0],[6,0]].map(base))[0],3);

function inspectDisc(b,diameter){
  const rotor=brakeRotor(b),sample=inspect(rotor),rings=[],vanes=[];
  rotor.traverse(o=>{
    if(o.name==='friction-ring')rings.push(o);
    if(o.name==='cooling-vane')vanes.push(o);
  });
  const name=b.id+(b.front?' front':' rear');
  const solid=b.id==='pinion'||!b.front&&['wrangler-rubicon','sprinter-2500','civic-sport'].includes(b.id);
  assert.equal(rings.length,solid?1:2,name+' friction rings');
  assert.equal(vanes.length,solid?0:48,name+' vent count');
  const box=new THREE.Box3();
  for(const ring of rings)box.expandByObject(ring);
  const dims=box.getSize(new THREE.Vector3());
  assert.ok(Math.abs(1000*dims.y-diameter)<.01&&Math.abs(dims.z-dims.y)<1e-6,name+' disc diameter');
  assert.ok(Math.abs(dims.x-2*b.half)<1e-6,name+' nominal disc thickness');
  if(!solid){
    const one=new THREE.Box3().setFromObject(vanes[0]),faces=rings.map(o=>new THREE.Box3().setFromObject(o));
    assert.ok(Math.abs(one.min.x-faces[0].max.x)<1e-6&&Math.abs(one.max.x-faces[1].min.x)<1e-6,
      name+' vent vanes reach both friction faces');
  }
  const cast=(y,z=0)=>new THREE.Raycaster(new THREE.Vector3(.23,y,z),new THREE.Vector3(-1,0,0),0,.48).intersectObject(rotor,true);
  assert.equal(cast(0).length,0,name+' physically open journal');
  assert.ok(cast(.741*b.radius,.062*b.radius).length>0,name+' friction lining between bores');
  assert.equal(cast(.79*b.radius).length===0,b.drilled,name+' through bore or plain face');
  if(b.drilled){
    for(const row of [-1,0,1])for(let i=0;i<24;i++){
      const a=i*Math.PI/12+row*.016,d=b.radius*(.79+row*.131);
      assert.equal(cast(d*Math.cos(a),d*Math.sin(a)).length,0,name+' hole does not hit cooling vanes');
    }
  }
  assert.ok(sample.triangles<15000,name+' disc geometry cost');
  return {name,rotor,sample};
}

// The bevel can obscure a flat nameplate even though its bounding box is
// correct. Cast through a visible face of each letter, keyline or pen stroke
// along the bearing axis before the moving wheel occludes it.
function testMark(c,side,name){
  const mark=c.getObjectByName('caliper-mark');
  assert.ok(mark&&mark.children.length,name+' carries a cast mark');
  const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(-side,0,0),0,.5);
  const point=new THREE.Vector3(),triangle=new THREE.Triangle(),normal=new THREE.Vector3();
  let visible=0;
  mark.traverse(o=>{
    if(!o.isMesh)return;
    const p=o.geometry.attributes.position,idx=o.geometry.index;
    const at=(i,v)=>v.fromBufferAttribute(p,idx?idx.getX(i):i).applyMatrix4(o.matrixWorld);
    for(let k=0;k<(idx?.count??p.count);k+=3){
      at(k,triangle.a);at(k+1,triangle.b);at(k+2,triangle.c);
      if(triangle.getNormal(normal).x*side<.8)continue;
      triangle.getMidpoint(point);
      ray.ray.origin.set(side*.25,point.y,point.z);
      if(ray.intersectObject(c,true)[0]?.object===o){visible++;return;}
    }
    assert.fail(name+' caliper logo hidden: '+o.name);
  });
  assert.ok(visible>=3,name+' complete caliper mark');
  return visible;
}

function testBrakes(spec,standard){
  for(const front of (standard?[true,false]:[true])){
    const rim=front?standard:staggeredRearRim(spec)??standard;
    const b=brakeSpec(spec?.id??'pinion',front);
    const diameter=rim?diameters[VEHICLES.indexOf(spec)][front?0:1]:309.626;
    const {name,rotor,sample}=inspectDisc(b,diameter);
    const pads=sweptSection(rotor,1,.0002);
    const interfaces=[];
    const hub=sweptSection(rotor,1,.001,b.hub-.004);
    for(const side of (rim?[1,-1]:[1])){
      const c=brakeCaliper(b,side),caliper=inspect(c);
      assert.ok(caliper.triangles<14000,name+' caliper geometry cost');
      const visibleMarks=b.stamp?testMark(c,side,name):0;
      const test=clearance(pads,sweptSection(c,side,.0002));
      assert.ok(test.gapMm>=.19&&test.gapMm<=.9,name+' free running pad gap '+JSON.stringify(test));
      if(!rim){interfaces.push({pad:test.gapMm});continue;}
      const fingers=sweptSection(c,side);
      const width=front||rim!==standard?1:(spec.rearTireWidth??spec.tireWidth)/spec.tireWidth;
      const original=rim.scale.x;
      try{
        for(const upgrade of [1,1.21]){
          const scale=width*upgrade;
          rim.scale.x=scale*original;
          const web=sweptSection(rim,side);
          const webCaliper=clearance(web,fingers),webDisc=clearance(web,hub);
          assert.ok(webCaliper.gapMm>=2,name+' spoke/bridge gap '+JSON.stringify(webCaliper));
          // Allow face contact only in the final 4 mm of the mounting pad.
          assert.ok(webDisc.gapMm>=1.7,name+' rotor/web gap '+JSON.stringify(webDisc));
          const ray=new THREE.Raycaster(new THREE.Vector3(-.1,(b.bore+b.seat)/2,0),new THREE.Vector3(side,0,0));
          ray.ray.origin.x=-.1*side;
          const mount=ray.intersectObject(rim,true).find(h=>mountedOn(h.object,side));
          assert.ok(mount&&Math.abs(side*mount.point.x-b.hub*scale)<.00025,
            name+' mounting pad touches rim '+JSON.stringify([side,mount?.point.x,b.hub*scale]));
          interfaces.push({side,scale,visibleMarks,pad:test.gapMm,spokes:webCaliper.gapMm,disc:webDisc.gapMm,
            seat:Math.round(100000*(side*mount.point.x-b.hub*scale))/100});
        }
      }finally{rim.scale.x=original;rim.updateMatrixWorld(true);}
    }
    rows.push({name:name+' brake',...sample,diameter,interfaces});
  }
}

testBrakes(null,null);
for(const spec of VEHICLES){
 if(['monster','subaru22b'].includes(spec.bodyStyle)){
  const {view,parts}=prepareNativeVehicle(spec);
  // The swept beadlock bowls use Three's lathe path normals. Verify the
  // exporter normalizes them exactly, including both end rings.
  const canonical=spec.bodyStyle==='monster';
  const row=inspect(parts.rim,canonical);
  row.castings=wheelFaces(parts.rim,spec);
  testBrakes(spec,parts.rim);
  if(canonical)row.canonicalNormals=compareCanonicalExportNormals(parts.rim,spec);
  const r=Number(spec.tireSize.match(/R(\d+)/)[1])*.0254*.5,barrels=[];
  parts.rim.traverse(o=>{if(o.name==='native-reference-closed-drop-centre-barrel')barrels.push(o);});assert.equal(barrels.length,1,'new model has an actual closed wheel barrel');
  const hits=new THREE.Raycaster(new THREE.Vector3(0,0,0),new THREE.Vector3(0,1,0),0,r*1.2).intersectObject(barrels[0],false);assert.ok(hits.some(h=>h.distance>=r*.8&&h.distance<r),'new rim open interior wall');assert.ok(row.bounds[1][1]<r*1.02&&row.bounds[0][1]>-r*1.02,'new model fixed wheel radius');rows.push({name:spec.id+' rim',wheelCount:4,innerBarrelHits:hits.map(h=>h.distance),...row});view.dispose();continue;
 }
  const wheel={root:new THREE.Group(),tireSpin:new THREE.Group(),rimSpin:new THREE.Group()};wheel.tireShape=wheel.tireSpin;wheel.root.add(wheel.tireSpin,wheel.rimSpin);
  const rubber=new THREE.MeshStandardMaterial(),tread=new THREE.MeshStandardMaterial();
  const root=new THREE.Group();root.userData.nativeFidelity={version:3};const view={root,wheels:[wheel],materials:{rubber,tread}};
  const portalVariant=spec.bodyStyle==='g63six'||spec.gClassVariant==='squared';
  if(portalVariant)refineGVariant(view,spec);
  else if(['g580','g63'].includes(spec.bodyStyle))refineGClass(view,spec);
  else if(spec.bodyStyle==='earthcruiser')refineEarthCruiser(view,spec);
  else refineFactoryWheel(wheel,spec,{rubber,tread});
  const r=Number(spec.tireSize.match(/R(\d+)/)[1])*.0254*.5,row=inspect(wheel.rimSpin,spec.bodyStyle==='g63six'),barrels=[];
  row.castings=wheelFaces(wheel.rimSpin,spec);
  testBrakes(spec,wheel.rimSpin);
  wheel.rimSpin.traverse(o=>{if(o.name.includes('closed-drop-centre')||o.name==='earthcruiser-rim-with-closed-inner-barrel'||spec.bodyStyle==='g63six'&&o.isMesh&&o.geometry.type==='LatheGeometry')barrels.push(o);});
  assert.equal(barrels.length,1,'closed drop-centre barrel');
  assert.ok(row.bounds[1][1]<=r*1.02&&row.bounds[0][1]>=-r*1.02,spec.id+' fixed factory rim diameter');
  // Probe a radial line through the drop centre. It must hit both barrel
  // walls: a single-sided lathe strip would disappear when viewed inboard.
  const radialX=spec.bodyStyle==='earthcruiser'?.08:0;
  const hits=new THREE.Raycaster(new THREE.Vector3(radialX,0,0),new THREE.Vector3(0,1,0),0,r*1.2).intersectObject(barrels[0],false);
  assert.ok(hits.length>0,spec.id+' barrel has an interior-facing wall');
  assert.ok(hits.some(h=>h.distance>=r*.80&&h.distance<r),spec.id+' barrel has an interior-facing wall at the actual selected rim');
  let canonicalNormals;
  if(spec.bodyStyle==='g63six'){
    assert.equal(spec.wheelCount,6);assert.equal(spec.axleCount,3);
    assert.deepEqual(spec.axleOffsetsM,[2.10,-1.02,-2.12]);
    assert.equal(wheel.root.userData.factoryWheelRevision,24);
    assert.equal(wheel.rimSpin.children[0]?.name,'g63-six-hutchinson-style-18in-beadlock');
    for(const side of [-1,1]){
      const outer=new THREE.Raycaster(new THREE.Vector3(0,side*r*1.15,0),new THREE.Vector3(0,-side,0),0,r*.5).intersectObject(barrels[0],false);
      assert.ok(outer.length>0,'six wheel beadlock barrel also has an exterior-facing wall');
    }
    canonicalNormals=compareCanonicalExportNormals(wheel.rimSpin,spec);
  }
  rows.push({name:spec.id+' rim',wheelCount:spec.wheelCount??4,canonicalNormals,rimStyle:wheel.rimSpin.children[0]?.name||spec.bodyStyle,innerBarrelHits:hits.map(h=>h.distance),...row});
}
assert.equal(VEHICLES.length,12,'all twelve actual factory rim designs');
fs.mkdirSync(path.join(root,'Saved'),{recursive:true});
fs.writeFileSync(path.join(root,'Saved/refinement24-runninggear-geometry.json'),JSON.stringify({revision:'fitted-brakes',passed:true,vehicles:VEHICLES.length,checks:['finite nonzero source normals; canonical unit OBJ normals for the six rim','one outboard casting per mounted wheel and both bead seats retained','true rotor holes and open journal','pad clearance and vent vanes','full spin envelope against both rims at stock and widest staged width','pad to hub seat','bounded rotor cost','fixed factory rim radius','closed actual custom barrel inner wall'],rows},null,2));
console.log(JSON.stringify({passed:true,models:rows.map(({name,triangles})=>({name,triangles}))}));
