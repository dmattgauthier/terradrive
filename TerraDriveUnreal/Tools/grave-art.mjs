// Original airbrush work. X follows the panel toward the hood. The lettering
// is applied separately, so the opposite flank can use the same print without
// mirrored text. Millimetre origins on the wagon side are Z=-2.27 and Y=3.20.
import {profiles} from './casting.mjs';
import {surfacePrint} from './paint-raster.mjs';

const wave=(n,f)=>Array.from({length:n},(_,i)=>f(i/(n-1)));
function flowing(path,closed=false){
  const point=i=>path[closed?(i+path.length)%path.length:Math.max(0,Math.min(i,path.length-1))];
  const segments=closed?path.length:path.length-1,out=[];
  for(let j=0;j<segments;j++){
    const [a,b,c,d]=[j-1,j,j+1,j+2].map(point);
    for(let k=0;k<6;k++){
      const t=k/6;
      out.push(b.map((x,i)=>x+.5*t*((c[i]-a[i])+t*((2*a[i]-5*x+4*c[i]-d[i])+
        t*(-a[i]+3*x-3*c[i]+d[i])))));
    }
  }
  out.push(point(segments));
  return out;
}

function spectre(p,x,y,scale=1){
  const {ellipse,fill,stroke,random}=p;
  const f=(u,v)=>[x+scale*(u-.035*v),y+scale*v];
  const shape=(path,color,alpha=1)=>fill(flowing(path.map(q=>f(...q)),true),color,alpha);
  const glint=(path,color,w,a=1,b=0)=>stroke(flowing(path.map(q=>f(...q))),color,w*scale,a,b);
  const cloud=(u,v,w,h,c,a)=>ellipse(...f(u,v),w*scale,h*scale,c,a,1);
  const black=0x060712,bone=0xe1e0fa,white=0xf7fcff,mid=0x8d84b8;
  cloud(0,20,334,324,0x9047cb,.80);
  cloud(0,0,298,295,0xc47aff,.77);
  const dome=[[-197,2],[-232,-68],[-209,-154],[-120,-223],[-44,-224],
    [25,-244],[115,-212],[189,-192],[222,-128],[219,-65],[190,-5],
    [165,52],[119,90],[104,145],[54,142],[0,164],[-73,146],[-116,158],[-146,87]];
  glint([...dome,dome[0]],0x512575,39,.64,1);
  shape(dome,mid);
  cloud(8,-112,212,122,0xe9efff,.86);
  cloud(28,12,129,128,0xe1dbff,.84);
  for(const s of [-1,1]){
    const pair=a=>a.map(([u,v])=>[s*u,v]);
    const rift=pair([[7,-214],[43,-197],[85,-213],[149,-182],[192,-151],[212,-98],
      [199,-12],[247,62],[309,95],[331,137]]);
    glint(rift,0xddd7ff,36,.28,1);
    glint(rift,bone,10,.75,.93);
    for(let i=0;i<4;i++){
      const trail=flowing(pair([[192-i*6,-50],[203-i*15,6],[252-i*26,53+i*21],
        [315-i*29,85+i*25],[363-i*21,109+i*28],[359+i*9,147+i*20]]).map(a=>f(...a)));
      stroke(trail,0x4b2970,27,.43,.91);
      stroke(trail,0xada0de,t=>scale*15*(1-t*.89),.41,.95);
    }
    const orbit=pair([[23,-57],[67,-87],[103,-105],[158,-108],[182,-81],
      [191,-40],[157,-4],[118,18],[74,11],[41,-11]]);
    glint([...orbit,orbit[0]],bone,26,.5,.85);
    glint([...orbit,orbit[0]],0x544472,14,.67,.81);
    shape(orbit,black);
    glint(pair([[21,-71],[87,-117],[139,-128],[177,-118]]),white,7,.9,.69);
    glint(pair([[32,10],[71,34],[123,41],[158,17]]),0xd6bcf6,21,.62,1);
    glint(pair([[60,50],[96,59],[144,78],[183,114],[249,155]]),0x50377b,17,.55,.91);
    glint(pair([[59,58],[105,89],[135,131],[192,193],[254,207]]),0xc4aeec,10,.54,.85);
    glint(pair([[22,-95],[39,-125],[35,-168],[75,-191],[111,-198]]),0x48376b,19,.4,1);
    glint(pair([[10,-103],[25,-143],[16,-174],[60,-199]]),bone,9,.72,.86);
    for(let i=0;i<11;i++){
      const t=.9+random()*.8;
      const start=64+i*10;
      glint(pair([[start,-149],[start+t*7,-157],[start+9,-177],[start+13,-179]]),mid,2,.4,1);
    }
  }
  const nose=[[-38,63],[-23,24],[-9,2],[1,-20],[15,11],[37,55],[20,77],[0,54],[-19,78]];
  glint([...nose,nose[0]],white,12,.64,.91);
  shape(nose,black);
  shape([[-154,146],[-100,124],[-47,109],[0,118],[68,102],[113,126],
    [151,143],[108,146],[36,183],[-48,171],[-104,163]],black);
  for(let i=-6;i<=6;i++){
    const u=i*18,v=131+Math.abs(i)*3+random()*4;
    const h=15+random()*18;
    shape([[u-8,v-h],[u+6,v-h-5],[u+8,v-6],[u+1,v+1],[u-6,v-4]],bone);
    shape([[u-7,v+24],[u+5,v+20],[u+7,v+43],[u-6,v+41]],mid);
    glint([[u-4,v-h+3],[u-3,v-6]],white,4,.8,.8);
    glint([[u+3,v+24],[u+4,v+52]],white,3,.41,.8);
  }
  glint([[-54,-213],[-61,-168],[-40,-150],[-47,-136],[-30,-121]],0x362351,3,.83);
  glint([[-61,-168],[-82,-165],[-90,-143]],0x493169,2);
}

