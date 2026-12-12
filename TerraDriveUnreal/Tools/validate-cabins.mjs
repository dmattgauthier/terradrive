// Run against the assembled vehicles before detaching the handwheel.
// Rays use the actual trim, spokes and gauge faces, including their
// enclosing headers and the crossbar inside the race truck.
import assert from 'node:assert/strict';
import {T} from './body-surface.mjs';
import {box} from './cabin-fitting.mjs';
import {prepareNativeVehicle} from './vehicle-realism.mjs';
import {VEHICLES} from './native-vehicles.mjs';
import {cabins} from './cabin-controls.mjs';
import {inspectLinings} from './validate-cabin-linings.mjs';

// A visible pinhole or a folded face on a switch is easy to miss at
// export size. Check the rounded solid at every tessellation level.
function checkFittings(){
  const size=[.283,.182,.147],m=new T.MeshBasicMaterial();
  for(const radius of [.001,.004,.009,.017,.029,.055]){
    const g=box(new T.Group(),m,[0,0,0],size,radius).geometry;
    const r=Math.min(radius,...size.map(d=>.24*d));
    const inner=new T.Vector3(...size.map(d=>d/2-r)),min=inner.clone().negate();
    const {position,normal}=g.attributes,edge=new Map();
    const v=i=>new T.Vector3().fromBufferAttribute(position,i);
    const n=i=>new T.Vector3().fromBufferAttribute(normal,i);
    const points=new Set();
    for(let i=0;i<position.count;i++){
      const p=v(i),q=p.clone().clamp(min,inner).addScaledVector(n(i),r);
      assert.ok(p.distanceTo(q)<2e-8&&Math.abs(n(i).length()-1)<1e-7);
      points.add(p.toArray().join(','));
    }
    assert.equal(points.size,position.count,'rounded box duplicate vertices');
    for(let j=0;j<g.index.count;j+=3){
      const [a,b,c]=[0,1,2].map(k=>g.index.getX(j+k));
      const cross=v(b).sub(v(a)).cross(v(c).sub(v(a)));
      for(const [u,w]of [[a,b],[b,c],[c,a]]){
        assert.ok(cross.dot(n(u))>0,'folded or degenerate fitting');
        const key=u+':'+w;
        assert.ok(!edge.has(key),'repeated directed edge');
        edge.set(key,w+':'+u);
      }
    }
    for(const reversed of edge.values())assert.ok(edge.has(reversed),'open edge');
    assert.equal(points.size-edge.size/2+g.index.count/3,2,'closed solid');
    g.dispose();
  }
  m.dispose();
}
checkFittings();

// Include the endpoints of the live bars, arc centres and maximum-width
// readouts. A rotated or cropped rectangular screen can pass centre rays.
const panelFields={
  g63six:{
    airFront:[[680,318],[680,274],[649,349],[711,349]],
    airMiddle:[[812,318],[812,274],[781,349],[843,349]],
    airRear:[[944,318],[944,274],[913,349],[975,349]]
  },
  subaru22b:{
    left:[[55,79],[201,134]],right:[[880,174],[938,174]],
    speed:[[336,142],[438,72],[626,123]]
  },
  earthcruiser:{
    left:[[25,150],[210,116]],right:[[878,174],[930,174]],
    speed:[[396,87],[505,87],[592,126],[662,86],[662,162]]
  },
  bronco:{
    left:[[51,190],[124,28],[164,39]],
    speed:[[397,69],[397,157],[437,112],[552,166],[584,42],[584,176],[543,233]],
    right:[[852,82],[852,174],[926,77],[926,169],[922,221]]
  },
  g580:{
    left:[[124,192],[65,214],[183,214],[124,16]],
    speed:[[461,101],[563,101],[512,192]],
    right:[[841,214],[959,214],[900,16]]
  },
  hummer:{
    left:[[57,109],[191,109],[124,42],[124,176]],
    speed:[[401,118],[623,118],[512,105],[512,192]],
    right:[[848,109],[952,109]]
  },
  urus:{
    left:[[124,18],[124,123],[93,168],[155,168]],
    speed:[[438,90],[586,90],[438,165],[586,165]],
    right:[[852,115],[948,115],[852,181],[948,181]]
  }
};

