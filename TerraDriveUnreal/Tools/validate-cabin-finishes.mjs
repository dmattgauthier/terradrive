// The original body builder shares two materials on the G-class twins.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {vehicleFinishes} from './vehicle-realism.mjs';
import {cabinMaterials,dial,glassFace,instrumentMarks} from './cabin-hardware.mjs';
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

// Printed gauges (including the live needles), physical switch markings and
// roof fabric need independent slots even when batched before finishing.
const T=geo.THREE;
for(const bodyStyle of ['earthcruiser','monster']){
  const body=new T.Group(),panel=cabinMaterials(bodyStyle);
  const m={paint:new T.MeshStandardMaterial(),headliner:new T.MeshStandardMaterial({color:'#a5aaa6'})};
  m.headliner.userData.automotive='alcantara';
  const marks=instrumentMarks(m);
  assert.equal(instrumentMarks(m),marks);
  assert.notEqual(marks,m.headliner);
  assert.ok(marks.color.equals(m.headliner.color));
  const roof=new T.Mesh(new T.BoxGeometry(1,.02,1),m.headliner);
  roof.position.y=1;
  body.add(roof);
  for(const side of [-1,1]){
    const tick=new T.Mesh(new T.BoxGeometry(.002,.01,.002),marks);
    tick.position.x=side*.12;
    body.add(tick);
    const face=dial(body,panel,[side*.07,0,0],.04,side>0);
    assert.equal(face.material,panel.instruments);
  }
  assert.equal(glassFace(body,panel,'speed',[0,0,0],.05,.03).material,panel.instruments);
  mergeStaticMeshes(body);
  vehicleFinishes({materials:m,root:body},{bodyStyle});
  assert.equal(m.headliner.userData.nativeRole,'cabinRoof');
  assert.equal(panel.instruments.map.userData.print.name,'Cabin_'+bodyStyle);
  for(const [material,role] of [[marks,'instrumentMarks'],[panel.instruments,'instruments']]){
    assert.equal(material.userData.nativeRole,role);
    assert.ok(!material.userData.automotive);
    const meshes=body.children.filter(o=>o.material===material);
    assert.equal(meshes.length,1,bodyStyle+' batched '+role);
    assert.ok(new T.Box3().setFromObject(meshes[0]).max.y<.1,'roof batched with '+role);
  }
}
console.log('Printed gauges, switch markings and roof fabric remain separate after batching');

// Check the real body after every refinement and before the Unreal import.
if(process.argv.includes('--exported')){
  const source=JSON.parse(readFileSync(new URL('../SourceAssets/import.json',import.meta.url),'utf8'));
  const materials=new Map(source.materials.map(slot=>[slot.id,slot]));
  const byName=new Map(source.assets.map(mesh=>[mesh.name,mesh.slots]));
  assert.equal(source.vehicles.length,12);
  for(const car of source.vehicles){
    const bodySlots=byName.get(car.asset+'_body').map(id=>materials.get(id));
    const slots=bodySlots.filter(slot=>slot.automotive==='alcantara');
    const gauges=bodySlots.filter(slot=>slot.role==='instruments');
    assert.deepEqual(gauges.map(slot=>slot.id),[car.cockpit.material],car.id+' live gauge slot');
    assert.ok(!gauges[0].automotive&&gauges[0].diffuse?.startsWith('vehicle/Cabin_'+car.bodyStyle+'_'),
      car.id+' gauges need their printed texture without an upholstery finish');
    if(['jeep','bronco','van'].includes(car.bodyStyle)){
      const marks=bodySlots.filter(slot=>slot.role==='instrumentMarks');
      assert.equal(marks.length,1,car.id+' lost its physical switch markings');
      assert.ok(!marks[0].automotive&&!marks[0].diffuse,car.id+' switch markings need plain ink');
    }
    if(['earthcruiser','monster'].includes(car.bodyStyle)){
      assert.equal(slots.some(slot=>slot.role==='cabinRoof'),car.bodyStyle==='earthcruiser',car.id+' roof finish');
    }
    assert.ok(slots.some(slot=>slot.role==='cabinSeat'),car.id+' lost seat upholstery');
    if(['jeep','bronco','sedan','van','hummer'].includes(car.bodyStyle)){
      for(const role of ['cabinRoof','cabinInsert','cabinThread']){
        assert.ok(slots.some(slot=>slot.role===role),car.id+' lost '+role);
      }
    }
    for(const slot of slots.filter(slot=>slot.role.startsWith('cabin')))assert.equal(slot.automotiveOwner,car.bodyStyle);
  }
  console.log('12 bodies keep printed gauges separate from upholstery and 3 retain plain switch markings');
}
