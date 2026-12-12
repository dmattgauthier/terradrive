// One indexed web, with a rolled lip and an open rear on each cell.
// Local U/V are metres in the bumper plane. The caller's depth function
// keeps every wall on the curved face and out of the heat exchanger.
import {T,mesh} from './body-surface.mjs';
import {roundRect} from './formed-trim.mjs';

export function radiatorGrid(g,material,name,map,{width,height,nx,ny,depth=.012,web=.0032,corner=.004}){
  const pitch=width/nx,h=height/ny;
  const mouth=roundRect(0,0,pitch-web,h-web,corner,2);
  const size=mouth.length,positions=[],uv=[],index=[];
  const top=mouth.map(([u,v],i)=>{
    const a=Math.sign(u),b=Math.sign(v);
    if(i%3===1)return [a*pitch*.5,b*h*.5];
    return (i%3===0)===(a===b)?[a*pitch*.5,v]:[u,b*h*.5];
  });
  const rolled=mouth.map(([u,v])=>[u*1.047,v*1.047]);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const centerX=(i+.5)*pitch-width*.5,centerY=(j+.5)*h-height*.5;
    const append=(loop,d)=>{
      for(const [a,b] of loop){
        const u=centerX+a,v=centerY+b;
        positions.push(...map(u,v,d));
        uv.push(u,v);
      }
    };
    const connect=(a,b)=>{
      for(let k=0;k<size;k++){
        const next=(k+1)%size;
        index.push(a+k,a+next,b+k,a+next,b+next,b+k);
      }
    };
    const start=positions.length/3;
    append(top,0);append(rolled,0);append(mouth,-.0013);append(mouth,-depth);
    for(let row=0;row<3;row++)connect(start+row*size,start+(row+1)*size);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(index);geo.computeVertexNormals();
  const object=mesh(g,geo,material);
  object.name=name;
  object.userData.openCells=nx*ny;
  return object;
}
