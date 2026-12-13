// Compare the post-bend inside edges with the exterior skin on both
// sides of the van. A front-facing ray misses a protruding, inward-facing
// open seam. Project every seam vertex and long edge into the actual
// triangulated outer sheet instead, including the recessed panel returns.
import {T} from './body-surface.mjs';

export function checkCargoShell(view,check){
  const {body,materials:m}=view;
  const toLocal=body.matrixWorld.clone().invert();
  const at=(y,z)=>[Math.floor(20*y),Math.floor(20*z)];
  for(const s of [-1,1]){
    const grid=new Map(),trim=[];
    const group=/^w906-(inner-cargo-frame|cargo-card|lower-card|roof-rail)-edge$/;
    body.traverse(o=>{
      if(!o.isMesh||o.material!==m.paint&&!group.test(o.name))return;
      const matrix=toLocal.clone().multiply(o.matrixWorld),g=o.geometry;
      const point=i=>new T.Vector3().fromBufferAttribute(g.attributes.position,i).applyMatrix4(matrix);
      if(group.test(o.name)){
        if(s*point(0).x>0)trim.push({name:o.name,g,point});
        return;
      }
      const count=g.index?.count??g.attributes.position.count;
      for(let i=0;i<count;i+=3){
        const a=point(g.index?g.index.getX(i):i);
        if(s*a.x<.65||a.z>-.52||a.y<.39||a.y>2.5)continue;
        const b=point(g.index?g.index.getX(i+1):i+1);
        const c=point(g.index?g.index.getX(i+2):i+2);
        const [y0,z0]=at(Math.min(a.y,b.y,c.y),Math.min(a.z,b.z,c.z));
        const [y1,z1]=at(Math.max(a.y,b.y,c.y),Math.max(a.z,b.z,c.z));
        const tri=[a,b,c];
        for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++){
          const key=y*256+z;
          if(!grid.has(key))grid.set(key,[]);
          grid.get(key).push(tri);
        }
      }
    });
    check('three cards, three inner frames and two rails '+s,trim.length===8,{names:trim.map(x=>x.name)});
    const ray=new T.Ray(new T.Vector3(),new T.Vector3(-s,0,0)),hit=new T.Vector3();
    for(const {name,g,point} of trim){
      let min=Infinity,outside=0,total=0,where;
      const test=p=>{
        const [y,z]=at(p.y,p.z);
        let limit=-Infinity;
        ray.origin.set(2*s,p.y,p.z);
        for(const [a,b,c] of grid.get(y*256+z)??[]){
          if(ray.intersectTriangle(a,b,c,false,hit))limit=Math.max(limit,s*hit.x);
        }
        total++;
        if(!Number.isFinite(limit)){outside++;return;}
        if(limit-s*p.x<min){min=limit-s*p.x;where=p.toArray();}
      };
      // Forming the ends can split a quad. Walk the post-bend index
      // buffer rather than assuming a particular ring order.
      const count=g.index?.count??g.attributes.position.count;
      const get=i=>point(g.index?g.index.getX(i):i);
      for(let i=0;i<count;i+=3){
        const tri=[get(i),get(i+1),get(i+2)];
        for(let k=0;k<3;k++){
          const a=tri[k],b=tri[(k+1)%3];
          const steps=Math.max(1,Math.ceil(a.distanceTo(b)/.012));
          for(let j=0;j<steps;j++)test(a.clone().lerp(b,j/steps));
        }
      }
      check('outer sheet covers '+name+' on side '+s,total>20&&!outside&&min>.002,
        {total,outside,minMm:min*1000,where});
    }
  }
}
