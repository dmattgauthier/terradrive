// Optional CC0 sky pair. The original one-kilopixel cube remains a
// completely offline source when there is no high-resolution cache.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const cache=path.join(root,'Saved','HighCountry','SkySources');
const clear='kloofendal_48d_partly_cloudy_puresky';
const cloud='kloofendal_overcast_puresky';
const pair=[
  {asset:clear,bytes:20674857,sha:'3061c00a16ecae748e84fd6c44c04804f539c118bb66325db858bad87b11bf88'},
  {asset:cloud,bytes:16953534,sha:'77ade807bd208195073a51b970dea574fa70cd80cf666aeedf5cd416ab5c8abd'}
];
const original={asset:clear,bytes:1435119,sha:'fd94c84997b8a3c353b62c2125a9b44e19509956986a126e472684432a02d798'};
const name=entry=>entry.asset+(entry===original?'_1k.hdr':'_4k.hdr');
function verify(entry,bytes){
  if(bytes.length!==entry.bytes||createHash('sha256').update(bytes).digest('hex')!==entry.sha)
    throw Error('Unexpected HDR source '+name(entry));
}
const sourcePath=entry=>path.join(entry===original?path.join(root,'Vendor','Environment'):cache,name(entry));

export function skySet(){
  const enhanced=pair.every(entry=>fs.existsSync(sourcePath(entry)));
  return (enhanced?pair:[original]).map(entry=>{
    verify(entry,fs.readFileSync(sourcePath(entry)));
    return {file:(enhanced?'parkSky/':'native/')+name(entry),sha256:entry.sha,
      license:'CC0-1.0',page:'https://polyhaven.com/a/'+entry.asset};
  });
}

// Radiance scanlines store four independent RLE streams. Work only in
// the upper hemisphere and weight the solar disc by linear luminance.
export function sunDirection(){
  const set=skySet();
  const entry=set.length===2?pair[0]:original;
  const src=fs.readFileSync(sourcePath(entry));
  const header=src.subarray(0,256).toString('ascii');
  const line=/-Y (\d+) \+X (\d+)\n/.exec(header);
  if(!line)throw Error('Missing HDR dimensions');
  const w=Number(line[2]),h=Number(line[1]);
  let k=line.index+line[0].length;
  const rgb=new Uint8Array(w*4);
  let weight=0,u=0,v=0;
  for(let y=0;y<h/2;++y){
    if(src[k]!==2||src[k+1]!==2||src.readUInt16BE(k+2)!==w)throw Error('Invalid sky scanline');
    k+=4;
    for(let c=0;c<4;++c){
      let i=c*w;
      while(i<(c+1)*w){
        let count=src[k++];
        if(!count)throw Error('Invalid RGBE run');
        if(count>128){
          count-=128;
          rgb.fill(src[k++],i,i+count);
        }else{
          rgb.set(src.subarray(k,k+count),i);
          k+=count;
        }
        i+=count;
      }
    }
    for(let x=0;x<w;++x){
      const y709=(.2126*rgb[x]+.7152*rgb[x+w]+.0722*rgb[x+2*w])*2**(rgb[x+3*w]-136);
      if(y709<=500)continue;
      u+=y709*(x+.5);v+=y709*(y+.5);weight+=y709;
    }
  }
  // UE texture build maps longitude by atan2(world.x,-world.y).
  const yaw=u/weight/w*360-270,pitch=90-v/weight/h*180;
  if(!Number.isFinite(yaw+pitch))throw Error('No sun in sky');
  return {yaw,pitch};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv.includes('--download')){
    fs.mkdirSync(cache,{recursive:true});
    for(const entry of pair){
      if(fs.existsSync(sourcePath(entry))){
        verify(entry,fs.readFileSync(sourcePath(entry)));
        continue;
      }
      const response=await fetch('https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/'+name(entry),{
        signal:AbortSignal.timeout(90000),headers:{'User-Agent':'TerraDrive offline asset preparation/1.0'}
      });
      if(!response.ok)throw Error('Sky download returned '+response.status);
      const bytes=Buffer.from(await response.arrayBuffer());
      verify(entry,bytes);
      fs.writeFileSync(sourcePath(entry),bytes,{flag:'wx'});
    }
  }
  console.log(skySet(),sunDirection());
}
