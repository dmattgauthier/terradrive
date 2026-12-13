// The two 187 x 100 fields of the cabin atlas are small. Keep a single
// drawing for the contact faces and the key tooling. Coordinates here
// are viewed by the driver and increase down and right in the artwork.
import {T,mesh} from './body-surface.mjs';
import {roundRect,relief} from './formed-trim.mjs';

const jl=[
  [[62,17,108,28,'up'],[24,49,32,33,'left'],[62,49,39,33,'OK'],[100,49,32,33,'right'],
   [62,81,108,28,'down'],[152,17,51,28,'pick'],[152,49,51,33,'voice'],[152,81,51,28,'hang']],
  [[34,17,51,28,'close'],[34,49,51,33,'cruise'],[34,81,51,28,'far'],[126,17,108,28,'SET+'],
   [91,49,38,33,'CANC'],[128,49,30,33,'cruise'],[163,49,33,33,'RES'],[126,81,108,28,'SET-']]
];
const ford=[
  [[31,18,49,28,'SET+'],[31,50,49,31,'CAN/RES'],[31,82,49,28,'SET-'],
   [85,50,53,31,'cruise'],[144,50,59,31,'lane'],[96,82,51,27,'quiet'],[151,82,52,27,'loud']],
  [[37,18,55,28,'phone'],[95,18,52,28,'voice'],[36,50,53,31,'menu'],[92,50,52,31,'back'],
   [37,82,55,27,'prev'],[95,82,52,27,'next'],[156,18,49,28,'up'],[156,50,49,31,'OK'],[156,82,49,28,'down']]
];
const civic=[
  [[51,15,84,23,'prev'],[139,15,84,23,'next'],[34,47,50,36,'VOL'],[91,47,57,36,'bar'],
   [152,47,58,36,'SOURCE'],[34,82,50,28,'home'],[91,82,57,28,'scroll'],[152,82,58,28,'voice']],
  [[48,15,78,23,'cruise'],[136,15,90,23,'CANCEL'],[37,47,56,36,''],
   [96,47,56,36,'bar'],[154,47,54,36,'RES/SET'],[50,82,82,28,'far'],[138,82,85,28,'lane']]
];
const gmc=[
  [[30,50,46,81,'cruise'],[88,19,61,24,'RES+'],[88,50,61,34,'bar'],[88,81,61,24,'SET-'],
   [153,21,55,28,'voice'],[153,51,55,26,'far'],[153,81,55,26,'cancel']],
  [[32,28,48,42,'phone'],[32,73,48,42,'mute'],[78,50,34,81,'left'],
   [119,18,41,26,'up'],[119,50,41,32,'scroll'],[119,82,41,26,'down'],[162,50,36,81,'right']]
];
const performante=[
  [[45,26,66,37,'back'],[126,26,90,37,'menu'],[27,71,32,47,'prev'],
   [67,71,42,47,'scroll'],[107,71,32,47,'next'],[153,71,55,47,'VIEW']],
  [[60,26,86,37,'voice'],[140,26,66,37,'phone'],[34,71,53,47,'star'],
   [79,71,32,47,'prev'],[119,71,42,47,'scroll'],[159,71,32,47,'next']]
];
const eq=[
  [[94,20,174,33,'cluster'],[94,76,175,42,'limiter']],
  [[94,20,174,33,'media'],[94,76,175,42,'sound']]
];
const squared=[
  [[34,20,49,31,'back'],[91,20,55,31,'touch'],[152,20,58,31,'home'],
   [36,53,55,25,'RES'],[95,53,55,25,'SET+'],[154,53,54,25,'cruise'],
   [36,83,55,29,'CNL'],[95,83,55,29,'bar'],[154,83,54,29,'far']],
  [[35,20,54,31,'home'],[95,20,55,31,'touch'],[153,20,51,31,'back'],
   [35,53,54,25,'voice'],[95,53,55,25,'VOL'],[153,53,51,25,'pick'],
   [35,83,54,29,'star'],[95,83,55,29,'scroll'],[153,83,51,29,'hang']]
];
const tandem=[
  [[94,15,164,24,'brace'],[74,41,58,21,'up'],[74,86,58,21,'down'],
   [30,63,27,31,'left'],[75,63,37,19,'OK'],[119,63,27,31,'right'],[159,63,39,66,'back']],
  [[94,15,164,24,'brace'],[28,63,39,66,'mute'],[78,47,53,32,'pick'],
   [78,81,53,30,'hang'],[142,47,69,32,'plus'],[142,81,69,30,'minus']]
];

// Centre in mm, face dimensions, change in depth and taper toward
// the leather. Width and height exclude the cast surround.
const dimensions={
  jeep:[114,2,71,40,0,.005,jl],
  bronco:[116,5,67,54,-1.9,-.212,ford],
  sedan:[115,6,63,45,1,.003,civic],
  hummer:[120,4,68,48,-.7,-.042,gmc],
  urus:[114,11,68,37,-4.6,-.21,performante],
  g580:[117,4,71,63,-1.9,-.073,eq],
  g63:[117,5,69,53,-4.7,-.114,squared],
  g63six:[119,27,61,45,2,-.04,tandem]
};

