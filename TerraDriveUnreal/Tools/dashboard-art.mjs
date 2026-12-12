// Instrument textures for the native cabin. One atlas and one material
// per vehicle. All art is drawn here in a 1024 by 512 design space.
// The two pointer centres and the digital window match instruments.ush.
import {surfacePrint} from './paint-raster.mjs';
import {profiles} from './casting.mjs';

const speed=(maximum,step,metric=false)=>({unit:metric?'KM/H':'MPH',maximum,step});
const rev=(maximum,limit)=>({unit:'RPM',maximum,step:1,limit});
const motor={unit:'POWER',maximum:100,step:10};
export const gauges={
  jeep:[rev(7,6.4),speed(120,20)],
  bronco:[speed(120,20),rev(7,5.9)],
  sedan:[rev(8,6.7),speed(160,20)],
  van:[speed(120,20),rev(5,4.1)],
  hummer:[speed(120,20),motor],
  urus:[rev(8,6.8),speed(220,20)],
  earthcruiser:[rev(6,5.25),speed(100,10)],
  g580:[speed(140,20),motor],
  g63:[speed(200,20),rev(8,6.3)],
  g63six:[speed(280,40,true),rev(8,6.3)],
  monster:[rev(10,8.5),speed(100,10)],
  subaru22b:[rev(9,7.9),speed(180,20,true)]
};
const accent={
  jeep:0xf04534,bronco:0x48aaff,sedan:0xed8650,van:0xe6c5a3,hummer:0x45bce1,
  urus:0xffbd20,earthcruiser:0xe48d38,g580:0x4ee5ff,g63:0x379aff,
  g63six:0xe62925,monster:0x8af921,subaru22b:0x942e48
};
const nine=ring=>ring.map(([x,y])=>[.96-x,1-y]);
const font={...profiles,
 '1':{outer:[[.12,.66],[.12,.86],[.43,1],[.68,1],[.68,0],[.42,0],[.42,.80]]},
 '7':{outer:[[0,.79],[0,1],[.96,1],[.96,.78],[.48,0],[.19,0],[.69,.79]]},
 '9':{outer:nine(profiles['6'].outer),holes:profiles['6'].holes.map(nine)},
 '.':{outer:[[.35,0],[.35,.21],[.6,.21],[.6,0]]},
 '-':{outer:[[0,.42],[0,.6],[.96,.6],[.96,.42]]},
 '/':{outer:[[0,0],[.26,0],[.95,1],[.68,1]]}
};
const lerp=(a,b,t)=>a+(b-a)*t;
const mix=(a,b,t)=>[16,8,0].map(k=>Math.round(lerp((a>>k)&255,(b>>k)&255,t)));

function painter(print){
  const {fill,ellipse,stroke}=print;
  const rect=(x,y,w,h,c,t)=>fill([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],c,t);
  const disk=(x,y,r,c,a=1)=>ellipse(x,y,r,r,c,a);
  const polar=(x,y,r,a)=>[x+Math.sin(a)*r,y-Math.cos(a)*r];
  const arc=(x,y,r,a,b,c,w,opacity=1)=>{
    const n=Math.ceil(Math.abs(b-a)*r/3);
    const edge=(radius,from,to)=>Array.from({length:n+1},(_,i)=>polar(x,y,radius,lerp(from,to,i/n)));
    fill([...edge(r+w/2,a,b),...edge(r-w/2,b,a)],c,opacity);
  };
  function type(x,y,value,size,c,bg=0x060a0e,ratio=.63){
    const chars=[...String(value)];
    const run=chars.map(k=>k==='I'||k==='.'?.43:k===' '?.55:1);
    const w=size*ratio;
    let left=x-w*(run.reduce((a,b)=>a+b,0)+(run.length-1)*.29)*.5;
    for(const [i,k] of chars.entries()){
      const profile=font[k];
      if(profile===undefined)throw Error('Instrument character '+k);
      if(profile){
        const path=loop=>loop.map(([u,v])=>[left+w*(u-.48+.5*run[i]),y+size*(.5-v)]);
        fill(path(profile.outer),c);
        for(const hole of profile.holes||[])fill(path(hole),bg);
      }
      left+=w*(run[i]+.29);
    }
  }
  return {rect,disk,polar,arc,type,fill,stroke,ellipse};
}

