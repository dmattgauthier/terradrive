// Run on the same native spec transformations used during source export.
import assert from 'node:assert/strict';
import {VEHICLES} from './native-vehicles.mjs';
import {withRoadData} from './road-calibration.mjs';
import {VEHICLES as browser} from '../../TerraDrive-v1.13/dist/src/vehicles.js';

const before=JSON.stringify([browser,VEHICLES]);
const models=VEHICLES.map(withRoadData);
const model=id=>models.find(v=>v.id===id);
const civic=model('civic-sport'),urus=model('urus-performante');
assert.equal(models.length,12);
for(const v of models){
  assert.equal(v.frontRollNPerM,v.suspension.antiRoll);
  assert.ok(v.id==='bronco-badlands'?v.rearRollNPerM===0:v.rearRollNPerM>0&&v.rearRollNPerM<v.frontRollNPerM);
  assert.equal(v.swayReconnectMS!==undefined,v.id==='wrangler-rubicon'||v.id==='bronco-badlands');
}
for(const [id,high,low,dog] of [['wrangler-rubicon',18,14,1],['bronco-badlands',20,20,0]]){
  const v=model(id);
  assert.equal(v.swayJaw,dog);
  assert.ok(Math.abs(v.swayReconnectMS-high*.44704)<1e-6);
  assert.ok(Math.abs(v.swayResumeMS-low*.44704)<1e-6);
}
assert.equal(model('grave-digger').inertiaRoll,undefined);
for(const v of models.filter(v=>v.id!=='grave-digger')){
  const {inertiaRoll:x,inertiaPitch:y,inertiaYaw:z,length:l,width:w,height:h,mass:m}=v;
  const actual=[12*x/(m*(w*w+h*h)),12*y/(m*(l*l+h*h)),12*z/(m*(l*l+w*w))];
  const expected=v.transmissionType==='electric'?[.719,.743,.769]:[.757,.823,.852];
  assert.ok(actual.every((c,i)=>Math.abs(c-expected[i])<1e-6),v.id+' roll/pitch/yaw calibration');
  const half=(x+y+z)/2;
  const [xx,yy,zz]=[x,y,z].map(q=>(half-q)/m);
  assert.ok(Math.min(xx,yy,zz)>0);
  assert.ok(Math.abs(m*(yy+zz)-x)<1e-6&&Math.abs(m*(xx+zz)-y)<1e-6&&Math.abs(m*(xx+yy)-z)<1e-6);
}
assert.deepEqual(civic.cvtRatios,{min:.408,max:2.526});
assert.deepEqual(civic.cvtReverseRatios,{min:1.552,max:2.706});
assert.equal(civic.finalDrive,3.941);
assert.equal(models.filter(v=>v.cvtRatios).length,1);
assert.equal(urus.transmissionType,'automatic');
assert.equal(urus.gears.length,8);
for(const key of ['cvtRatios','cvtReverseRatios','factoryPrograms','interlocks','parkingBrake'])
  assert.ok(!Object.hasOwn(urus,key),key);
