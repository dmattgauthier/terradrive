import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {VEHICLES} from './native-vehicles.mjs';

// Independent known values in metres. The Japanese catalog reports
// radius to the outer wheel *center*, the others report tire-edge diameter.
const circles={
  'wrangler-rubicon':11.82624,'bronco-badlands':12.13,'civic-sport':11.61288,
  'sprinter-2500':13.77696,'hummer-ev-suv-3x':10.78992,'subaru-22b-sti':10.4
};
export function checkStockChassis(vehicles){
  let axles=0;
  const readings={};
  for(const v of vehicles){
    const angle=v.stockSteeringDegrees*Math.PI/180;
    assert.ok(angle>.43&&angle<.7,v.id+' steering lock');
    for(let i=0;i<(v.axleCount??2);i++){
      const s=v.suspension,stroke=(i?s.travelRear:s.travelFront)??s.travel;
      const bump=i?s.bumpRearM:s.bumpFrontM;
      assert.ok(bump>=.055&&bump<stroke-.05&&stroke<v.height,v.id+' bump within full stroke');
      const track=i?v.trackRear:v.trackFront;
      assert.ok(Math.abs(v.track-track)<.04,v.id+' track');
      if(s.strokeFromUnloaded){
        const load=9.81*v.mass*.5*(i?1-v.frontWeightFraction:v.frontWeightFraction);
        assert.ok(Math.abs((stroke-bump)*s.springRate-load)<.001);
      }
      if(v.monsterTruck)assert.ok(Math.abs(stroke-bump-.420)<1e-6);
      axles++;
    }
    if(!circles[v.id])continue;
    const front=Math.tan(angle),rear=Math.tan((v.rearSteeringRatio??0)*angle);
    const k=(front-rear)/v.wheelbase;
    if(v.bodyStyle==='hummer'){
      const inside=Math.atan(rear/(1-v.trackRear*.5*k))*180/Math.PI;
      assert.ok(Math.abs(inside+10)<.0001,'ten degrees at the inner rear, not the axle');
    }
    // Derive the instantaneous center by intersecting the steered wheel
    // normals, and check that both axles pass through that same point.
    const lateral=1/k,longitudinal=-rear*lateral;
    for(const side of [-1,1]){
      const outerX=side*v.trackFront*.5;
      const heading=Math.atan(front/(1-outerX*k));
      assert.ok(Math.abs((lateral-outerX)*Math.sin(heading)-
        (v.wheelbase-longitudinal)*Math.cos(heading))<1e-6);
      if(side<0){
        const diameter=2*(v.wheelbase-longitudinal)/Math.sin(heading)+
          (v.bodyStyle==='subaru22b'?0:v.tireWidth);
        assert.ok(Math.abs(diameter-circles[v.id])<.0001,v.id+' outside parking circle');
        assert.equal(v.turningCircle.diameterM,circles[v.id]);
        readings[v.id]=diameter;
      }
    }
  }
  assert.equal(axles,25);
  assert.equal(Object.keys(readings).length,6);
  return {axles,circlesM:readings};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  console.log(JSON.stringify(checkStockChassis(VEHICLES)));
