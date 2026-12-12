// Cabin fittings have no printed UVs. Flat faces use two triangles.
// Join a shared spherical octant at each corner with cylindrical edges
// and analytic normals. This keeps short radii smooth on the switches.
import {T,mesh} from './body-surface.mjs';

export function box(g,m,p,dimensions,radius=0){
  if(!radius)return mesh(g,new T.BoxGeometry(...dimensions),m,p);
  const r=Math.min(radius,...dimensions.map(size=>size*.24));
  const half=dimensions.map(size=>size*.5-r),k=r<=.0018?1:r<=.006?2:r<=.013?3:r<=.023?4:6;
  const pos=[],norm=[],indices=[],uv=[],corners=[];
  function tri(a,b,c){
    const v=i=>new T.Vector3().fromArray(pos,i*3);
    const ab=v(b).sub(v(a)),ac=v(c).sub(v(a));
    if(ab.cross(ac).dot(new T.Vector3().fromArray(norm,a*3))<0)indices.push(a,c,b);
    else indices.push(a,b,c);
  }
  function quad(a,b,c,d){
    tri(a,b,c);tri(a,c,d);
  }
  const arc=Array.from({length:k+1},(_,i)=>Math.sin(Math.PI*i/(2*k)));
  for(let oct=0;oct<8;oct++){
    const sign=[1,2,4].map(bit=>oct&bit?1:-1),rows=[];
    for(let i=0;i<=k;i++){
      const row=[];
      for(let j=0;j<=k-i;j++){
        const normal=new T.Vector3(sign[0]*arc[i],sign[1]*arc[j],sign[2]*arc[k-i-j]).normalize();
        const point=half.map((d,a)=>d*sign[a]+r*normal.getComponent(a));
        row.push(pos.length/3);
        pos.push(...point);norm.push(...normal.toArray());
        uv.push(.5+point[0]/dimensions[0],.5+point[1]/dimensions[1]);
      }
      rows.push(row);
    }
    for(let i=0;i<k;i++)for(let j=0;j<k-i;j++){
      tri(rows[i][j],rows[i][j+1],rows[i+1][j]);
      if(j+i+1<k)tri(rows[i][j+1],rows[i+1][j],rows[i+1][j+1]);
    }
    corners.push(rows);
  }
  for(let axis=0;axis<3;axis++){
    const bit=1<<axis,u=1<<((axis+1)%3),v=1<<((axis+2)%3);
    const arcId=(oct,j)=>axis===0?corners[oct][0][j]:axis===1?corners[oct][j][0]:corners[oct][j][k-j];
    for(const s of [0,bit]){
      const tip=oct=>corners[oct][axis===0?k:0][axis===1?k:0];
      quad(tip(s),tip(s|u),tip(s|u|v),tip(s|v));
    }
    for(const s of [0,u,v,u|v])for(let j=0;j<k;j++)
      quad(arcId(s,j),arcId(s|bit,j),arcId(s|bit,j+1),arcId(s,j+1));
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  return mesh(g,geo,m,p);
}

export function roundedBox(g,m,x,y,z,w,h,d,r=.025){
  return box(g,m,[x,y,z],[w,h,d],r);
}
