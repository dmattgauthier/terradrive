// Check the finished *triangles*, including broad panels whose corners are
// all outside the wheel. Clip to the tread's axial interval. In the resulting
// YZ silhouette the wheel sweeps a disk along the suspension's vertical path.
// Radius, width, axle stations and travel are metres in body space.
import {T} from './body-surface.mjs';

function half(space,limit,sign){
  const out=[];
  for(let i=0;i<space.length;i++){
    const a=space[i],b=space[(i+1)%space.length];
    const u=(a.x-limit)*sign,v=(b.x-limit)*sign;
    if(u>=0)out.push(a);
    if((u<0&&v>0)||(u>0&&v<0))out.push(a.clone().lerp(b,u/(u-v)));
  }
  return out;
}

function projectedDistance(vertices,axle,low,high){
  // Split at the two ends of the travel. On each subsegment the closest
  // point on the vertical sweep is linear, so a single projection suffices.
  let best=Infinity,crossings=0;
  const ordinate=y=>y<low?y-low:y>high?y-high:0;
  for(let i=0;i<vertices.length;i++){
    const a=vertices[i],b=vertices[(i+1)%vertices.length];
    const dy=b.y-a.y,dz=b.z-a.z;
    if((a.z>axle)!==(b.z>axle)&&a.y+(axle-a.z)*dy/dz>low)crossings++;
    const knots=[0,1];
    if(dy!==0)for(const y of [low,high]){
      const t=(y-a.y)/dy;
      if(t>0&&t<1)knots.push(t);
    }
    knots.sort((u,v)=>u-v);
    for(let j=1;j<knots.length;j++){
      const t=knots[j-1],q=knots[j];
      const u=ordinate(a.y+t*dy),v=a.z+t*dz-axle;
      const du=ordinate(a.y+q*dy)-u,dv=(q-t)*dz;
      const s=Math.max(0,Math.min(1,-(u*du+v*dv)/(du*du+dv*dv||1)));
      best=Math.min(best,(u+s*du)**2+(v+s*dv)**2);
    }
  }
  return crossings%2?0:Math.sqrt(best);
}

export function wheelClearance(view,{x,z,radius,width,low=radius,high=radius,yaw=0}){
  if(!(radius>0&&width>0&&high>=low&&[x,z,yaw].every(Number.isFinite)))throw new RangeError('Bad wheel envelope');
  const turn=new T.Matrix4().makeRotationY(-yaw);
  const inverse=turn.multiply(new T.Matrix4().makeTranslation(-x,0,-z))
    .multiply(view.body.matrixWorld.clone().invert());
  const collisions=[],halfWidth=width*.5;
  let triangles=0,clearance=Infinity;
  view.body.traverseVisible(o=>{
    if(!o.isMesh)return;
    const g=o.geometry,rel=inverse.clone().multiply(o.matrixWorld);
    if(!g.boundingBox)g.computeBoundingBox();
    const b=g.boundingBox.clone().applyMatrix4(rel);
    if(b.min.x>halfWidth||b.max.x< -halfWidth||b.max.y<low-radius-.12||
      b.min.y>high+radius+.12||b.min.z>radius+.12||b.max.z< -radius-.12)return;
    const a=g.attributes.position,idx=g.index;
    const vertices=Array.from({length:a.count},(_,i)=>new T.Vector3().fromBufferAttribute(a,i).applyMatrix4(rel));
    let gap=Infinity;
    for(let i=0;i<(idx?.count??a.count);i+=3){
      const tri=[0,1,2].map(j=>vertices[idx?idx.getX(i+j):i+j]);
      if(tri.every(p=>p.x< -halfWidth)||tri.every(p=>p.x>halfWidth))continue;
      const slab=half(half(tri,-halfWidth,1),halfWidth,-1);
      if(!slab.length)continue;
      triangles++;
      gap=Math.min(gap,projectedDistance(slab,0,low,high)-radius);
    }
    clearance=Math.min(clearance,gap);
    if(gap<-.0001)collisions.push({name:o.name||Object.keys(view.materials).find(k=>view.materials[k]===o.material)||
      o.material?.type,gapMm:Math.round(gap*10000)/10,center:b.getCenter(new T.Vector3()).toArray().map(x=>Math.round(x*1000))});
  });
  return {triangles,clearance,collisions:collisions.sort((a,b)=>a.gapMm-b.gapMm)};
}