function moon(p,x,y){
  const {ellipse,fill,stroke,random}=p;
  const local=points=>points.map(([u,v])=>[x+u,y+v]);
  const shadow=0x0b0915;
  const shape=(c,path)=>fill(local(path),c);
  ellipse(x,y,299,284,0x9e37ef,.96,1);
  ellipse(x,y,241,238,0x59358b,.94,.34);
  ellipse(x,y,207,211,0xbcafd4,1,.07);
  ellipse(x-9,y-16,195,196,0xf1eafa,.96,.4);
  for(let j=0;j<99;j++){
    const r=random()*158,t=random()*6.28;
    ellipse(x+Math.cos(t)*r,y+Math.sin(t)*r,12+random()*46,13+random()*32,0x8f84b1,.06,1);
  }
  shape(shadow,[[-135,163],[-90,124],[-31,114],[-13,77],[37,68],[105,94],[139,138],
    [69,193],[2,215],[-80,207]]);
  // A twisted bare tree and a steep, multi-story house in silhouette.
  const tree=(u,v,t,dist,r,k)=>{
    const branch=[[u,v]];
    for(let j=0;j<4;j++){
      t+=(random()-.5)*.64;
      u+=Math.cos(t)*dist*.25;v+=Math.sin(t)*dist*.25;
      branch.push([u,v]);
    }
    stroke(local(branch),shadow,a=>r*(1-.53*a));
    if(k>0){
      tree(u,v,t+.34+random()*.26,dist*.734,r*.54,k-1);
      tree(u,v,t-.40-random()*.32,dist*.746,r*.56,k-1);
    }
  };
  tree(-79,136,-1.74,113,17,4);
  tree(-83,100,-.96,87,10,3);
  tree(-59,151,-2.34,109,9,3);
  shape(shadow,[[-25,96],[-31,21],[-53,23],[-9,-43],[23,-22],[31,-77],[64,-89],
    [86,-12],[125,-5],[164,48],[135,44],[125,115]]);
  shape(0x181828,[[-28,29],[-1,-25],[24,18],[29,90],[-16,98]]);
  shape(0x1a2032,[[36,-66],[58,-62],[75,80],[31,95]]);
  shape(0x15151e,[[81,41],[114,4],[138,47],[123,93],[87,85]]);
  for(const [a,b,h] of [[-6,16,72],[47,-63,102],[117,41,64]]){
    shape(shadow,[[a-46,b+9],[a-15,b-h*.52],[a,b-h],[a+13,b-h*.45],[a+48,b+11]]);
    shape(0xb22422,[[a-37,b],[a,b-h+8],[a+24,b-16],[a-2,b-34]]);
    stroke(local([[a,b-h-11],[a,b-h+8]]),shadow,3);
    for(const t of [-1,1]){
      ellipse(x+a+8*t,y+b+20,26,25,0x84d31e,.54,1);
      shape(0xf0db31,[[a+7*t-4,b+9],[a+7*t+3,b+8],[a+7*t+4,b+26],[a+7*t-4,b+26]]);
    }
  }
  for(let i=0;i<7;i++){
    const u=-111+random()*230,v=-140+random()*74;
    stroke(local([[u-10,v-3],[u-3,v],[u,v+5],[u+3,v-1],[u+9,v-3]]),0x241735,3);
  }
}

