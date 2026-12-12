// Independent shell checks for the interior fittings. Positions below are
// expressed in the cabin, before the two portal-platform translations.
import {T} from './body-surface.mjs';

// Expected height range, longitudinal projection of the B post, and
// minimum rear limit for the footwell kickplate, all in metres.
const limits={
  jeep:        [1.47,1.65,-.460,-.430,.264],
  bronco:      [1.49,1.72,-.465,-.425,.264],
  sedan:       [1.10,1.28,-.316,-.282,.618],
  van:         [1.66,1.94,.403,.544,null],
  hummer:      [1.54,1.77,-.225,-.190,.670],
  urus:        [1.27,1.46,-.290,-.230,.229],
  g580:        [1.40,1.67,-.329,-.251,.274],
  g63:         [1.40,1.67,-.329,-.251,.274],
  g63six:      [1.40,1.67,-.329,-.251,.274],
  earthcruiser:[0,0,0,0,1.879],
  subaru22b:   [0,0,0,0,.367]
};

export function inspectLinings(body,id,ok){
  const trim=body.getObjectByName('cabin-side-trim');
  const inv=trim.matrixWorld.clone().invert();
  const shape=o=>o.geometry.attributes.position;
  const at=(o,i)=>new T.Vector3().fromBufferAttribute(shape(o),i).applyMatrix4(o.matrixWorld).applyMatrix4(inv);
  const child=(name,s)=>trim.getObjectByName(name+'-'+s);
  const receipt={postProbes:0,belts:0,returns:0};
  let triangles=0;
  trim.traverse(o=>{
    if(!o.isMesh)return;
    triangles+=(o.geometry.index?.count??shape(o).count)/3;
    if(o.geometry.boundingSphere===null)o.geometry.computeBoundingSphere();
    ok(Number.isFinite(o.geometry.boundingSphere.radius)&&o.geometry.boundingSphere.radius>0,'degenerate '+o.name);
  });
  receipt.triangles=triangles;
  if(id==='monster'){
    const latch=at(trim.getObjectByName('harness-latch'),0);
    for(const path of ['shoulder--1','shoulder-1','hip--1','hip-1','fifth']){
      const o=trim.getObjectByName('harness-'+path);
      const last=shape(o).count-1,a=at(o,0),b=at(o,last),c=at(o,last-3);
      ok(a.distanceTo(latch)>.18&&b.distanceTo(c)>.045,'short harness leg '+path);
      ok(b.lerp(c,.5).distanceTo(latch)<.006,'harness misses cam '+path);
      receipt.belts++;
    }
    return receipt;
  }
  const [low,high,back,front,stop]=limits[id];
  const gClass=id==='g63'||id==='g63six';
  const offset=trim.getWorldPosition(new T.Vector3()).applyMatrix4(body.matrixWorld.clone().invert());
  const expected=new T.Vector3(0,gClass?id==='g63'?.271:.281:0,id==='g63six'?.655:0);
  ok(offset.distanceTo(expected)<1e-5,'interior shares exterior ride height');
  // Intersect the actual assembled vehicle from outside. Skip all new
  // cabin geometry. A test against the guide's own backing would let a
  // misplaced plate pass even in the middle of the transparent window.
  const probes=[],material=new T.MeshBasicMaterial({side:T.DoubleSide}),ray=new T.Raycaster();
  const inside=body.getObjectByName('cabin-'+id);
  if(high)body.traverseVisible(o=>{
    if(!o.isMesh)return;
    for(let p=o;p;p=p.parent)if(p===inside)return;
    const proxy=new T.Mesh(o.geometry,material);
    proxy.matrixWorld.copy(o.matrixWorld);
    proxy.userData.clear=!!o.material.userData?.vehicleGlass;
    if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
    proxy.userData.bounds=o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
    probes.push(proxy);
  });
  for(const s of [-1,1]){
    if(stop){
      const o=body.getObjectByName('footwell-end-'+s);
      const e=new T.Box3().setFromPoints(Array.from({length:shape(o).count},(_,i)=>at(o,i)));
      ok(e.min.z>stop&&e.min.y+.21<e.max.y&&e.min.z+.13<e.max.z,'kick panel size '+s);
      receipt.returns++;
    }
    if(!high)continue;
    const guide=child('shoulder-guide',s),anchor=at(guide,0);
    ok(anchor.y>low&&anchor.y<high&&anchor.z>back&&anchor.z<front,'B post location '+s);
    const web=child('stowed-belt',s),bottom=at(web,2),top=at(web,shape(web).count-3);
    ok(top.y-bottom.y>.653&&Math.abs(top.z-bottom.z)<.088,'diagonal across glass '+s);
    ok(top.distanceTo(at(child('belt-ring',s),4))<.064,'web meets D-ring '+s);
    ok(bottom.distanceTo(at(child('belt-base',s),0))<.014,'web meets sill '+s);
    for(let k=0;k<shape(web).count;k+=5){
      const a=at(web,k),b=at(web,k+4);
      ok(Math.abs(a.distanceTo(b)-.046)<1e-5,'webbing width '+s);
    }
    for(const [dz,dy] of [[0,0],[.019,-.016],[-.019,-.016],[.016,.025],[-.016,.025]]){
      const target=trim.localToWorld(anchor.clone().add(new T.Vector3(0,dy,dz)));
      const dir=new T.Vector3(-s,0,0).transformDirection(trim.matrixWorld);
      ray.set(target.clone().addScaledVector(dir,-.45),dir);ray.far=.447;
      const hit=ray.intersectObjects(probes.filter(o=>ray.ray.intersectsBox(o.userData.bounds)),false)[0];
      const depth=hit?.point.distanceTo(target);
      ok(hit&&!hit.object.userData.clear&&depth>.022&&depth<.210,
        'shoulder guide faces glass or open air '+[s,dz,dy,depth,hit?.object.userData.clear]);
      receipt.postProbes++;
    }
    receipt.belts++;
  }
  material.dispose();
  if(id==='g63six'){
    const o=trim.getObjectByName('ctis-console');
    const faces=o.children.filter(c=>c.name.startsWith('cabin-print-air'));
    ok(faces.length===3&&faces[0].position.x>faces[1].position.x&&faces[1].position.x>faces[2].position.x,'three CTIS faces in axle order');
  }
  return receipt;
}