function dial(p,x,d,style){
  const {arc,disk,polar,type,stroke}=p;
  const y=124,cream=style==='subaru22b',light=cream||style==='hummer';
  const digital=['g580','g63','hummer','monster','urus'].includes(style);
  const band=accent[style],red=0xe62b26;
  const ink=light?0x1b2631:0xf2f8ff,bg=cream?0xddded2:light?0xc8d4de:0x060a0e;
  const range=2.304,angle=t=>-range+2*range*t;
  const rpm=d.unit==='RPM',n=d.maximum/d.step;
  disk(x,y,115,light?0x6a7d83:0x1a222e);
  disk(x,y,112,bg);
  for(let i=110;i>0;i-=2)disk(x,y,i,mix(digital?band:ink,bg,.905+i*.0008));
  if(digital){
    arc(x,y,104,-range,range,band,7);
    arc(x,y,89,-range,range,band,1.3);
    arc(x,y,62,-range,range,band,1.5,.55);
    for(let j=0;j<54;j++)arc(x,y,97,angle(j/54),angle((j+.76)/54),band,4,.48);
  }else{
    arc(x,y,106,-range,range,ink,1.25);
    arc(x,y,58,-2.70,2.70,ink,.9,.53);
  }
  if(d.limit)arc(x,y,97,angle(d.limit/d.maximum),range,red,16);
  const sub=d.step===20?10:5;
  for(let i=0;i<=n*sub;i++){
    const t=i/(n*sub),a=angle(t),big=i%sub===0;
    stroke([polar(x,y,104,a),polar(x,y,big?88:i%5===0?92:97,a)],ink,big?2.75:1.15);
    if(big){
      const [cx,cy]=polar(x,y,74,a);
      type(cx,cy,Math.round(t*d.maximum),n>9?10:12,rpm&&t*d.maximum>=d.limit?red:ink,bg);
    }
  }
  if(!cream&&style!=='earthcruiser'){
    for(let i=0;i<17;i++)arc(x,y,45,angle(i/17),angle((i+.72)/17),band,3,.31);
  }
  type(x,y-26,d.unit,9.3,ink,bg);
  if(rpm)type(x,y+27,'X1000',7.5,ink,bg);
  if(d.unit==='POWER')type(x,y+27,'EV',9,ink,bg);
  if(cream)type(x,y+49,rpm?'STI':'AWD',10,band,bg);
  if(style==='monster')type(x,y+58,rpm?'ENGINE':'SPEED',9,band,bg);
  disk(x,y,11,0x62737a);
  disk(x,y,9,0x18232e);
}

