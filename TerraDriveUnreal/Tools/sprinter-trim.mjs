// 144-inch Crew van, standard roof. W906 steel wheel, grille, pressed
// mouldings and rear-door hardware. Dimensions before the body-wide draw.
import {machinePad} from './mounted-wheel.mjs';
import {T,mappedPolygon} from './body-surface.mjs';
import {mercedesStar} from './mercedes-stars.mjs';
import {oval,roundRect,turned,relief,loft} from './formed-trim.mjs';
import {inscription} from './casting.mjs';
import {nativeGeometry as geo} from './vehicle-geometry.mjs';
import {moldedOptic} from './vehicle-optics.mjs';
const {surface}=geo;
const lerp=T.MathUtils.lerp;

export function sprinterWheel(g,m,s,w,r){
  const mount=(u,v,d)=>[s*d,v,-s*u];
  const steel=(x,y,d)=>mount(x,y,w*.354+d);
  const bead=(name,profile)=>turned(g,m.base,name,steel,0,0,profile.map(([t,d])=>[t*r,d]),{n:90});
  bead('sprinter-steel-lip',[[.998,-.010],[.999,.019],[.987,.025],[.952,.028],[.924,.024],[.907,.014],
    [.895,-.010],[.862,-.035],[.824,-.042],[.802,-.040],[.782,-.030]]);
  // Form the dish around eighteen actual holes. Short rolled hems turn
  // down behind the dish. A flat cut through the wheel loses this contour.
  const holes=[];
  const dish=(x,y,d=0)=>{
    const t=Math.hypot(x,y)/r;
    return steel(x,y,d+.023-.056*T.MathUtils.smoothstep(t,.458,.825));
  };
  for(let i=0;i<18;i++){
    const a=i*Math.PI/9,x=r*.687*Math.cos(a),y=r*.687*Math.sin(a);
    holes.push(oval(x,y,r*.081,r*.081,24));
    turned(g,m.base,'sprinter-hole-flange',dish,x,y,
      [[.083*r,0],[.078*r,.001],[.072*r,0],[.068*r,-.003],[.069*r,-.009]],{n:24});
  }
  // Explicit loops avoid duplicate vertices at the end of each circular
  // hole. Evaluate the normal on the curved dish, including the shoulders.
  mappedPolygon(g,m.base,oval(0,0,r*.840,r*.840,90),dish,holes,false,6)
    .name='sprinter-steel-18-port-dish';
  mappedPolygon(g,m.base,oval(0,0,r*.840,r*.840,90),(x,y)=>dish(x,y,-.0035),holes,true,6)
    .name='sprinter-steel-inner-dish';
  machinePad(g,m.base,'sprinter-2500',s,.089,w*.354+.0195);
  bead('sprinter-wheel-emboss',[[.558,.014],[.542,.019],[.510,.0235],[.492,.023]]);
  turned(g,m.black,'sprinter-hubcap-rim',steel,0,0,[[.096,.018],[.098,.025],[.095,.031],[.090,.032],[.054,.039],[.052,.040]],{n:60});
  relief(g,m.black,'sprinter-hubcap',steel,oval(0,0,.054),.019,.041,.032);
  mercedesStar(g,m.base,null,(u,v,d)=>steel(u,v,d+.042),.037,'sprinter-centre-star');
  for(let i=0;i<6;i++){
    const t=i*Math.PI/3,cs=Math.cos(t),sn=Math.sin(t);
    const socket=(u,v,d)=>steel(cs*(u+.065)-sn*v,sn*(u+.065)+cs*v,d+.034);
    turned(g,m.black,'sprinter-lug-collar',socket,0,0,[[.017,0],[.015,.005],[.013,.006],[.011,.003]],{n:20});
    relief(g,m.black,'sprinter-cap-bolt',socket,oval(0,0,.010,.010,6),.001,.0065,.17);
  }
  const valve=(u,v,d)=>steel(u-.176,v+.031,d-.018);
  turned(g,m.black,'sprinter-stem',valve,0,0,[[.006,0],[.006,.007],[.003,.013],[.003,.034]],{n:12});
  relief(g,m.black,'sprinter-stem-cap',valve,oval(0,0,.004,.004,12),.032,.041,.07);
}