function wisps(p,base,span,tint,amount,alpha){
  const {ellipse,random}=p;
  for(let i=0;i<amount;i++){
    const x=random()*3000,y=base(x)+(random()-.5)*span;
    const phase=random()*6.28,size=3+random()**2*24;
    const depth=random()*48+9;
    for(let k=0;k<24;k++){
      const t=k/23,u=t-.5,fade=Math.sin(t*Math.PI);
      const px=x+u*(60+5*size)+5*Math.sin(7*t+phase);
      const py=y+(6+depth*t)*Math.sin(t*4+phase)+4*Math.cos(t*18+phase);
      const r=size*(.55+fade*.74);
      ellipse(px,py,r*2.02,r,tint,alpha*fade*(.42+random()*.93),1);
    }
  }
}

function graveyard(p,sill){
  const {stroke,fill,ellipse,random}=p;
  const black=0x071514;
  const stone=(x,y,w,h,t)=>{
    const local=loop=>loop.map(([u,v])=>[x+u*w+h*t*v,y-v*h]);
    const arc=wave(20,a=>[Math.cos(a*Math.PI)*.5,.78+Math.sin(a*Math.PI)*.22]);
    const outer=local([[.5,0],...arc,[-.5,0]]);
    ellipse(x,y-h*.42,w*1.2,h,0x44d089,.47,1);
    stroke(outer,0x8ee39d,7,.6,.85);
    fill(outer,0x183a31);
    fill(local([[.37,0],...arc.map(([u,v])=>[u*.82-.04,v-.052]),[-.45,0]]),black);
    stroke(local([[-.4,.046],[-.41,.829],[-.28,.913],[-.136,.933]]),0x47945d,3,.91);
    if(random()<.38){
      stroke(local([[-.032,.742],[-.032,.191]]),0x5dba6e,5);
      stroke(local([[-.230,.561],[.159,.561]]),0x5dba6e,4);
    }else{
      for(let k=0;k<3;k++){
        const n=5+Math.floor(random()*4),width=.61/n;
        for(let i=0;i<n;i++){
          const u=-.34+i*width,v=.663-.145*k+.02*random();
          stroke(local([[u,v],[u+width*.07,v-.091],[u+width*.51,v-.076],[u+width*.63,v-.01]]),
            k===0?0x5ac160:0x337842,1.8);
        }
      }
    }
    for(let j=0;j<8;j++){
      const u=random()-.5;
      stroke(local([[u,-.03],[u-.011,.08],[u+.06,.14+random()*.08]]),0x488252,2);
    }
  };
  for(let row=0;row<3;row++){
    const horizon=x=>sill(x)-(2-row)*(48+80*Math.min(1,x/1120))-16;
    for(let x=69;x<2940;){
      const w=(40+row*24)+random()*(19+row*9);
      const y=horizon(x)+(random()-.5)*83;
      if((x>950||row===2&&x>310)&&(x<2360||x>2810||row===2)){
        const base=y+Math.min(1,Math.max(0,(950-x)/370))*60;
        stone(x,base,w,w*(.81+random()*.56),(random()-.5)*.64);
        ellipse(x,base,w*.97,w*.31,0x61b996,.57,1);
      }
      x+=w*(1.35+random()*.62);
    }
    wisps(p,horizon,144,row===2?0x52af7f:0x87daba,125,.093);
    wisps(p,horizon,97,0xc0fbef,33,.128);
  }
}

function chequers(p,x,y){
  const cell=(u,v)=>[x+u*18+v*3,y+v*18+Math.sin(u*.43)*8-u*3];
  for(let i=0;i<10;i++)for(let j=0;j<5;j++)
    p.fill([cell(i,j),cell(i+1,j),cell(i+1,j+1),cell(i,j+1)],(i+j)%2?0xddddec:0x191924);
  const stripe=[cell(0,4),cell(5,1),cell(10,0)];
  p.stroke(stripe,0x1a1a29,32);
  p.stroke(stripe,0x97252d,16);
  p.stroke(stripe,0xf1e4d7,5);
}

