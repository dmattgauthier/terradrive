// Local horizontal and vertical axes in the body builder, lamp family,
// colour temperature and a scene-normalized peak. The final sockets come
// from the actual fitted reflectors. These are search windows, not mounts.
const search={
  jeep:[.526,1.049,'LED projector',5100,608],
  bronco:[.638,1.033,'LED reflector',5050,552],
  sedan:[.492,.703,'LED reflector',5100,596],
  van:[.794,.993,'H7 reflector',3220,376],
  hummer:[.904,.960,'Multi-LED',5200,620],
  urus:[.703,.978,'LED projector',5150,648],
  earthcruiser:[.754,1.028,'NPR reflector',3340,428],
  g580:[.657,.918,'Multi-LED',5250,636],
  g63:[.657,1.189,'Multi-LED',5250,636],
  g63six:[.650,1.239,'xenon projector',4310,588],
  subaru22b:[.530,.614,'halogen reflector',3150,348]
};

// Earlier coachwork batches static parts by material. A left reflector,
// right reflector, dials and rear plate can consequently share one buffer.
// Find connected islands first and only move the selected triangles to new
// slots. Vertices, winding, normals, panel seams and exterior bounds stay put.
function islands(o, matrix, T) {
  const g=o.geometry, p=g.getAttribute('position'), a=g.index?.array;
  const n=a?.length??p.count, at=i=>a?a[i]:i;
  const parent=Int32Array.from({length:p.count},(_,i)=>i);
  const find=i=>{
    while(i!==parent[i])i=parent[i]=parent[parent[i]];
    return i;
  };
  const join=(i,j)=>{parent[find(i)]=find(j);};
  const seam=new Map(),q=new T.Vector3();
  for(let i=0;i<p.count;++i){
    q.fromBufferAttribute(p,i);
    const key=[q.x,q.y,q.z].map(v=>Math.round(v*1e5)).join(',');
    if(seam.has(key))join(i,seam.get(key));else seam.set(key,i);
  }
  for(let i=0;i<n;i+=3){
    join(at(i),at(i+1));
    join(at(i),at(i+2));
  }
  const result=new Map();
  for(let i=0;i<n;i++){
    const vertex=at(i), id=find(vertex);
    let t=result.get(id);
    if(!t)result.set(id,t={o,triangles:[],box:new T.Box3()});
    t.triangles.push(vertex);
    t.box.expandByPoint(q.fromBufferAttribute(p,vertex).applyMatrix4(matrix));
  }
  return Array.from(result.values());
}

function splitSlots(o,parts){
  const groups=new Map();
  for(const part of parts){
    const mat=part.luminous??o.material;
    if(!groups.has(mat))groups.set(mat,[]);
    const list=groups.get(mat);
    for(const i of part.triangles)list.push(i);
  }
  if(groups.size===1){
    o.material=groups.keys().next().value;
    return;
  }
  const g=o.geometry.clone(),indices=[];
  g.clearGroups();
  o.material=[];
  for(const [mat,list] of groups){
    g.addGroup(indices.length,list.length,o.material.length);
    o.material.push(mat);
    for(const index of list)indices.push(index);
  }
  g.setIndex(indices);
  o.geometry=g;
}

function opticalParts(body, m, T){
  const meshes=new Map(), inverse=body.matrixWorld.clone().invert();
  body.traverse(o=>{
    if(!o.isMesh||o.isInstancedMesh||!o.visible||!o.material||Array.isArray(o.material))return;
    const a=o.material;
    if(a.transparent||a.opacity<.99||['brake','reverse','glass','paint'].includes(a.userData.nativeRole))return;
    const key=Object.keys(m).find(k=>m[k]===a)||'';
    const primary=a===m.headlampCore||a===m.optic||/headlight-bulb|low-emitter|3x-led/.test(o.name);
    if(!primary&&a!==m.white&&a!==m.drl&&a!==m.headlampReflector)return;
    const parts=islands(o,new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld),T);
    for(const t of parts){
      t.key=key;
      t.primary=primary;
      t.p=t.box.getCenter(new T.Vector3());
      t.size=t.box.getSize(new T.Vector3());
    }
    meshes.set(o,parts);
  });
  return meshes;
}

