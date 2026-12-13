// Axle-centred authoring metres (X left, Y up, Z ahead). Stock points
// fall on the visible hooks, bumper returns or cage tubes. The powered
// package adds a centre fairlead or a rear receiver. All locations are
// for the game models only. The road cars keep their detachable tow lead.
const ports={
  //             front                 rear                  accessory opening
  jeep:        [[.512,.780,2.219],[.512,.420,-2.358], [0,.616,2.386]],
  bronco:      [[.459,.660,2.293],[.459,.420,-2.321], [0,.607,2.402]],
  sedan:       [[.413,.438,2.208],[.332,.438,-2.343]],
  van:         [[.441,.570,2.787],[.441,.450,-3.052], [0,.540,2.986]],
  hummer:      [[.492,.600,2.487],[.492,.580,-2.675], [0,.679,2.584]],
  urus:        [[.443,.438,2.474],[.443,.438,-2.346]],
  earthcruiser:[[0,.662,2.591],[0,.542,-3.259],       [0,.514,-3.357]],
  g580:        [[.419,.392,2.331],[0,.392,-2.289],    [0,.367,-2.379]],
  g63:         [[.443,.693,2.330],[0,.693,-2.277],    [0,.652,-2.376]],
  g63six:      [[.443,.705,2.940],[0,.705,-2.833],    [0,.683,-2.923]],
  monster:     [[.270,1.11,2.077],[.235,.99,-2.193],  [.235,.99,-2.250]],
  subaru22b:   [[.458,.281,2.126],[.458,.281,-2.127], [.458,.281,-2.180]]
};

export const attachmentPoints=spec=>ports[spec.bodyStyle];
export function recoveryPorts(spec){
  const dz=spec.axleOffsetsM?0:(.5-spec.frontWeightFraction)*spec.wheelbase;
  return attachmentPoints(spec).map(([x,y,z])=>[z+dz,-x,y-spec.cgHeight].map(v=>Math.round(v*100000)*.001));
}
