// Independent area/volume integrals of the positive part of a triangle.
// This also catches a swapped axis, a different diagonal, ungraded water,
// uncovered pools, duplicate faces and dry shore triangles in the OBJ.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Terrain} from './native-terrain.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const bytes=fs.readFileSync(path.join(root,'Content/NativeData/terrain.bin'));
const world=JSON.parse(fs.readFileSync(path.join(root,'SourceAssets/import.json')));
const source=new Terrain();
const cell=(x,y)=>16+9*(2*(x+400)*1601+2*(y+400));
const bed=(x,y)=>bytes.readFloatLE(cell(x,y));
const depth=(x,y)=>bytes.readFloatLE(cell(x,y)+4);
const node=(x,y)=>({x,y,z:bed(x,y),depth:depth(x,y)});
const floor=(x,y)=>{
 const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
 if(u+v<=1)return (1-u-v)*bed(i,j)+u*bed(i+1,j)+v*bed(i,j+1);
 return (u+v-1)*bed(i+1,j+1)+(1-u)*bed(i,j+1)+(1-v)*bed(i+1,j);
};
function integrate([a,b,c]){
 if(c<=0)return [0,0];
 if(a>=0)return [.5,(a+b+c)/6];
 if(b<=0){
  const area=.5*c*c/((c-a)*(c-b));
  return [area,area*c/3];
 }
 const dry=.5*a*a/((a-b)*(a-c));
 return [.5-dry,(a+b+c)/6-dry*a/3];
}
let wetCount=0,maxStageError=0;
const bounds=[
 ['native_deep_mud_water','siltwater','mud',3.265,-182,-48,-93,-3,1200,2300],
 ['native_willow_ford','marshwater','wetland',3.18,72,224,-34,82,7300,9800]
];
for(let i=16;i<bytes.length;i+=9){
 const d=bytes.readFloatLE(i+4);
 assert.ok(Number.isFinite(d)&&d>=0);
 if(d===0)continue;
 ++wetCount;
 const k=(i-16)/9,x=Math.floor(k/1601)/2-400,y=(k%1601)/2-400;
 const bound=bounds.find(([,,,level,x0,x1,y0,y1])=>x>=x0&&x<=x1&&y>=y0&&y<=y1);
 assert.ok(bound,'liquid column outside mesh extents');
 // West of the graded bog, the original ground at (-172,-51) is 2.4674 m.
 // Compare deep samples against the independent continuous terrain instead
 // of truncating the water at the old 68 cm test limit.
 if(d>=.68){
  assert.ok(x>=-173&&x<=-170&&y>=-55&&y<=-48&&bound[2]==='mud');
  assert.ok(Math.abs(source.heightAt(-y,x)+d-bound[3])<.000001);
 }
 assert.equal(source.biomeAt(-y,x),bound[2]);
 maxStageError=Math.max(maxStageError,Math.abs(bed(x,y)+d-bound[3]));
}
assert.ok(wetCount>35000&&maxStageError<.000001);
assert.equal(world.basins.length,2);
const report=[];
for(const [name,role,biome,stage,x0,x1,y0,y1,lo,hi] of bounds){
 const asset=world.assets.find(a=>a.name===name);
 assert.ok(asset&&asset.slots.length===1);
 assert.equal(world.materials.find(m=>m.id===asset.slots[0]).role,role);
 const group=world.nativeDetails.find(g=>g.asset===name);
 assert.ok(group&&!group.solid&&!group.crushable&&group.instances.length===1);
 const [tx,ty,tz]=group.instances[0].p.map(v=>v/100);
 assert.equal(tz,stage);
 let area=0,volume=0,exposed=0,maximum=0,triangles=0;
 const seen=new Map();
 for(let x=x0;x<x1;x++)for(let y=y0;y<y1;y++){
  for(const [t,vs] of [[0,[node(x,y),node(x+1,y),node(x,y+1)]],
                        [1,[node(x+1,y),node(x,y+1),node(x+1,y+1)]]]){
   if(!vs.some(p=>p.depth>0))continue;
   for(const p of vs)if(!p.depth&&p.z<stage-.000001)exposed++;
   const [a,v]=integrate(vs.map(p=>stage-p.z).sort((a,b)=>a-b));
   area+=a;volume+=v;
   maximum=Math.max(maximum,...vs.map(p=>p.depth));
   seen.set([x,y,t].join(','),a);
  }
 }
 assert.ok(area>lo&&area<hi&&volume>90);
 const expectedMax=biome==='mud'?stage-source.heightAt(51,-172):.45745223;
 assert.ok(Math.abs(maximum-expectedMax)<.00001,'unexpected deepest column in '+name);
 assert.equal(exposed,0,'open sides in '+name);
 let meshArea=0,meshVolume=0;
 const positions=[null];
 for(const line of fs.readFileSync(path.join(root,'SourceAssets',name+'.obj'),'utf8').split(/\r?\n/)){
  if(line.startsWith('v ')){
   const [u,v,z]=line.slice(2).split(' ').map(Number);
   const x=tx+u*.01,y=ty-v*.01;
   const d=stage-floor(x,y);
   assert.ok(Math.abs(z)<1.e-7&&d>=-.00001,'floating water or a seam at '+[x,y]);
   positions.push({x,y,d});
  }else if(line.startsWith('f ')){
   const [a,b,c]=line.slice(2).split(' ').map(v=>positions[Number(v.split('/')[0])]);
   const projected=((b.y-a.y)*(c.x-a.x)-(c.y-a.y)*(b.x-a.x))*.5;
   assert.ok(projected>0,'water face reversed or collapsed');
   const x=(a.x+b.x+c.x)/3,y=(a.y+b.y+c.y)/3;
   const i=Math.floor(x),j=Math.floor(y),t=Number(x-i+y-j>1);
   const key=[i,j,t].join(',');
   assert.ok(seen.has(key),'water outside wet ground triangle '+key);
   seen.set(key,seen.get(key)-projected);
   meshArea+=projected;
   meshVolume+=projected*(a.d+b.d+c.d)/3;
   ++triangles;
  }
 }
 let maxCellError=0;
 for(const residual of seen.values())maxCellError=Math.max(maxCellError,Math.abs(residual));
 const meta=world.basins.find(b=>b.name===name);
 assert.equal(meta.triangles,triangles);
 assert.ok(Math.abs(meta.deepestM-maximum)<.000001);
 assert.ok(maxCellError<.000012&&Math.abs(area-meshArea)<.002&&Math.abs(volume-meshVolume)<.002);
 assert.ok(Math.abs(meta.volumeM3-volume)<.00001&&Math.abs(meta.areaM2-area)<.00001);
 report.push({biome,stage,triangles,area,volume,maximum,maxCellError,exposed});
}
console.log(JSON.stringify({wetCount,maxStageError,report,pass:true}));