export function drawPanel(sill,width=4096){
  const p=surfacePrint(width,width*.5,3000,0x090912);
  const {stroke,ellipse,random}=p;
  for(let j=0;j<64;j++){
    const x=100+random()*2100,y=390+random()*423;
    ellipse(x,y,300,162,0x3f205e,.21,1);
  }
  // Successive bands part around one another. Keep the lower side of the
  // swirl in shadow, with a soft inner penumbra and one fine lavender rim.
  for(let j=0;j<17;j++){
    const x=108+random()*2510,y=492+random()*370;
    const a=77+random()*165,b=182+random()*761;
    const start=random()*6.28,turn=random()*7+6,sign=j%2===0?1:-1,tilt=random()-.1;
    const line=wave(146,t=>{
      const u=t*turn+start,r=(t*.92+.08)*.57;
      return [x+b*r*Math.cos(u)+347*(t-.5),y+sign*a*r*Math.sin(u)+
        15*Math.cos(u*2.4)+72*(t-.5)*tilt+11*Math.sin(t*35)];
    });
    const taper=t=>Math.sin(Math.PI*t)**.35;
    stroke(line,0x070514,t=>51*taper(t),.33,.97);
    stroke(line,0x652a94,t=>26*taper(t),.35,.96);
    stroke(line,0x9f4fd6,t=>taper(t)*(2.3+7*t),.47,.96);
  }
  wisps(p,()=>692,455,0x681e9f,252,.083);
  for(let k=0;k<32;k++){
    const z=random()*3000;
    ellipse(z,sill(z),250,257,0x065432,.46,1);
  }
  graveyard(p,sill);
  moon(p,2602,912);
  for(let i=0;i<123;i++){
    const x=2401+random()*400,y=1043+random()*95;
    ellipse(x,y,32+random()*113,8+random()*34,0x71d1a8,.132,1);
  }
  for(let i=0;i<115;i++){
    const x=random()*2920,y=sill(x)-random()*166;
    const n=random()*145;
    const path=wave(26,u=>[x+u*n,y+11*Math.cos(6.6*u)+9*u*Math.cos(15*u)]);
    stroke(path,0xb4fae1,t=>11*Math.sin(t*Math.PI),.093,.86);
  }
  chequers(p,77,723);
  spectre(p,1497,441,.992);
  for(let i=0;i<1500;i++){
    const x=random()*3000,y=random()*1250;
    if(y>490&&y<sill(x))ellipse(x,y,1.6,1.7,0xd3efff,random()*.56,.88);
  }
  p.grain(.117);
  return p;
}

// Flat colour typography for painted panels, drawn from the same original
// outlines used to stamp raised type into the wheels.
function letters(p,word,x,y,width,height,ink,ground,lean=.144){
  const unit=width/((word.length-.08)*1.14);
  for(const [i,ch] of [...word].entries()){
    if(ch===' ')continue;
    const glyph=profiles[ch];
    const xy=([u,v])=>[x-width*.5+unit*(1.14*i+u+lean*v),y+(.5-v)*height];
    p.fill(glyph.outer.map(xy),ink);
    for(const hole of glyph.holes||[])p.fill(hole.map(xy),ground);
  }
}

function crossbones(p,x,y,r){
  const {fill,stroke}=p;
  for(const s of [-1,1]){
    const q=(u,v)=>[x+s*(u+.33*v)*r,y+(v-.31*u)*r];
    const edge=[[0,-16],[134,-20],[189,-30],[211,-54],[234,-62],[255,-50],[262,-27],
      [252,-7],[263,24],[254,51],[224,59],[193,31],[157,20],[0,16]];
    const poly=flowing([...edge,...edge.map(([u,v])=>[-u,-v])].map(w=>q(...w)),true);
    stroke(poly,0x351841,r*18);
    fill(poly,0xaba3b5);
    stroke(flowing([[-226,-36],[-196,-17],[-55,-8],[59,-9],[156,-12],[205,-26],[229,-45]].map(w=>q(...w))),0xfefbf8,14*r,.93,.44);
  }
}

