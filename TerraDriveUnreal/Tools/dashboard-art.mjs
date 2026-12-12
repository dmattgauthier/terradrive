// Instrument textures for the native cabin. One atlas and one material
// per vehicle. All art is drawn here in a 1024 by 512 design space.
// The two pointer centres and the digital window match instruments.ush.
import {surfacePrint} from './paint-raster.mjs';
import {profiles} from './casting.mjs';
import {thumbArt} from './thumb-controls.mjs';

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
  const y=124;
  const ford=style==='bronco';
  const digital=style==='g63';
  const band=accent[style],red=0xe62b26;
  const ink=0xf2f8ff,bg=0x060a0e;
  const range=2.304,angle=t=>lerp(-range,ford?.46:range,t);
  const rpm=d.unit==='RPM',n=d.maximum/d.step;
  disk(x,y,115,0x1a222e);
  disk(x,y,112,bg);
  for(let i=110;i>0;i-=2)disk(x,y,i,mix(digital?band:ink,bg,.905+i*.0008));
  if(ford){
    disk(x,y,63,0x242728);disk(x,y,59,0x0f1319);
    for(let i=0;i<24;i++)arc(x,y,97,angle(i/24),angle((i+.94)/24),band,14);
    for(const s of [-1,1])arc(x,y,36,s*1.57-.5,s*1.57+.5,0x323639,13);
  }else if(digital){
    arc(x,y,104,-range,range,band,7);
    arc(x,y,89,-range,range,band,1.3);
    arc(x,y,62,-range,range,band,1.5,.55);
    for(let j=0;j<54;j++)arc(x,y,97,angle(j/54),angle((j+.76)/54),band,4,.48);
  }else{
    arc(x,y,106,-range,range,ink,1.25);
    if(style==='jeep'){
      arc(x,y,107,-range,range,band,7.4);
      for(let j=0;j<36;j++)arc(x,y,63,angle(j/36),angle((j+.7)/36),ink,2,.49);
    }else if(style==='g63six'){
      for(const r of [94,99,104,110])arc(x,y,r,-range,range,0xa9a8a2,1.25);
      arc(x,y,109,-range,-1.4,band,4);
    }else if(style==='monster'&&rpm){
      arc(x,y,55,-range,-.88,0x61ba0b,6);
      arc(x,y,55,-.84,1.04,0xe2be24,6);
      arc(x,y,55,1.1,range,0xc0271f,6);
    }else arc(x,y,58,-2.70,2.70,ink,.9,.53);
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
  if(ford){type(x-16,y-43,'MPH',10,ink,bg);return;}
  if(style==='g63'){
    for(let i=0;i<17;i++)arc(x,y,45,angle(i/17),angle((i+.72)/17),band,3,.31);
  }
  type(x,y-26,d.unit,9.3,ink,bg);
  if(rpm)type(x,y+27,'X1000',7.5,ink,bg);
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
  const c=accent[style],race=style==='monster';
  const units=style==='g63six'?'KM/H':'MPH';
  const title={jeep:'RUBICON',g63:'AMG',g63six:'6X6',monster:'GRAVE DIGGER'}[style];
  if(race||style==='g63')landscape(p,272,8,480,232,style);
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
  type(512,52,title,race?15:12,c);
  // Keep the middle dark for the live readout.
  rect(441,71,142,74,0x040812,.89);
  type(512,159,units,10,white);
  rect(475,177,74,1,c);
  for(const s of [-1,1]){
    type(512+s*59,222,s>0?'F':'E',10,white);
    rect(512+s*25-2,218,1.,8.,c);
  }
  rect(463,219,98,6,0x21303b);
  type(474,193,'GEAR',9,white);
  if(style==='g63six'||style==='g63')type(551,193,'AMG',10,white);
  else if(race)type(551,193,'RPM',10,white);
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

// The 2014 truck puts pneumatic gauges in the headliner. Each 100 by
// 100 face uses the same 0 to 5 bar sweep as the live needle shader.
function pressureFaces(p){
  const {type,stroke,polar,disk,arc}=p;
  for(const x of [680,812,944]){
    const y=318,bg=0x0c1016,ink=0xf2f4f0;
    disk(x,y,52,bg);
    arc(x,y,45,-2.36,2.36,ink,1.1);
    for(let i=0;i<=25;i++){
      const a=-2.36+4.72*i/25;
      stroke([polar(x,y,45,a),polar(x,y,i%5?41:37,a)],ink,i%5?1.1:2.2);
      if(i%5===0)type(...polar(x,y,29,a),i/5,9,ink,bg);
    }
    type(x,y+19,'BAR',7,0xc2ced6,bg);
  }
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
  if(style==='g63six')pressureFaces(p);
  thumbArt(p,style);
  fill([[803,382],[813,399],[793,399]],0xff2a20);
  stroke([[799,396],[803,389],[807,396],[799,396]],ink,1.1);
}
// Screen layouts in the same 1024 by 512 drawing space as the rest
// of the cabin. instruments.ush fills in the live fields.
function grid(p,x,y,w,h,gap,color){
  for(let a=x;a<=x+w;a+=gap)p.rect(a,y,.85,h,color,.31);
  for(let b=y;b<=y+h;b+=gap)p.rect(x,b,w,.85,color,.31);
}
function inclinometer(p,vertical){
  const {type,arc,rect,polar,stroke}=p;
  for(let i=0;i<2;i++){
    const x=vertical?926:852+i*96,y=vertical?77+i*92:115;
    const radius=vertical?34:40;
    for(const side of [-1,1]){
      arc(x,y,radius,1.57*side-.74,1.57*side+.74,vertical?0x5bb7fe:0xceced4,2.3);
      for(let k=-4;k<=4;++k){
        const a=1.57*side+k*.185;
        stroke([polar(x,y,radius+1,a),polar(x,y,radius-4,a)],0xa2b5d5,1);
      }
    }
    type(vertical?853:x,vertical?y-14:50,i?'ROLL':'PITCH',vertical?11:9,0xd9e5ee);
    if(vertical)rect(833,y+22,45,1,0x6eafea);
  }
}

function fordScreen(p){
  const {type,rect,fill,stroke}=p;
  const sea=0x193c65,ice=0xbacad8;
  rect(374,8,276,232,ice);
  fill([[374,8],[427,8],[374,61]],0x1b85de);
  for(const [x,w] of [[423,142],[573,62]]){
    for(let y=0;y<142;++y)rect(x,37+y,w,1,mix(sea,0x061429,y/142));
    stroke([[x,180],[x,37],[x+w,37]],0x384d5a,2);
  }
  rect(392,69,11,88,0x546378);
  for(const [y,v] of [[56,'F'],[169,'E']])type(398,y,v,11,sea,ice);
  for(let k=0;k<=7;k++)rect(598,176-k*19,37,1,0x7292b0);
  rect(631,38,4,30,0xdb352e);
  type(494,191,'MPH',12,sea,ice);
  type(604,191,'X1000',10,sea,ice);
  type(534,23,'BRONCO',13,sea,ice);
  rect(374,204,276,36,0x071422);
  for(const [i,letter] of [...'PRNDM'].entries())type(450+i*31,221,letter,14,0x7a899c);
  for(let i=0;i<170;i++)rect(815+i,8,1,232,mix(0x152740,0x06090e,i/170));
  type(900,24,'TRAIL',12,0xebf6fd);
  inclinometer(p,true);
  rect(815,204,170,36,0x071422);
  type(873,221,'GEAR',11,ice);
}

function lunar(p){
  const {arc,stroke,rect,type,disk}=p;
  const blue=0x24c5e7,amber=0xf1a345,ash=0xd7d6cd;
  for(const s of [-1,1]){
    const x=512+s*99,a=Math.PI*.5*s;
    for(const r of [105,114])arc(512,118,r,a-.785,a+.785,0xa9a79d,1.6,.75);
    arc(512,118,110,a-.77,a+.77,0x17242b,7);
    for(let i=0;i<5;i++)for(let j=-4;j<=4;j++){
      if(i+Math.abs(j)<6)disk(512+s*(58+i*6),110+j*8,1.9,s<0?blue:amber,.22);
    }
    const c=s<0?blue:amber;
    stroke([[x,204],[x-s*21,204],[x-s*30,196]],c,1.8);
    type(x-s*16,215,s<0?'SOC':'CHG',10,c);
  }
  type(463,34,'100',10,ash);
  type(570,34,'PWR',10,ash);
  type(512,152,'MPH',11,ash);
  type(511,218,'GEAR',8,amber);
  for(let i=0;i<5;i++)arc(124,109,18+i*15,-Math.PI,Math.PI,0x54697b,1);
  rect(50,109,148,1,0x627787);
  stroke([[124,34],[124,184]],0x627787,1);
  for(const a of [-1,1])rect(124+a*69-3,107,6,4,amber);
  type(124,209,'PITCH  /  ROLL',11,ash);
  type(900,51,'BATTERY',15,ash);
  rect(834,71,132,1,0x556675);
  rect(834,147,132,1,0x556675);
  type(900,171,'PERCENT',10,blue);
  type(900,211,'ELECTRIC',10,ash);
}

function strada(p){
  const {rect,type,disk,arc,stroke,polar,fill}=p;
  const silver=0xceced9,white=0xfcfcff,red=0xe5303c;
  for(const [x,w] of [[7,234],[413,198],[801,198]]){
    rect(x,8,w,232,0x100d16);
    grid(p,x,8,w,232,21,0x938fa5);
  }
  // The tach scale wraps the transmission and road speed, rather
  // than carrying a conventional needle hub over the centre numeral.
  disk(124,124,111,0x120f19);
  for(const r of [77,103,109])arc(124,124,r,-2.22,2.22,silver,r===109?3:1.5);
  for(let i=0;i<50;i++){
    const a=-2.22+.0888*i;
    arc(124,124,90,a,a+.058,i>41?red:0x383443,22,.77);
  }
  for(let i=0;i<=8;i++){
    const angle=(i-4)*.548;
    const xy=polar(124,124,89,angle);
    disk(...xy,12.7,i>=7?red:0x282331);
    type(...xy,i,17,white,i>=7?red:0x282331);
  }
  type(124,78,'X1000',8,white);
  type(124,197,'MPH',9,white);
  stroke([[15,222],[38,211],[211,211],[233,222]],silver,2);
  type(124,224,'PERFORMANTE',12,silver);
  for(const side of [-1,1]){
    const a=124+side*59;
    fill([[a,119],[a-side*31,119],[a-side*36,132],[a,132]],0x776f7c);
  }
  type(512,39,'STRADA',13,white);
  for(const [y,caption] of [[85,'ENERGY'],[160,'ROAD SPEED']]){
    type(512,y-17,caption,11,white);
    rect(438,y,148,11,0x21212b);
    for(let i=0;i<=10;i++)rect(438+14.75*i,y+12,1,i%5?4:8,silver);
  }
  for(const [i,c] of [0x22bc54,white,red].entries())rect(482+20*i,213,20,3,c);
  inclinometer(p,false);
  stroke([[813,210],[834,220],[969,220],[989,210]],silver,2);
}

// Twin 140 mph and 100 percent instruments. The lower arcs run
// independently of the needles so recovery still shows at zero drive.
function eqScreen(p){
  const {arc,disk,polar,type,rect,stroke,fill}=p;
  const blue=0x416dff,bright=0xa2ceff,sky=0xc6e4ff,ink=0x060f27;
  const horizon=x=>{
    for(let i=0;i<232;++i){
      const color=i<107?mix(0x050814,0x406bb5,(i/106)**4):
        mix(0x040913,0x122d5a,Math.exp(-((i-107)/25)));
      rect(x,8+i,232,1,color);
    }
  };
  horizon(396);
  for(let j=0;j<6;++j)rect(408,130+j*14,208,1,0x47adce,.4);
  fill([[483,117],[541,117],[601,218],[423,218]],0x155574,.48);
  for(const s of [-1,1])stroke([[512+29*s,117],[512+89*s,218]],0xacc4dd,.58);
  type(512,54,'ECO DISPLAY',11,sky);
  type(512,148,'MPH',10,sky);
  for(let i=-2;i<3;i++)disk(512+i*16,175,4,0x0d433d);
  arc(512,192,16,-2.3,2.3,0x16d1a0,1,.76);
  type(512,222,'G 580',11,0x48ccff);
  for(const [j,d] of gauges.g580.entries()){
    const x=j?900:124,y=124;
    horizon(x-116);
    disk(x,y,114,ink,.88);
    for(const [r,w,a] of [[112,1,.56],[55,21,.06],[55,12,.1],[55,7,.33],[55,3,.95]])
      arc(x,y,r,-2.304,r===112?3.98:2.304,blue,w,a);
    arc(x,y,55,-2.304,2.304,bright,1.3,.92);
    arc(x,y,108,2.42,3.866,0x23386b,5);
    const n=d.maximum/d.step;
    for(let i=0;i<=4*n;i++){
      const a=lerp(-2.304,2.304,i/(4*n));
      stroke([polar(x,y,108,a),polar(x,y,i%4?106:104,a)],i%4?blue:sky,1.5);
      if(i%4===0){
        const [tx,ty]=polar(x,y,87,a);
        type(tx,ty,i/4*d.step,11.6,sky,ink);
      }
    }
    type(x,y-34,d.unit,10,sky,ink);
    type(x,210,j?'CHARGE':'BATTERY',8.5,bright,ink);
  }
}

function legacyDial(p,x,d,style){
  const {disk,rect,type,arc,stroke,polar,fill}=p;
  const white=0xe6ecf0,subaru=style==='subaru22b',npr=style==='earthcruiser';
  const civic=style==='sedan',van=style==='van';
  const bg=subaru?0xdee1e4:0x0d1119,ink=subaru?0x17202e:white,red=0xc32128;
  const y=124,rpm=d.unit==='RPM';
  const step=npr&&!rpm?10:d.step,n=d.maximum/step;
  const range=npr?1.842:van?2.145:2.304;
  disk(x,y,115,civic?bg:0x323940);
  disk(x,y,112,bg);
  if(civic)arc(x,y,109,-range,range,x===124?ink:0x888d94,x===124?1.8:1);
  const at=t=>-range+2*range*t;
  if(rpm&&d.limit){
    const start=at(d.limit/d.maximum);
    if(subaru){
      for(let i=0;i<22;i++)arc(x,y,62,lerp(start,range,i/22),lerp(start,range,(i+.5)/22),red,4);
    }else if(!van)arc(x,y,npr?93:103,start,range,red,npr?4:11);
  }
  const small=van?(rpm?5:4):npr?(rpm?4:2):rpm?10:civic?20:10;
  for(let i=0;i<=n*small;++i){
    const a=at(i/(n*small)),major=i%small===0;
    const color=rpm&&i*d.maximum/(n*small)>=d.limit&&!civic?(van?0xf47418:red):ink;
    const inner=major?van?91:95:i*2%small===0?99:102;
    stroke([polar(x,y,107,a),polar(x,y,inner,a)],color,major?3:van?1.6:1.08);
    if(!major)continue;
    const [u,v]=polar(x,y,van?76:84,a);
    type(u,v,Math.round(i/small*step*(van&&rpm?10:1)),van?13:npr?12:14,color,bg);
    if(npr&&!rpm&&i>0){
      const b=at(i/small*20/(1.609344*d.maximum));
      if(b<range)type(...polar(x,y,61,b),i/small*20,7.5,0xa8b5cb,bg);
    }
  }
  if(subaru){
    rect(x-28,82,56,12,ink);
    type(x,88,rpm?'X1000':'KM/H',9,white,ink);
    if(rpm){
      type(x,165,'STI',11,0xbf2747,bg);
      fill([[x-51,216],[x-29,179],[x+29,179],[x+51,216],[x+29,229],[x-29,229]],0x1d2227);
      stroke([[x-13,197],[x+13,197]],0x33373c,5);
    }
  }else if(van){
    type(x-57,150,rpm?'X100':'MPH',8,ink,bg);
    if(rpm){
      arc(x,184,33,-1.05,1.05,ink,2);
      for(let j=0;j<=8;j++){
        const a=-1.05+2.1*j/8;
        stroke([polar(x,184,33,a),polar(x,184,j%4===0?27:30,a)],ink,1.45);
      }
      type(x-29,179,'0',8,white);
      type(x+29,179,'1',8,white);
      type(x+21,195,'DIESEL',6,white);
    }
  }else{
    type(x,npr?81:57,rpm?'X1000':'MPH',9,ink,bg);
    if(npr&&!rpm)type(x,94,'KM/H',7,white,bg);
    if(civic&&rpm){
      // Plan view used by the multi-information display.
      fill([[x-18,83],[x+18,83],[x+23,108],[x+22,157],[x+17,169],[x-17,169],[x-22,157],[x-23,108]],0x66707a);
      rect(x-17,101,34,48,0x16232b);
      for(const side of [-1,1])for(const h of [108,141])rect(x+side*10-6,h,12,14,0x8995a2);
      for(const h of [113,122,131,140])rect(x-46,h,9,6,0x6e7276);
    }
  }
  if(!rpm&&(subaru||npr)){
    rect(x-46,161,92,26,0x0a1114);
    rect(x-44,163,88,22,subaru?0x9aad92:0xefe9cd);
    type(x-28,174,'TRIP',7,0x152520,0xaaba9f);
  }
  if(!civic){
    disk(x,y,subaru?18:11,subaru?0x23252d:0x131622);
    disk(x,y,subaru?14:8,0x454b52);
  }
}
function earlierDisplays(p,style,a,b){
  legacyDial(p,124,a,style);
  legacyDial(p,900,b,style);
  const {disk,type,arc,rect,polar,stroke}=p;
  const white=0xeeeef0,ink=0x0b141b;
  if(style==='subaru22b'){
    for(const x of [398,626]){
      const fuel=x<500;
      disk(x,124,112,0x34383d);
      disk(x,124,102,0xe1e2e3);
      arc(x+19,154,84,-1.42,.26,ink,5);
      for(let i=0;i<=4;i++){
        const a=-1.42+i*.42;
        stroke([polar(x+19,154,86,a),polar(x+19,154,i%2?78:70,a)],ink,6);
      }
      type(x-62,171,fuel?'E':'C',18,ink);
      type(x+61,75,fuel?'F':'H',18,ink);
      if(!fuel){
        arc(x+19,154,78,.02,.26,0xb11707,14);
        stroke([[x+19,154],[x-21,93]],0xe0371f,5);
      }
      disk(x+19,154,26,ink);
    }
  }else if(style==='earthcruiser'){
    const lcd=0x56f0ad;
    rect(278,20,468,208,0x111d29);
    rect(295,36,430,176,0x080f15);
    type(354,89,'MPH',26,lcd);
    type(593,89,'GEAR',18,lcd);
    for(const [y,label] of [[65,'F'],[186,'E']])type(676,y,label,21,lcd);
    for(let j=0;j<5;++j)rect(638,79+j*19,49,14,0x164333);
    for(const [i,letter] of [...'PRND21'].entries())type(334+i*46,175,letter,28,0x23865d);
  }else if(style==='van'){
    const amber=0xffc04a;
    for(let y=10;y<239;y++){
      const color=mix(0x773703,0xb96d04,Math.sin(y*.0128)**2);
      rect(452,y,120,1,color);
    }
    rect(452,152,120,5,ink);
    type(512,40,'TRIP MI',10,amber,0xb06403);
    type(512,124,'MPH',10,amber,0xb06403);
    for(const [i,letter] of [...'PRND'].entries())type(475+i*25,216,letter,15,amber,0x844403);
    type(479,179,'GEAR',10,amber,0xa75303);
  }else{
    type(512,86,'MPH',10,white);
    type(512,126,'NORMAL',10,white);
    type(475,148,'MI',9,white);
    for(const [i,c] of ['E','F'].entries())type(453+118*i,221,c,10,white);
    for(let i=0;i<8;++i)rect(465+12*i,219,9,4,0x262d37);
    rect(465,209,93,1.6,0x858890);
    rect(465,209,6,2,0xd91914);
    rect(511,209,2,4,white);
  }
}

export function instrumentArt(style,width=2048){
  const print=surfacePrint(width,width/2,1024,0x05080e);
  const p=painter(print);
  const [a,b]=gauges[style];
  if(['van','earthcruiser','sedan','subaru22b'].includes(style))earlierDisplays(p,style,a,b);
  else if(style==='g580')eqScreen(p);
  else if(style==='hummer')lunar(p);
  else if(style==='urus')strada(p);
  else if(style==='bronco'){
    dial(p,124,a,style);
    fordScreen(p);
  }else{
    dial(p,124,a,style);
    dial(p,900,b,style);
    central(p,style);
  }
  centreStack(p,style);
  lowerKeys(p,style);
  print.grain(.024);
  return print;
}
