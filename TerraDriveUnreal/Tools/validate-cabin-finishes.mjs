// The original body builder shares two materials on the G-class twins.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {vehicleFinishes} from './vehicle-realism.mjs';
import {instrumentDial,instrumentDisplay,instrumentMarks} from './cabin-controls.mjs';
import {mergeStaticMeshes,nativeGeometry as geo} from './vehicle-geometry.mjs';

const trim=()=>({userData:{automotive:'alcantara'}});
for(const bodyStyle of ['jeep','bronco','sedan','van','hummer','urus','earthcruiser',
                       'g580','g63','g63six','monster','subaru22b']){
  for(const shared of [false,true]){
    const m={paint:{userData:{}},upholstery:trim(),headliner:trim(),
      nativeSeatInsert:trim(),nativeSeatStitch:trim()};
    if(shared){
      m.nativeSeatInsert=m.upholstery;
      m.nativeSeatStitch=m.headliner;
    }
    const view={materials:m,root:{userData:{}}};
    for(let rebind=0;rebind<2;rebind++){
      vehicleFinishes(view,{bodyStyle});
      assert.equal(m.paint.userData.nativeRole,undefined);
      assert.equal(m.upholstery.userData.nativeRole,'cabinSeat');
      assert.equal(m.headliner.userData.nativeRole,'cabinRoof');
      assert.equal(m.nativeSeatStitch.userData.nativeRole,shared?'cabinRoof':'cabinThread');
      assert.equal(m.nativeSeatInsert.userData.nativeRole,shared?'cabinSeat':'cabinInsert');
      for(const v of Object.values(m))assert.equal(v.userData.automotiveOwner,bodyStyle);
    }
  }
}
console.log('12 models × separate and shared cabin slots × 2 bindings passed');

// EarthCruiser batches meshes by material before assigning the roof finish.
// Exercise the actual dial, default needle and display, including the merged mesh.
const T=geo.THREE,body=new T.Group();
const m={paint:new T.MeshStandardMaterial(),headliner:new T.MeshStandardMaterial({color:'#a5aaa6'})};
m.headliner.userData.automotive='alcantara';
const marks=instrumentMarks(m);
assert.equal(instrumentMarks(m),marks);
assert.notEqual(marks,m.headliner);
assert.ok(marks.color.equals(m.headliner.color));
const roof=new T.Mesh(new T.BoxGeometry(1,.02,1),m.headliner);
roof.position.y=1;
body.add(roof);
instrumentDial(body,{face:m.paint,bezel:m.paint,marks,center:[0,0,0],radius:.04});
instrumentDisplay(body,marks,[.2,0,0],[.12,.07],'status');
for(const name of ['cockpit-dial-index','cockpit-dial-pointer','cockpit-display-status-marks']){
  assert.equal(body.getObjectByName(name).material,marks,name);
}
mergeStaticMeshes(body);
vehicleFinishes({materials:m,root:body},{bodyStyle:'earthcruiser'});
assert.equal(m.headliner.userData.nativeRole,'cabinRoof');
assert.equal(marks.userData.nativeRole,'instrumentMarks');
assert.ok(!marks.userData.automotive);
const ink=body.children.find(o=>o.material===marks);
assert.ok(ink&&new T.Box3().setFromObject(ink).max.y<.1,'roof batched with instrument markings');
console.log('Dial indices, default pointer and display remain separate from roof fabric after batching');

// Check the real body after every refinement and before the Unreal import.
if(process.argv.includes('--exported')){
  const source=JSON.parse(readFileSync(new URL('../SourceAssets/import.json',import.meta.url),'utf8'));
  const materials=new Map(source.materials.map(slot=>[slot.id,slot]));
  const byName=new Map(source.assets.map(mesh=>[mesh.name,mesh.slots]));
  assert.equal(source.vehicles.length,12);
  for(const car of source.vehicles){
    const bodySlots=byName.get(car.asset+'_body').map(id=>materials.get(id));
    const slots=bodySlots.filter(slot=>slot.automotive==='alcantara');
    if(['jeep','bronco','sedan','van','earthcruiser','g63six','monster'].includes(car.bodyStyle)){
      const ink=bodySlots.filter(slot=>slot.role==='instrumentMarks');
      assert.equal(ink.length,1,car.id+' lost its separate instrument markings');
      assert.ok(!ink[0].automotive,car.id+' assigned an automotive finish to the markings');
      assert.equal(slots.some(slot=>slot.role==='cabinRoof'),car.bodyStyle!=='monster',car.id+' roof finish');
    }
    assert.ok(slots.some(slot=>slot.role==='cabinSeat'),car.id+' lost seat upholstery');
    if(['jeep','bronco','sedan','van','hummer'].includes(car.bodyStyle)){
      for(const role of ['cabinRoof','cabinInsert','cabinThread']){
        assert.ok(slots.some(slot=>slot.role===role),car.id+' lost '+role);
      }
    }
    for(const slot of slots.filter(slot=>slot.role.startsWith('cabin')))assert.equal(slot.automotiveOwner,car.bodyStyle);
  }
  console.log('12 exported bodies retain seat roles and 7 keep instrument markings separate');
}
