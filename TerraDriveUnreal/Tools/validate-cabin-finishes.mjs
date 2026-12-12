// The original body builder shares two materials on the G-class twins.
import assert from 'node:assert/strict';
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
