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
  ring(m.gTrim,'lamp-seal',[[.109,-.044],[.109,-.013],[.106,-.005],[.094,-.004],[.089,-.015]]);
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
  // Outside projector, four inboard cells and a thinner dividing rail.
  // The convex pupil and its stepped retaining rings catch the sky as
  // the car turns. No painted white glint across the front of the lamp.
  plate(m.gBlackPanel,'optic-bed',0,.003,.157,.070,.019,-.025,-.013);
  plate(m.gGrille,'projector-shell',s*.023,.007,.089,.074,.020,-.021,-.009);
  const centre=(x,y,d)=>[s*.023+x,y+.007,d];
  turned(g,m.gSatin,'gclass-projector-seat',centre,0,0,
    [[.037,-.015],[.036,-.006],[.035,-.004],[.033,-.006],[.032,-.008]],{n:48});
  turned(g,m.gBlackPanel,'gclass-projector-sleeve',centre,0,0,
    [[.033,-.008],[.031,-.003],[.028,-.003],[.026,-.006]],{n:48});
  turned(g,m.chrome,'gclass-projector-lip',centre,0,0,
    [[.027,-.006],[.026,-.002],[.025,-.002],[.023,-.007]],{n:48});
  const pupil=(x,y)=>centre(x,y,.006-.011*(x*x+y*y)/.025**2);
  mappedPolygon(g,m.optic,oval(0,0,.025,.025,48),pupil,[],false,10).name='gclass-projector-core';
  for(let i=0;i<4;i++){
    const x=-s*(.027+i*.013);
    plate(m.gTrim,'array-cup',x,.008,.0129,.024,.0028,-.016,-.006);
    plate(m.chrome,'array-bowl',x,.008,.0118,.017,.0032,-.007,-.002);
    plate(m.drl,'array-pupil',x,.008,.008,.010,.002,-.003,.001);
    plate(m.optic,'array-reflector',x,-.006,.009,.005,.001,-.009,-.004);
  }
  for(const h of [-1,1]){
    const y=h<0?-.032:.043;
    line(g,m.gSatin,[[-.078,y*.81,-.012],[-.053,y,-.005],[.053,y,-.005],[.078,y*.81,-.012]],.0016);
    // Radially cut dark return, small silver facets behind the guide.
    for(let i=0;i<13;i++){
      surface(g,m.gGrille,4,6,(u,v)=>{
        const a=.709+(Math.PI-1.418)*(i+u)/13;
        const r=lerp(.0785,.0735,v);
        const y=lerp(.0785*Math.sin(a),Math.abs(h<0?-.030:.043),v);
        return [r*Math.cos(a),h*y,-.013-.0034*v-.00065*Math.sin(Math.PI*u)];
      },h<0).name='gclass-reflector-vane';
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
