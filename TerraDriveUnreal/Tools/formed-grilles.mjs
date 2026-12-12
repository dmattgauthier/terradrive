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

// Expanded metal behind a convex opening. Each strand is clipped to the
// actual surround. Two banks of wire meet at their crossing, with the inner
// bank set behind the first one so highlights break at each diamond.
export function diamondMesh(g,m,name,map,outline,pitch=.024,wire=.0024,slope=.79){
  const points=[],index=[],uv=[],ranges=[];
  const radius=wire*.5;
  for(const sign of [-1,1]){
    const a=sign*slope,factor=Math.sqrt(1+a*a);
    const offsets=outline.map(([x,y])=>y-a*x);
    const row=pitch*slope,bank=[];
    for(let j=Math.ceil(Math.min(...offsets)/row);j*row<Math.max(...offsets);j++){
      const level=j*row,intersections=[];
      for(let i=0;i<outline.length;i++){
        const k=(i+1)%outline.length,p=offsets[i],q=offsets[k];
        if((p>level)===(q>level))continue;
        intersections.push(outline[i][0]+(outline[k][0]-outline[i][0])*(level-p)/(q-p));
      }
      if(intersections.length!==2)continue;
      const low=Math.min(...intersections),high=Math.max(...intersections);
      if(high-low<wire)continue;
      bank.push({low,high,j});
      const segments=Math.max(1,Math.ceil((high-low)/.075));
      for(let i=0;i<=segments;i++){
        const x=low+(high-low)*i/segments;
        for(let k=0;k<6;k++){
          const b=k*Math.PI/3,t=Math.cos(b)*radius/factor;
          const v=points.length/3,next=k===5?v-5:v+1;
          points.push(...map(x-a*t,level+a*x+t,radius*(Math.sin(b)+.91*sign)));
          uv.push(x,k/6);
          if(i)index.push(v-6,next-6,v,next-6,next,v);
        }
      }
    }
    ranges.push(bank);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(index);geo.computeVertexNormals();
  const screen=mesh(g,geo,m);
  screen.name=name;
  let cells=0;
  for(const a of ranges[0])for(const b of ranges[1]){
    const x=(a.j-b.j)*pitch*.5;
    // Count cells spanning adjacent strands in both directions.
    if(x>Math.max(a.low,b.low)+pitch*.5&&x<Math.min(a.high,b.high)-pitch*.5)cells++;
  }
  screen.userData.openCells=cells;
  return screen;
}