export function sprinterBlades(g,m,nose,project){
  // The perforated plastic strip sits between a raised leading edge and
  // a lower shelf. Its shadow remains independent of the radiator behind.
  const face=(x,y,d)=>project.point([x,y,nose],d);
  for(const [y,extent] of [[.932,.455],[1.026,.487],[1.116,.516]])for(const s of [-1,1]){
    const panel=(u,v,d)=>{
      const x=s*u;
      return face(x,y+v+.008*(u-.10),d);
    };
    const shape=roundRect((extent+.098)/2,0,extent-.098,.052,.010);
    const cells=[];
    for(let i=0;i<2;i++)for(let j=0;j<19;j++){
      const u=.138+.0205*j+i*.010;
      if(u+.009>extent-.007||Math.hypot(u,y-1.038)<.156)continue;
      cells.push(roundRect(u,.001+i*.012,.013,.007,.002,2));
    }
    geo.perforatedFace(g,m.grille,shape,cells,(u,v)=>panel(u,v,-.004),.021).name='w906-perforated-slat';
    for(const [cy,h,d,mat] of [[-.013,.016,.002,m.grille],[.020,.007,-.002,m.grille],[-.023,.009,-.006,m.black]]){
      const section=[[0,-.022],[0,-.007],[.18,0],[.72,.001],[1,-.002],[1,-.024]];
      loft(g,mat,'w906-grille-return',Array.from({length:26},(_,k)=>{
        const t=lerp(.109,extent,k/25);
        return section.map(([v,z])=>panel(t,cy+(v-.5)*h,d+z));
      }),s>0);
    }
  }
  const mark=(u,v,d)=>[u,1.033+v,nose+.022+d-.28*v];
  turned(g,m.black,'sprinter-star-plinth',mark,0,0,
    [[.144,-.108],[.156,-.052],[.156,-.013],[.150,-.003],[.130,-.003]]);
  mercedesStar(g,m.chrome,m.black,mark,.143,'sprinter-nose-star');
}

function vanPull(g,m,place,lock){
  const contour=oval(0,0,.070,.061,44);
  loft(g,m.paint,'w906-pull-pressing',[[-.002,1],[.004,.93],[.006,.76],[.002,.68]]
    .map(([d,k])=>contour.map(([x,y])=>place(k*x,k*y,d))));
  relief(g,m.dark,'w906-hand-cup',place,oval(0,0,.050,.044,40),-.003,.003,.06);
  for(const s of [-1,1])relief(g,m.black,'w906-grip-foot',place,roundRect(s*.095,.001,.051,.034,.013),-.007,.029,.29);
  const stations=[[-.120,.019,.004],[-.112,.025,.014],[-.093,.030,.018],
    [-.064,.037,.016],[-.037,.043,.015],[.019,.045,.015],[.067,.038,.016],[.094,.030,.017],[.112,.026,.012],[.119,.021,.004]];
  loft(g,m.black,'w906-arched-grip',stations.map(([u,d,r])=>
    oval(0,0,r,r*.69,18).map(([y,z])=>place(u,y,d+z))));
  if(lock){
    const key=(u,v,d)=>place(u-.091,v,d+.041);
    relief(g,m.chrome,'w906-pull-cylinder',key,oval(0,0,.009),-.005,.002,.09);
    relief(g,m.black,'w906-pull-slot',key,roundRect(0,0,.002,.010,.0008),.0019,.0023,.1);
  }
}

