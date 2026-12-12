// Two concave-down water-depth profiles with closed-form integrals. The
// slope changes on the axes through integer grid points, so interpolation
// of the bed on the two triangles of each cell is exact before float storage.
import assert from 'node:assert/strict';
import {fillBasins} from './standing-water.mjs';

const n=513,origin=-256,field=Buffer.alloc(16+n*n*9);
field.writeUInt32LE(n,4);
field.writeFloatLE(1,8);
field.writeFloatLE(origin,12);
const ponds=[[-115,-48,3.265,3.25],[148,24,3.18,4.75]];
for(let i=0;i<n;i++)for(let j=0;j<n;j++){
 const x=origin+i,y=origin+j,k=16+(i*n+j)*9;
 let bed=8;
 for(const [cx,cy,h,r] of ponds)
  bed=Math.min(bed,h+.25*(Math.abs(x-cx)+Math.abs(y-cy)-r));
 field.writeFloatLE(bed,k);
 field[k+8]=(i+j)%253;
}
const before=Buffer.from(field);
const output={nativeDetails:[]},sheets=new Map();
fillBasins(output,field,(name,mesh)=>sheets.set(name,mesh.geometry));
assert.equal(sheets.size,2);
for(let i=0;i<n*n;++i){
 const k=16+i*9;
 assert.equal(field.readUInt32LE(k),before.readUInt32LE(k));
 assert.equal(field[k+8],before[k+8]);
}
for(const [cx,cy,h,r] of ponds){
 const pool=output.basins.find(b=>b.stageM===h);
 const placement=output.nativeDetails.find(b=>b.asset===pool.name);
 assert.equal(placement.solid,false);
 assert.deepEqual(placement.instances[0].p,[100*cx,100*cy,100*h]);
 const area=2*r*r,volume=area*r/12;
 const {index,attributes:{position:p}}=sheets.get(pool.name);
 let actual=0;
 for(let i=0;i<index.count;i+=3){
  const [a,b,c]=[0,1,2].map(k=>index.getX(i+k));
  const part=((p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a))-
    (p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a)))/2;
  assert.ok(part>0,'upward winding');
  actual+=part;
 }
 assert.ok(Math.abs(pool.areaM2-area)<.00005&&Math.abs(actual-area)<.00005);
 assert.ok(Math.abs(pool.volumeM3-volume)<.00002);
 console.log({name:pool.name,area,actual,volume,integral:pool.volumeM3});
}
