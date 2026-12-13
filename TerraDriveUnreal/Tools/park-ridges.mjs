// Carry the original two overlapping massifs into the native park.
// All work beyond the 800 m field is scenery. The square foot is sampled
// from the final graded field so it shares real one-metre edge segments.
import * as T from '../../TerraDrive-v1.13/dist/vendor/three.module.js';
import {createMountainGeometry} from '../../TerraDrive-v1.13/dist/src/landscape-models.js';
import {terrainNoise as noise} from '../../TerraDrive-v1.13/dist/src/terrain.js';

const TAU=2*Math.PI;
const cap=t=>Math.max(0,Math.min(1,t));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>cap(t)**2*(3-2*cap(t));
const horizontal=400;
const perimeter=horizontal*8;

// Clockwise, starting at the centre of the north side.
export function edgePoint(i){
  const d=(i+horizontal)%perimeter;
  const u=d%(horizontal*2)-horizontal;
  switch(Math.floor(d/(2*horizontal))){
    case 0:return [u,horizontal];
    case 1:return [horizontal,-u];
    case 2:return [-u,-horizontal];
    default:return [-horizontal,u];
  }
}

function perimeterSamples(field) {
  const n=field.readUInt32LE(4);
  if(n!==1601||field.readFloatLE(8)!==.5||field.readFloatLE(12)!==-400)
    throw Error('Unexpected terrain lattice');
  const strip=Array.from({length:perimeter},(_,i)=>{
    const [x,z]=edgePoint(i);
    const y=field.readFloatLE(16+9*(2*(z+400)*n+2*(400-x)));
    return {x,y,z,angle:(Math.atan2(x,z)+TAU)%TAU};
  });
  // The original terrain contract uses source X and Z in metres.
  function _baseHeight(x,z){
    const side=Math.abs(z)>Math.abs(x);
    const arc=side?(z>0?x:1600-x):(x>0?800-z:2400+z);
    const d=(arc+perimeter)%perimeter,i=Math.floor(d);
    return mix(strip[i].y,strip[(i+1)%perimeter].y,d-i);
  }
  return {_baseHeight,strip};
}

// Monotone Hermite midpoints soften angular breaks without adding
// overshoots above the source summits or under the overlap strip.
function middle(a,b,c,d){
  const tangent=(x,y)=>x*y>0?2*x*y/(x+y):0;
  return (b+c)*.5+(tangent(b-a,c-b)-tangent(c-b,d-c))*.125;
}

function halfSamples(src){
  const {rings,segments}=src.userData,points=src.attributes.position;
  const sample=(i,j)=>points.getY(Math.min(rings,Math.max(0,i))*(segments+1)+(j+segments)%segments);
  const ring=(i,j)=>Number.isInteger(j)?sample(i,j):
    middle(sample(i,j-1.5),sample(i,j-.5),sample(i,j+.5),sample(i,j+1.5));
  return (i,j)=>Number.isInteger(i)?ring(i,j):
    middle(ring(i-1.5,j),ring(i-.5,j),ring(i+.5,j),ring(i+1.5,j));
}

const strata=new T.MeshStandardMaterial({color:0x827d78,roughness:.85});
strata.userData.nativeRole='ridge';

// Triangulate in bearing order between unequal concentric boundaries.
// The angular seam uses the same indices and the same lighting normals.
function stitch(faces,start,inner,outer,strip){
  const innerAngle=i=>i===inner?TAU:strip?strip[i].angle:i*TAU/inner;
  const next=start+inner;
  for(let i=0,j=0;i<inner||j<outer;){
    const a=start+i%inner,c=next+j%outer;
    if(j===outer||(i<inner&&innerAngle(i+1)<=(j+1)*TAU/outer)){
      ++i;faces.push(a,c,start+i%inner);
    }else{
      ++j;faces.push(a,c,next+j%outer);
    }
  }
}