export function sprinterFlank(g,m,side,paintSide,sideX){
  const station=(z,y)=>(u,v,d)=>{
    const zz=z-side*u;
    return [paintSide(side,y+v,zz,d),y+v,zz];
  };
  vanPull(g,m,station(.711,1.179),side>0);
  if(side<0){
    vanPull(g,m,station(.150,1.173),false);
    // A folded sliding-door track turns back into the body at both ends.
    const track=(u,v,d)=>{
      const z=lerp(-2.586,-1.062,u);
      return [paintSide(side,1.310+v,z,d),1.310+v,z];
    };
    const profile=[[-.030,-.004],[-.030,.020],[-.017,.023],[-.013,.011],
      [.009,.011],[.011,.027],[.023,.027],[.029,.005],[.029,-.002]];
    loft(g,m.black,'w906-sliding-track',Array.from({length:77},(_,i)=>profile.map(([h,d])=>
      track(i/76,h,d*T.MathUtils.smoothstep(Math.min(i,76-i),0,3)))),true);
    surface(g,m.satinMetal,62,2,(u,v)=>track(.025+.946*u,-.007+.006*v,.0125),false);
    relief(g,m.black,'w906-end-stop',station(-2.542,1.310),roundRect(0,0,.048,.064,.008),-.004,.030,.05);
  }
  for(const z of [.370,-2.752]){
    const shoulder=station(z,.837);
    relief(g,m.black,'w906-side-marker-surround',shoulder,roundRect(0,0,.104,.053,.013),.010,.027,.09);
    relief(g,m.amber,'w906-side-marker',shoulder,roundRect(0,0,.084,.037,.011),.026,.030,.08);
    surface(g,m.lens,28,5,(u,v)=>shoulder((u-.5)*.073,(v-.5)*.029,.031+.001*Math.cos(28*Math.PI*u)));
  }
  {
    const shoulder=station(1.155,1.012);
    const pad=roundRect(0,0,.154,.036,.014);
    relief(g,m.satinMetal,'w906-side-id-plinth',shoulder,pad,-.002,.003,.11);
    inscription(g,m.grille,'w906-side-series',(u,v,d)=>shoulder(u,v,d+.0033),'2500',.108,.020,{slant:.15,gap:.13,depth:.001,bevel:.0002});
  }
  const mould=(u,v,d)=>{
    const z=lerp(-2.843,1.430,u),y=2.295+v;
    return [sideX(side,y,d,z),y,z];
  };
  surface(g,m.paint,86,7,(u,v)=>mould(u,(v-.5)*.039,.008*Math.sin(Math.PI*v)),side>0);
  surface(g,m.dark,86,2,(u,v)=>mould(u,-.017+v*.004,.004),side>0);
}

