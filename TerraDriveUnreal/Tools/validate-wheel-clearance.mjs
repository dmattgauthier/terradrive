// Native authoring coordinates, Y up and +Z forward. This is a stock
// coachwork clearance check. Suspension links, damage and alternative kit
// dimensions are separate from the assembled body's triangle envelope.
import assert from 'node:assert/strict';
import {T,mesh} from './body-surface.mjs';
import {wheelClearance} from './wheel-clearance.mjs';
import {prepareNativeVehicle} from './vehicle-realism.mjs';
import {VEHICLES} from './native-vehicles.mjs';

function checkAlgorithm(){
  const body=new T.Group(),test={body,materials:{}};
  const tri=new T.BufferGeometry(),material=new T.MeshStandardMaterial();
  tri.setAttribute('position',new T.Float32BufferAttribute([
    -2,.7,-2, 2,.7,-2, 0,.7,2
  ],3));
  const panel=mesh(body,tri,material);
  const run=(x,yaw=0,high=.4)=>{
    body.updateWorldMatrix(true,true);
    return wheelClearance(test,{x,z:0,radius:.25,width:.1,low:.4,high,yaw});
  };
  assert.ok(Math.abs(run(0).clearance-.05)<1e-6);
  assert.equal(run(0,0,.6).collisions.length,1);
  assert.equal(run(0,0,.95).clearance,-.25);
  assert.equal(run(2,0,.95).collisions.length,0);
  // No vertex lies in the wheel, and the whole projected axis is inside.
  tri.setAttribute('position',new T.Float32BufferAttribute([
    0,-2,-2, 0,-2,2, 0,4,0
  ],3));
  tri.computeBoundingBox();
  assert.equal(run(0).clearance,-.25);
  assert.equal(run(.1).collisions.length,0);
  assert.equal(run(.1,Math.PI/2).collisions.length,1);
  panel.position.x=.33;
  assert.equal(run(0).collisions.length,0);
  assert.equal(run(.33).collisions.length,1);
  tri.dispose();material.dispose();
}

checkAlgorithm();
const matrix=[
  [7,.075,[0,20,-20,32,-32]],
  [8,.100,[0,20,-20,32,-32]],
  [9,.100,[0,20,-20,32,-32]]
];
let checks=0;
for(const [index,bump,angles] of matrix){
  const spec=VEHICLES[index],{view}=prepareNativeVehicle(spec),results=[];
  try{
    view.root.updateMatrixWorld(true);
    const axles=spec.axleOffsetsM??[spec.wheelbase*.5,-spec.wheelbase*.5];
    for(const [axle,z] of axles.entries())for(const side of [-1,1]){
      const poses=[];
      for(const angle of axle===0?angles:[0]){
        // The native rigid body uses one center-to-center track.
        const x=side*spec.track*.5,radius=spec.tireRadius;
        const width=axle===0?spec.tireWidth:(spec.rearTireWidth??spec.tireWidth);
        const {triangles,clearance,collisions}=wheelClearance(view,{
          x,z,radius,width,high:radius+bump,yaw:angle*Math.PI/180
        });
        const label=[spec.id,axle,side,angle].join('/');
        assert.ok(triangles>0&&Number.isFinite(clearance)&&!collisions.length,
          label+' '+JSON.stringify({triangles,clearance,first:collisions.slice(0,3)}));
        poses.push({angle,triangles,minRadialGapMm:Math.round(clearance*10000)/10});
        checks++;
      }
      results.push({axle,side,poses});
    }
    console.log(JSON.stringify({vehicle:spec.id,bump,results}));
  }finally{view.dispose();}
}
console.log(JSON.stringify({pass:true,syntheticChecks:9,stockPoses:checks}));
