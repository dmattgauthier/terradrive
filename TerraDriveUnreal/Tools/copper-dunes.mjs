// Copper Dunes, Unreal X, Y and Z in metres. A local export step, applied
// ahead of the obstacle anchors, the grade cuts and the shared terrain field.
// Reuse the actual one-metre ground triangles. The half-metre detail samples
// keep their residual heights above those triangles.
import {makePerimeterTrail} from './perimeter-trail.mjs';
import {terrainChallenges} from './terrain-challenges.mjs';

const minX=-222, rows=280, minY=-296, columns=184, size=rows*columns;
const at=(x,y)=>(x-minX)*columns+y-minY;
const inside=(x,y)=>x>minX&&x<minX+rows-1&&y>minY&&y<minY+columns-1;
const gradLimit=Math.tan(33.6*Math.PI/180);
const fade=t=>t<=0?0:t>=1?1:t*t*(3-2*t);

// Lock a border of at least one whole ground cell around each reference
// surface, including the existing road shoulder and the spawn clearing.
function clearance(sand,spawn) {
  const {locate}=makePerimeterTrail(()=>0);
  const courses=terrainChallenges.filter(c=>c.surface===5);
  const room=new Uint8Array(size);
  for(let x=minX+1;x<minX+rows-1;x++)for(let y=minY+1;y<minY+columns-1;y++){
    if(!sand(x,y)||locate(x,y)||Math.hypot(x-spawn.z,y+spawn.x)<15)continue;
    if(courses.some(c=>x>=c.x-5&&x<=c.x+c.length+5&&Math.abs(y-c.y)<=7))continue;
    room[at(x,y)]=8;
  }
  // Chebyshev distance to the nearest fixed cell, capped at eight metres.
  for(const sign of [1,-1]){
    for(let n=columns+1;n<size-columns-1;n++){
      const i=sign===1?n:size-1-n;
      if(room[i])room[i]=Math.min(room[i],1+Math.min(
        room[i-sign],room[i-sign*columns],room[i-sign*columns-1],room[i-sign*columns+1]));
    }
  }
  return room;
}

// Move material between neighbouring vertices on exposed slopes. The
// preferred axis and sign agree with TerrainTrail's upwind horizon. Vary
// phase across the ridges so the stoss slopes do not read as corrugations.
function rippleTrain(base,h,room) {
  for(let i=0;i<size;i++)if(room[i]>2){
    const x=minX+Math.floor(i/columns),y=minY+i%columns;
    const along=.94*x+.342*y,across=.94*y-.342*x;
    const dz=.47*(base[i+columns]-base[i-columns])+.171*(base[i+1]-base[i-1]);
    const exposure=fade((.10-dz)/.26);
    const phase=along*1.535+1.45*Math.sin(.18*across+.061*along)+.81*Math.sin(.26*across-.102*along);
    const group=fade(.46+.44*Math.sin(.108*along+.20*across)+.4*Math.sin(.265*along-.093*across));
    const flux=.063*group*exposure*fade((room[i]-2)/6)*Math.sin(phase);
    h[i]+=flux;
    h[i-columns]-=.733*flux;
    h[i-1]-=.267*flux;
  }
}

// A face has slope ||(b-a,c-a)||. Project along the gradient with respect
// to all three heights. The three corrections sum to zero, so local downhill
// transfer conserves volume on this regular triangulation. An edge-only
// limit could still leave a diagonal slope as steep as 43 degrees.
function settle(h,room) {
  const active=[];
  for(let i=0;i<size;i++)if(room[i]>1){
    for(const dir of [-1,1]){
      if(room[i+dir*columns]>1&&room[i+dir]>1)active.push(i*dir);
    }
  }
  for(let pass=0;pass<160;pass++){
    let worst=0;
    for(let k=0;k<active.length;k++){
      const face=active[pass%2?k:active.length-1-k],dir=Math.sign(face);
      const a=Math.abs(face),b=a+dir*columns,c=a+dir;
      const dx=h[b]-h[a],dy=h[c]-h[a],m2=dx*dx+dy*dy;
      if(m2<=gradLimit*gradLimit)continue;
      const m=Math.sqrt(m2),over=m-gradLimit;
      worst=Math.max(over,worst);
      const scale=m*over/(m2+(dx+dy)*(dx+dy));
      h[a]+=scale*(dx+dy);
      h[b]-=scale*dx;
      h[c]-=scale*dy;
    }
    if(worst<.00005)return;
  }
  throw Error('Dune slip faces did not settle');
}

export function copperDunes(height,sand,spawn) {
  const room=clearance(sand,spawn),base=new Float64Array(size);
  for(let i=0;i<size;i++)if(room[i]){
    base[i]=height(minX+Math.floor(i/columns),minY+i%columns);
  }
  const h=base.slice();
  rippleTrain(base,h,room);
  settle(h,room);
  const delta=h.map((z,i)=>z-base[i]);
  return (x,y)=>{
    if(!inside(x,y))return 0;
    const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy,i=at(ix,iy);
    const a=delta[i],b=delta[i+columns],c=delta[i+1],d=delta[i+columns+1];
    return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
  };
}