assert.deepEqual([urus.stockPSIFront,urus.stockPSIRear,urus.trackFront,urus.trackRear],[35,35,1.695,1.718]);
assert.deepEqual([model('sprinter-2500').stockPSIFront,model('sprinter-2500').stockPSIRear],[47,70]);
const hummer=model('hummer-ev-suv-3x');
assert.deepEqual([hummer.electricReduction,hummer.finalDriveFront,hummer.finalDriveRear,hummer.normalBaseMPH],[13.26,13.26,10.49,70]);
assert.equal(models.filter(v=>v.normalBaseMPH).length,1);
assert.equal(model('mercedes-g580-ev').transmissionType,'electric');
assert.deepEqual([model('mercedes-g580-ev').lowRatio,model('mercedes-g580-ev').lowLimitMPH],[2,53]);
assert.equal(models.filter(v=>v.lowLimitMPH).length,1);
assert.deepEqual(models.filter(v=>v.lowOperatingMPH).map(v=>[v.id,v.lowOperatingMPH]),[['wrangler-rubicon',25]]);
for(const v of models.filter(v=>v.lowRatio>1&&v.transmissionType!=='electric')){
  const redlineMph=gear=>v.engine.redlineRPM*Math.PI*v.tireRadius/30/.44704/gear/v.finalDrive/v.lowRatio;
  assert.ok(redlineMph(v.gears[0])<14 && redlineMph(v.gears[2])>18);
}
assert.equal(model('mercedes-amg-g63').finalDrive,4.27);
const exp=model('earthcruiser-exp');
assert.equal(exp.gears.length,6);
assert.deepEqual([exp.engine.peakPowerRPM,exp.engine.peakTorqueRPM],[4500,3800]);
const at=rpm=>exp.engine.curve.find(p=>p[0]===rpm)[1];
assert.ok(Math.abs(at(4500)*Math.PI*4500/30/745.699872-350)<.01);
assert.ok(Math.abs(at(3800)/1.3558179483-425)<.01);
const six=model('mercedes-amg-g63-6x6');
assert.equal(six.factoryAirCircuits,3);
assert.equal(models.filter(m=>m.factoryAirCircuits).length,1);
assert.equal(six.factoryTireAirStage,3);
assert.equal(six.tireSize,'37x12.5R18');
assert.ok(Math.abs(six.stockPSI/14.503774-1.8)<1e-5);
assert.equal(six.stockPSIFront,six.stockPSIRear);
assert.ok(Math.abs(six.finalDrive-5.826705)<1e-6);
assert.ok(Math.abs(six.finalDrive*six.lowRatio-14.452907)<1e-6);
assert.deepEqual(models.map(m=>Math.round(m.factoryLimiterMPH||0)),[100,100,0,82,0,0,0,0,130,99,0,0]);
assert.deepEqual([model('mercedes-amg-g63').curbMass,model('mercedes-amg-g63').frontWeightFraction],[2865,.55]);
for(const m of models.filter(m=>m.factoryLimiterMPH)){
  assert.equal(m.powertrain==='electric',false);
  assert.equal(m.topSpeedMPH,m.factoryLimiterMPH);
}
const spin=[3.41,3.72,1.46,3.24,5.19,2.92,7.49,3.06,5.74,7.18,123.33,1.06];
const resistance=[null,1027,409,null,1089,842,null,915,1545,null,null,null];
// Linear torque interpolation gives a *quadratic* power curve. Check
// the stationary point inside each interval as well as both endpoints.
function checkPower(m){
  if(m.powertrain==='electric')return;
  let peak=0,torque=0;
  const curve=m.engine.curve;
  for(let i=1;i<curve.length;i++){
    const [a,x]=curve[i-1],[b,y]=curve[i];
    assert.ok(b>a&&x>0&&y>0);
    const slope=(y-x)/(b-a);
    const interior=slope<0?.5*(a-x/slope):-1;
    for(const rpm of [a,b,interior]){
      if(rpm<a||rpm>b)continue;
      const value=x+(rpm-a)*slope;
      peak=Math.max(peak,rpm*Math.PI/30*value/745.699872);
      torque=Math.max(torque,value);
    }
  }
  assert.ok(Math.abs(peak/m.powerHP-1)<.0006,m.id+' power curve '+peak);
  assert.ok(Math.abs(torque/m.torqueNm-1)<.0006,m.id+' torque curve '+torque);
}
models.forEach(checkPower);
const grave=model('grave-digger');
assert.equal(grave.finalDrive,22);
const getMph=k=>grave.engine.redlineRPM*2*Math.PI*grave.tireRadius/
  (60*grave.finalDrive*grave.gears[k]*.44704);
assert.ok(getMph(0)>41&&getMph(0)<43&&getMph(1)>75&&getMph(1)<77);
const report=[];
for(const [i,m] of models.entries()){
  const {roadLoadA:a,roadLoadB:b,roadLoadC:c}=m;
  const force=Number.isFinite(c)?4.448221615*(a+60*b+3600*c):null;
  const near=(value,reference,tolerance)=>assert.ok(Math.abs(value-reference)<=tolerance,m.id+' '+value+' vs '+reference);
  if(resistance[i]===null)assert.equal(force,null);
  else near(force,resistance[i],.51);
  for(const [inertia,kg] of [[m.wheelInertia,m.wheelMassKG],[m.rearWheelInertia,m.rearWheelMassKG]]){
    assert.ok(kg>0&&m.mass>kg*(m.wheelCount||4));
    near(inertia,.60*kg*m.tireRadius**2,1e-6);
  }
  near(m.wheelInertia,spin[i],.006);
  near(m.rearWheelInertia,m===urus?3.24:spin[i],.006);
  if([1,3,5,8,9,11].includes(i))assert.ok(m.offBoostFraction>.3&&m.offBoostFraction<.6);
  else assert.equal(m.offBoostFraction,undefined);
  if(i===11)assert.ok(!m.converterStallRPM&&m.clutchEngagementRPM>m.engine.peakTorqueRPM);
  else if(i===4||i===7)assert.ok(!m.converterStallRPM&&!m.clutchEngagementRPM);
  else assert.ok(m.converterStallRPM>m.engine.idleRPM&&m.converterStallRPM<m.engine.peakPowerRPM);
  assert.ok(m.dryLongitudinal>.60&&m.dryLongitudinal<1.4);
  assert.ok(m.dryLateral>.5&&m.dryLateral<1.35);
  assert.ok(m.corneringStiffnessPerLoad>=5&&m.corneringStiffnessPerLoad<26);
  assert.equal(m.mass,m.id==='mercedes-amg-g63'?2865:VEHICLES[i].mass);
  report.push([m.id,m.wheelInertia,m.rearWheelInertia,force]);
}
assert.equal(JSON.stringify([browser,VEHICLES]),before,'catalogue input mutation');
console.log(JSON.stringify({stockAssemblies:report,calibrated:report.filter(v=>v[3]!=null).length}));
