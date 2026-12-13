// Run from TerraDriveUnreal after a complete source export. Rebuild the
// previous Copper Dunes from the read-only browser field, the exact perimeter
// grade and course elevations. Read the new field directly from its binary.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Terrain} from '../../TerraDrive-v1.13/dist/src/terrain.js';
import {makePerimeterTrail} from './perimeter-trail.mjs';
import {terrainChallengeRelief,terrainChallenges} from './terrain-challenges.mjs';

const raw=new Terrain();
const spawn=raw.zones.find(z=>z.id==='sand').spawn;
const field=fs.readFileSync('Content/NativeData/terrain.bin');
const n=field.readUInt32LE(4);
assert.equal(n,1601);
assert.equal(field.readFloatLE(8),.5);
assert.equal(field.readFloatLE(12),-400);
const address=(x,y)=>16+9*((x+400)*2*n+(y+400)*2);
const height=(x,y)=>field.readFloatLE(address(x,y));
const perimeter=makePerimeterTrail((x,y)=>raw.heightAt(-y,x));
const marked=terrainChallenges.filter(c=>c.surface===5);
function original(x,y){
  const at=address(x,y);
  return perimeter.grade(x,y,raw.heightAt(-y,x),field[at+8],field.readFloatLE(at+4))+terrainChallengeRelief(x,y);
}
function protectedAt(x,y){
  return perimeter.locate(x,y)||Math.hypot(x-spawn.z,y+spawn.x)<15||
    marked.some(c=>x>=c.x-5&&x<=c.x+c.length+5&&Math.abs(y-c.y)<=7);
}
let maxSlope=0,formerSlope=0,faces=0,formerSteep=0,closeToLimit=0,above=0;
let changed=0,locked=0,anchors=0,residual=0,maxDelta=0,halfResidual=0,water=0;
const delta=(x,y)=>height(x,y)-original(x,y);
const angle=(a,b,c)=>Math.atan(Math.hypot(a-b,a-c))*180/Math.PI;
for(let x=-222;x<57;x++)for(let y=-296;y<-113;y++){
  const corners=[[x,y],[x+1,y],[x,y+1],[x+1,y+1]];
  const hasSand=corners.map(([a,b])=>raw.surfaceAt(-b,a)==='sand');
  if(!hasSand.some(Boolean))continue;
  const z=corners.map(([a,b])=>height(a,b));
  const originalZ=corners.map(([a,b])=>original(a,b));
  const d=z.map((h,i)=>h-originalZ[i]);
  if(hasSand.every(Boolean))for(const i of [0,3]){
    const a=angle(z[i],z[1],z[2]),b=angle(originalZ[i],originalZ[1],originalZ[2]);
    maxSlope=Math.max(maxSlope,a);
    formerSlope=Math.max(formerSlope,b);
    ++faces;
    if(b>34)++formerSteep;
    if(a>34)++above;
    if(a>33)++closeToLimit;
  }
  for(const [u,v,expected] of [[0,0,d[0]],[.5,0,(d[0]+d[1])*.5],[0,.5,(d[0]+d[2])*.5],[.5,.5,(d[1]+d[2])*.5]]){
    const a=x+u,b=y+v;
    const sand=raw.surfaceAt(-b,a)==='sand';
    assert.equal(field[address(a,b)+8]===5,sand);
    if(!sand)continue;
    const diff=delta(a,b);
    water+=field.readFloatLE(address(a,b)+4);
    if(protectedAt(a,b)){
      ++locked;
      assert.ok(Math.abs(diff)<.00002,'marked course, grade and spawn anchors stay fixed');
    }
    halfResidual=Math.max(halfResidual,Math.abs(diff-expected));
    if(u===0&&v===0){
      residual+=diff;
      ++anchors;
      if(Math.abs(diff)>.0001)++changed;
      maxDelta=Math.max(maxDelta,Math.abs(diff));
    }
  }
}
assert.ok(faces>56000&&anchors>28000&&locked>14000&&water===0);
assert.ok(changed>11000&&maxDelta<.40);
assert.ok(Math.abs(residual)<.002,'net volume below two litres over the full field after float storage');
assert.ok(halfResidual<.00001,'base samples keep their own half-metre relief');
assert.ok(formerSlope>44&&formerSteep>300&&maxSlope<34&&above===0&&closeToLimit>200);
console.log({faces,anchors,locked,changed,maxDelta,residual,halfResidual,formerSlope,formerSteep,maxSlope,above,closeToLimit});
