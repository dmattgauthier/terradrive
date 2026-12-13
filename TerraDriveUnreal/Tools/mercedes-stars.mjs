// Three-point emblem with a faceted spine on each ray. The map supplied by
// the panel controls the size, slope and curvature of the mounted assembly.
import {T,mesh} from './body-surface.mjs';
import {turned,relief,oval} from './formed-trim.mjs';

export function mercedesStar(g,metal,bowl,map,r,name){
  const place=(u,v,d)=>map(u*r,v*r,d*r);
  if(bowl)relief(g,bowl,name+'-bowl',place,oval(0,0,.978,.978,56),-.19,-.026,.045);
  turned(g,metal,name+'-ring',place,0,0,
    [[.989,-.089],[1,.006],[.989,.036],[.962,.057],[.933,.044],[.920,.017],[.924,-.076]],{n:64});
  const p=[...place(0,0,.134)],ix=[],uv=[.5,.5];
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3,w=i%2?.176:.959,x=-Math.sin(a)*w,y=Math.cos(a)*w;
    p.push(...place(x,y,i%2?.026:.051));uv.push(.5+x*.5,.5+y*.5);
    ix.push(0,i+1,(i+1)%6+1);
  }
  for(let i=0;i<6;i++){
    const k=1+i,j=1+(i+1)%6;
    const x=uv[k*2]*2-1,y=uv[k*2+1]*2-1;
    p.push(...place(x,y,-.030));uv.push(.5+x*.5,.5+y*.5);
    ix.push(k,k+6,j,j,k+6,j+6);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(ix);
  const facets=geo.toNonIndexed();facets.computeVertexNormals();geo.dispose();
  const star=mesh(g,facets,metal);
  star.name=name+'-facets';
  return star;
}
