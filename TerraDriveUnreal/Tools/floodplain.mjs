// Native metres. At the edge of a biome the old field could stop abruptly
// with more than half a metre of liquid above adjacent dry ground. Extend
// only those submerged banks with a grass/mud berm. The floor and all
// trees, signs and rocks see the new grade before they are positioned.
import {SURFACE_REGIONS} from '../../TerraDrive-v1.13/dist/src/terrain.js';
import {regionDistance} from '../../TerraDrive-v1.13/dist/src/terrain-diversity.js';
import {DEEP_MUD} from './deep-mud.mjs';

const ponds=SURFACE_REGIONS.filter(r=>r.surface==='mud'||r.surface==='wetland').map(r=>({
 ...r,level:r.surface==='wetland'?3.18:DEEP_MUD.waterLevel
}));

// Distances to the actual warped shoreline on the export lattice, including
// the diagonal of the coarser one-metre ground mesh. A nearest point on an
// unwarped ellipse leaves openings in tightly curved parts of the boundary.
function bankGrid(r){
 const margin=8,x0=r.cz-r.rz-margin,y0=-r.cx-r.rx-margin;
 const rows=4*(r.rz+margin)+1,cols=4*(r.rx+margin)+1;
 const inside=new Uint8Array(rows*cols),height=new Float32Array(rows*cols).fill(-8);
 for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
  const x=x0+i*.5,y=y0+j*.5;
  inside[i*cols+j]=regionDistance(-y,x,r.cx,r.cz,r.rx,r.rz,r.warp??1)<1;
 }
 // Spread from the edge in metres. Round the crest and use a gently
 // changing 1 in 4 to 1 in 5 slope on the two sides of the low bank.
 for(let i=0;i<rows-1;i++)for(let j=0;j<cols-1;j++){
  const k=i*cols+j;
  if(inside[k]===inside[k+1]&&inside[k]===inside[k+cols]&&inside[k]===inside[k+cols+1])continue;
  const x=x0+i*.5+.25,y=y0+j*.5+.25;
  const top=r.level+.109+.018*Math.sin(.94*x+.38*y)+.011*Math.sin(1.3*y-.29*x);
  const slope=.214+.018*Math.cos(.52*x-.32*y);
  for(let a=-12;a<=13;a++)for(let b=-12;b<=13;b++){
   const d2=(a-.5)**2+(b-.5)**2;
   if(d2>144)continue;
   const target=k+a*cols+b,crest=top-slope*(Math.sqrt(.25*d2+.81)-.9);
   height[target]=Math.max(height[target],crest);
  }
 }
 return {x0,y0,cols,rows,height,inside};
}

export function stillLevel(x,y){
 for(const r of ponds){
  if(Math.abs(x-r.cz)>r.rz*1.13||Math.abs(y+r.cx)>r.rx*1.13)continue;
  if(regionDistance(-y,x,r.cx,r.cz,r.rx,r.rz,r.warp??1)<1)return r.level;
 }
 return 0;
}

export function formBank(x,y,bed){
 if(bed>3.43)return bed;
 for(const r of ponds){
  if(Math.abs(x-r.cz)>r.rz+7||Math.abs(y+r.cx)>r.rx+7)continue;
  const g=r.grid??=bankGrid(r),u=(x-g.x0)*2,v=(y-g.y0)*2;
  const i=Math.floor(u),j=Math.floor(v),k=i*g.cols+j;
  const lo=g.height[k]+(g.height[k+1]-g.height[k])*(v-j);
  const hi=g.height[k+g.cols]+(g.height[k+g.cols+1]-g.height[k+g.cols])*(v-j);
  const floor=lo+(hi-lo)*(u-i);
  if(floor<0||floor<=bed-.04)return bed;
  // Smooth maximum preserves the original terrain above the rim.
  return Math.max(bed,floor)+.01*Math.max(0,1-Math.abs(bed-floor)/.04)**2;
 }
 return bed;
}

export function waterColumn(x,y,bed){
 const level=stillLevel(x,y);
 return level?Math.max(0,level-bed):0;
}
