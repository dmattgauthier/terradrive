// Loaded wheel position in metres, without an upgrade or damage. Bump and
// rebound are opposite portions of ONE stroke. Apart from the coupe, the
// split is estimated from ride-height photography, suspension type and the
// known stroke (see docs/reference-coachwork.md). It is not spring travel.
import {recoveryPorts} from './recovery-points.mjs';

const bumpByStyle={
  jeep:[.105,.107],bronco:[.093,.107],sedan:[.062,.071],van:[.079,.080],
  hummer:[.143,.148],urus:[.078,.085],earthcruiser:[.100,.102],
  g580:[.094,.101],g63:[.126,.132],g63six:[.141,.145]
};

// The reference can be the outside tire edge, outer wheel centre, inside
// tire, or a wall. The wall point is the horizontal support at the bumper
// corner, measured from the middle of the two axles. The native test
// independently sweeps every cooked body vertex on both locks.
const foot=.3048;
const turns={
  jeep:{diameterM:38.8*foot},bronco:{diameterM:12.13},
  sedan:{diameterM:38.1*foot},van:{diameterM:45.2*foot},
  hummer:{diameterM:35.4*foot,rearInsideDegrees:10},
  urus:{diameterM:11.80,rearInsideDegrees:3},
  earthcruiser:{diameterM:36*foot,inside:true},
  g580:{diameterM:13.6,wall:true},
  g63:{diameterM:13.4,wall:true},
  g63six:{diameterM:14.9},
  subaru22b:{diameterM:2*5.2,centerline:true}
};

export function axleTrackM(spec,axle){
  return (axle?spec.trackRear:spec.trackFront)??spec.track;
}

export function nominalStroke(spec,axle){
  const s=spec.suspension;
  return (axle?s.travelRear:s.travelFront)??s.travel;
}

function stockLock(spec,turn){
  // Split the scrub of the two fixed tandem axles about their midpoint.
  const offsets=spec.axleOffsetsM;
  const span=offsets?.length===3?offsets[0]-(offsets[1]+offsets[2])*.5:spec.wheelbase;
  if(turn.wall||turn.inside){
    const r=turn.diameterM*.5;
    const corner=[.95602,2.26630];
    const axis=turn.wall?Math.sqrt(r*r-(corner[1]+span*.5)**2)-corner[0]:
      r+.5*(axleTrackM(spec,1)+(spec.rearTireWidth??spec.tireWidth));
    return {stockSteeringDegrees:Number((Math.atan(span/axis)*180/Math.PI).toFixed(6))};
  }
  const target=.5*(turn.diameterM-(turn.centerline?0:spec.tireWidth));
  const half=axleTrackM(spec,0)*.5;
  // For opposite steer, the inner rear tire and outside front tire
  // describe circles about a single instantaneous centre.
  const rear=Math.tan((turn.rearInsideDegrees??0)*Math.PI/180);
  const radius=slope=>(span+axleTrackM(spec,1)*.5*rear)/(slope+rear);
  let lo=0,hi=Math.PI*.25;
  for(let i=0;i<40;i++){
    const a=(hi+lo)*.5;
    const slope=Math.tan(a);
    const r=radius(slope);
    if(Math.hypot(r+half,slope*r)>target)lo=a;
    else hi=a;
  }
  const output={stockSteeringDegrees:Number((hi*180/Math.PI).toFixed(6))};
  if(rear){
    const rack=Math.tan(hi)-span/radius(Math.tan(hi));
    output.rearSteeringRatio=Math.atan(rack)/hi;
  }
  return output;
}

// Projected end stations from the front and rear axles, in metres.
// Front includes the recovery fittings. Rear ends at the camera shroud
// on the spare. Separate bumpers leave room for the carrier on each gate.
const hardtops={
  jeep:   {front:.7416,rear:1.0363,rearBumper:.830,grilleSheet:2.040},
  bronco: {front:.8220,rear:1.0670,rearBumper:.818,grilleSheet:2.080}
};

export function hardtopEnds(spec){
  const ref=hardtops[spec.bodyStyle];
  if(!ref)return null;
  const half=spec.wheelbase*.5;
  const nose=ref.grilleSheet;
  const front=half+ref.front;
  const rear=half+ref.rear;
  // Spare axis, alloy face and camera glass on the stock wheel. Keep the gate at its stock location on a suspension lift.
  const width=spec.visualBase?.tireWidth??spec.tireWidth;
  const tail=.200+.39*width+.066-rear;
  const step=half+ref.rearBumper+tail;
  const housing=spec.bodyStyle==='bronco'?.02628:.02896;
  return {nose,tail,step,front,rear,face:front-nose-housing};
}

function hardtopCollision(spec){
  const ref=hardtops[spec.bodyStyle];
  if(!ref)return {};
  const front=(1-spec.frontWeightFraction)*spec.wheelbase;
  const rear=spec.frontWeightFraction*spec.wheelbase;
  // The simple end boxes stop at the bumper. The baked coachwork still
  // describes the elevated spare and the full asymmetric silhouette.
  return {bodyFrontEndM:front+ref.front,bodyRearEndM:rear+ref.rearBumper};
}

export function withStockChassis(spec){
  const turn=turns[spec.bodyStyle];
  const jounce=[0,1].map(axle=>{
    const travel=nominalStroke(spec,axle);
    if(spec.suspension.strokeFromUnloaded){
      const fraction=axle?1-spec.frontWeightFraction:spec.frontWeightFraction;
      return travel-spec.mass*9.81*fraction*.5/spec.suspension.springRate;
    }
    if(spec.monsterTruck)return travel-spec.droopTravel;
    return bumpByStyle[spec.bodyStyle][axle];
  });
  return {...spec,recoveryPorts:recoveryPorts(spec),...hardtopCollision(spec),suspension:{...spec.suspension,bumpFrontM:jounce[0],bumpRearM:jounce[1]},
    // The size-aware export separates both axles and drops these strokes
    // before enlarging a tire for a garage upgrade.
    stampStockSize:true,
    ...(turn?stockLock(spec,turn):{stockSteeringDegrees:34}),
    ...(turn?{turningCircle:{...turn}}:{})};
}
