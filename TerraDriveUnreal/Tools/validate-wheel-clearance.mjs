// Native authoring coordinates, Y up and +Z forward. This is a stock
// coachwork clearance check. Suspension links, damage and alternative kit
// dimensions are separate from the assembled body's triangle envelope.
import assert from 'node:assert/strict';
import {T,mesh} from './body-surface.mjs';
import {axleTrackM,nominalStroke} from './stock-chassis.mjs';
import {wheelClearance,prepareWheelSweep} from './wheel-clearance.mjs';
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
  const inspect=prepareWheelSweep(test,{x:.23,z:0,radius:.25,width:.1,low:.40,high:.41});
  assert.equal(inspect(0).collisions.length,0);
  assert.equal(inspect(-Math.PI/2).collisions.length,1);
  assert.equal(inspect(0).collisions.length,0); // no accumulation between headings
  assert.throws(()=>inspect(NaN),RangeError);
  panel.visible=false;
  const pair=new T.InstancedMesh(tri,material,2);
  body.add(pair);
  for(const i of [0,1])pair.setMatrixAt(i,new T.Matrix4().makeTranslation(i?2:-2,0,0));
  assert.equal(run(2).collisions.length,1);
  pair.dispose();tri.dispose();material.dispose();
}

// Include every vertex of the exported tread and lettering in the surface
// of revolution, even when its extremum lies between X/Y/Z bounds.
function rotatingEnvelope(root){
  root.updateWorldMatrix(true,true);
  let radius=0,halfWidth=0;
  const p=new T.Vector3(),instance=new T.Matrix4(),transform=new T.Matrix4();
  root.traverseVisible(o=>{
    if(!o.isMesh)return;
    const a=o.geometry.attributes.position;
    for(let i=0;i<(o.isInstancedMesh?o.count:1);i++){
      transform.copy(o.matrixWorld);
      if(o.isInstancedMesh){o.getMatrixAt(i,instance);transform.multiply(instance);}
      for(let j=0;j<a.count;j++){
        p.fromBufferAttribute(a,j).applyMatrix4(transform);
        radius=Math.max(radius,Math.hypot(p.y,p.z));
        halfWidth=Math.max(halfWidth,Math.abs(p.x));
      }
    }
  });
  assert.ok(radius>0&&halfWidth>0);
  return {radius,halfWidth};
}

const degree=Math.PI/180;
function envelope(spec,axles,axle,side,tire){
  const travel=nominalStroke(spec,axle),s=spec.suspension;
  const bump=axle?s.bumpRearM:s.bumpFrontM;
  const x=side*axleTrackM(spec,axle)*.5,z=axles[axle];
  const base=spec.tireRadius,low=base+bump-travel,high=base+bump;
  assert.ok(high>base&&low<base);
  // Unreal's lateral position and yaw both reverse in the authoring
  // coordinate system. A steered rear axle points out of the turn. Its
  // inside steering stop is not available on the other side of the rack.
  const ratio=spec.rearSteeringRatio??({monster:-.65,urus:-.12})[spec.bodyStyle]??0;
  const front=spec.stockSteeringDegrees*degree,rear=front*ratio;
  const span=axles[0]-(axles.length===3?(axles[1]+axles[2])*.5:axles[1]);
  const curvature=(Math.tan(front)-Math.tan(rear))/span;
  const turn=sign=>Math.atan(sign*Math.tan(axle?rear:front)/Math.max(.35,1-x*sign*curvature));
  const left=turn(1),right=turn(-1);
  let min=Math.min(left,right),max=Math.max(left,right);
  // In independent mode either rack can be at either stop. A rear
  // tire can turn farther on the outside than with opposite steering.
  if(spec.bodyStyle==='monster'){
    const k=(Math.tan(front)+Math.tan(rear))/span;
    for(const sign of [1,-1]){
      const same=Math.atan(sign*Math.abs(Math.tan(axle?rear:front))/Math.max(.35,1-x*sign*k));
      min=Math.min(min,same);max=Math.max(max,same);
    }
  }
  // Keep the wider symmetric front sweep from the 22B tests. The
  // Performante and Hummer rear axles also steer in phase at speed.
  if(!axle||spec.bodyStyle==='urus'||spec.bodyStyle==='hummer'){
    max=Math.max(max,-min);
    min=-max;
  }
  const angles=[0];
  for(const limit of [min,max]){
    const steps=Math.ceil(Math.abs(limit)/degree);
    for(let j=1;j<=steps;j++)angles.push(limit*j/steps);
  }
  angles.sort((a,b)=>a-b);
  const width=axle?(spec.rearTireWidth??spec.tireWidth):spec.tireWidth;
  const r=Math.max(base,tire.radius),w=Math.max(.5*width,tire.halfWidth);
  const advance=angles.reduce((d,t,i)=>i?Math.max(d,t-angles[i-1]):0,0);
  const margin=.005+2*Math.hypot(r,w)*Math.sin(advance/4);
  return {angles,x,z,low,high,radius:(r+margin)/Math.cos(Math.PI/32),width:2*(w+margin)};
}

checkAlgorithm();
const selection=process.argv.slice(2).map(Number);
let checks=0,wheels=0;
const indices=selection.length?selection:VEHICLES.map((s,i)=>i);
for(const index of indices){
  const spec=VEHICLES[index],{view,parts}=prepareNativeVehicle(spec),results=[];
  try{
    view.root.updateMatrixWorld(true);
    const axles=spec.axleOffsetsM??[spec.wheelbase*.5,-spec.wheelbase*.5];
    const tire=rotatingEnvelope(parts.tire),rear=parts.rearTire?rotatingEnvelope(parts.rearTire):tire;
    if(spec.rearTireSize)assert.ok(rear.halfWidth>tire.halfWidth);
    for(const axle of axles.keys())for(const side of [-1,1]){
      const {angles,...shape}=envelope(spec,axles,axle,side,axle?rear:tire);
      const sweep=prepareWheelSweep(view,shape);
      let minimum=Infinity,worstDeg,firstCollision=null;
      for(const yaw of angles){
        const {triangles,clearance,collisions}=sweep(yaw);
        if(clearance<minimum){minimum=clearance;worstDeg=yaw/degree;}
        if(!triangles||!Number.isFinite(clearance)||collisions.length){
          firstCollision??={at:yaw/degree,triangles,clearance,first:collisions.slice(0,3)};
        }
        checks++;
      }
      const result={axle,side,...shape,poses:angles.length,lockDeg:[angles[0]/degree,angles.at(-1)/degree],
        worstDeg,minRadialGapMm:Math.round(minimum*10000)/10};
      assert.ok(!firstCollision,spec.id+' '+JSON.stringify({...result,firstCollision}));
      results.push(result);wheels++;
    }
    console.log(JSON.stringify({vehicle:spec.id,tire,results}));
  }finally{view.dispose();}
}
if(!selection.length)assert.equal(wheels,50);
console.log(JSON.stringify({pass:true,syntheticChecks:14,vehicles:indices.length,wheels,stockPoses:checks}));
