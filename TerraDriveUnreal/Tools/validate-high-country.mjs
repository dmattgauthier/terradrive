// Run from TerraDriveUnreal after generating the native field and transition
// masks. Check the actual triangle indices, orientation, normals and coverage.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from '../../TerraDrive-v1.13/dist/vendor/three.module.js';
import {OffroadWorld} from '../../TerraDrive-v1.13/dist/src/world.js';
import {Terrain} from './native-terrain.mjs';
import {skySet,sunDirection} from './park-skies.mjs';

const sky=skySet();
const {pitch,yaw}=sunDirection();
assert.ok(Math.abs(pitch-47.885)<.035);
const azimuth=(yaw-168.257+360)%360;
assert.ok(Math.abs(azimuth-136)<.035);
console.log({sources:sky.map(s=>s.file),azimuth,pitch});
import {restock,conifer} from './high-country.mjs';
import {signFaces} from './park-signs.mjs';
import {bunchGrass} from './bunch-grass.mjs';
import {edgePoint,ranges,timberline} from './park-ridges.mjs';

const v=()=>new T.Vector3();
const vertex=(g,i)=>v().fromBufferAttribute(g.attributes.position,i);
function surface(g,up=false){
  const {position:p,uv,normal:n}=g.attributes;
  assert.equal(n.count,p.count);assert.equal(uv.count,p.count);
  for(let i=0;i<p.count;i++){
    assert.ok(Math.abs(v().fromBufferAttribute(n,i).length()-1)<.0001,'finite unit normal');
  }
  const a=v(),b=v(),c=v();
  const [u,k,l]=[0,1,2].map(()=>new T.Vector2());
  const count=g.index?.count??p.count;
  assert.equal(count%3,0);
  let min=Infinity;
  for(let i=0;i<count;i+=3){
    const ia=g.index?.getX(i)??i,ib=g.index?.getX(i+1)??(i+1),ic=g.index?.getX(i+2)??(i+2);
    a.fromBufferAttribute(p,ia);b.fromBufferAttribute(p,ib);c.fromBufferAttribute(p,ic);
    const area=b.sub(a).cross(c.sub(a));
    min=Math.min(min,.5*(up?area.y:area.length()));
    u.fromBufferAttribute(uv,ia);k.fromBufferAttribute(uv,ib);l.fromBufferAttribute(uv,ic);
    assert.ok(Math.abs(k.sub(u).cross(l.sub(u)))>1e-13,'texture chart area at '+i);
  }
  assert.ok(min>1e-11,'noncollapsed triangles');
  return {triangles:count/3,min};
}

globalThis.document={createElement(){return {getContext:()=>({fillRect(){},fillText(){},
  createRadialGradient:()=>({addColorStop(){}}),createLinearGradient:()=>({addColorStop(){}})})}}};
const terrain=new Terrain();
const world=Object.assign(Object.create(OffroadWorld.prototype),{
  terrain,scene:new T.Scene(),_textureLoader:{load(){return new T.Texture();}}
});
terrain.obstacles=[];
world._createVegetation();
world._createLandmarks();
const signs=signFaces(world);
assert.equal(signs.length,terrain.zones.length+1);
let lettering=0;
for(const board of signs){
  const {geometry:g}=board;
  lettering+=surface(g).triangles;
  assert.equal(g.groups.length,5);
  g.computeBoundingBox();
  const {min,max}=g.boundingBox;
  const anchor=world.signRecords.find(s=>s.group===board.parent).obstacles[0].obstacle;
  const {halfExtents:h}=anchor;
  assert.ok(max.x<h.x&&min.x> -h.x&&max.y<h.y&&min.y> -h.y);
  assert.ok(min.z>0&&max.z<.018&&board.position.z===-h.z);
  assert.ok(board.rotation.y===Math.PI);
}
const planted=world.treeRecords.filter(t=>t.species==='pine');
const old=new Set(planted.map(t=>t.meshes.trunks));
const matrix=()=>new T.Matrix4();
function parts(t){
  return ['trunks','branches','foliage'].map(k=>{
    const m=matrix();
    t.meshes[k].getMatrixAt(t.meshes.index,m);
    return m.elements;
  });
}
const before=planted.map(parts),groves=restock(world);
assert.deepEqual(planted.map(parts),before,'breakable trees keep the original part transforms');
assert.ok([...old].every(b=>!world.scene.children.includes(b)));
assert.ok(groves.every(count=>count>12));
let joints=0;
for(let i=0;i<4;++i){
  const {branches,foliage,anchors}=conifer(i);
  assert.ok(surface(branches).triangles>500&&surface(foliage).triangles>900);
  for(const {joint,path,segment} of anchors){
    const a=path[segment],b=path[segment+1];
    const line=new T.Line3(a,b);
    assert.ok(line.closestPointToPoint(joint,true,v()).distanceTo(joint)<1e-5);
    joints++;
  }
}
for(let i=0;i<3;++i){
  const g=bunchGrass(i).geometry;
  assert.ok(surface(g).triangles>30);
  assert.ok(g.boundingBox.min.y<=0&&g.boundingBox.max.y>.14&&g.boundingBox.max.y<.85);
}
console.log({groves,joints,signs:signs.length,lettering});

