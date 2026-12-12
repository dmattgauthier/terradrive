// Take transverse sections of the actual tire OBJ. Each sample is the
// outermost intersection of a radial ray with that section, in metres.
// X,Y,Z in the OBJ become X,-Y,Z in Unreal. At positive wheel rotation
// the material point (sin(angle),-cos(angle)) reaches the bottom.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

export const period=2048, breadth=128, rows=16, span=1.20;
const tau=2*Math.PI, step=tau/period;
const X=Float64Array.from({length:period},(_,i)=>Math.sin((i+.5)*step));
const Z=Float64Array.from(X,(_,i)=>-Math.cos((i+.5)*step));
const clamp=x=>Math.max(0,Math.min(x,1));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const first=y=>Math.ceil((y/span+.5)*breadth-.5);
const centre=j=>((j+.5)/breadth-.5)*span;

export function sampleCrown(source,width,radius){
  if(!(width>0&&radius>0))throw Error('Tire dimensions required');
  const heights=new Float32Array(period*breadth);
  const verts=[null];
  function cut(p,q,y) {
    const t=(y-p.y)/(q.y-p.y);
    return [p.x+(q.x-p.x)*t,p.z+(q.z-p.z)*t];
  }
  function triangle(a,b,c){
    if(Math.max(a.r,b.r,c.r)<radius*.74)return;
    if(a.y>b.y)[a,b]=[b,a];
    if(b.y>c.y)[b,c]=[c,b];
    if(a.y>b.y)[a,b]=[b,a];
    if(a.y>=.5||c.y<-.5||c.y-a.y<1e-9)return;
    const stop=Math.min(first(c.y),first(.5));
    for(let j=Math.max(first(a.y),first(-.5));j<stop;j++){
      const y=centre(j);
      const [ax,az]=cut(a,c,y),[bx,bz]=y<b.y?cut(a,b,y):cut(b,c,y);
      let left=Math.atan2(ax,-az),right=Math.atan2(bx,-bz);
      if(right<left)[left,right]=[right,left];
      if(right-left>Math.PI)[left,right]=[right,left+tau];
      const dx=bx-ax,dz=bz-az,numerator=ax*dz-az*dx;
      if(Math.abs(numerator)<1e-12)continue;
      const end=Math.floor(right/step-.5+1e-7);
      for(let i=Math.ceil(left/step-.5-1e-7);i<=end;i++){
        const s=(i+period)%period,k=j*period+s;
        const ray=numerator/(X[s]*dz-Z[s]*dx);
        if(ray>heights[k]&&ray<radius*1.12)heights[k]=ray;
      }
    }
  }
  for(const line of source.split('\n')){
    if(line.startsWith('v ')){
      const [,xx,yy,zz]=line.split(/\s+/);
      const x=Number(xx)/100,z=Number(zz)/100;
      verts.push({x,z,y:-Number(yy)/(100*width),r:Math.hypot(x,z)});
    }else if(line.startsWith('f ')){
      const f=line.trim().split(/\s+/);
      if(f.length!==4)throw Error('Tire must have triangular faces');
      triangle(verts[parseInt(f[1],10)],verts[parseInt(f[2],10)],verts[parseInt(f[3],10)]);
    }
  }
  return heights;
}

// Separate the 52 moving bars from the non-spinning belt and bogies.
// The track module still determines pitch, width, section and material.
export function splitBelt(THREE,group,assets,exportObj){
  const info=group.userData.track;
  const old=group.getObjectByName('circulating-track-grousers');
  if(!old||!old.isInstancedMesh||old.count!==52||info.length!==1.35||info.width!==.48)
    throw Error('Unexpected track assembly');
  old.visible=false;
  if(assets.some(a=>a.name==='track_shoe'))return;
  const {width,height,depth}=old.geometry.parameters;
  if(height!==.052||depth!==.067||Math.abs(width-.515)>.00001)throw Error('Unexpected track cleat');
  // The bottom face lies on the belt exterior (-Z in local coordinates).
  // Extrude the transverse section in source coordinates, then send its
  // longitudinal axis to source +Z, which becomes +X in Unreal.
  const outline=new THREE.Shape();
  const x=depth/2-.002,z=height/2-.002;
  outline.moveTo(-x,z);outline.lineTo(-x,-z+.010);
  outline.lineTo(-x+.005,-z);outline.lineTo(x-.005,-z);
  outline.lineTo(x,-z+.010);outline.lineTo(x,z);outline.closePath();
  const section=new THREE.ExtrudeGeometry(outline,{depth:width-.004,steps:1,bevelSize:.002,
    bevelEnabled:true,bevelThickness:.002,bevelSegments:3});
  section.translate(0,0,-width*.5+.002);section.rotateY(-Math.PI/2);
  const shoe=new THREE.Mesh(section,old.material);
  exportObj('track_shoe',shoe,true);
  section.dispose();
}