export function sprinterRear(g,m,tail,rearDoorPlane,rearX){
  const panel=(u,v,d=0)=>[-u,v,rearDoorPlane-rearX(1,v,d,-u)];
  const place=(x,y)=>(u,v,d)=>panel(u+x,v+y,d);
  const center=(u,v,d)=>[0-u,1.520+v,rearDoorPlane-.037-d];
  relief(g,m.black,'w906-glass-rosette',center,oval(0,0,.083),-.034,.006,.04);
  mercedesStar(g,m.chrome,m.black,(u,v,d)=>center(u,v,d+.013),.075,'w906-glass-star');
  for(const s of [-1,1]){
    const rubber=place(s*.643,1.290);
    turned(g,m.black,'w906-door-buffer',rubber,0,0,[[.038,-.002],[.040,.005],[.039,.012],[.031,.020],[.028,.040],[.020,.044]],{n:32});
    relief(g,m.dark,'w906-door-puck',rubber,oval(0,0,.021,.021,32),.036,.0445,.18);
    const series=place(s*.662,1.080);
    inscription(g,m.chrome,s<0?'w906-sprinter':'w906-bluetec',(a,b,d)=>series(a,b,.0012+d),
      s<0?'SPRINTER':'BLUETEC',s<0?.314:.288,.030,
      {slant:.23,gap:.106,border:m.dark,line:.00075,depth:.0022,bevel:.00027});
    const face=(u,v,d)=>[s*.866-u,.468+v-s*u*.060,tail-.094-.192*s*u-d];
    relief(g,m.black,'w906-bumper-bezel',face,roundRect(0,0,.181,.076,.018),-.031,.011,.05);
    relief(g,m.redPaint,'w906-passive-bumper-lens',face,roundRect(0,0,.157,.057,.012),.009,.015,.1);
    moldedOptic(g,m.redLens,'w906-passive-lens-facets',(u,v,d)=>face((u-.5)*.135,(v-.5)*.049,.016+d),{cells:18,rows:5,relief:.001});
  }
  vanPull(g,m,place(.189,1.141),true);
  const plinth=place(-.439,.851);
  relief(g,m.black,'w906-number-plinth',plinth,roundRect(0,0,.695,.070,.013),-.012,.042,.07);
  relief(g,m.grille,'w906-plate-back',plinth,roundRect(0,-.119,.334,.164,.009),-.010,.006,.08);
  relief(g,m.badge,'w906-plate',plinth,roundRect(0,-.119,.305,.152,.006),.005,.009,.04);
  inscription(g,m.grille,'model-plate',(u,v,d)=>plinth(u,v-.119,.0096+d),
    'SPRINTER',.252,.027,{depth:.0012,bevel:.00018,slant:.20,gap:.14});
  for(const s of [-1,1]){
    const lamp=(a,b,d)=>plinth(s*.123+a,b-.029,.042+d);
    relief(g,m.satinMetal,'w906-plate-lens',lamp,roundRect(0,0,.079,.009,.003),-.006,.001,.05);
    relief(g,m.chrome,'w906-plate-fastener',(a,b,d)=>plinth(s*.089+a,b-.066,.011+d),oval(0,0,.005),-.004,.002,.11);
  }
  // High-mounted stop lamp, with the black camera boss over the center cut.
  const brake=(u,v,d)=>[-u,2.360+v,tail-.053-d];
  relief(g,m.black,'w906-stop-surround',brake,roundRect(0,0,.365,.049,.017),-.043,.011,.04);
  relief(g,m.red,'w906-high-stop',brake,roundRect(0,0,.336,.029,.009),.010,.015,.07);
  relief(g,m.redLens,'w906-high-lens',brake,roundRect(0,0,.347,.036,.011),.014,.019,.06);
  const boss=(u,v,d)=>brake(u,v+.031,d);
  relief(g,m.black,'w906-camera',boss,roundRect(0,0,.065,.060,.026),-.049,.045,.2);
  turned(g,m.grille,'w906-camera-lens',boss,0,-.007,[[.014,.044],[.013,.050],[.010,.052],[.009,.046]],{n:24});
}

