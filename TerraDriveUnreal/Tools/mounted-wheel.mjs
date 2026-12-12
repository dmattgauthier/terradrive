// The authoring rig contains both castings around a single wheel barrel.
// Left/right here refer to the car, +X/-X in authoring space and -Y/+Y in UE.
import {turned} from './formed-trim.mjs';
import {Group} from '../../TerraDrive-v1.13/dist/vendor/three.module.js';

export function wheelFace(parent,side){
  const face=new Group();
  face.name=side>0?'left-outboard-casting':'right-outboard-casting';
  face.userData.rimSide=side;
  parent.add(face);
  return face;
}

// Shared barrel, tire and double bead locks survive on both sides. Select
// complete subtrees, including badges, dished webs and inset fasteners.
// Cutting triangles at the midplane would leave uncapped rear faces.
export function mountedOn(object,side){
  for(let o=object;o;o=o.parent)if(o.userData.rimSide)return o.userData.rimSide===side;
  return true;
}

// Wheel offsets from the rim center plane (mm). Donor and estimated
// offsets are documented under the wheel and brake references.
export const mounts={
  'wrangler-rubicon':{offset:44.45,bore:35.75},
  'bronco-badlands':{offset:55,bore:46.55},
  'civic-sport':{offset:50,bore:32.1},
  'sprinter-2500':{offset:62,bore:42.5},
  'hummer-ev-suv-3x':{offset:33,bore:59},
  'urus-performante':{offset:20,rear:14,bore:33.5},
  'earthcruiser-exp':{offset:55,bore:53},
  'mercedes-g580-ev':{offset:32,bore:42},
  'mercedes-amg-g63':{offset:58,bore:42},
  'mercedes-amg-g63-6x6':{offset:55,bore:42},
  'grave-digger':{offset:112.5,bore:51},
  'subaru-22b-sti':{offset:48,bore:28.5},
};

export function mountingFace(id,front=true){
  const m=mounts[id];
  return (front?m.offset:m.rear??m.offset)*.001;
}

// The inboard bearing seat and bore must have real faces even where the
// visible side of the casting uses a capped relief. The actual mounting
// datum is independent of the rim width or the offset of the spoke tips.
export function machinePad(g,m,id,side,outer,shoulder,front=true){
  const x=mountingFace(id,front),bore=mounts[id].bore*.001;
  if(x>=shoulder||bore>=outer-.005)throw new RangeError('Inverted wheel section on '+id);
  const map=(u,v,d)=>[side*d,v,-side*u];
  turned(g,m,'machined-bearing-seat',map,0,0,[
    [bore,x+.002],[bore+.001,x],[outer-.004,x],[outer-.002,x+.001],
    [outer,x+.005],[outer,shoulder],[bore,shoulder],[bore,x+.002],
  ],{n:72});
}
