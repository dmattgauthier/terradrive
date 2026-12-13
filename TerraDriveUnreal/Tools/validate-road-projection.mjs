// Reproject each stock model at an unrelated grid spacing. Treat every
// silhouette as a union, even when left and right treads overlap in view.
import assert from 'node:assert/strict';
import {Group, Mesh, BoxGeometry, InstancedMesh, Matrix4} from '../../TerraDrive-v1.13/dist/vendor/three.module.js';
import {VEHICLES} from './native-vehicles.mjs';
import {withRoadData} from './road-calibration.mjs';
import {FrontalGrid,measureFrontal} from './road-projection.mjs';
import {prepareNativeVehicle} from './vehicle-realism.mjs';

function knownSolid(){
  const grid=new FrontalGrid(4,4,200);
  const parent=new Group();
  const box=new Mesh(new BoxGeometry(1,2,.5));
  parent.add(box);parent.position.set(-.7,0,1);
  grid.draw(parent,0,1);
  assert.equal(grid.area(),2);
  // Translation in depth and a second layer of faces cannot add area.
  parent.position.z=-2;
  grid.draw(parent,0,1);
  assert.equal(grid.area(),2);
  box.scale.x=-1;
  grid.draw(parent,.5,1);
  assert.equal(grid.area(),3);
  // A quarter turn presents the short side and leaves an air gap.
  box.rotation.y=Math.PI/2;
  grid.draw(parent,1.8,1);
  assert.equal(grid.area(),4);
  const posts=new InstancedMesh(new BoxGeometry(.2,.3,.1).toNonIndexed(),box.material,2);
  posts.setMatrixAt(0,new Matrix4().makeTranslation(-1,3,0));
  posts.setMatrixAt(1,new Matrix4().makeTranslation(1,3,0));
  grid.draw(posts,0,0);
  assert.equal(grid.area(),4.12);
  assert.throws(()=>grid.draw(parent,4,1),/Out-of-bounds/);
  assert.throws(()=>new FrontalGrid(4,4,0),/dimensions/);
}
knownSolid();

for(const v of VEHICLES){
  const spec=withRoadData(v),{view,parts}=prepareNativeVehicle(spec);
  try{
    const fine=measureFrontal(spec,view,parts);
    const coarse=measureFrontal(spec,view,parts,237);
    const difference=Math.abs(fine.area-coarse.area)/fine.area;
    assert.ok(difference<.008,spec.id+' projection failed to converge '+difference);
    assert.ok(fine.wheels>0&&fine.wheels<4*spec.tireRadius*
      Math.max(spec.tireWidth,spec.rearTireWidth??0)*1.25);
    const repeat=measureFrontal(spec,view,parts);
    assert.deepEqual(repeat,fine,spec.id+' changed the assembly or projection');
    console.log(JSON.stringify({vehicle:spec.id,...fine,difference}));
  }finally{view.dispose();}
}
