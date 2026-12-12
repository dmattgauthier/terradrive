// Lamp units are built at their final diameters. The separate housings
// and the guide around the EV grille follow the fitted production sheet.
import {line,lerp,surface,mappedPolygon} from './body-surface.mjs';
import {loft,oval,relief,roundRect,scaleLoop,turned} from './formed-trim.mjs';
import {moldedOptic,opticFace} from './vehicle-optics.mjs';
import {mercedesStar} from './mercedes-stars.mjs';

export function multibeam(g,m,s){
  const map=(x,y,d)=>[x,y,d];
  const ring=(mat,name,rings)=>turned(g,mat,'gclass-'+name,map,0,0,rings,{n:80});
  // Rolled housing, reflector and split guide. The two short dark breaks
  // in the ring sit on the projector axis.
  ring(m.gTrim,'lamp-seal',[[.109,-.040],[.109,-.013],[.106,-.005],[.094,-.004],[.089,-.015]]);
  ring(m.gSatin,'outer-bright-ring',[[.105,-.008],[.104,-.003],[.102,-.002],[.100,-.003],[.099,-.008]]);
  ring(m.chrome,'lamp-bowl',[[.093,-.012],[.088,-.009],[.084,-.011],[.076,-.018],[.054,-.026],[.031,-.033]]);
  relief(g,m.gBlackPanel,'gclass-recessed-reflector',map,oval(0,0,.074,.074,60),-.035,-.019,.13);
  for(const h of [-1,1]){
    const profile=[[.098,-.008],[.097,-.001],[.095,.001],[.092,.001],[.090,0],[.089,-.005]];
    surface(g,m.drl,48,profile.length-1,(u,v)=>{
      const a=lerp(.048,Math.PI-.048,u),[r,d]=profile[Math.round(v*(profile.length-1))];
      return [r*Math.cos(a),h*r*Math.sin(a),d];
    },h<0).name='gclass-half-guide';
  }
  const plate=(mat,name,x,y,w,h,r,low,high)=>relief(g,mat,'gclass-'+name,map,roundRect(x,y,w,h,r),low,high,.091);
  plate(m.gTrim,'optic-bed',0,.006,.157,.053,.011,-.022,-.009);
  plate(m.chrome,'projector-rim',s*.023,.009,.088,.048,.013,-.011,-.004);
  plate(m.optic,'projector-seal',s*.023,.008,.082,.040,.011,-.006,.000);
  const pupil=(u,v,d)=>[s*.023+u,.008+v,d+.005*(1-(u/.038)**2)-.002*(v/.016)**2];
  relief(g,m.satinMetal,'gclass-projection-lens',pupil,roundRect(0,0,.076,.031,.009),-.007,.001,.080);
  relief(g,m.optic,'gclass-projector-core',pupil,roundRect(0,0,.067,.023,.007),.000,.002,.122);
  line(g,m.drl,[pupil(-.025,.006,.0017),pupil(0,.007,.0027),pupil(.025,.006,.0017)],.0012);
  for(let i=0;i<4;i++){
    const x=-s*(.027+i*.013);
    plate(m.chrome,'array-cup',x,.008,.0122,.019,.0028,-.012,.000);
    plate(m.drl,'array-pupil',x,.008,.008,.011,.002,-.001,.002);
  }
  for(const h of [-1,1]){
    const y=h<0?-.020:.037;
    line(g,m.gSatin,[[-.081,y*.875,-.008],[-.060,y,.001],[.060,y,.001],[.081,y*.875,-.008]],.0021);
    for(let k=0;k<5;k++){
      const t=h*(.047+k*.006),w=Math.sqrt(.078**2-t*t);
      line(g,m.gGrille,[[-w,t,-.018],[0,t,-.014],[w,t,-.018]],.0016);
    }
  }
  // Use a short radial fan as the final cap instead of collapsing an
  // entire ring onto the optical axis.
  const lens=(x,y)=>[x,y,.016-.014*(x*x+y*y)/.104**2];
  mappedPolygon(g,m.lens,oval(0,0,.104,.104,80),lens,[],false,8).name='gclass-multibeam-cover';
}

export function lampReturn(g,m,cx,cy,frontDepth,ev){
  const s=Math.sign(cx);
  const p=(x,y)=>frontDepth(cx+x,cy+y)[2]+(ev?.0025:.003+.006*(1-(x/.155)**2));
  const map=(x,y,d)=>[x+cx,y+cy,p(x,y)+d];
  turned(g,m.gGrille,'gclass-bucket-return',map,0,0,[
    [.123,-.003],[.120,.002],[.116,.003],[.114,.002],[.111,.000],[.106,-.013],[.101,-.024]
  ],{n:72});
  const x=-s*.134;
  turned(g,m.gTrim,'gclass-washer-seat',map,x,0,
    [[.014,-.005],[.013,.003],[.011,.004],[.010,.002]],{n:24});
  relief(g,m.gBlackPanel,'gclass-washer-cap',map,oval(x,0,.010,.010,24),-.002,.004,.13);
  line(g,m.gSatin,[map(x-.004,.004,.0042),map(x+.004,.004,.0042)],.0005);
}