function layout(style,hand){
  const row=dimensions[style];
  return row?row[6][hand]:[];
}

// X in the body builder points to the driver's left, Z away from
// the driver. Positive emboss on each switch faces the driver.
export function thumbControls(w,m,side){
  const {style}=m;
  const hand=side>0?1:0;
  const [cx,cy,width,height,shear,taper]=dimensions[style];
  function point(u,v,d){
    const t=side*(u-93.5)/93.5;
    const x=side*cx+width*(u-93.5)/187;
    const y=cy+shear*t+height*(v-50)/100*(1+t*taper);
    return [-.001*x,.001*y,-d];
  }
  const mould=style==='g580'||style==='g63'||style==='urus'||style==='sedan'?m.piano:m.trim;
  const surround=style==='sedan'||style==='urus'?m.piano:style==='jeep'?m.trim:m.alloy;
  // Individual bridges leave an open slot between the EQ touch strips.
  const shelves=style==='g580'?[[80,40],[24,49]]:[[50,104]];
  for(const [v,h] of shelves){
    const extra=style==='g63six'?13:style==='bronco'?11:7;
    const outer=roundRect(93.5,v,187+extra,h+6,Math.min(h*.41,20),6);
    relief(w,surround,'handwheel-thumb-trim',point,outer,.010,.021,.053);
    relief(w,mould,'handwheel-thumb-pad',point,roundRect(93.5,v,187,h,Math.min(h*.40,15),6),.0208,.0245,.036);
  }
  for(const [i,[u,y,du,dv,legend]] of layout(style,hand).entries()){
    const v=100-y;
    const radius=Math.min(6,.19*du,.26*dv);
    const name='thumb-key-'+hand+'-'+i;
    const metal=legend==='brace',roller=legend==='scroll'||legend==='bar';
    const key=relief(w,metal?m.alloy:mould,name,point,roundRect(u,v,du,dv,radius,4),.0242,
      roller?.0258:metal?.0288:.0276,metal?.118:.052);
    key.userData.engraving=legend;
    if(!metal){
      key.material=m.instruments;
      const uv=key.geometry.attributes.uv;
      for(let j=0;j<uv.count;j++){
        uv.setXY(j,(612+hand*213+uv.getX(j))/1024,1-(485-uv.getY(j))/512);
      }
    }
    if(roller){
      const dial=legend==='scroll';
      const span=width*du/187*.00075;
      const length=Math.min(span,dial?.014:.016);
      const r=dial?.0034:.0023;
      const drum=mesh(w,new T.CylinderGeometry(r,r,length,24),dial?m.trim:m.alloy,point(u,v,.0271));
      drum.rotation.z=Math.PI/2;
      drum.name='thumb-roller';
      const ring=new T.CylinderGeometry(r+.00028,r+.00028,.00046,14,1,true);
      if(dial)for(let j=-5;j<=5;j++){
        const band=mesh(drum,ring,m.alloy,[0,j*length/12,0]);band.name='roller-reed';
      }
    }
  }
}

