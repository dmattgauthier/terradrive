import * as T from '../../TerraDrive-v1.13/dist/vendor/three.module.js';
import {waterColumn} from './floodplain.mjs';
import {DEEP_MUD} from './deep-mud.mjs';

const basins=[
 {name:'native_deep_mud_water',role:'siltwater',x:-115,y:-48,hx:67,hy:45,level:DEEP_MUD.waterLevel,surface:2,color:'#604a35'},
 {name:'native_willow_ford',role:'marshwater',x:148,y:24,hx:76,hy:58,level:3.18,surface:3,color:'#4b6251'}
];

// Exactly the one-metre ground triangles used by ATerraWorld::BaseHeight,
// including its (x+1,y)-(x,y+1) seam. First cut against the still plane.
// Never infer a pool from a depression in an unrelated dry biome.
function sheet(basin,read){
 const {name,x:cx,y:cy,level,role,color,surface,hx,hy}=basin;
 const positions=[],uv=[],indices=[],normals=[];
 let area=0,volume=0,maxDepth=0;
 function node(x,y){
  const {bed,depth}=read(x,y);
  if(depth>0&&Math.abs(level-bed-depth)>1e-5)throw Error('Bad stage at '+[x,y]);
  return {x,y,d:level-bed,wet:depth>0};
 }
 function face(a,b,c){
  if(!a.wet&&!b.wet&&!c.wet)return;
  const vertices=[a,b,c],clip=[];
  for(let i=0;i<3;i++){
   const p=vertices[i],q=vertices[(i+1)%3];
   if(p.d>0&&!p.wet)throw Error('Open bank on '+[p.x,p.y]);
   if(p.d>0)clip.push(p);
   if((p.d>0)!==(q.d>0)){
    const t=p.d/(p.d-q.d);
    clip.push({x:p.x+t*(q.x-p.x),y:p.y+t*(q.y-p.y),d:0});
   }
  }
  for(let j=1;j+1<clip.length;j++){
   const p=clip[0],q=clip[j],r=clip[j+1];
   const size=((q.y-p.y)*(r.x-p.x)-(r.y-p.y)*(q.x-p.x))/2;
   if(size<1e-9)continue;
   area+=size;volume+=size*(p.d+q.d+r.d)/3;
   for(const v of [p,q,r]){
    positions.push(cy-v.y,0,v.x-cx);
    normals.push(0,1,0);
    uv.push(v.x-cx,v.y-cy);
    indices.push(indices.length);
    maxDepth=Math.max(maxDepth,v.d);
   }
  }
 }
 for(let x=cx-hx;x<cx+hx;++x)for(let y=cy-hy;y<cy+hy;++y){
  const a=node(x,y),b=node(x+1,y),c=node(x,y+1),d=node(x+1,y+1);
  face(a,c,b);face(b,c,d);
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setIndex(indices);
 const material=new T.MeshStandardMaterial({color,roughness:.119,metalness:0,transparent:true,opacity:.68,side:T.DoubleSide});
 material.userData.nativeRole=role;
 const placement={asset:name,solid:false,crushable:false,surface,
   instances:[{p:[cx*100,cy*100,level*100],q:[0,0,0,1],s:[1,1,1],color:[1,1,1]}]};
 const stats={name,stageM:level,areaM2:area,volumeM3:volume,deepestM:maxDepth,triangles:indices.length/3};
 return {mesh:new T.Mesh(geometry,material),placement,stats};
}

export function fillBasins(manifest,field,exportObj){
 const n=field.readUInt32LE(4),step=field.readFloatLE(8),origin=field.readFloatLE(12);
 const offset=(x,y)=>16+9*(((x-origin)/step)*n+(y-origin)/step);
 // Final grading of the perimeter road can change a column of water.
 // Leave all other bytes, including every terrain height, alone here.
 for(const b of basins){
  for(let x=b.x-b.hx;x<=b.x+b.hx;x+=step)for(let y=b.y-b.hy;y<=b.y+b.hy;y+=step){
   const k=offset(x,y);
   field.writeFloatLE(waterColumn(x,y,field.readFloatLE(k)),k+4);
  }
 }
 manifest.basins=basins.map(b=>{
  const out=sheet(b,(x,y)=>{
   const k=offset(x,y);
   return {bed:field.readFloatLE(k),depth:field.readFloatLE(k+4)};
  });
  exportObj(b.name,out.mesh);
  manifest.nativeDetails.push(out.placement);
  return out.stats;
 });
}