function inspectFields(id,key,o,driver,first,ok){
  const fields=panelFields[id]?.[key];
  if(!fields)return 0;
  const uv=o.geometry.attributes.uv;
  const pts=Array.from({length:uv.count},(_,i)=>
    new T.Vector2(1024*uv.getX(i),512*(1-uv.getY(i))));
  const bounds=new T.Box2().setFromPoints(pts);
  const extent=bounds.getSize(new T.Vector2()),centre=bounds.getCenter(new T.Vector2());
  const size=o.geometry.boundingBox.getSize(new T.Vector3());
  ok(Math.abs(extent.x*size.y/(extent.y*size.x)-1)<.012,key+' stretched gauge');
  for(let i=0;i<pts.length;i++){
    const q=pts[i].clone().sub(centre).divide(extent);
    const p=o.geometry.attributes.position;
    ok(Math.abs(q.x+p.getX(i)/size.x)<1e-5&&Math.abs(q.y+p.getY(i)/size.y)<1e-5,key+' reversed artwork');
  }
  for(const [u,v] of fields){
    const q=new T.Vector2(u,v);
    ok(bounds.containsPoint(q),key+' clipped live field '+u+'/'+v);
    q.sub(centre).divide(extent);
    const at=o.localToWorld(new T.Vector3(-q.x*size.x,-q.y*size.y,0));
    const hit=first(driver,at);
    ok(!hit,key+' hidden field '+u+'/'+v+' behind '+hit?.name);
  }
  return fields.length;
}