export function drawFlag(width=1024){
  const p=surfacePrint(width,width*3/4,640,0x08090c);
  crossbones(p,316,322,.904);
  spectre(p,320,186,.663);
  for(let i=0;i<p.pixels.length;i+=3){
    const a=(p.pixels[i]+p.pixels[i+1]+p.pixels[i+2])/3;
    p.pixels[i]=Math.round(a*.991);
    p.pixels[i+1]=Math.round(a*.994);
    p.pixels[i+2]=Math.round(a);
  }
  p.grain(.069);
  return p;
}

export function drawRoof(width=2048){
  const p=surfacePrint(width,width,2400,0x080c10);
  const {ellipse,stroke,fill}=p;
  ellipse(1200,1755,803,583,0x542979,.63,1);
  for(const s of [-1,1]){
    // Gold pinstripe along the green fire, curling around the halo.
    const flame=path=>path.map(([x,y])=>[1200+s*x,y]);
    for(const j of [0,1,2,3]){
      const plume=flame([
        [270,2060],[396,2030-j*39],[543,1960-j*81],[522,1710-j*19],[612,1545-j*38],
        [647,1395-j*86],[591,1300-j*130],[661,1147-j*143],[678,993-j*116],
        [803,862-j*124],[838,510-j*118],[741,814-j*98],[630,1004-j*83],
        [596,1169-j*95],[520,1300-j*61],[461,1650-j*82],[439,1860-j*28]
      ].map(([x,y])=>[x+j*61,y]));
      const loop=flowing(plume,true);
      stroke(loop,0xf5bf35,14,.92,.36);
      fill(loop,j%2?0x2fb72a:0x1b8635);
    }
  }
  ellipse(1200,1781,526,522,0x40116a,.88);
  ellipse(1200,1781,505,504,0xb267eb);
  ellipse(1200,1781,495,494,0x100819);
  ellipse(1200,1770,480,470,0x8336b3,.85,1);
  crossbones(p,1200,1863,1.54);
  spectre(p,1200,1631,1.13);
  for(const [col,w,h] of [[0x130921,1270,154],[0xce2927,1230,129],[0xeeeae2,1211,97]]){
    letters(p,'BAD TO THE BONE',1200,2213,w,h,col,0x281033,.08);
  }
  p.grain(.027);
  return p;
}

// The exact team sponsor sheet differs between events. Use hand-lettered
// equipment labels on a similar staggered ground instead of a photo decal.
export function drawContingencies(width=2048){
  const p=surfacePrint(width,width/2,1800,0x30c630);
  const {fill,stroke,ellipse}=p;
  for(const s of [-1,1]){
    const panel=path=>path.map(([x,y])=>[900+s*x,y]);
    stroke(panel([[0,755],[282,608],[610,178],[810,171]]),0x106932,43,1,.39);
    fill(panel([[0,853],[872,313],[850,633],[573,819],[0,819]]),0x1c9229);
    for(let k=0;k<4;k++){
      stroke(panel([[77,845-k*36],[488,754-k*45],[884,619-k*63]]),0xb6ed36,12,.45,.40);
    }
  }
  const tag=(x,y,w,h,copy,base,ink,oval)=>{
    if(oval){
      ellipse(x,y,w/2,h/2,0x14181a);
      ellipse(x,y,w/2-3,h/2-3,base);
    }else{
      const corners=[[-.45,-.5],[.5,-.5],[.44,.5],[-.5,.5],[-.45,-.5]].map(([u,v])=>[x+u*w,y+v*h]);
      stroke(corners,0x10251c,4);
      fill(corners,base);
    }
    letters(p,copy,x,y,w*(oval?.728:.864),h*(oval?.514:.684),ink,base,.23);
  };
  const black=0x14151d,red=0xe5222a,blue=0x10529a,gold=0xffc900,white=0xfcfaf4;
  for(const s of [-1,1]){
    for(const [x,y,...art] of [
      [523,565,186,89,'V8',black,gold,true],
      [704,545,138,74,'RACE',red,white],[348,663,105,55,'BKT',white,0x00894f],
      [503,660,190,81,'OIL',blue,white,true],[697,638,178,68,'GEARS',white,black],
      [158,739,144,57,'4 X 4',gold,black],[379,739,211,56,'OFF ROAD',black,white],
      [587,736,154,47,'RPM',red,white],[513,470,183,74,'BKT',0x068646,white],
      [690,461,136,78,'V8',gold,black,true],
      [579,307,171,86,'JAM',black,gold]
    ])tag(900+s*x,y,...art);
  }
  tag(900,782,132,51,'BKT',white,0x01944d);
  p.grain(.026);
  return p;
}
