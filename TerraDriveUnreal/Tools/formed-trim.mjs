// Small stamped features, in metres. A section is a counterclockwise loop
// viewed from outside. Its coordinates can be mapped onto a curved panel.
import {T,mesh,mappedPolygon} from './body-surface.mjs';

export function roundRect(x,y,w,h,r,steps=4){
  const a=w*.5-r,b=h*.5-r;
  if(a<=0||b<=0||r<=0)throw new RangeError('Fillet exceeds trim outline');
  const points=[];
  for(let i=0;i<4;i++)for(let j=0;j<=steps;j++){
    const t=(i+j/steps)*Math.PI/2;
    points.push([x+(i===0||i===3?a:-a)+Math.cos(t)*r,
                 y+(i<2?b:-b)+Math.sin(t)*r]);
  }
  return points;
}

// A straight running-board extrusion only needs one long span. Keep the
// rounded section, both radiused ends and the original overall dimensions.
export function stepRib(g,m,name,[x,y,z],[width,height,length],radius){
  const r=Math.min(radius,width*.24,height*.24),half=length*.5;
  const sections=[];
  for(const sign of [-1,1]){
    const end=[];
    for(let i=0;i<=4;i++){
      const a=Math.PI*i/8,edge=r*Math.max(.04,Math.cos(a));
      const inset=r-edge,d=z+sign*(half-r+r*Math.sin(a));
      const loop=roundRect(x,y,width-2*inset,height-2*inset,edge);
      end.push(loop.map(([u,v])=>[u,v,d]));
      if(i===4)mappedPolygon(g,m,loop,(u,v)=>[u,v,d],[],sign<0,1).name=name+'-cap';
    }
    sections.push(...(sign<0?end.reverse():end));
  }
  return loft(g,m,name,sections);
}

export function oval(x,y,a,b=a,n=48){
  return Array.from({length:n},(_,i)=>[x+a*Math.cos(i*2*Math.PI/n),y+b*Math.sin(i*2*Math.PI/n)]);
}

export function scaleLoop(loop,x,y,s,t=s){
  return loop.map(([u,v])=>[x+(u-x)*s,y+(v-y)*t]);
}

// UV-seamed loft. Unlike an extruded decal the reveal can flare, turn back
// and meet the body. Equal ring sizes keep every quad paired across bends.
export function loft(g,m,name,sections,flip=false){
  const n=sections[0].length,vertices=[],uv=[],ix=[];
  for(const [j,ring] of sections.entries()){
    if(n!==ring.length)throw new RangeError(name+' has mismatched contours');
    let length=0;
    for(let i=0;i<=n;i++){
      const p=ring[i%n];
      if(i)length+=Math.hypot(...p.map((q,d)=>q-ring[i-1][d]));
      vertices.push(...p);uv.push(length,j/(sections.length-1));
      if(i<n&&j>0){
        const c=j*(n+1)+i,a=c-n-1,b=a+1,d=c+1;
        ix.push(...(flip?[a,c,b,b,c,d]:[a,b,c,b,d,c]));
      }
    }
    for(let i=0;i<=n;i++)uv[(j*(n+1)+i)*2]/=length;
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(ix);geometry.computeVertexNormals();
  const normals=geometry.attributes.normal;
  for(let j=0;j<sections.length;j++){
    const i=j*(n+1);
    const normal=new T.Vector3().fromBufferAttribute(normals,i)
      .add(new T.Vector3().fromBufferAttribute(normals,i+n)).normalize();
    for(const k of [i,i+n])normals.setXYZ(k,...normal.toArray());
  }
  const item=mesh(g,geometry,m);
  item.name=name;item.castShadow=item.receiveShadow=true;
  return item;
}

export const faceAt=z=>(x,y,d=0)=>[x,y,z+d];

// A round or elliptical turned profile. Use separate profiles at sharp
// material boundaries to avoid smoothing a chromed rim into a reflector.
export function turned(g,m,name,map,x,y,rings,{flip=false,n=48,aspect=1}={}){
  return loft(g,m,name,rings.map(([r,d])=>oval(x,y,r,r*aspect,n).map(([a,b])=>map(a,b,d))),flip);
}

// A thin, fully faced relief with a rounded shoulder and a recessed foot.
// Use only convex profiles. The face fan has the same UV scale as its rim.
export function relief(g,m,name,map,outline,base,high,bevel=.06,flip=false){
  const center=outline.reduce(([x,y],[u,v])=>[x+u/outline.length,y+v/outline.length],[0,0]);
  const loop=(k,d)=>scaleLoop(outline,...center,k).map(([x,y])=>map(x,y,d));
  const front=scaleLoop(outline,...center,1-bevel);
  const depth=Math.min(.004,(high-base)*.45);
  loft(g,m,name+'-edge',[loop(1,base),loop(1,high-depth),
    loop(1-bevel*.28,high-depth*.26),loop(1-bevel,high)],flip);
  const points=[center,...front],ix=[],geom=new T.BufferGeometry();
  for(let i=0;i<front.length;i++){
    const j=(i+1)%front.length;
    ix.push(...(flip?[0,j+1,i+1]:[0,i+1,j+1]));
  }
  geom.setAttribute('position',new T.Float32BufferAttribute(points.flatMap(([x,y])=>map(x,y,high)),3));
  geom.setAttribute('uv',new T.Float32BufferAttribute(points.flat(),2));
  geom.setIndex(ix);geom.computeVertexNormals();
  const item=mesh(g,geom,m);
  item.name=name;item.castShadow=item.receiveShadow=true;
  return item;
}