function legend(p,k,x,y,tone,back){
  const {rect,stroke,disk,arc,fill,type}=p;
  const d=(x1,y1,w,h,c=tone)=>rect(x+x1,y+y1,w,h,c);
  const text=(s,a=0,b=0,size=10,c=tone)=>type(x+a,y+b,s,size,c,back);
  const loop=(points,c=tone,r=1.75)=>stroke(points.map(([a,b])=>[x+a,y+b]),c,r);
  const white=0xd6e2ee,ice=0x9ed8ef;
  const plus=(a,b,both=true)=>{d(a-4.5,b-1,9,2);if(both)d(a-1,b-4.5,2,9);};
  const arrow=(a,b,angle,scale=1)=>{
    const points=[[-5,3],[0,-4],[5,3],[-5,3]].map(([u,v])=>[
      a+scale*(u*Math.cos(angle)-v*Math.sin(angle)),b+scale*(u*Math.sin(angle)+v*Math.cos(angle))]);
    loop(points,tone,1.5);
  };
  const handle=(c,a=0,b=0)=>{
    loop([[-7,3],[-7,-1],[-3,-3],[3,-3],[7,-1],[7,3]].map(([u,v])=>[a+u,b+v]),c,2.5);
    d(a-8,b+1,5,3,c);d(a+3,b+1,5,3,c);
  };
  const house=(a,b)=>{
    loop([[a-7,b],[a,b-6],[a+7,b],[a+5,b],[a+5,b+5],[a+1,b+5],
      [a+1,b+1],[a-1,b+1],[a-1,b+5],[a-5,b+5],[a-5,b],[a-7,b]]);
  };
  const backKey=(a,b)=>loop([[a,b-4],[a-5,b],[a,b+4],[a-5,b],[a+5,b],[a+6,b+4],[a+4,b+6],[a,b+6]]);
  const car=(a,b)=>{
    loop([[a-8,b+2],[a-7,b-3],[a-4,b-6],[a+4,b-6],[a+7,b-3],[a+8,b+2],[a-8,b+2]]);
    d(a-6,b-2,12,1.5);d(a-8,b+2,3,3);d(a+5,b+2,3,3);
  };
  const talk=(a,b)=>{
    arc(x+a-4,y+b,6,-Math.PI,.98,tone,1.8);loop([[a+1,b-4],[a+3,b],[a+1,b+5],[a-2,b+5]]);
    for(const r of [6,10])arc(x+a,y+b,r,.98,2.22,tone,1.5);
  };
  const icon=['up','right','down','left'].indexOf(k);
  if(icon>=0)return arrow(0,0,icon*Math.PI/2);
  switch(k){
    case 'bar':case 'scroll':case 'brace':case '':break;
    case 'touch':
      for(const i of [-1,1]){d(-10,i*8,20,1.5);d(i*10,-7,1.5,15);}break;
    case 'pick':case 'hang':case 'phone':
      handle(k==='pick'?0x62d494:k==='hang'?0xe16a65:white);
      break;
    case 'voice':talk(0,0);break;
    case 'home':house(0,0);break;
    case 'menu':for(let j=-1;j<=1;j++)d(-8,j*5,16,2);break;
    case 'back':backKey(0,0);break;
    case 'cruise':case 'cancel':
      arc(x,y+3,8,-2.1,2.1,white,1.7);
      loop([[0,4],[6,-6]],ice,2);disk(x,y+3,2,tone);
      if(k==='cancel')loop([[-8,-6],[7,7]],ice);break;
    case 'close':case 'far':case 'lane':
      car(0,-1);
      if(k==='lane')for(const a of [-1,1])loop([[a*14,9],[a*11,-8]]);
      else{d(-6,6,12,1.6);if(k==='far')d(-9,9,18,1.6);}
      break;
    case 'star':{
      const chain=Array.from({length:10},(_,j)=>p.polar(x,y,j%2?3.6:8,j*Math.PI/5));
      fill(chain,tone);break;
    }
    case 'prev':case 'next':{
      const a=k==='next'?1:-1;
      arrow(0,0,a*Math.PI/2);d(6*a-1,-5.5,2,11);break;
    }
    case 'loud':case 'quiet':case 'mute':
      loop([[-10,-3],[-7,-3],[-3,-7],[-3,7],[-7,3],[-10,3],[-10,-3]]);
      if(k==='mute'){loop([[2,-4],[9,4]]);loop([[9,-4],[2,4]]);}
      else plus(6,0,k==='loud');
      break;
    case 'CAN/RES':text('CAN',0,-6,8);d(-11,-.7,22,1.4);text('RES',0,6,8);break;
    case 'VOL':case 'RES/SET':
      text(k==='VOL'?'VOL':'RES',-4,-7,8);text(k==='VOL'?'VOL':'SET',-4,7,8);
      plus(12,-7);plus(12,7,false);break;
    case 'plus':case 'minus':plus(0,0,k==='plus');break;
    case 'SET+':case 'RES+':text(k.slice(0,3),-5,0,9);plus(11,0);break;
    case 'cluster':case 'media':{
      const a=k==='media'?-1:1;
      backKey(-49*a,0);house(49*a,0);text('OK',0,0,8);
      for(let i=0;i<4;i++){
        const b=Math.PI*i/2;
        arrow(13*Math.sin(b),-9*Math.cos(b),b,.65);
      }
      break;
    }
    case 'limiter':
      text('RES',-55,-9,8);text('CANCEL',-55,9,8);
      text('SET',-3,-9,8);text('SET',-3,9,8);plus(13,-9);plus(13,9,false);
      car(55,-8);text('ON/OFF',55,9,8);d(-12,-.75,24,1.5);break;
    case 'sound':
      talk(-56,-8);text('VOL',0,-8,8);handle(white,56,-8);
      text('FM',-56,8,8);plus(-11,8,false);plus(11,8);handle(ice,56,8);break;
    default:text(k,0,0,k.length>=5?8.5:10);
  }
}

export function thumbArt(p,style){
  const bg=style==='g580'||style==='g63'?0x111218:style==='sedan'?0x272b30:0x1b2028;
  for(let side=0;side<2;side++){
    const x=612+side*213;
    p.rect(x,385,187,100,bg);
    for(const [u,v,du,dv,key] of layout(style,side)){
      p.rect(x+u-du*.39,385+v-dv*.44,du*.78,1,0x687078,.33);
      legend(p,key,x+u,385+v,0xf0f4f9,bg);
    }
  }
}
