// Optical faces are separate from the chrome surrounds and from the
// weather overlay. Positive X in the authoring frame is the driver's
// left looking forward. Unreal uses positive Y on the right.
import {T} from './body-surface.mjs';

export function silver(side=0,wide=false){
  const pane=new T.MeshStandardMaterial({color:0x929eaa,metalness:.93,roughness:.09});
  pane.userData={nativeRole:'mirror',mirror:{side:-side,wide}};
  return pane;
}

const radians=d=>d*Math.PI/180;
const localCM=v=>[100*v.z,-100*v.x,100*v.y];

// Measure the apparent pane from the seated eye. Even a flat rectangle
// looks narrower in the far door. Compensate the UVs for foreshortening,
// then turn the picture over horizontally like a real mirror.
function paneProjection(mesh,eye,driver,cameraPitch){
  const pos=mesh.geometry.attributes.position;
  const points=Array.from({length:pos.count},(_,i)=>new T.Vector3().fromBufferAttribute(pos,i)
    .applyMatrix4(mesh.matrixWorld));
  const center=new T.Box3().setFromPoints(points).getCenter(new T.Vector3());
  const normal=center.clone().sub(eye).normalize();
  const left=new T.Vector3(normal.z,0,-normal.x).normalize();
  const up=new T.Vector3().crossVectors(normal,left).normalize();
  const xy=points.map(p=>{
    const d=p.sub(eye),z=d.dot(normal);
    if(z<=.1)throw Error('Mirror behind driver');
    return new T.Vector2(d.dot(left)/z,d.dot(up)/z);
  });
  const bounds=new T.Box2().setFromPoints(xy);
  const size=bounds.getSize(new T.Vector2()),mid=bounds.getCenter(new T.Vector2());
  const {side,wide}=mesh.material.userData.mirror;
  const ratio=T.MathUtils.clamp(size.x/size.y,.45,5.2);
  const far=side!==0&&side!==driver;
  const fov=wide?50:!side?35:far?27:Math.max(16,Math.min(24,size.x*86));
  const half=Math.tan(radians(fov/2)),vertical=Math.min(.43,half/ratio);
  const pitch=wide?-31:side?-6:-3;
  const delta=radians(pitch-cameraPitch),cs=Math.cos(delta),sn=Math.sin(delta);
  const uv=xy.map(p=>{
    const x=2*half*(p.x-mid.x)/size.x,y=2*vertical*(p.y-mid.y)/size.y;
    return new T.Vector2(x/(cs-sn*y),(sn+cs*y)/(cs-sn*y));
  });
  return {mesh,center,uv,wide};
}

export function aimMirrors(body,eye,style){
  body.updateWorldMatrix(true,true);
  const panes=[];
  body.traverse(o=>{if(o.isMesh&&o.material.userData?.mirror)panes.push(o);});
  const groups=[];
  for(const side of [-1,0,1]){
    const glass=panes.filter(o=>o.material.userData.mirror.side===side);
    if(style==='monster'||(!side&&style==='earthcruiser')){
      if(glass.length)throw Error('Unexpected mirror in '+style);
      continue;
    }
    const split=side!==0&&(style==='van'||style==='earthcruiser');
    if(glass.length!==(split?2:1))throw Error(style+' has '+glass.length+' mirror panes on '+side);
    // One capture covers the main and convex panes. Each pane gets its
    // own field and angle, including a separate view of the ground.
    const pitch=split?-17:side?-6:-3;
    const panels=glass.map(o=>paneProjection(o,eye,style==='subaru22b'?1:-1,pitch));
    const center=panels.find(p=>!p.wide).center;
    const all=panels.flatMap(p=>p.uv);
    const x=Math.max(...all.map(p=>Math.abs(p.x)))*1.018;
    const y=Math.max(...all.map(p=>Math.abs(p.y)))*1.018;
    for(const {mesh,uv} of panels){
      const data=uv.flatMap(p=>[.5+.5*p.x/x,.5+.5*p.y/y]);
      mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(data,2));
    }
    const origin=localCM(center);
    const fov=2*Math.atan(x)*180/Math.PI;
    const yaw=180-side*(split?12:.31*fov);
    groups.push({side,origin,yaw,pitch,fov,aspect:x/y,panes:glass});
  }
  return groups;
}