// A triangle mesh can look plausible while containing a radial slit or a
// folded triangle. Every directed edge must cancel its neighbour, except
// for the ordered inner and outer boundaries.
const field=fs.readFileSync('Content/NativeData/terrain.bin');
const blend=fs.readFileSync('Content/NativeData/terrain-blend.bin');
const [near,far]=ranges(field).map(mesh=>mesh.geometry);
const {columns,rows,inner}=near.userData;
assert.equal(inner,3200);
for(let i=0;i<inner;i++){
  const p=vertex(near,i),[x,z]=edgePoint(i);
  assert.equal(p.x,x);assert.equal(p.z,z);
  const offset=2*(z+400)*1601+2*(400-x);
  assert.equal(p.y,field.readFloatLE(16+9*offset));
  assert.equal(blend[16+7*offset+6],0,'no additional native snow drift on the boundary');
}
let projected=Infinity,facets=0;
for(const g of [near,far]){
  const {triangles,min}=surface(g,true),idx=g.index.array,count=g.attributes.position.count;
  facets+=triangles;
  projected=Math.min(projected,min);
  const open=new Map();
  function side(a,b){
    const key=a*count+b;
    if(open.delete(b*count+a))return;
    assert.ok(!open.has(key),'duplicated directed edge');
    open.set(key,true);
  }
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2];
    side(a,b);side(b,c);side(c,a);
  }
  const ring=g.userData.inner;
  assert.equal(open.size,ring+columns);
  for(let i=0;i<ring;i++)side(i,(i+1)%ring);
  const start=count-columns;
  for(let i=0;i<columns;i++)side(start+(i+1)%columns,start+i);
  assert.equal(open.size,0,'open ridge seam');
  // Each face lies within one side of the enclosing square. Merely
  // checking the vertices misses triangles across the square corners.
  const points=g.attributes.position;
  for(let i=0;i<idx.length;i+=3){
    const face=[idx[i],idx[i+1],idx[i+2]];
    assert.ok([k=>points.getX(k),k=>-points.getX(k),k=>points.getZ(k),k=>-points.getZ(k)].some(d=>face.every(k=>d(k)>=400)));
  }
}

function elevation(g,row,j){
  const zero=g.userData.inner-columns+j;
  const p=g.attributes.position,a=Math.floor(row),t=row-a;
  return p.getY(zero+a*columns)*(1-t)+p.getY(zero+Math.ceil(row)*columns)*t;
}
let buried=Infinity,summit=-Infinity;
for(let j=0;j<columns;j++){
  buried=Math.min(buried,elevation(near,325/440*rows,j)-elevation(far,0,j),
    elevation(far,115/560*rows,j)-elevation(near,rows,j));
  for(let r=0;r<=rows;r++)summit=Math.max(summit,elevation(far,r,j));
}
assert.ok(buried>1&&summit>250);
let total=0;
for(const {mesh,instances} of timberline(near)){
  assert.ok(surface(mesh.geometry).triangles<175);
  assert.ok(instances.length>250);
  for(const item of instances){
    const [x,y]=item.p;
    assert.ok(Math.max(Math.abs(x),Math.abs(y))>=43000);
  }
  total+=instances.length;
}
console.log({facets,projected,buried,summit,trees:total});
