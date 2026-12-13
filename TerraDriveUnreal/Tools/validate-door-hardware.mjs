// Inspect the merged, reshaped body in vehicle coordinates.
import assert from 'node:assert/strict';
import * as T from '../../TerraDrive-v1.13/dist/vendor/three.module.js';
import {VEHICLES} from './native-vehicles.mjs';
import {prepareNativeVehicle} from './vehicle-realism.mjs';

for (const spec of VEHICLES.slice(0,2)) {
  const {view}=prepareNativeVehicle(spec);
  const {body,materials:m}=view;
  body.updateWorldMatrix(true,true);
  const bronco=spec.bodyStyle==='bronco';
  const y=bronco?1.121:1.094;
  const cast=(p,dir,length)=>{
    const origin=body.localToWorld(new T.Vector3(...p));
    const direction=new T.Vector3(...dir).transformDirection(body.matrixWorld);
    return new T.Raycaster(origin,direction,0,length).intersectObject(body,true);
  };
  let minGap=Infinity,maxGap=0,mirrorSamples=0;
  for (const side of [-1,1]) {
    for (const z of [-.282,-1.042]) {
      for (const dz of [-.035,0,.035]) {
        const line=cast([side*1.02,y,z+dz],[-side,0,0],.35);
        const paint=line.find(h=>h.object.material===m.paint);
        assert.ok(paint&&line[0].object.material===m.black,'grip outside door pressing');
        const depth=paint.distance-line[0].distance;
        assert.ok(depth>.045&&depth<.061,'grip projects a consistent distance from door');
        const point=body.worldToLocal(paint.point.clone());
        const back=cast([point.x+side*.003,y,z+dz],[side,0,0],.06)[0];
        assert.equal(back?.object.material===m.black,true,'grip has a solid inner face');
        const gap=back.distance+.003;
        minGap=Math.min(minGap,gap);maxGap=Math.max(maxGap,gap);
        assert.ok(gap>.022&&gap<.039,'finger clearance behind pull');
        assert.equal(cast([point.x+side*.019,y-.028,z+dz],[0,1,0],.056).length,0,'open finger recess');
      }
    }
    const cx=bronco?.9895:.919,cy=bronco?1.412:1.451;
    const halfWidth=bronco?.105:.083;
    const box=new T.Box3().setFromObject(body,true);
    assert.ok(Math.abs(box.max.x-box.min.x-(bronco?2.189:2.004))<.002,'width across open mirrors');
    // Sample the rolled lip between the pane (84%) and the cap (100%).
    // The Wrangler outer edge tapers from (1,-.63) to (.97,.71) in
    // normalized outline coordinates. A constant x can land on the cap.
    for(const dy of [-.025,0,.025])for(const r of [.86,.88,.90,.92,.94,.96]){
      const x=bronco?r:r-.03*(dy/.100+.63*r)/1.34;
      const edge=cast([side*(cx+x*halfWidth),cy+dy,.30],[0,0,1],.34)[0];
      assert.ok(edge&&edge.distance<.145&&edge.object.material===m.dark,
        `${spec.id} mirror flange at side=${side}, y=${dy}, radius=${r}`);
      mirrorSamples++;
    }
  }
  console.log(JSON.stringify({vehicle:spec.id,minGap,maxGap,mirrorSamples}));
  view.dispose();
}
