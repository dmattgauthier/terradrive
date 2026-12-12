// The authoring rig contains both castings around a single wheel barrel.
// Left/right here refer to the car, +X/-X in authoring space and -Y/+Y in UE.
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