// A central quantile gives the groove depth of this particular mold.
// Preserve the rounded shoulder while filling continuous circumferential
// channels in the reference envelope. The smooth casing leaves less relief.
function measure(heights,width,radius){
  const spans=[],tops=new Float32Array(breadth);
  let tested=0,holes=0;
  for(let j=0;j<breadth;j++){
    const y=Math.abs(centre(j));
    if(y>.495)continue;
    const line=heights.slice(j*period,(j+1)*period).sort();
    tops[j]=line[Math.floor(period*.968)];
    if(y<.35){
      tested+=period;
      for(const v of line)if(v<.74*radius)holes++;
      const delta=tops[j]-line[Math.floor(period*.025)];
      if(delta>.001)spans.push(delta);
    }
  }
  if(holes>tested*.005)throw Error('More than 0.5% of the tire crown is open: '+holes+'/'+tested);
  spans.sort((a,b)=>a-b);
  const relief=Math.min(.095,Math.max(.002,spans[Math.floor(spans.length*.72)]??.002));
  const result=new Float32Array(heights.length);
  for(let j=0;j<breadth;j++){
    const y=Math.abs(centre(j));
    if(y>=.495)continue;
    let top=tops[j];
    const dx=width*span/breadth;
    for(let t=Math.max(0,j-4);t<=Math.min(j+4,breadth-1);t++)
      top=Math.max(top,tops[t]-dx*Math.abs(j-t)*(y>.31?.46:.08));
    const edge=clamp((.485-y)*15);
    for(let i=0;i<period;i++){
      const k=j*period+i;
      result[k]=edge*clamp(1-(top-heights[k])/relief);
    }
  }
  return {result,relief,holes,tested};
}

// TGA is uncompressed BGR with the origin at the top left. R stores the
// block face. G and B are its signed gradients along and across the tire.
function writeBand(bytes,row,weight,width,loop,depth){
  const start=18+(row-1)*breadth*period*3;
  const pack=s=>Math.round(255*clamp(.5+.25*s));
  const reach=2;
  for(let j=reach;j<breadth-reach;j++)for(let i=0;i<period;i++){
    const base=j*period,k=base+i,ptr=start+k*3;
    const along=weight[base+(i+reach)%period]-weight[base+(i-reach+period)%period];
    const across=weight[k+period*reach]-weight[k-period*reach];
    bytes[ptr]=pack(across*depth*breadth/(2*reach*width*span));
    bytes[ptr+1]=pack(along*depth*period/(2*reach*loop));
    bytes[ptr+2]=Math.round(255*weight[k]);
  }
}

export function bakePrints(root,manifest){
  const bytes=Buffer.alloc(18+period*breadth*rows*3);
  bytes[2]=2;
  bytes.writeUInt16LE(period,12);bytes.writeUInt16LE(breadth*rows,14);
  bytes[16]=24;bytes[17]=32;
  const surfaces=[];
  function add(asset,width,radius){
    const desc=manifest.assets.find(a=>a.name===asset);
    if(!desc||!/^\w+_tire$/.test(asset))throw Error('Missing tread: '+asset);
    const source=fs.readFileSync(path.join(root,'SourceAssets',asset+'.obj'));
    if(sha(source)!==desc.sha256)throw Error('Tire and print differ: '+asset);
    const row=surfaces.length+1;
    if(row>=rows)throw Error('Print atlas capacity exceeded');
    const {result,relief,holes,tested}=measure(sampleCrown(source.toString(),width,radius),width,radius);
    writeBand(bytes,row,result,width,radius*tau,relief);
    surfaces.push({asset,width,radius,row,relief,holes,tested,source:desc.sha256});
    return row;
  }
  for(const model of manifest.vehicles){
    const {asset,tireWidth,tireRadius,rearTireWidth}=model;
    model.treadRow=add(asset+'_tire',tireWidth,tireRadius);
    model.rearTreadRow=manifest.assets.some(a=>a.name===asset+'_rear_tire')?
      add(asset+'_rear_tire',rearTireWidth,tireRadius):model.treadRow;
  }
  const digest=sha(bytes),file='TireContact.tga';
  fs.writeFileSync(path.join(root,'SourceAssets',file),bytes);
  manifest.printAtlas={file,sha256:digest,period,breadth,rows,surfaces};
}
