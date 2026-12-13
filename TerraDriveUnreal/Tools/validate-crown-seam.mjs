// Two independent polygonal bands. Evaluate the exact radius of each
// edge at every texel by the sine rule, including the seam and both
// shoulders. OBJ Y points opposite to Unreal's lateral direction.
import assert from 'node:assert/strict';
import {sampleCrown,breadth,period,span} from './soil-imprint.mjs';

const lines=[],radius=.32,width=.21;
let vertex=1;
function addBand(lo,hi,count,depth,offset) {
  const n=count*4,step=2*Math.PI/n,first=vertex;
  const at=i=>radius-((i+offset)%4===0?depth:0);
  for(let i=0;i<n;i++){
    const a=i*step,r=100*at(i);
    for(const y of [lo,hi]){
      lines.push(['v',r*Math.sin(a),-100*width*y,-r*Math.cos(a)].join(' '));
      vertex++;
    }
  }
  for(let i=0;i<n;++i){
    const a=first+2*i,b=first+2*((i+1)%n);
    lines.push(['f',a,a+1,b].join(' '),['f',a+1,b+1,b].join(' '));
  }
  return angle=>{
    const i=Math.floor(angle/step),x=angle-i*step;
    return at(i)*at(i+1)*Math.sin(step)/
      (at(i+1)*Math.sin(step-x)+at(i)*Math.sin(x));
  };
}
const left=addBand(-.45,0,40,.012,1);
const right=addBand(0,.45,33,.009,2);
const field=sampleCrown(lines.join('\n'),width,radius);
let worst=0,used=0;
assert.equal(field.length,breadth*period);
for(let j=0;j<breadth;j++){
  const y=((j+.5)/breadth-.5)*span;
  for(let i=0;i<period;i++){
    const v=field[j*period+i];
    if(Math.abs(y)>=.45){assert.equal(v,0);continue;}
    const expected=(y<0?left:right)((i+.5)*2*Math.PI/period);
    worst=Math.max(worst,Math.abs(expected-v));
    used++;
  }
}
assert.ok(used>0&&worst<.00000005);
console.log({used,empty:field.length-used,maxErrorM:worst});
