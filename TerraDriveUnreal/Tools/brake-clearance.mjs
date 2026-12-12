// Clip each triangle into 1 mm axial strips. A triangle spun about the
// bearing sweeps a radial interval within each strip. Its largest radius is
// at a vertex. Its smallest is at the axis or on an edge, often between
// vertices. This catches a badly placed bridge even under a single spoke.
import {T} from './body-surface.mjs';
import {mountedOn} from './mounted-wheel.mjs';

function clip(poly,x,keepAbove){
  const result=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length];
    const yes=keepAbove?a.x>=x:a.x<=x;
    if(yes)result.push(a);
    if(yes!==(keepAbove?b.x>=x:b.x<=x))
      result.push(a.clone().lerp(b,(x-a.x)/(b.x-a.x)));
  }
  return result;
}

export function radialBounds(poly){
  let far=0,near=Infinity,positive=false,negative=false;
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],dy=b.y-a.y,dz=b.z-a.z;
    const cross=a.y*b.z-a.z*b.y;
    positive||=cross>1e-14;negative||=cross< -1e-14;
    const t=T.MathUtils.clamp(-(a.y*dy+a.z*dz)/Math.max(1e-20,dy*dy+dz*dz),0,1);
    far=Math.max(far,a.y*a.y+a.z*a.z);
    near=Math.min(near,(a.y+t*dy)**2+(a.z+t*dz)**2);
  }
  // For a degenerate polygon all edge signs can be zero without the
  // origin being inside. The nearest point then lies on a segment.
  return [positive!==negative?0:Math.sqrt(near),Math.sqrt(far)];
}

export function sweptSection(group,side,step=.001,stop=.20){
  const bins=new Map();
  group.updateMatrixWorld(true);
  group.traverseVisible(o=>{
    if(!o.isMesh||!mountedOn(o,side))return;
    const p=o.geometry.attributes.position,idx=o.geometry.index;
    const points=Array.from({length:p.count},(_,i)=>{
      const v=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
      v.x*=side;
      return v;
    });
    for(let k=0;k<(idx?.count??p.count);k+=3){
      const tri=[0,1,2].map(d=>points[idx?idx.getX(k+d):k+d]);
      const lo=Math.max(-.2,Math.min(tri[0].x,tri[1].x,tri[2].x));
      const hi=Math.min(stop,Math.max(tri[0].x,tri[1].x,tri[2].x));
      if(lo>hi)continue;
      for(let i=Math.floor(lo/step);i<=Math.floor(hi/step);i++){
        const poly=clip(clip(tri,i*step,true),Math.min(stop,(i+1)*step),false);
        if(!poly.length)continue;
        const intervals=bins.get(i)??[];
        intervals.push(radialBounds(poly));
        bins.set(i,intervals);
      }
    }
  });
  // Combine overlapping intervals without filling the gap between
  // the hat, the two outer faces of the rim, and the caliper.
  for(const [i,intervals] of bins){
    intervals.sort((a,b)=>a[0]-b[0]);
    const merged=[];
    for(const pair of intervals){
      const prev=merged.at(-1);
      if(!prev||pair[0]>prev[1]+1e-7)merged.push(pair);
      else prev[1]=Math.max(prev[1],pair[1]);
    }
    bins.set(i,merged);
  }
  return {bins,step};
}

export function clearance(a,b){
  const {bins,step}=a;
  if(step!==b.step||!bins.size||!b.bins.size)throw new Error('Incompatible brake clearance sections');
  let gap=Infinity,worst;
  const other=Array.from(b.bins);
  for(const [i,ia] of bins)for(const [j,ib] of other){
    const dx=Math.max(0,Math.abs(j-i)-1)*step;
    if(dx>=gap)continue;
    for(const [lo,hi] of ia)for(const [l,h] of ib){
      const dr=Math.max(0,l-hi,lo-h);
      const d=Math.hypot(dx,dr);
      if(d<gap){
        gap=d;
        worst={x1:i*step,x2:j*step,a:[lo,hi],b:[l,h]};
      }
    }
  }
  return {gapMm:Math.round(gap*1e5)/100,worst};
}
