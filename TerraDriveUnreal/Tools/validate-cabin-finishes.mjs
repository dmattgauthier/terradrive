// The original body builder shares two materials on the G-class twins.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {vehicleFinishes} from './vehicle-realism.mjs';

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

// Check the real body after every refinement and before the Unreal import.
if(process.argv.includes('--exported')){
  const source=JSON.parse(readFileSync(new URL('../SourceAssets/import.json',import.meta.url),'utf8'));
  const materials=new Map(source.materials.map(slot=>[slot.id,slot]));
  const byName=new Map(source.assets.map(mesh=>[mesh.name,mesh.slots]));
  assert.equal(source.vehicles.length,12);
  for(const car of source.vehicles){
    const slots=byName.get(car.asset+'_body').map(id=>materials.get(id)).filter(slot=>slot.automotive==='alcantara');
    assert.ok(slots.some(slot=>slot.role==='cabinSeat'),car.id+' lost seat upholstery');
    if(['jeep','bronco','sedan','van','hummer'].includes(car.bodyStyle)){
      for(const role of ['cabinRoof','cabinInsert','cabinThread']){
        assert.ok(slots.some(slot=>slot.role===role),car.id+' lost '+role);
      }
    }
    for(const slot of slots.filter(slot=>slot.role.startsWith('cabin')))assert.equal(slot.automotiveOwner,car.bodyStyle);
  }
  console.log('12 exported bodies retain the seat roles');
}