function landscape(p,x,y,w,h,style){
  const {rect,fill,stroke}=p,warm=style==='g580'||style==='jeep';
  for(let i=0;i<h;i+=2){
    const t=i/h;
    rect(x,y+i,w,2,mix(0x050e24,t<.55?0x3a86cb:warm?0x9f6429:0x4c6284,Math.sin(t*Math.PI)**2));
  }
  for(let j=0;j<3;j++){
    const ridge=Array.from({length:101},(_,i)=>{
      const a=i+j*43;
      const z=.056*Math.sin(.237*a)+.055*Math.cos(.51*a)+.022*Math.sin(a*1.8)+.009*Math.cos(a*2.5);
      return [x+i*w*.01,y+h*(.45+j*.095+z)];
    });
    fill([...ridge,[x+w,y+h*.73],[x,y+h*.73]],mix(0x304c66,0x050f29,j*.43));
    stroke(ridge,0x8db8eb,.8,.24);
  }
  if(!warm)for(let i=-4;i<=4;i++)stroke([[x+w*.5+i*21,y+h*.73],[x+w*.5+i*w/8,y+h]],0x639de1,1,.55);
}
function central(p,style){
  const {type,rect,arc,stroke,disk}=p;
  const c=accent[style],ev=style==='g580'||style==='hummer';
  const units=gauges[style].find(g=>g.unit==='KM/H')?'KM/H':'MPH';
  const classic=style==='subaru22b',race=style==='monster';
  const title={sedan:'SPORT',bronco:'BRONCO',jeep:'RUBICON',g580:'G 580',g63:'AMG',
    g63six:'6X6',urus:'PERFORMANTE',hummer:'HUMMER EV',van:'SPRINTER',
    monster:'GRAVE DIGGER',subaru22b:'STI',earthcruiser:'ISUZU'}[style];
  if(ev||race||style==='g63')landscape(p,272,8,480,232,style);
  const white=0xf5faff;
  for(const side of [-1,1]){
    const x=512+side*159;
    for(let j=0;j<6;j++){
      const extent=(6-j)*6;
      stroke([[x-side*30,78+j*12],[x-side*(30+extent),78+j*12]],c,3,.65);
    }
    for(const r of [66,72,92])arc(512+side*16,124,r,side*1.57-.93,side*1.57+.93,c,r===72?3:1,.8);
    rect(512+side*83-23,195,46,1.5,c);
    disk(512+side*83,195,3,c);
  }
  type(512,52,title,race?15:12,classic?0xf10748:c);
  // Keep the middle dark for the live readout.
  rect(441,71,142,74,0x040812,.89);
  type(512,159,units,10,white);
  rect(475,177,74,1,c);
  if(style==='g63six'||style==='g63')type(512,196,'V8 BITURBO',9,white);
  else if(ev)type(512,196,'ELECTRIC',9,white);
  else if(race)type(512,196,'RACING',9,white);
  else if(style==='urus')type(512,196,'V8',9,white);
  else for(let j=0;j<7;j++)rect(479+j*9.6,188,6,4,c,.25+.1*j);
}
function centreStack(p,style){
  const {rect,type,disk,stroke,fill,arc}=p;
  const c=accent[style],paper=style==='hummer',map=paper||style==='bronco';
  const ink=paper?0x1e3a56:0xf3faff,bg=paper?0xcbd7e1:0x0b121d;
  const music=['sedan','earthcruiser','van','subaru22b','urus','g63six'].includes(style);
  const racing=style==='monster',g=style==='g580'||style==='g63';
  rect(8,264,576,240,bg);
  if(g||racing)landscape(p,8,264,576,240,style);
  const white=0xf2f7ff,dim=0x91a8c3;
  rect(8,264,576,28,0x040713,.98);
  stroke([[8,293],[584,293]],c,1.5);
  type(77,278,music?'AUDIO':racing?'RACE':'OFF ROAD',11,white);
  type(235,278,music?'RADIO':'VEHICLE',9,dim);
  type(346,278,music?'MEDIA':'TRIP',9,dim);
  for(let i=0;i<4;i++)rect(502+i*6,284-(4+3*i),3,4+i*3,white);
  type(549,278,music?'FM':paper?'EV':'4X4',10,c);
  // Home and navigation icons share the left rail on the large screens.
  if(!music){
    rect(9,295,39,180,0x0b1329,.94);
    for(let i=0;i<4;i++){
      const y=316+i*44;
      if(i===0)fill([[18,y],[28,y-11],[38,y],[36,y+8],[20,y+8]],c);
      if(i===1)fill([[28,y-12],[36,y+8],[28,y+4],[20,y+8]],dim);
      if(i===2){disk(28,y,10,dim);disk(28,y,6,0x121c32);}
      if(i===3)for(let j=-1;j<=1;j++)rect(19,y+6*j,18,2,dim);
    }
  }
  if(music){
    const vintage=style==='van'||style==='earthcruiser'||style==='subaru22b';
    const tint=vintage?0x91c0b6:ink;
    for(let j=0;j<23;j++){
      const dy=12+21*Math.abs(Math.sin(.91*j)+Math.sin(j*.54));
      rect(63+j*6,371-dy,4,dy*2,c,.65);
    }
    type(349,339,'STEREO',12,c);
    type(352,381,vintage?'98.3':'104.7',41,tint);
    type(461,396,'MHZ',9,tint);
    for(let i=0;i<41;i++){
      const x=43+i*12.5;
      rect(x,439,2,i%5===0?14:7,dim);
    }
    rect(334,432,3,26,c);
  }else if(map){
    rect(54,297,312,173,paper?0xb5c4d5:0x27364b);
    for(let i=0;i<9;i++){
      const y=308+i*17;
      stroke([[55,y],[142,y+11],[257,y-7],[366,y+8]],paper?0xf2f4e8:0x495969,2.5);
    }
    for(let i=0;i<9;i++)stroke([[68+i*32,298],[80+i*32,350],[63+i*32,466]],paper?0xe0e5eb:0x44525e,1.9);
    stroke([[65,428],[164,401],[214,419],[262,378],[246,333],[345,311]],0x31557b,10);
    stroke([[65,428],[164,401],[214,419],[262,378],[246,333],[345,311]],paper?0xff792e:c,5);
    fill([[225,393],[222,421],[216,414],[203,415]],white);
    type(472,322,paper?'ENERGY':'TRAIL',12,ink);
    for(let j=0;j<7;j++)rect(405+j*20,447-(j%4)*13,12,12+(j%4)*13,c);
    stroke([[396,464],[550,464]],ink,1.4);
  }else if(g||racing){
    for(const x of [159,471]){
      rect(x-70,314,140,140,0x030a1b,.77);
      type(x,330,x===159?'FRONT':'REAR',10,c);
      for(const s of [-1,1]){
        rect(x+s*40-7,359,14,32,dim);
        rect(x+s*40-7,403,14,32,dim);
      }
      stroke([[x-36,376],[x+36,376]],c,3);
      stroke([[x,376],[x,417]],white,3);
      stroke([[x-36,417],[x+36,417]],c,3);
      disk(x,376,6,white);
      disk(x,417,6,white);
    }
    disk(315,383,77,0x071932,.93);
    for(let i=0;i<72;i++){
      const a=i*Math.PI/36;
      stroke([p.polar(315,383,74,a),p.polar(315,383,i%9?68:63,a)],white,1.4);
    }
    arc(315,383,77,-3.14,3.14,c,3);
    fill([[315,330],[332,399],[315,389],[298,399]],c);
    for(const [dx,dy,s] of [[0,-25,'N'],[44,0,'E'],[-44,0,'W'],[0,43,'S']])type(315+dx,383+dy,s,10,white);
  }else{
    for(const [i,label] of ['TRAIL','MEDIA','DRIVE','CAMERA'].entries()){
      const x=124+i*127;
      rect(x-55,324,110,125,0x162332);
      arc(x,371,29,-2.36,2.36,i===0?c:dim,4);
      for(let j=0;j<=8;j++){
        const a=-2.3+j*.575;
        stroke([p.polar(x,371,26,a),p.polar(x,371,21,a)],white,2);
      }
      stroke([[x,371],p.polar(x,371,20,-.68+i*.4)],c,3.5);
      type(x,420,label,10,ink);
    }
  }
  rect(8,475,576,29,0x0a1222);
  for(const [i,tab] of (music?['FM','AM','AUDIO','SOURCE','PHONE','SETUP']:
    ['HOME','SOUND','TRAIL','PHONE','VEHICLE','SETUP']).entries())type(56+96*i,490,tab,9,i===0?c:white);
}