export function ranges(field){
  const boundary=perimeterSamples(field);
  return [0,1].map(layer=>{
    const source=createMountainGeometry(boundary,layer);
    const height=halfSamples(source);
    const rows=source.userData.rings*2,columns=source.userData.segments*2;
    const positions=[],uv=[],faces=[];
    function point(x,y,z){
      positions.push(x,y,z);
      uv.push(x/4,z/4);
    }
    const inner=layer?columns:perimeter;
    if(!layer)for(const {x,y,z} of boundary.strip)point(x,y,z);
    for(let i=layer?0:1;i<=rows;i++){
      const t=i/rows;
      // Keep both ends of each overlap buried. Break up long panels on
      // the high slopes while retaining the original massif positions.
      const margin=smooth((t-(layer?.20:.04))/.13)*smooth((.97-t)/.21);
      for(let j=0;j<columns;j++){
        const a=j*TAU/columns,s=Math.sin(a),c=Math.cos(a);
        const edge=horizontal/Math.max(Math.abs(s),Math.abs(c));
        const r=edge+(layer?325+t*560:t*440);
        const x=s*r,z=c*r,y=height(i/2,j/2);
        const relief=margin*smooth((y-25)/120);
        const fold=1-2*Math.abs(noise(x*.060,z*.060)-.5);
        point(x,y+relief*(8*(fold-.5)+4*(noise(x*.09,z*.11)-.5)),z);
      }
      if(i===1)stitch(faces,0,inner,columns,layer?null:boundary.strip);
      if(i>=2)stitch(faces,inner+(i-2)*columns,columns,columns);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(faces);
    g.computeVertexNormals();
    g.userData={layer,rows,columns,inner};
    const mesh=new T.Mesh(g,strata);
    mesh.name=layer?'outer_massifs':'forest_ridge';
    return mesh;
  });
}

// Opaque ragged tier silhouettes beyond the playable ground. A single draw
// per habit, with varied scale and tint. Full branch geometry stays inside.
function leader(kind,random){
  const p=[],uv=[],faces=[];
  function vertex(y,r,a,u,v){
    p.push(Math.sin(a)*r,y,Math.cos(a)*r);
    uv.push(u,v);
    return p.length/3-1;
  }
  function spray(y,width,height,n,phase,drop){
    const top=vertex(y+height,0,0,.5,1);
    const inner=vertex(y+.03*height,0,0,.5,.43);
    for(let i=0;i<n;i++){
      const angle=phase+i*TAU/n;
      const reach=width*(.77+.31*random());
      const tip=vertex(y-(.4+.6*random())*drop,reach,angle,.1,0);
      const side=vertex(y+drop*.34,reach*.68,angle-TAU*.69/n,.38,.2);
      const other=vertex(y+drop*.18,reach*.76,angle+TAU*.74/n,.72,.2);
      faces.push(top,side,tip, top,tip,other, inner,tip,side, inner,other,tip);
    }
  }
  const base=kind===0?.14:kind===1?.22:.30;
  for(let i=0;i<5;i++){
    const fraction=i/4,y=mix(base,.83,fraction);
    spray(y,[.151,.123,.18][kind]*(1-.7*fraction),.28-.11*fraction,
      i>2?4:6,i*2.4,.055*(1-.8*fraction));
  }
  const root=vertex(.85,0,0,.5,1);
  for(let i=0;i<6;++i)vertex(-.10,.014,i*TAU/6,.5+Math.sin(i*TAU/6)*.2,.2*Math.cos(i*TAU/6));
  for(let i=0;i<6;++i)faces.push(root,root+1+i,root+1+(i+1)%6);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(faces);g.computeVertexNormals();
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({color:[0x405038,0x35473c,0x535735][kind],roughness:.95}));
  mesh.name='timberline_'+kind;
  return mesh;
}

export function timberline(land){
  let state=10639;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const groups=[0,1,2].map(k=>({mesh:leader(k,random),instances:[]}));
  const p=land.attributes.position,indices=land.index.array;
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),position=new T.Vector3(),n=new T.Vector3();
  const trees=new Map();
  for(let i=0;i<indices.length;i+=3){
    a.fromBufferAttribute(p,indices[i]);
    b.fromBufferAttribute(p,indices[i+1]).sub(a);
    c.fromBufferAttribute(p,indices[i+2]).sub(a);
    n.crossVectors(b,c);
    const slope=n.y/n.length();
    const rate=n.y/(2*52);
    const trials=Math.floor(rate+random());
    if(slope<.68)continue;
    for(let t=0;t<trials;t++){
      const u=Math.sqrt(random()),v=random()*u;
      position.copy(a).addScaledVector(b,u-v).addScaledVector(c,v);
      const {x,y,z}=position;
      const fringe=Math.max(Math.abs(x),Math.abs(z))-horizontal;
      if(fringe<30||fringe>300||y>134)continue;
      const grove=.65*noise(x*.014,z*.014)+.35*noise(.038*x+.017*z,.038*z-.017*x);
      const probability=smooth((grove-.32)/.31)*smooth((slope-.68)/.29)*smooth((134-y)/56);
      if(random()>probability)continue;
      // Thin neighbouring triangles too. Keep a gap between the trunks.
      const col=Math.floor(x/4),row=Math.floor(z/4),key=(i,j)=>i*1024+j;
      let free=true;
      for(let i=col-1;i<=col+1;i++)for(let j=row-1;j<=row+1;j++){
        const other=trees.get(key(i,j));
        if(other&&((other.x-x)**2+(other.z-z)**2<16||(i===col&&j===row)))free=false;
      }
      if(!free)continue;
      trees.set(key(col,row),{x,z});
      const variant=noise(x*.025,z*.034)+random()*.35;
      const {instances}=groups[variant<.55?0:variant<.82?1:2];
      const h=(9+11*random())*(1-.45*smooth((y-50)/95));
      const angle=random()*Math.PI,tone=.7+.58*random(),w=h*(.82+.39*random());
      instances.push({index:instances.length,p:[z*100,-x*100,y*100],
        q:[0,0,Math.sin(angle),Math.cos(angle)],s:[w,w,h],color:[tone,tone,Math.sqrt(tone)]});
    }
  }
  return groups;
}

export function addRanges({placements,materials},field,exportObj){
  const relief=ranges(field);
  for(const mesh of relief)placements.push({
    asset:exportObj(mesh.name,mesh),crushable:false,backdrop:true,
    instances:[{index:0,p:[0,0,0],q:[0,0,0,1],s:[1,1,1],color:[1,1,1]}]
  });
  for(const {mesh,instances} of timberline(relief[0].geometry)){
    const id=exportObj(mesh.name,mesh);
    materials.at(-1).instanceTint=true;
    placements.push({asset:id,crushable:false,backdrop:true,instances});
  }
}