export function fitRoadLights(view,spec,T,slot,diagnose=false){
  const {body,root,materials:m}=view;
  // The monster truck has continuously lit red exhibition lamps.
  if(spec.bodyStyle==='monster')return {exhibition:true,sockets:[]};
  const [horizontal,vertical,family,temperature,intensity]=search[spec.bodyStyle];
  root.updateMatrixWorld(true);
  const sockets=[],meshes=opticalParts(body,m,T);
  for(const sign of [-1,1]){
    const candidates=[];
    for(const parts of meshes.values())for(const t of parts){
      const {o,p,size,primary}=t;
      const dx=p.x*sign-horizontal,dy=p.y-vertical;
      if(p.z<spec.wheelbase*.5||Math.abs(dx)>.24||Math.abs(dy)>.23||size.x>.405||size.y>.31||size.z>.32)continue;
      t.score=Math.hypot(dx,dy)+(primary?0:o.material===m.white?.28:.41);
      candidates.push(t);
    }
    candidates.sort((a,b)=>a.score-b.score);
    // The signature Bronco crosses the optical centre with a running
    // light. The low beam uses both rows of collectors behind the dome.
    // Older shells can have a single centre module instead.
    const cups=spec.bodyStyle==='bronco'?candidates.filter(t=>
      t.o.material===m.headlampReflector&&Math.abs(t.size.x-.024)<.001&&
      Math.abs(t.p.x*sign-horizontal)<.033&&Math.abs(t.p.y-1.032)<.050):[];
    if(cups.length&&cups.length!==6)throw Error('Incomplete Bronco reflectors');
    const emit=cups.find(t=>t.p.y>1.06&&Math.abs(t.p.x*sign-horizontal)<.005)??candidates[0];
    if(diagnose)console.log(spec.id,sign,candidates.slice(0,6).map(t=>[t.key,t.o.name,
      ...t.p.toArray().map(v=>+v.toFixed(4))]));
    if(!emit)throw Error('Missing lamp at '+spec.id+' / '+sign);
    const eye=emit.p.clone();
    // Place the optical ray through the wall of the centre cup. Its
    // 3 mm bore ends in the unlit black baffle.
    if(cups.length)eye.x+=.0065*sign;
    const sources=cups.length?cups:candidates.filter(t=>t.o.material===emit.o.material&&
      Math.abs(t.p.x-eye.x)<.116&&Math.abs(t.p.y-eye.y)<.045&&Math.abs(t.p.z-eye.z)<.076);
    const luminous=emit.o.material.clone();
    luminous.userData.nativeRole='passing';
    // Keep the projector finish and its original colour until the
    // engine lights the emitter. A nonzero tint also keys the import.
    luminous.emissive??=new T.Color();
    luminous.emissive.setRGB(1,temperature<4000?.65:.94,temperature<4000?.31:1);
    luminous.emissiveIntensity=1;
    for(const source of sources)source.luminous=luminous;
    const centre=body.localToWorld(eye.clone());
    const axis=new T.Vector3(0,0,1).transformDirection(body.matrixWorld);
    const outside=centre.clone().addScaledVector(axis,.34);
    const hits=new T.Raycaster(outside,axis.clone().negate(),0,.44).intersectObject(body,true);
    // Seat the light ahead of the glass so the cover cannot mask its own
    // shadow map. Keep the printed emitter itself down in the optical cup.
    const front=hits[0]?.point||centre;
    const point=front.clone().addScaledVector(axis,.024);
    // The OBJ importer mirrors the transverse coordinate in UE 5.8.
    const mount=[point.z,-point.x,point.y].map(v=>+((100*v).toFixed(3)));
    const depth=front.clone().sub(centre).dot(axis);
    if(!mount.every(Number.isFinite)||mount[1]*sign>-30||Math.abs(depth)>.20)
      throw Error('Lamp outside optical pocket '+spec.id+' '+mount);
    sockets.push({slot:slot(luminous),mount,depthMM:Math.round(depth*1000),pieces:sources.length});
  }
  for(const [o,parts] of meshes)if(parts.some(t=>t.luminous))splitSlots(o,parts);
  return {family,temperature,intensity,sockets,leftTraffic:spec.bodyStyle==='subaru22b'};
}
