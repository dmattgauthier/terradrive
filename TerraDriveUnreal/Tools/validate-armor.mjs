// Optional solid armor and equipment, independent of the stock body.
// Use the exported tire extrema at the widest compound. Sweep the axle
// farther than any vertical travel to cover every bump, lift and droop.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {T} from './body-surface.mjs';
import {VEHICLES} from './native-vehicles.mjs';
import {vehicleAdditions} from './native-models.mjs';
import {deriveTireFits,fitAxles} from './tire-fit.mjs';
import {axleTrackM} from './stock-chassis.mjs';
import {prepareWheelSweep} from './wheel-clearance.mjs';

function checkProtection(armor,spec){
  const panel=armor.getObjectByName('optional-formed-undertray');
  const box=o=>new T.Box3().setFromObject(o,true);
  const bounds=box(panel),size=bounds.getSize(new T.Vector3());
  const midpoint=bounds.getCenter(new T.Vector3());
  assert.ok(size.x>1&&size.z>1&&size.y>.007&&size.y<.02,spec.id+' tray thickness');
  const cells=spec.bodyStyle==='hummer'||spec.bodyStyle==='g580';
  const stations=cells?5:3,tag=spec.axleOffsetsM?.length===3?'g63-six-armor-':'optional-';
  const ray=(x,z)=>new T.Raycaster(new T.Vector3(x,-2,z),new T.Vector3(0,1,0),0,4);
  for(const s of [-1,1]){
    const rail=armor.getObjectByName(tag+'slider-'+s);
    const mounts=armor.getObjectsByProperty('name',tag+'slider-mount-'+s);
    assert.equal(mounts.length,stations);
    for(const [j,mount] of mounts.entries()){
      const post=armor.getObjectByName('tray-attachment-'+s+'-'+j);
      const bolt=armor.getObjectByName('tray-fastener-'+s+'-'+j);
      const trunk=box(post);
      assert.ok(trunk.intersectsBox(bounds)&&trunk.intersectsBox(box(mount))&&
        box(rail).intersectsBox(box(mount)),spec.id+' continuous supports');
      const q=ray(post.position.x,post.position.z);
      const visible=q.intersectObject(armor,true)[0];
      assert.equal(visible?.object===bolt,true,spec.id+' exposed fastener');
      const hits=[bolt,panel,post].map(o=>q.intersectObject(o)[0]?.distance);
      assert.ok(hits.every(Number.isFinite)&&hits[1]-hits[0]>.005&&
        Math.abs(hits[2]-hits[1])<.01,spec.id+' attachment at tray face');
    }
    const sx=armor.getObjectByName('tray-attachment-'+s+'-0').position.x;
    for(const end of [-1,1]){
      const q=ray(sx-s*.127,midpoint.z+end*.305*(size.z+.0212));
      assert.equal(q.intersectObject(panel).length>0,cells,spec.id+' drain pattern');
    }
  }
}