function lowerKeys(p,style){
  const {rect,arc,disk,stroke,type,fill}=p;
  const bg=0x111921,ink=0xe6f3ff;
  rect(608,264,408,108,bg);
  const stripe=accent[style];
  for(const side of [-1,1]){
    const x=812+side*131;
    arc(x,320,42,-2.31,0,0x2497e9,4);
    arc(x,320,42,0,2.31,0xed3a25,4);
    type(x,319,'72',22,ink,bg);
    type(x,348,'AUTO',8,ink,bg);
    type(x-38,301,'-',11,ink,bg);
    rect(x+36,298,10,2,ink);
    rect(x+40,294,2,10,ink);
  }
  type(812,284,'CLIMATE',10,stripe,bg);
  for(let i=0;i<7;i++)rect(774+i*11,322-2*i,7,7+2*i,i<3?ink:0x384557);
  for(const [i,txt] of ['AC','FAN','SYNC'].entries())type(770+i*42,350,txt,8,ink,bg);
  for(const hand of [0,1]){
    const x=612+hand*213;
    rect(x,385,187,100,0x141920);
    for(const y of [418,450])rect(x+3,y,181,1.5,0x545963);
    rect(x+96,389,1.5,90,0x545963);
    for(const [i,label] of (hand?['SET','RES','LIM','CANCEL','ON','OFF']:['VOL','MODE','OK','MENU','BACK','CALL']).entries()){
      type(x+48+94*(i%2),402+32*Math.floor(i/2),label,11,ink,bg);
    }
    for(let i=0;i<3;i++)disk(x+14,402+32*i,2.1,i===1?stripe:ink);
  }
  fill([[803,382],[813,399],[793,399]],0xff2a20);
  stroke([[799,396],[803,389],[807,396],[799,396]],ink,1.1);
}
export function instrumentArt(style,width=2048){
  const print=surfacePrint(width,width/2,1024,0x05080e);
  const p=painter(print);
  const [a,b]=gauges[style];
  dial(p,124,a,style);
  dial(p,900,b,style);
  central(p,style);
  centreStack(p,style);
  lowerKeys(p,style);
  print.grain(.024);
  return print;
}
