// Keep the same stock finish on removable engine and exhaust pieces, but
// give them their own section before the body is batched by material.
const removable=new WeakMap();
function dedicated(source){
  if(source.userData.nativeRole==='exhaust')return source; // V8 bank clearance targets
  if(removable.has(source))return removable.get(source);
  const copy=source.clone();
  copy.userData.nativeRole='combustion';
  removable.set(source,copy);
  return copy;
}

export function combustionParts(group,first){
  if(group.children.length<=first)throw Error('empty combustion assembly');
  for(let i=first;i<group.children.length;i++)group.children[i].traverse(o=>{
    if(!o.isMesh)return;
    o.material=Array.isArray(o.material)?o.material.map(dedicated):dedicated(o.material);
  });
}

// Some vehicles receive their finish definitions after assembly.
export function finishCombustionParts(materials){
  for(const source of Object.values(materials)){
    const part=removable.get(source);
    if(!part)continue;
    for(const key of ['automotive','automotiveOwner']){
      if(source.userData[key])part.userData[key]=source.userData[key];
    }
  }
}