const deg=Math.PI/180;
const root=path.resolve(import.meta.dirname,'..');
const tires=JSON.parse(fs.readFileSync(path.join(root,'Content/NativeData/vehicle-tire-probes.json'),'utf8')).vehicles;
let vehicles=0,kits=0,poses=0,conflicts=0;
const selected=process.argv.slice(2).map(Number);
for(const index of selected.length?selected:VEHICLES.map((s,i)=>i)){
  const spec=VEHICLES[index],body=new T.Group(),{armor,equipment}=vehicleAdditions(spec);
  for(const [tag,group] of Object.entries({armor,equipment})){
    assert.ok(group.children.length);
    group.children.forEach((o,i)=>o.name||=tag+'-'+i);
    body.add(group);
  }
  body.updateMatrixWorld(true);
  checkProtection(armor,spec);
  if(spec.recoveryPorts.length===3){
    const [x,y,z]=spec.recoveryPorts[2];
    const point=new T.Vector3(-y*.01,z*.01,x*.01),s=Math.sign(x);
    const direction=new T.Vector3(0,0,-s);
    const hit=(a,b)=>new T.Raycaster(point.clone().add(new T.Vector3(a,b,s*.5)),direction,0,1)
      .intersectObject(equipment,true)[0];
    const center=hit(0,0),off=hit(0,s>0?.025:.035);
    if(s>0){
      assert.equal(off?.object.name,'winch-hawse');
      assert.ok(Math.abs(off.distance-.5)<.001&&center?.distance>.502&&center.distance<.506);
      const drum=equipment.getObjectByName('rope-drum');
      assert.ok(Math.abs(drum.geometry.parameters.height-.229)<.0005);
    }else if(spec.bodyStyle==='monster'||spec.bodyStyle==='subaru22b'){
      // The torus seam runs straight through the centre ray. Cut the
      // curved face on both sides of that shared mesh edge.
      for(const side of [-1,1]){
        const rim=hit(.0008*side,.0009);
        assert.ok(rim?.object.name==='rear-draw-loop'&&Math.abs(rim.distance-.496)<.001);
      }
    }else{
      assert.ok(Math.abs(off?.distance-.5)<.001&&center?.distance>.53&&center.distance<.58);
    }
  }
  const extrema=tires[index],fits=deriveTireFits(spec);
  assert.equal(extrema.id,spec.id);
  assert.equal(extrema.stages.length,fits.length+1);
  const stock={stage:0,maximumSteeringDegrees:spec.stockSteeringDegrees,
    trackExtraM:0,axleOffsetsM:fitAxles(spec,spec.tireRadius)};
  let minimum=Infinity,witness,wheels=0;
  const hits={};
  for(const fit of [stock,...fits]){
    const {stage,axleOffsetsM:axles}=fit;
    const front=fit.maximumSteeringDegrees*deg;
    const rear=front*(spec.rearSteeringRatio??({monster:-.65,urus:-.12})[spec.bodyStyle]??0);
    const span=axles[0]-(axles.length===3?(axles[1]+axles[2])*.5:axles[1]);
    const curvature=Math.abs(Math.tan(front)-Math.tan(rear))/span;
    const ratio=1.21*Math.sqrt(extrema.stages[stage].radiusM/spec.tireRadius);
    for(const [axle,z] of axles.entries()){
      const tire=(axle&&spec.rearTireSize?extrema.rearStages:extrema.stages)[stage];
      const nominal=stage?fit.diameterInches*.0127:spec.tireRadius;
      assert.ok(Math.abs(tire.radiusM-nominal)<.001&&tire.maxAxialHalfWidthM>0);
      const r=Math.max(tire.maxRadialM,nominal),w=tire.maxAxialHalfWidthM*ratio;
      for(let level=0;level<=3;level++)for(const side of [-1,1]){
        const x=side*(axleTrackM(spec,axle)+fit.trackExtraM+.035*level)*.5;
        const automatic=Math.atan(Math.abs(Math.tan(axle?rear:front))/Math.max(.35,1-Math.abs(x)*curvature));
        const lock=axle&&spec.bodyStyle==='hummer'?Math.max(automatic,10*deg):automatic;
        const steps=Math.ceil(lock/deg),angle=steps?lock/steps:0;
        // Between samples the widest corner can advance
        // by at most the chord at this radius. Include a further 5 mm gap.
        const pad=.005+2*Math.hypot(r,w)*Math.sin(angle*.25);
        const sweep=prepareWheelSweep({body,materials:{}},{x,z,radius:r+pad,width:(w+pad)*2,low:-3,high:3});
        for(let i=-steps;i<=steps;i++){
          const {clearance,collisions}=sweep(i*angle);
          if(clearance<minimum){
            minimum=clearance;
            witness={stage,axle,side,level,steering:i*angle/deg};
          }
          for(const hit of collisions)if(!hits[hit.name]||hit.gapMm<hits[hit.name].gapMm)
            hits[hit.name]={gapMm:hit.gapMm,stage,axle,side,level,steering:i*angle/deg};
          poses++;
        }
        wheels++;
      }
    }
  }
  const bad=Object.keys(hits).length;
  conflicts+=bad;
  assert.equal(wheels,(1+fits.length)*8*stock.axleOffsetsM.length);
  assert.ok(Number.isFinite(minimum));
  console.log(JSON.stringify({vehicle:spec.id,wheels,worstAdditionalMm:Math.round(minimum*10000)/10,witness,hits}));
  vehicles++;
  kits+=fits.length;
}
assert.equal(conflicts,0,'optional hardware in wheel envelope');
console.log(JSON.stringify({vehicles,kits,poses,conflicts}));
