// Spinning mass in kg, then EPA target road load in lbf versus mph.
// docs/stock-road.md records assembly estimates and the exact test rows.
const assemblyKg = {
  'wrangler-rubicon': [32.93],
  'bronco-badlands': [35.92],
  'civic-sport': [23.31],
  'sprinter-2500': [36.11],
  'hummer-ev-suv-3x': [44.22],
  'urus-performante': [31.47,34.93],
  'earthcruiser-exp': [56.50],
  'mercedes-g580-ev': [33.24],
  'mercedes-amg-g63': [45.59],
  'mercedes-amg-g63-6x6': [54.16],
  'grave-digger': [292.57],
  'subaru-22b-sti': [18.43]
};
// Estimated dry longitudinal and lateral friction at placard load, then
// cornering stiffness per normal load in 1/rad. See docs/stock-road.md.
const paved = {
  'wrangler-rubicon': [.79,.71,11.2],
  'bronco-badlands': [.86,.74,11.9],
  'civic-sport': [.97,.90,15.3],
  'sprinter-2500': [.85,.73,10.4],
  'hummer-ev-suv-3x': [.85,.73,10.6],
  'urus-performante': [1.11,1.08,18.5],
  'earthcruiser-exp': [.78,.68,9.6],
  'mercedes-g580-ev': [1.04,.83,13.2],
  'mercedes-amg-g63': [.88,.74,11.3],
  'mercedes-amg-g63-6x6': [.82,.69,9.5],
  'grave-digger': [.89,.67,6.8],
  'subaru-22b-sti': [1.01,.99,16.1]
};
const target = {
  'bronco-badlands': [48.13, 0.2982, 0.04577], // 2024 MLA60032
  'civic-sport': [31.43, -0.1444, 0.0192], // 2024 EM4T1C
  'hummer-ev-suv-3x': [54.26, 0.3984, 0.04629], // 2024 RVTCB210
  'urus-performante': [65.05, 0.1686, 0.03167], // 2024 LB636_16891
  'mercedes-g580-ev': [49.46, 0.2532, 0.03917], // 2025 N465PSM120x4-Z2558
  'mercedes-amg-g63': [66.32, 0.7234, 0.066], // 2024 G463E40DETC-Z2367
};

// The raw body recipe starts from a two-litre sedan. Keep its inherited
// track widths, belt ratios and drive programs out of the V8 simulation.
function performante(spec){
  const {cvtRatios,cvtReverseRatios,parkingBrake,interlocks,factoryPrograms,...v8}=spec;
  return {
    ...v8,transmissionType:'automatic',trackFront:1.695,trackRear:1.718,
    stockPSI:35,stockPSIFront:35,stockPSIRear:35,
    pressureStatus:'22-inch fitment example, details in docs/stock-road.md.'
  };
}

// Approximate stall speed in engine rpm on stock torque. Manual cars
// carry a separate clutch engagement target. EVs use the motor solver.
const launch = {
  'wrangler-rubicon': 2200, 'bronco-badlands': 2300, 'civic-sport': 2350,
  'sprinter-2500': 1880, 'urus-performante': 2440, 'earthcruiser-exp': 2070,
  'mercedes-amg-g63': 2400, 'mercedes-amg-g63-6x6': 2180, 'grave-digger': 3300
};

// Planetaries and the final drive are one effective reduction. Normalize
// the stated class output in mechanical hp, then interpolate through the
// estimated torque peak. No second portal ratio is applied to these axles.
function superchargedV8(spec){
  const torqueLbFt=1100,torqueNm=torqueLbFt*1.3558179483;
  const rated=spec.powerHP*745.699872/(7500*Math.PI/30);
  return {
    ...spec,torqueNm,torqueLbFt,finalDrive:22,
    engine:{...spec.engine,peakTorqueRPM:6000,peakPowerRPM:7500,
      curve:[[1200,515],[2500,964],[4000,1288],[5000,1422],[6000,torqueNm],
             [6500,1484],[7500,rated],[8000,1310],[8500,1130]],
      curveStatus:'Estimated through the 1100 lb-ft and 1500 hp class figures. See docs/stock-road.md.'}
  };
}

// Estimated share of the full engine map available before boost.
// Supercharger response follows the crank through the primary lag alone.
const offBoost = {
  'bronco-badlands': .38, 'sprinter-2500': .50, 'urus-performante': .43,
  'mercedes-amg-g63': .44, 'mercedes-amg-g63-6x6': .53, 'subaru-22b-sti': .54
};