function inspect(spec){
  const {view}=prepareNativeVehicle(spec),{body}=view;
  const {wheel,config:c,slot}=view.cockpit,id=spec.bodyStyle;
  const driver=new T.Vector3(-c.eyeCM[1],c.eyeCM[2],c.eyeCM[0]).multiplyScalar(.01);
  const registered=new T.Vector3(-c.wheelCM[1],c.wheelCM[2],c.wheelCM[0]).multiplyScalar(.01);
  view.root.updateMatrixWorld(true);
  const hub=wheel.getWorldPosition(new T.Vector3());
  assert.ok(hub.distanceTo(registered)<1e-6,id+' steering origin');
  assert.ok(c.turns>1&&c.turns<5&&c.pitchDegrees<0&&c.fovDegrees>75);
  assert.ok(Math.abs(hub.x-driver.x)<.001&&hub.z-driver.z>.30&&driver.y-hub.y>.18);
  const parts=[],targets=[],moving=new Set(),axis=new T.Vector3(0,0,1).transformDirection(wheel.matrixWorld);
  wheel.traverse(o=>{if(o.isMesh)moving.add(o)});
  body.traverse(o=>{
    if(!o.isMesh||!o.visible||o.material.userData?.vehicleGlass||
       o.material.transparent&&o.material.opacity<.55||o.material.map?.isCanvasTexture)return;
    const g=o.geometry;
    if(!g.boundingBox)g.computeBoundingBox();
    const box=g.boundingBox.clone().applyMatrix4(o.matrixWorld);
    parts.push({o,box});
    if(!moving.has(o)&&o.material===slot)targets.push(o);
  });
  const ray=new T.Raycaster();
  function first(from,to,fixed=false){
    const delta=to.clone().sub(from);
    ray.far=delta.length()-.00025;
    ray.set(from,delta.normalize());
    const list=parts.filter(({o,box})=>(!fixed||!moving.has(o))&&
        box.distanceToPoint(from)<ray.far&&ray.ray.intersectsBox(box)).map(e=>e.o);
    return ray.intersectObjects(list,false)[0]?.object;
  }
  const errors=[],ok=(yes,issue)=>{if(!yes)errors.push(issue)};
  const name=o=>o?.name||o?.position.toArray().map(v=>v.toFixed(3)).join('/');
  // Straight ahead and five degrees either side of the centre line.
  for(const slope of [-.08749,0,.08749]){
    const hit=first(driver,driver.clone().add(new T.Vector3(3*slope,0,3)));
    ok(!hit,'road obscured by '+name(hit));
  }
  if(['g580','g63','g63six'].includes(id)){
    for(let i=-10;i<=10;i++){
      const slope=Math.tan(i*Math.PI/180);
      for(const gradient of [0,-.04]){
        const hit=first(driver,driver.clone().add(new T.Vector3(3*slope,3*gradient,3)));
        ok(!hit,'lower road obscured by '+name(hit)+' at '+i+' / '+gradient);
      }
    }
  }
  const glass=view.cockpit.mirrors;
  assert.equal(glass.length,id==='monster'?0:id==='earthcruiser'?2:3,id+' housings');
  let mirrorPanes=0;
  for(const {side,origin,yaw,fov,aspect,panes} of glass){
    const target=new T.Vector3(-origin[1],origin[2],origin[0]).multiplyScalar(.01);
    const sight=target.clone().sub(driver).normalize();
    const left=new T.Vector3(sight.z,0,-sight.x).normalize();
    const up=new T.Vector3().crossVectors(sight,left);
    assert.ok(yaw>155&&yaw<205&&(180-yaw)*side>=0);
    assert.ok(fov>12&&fov<62&&aspect>.4&&aspect<5.5);
    assert.ok(Math.abs(Math.atan2(sight.x,sight.z))<78*Math.PI/180);
    assert.ok(Math.asin(sight.y)*180/Math.PI-c.pitchDegrees<54);
    assert.equal(panes.length,side&&(id==='earthcruiser'||id==='van')?2:1);
    for(const pane of panes){
      const {position,uv}=pane.geometry.attributes;
      const center=new T.Box3().setFromObject(pane,true).getCenter(new T.Vector3());
      const hit=first(driver,center.addScaledVector(sight,.034));
      ok(hit===pane,'mirror '+side+' hidden by '+name(hit));
      // Work in projected coordinates. A landmark on the left of the
      // vehicle belongs on the left of the image as seen from the seat.
      const samples=[];
      for(let j=0;j<position.count;j++){
        const d=new T.Vector3().fromBufferAttribute(position,j).applyMatrix4(pane.matrixWorld).sub(driver);
        const u=uv.getX(j),v=uv.getY(j);
        assert.ok(u>0&&u<1&&v>0&&v<1,id+' clipped projection');
        samples.push([left.dot(d)/sight.dot(d),up.dot(d)/sight.dot(d),u,v]);
      }
      for(const n of [0,1]){
        samples.sort((a,b)=>a[n]-b[n]);
        assert.ok(samples.at(-1)[n+2]-samples[0][n+2]>.16,id+' mirror axis '+n);
      }
      mirrorPanes++;
    }
  }
  // A complete revolution sweeps the upper arc to every position,
  // including the flattened lower section of the sport wheels.
  const sweep=[];
  for(let i=0;i<36;i++){
    const t=i*Math.PI/18,r=cabins[id].radius;
    const p=wheel.localToWorld(new T.Vector3(r*Math.sin(t),r*Math.cos(t),0));
    const hit=first(p.clone().addScaledVector(axis,-.026),p.clone().addScaledVector(axis,.026),true);
    if(hit)sweep.push([i,name(hit)]);
  }
  ok(sweep.length===0,'fixed trim crosses turning grip '+JSON.stringify(sweep.slice(0,4)));
  let fields=0;
  const readings={};
  for(const o of targets){
    const key=o.name.slice('cabin-print-'.length),p=o.geometry.attributes.position;
    fields+=inspectFields(id,key,o,driver,first,ok);
    const receipt=[],center=first(driver,o.getWorldPosition(new T.Vector3()));
    ok(!center,key+' centre behind '+name(center));
    for(let i=0;i<12;i++){
      const vertex=Math.floor((p.count-1)*i/12)+1;
      const target=new T.Vector3().fromBufferAttribute(p,vertex).multiplyScalar(.77).applyMatrix4(o.matrixWorld);
      const hit=first(driver,target);
      if(hit)receipt.push([i,name(hit)]);
    }
    readings[key]=12-receipt.length;
    if(id==='monster'&&key==='left'){
      for(const r of [.60,.85,.94])for(let j=1;j<=64;j++){
        const q=new T.Vector3().fromBufferAttribute(p,j).multiplyScalar(r).applyMatrix4(o.matrixWorld);
        const hit=first(driver,q);
        ok(!hit,'tach rim behind '+name(hit));
      }
    }
    ok(receipt.length===0,key+' occlusion '+JSON.stringify(receipt));
  }
  assert.ok(readings.left!==undefined&&readings.right!==undefined,id+' dial pair');
  assert.ok(readings.radio!==undefined||id==='monster');
  const printed=[...moving].filter(o=>/^thumb-key-[01]-[0-9]+$/.test(o.name));
  const [left,right,drums]=({
    jeep:[8,8,0],bronco:[7,9,0],sedan:[8,7,3],hummer:[7,7,2],urus:[6,6,2],
    g580:[2,2,0],g63:[9,9,2],g63six:[7,6,0]
  })[id]||[0,0,0];
  const onAxis=wheel.localToWorld(new T.Vector3(0,0,-.345));
  let visibleKeys=0;
  assert.equal(printed.length,left+right,id+' switch count');
  assert.equal([...moving].filter(o=>o.name==='thumb-roller').length,drums,id+' roller count');
  for(const hand of [0,1]){
    const row=printed.filter(o=>o.name.startsWith('thumb-key-'+hand+'-'));
    assert.equal(row.length,hand?right:left);
    const box=item=>new T.Box2().setFromPoints(Array.from({length:item.geometry.attributes.uv.count},
      (_,i)=>new T.Vector2().fromBufferAttribute(item.geometry.attributes.uv,i)));
    for(const [i,a] of row.entries())for(const b of row.slice(i+1)){
      if(a.material===slot&&b.material===slot)
        assert.ok(!box(a).intersectsBox(box(b)),id+' overlapping controls '+a.name+' '+b.name);
    }
    for(const o of row){
      const {position,uv}=o.geometry.attributes;
      const center=new T.Vector3().fromBufferAttribute(position,0);
      assert.ok(center.x*(hand?-1:1)>.072&&Math.abs(center.x)<.156&&center.z<-.024,id+' key on wrong side');
      const part=o.userData.engraving;
      if(part==='brace'){assert.notEqual(o.material,slot);continue;}
      assert.equal(o.material,slot);
      for(let j=0;j<uv.count;j++){
        const x=uv.getX(j)*1024-(612+213*hand),y=(1-uv.getY(j))*512;
        assert.ok(x>0&&x<187&&y>385&&y<485,id+' key crosses atlas boundary');
        const dx=position.getX(j)-position.getX(0);
        assert.ok((uv.getX(j)-uv.getX(0))*dx<=1e-9,id+' reversed legend');
      }
      const target=o.localToWorld(center);
      const blocked=first(onAxis,target),viewHit=first(driver,target);
      const readable=hit=>!hit||(['bar','scroll'].includes(part)&&['thumb-roller','roller-reed'].includes(hit.name));
      ok(readable(blocked),o.name+' at shaft behind '+name(blocked));
      ok(readable(viewHit),o.name+' from seat behind '+name(viewHit));
      if(readable(blocked)&&readable(viewHit))visibleKeys++;
    }
  }
  if(id==='g580'){
    assert.equal([...moving].filter(o=>o.name==='eq-control-bridge').length,4);
  }
  if(id==='monster'){
    const centers=[...moving].filter(o=>o.name==='race-boss-fastener').map(o=>{
      const p=new T.Vector3().fromBufferAttribute(o.geometry.attributes.position,0);
      return wheel.worldToLocal(o.localToWorld(p));
    });
    assert.equal(centers.length,3);
    assert.equal(centers.filter(p=>Math.abs(p.x)<.001&&p.y>.021).length,1);
  }
  const rims=[...moving].filter(o=>o.name==='handwheel-grip');
  assert.equal(rims.length,4);
  const stem=body.getObjectByName(id==='subaru22b'?'22b-steering-column':id==='earthcruiser'?'exp98-steering-column':'cabin-steering-column');
  const end=stem.localToWorld(new T.Vector3(0,-stem.geometry.parameters.height/2,0));
  ok(end.distanceTo(hub)<.0001,'column at hub');
  if(['g580','g63','g63six'].includes(id)){
    const stemAxis=new T.Vector3(0,1,0).transformDirection(stem.matrixWorld);
    ok(stemAxis.dot(axis)>.999999,'column and hub axes agree');
  }
  const linings=inspectLinings(body,id,ok);
  view.dispose();
  const expected=Object.values(panelFields[id]||{}).flat().length;
  assert.equal(fields,expected,id+' live readout count');
  return {id,mirrorPanes,fields,readings,visibleKeys,linings,sweep:36-sweep.length,errors};
}

const ids=process.argv.slice(2).map(Number);
for(const i of ids.length?ids:VEHICLES.keys()){
  const row=inspect(VEHICLES[i]);
  console.log(JSON.stringify(row));
  if(row.errors.length)process.exitCode=1;
}
