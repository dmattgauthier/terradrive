// A small build-time painter for original, curved vehicle graphics. Coordinates
// are panel millimetres. Coverage is resolved at the print resolution before
// Unreal generates the mip chain. No font, browser or downloaded image input.
import {deflateSync,crc32} from 'node:zlib';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function surfacePrint(width,height,mmWide,ink,seed=731){
  const pixels=Buffer.alloc(width*height*3),scale=width/mmWide;
  const color=value=>typeof value==='number'?[value>>16,(value>>8)&255,value&255]:value;
  const blend=(i,c,a)=>{
    pixels[i]+=Math.round((c[0]-pixels[i])*a);
    pixels[i+1]+=Math.round((c[1]-pixels[i+1])*a);
    pixels[i+2]+=Math.round((c[2]-pixels[i+2])*a);
  };
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  pixels.fill(Buffer.from(color(ink)));
  function ellipse(x,y,rx,ry,ink,alpha=1,soft=.0){
    const c=color(ink);
    x*=scale;y*=scale;rx*=scale;ry*=scale;
    const feather=Math.max(soft,1/Math.min(rx,ry));
    const high=Math.min(height,Math.ceil(y+ry));
    for(let j=Math.max(0,Math.floor(y-ry));j<high;j++){
      const dy=(j+.5-y)/ry,r=Math.sqrt(Math.max(0,1-dy*dy))*rx;
      const right=Math.min(width,Math.ceil(x+r));
      for(let k=Math.max(0,Math.floor(x-r));k<right;k++){
        const d=((k+.5-x)/rx)**2+dy*dy;
        if(d>=1)continue;
        const a=Math.min(1,(1-d)/feather);
        blend((j*width+k)*3,c,alpha*a*a*(3-2*a));
      }
    }
  }
  function fill(loop,ink,alpha=1){
    const c=color(ink),p=loop.map(([x,y])=>[x*scale,y*scale]);
    const first=Math.max(0,Math.floor(Math.min(...p.map(q=>q[1]))));
    const last=Math.min(height,Math.ceil(Math.max(...p.map(q=>q[1]))));
    for(let j=first;j<last;j++){
      const xs=[],y=j+.5;
      for(let a=0;a<p.length;a++){
        const [x0,y0]=p[a],[x1,y1]=p[(a+1)%p.length];
        if((y0>y)!==(y1>y))xs.push(x0+(x1-x0)*(y-y0)/(y1-y0));
      }
      xs.sort((a,b)=>a-b);
      for(let i=1;i<xs.length;i+=2){
        const left=Math.max(0,xs[i-1]),right=Math.min(width,xs[i]);
        for(let x=Math.floor(left);x<right;x++)
          blend((j*width+x)*3,c,alpha*(Math.min(x+1,right)-Math.max(x,left)));
      }
    }
  }
  function stroke(line,ink,thickness,alpha=1,soft=0){
    // Sample the same stroke at a fraction of its brush width. Gaussian
    // falloff lets one path cast a broad halo and a fine solid highlight.
    for(let j=1;j<line.length;j++){
      const [x0,y0]=line[j-1],[x1,y1]=line[j];
      const start=typeof thickness==='function'?thickness((j-1)/(line.length-1)):thickness;
      const end=typeof thickness==='function'?thickness(j/(line.length-1)):thickness;
      const n=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)/Math.max(.75,(start+end)*.073)));
      for(let i=0;i<=n;i++){
        if(j>1&&i===0)continue;
        const t=i/n,r=(start+(end-start)*t)*.5;
        if(r>0)ellipse(x0+t*(x1-x0),y0+t*(y1-y0),r,r,ink,alpha,soft);
      }
    }
  }
  function grain(amplitude){
    for(let i=0;i<pixels.length;i+=3){
      const s=1+(random()+random()-1)*amplitude;
      for(let k=i;k<i+3;k++)pixels[k]=Math.min(255,Math.round(pixels[k]*s));
    }
  }
  return {width,height,pixels,ellipse,fill,stroke,grain,random};
}

// Portable 8-bit RGB PNG. Sub prediction retains thin outlines and makes
// long gradient ramps compact without a dependency on a host image editor.
export function printPNG({width,height,pixels}){
  const chunk=(type,bytes)=>{
    const data=Buffer.concat([Buffer.from(type),bytes]),length=Buffer.alloc(4),sum=Buffer.alloc(4);
    length.writeUInt32BE(bytes.length);sum.writeUInt32BE(crc32(data));
    return Buffer.concat([length,data,sum]);
  };
  const header=Buffer.alloc(13);
  header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=2;
  const stride=width*3,samples=Buffer.alloc((stride+1)*height);
  for(let y=0;y<height;y++){
    const k=(stride+1)*y;
    samples[k]=1;
    for(let x=0;x<stride;x++){
      const i=y*stride+x;
      samples[k+x+1]=pixels[i]-(x<3?0:pixels[i-3]);
    }
  }
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),
    chunk('IDAT',deflateSync(samples,{level:5})),chunk('IEND',Buffer.alloc(0))]);
}

export function exportPrint(dir,texture){
  const {name,draw}=texture.userData.print;
  const bytes=printPNG(draw());
  const stamp=createHash('sha256').update(bytes).digest('hex').slice(0,16);
  const file='vehicle/'+name+'_'+stamp+'.png';
  fs.mkdirSync(path.join(dir,'vehicle'),{recursive:true});
  fs.writeFileSync(path.join(dir,file),bytes);
  return file;
}