// Positive drive torque rolls off as the stock road-speed limiter is
// approached. Use explicit calibration, not a theoretical maximum speed.
const governedMPH={
  'wrangler-rubicon':100, 'bronco-badlands':161/1.609344, 'sprinter-2500':82,
  'mercedes-amg-g63':210/1.609344, 'mercedes-amg-g63-6x6':160/1.609344
};

// Previati et al. (2024), section 6, table 8. Apply measured fleet
// coefficients to the complete exterior, including overhangs. Values in
// kg m² about the CG. The monster chassis has its own wheel-mass model.
function stockMoments({id,length:l,width:w,height:h,mass:m}){
  if(id==='grave-digger')return {};
  const bev=id==='mercedes-g580-ev'||id==='hummer-ev-suv-3x';
  const [roll,pitch,yaw]=bev?[.719,.743,.769]:[.757,.823,.852];
  const inertiaRoll=roll*m*(w*w+h*h)/12;
  const inertiaPitch=pitch*m*(l*l+h*h)/12;
  const inertiaYaw=yaw*m*(l*l+w*w)/12;
  const half=(inertiaRoll+inertiaPitch+inertiaYaw)/2;
  if(![inertiaRoll,inertiaPitch,inertiaYaw].every(q=>q>0&&q<half)){
    throw Error('Nonphysical stock mass distribution for '+id);
  }
  return {inertiaRoll,inertiaPitch,inertiaYaw};
}

export function withRoadData(spec){
  const {id,tireRadius}=spec;
  const [front,rear=front]=assemblyKg[id];
  if(!(Number.isFinite(tireRadius)&&tireRadius>0&&front>0&&rear>0))throw Error('Missing wheel data for '+id);
  const load=target[id];
  const [dryLongitudinal,dryLateral,corneringStiffnessPerLoad]=paved[id];
  const roll=spec.suspension.antiRoll;
  // Effective wheel rates at each end. This 33-inch Bronco omits
  // the additional rear bar seen on the 35-inch Sasquatch.
  const rearRatio=id==='bronco-badlands'?0:.55;
  if(!(Number.isFinite(roll)&&roll>0))throw Error('Missing stabilizer rate for '+id);
  const sixRoad=1.8*14.503774;
  const calibrated={
    ...(id==='urus-performante'?performante(spec):id==='grave-digger'?superchargedV8(spec):spec),
    ...(id==='mercedes-g580-ev'?{lowLimitMPH:53}:{}),
    ...(id==='mercedes-amg-g63-6x6'?{
      factoryAirCircuits:3,stockPSI:sixRoad,stockPSIFront:sixRoad,stockPSIRear:sixRoad,
      pressureStatus:'1.8 bar road example from the AMG technical release, 37-inch beadlocks.'
    }:{}),
    ...(id==='wrangler-rubicon'?{lowOperatingMPH:25}:{}),
    ...(id==='hummer-ev-suv-3x'?{normalBaseMPH:70,electricReduction:spec.finalDriveFront}:{}),
    ...(governedMPH[id]?{factoryLimiterMPH:governedMPH[id],topSpeedMPH:governedMPH[id]}:{}),
    ...(id==='mercedes-amg-g63'?{mass:2865,curbMass:2865,frontWeightFraction:.55,
      massStatus:'G63W44 guide including driver, 55 percent front.'}:{}),
    ...(offBoost[id]?{offBoostFraction:offBoost[id]}:{}),
    ...(launch[id]?{converterStallRPM:launch[id]}:{}),
    ...(id==='subaru-22b-sti'?{clutchEngagementRPM:3650}:{}),
    frontRollNPerM:roll,rearRollNPerM:roll*rearRatio,
    ...(spec.features.swayDisconnect?{
      swayReconnectMS:spec.interlocks.swayReconnectSpeed,
      swayResumeMS:spec.interlocks.swayRedisconnectSpeed,
      swayJaw:id==='wrangler-rubicon'?1:0
    }:{}),
    dryLongitudinal,dryLateral,corneringStiffnessPerLoad,
    wheelMassKG:front,rearWheelMassKG:rear,
    wheelInertia:.60*front*tireRadius**2,
    rearWheelInertia:.60*rear*tireRadius**2,
    ...(load&&{roadLoadA:load[0],roadLoadB:load[1],roadLoadC:load[2]})
  };
  return {...calibrated,...stockMoments(calibrated)};
}
