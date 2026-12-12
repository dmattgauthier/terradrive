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

// Cache in body space around one hub, so the one-degree sweep never
// retraverses the complete scene. Reject only triangles outside the entire
// yaw-independent cylinder (including the additional reporting distance).
// The result is radial clearance within the padded tread's axial band.
// Positive distances above the search radius are only a lower bound.
export function prepareWheelSweep(view,{x,z,radius,width,low=radius,high=radius}){
  if(!(radius>0&&width>0&&high>=low&&[x,z,low,high,radius,width].every(Number.isFinite)))
    throw new RangeError('Bad wheel envelope');
  // Keep the radial search generous enough to include the high frame
  // tubes at independent rear lock on the 66-inch truck. This changes
  // only the positive distance bound, never the swept tire dimensions.
  const limit=radius>.75?.46:.12,halfWidth=width*.5,radial=radius+limit;
  const reach=Math.hypot(radial,halfWidth);
  const origin=new T.Matrix4().makeTranslation(-x,0,-z)
    .multiply(view.body.matrixWorld.clone().invert());
  const region=new T.Box3(new T.Vector3(-reach,low-radial,-reach),new T.Vector3(reach,high+radial,reach));
  const sources=[];
  function gather(o,rel){
    const g=o.geometry,position=g.attributes.position,index=g.index;
    if(!g.boundingBox)g.computeBoundingBox();
    const b=g.boundingBox.clone().applyMatrix4(rel);
    if(!region.intersectsBox(b))return;
    const points=new Array(position.count);
    function vertex(i){
      const j=index?index.getX(i):i;
      return points[j]??=new T.Vector3().fromBufferAttribute(position,j).applyMatrix4(rel);
    }
    const triangles=[],bounds=new T.Box3();
    for(let i=0;i<(index?.count??position.count);i+=3){
      const a=vertex(i),b=vertex(i+1),c=vertex(i+2);
      if(!bounds.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c).intersectsBox(region))continue;
      triangles.push([a,b,c]);
    }
    if(!triangles.length)return;
    const positions=[...new Set(triangles.flat())].map(p=>[p,p.x,p.z]);
    const name=o.name||Object.keys(view.materials).find(k=>view.materials[k]===o.material)||o.material?.type;
    const center=b.getCenter(new T.Vector3()).toArray().map(n=>Math.round(n*1000));
    sources.push({positions,triangles,name,center});
  }
  view.body.traverseVisible(o=>{
    if(!o.isMesh)return;
    const rel=origin.clone().multiply(o.matrixWorld);
    if(o.isInstancedMesh){
      const instance=new T.Matrix4();
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,instance);
        gather(o,rel.clone().multiply(instance));
      }
    }else gather(o,rel);
  });
  return (yaw=0)=>{
    if(!Number.isFinite(yaw))throw new RangeError('Bad steering angle');
    const sin=Math.sin(yaw),cos=Math.cos(yaw),collisions=[];
    let clearance=Infinity,triangles=0;
    for(const source of sources){
      for(const [p,x0,z0] of source.positions){
        p.x=cos*x0-sin*z0;
        p.z=sin*x0+cos*z0;
      }
      let gap=Infinity;
      for(const tri of source.triangles){
        const [a,b,c]=tri;
        if(Math.min(a.x,b.x,c.x)>halfWidth||Math.max(a.x,b.x,c.x)<-halfWidth)continue;
        triangles++;
        const clipLimit=radius+Math.min(gap,limit);
        const dz=Math.max(Math.min(a.z,b.z,c.z),-Math.max(a.z,b.z,c.z),0);
        const dy=Math.max(Math.min(a.y,b.y,c.y)-high,low-Math.max(a.y,b.y,c.y),0);
        if(dy*dy+dz*dz>clipLimit*clipLimit)continue;
        let slab=tri;
        if(Math.min(a.x,b.x,c.x)<-halfWidth)slab=half(slab,-halfWidth,1);
        if(Math.max(a.x,b.x,c.x)>halfWidth)slab=half(slab,halfWidth,-1);
        if(slab.length)gap=Math.min(gap,projectedDistance(slab,0,low,high)-radius);
      }
      clearance=Math.min(clearance,gap);
      if(gap<-.0001)collisions.push({name:source.name,gapMm:Math.round(gap*10000)/10,center:source.center});
    }
    return {triangles,clearance:Math.min(limit,clearance),collisions:collisions.sort((a,b)=>a.gapMm-b.gapMm)};
  };
}

export function wheelClearance(view,pose){
  return prepareWheelSweep(view,pose)(pose.yaw);
}
