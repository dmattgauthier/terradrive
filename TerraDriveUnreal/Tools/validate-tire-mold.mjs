// Isolated native mesh checks. No OBJ export or editor dependency.
import assert from 'node:assert/strict';
import * as T from '../../TerraDrive-v1.13/dist/vendor/three.module.js';
import {refineFactoryWheel} from './vehicle-fidelity.mjs';
import {VEHICLES} from './native-vehicles.mjs';

const rows=[];
function checkClosedLugs(geometry){
  // Creases have duplicate vertices for separate face normals. Weld exact
  // positions for this test and require two opposite uses of every edge.
  const positions=geometry.attributes.position,ids=[],vertices=new Map(),edges=new Map();
  for(let i=0;i<positions.count;i++){
    const key=[positions.getX(i),positions.getY(i),positions.getZ(i)].join(',');
    if(!vertices.has(key))vertices.set(key,vertices.size);
    ids.push(vertices.get(key));
  }
  const index=geometry.index.array;
  for(let i=0;i<index.length;i+=3)for(let j=0;j<3;j++){
    const a=ids[index[i+j]],b=ids[index[i+(j+1)%3]];
    assert.notEqual(a,b,'no collapsed edge');
    const key=Math.min(a,b)*vertices.size+Math.max(a,b);
    const use=edges.get(key)??0,direction=a<b?1:2;
    assert.equal(use&direction,0,'consistent tread winding');
    edges.set(key,use|direction);
  }
  for(const use of edges.values())assert.equal(use,3,'closed tread, including both block ends');
}
for(const spec of VEHICLES){
  if(spec.bodyStyle==='monster')continue; // Dedicated chevron mold in validate-added-vehicles.mjs.
  const {tireWidth:W,tireRadius:R,tireType:type}=spec;
  const wheel={root:new T.Group(),tireSpin:new T.Group(),rimSpin:new T.Group()};
  refineFactoryWheel(wheel,spec,{rubber:new T.MeshStandardMaterial(),tread:new T.MeshStandardMaterial()});
  const tire=wheel.tireSpin,carcass=tire.getObjectByName('native-formed-tire-carcass');
  const tread=tire.getObjectByName('native-beveled-'+type+'-tread');
  tire.updateMatrixWorld(true);
  const bounds=new T.Box3().setFromObject(tire);
  assert.ok(bounds.min.x>=-.52001*W&&bounds.max.x<=.52001*W,'tire fits the garage wheelhouse width budget');
  const {position,normal,uv}=tread.geometry.attributes;
  checkClosedLugs(tread.geometry);
  let radial=0,triangles=0;
  tire.traverse(o=>{if(o.isMesh)triangles+=o.geometry.index.count/3;});
  assert.ok(triangles<35000,'bounded tire geometry');
  for(let i=0;i<position.count;i++){
    radial=Math.max(radial,Math.hypot(position.getY(i),position.getZ(i)));
    assert.ok(Math.abs(new T.Vector3().fromBufferAttribute(normal,i).length()-1)<1e-5);
    assert.ok(Number.isFinite(uv.getX(i))&&Number.isFinite(uv.getY(i)));
  }
  assert.ok(Math.abs(radial-R)<1e-6,'rounded crown matches the mechanical rolling radius');

  // Cast against the actual outward faces. Count alternating rubber and
  // channels around a full revolution, including the angular wrap seam.
  let onRoad=0,shoulder=0;
  const samples=192;
  for(let i=0;i<samples;i++){
    const a=(i+.27)*Math.PI*2/samples;
    const n=new T.Vector3(0,Math.cos(a),Math.sin(a));
    function hit(fraction){
      const start=n.clone().multiplyScalar(R+.01);
      start.x=fraction*W;
      return new T.Raycaster(start,n.clone().negate(),0,.09).intersectObject(tread,false)[0];
    }
    const crown=hit(.006);
    if(crown&&crown.distance<.012)onRoad++;
    if(hit(i%2?.417:-.417))shoulder++;
    assert.ok(!hit(type==='mud-terrain'?.153:.084),'circumferential grooves remain open');
  }
  assert.ok(onRoad>samples*.5&&onRoad<samples*.95,'exposed center blocks and transverse channels');
  assert.ok(shoulder>samples*.38&&shoulder<samples*.95,'shoulder blocks wrap past the crown');

  // Probe the raised ribs and each letter stroke against the sloped mesh.
  let probes=0,minEmbed=Infinity,minRelief=Infinity;
  function seat(center,radius){
    const outward=new T.Vector3(Math.sign(center.x),0,0);
    const origin=center.clone().addScaledVector(outward,.01);
    const hit=new T.Raycaster(origin,outward.negate(),0,.02).intersectObject(carcass,false)[0];
    assert.ok(hit,'sidewall detail is directly above carcass');
    minEmbed=Math.min(minEmbed,radius+.01-hit.distance);
    minRelief=Math.min(minRelief,radius+hit.distance-.01);
    probes++;
  }
  tire.traverse(o=>{
    if(o.name==='native-molded-letter')seat(o.position,o.geometry.parameters.radiusTop);
    if(o.name==='native-molded-rib'){
      const {radius,tube}=o.geometry.parameters;
      for(let i=0;i<16;i++){
        const a=(i+.31)*Math.PI/8;
        seat(new T.Vector3(o.position.x,radius*Math.cos(a),radius*Math.sin(a)),tube);
      }
    }
  });
  assert.ok(probes>180&&minEmbed>.0004&&minRelief>.0004,'molding is attached and projects past the sidewall');
  rows.push({id:spec.id,triangles,onRoad,shoulder,probes,minEmbed,minRelief});
}
assert.equal(rows.length,11);
console.log(JSON.stringify({passed:true,rows}));
