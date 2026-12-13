// Roads and access markers are original native geometry. Keep each sign on
// the existing post anchors so its support box, location and orientation agree.
import * as T from '../../TerraDrive-v1.13/dist/vendor/three.module.js';
import {profiles} from './casting.mjs';

const invert=profile=>({outer:profile.outer.map(([x,y])=>[.96-x,1-y]),
  holes:profile.holes?.map(loop=>loop.map(([x,y])=>[.96-x,1-y]))});
const letters={...profiles,
  '1':{outer:[[.05,.73],[.37,1],[.59,1],[.59,.18],[.87,.18],[.87,0],[.08,0],[.08,.18],[.36,.18],[.36,.75],[.05,.52]]},
  '7':{outer:[[0,1],[.95,1],[.95,.79],[.48,0],[.18,0],[.68,.79],[0,.79]]},
  '9':invert(profiles[6])
};
const captions={
  trail:'HARDPACK   /   OPEN TRAIL',asphalt:'ACCELERATION   /   BRAKING',
  rock:'LEDGES   /   ARTICULATION',mud:'SOFT SOIL   /   DEEP RUTS',
  wetland:'SHALLOW WATER   /   MARSH',sand:'LOOSE SAND   /   DUNES',
  challenge:'LOOP   /   JUMPS   /   RAMPS',snow:'POWDER   /   PACKED SNOW',
  station:'TEST GARAGE   /   PINE RIDGE'
};
const fills={enamel:0x154638,border:0xedeadd,amber:0xf5c264,cast:0x808682,shadow:0x262f30};
const finish=Object.entries(fills).map(([id,color])=>
  new T.MeshStandardMaterial({color,metalness:id==='cast'?.82:.08,roughness:id==='cast'?.34:.49}));

function plate(name,caption,number,scale){
  const layers=finish.map(()=>[]);
  const [enamel,white,yellow,metal,black]=layers;
  function face(layer,path,depth,holes=[]){
    const points=[path,...holes].map(p=>p.map(([x,y])=>new T.Vector2(x,y)));
    const all=points.flat();
    for(const [a,b,c] of T.ShapeUtils.triangulateShape(points[0],points.slice(1))){
      for(const idx of [a,b,c])layer.push(all[idx].x*scale,all[idx].y*scale,depth);
    }
  }
  function rounded(w,h,r){
    const pts=[];
    for(const [j,sx,sy] of [[0,1,1],[1,-1,1],[2,-1,-1],[3,1,-1]]){
      for(let k=0;k<=5;k++){
        const a=Math.PI*.5*(j+k/5);
        pts.push([sx*(w*.5-r)+r*Math.cos(a),sy*(h*.5-r)+r*Math.sin(a)]);
      }
    }
    return pts;
  }
  // Reflective vinyl on the folded aluminum face. The light keyline
  // and the large numerals leave room for the actual mounting screws.
  face(enamel,rounded(3.60,1.20,.071),.003);
  face(white,rounded(3.546,1.146,.071),.006,[rounded(3.508,1.108,.052)]);
  const panel=(x,y,w,h,r)=>rounded(w,h,r).map(([a,b])=>[x+a,y+b]);
  face(yellow,panel(-1.398,0,.525,.816,.064),.006);
  face(enamel,[[-1.614,.08],[-1.482,.272],[-1.416,.186],[-1.336,.322],[-1.18,.08]],.010);
  face(white,[[-1.370,.255],[-1.336,.322],[-1.288,.253],[-1.318,.26],[-1.334,.241]],.012);
  const label=(str,layer,start,mid,width,h,depth)=>{
    const chars=[...str].map(k=>({k,w:k==='I'?.34:k===' '?.39:k==='/'?.44:.96}));
    const step=Math.min(h*.80,width/(chars.reduce((sum,c)=>sum+c.w,0)+.18*(chars.length-1)));
    let offset=start;
    for(const {k,w} of chars){
      const p=k==='/'?{outer:[[.15,0],[.49,1],[.81,1],[.47,0]]}:letters[k];
      if(p===undefined)throw Error('Missing sign glyph '+k+' in '+str);
      if(p){
        const pos=([x,y])=>[offset+(x-.48+w*.5)*step,mid+(y-.5)*h];
        face(layer,p.outer.map(pos),depth,(p.holes||[]).map(loop=>loop.map(pos)));
      }
      offset+=step*(w+.18);
    }
  };
  label(String(number).padStart(2,'0'),enamel,-1.604,-.176,.42,.267,.010);
  label('TERRA DRIVE',yellow,-1.017,.36,1.16,.109,.007);
  face(yellow,panel(.896,.357,1.376,.009,.004),.007);
  label(name.toUpperCase(),white,-1.028,.030,2.616,.295,.009);
  label(caption,white,-1.019,-.323,2.619,.133,.008);
  for(const x of [-1.29,1.29])for(const y of [-.478,.478]){
    const rim=(r,n=16)=>Array.from({length:n},(_,i)=>[
      x+Math.cos(i*Math.PI*2/n)*r,y+Math.sin(i*Math.PI*2/n)*r]);
    face(black,rim(.023),.008);
    face(metal,rim(.019),.010);
    const base=rim(.013,6),cap=rim(.011,6);
    for(let i=0;i<6;i++){
      const q=(i+1)%6;
      for(const k of [i,q,6+q,i,6+q,6+i]){
        const [u,v]=k<6?base[k]:cap[k-6];
        metal.push(u*scale,v*scale,k<6?.010:.017);
      }
    }
    face(metal,cap,.017);
  }
  const geometry=new T.BufferGeometry(),positions=[];
  for(const [i,layer] of layers.entries()){
    geometry.addGroup(positions.length/3,layer.length/3,i);
    positions.push(...layer);
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const uv=[];
  // Planar mapping across the enamel and vinyl, separate charts on the
  // edges of the six-sided fasteners.
  for(let i=0;i<positions.length;i+=9){
    if(positions[i+2]===positions[i+5]&&positions[i+5]===positions[i+8]){
      for(const k of [0,3,6])uv.push(.5+positions[i+k]/(3.6*scale),.5+positions[i+k+1]/(1.2*scale));
    }else uv.push(0,0,1,0,1,1);
  }
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.computeVertexNormals();
  return geometry;
}

export function signFaces(world){
  const boards=[];
  for(const record of world.signRecords){
    const number=Number(record.id.slice('sign-'.length));
    const zone=number?world.terrain.zones[number-1]:{id:'station',name:'Field Station'};
    const sign=record.group.children.find(o=>o.material===record.material);
    if(!sign||!zone||!captions[zone.id])throw Error('No native artwork for '+record.id);
    const scale=sign.geometry.parameters.width/3.6;
    sign.geometry=plate(zone.name,captions[zone.id],number,scale);
    sign.name='wayfinding-'+zone.id;
    sign.material=finish;
    sign.position.z=-.075;
    boards.push(sign);
  }
  return boards;
}