export function frontMedallion(g,m,y){
  const map=(u,v,d)=>[u,y(u,2.059-v)+d,2.059-v];
  turned(g,m.chrome,'gclass-bonnet-medallion',map,0,0,
    [[.029,-.007],[.029,.001],[.027,.003],[.025,.003],[.024,.001]]);
  relief(g,m.gBlackPanel,'gclass-enamel-crest',map,oval(0,0,.025),-.003,.0027,.043);
  mercedesStar(g,m.chrome,null,(u,v,d)=>map(u,v,.003+d*.44),.019,'gclass-bonnet-star');
}

export function blackPanel(g,m,opening,frontDepth){
  const bowl=(u,v,d)=>[u,v,2.206-.008*(u/.44)**2+d];
  const border=(scale,z)=>scaleLoop(opening,0,.921,scale).map(([x,y])=>[x,y,frontDepth(x,y)[2]+z]);
  const back=opening.map(([x,y])=>bowl(x,y,0));
  loft(g,m.gBlackPanel,'g580-radiator-return',[border(1.012,-.011),border(1,.001),back]);
  mappedPolygon(g,m.gBlackPanel,opening,(x,y)=>bowl(x,y,0),[],false,6).name='g580-grille-surface';
  loft(g,m.gSatin,'g580-black-panel-chrome-border',[
    border(1.043,-.002),border(1.039,.005),border(1.031,.006),border(1.019,.005),border(1.016,.001)]);
  loft(g,m.drl,'g580-black-panel-light-guide',[
    border(1.017,0),border(1.015,.005),border(1.003,.005),border(1.002,0)]);
  for(const side of [-1,1])for(const y of [.843,.917]){
    const x=side*.279;
    relief(g,m.gGrille,'g580-black-panel-louver',bowl,roundRect(x,y,.279,.016,.005),-.002,.028,.045);
    relief(g,m.gSatin,'g580-black-panel-louver-bright-edge',bowl,roundRect(x,y-.004,.274,.006,.002),.027,.029,.033);
  }
  const center=(u,v,d)=>[u,.912+v,2.251+d];
  turned(g,m.gBlackPanel,'g580-boss',center,0,0,[
    [.115,-.058],[.128,-.009],[.126,-.001],[.116,.001],[.106,-.003]
  ],{n:80});
  mercedesStar(g,m.chrome,m.gBlackPanel,center,.113,'g580-radiator-star');
  const camera=(u,v,d)=>center(u,v+.144,d-.016);
  relief(g,m.gTrim,'g580-front-camera-seat',camera,roundRect(0,0,.057,.034,.011),-.039,.005,.161);
  relief(g,m.optic,'g580-front-camera',camera,oval(0,0,.010,.010,20),.002,.009,.07);
}

// These lamps are low on the rear quarters. The red U opens toward the
// gate and the reversing bar sits inside it, on a separate live circuit.
export function gTail(g,m,s){
  const x=s*.747,cy=.756;
  const map=(u,v,d)=>[x-u,cy+v,-2.338-d+.009*((x-u)/.90)**4];
  relief(g,m.gTrim,'gclass-lamp-seal',map,roundRect(0,0,.306,.123,.019),-.063,.000,.039);
  relief(g,m.gBlackPanel,'gclass-lamp-bed',map,roundRect(0,0,.292,.115,.018),-.003,.004,.047);
  relief(g,m.gReflector,'gclass-ruby-optic',map,roundRect(0,0,.279,.101,.016),.002,.006,.050);
  relief(g,m.gGrille,'gclass-optic-shadow',map,roundRect(0,0,.251,.060,.016),.005,.007,.065);
  const rail=(u,v)=>{
    const r=.012+.021*v,a=u*3;
    const p=a<1?[lerp(-.106,.096,a),.016+r]:
      a>2?[lerp(.096,-.106,a-2),-.016-r]:null;
    let q=p;
    if(!q){
      const f=(a-1)*3;
      const t=f<1?(1-f)*Math.PI/2:f>2?(2-f)*Math.PI/2:0;
      const offset=f<1?.016:f>2?-.016:lerp(.016,-.016,f-1);
      q=[.096+Math.cos(t)*r,offset+Math.sin(t)*r];
    }
    return map(-s*q[0],q[1],.009+.003*Math.sin(v*Math.PI));
  };
  surface(g,m.red,90,6,rail,s>0).name='gclass-layered-red-light-guide';
  const reverse=opticFace([x+s*.004,cy,-2.348],.206,.016,.006,.002);
  moldedOptic(g,m.reverse,'gclass-lower-clear-reverse-optic',(u,v,d)=>{
    const p=reverse(u,v,d);
    p[2]+=.009*(p[0]/.90)**4;return p;
  },{cells:22,rows:6,relief:.0007});
  const glass=opticFace([x,cy,-2.353],.290,.114,.017,.003);
  surface(g,m.lens,42,14,(u,v)=>{
    const p=glass(u,v,0);
    p[2]+=.009*(p[0]/.90)**4;return p;
  },true).name='gclass-curved-rear-lamp-cover';
  for(let i=0;i<6;i++){
    const u=s*(.112+i*.0032);
    line(g,m.gReflector,[map(u,-.033,.006),map(u,.033,.006)],.0012);
  }
}

export function upperBrake(g,m){
  const map=(u,v,d)=>[-u,1.873+v,-2.302-d];
  relief(g,m.gTrim,'gclass-high-lamp-frame',map,roundRect(0,0,.569,.048,.022),-.040,.012,.075);
  const guide=opticFace([0,1.873,-2.316],.498,.024,.008,.002);
  moldedOptic(g,m.red,'gclass-high-brake',guide,{cells:19,rows:4,relief:.0007});
}