// Visible through the crew and rear glass. A ribbed inner cargo box with
// closed wheel housings prevents a sightline into the moving rear tires.
export function cargoBox(g,m,axle){
  const {roundedBox}=geo;
  for(const s of [-1,1]){
    const shell=(z,y)=>(u,v,d)=>[s*(.944-d),y+v,z+s*u];
    // Terminate these flanges at the inner sheet, before the waist swage
    // and the recessed window blank. The visible cargo volume is unchanged.
    const liner=shell(-1.875,1.112);
    relief(g,m.interior,'w906-cargo-card',liner,roundRect(0,0,2.106,.432,.028),-.024,.012,.019);
    for(const [z,span] of [[-2.622,.610],[-1.085,.525]]){
      relief(g,m.interior,'w906-lower-card',shell(z,.748),roundRect(0,0,span,.305,.024),-.019,.012,.037);
    }
    for(const z of [-2.824,-2.521,-2.140,-1.715,-1.288,-.908]){
      for(const y of [1.293,.650]){
        if(y<.896&&Math.abs(z-axle)<.49)continue;
        relief(g,m.black,'w906-cargo-clip',shell(z,y),oval(0,0,.010,.010,12),.01,.016,.11);
      }
    }
    const tub=Array.from({length:31},(_,i)=>{
      const t=Math.PI*i/30;
      return [Math.cos(t)*.492,.607+.317*Math.sin(t)**.72];
    });
    // Open across the underside. A closed ring here would stretch a
    // horizontal band through the tread above the cargo floor.
    const shells=[[-.024,1],[.200,1],[.227,.968],[.244,.917],[.249,.866]];
    geo.surface(g,m.interior,tub.length-1,shells.length-1,(u,v)=>{
      const [d,k]=shells[Math.round(v*(shells.length-1))];
      const [z,y]=tub[Math.round(u*(tub.length-1))];
      return [s*(.943-d),.594+(y-.607)*k,axle+s*z*k];
    }).name='w906-wheel-box';
    relief(g,m.interior,'w906-wheel-box-end',shell(axle,.594),
      tub.map(([z,y])=>[z*.866,(y-.607)*.866]),.246,.253,.008);
    for(const offset of [-.162,.162]){
      const p=shell(axle+offset,.744);
      relief(g,m.black,'w906-tub-bead',p,roundRect(0,0,.039,.194,.016),.248,.256,.34);
    }
    const head=(z,y)=>(u,v,d)=>{
      const h=y+v,base=.930-.079*(h-1.445);
      return [s*(base-d),h,z+s*u];
    };
    for(const z of [-2.759,-2.024,-1.201]){
      relief(g,m.interior,'w906-inner-cargo-frame',head(z,1.814),roundRect(0,0,.122,.965,.044),-.035,.012,.17);
    }
    for(const y of [1.441,2.193]){
      relief(g,m.interior,'w906-roof-rail',head(-1.951,y),roundRect(0,0,1.928,.078,.032),-.034,.021,.14);
    }
  }
  for(let i=-5;i<=5;i++)roundedBox(g,m.dark,i*.115,.601,-1.702,.011,.008,2.351,.003);
  for(const z of [-2.727,-1.892,-1.112,-.339])
    surface(g,m.headliner,42,9,(u,v)=>{
      const x=(u*2-1)*.877;
      return [x,2.370-.041*(x/.9)**4-.017*Math.sin(v*Math.PI),z+(v-.5)*.095];
    });
}

export function sprinterBumper(g,m,nose,bumperPoint){
  const skin=(x,y,d)=>{
    const p=bumperPoint(x,y);p[2]+=d;return p;
  };
  // Tread blocks follow the black step in the central opening. A molded
  // crease sweeps from that step into both blank fog-light bezels.
  for(let i=-9;i<=9;i++){
    relief(g,m.black,'w906-nose-tread',skin,roundRect(i*.041,.632,.024,.027,.005),-.007,.012,.14);
  }
  for(const s of [-1,1]){
    const band=(material,name,start,end,sample,width,depth)=>{
      const segment=surface(g,material,38,6,(u,v)=>{
        const x=lerp(start,end,u);
        return skin(s*x,sample(u)+(v-.5)*width,.002+depth*Math.sin(Math.PI*v)*Math.sin(Math.PI*u)**.49);
      },s<0);
      segment.name=name;
    };
    band(m.grille,'w906-bumper-shelf',.486,.961,t=>.565+.012*t*t,.019,.011);
    band(m.black,'w906-bumper-jaw',.370,.588,t=>.797-.187*t,.027,.014);
    band(m.black,'w906-bumper-top-fold',.22,.963,t=>.813+.025*t,.039,.012);
    band(m.grille,'w906-lower-taper',.24,.904,t=>.466+.029*t*t,.012,.005);
  }
  const plate=(u,v,d)=>[u,.549+v,nose+.197+d];
  relief(g,m.grille,'w906-front-plate-carrier',plate,roundRect(0,0,.379,.155,.007),-.004,.003,.05);
  for(const s of [-1,1])for(const t of [-1,1]){
    const hole=(x,y,d)=>plate(x+s*.119,y+t*.049,d+.004);
    turned(g,m.black,'w906-plate-eye',hole,0,0,[[.007,-.002],[.006,.002],[.004,.003],[.003,.001]],{n:12});
  }
}
