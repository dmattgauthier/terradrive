import * as T from '../../TerraDrive-v1.13/dist/vendor/three.module.js';
import assert from 'node:assert/strict';
import {VEHICLES} from './native-vehicles.mjs';
import {prepareNativeVehicle} from './vehicle-realism.mjs';
import {fitRoadLights} from './passing-lamps.mjs';

const detail=process.argv.includes('--detail');
const measure=mesh=>{
  const g=mesh.geometry,a=g.index?.array,n=a?.length??g.getAttribute('position').count;
  // A lossless permutation check. Rotate nothing, including triangle winding.
  const indices=[];
  for(let i=0;i<n;i+=3)indices.push(a?a[i]+','+a[i+1]+','+a[i+2]:[i,i+1,i+2].join(','));
  return indices.sort();
};
function verify(spec){
  const {view}=prepareNativeVehicle(spec);
  try{checkModel(view,spec);}finally{view.dispose();}
}
function checkModel(view,spec){
  const initial=new Map();
  view.body.traverse(o=>{if(o.isMesh)initial.set(o,o.geometry);});
  const materials=[];
  const lights=fitRoadLights(view,spec,T,mat=>materials.push(mat)-1,detail);
  if(spec.bodyStyle==='monster'){
    assert.ok(lights.exhibition&&lights.sockets.length===0);
    console.log(spec.id,'exhibition red');
    return;
  }
  assert.equal(materials.length,2);
  const [a,b]=lights.sockets;
  if(spec.bodyStyle==='bronco'&&a.pieces===6){
    assert.equal(b.pieces,6);
    assert.equal(materials[0].color.getHex(),view.materials.headlampReflector.color.getHex());
  }
  assert.notEqual(materials[0],materials[1]);
  assert.ok(a.mount[1]>0&&b.mount[1]<0);
  assert.ok(Math.abs(a.mount[0]-b.mount[0])<2&&Math.abs(a.mount[1]+b.mount[1])<1&&Math.abs(a.mount[2]-b.mount[2])<1);
  const counts=[0,0];
  view.body.traverse(o=>{
    if(!o.isMesh)return;
    const list=Array.isArray(o.material)?o.material:[o.material];
    if(!list.some(m=>materials.includes(m)))return;
    const g=o.geometry,raw=initial.get(o);
    if(g!==raw){
      assert.deepEqual(measure(o),measure({geometry:raw}));
      for(const k of Object.keys(raw.attributes))assert.deepEqual(g.attributes[k].array,raw.attributes[k].array);
    }
    const p=g.getAttribute('position');
    for(const range of Array.isArray(o.material)?g.groups:[{start:0,count:g.index?.count??p.count,materialIndex:0}]){
      const side=materials.indexOf(list[range.materialIndex]);
      if(side===-1)continue;
      for(let i=range.start;i<range.start+range.count;i++){
        const q=new T.Vector3().fromBufferAttribute(p,g.index?g.index.getX(i):i).applyMatrix4(o.matrixWorld);
        const [x,y,z]=lights.sockets[side].mount;
        assert.ok(Math.abs(q.x+y*.01)<.226&&Math.abs(q.y-z*.01)<.12&&q.z<x*.01+.016&&q.z>x*.01-.25,
                  spec.id+' emitter crossed lamp housing '+[q.x,q.y,q.z]+' / '+[x,y,z]);
      }
      counts[side]+=range.count/3;
    }
  });
  assert.ok(counts[0]>0&&counts[0]===counts[1]);
  const result=lights.sockets.map(({mount,slot,depthMM})=>{
    const [x,y,z]=mount;
    const ray=new T.Raycaster(new T.Vector3(-y*.01,z*.01,x*.01+.10),new T.Vector3(0,0,-1),0,.42);
    const hits=ray.intersectObject(view.body,true);
    const mat=h=>Array.isArray(h.object.material)?h.object.material[h.face.materialIndex]:h.object.material;
    const exterior=hits.find(h=>!mat(h).transparent&&mat(h).opacity>=.99);
    const emitter=hits.find(h=>mat(h)===materials[slot]);
    const recessed=exterior&&emitter?(emitter.distance-exterior.distance)*1000:Infinity;
    if(detail)console.log('trace',spec.id,mount,hits.slice(0,6).map(h=>[
      h.object.name||Object.keys(view.materials).find(k=>view.materials[k]===mat(h))||mat(h).userData.nativeRole,
      +(h.distance*1000).toFixed(2)]));
    assert.ok(hits.length>0&&Math.abs(hits[0].distance-.124)<.0001,spec.id+' / projected socket depth');
    assert.ok(recessed<1,spec.id+' / beam blocked behind '+recessed+' mm');
    return {mount,depthMM,triangles:counts[slot],obstructionMM:+recessed.toFixed(2)};
  });
  console.log(spec.id,JSON.stringify(result));
}
let failed=0;
for(const spec of VEHICLES){
  try{verify(spec);}catch(error){failed++;console.log('FAIL',spec.id,error.message.slice(0,190));}
}
assert.equal(failed,0);
