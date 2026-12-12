// Run after export. The independent check uses projections into the
// ray's perpendicular plane and barycentric triangle coordinates, not
// transverse cuts. All reads use the same centimetre OBJ as the importer.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {sampleCrown,breadth,period,span,rows} from './soil-imprint.mjs';

const dir=fileURLToPath(new URL('../SourceAssets/',import.meta.url));
const data=JSON.parse(fs.readFileSync(path.join(dir,'import.json'),'utf8'));
const {file,sha256,surfaces}=data.printAtlas;
const digest=b=>createHash('sha256').update(b).digest('hex');
assert.equal(file,'TireContact.tga');
const bytes=fs.readFileSync(path.join(dir,file));
assert.equal(digest(bytes),sha256);
assert.deepEqual([bytes[2],bytes.readUInt16LE(12),bytes.readUInt16LE(14),bytes[16],bytes[17]],
    [2,period,rows*breadth,24,32]);
assert.equal(bytes.length,18+period*rows*breadth*3);
assert.equal(data.vehicles.length,12);
assert.equal(data.assets.filter(a=>a.name==='track_shoe').length,1);
let checks=0,rays=0,worst=0;
for(const model of data.vehicles){
  const rear=model.asset+'_rear_tire',front=model.asset+'_tire';
  const staggered=data.assets.some(a=>a.name===rear);
  assert.equal(surfaces[model.treadRow-1]?.asset,front);
  assert.equal(surfaces[model.rearTreadRow-1]?.asset,staggered?rear:front);
  assert.equal(surfaces[model.rearTreadRow-1].width,staggered?model.rearTireWidth:model.tireWidth);
  checks+=3;
}

function radialQueries(obj){
  const pts=[[0,0,0]],tri=[];
  for(const l of obj.split('\n')){
    if(l.startsWith('v ')){
      const [,x,y,z]=l.split(/\s+/);
      pts.push([x*.01,-y*.01,z*.01]);
    }else if(l.startsWith('f ')){
      const [a,b,c]=l.trim().split(/\s+/).slice(1).map(v=>pts[parseInt(v,10)]);
      tri.push({a,b,c,lo:Math.min(a[1],b[1],c[1]),hi:Math.max(a[1],b[1],c[1])});
    }
  }
  return (j,width)=>{
    const lateral=width*span*((j+.5)/breadth-.5);
    const band=tri.filter(t=>t.lo<=lateral&&t.hi>=lateral);
    return i=>{
      const angle=2*Math.PI*(i+.5)/period;
      const sx=Math.cos(angle),sz=Math.sin(angle);
      const t=p=>p[0]*sx+p[2]*sz,r=p=>p[0]*sz-p[2]*sx;
      let best=0;
      for(const {a,b,c} of band){
        const ax=t(a),dx=t(b)-ax,dy=b[1]-a[1],ex=t(c)-ax,ey=c[1]-a[1];
        const det=dx*ey-ex*dy;
        if(Math.abs(det)<1e-14)continue;
        const u=(-ax*ey-(lateral-a[1])*ex)/det,v=((lateral-a[1])*dx+ax*dy)/det;
        if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)
          best=Math.max(best,r(a)*(1-u-v)+r(b)*u+r(c)*v);
      }
      return best;
    };
  };
}

const unique=new Set();
for(const [index,s] of surfaces.entries()){
  assert.equal(s.row,index+1);
  assert.ok(s.row>=1&&s.row<rows);
  const base=18+(s.row-1)*period*breadth*3;
  unique.add(digest(bytes.subarray(base,base+period*breadth*3)));
  const obj=fs.readFileSync(path.join(dir,s.asset+'.obj'),'utf8');
  assert.equal(digest(obj),s.source);
  assert.equal(data.assets.find(a=>a.name===s.asset).sha256,s.source);
  const ray=radialQueries(obj),height=sampleCrown(obj,s.width,s.radius);
  let local=0,observed=0,blocks=0,grooves=0,edges=0;
  for(const j of [24,34,42,51,57,63,66,74,83,95,103]){
    const test=ray(j,s.width);
    for(let k=0;k<64;k++){
      const i=k===0?0:k===63?period-1:(37*k+117*j)%period;
      const h=test(i),id=period*j+i;
      const error=Math.abs(h-height[id]);
      local=Math.max(local,error);
      assert.ok(h>=s.radius*.71&&error<.00001,s.asset+' ray '+i+','+j+' misses by '+error);
      rays++;
    }
    for(let i=0;i<period;i++){
      const o=base+(period*j+i)*3;
      if(bytes[o+2]>192)blocks++;
      if(bytes[o+2]<64)grooves++;
      if(Math.abs(bytes[o+1]-127.5)>4)edges++;
      observed++;
    }
  }
  assert.ok(blocks>observed*.08&&grooves>observed*.012&&edges>period*.02,
    s.asset+' lost raised blocks, channels or slopes '+[blocks,grooves,edges]);
  assert.ok(s.holes<=s.tested*.005);
  checks+=6;
  worst=Math.max(worst,local);
  console.log(JSON.stringify({asset:s.asset,reliefMM:s.relief*1000,worstMM:local*1000,
    blocks:blocks/observed,grooves:grooves/observed,edges}));
}
assert.ok(unique.size>=5,'distinct tread impressions');
console.log(JSON.stringify({pass:true,models:data.vehicles.length,tires:surfaces.length,
  unique:unique.size,checks:checks+6,rays,maxErrorMM:worst*1000,sha256}));
