// Original fittings for the 2022 EXP98. X is left, Z forward. The portions
// on the camper follow its curved shell in the closed travel position.
import {silver} from './driving-mirrors.mjs';
import {T,mesh,box,lerp,line,curve,surface,mappedPolygon,smooth} from './body-surface.mjs';
import {loft,oval,relief,roundRect,turned,scaleLoop} from './formed-trim.mjs';
import {inscription} from './casting.mjs';
import {wheelPolar,wheelHub,piercedDish} from './alloy-faces.mjs';

export function expeditionWheel(g,m,s,w,r){
  const mat={base:m.rim,black:m.black,silver:m.grille};
  const cap=wheelHub(g,mat,s,w,r,8,.1651,0,.249,.486,'earthcruiser-exp');
  const face=wheelPolar(s,w,r,0),windows=[];
  const port=[[.520,-.063],[.534,-.090],[.690,-.129],[.765,-.132],
    [.795,-.110],[.811,-.061],[.811,.061],[.795,.110],[.765,.132],
    [.690,.129],[.534,.090],[.520,.063]];
  for(let j=0;j<12;j++){
    const a=Math.PI*j/6,C=Math.cos(a),S=Math.sin(a);
    windows.push(port.map(([x,y])=>[x*C-y*S,x*S+y*C]));
  }
  piercedDish(g,m.rim,'exp98-port',face,windows,.467,.938,.092,
    rho=>.388+.056*((rho-.481)/.452)**2);
  turned(g,m.rim,'exp98-cast-lip',face,0,0,
    [[.986,.401],[.971,.458],[.951,.475],[.868,.475],[.851,.469],[.841,.426],[.846,.412]],{n:96});
  for(let j=0;j<24;j++){
    const a=Math.PI*(j+.5)/12,x=.922*Math.cos(a),y=.922*Math.sin(a);
    turned(g,m.black,'exp98-screw-well',face,x,y,
      [[.038,.473],[.037,.479],[.029,.481],[.022,.478]],{n:12});
    relief(g,m.satinMetal,'exp98-lip-fastener',face,oval(x,y,.024,.024,6),.474,.488,.19);
    relief(g,m.grille,'exp98-socket',face,oval(x,y,.011,.011,6),.486,.489,.08);
  }
  // The rear axle ends here. The front dial is attached in UE to the
  // actual steerable, spinning hub, never to the inboard barrel.
  turned(g,m.rim,'exp98-axle-flange',cap,0,0,[[.050,-.003],[.049,.006],[.043,.008],[.041,.010],[.038,.011]]);
  relief(g,m.black,'exp98-axle-end',cap,oval(0,0,.04),.005,.011,.04);
  for(let j=0;j<8;j++){
    const a=Math.PI*j/4;
    relief(g,m.grille,'exp98-flange-bolt',cap,oval(.043*Math.cos(a),.043*Math.sin(a),.0058,.0058,6),.004,.012,.09);
  }
}

// The inner lip of a real opening, its contoured return, and the shadow
// surface behind it. Map positive d toward the observer.
function cavity(g,m,name,map,loop,x,y,depth,ratio=.87,flip=false){
  const inside=scaleLoop(loop,x,y,ratio);
  loft(g,m,name+'-wall',[loop.map(p=>map(...p,.0003)),inside.map(p=>map(...p,-depth))],flip);
  mappedPolygon(g,m,inside,(u,v)=>map(u,v,-depth),[],flip,6).name=name+'-back';
}
function strip(g,m,name,map,ring,x,y,profile,flip=false){
  return loft(g,m,name,profile.map(([scale,depth])=>
    scaleLoop(ring,x,y,scale).map(p=>map(...p,depth))),flip);
}

export function nprFace(g,m,face,grille,lamps,windshield){
  cavity(g,m.black,'exp98-radiator',face,grille,0,1.064,.108,.97);
  for(let i=-18;i<=18;i++){
    const x=i*.029;
    line(g,m.grille,[face(x,.934,-.095),face(x,1.151,-.095)],.0032);
  }
  for(const [cy,width] of [[.988,1.266],[1.120,1.269]]){
    // The centre is recessed and the ends kick up at the lamps.
    surface(g,m.paint,68,12,(u,v)=>{
      const x=width*(u-.5),t=smooth(Math.abs(x),.371,.62);
      const y=cy+.033*t+(v-.5)*(.070+.010*t);
      return face(x,y,.006-.024*(2*v-1)**4+.002*t);
    }).name='exp98-white-grille-rail';
    for(const side of [-1,1])surface(g,m.dark,62,3,(u,v)=>{
      const x=width*(u-.5),t=smooth(Math.abs(x),.371,.62);
      return face(x,cy+.033*t+side*(.035+.005*t),lerp(-.017,-.087,v));
    },side<0);
  }
  inscription(g,m.chrome,'exp98-isuzu',(u,v,d)=>face(u,1.315+v,d+.002),
    'ISUZU',.387,.066,{gap:.128,depth:.006,bevel:.001,border:m.dark,line:.0012});
  relief(g,m.black,'exp98-sash',face,roundRect(.549,1.501,.182,.029,.004),-.002,.003,.04);
  inscription(g,m.badge,'exp98-brand',(u,v,d)=>face(.549+u,1.501+v,.004+d),
    'EARTHCRUISER',.169,.015,{gap:.16,depth:.00085,bevel:.00011});
  inscription(g,m.dark,'exp98-sign',(u,v,d)=>face(.545+u,1.437+v,.001+d),
    'EXP',.164,.077,{gap:.165,depth:.001,bevel:.00012});
  for(const [j,s] of [-1,1].entries()){
    const cx=s*.754,y=1.028;
    const shell=lamps[j];
    cavity(g,m.dark,'exp98-lamp',face,shell,cx,1.135,.085,.95);
    strip(g,m.satinMetal,'exp98-chrome-wrap',face,shell,cx,1.137,
      [[1,-.015],[1,.001],[.949,.004],[.923,-.021],[.894,-.063]]);
    const clear=scaleLoop(shell,cx,1.137,.965);
    mappedPolygon(g,m.lens,clear,(x,y)=>face(x,y,.003),[],false,8);
    const rim=roundRect(cx,y,.261,.215,.036,6);
    strip(g,m.chrome,'exp98-low-beam',face,rim,cx,y,
      [[1,-.061],[1,-.017],[.939,-.010],[.895,-.013],[.860,-.024]]);
    // A fluted parabolic reflector with a squarish outer boundary.
    surface(g,m.headlampReflector,112,16,(u,v)=>{
      const t=u*Math.PI*2,r=lerp(.052,1,v);
      const sq=q=>Math.sign(q)*Math.abs(q)**.56;
      const d=-.078+.053*r*r+.0023*Math.abs(Math.sin(t*14))*r**1.6;
      return face(cx+.115*r*sq(Math.cos(t)),y+.095*r*sq(Math.sin(t)),d);
    },true).name='exp98-deep-npr-reflector';
    turned(g,m.grille,'exp98-h4-seat',face,cx,y,[[.034,-.078],[.028,-.046],[.018,-.043],[.014,-.052]]);
    const bulb=mesh(g,new T.SphereGeometry(.014,20,10),m.headlampCore,face(cx,y,-.037));
    bulb.scale.z=1.45;
    for(const end of [-1,1]){
      for(let i=0;i<7;i++){
        const h=end*(.070+i*.0032);
        line(g,m.satinMetal,[face(cx-.076,y+h,-.015),face(cx,y+h,-.014),face(cx+.076,y+h,-.015)],.00098);
      }
    }
    // Swept upper turn signal and the clear sidelight below the amber bulb.
    const upper=(u,v,d=0)=>{
      const t=s*u,dy=1.185+v+.41*t;
      return face(cx+u,dy,d-.019);
    };
    relief(g,m.chrome,'exp98-parking-lamp',upper,roundRect(0,.055,.252,.114,.016),-.059,-.009,.06);
    for(let k=-10;k<=10;k++){
      const x=k*.010;
      line(g,m.badge,[upper(x,.012,-.006),upper(x,.088,-.006)],.0012);
    }
    turned(g,m.chrome,'exp98-signal-well',upper,0,.053,[[.073,-.011],[.062,.004],[.055,.008],[.049,.005]],{aspect:.665});
    relief(g,m.amber,'exp98-signal',upper,oval(0,.053,.05,.031),-.012,.002,.07);
    for(let k=-8;k<=8;k++){
      const x=k*.0055,h=.031*Math.sqrt(1-(x/.05)**2);
      line(g,m.amber,[upper(x,.053-h,.003),upper(x,.053+h,.003)],.0019);
    }
    line(g,m.rubber,[face(.675*s,1.286,.005),face(.675*s,1.409,.005),face(.675*s,1.528,.005)],.002);
  }
  // Ceramic black edge, steel corner plates and tapped wiper spindles.
  const frame=scaleLoop(windshield,0,2.017,.989);
  strip(g,m.rubber,'exp98-windscreen-seal',face,frame,0,2.017,
    [[1.016,-.006],[1.011,.003],[1,.006],[.987,.004],[.966,-.002]]);
  for(const s of [-1,1]){
    const bracket=[[.811,1.504],[.984,1.504],[.962,1.632],[.827,1.564]].map(([x,y])=>[s*x,y]);
    mappedPolygon(g,m.grille,bracket,(x,y)=>[x,y,2.475-.2*(y-1.54)],[],false,4);
    for(const [x,y] of [[.864,1.528],[.95,1.556]]){
      relief(g,m.satinMetal,'exp98-guard-bolt',(x,y,d)=>[x,y,2.475-.2*(y-1.54)+d],oval(s*x,y,.008,.008,6),-.005,.006,.11);
    }
    const dx=s>0?.698:-.053;
    turned(g,m.dark,'exp98-spindle',face,dx,1.574,[[.019,-.009],[.017,.019],[.010,.029]]);
    const blade=(t,d)=>face(dx-.169-.602*t,1.611+.019*(1-t)+.012*Math.sin(Math.PI*t),d);
    line(g,m.black,[face(dx,1.574,.025),face(dx-.059,1.587,.031),blade(.214,.030),blade(.458,.023)],.008);
    for(const [d,r] of [[.005,.004],[.011,.0045]])
      line(g,m.rubber,Array.from({length:13},(_,i)=>blade(i/12,d)),r);
    for(const section of [.27,.71]){
      line(g,m.black,[blade(section-.141,.011),blade(section,.022),blade(section+.141,.011)],.0033);
    }
    line(g,m.black,[blade(.27,.022),blade(.46,.026),blade(.71,.022)],.004);
    relief(g,m.grille,'exp98-washer',face,oval(dx-.077,1.555,.012,.007,16),-.004,.010,.1);
  }
}

export function expProtection(g,m,bumper,face){
  const fog=[-1,1].map(s=>oval(s*.695,.758,.080,.084,40));
  const fairlead=roundRect(0,.642,.274,.050,.020);
  mappedPolygon(g,m.dark,bumper,(x,y)=>face(x,y),[...fog,fairlead],false,10);
  cavity(g,m.black,'exp98-winch-slot',face,fairlead,0,.642,.080);
  const deck=roundRect(0,.642,.342,.086,.037);
  strip(g,m.grille,'exp98-fairlead',face,deck,0,.642,
    [[1,-.016],[1,.012],[.94,.021],[.89,.020],[.80,.006],[.78,-.02]]);
  const plate=roundRect(0,.783,.294,.131,.011);
  relief(g,m.black,'exp98-winch-plate',face,plate,-.004,.006,.055);
  for(const [i,s] of [-1,1].entries()){
    const fx=s*.695,y=.758;
    cavity(g,m.rubber,'exp98-fog',face,fog[i],fx,y,.071);
    turned(g,m.black,'exp98-fog-bezel',face,fx,y,[[.088,-.004],[.085,.006],[.080,.005],[.075,-.006],[.067,-.049],[.053,-.051]],{aspect:1.035});
    relief(g,m.grille,'exp98-fog-blind',face,oval(fx,y,.055),-.064,-.047,.083);
    relief(g,m.lens,'exp98-fog-glass',face,oval(fx,y,.060),-.047,-.036,.053);
    for(const by of [.744,.815]){
      turned(g,m.dark,'exp98-plate-washer',face,s*.137,by,[[.018,.003],[.015,.009],[.010,.011]],{n:16});
      relief(g,m.satinMetal,'exp98-plate-bolt',face,oval(s*.137,by,.011,.011,6),.007,.015,.14);
    }
    relief(g,m.chrome,'exp98-slot-stud',face,oval(s*.152,.641,.009,.009,6),.005,.021,.16);
    // Bent side hoop angles in to the main upright above the turn signal.
    // Two short wing braces sit between the lamps, clear of the low beams.
    const rail=(x,y)=>[s*x,y,2.630-.078*smooth(x,.598,1.002)];
    const tube=(path,r)=>curve(g,m.black,path.map(a=>rail(...a)),r);
    tube([[.931,.762],[.983,.820],[.995,.966],[.995,1.248],[.983,1.343],[.929,1.409],
      [.866,1.419],[.742,1.385],[.527,1.333]],.029);
    tube([[.511,1.157],[.746,1.163],[.983,1.171]],.024);
    for(const z of [2.369,2.470])line(g,m.grille,[[s*.98,.788,z],[s*1.001,.801,z],[s*.987,.816,2.563]],.017);
    relief(g,m.grille,'exp98-post-base',(u,v,d)=>[u,.878+d,v],roundRect(s*.544,2.620,.123,.082,.024),-.010,.013,.09,true);
    const lug=(x,y,d)=>face(s*.413+x,.765+y,d);
    relief(g,m.black,'exp98-recovery-foot',lug,roundRect(0,0,.080,.084,.025),-.006,.009,.09);
    line(g,m.satinMetal,[lug(-.033,0,.016),lug(.033,0,.016)],.013);
    for(const side of [-1,1]){
      relief(g,m.satinMetal,'exp98-pintle-eye',lug,oval(.022*side,0,.013,.027,14),0,.024,.09);
    }
    if(s<0){
      const hook=(x,y,d)=>lug(x,y,.023+d);
      const path=[[-.032,.003],[-.026,.032],[.003,.041],[.031,.016],[.053,-.029],[.083,-.042],[.084,-.018],[.069,-.008]];
      curve(g,m.redPaint,path.map(p=>hook(...p,0)),.012);
      curve(g,m.black,[face(.01,.643,-.021),face(-.189,.649,.011),hook(.074,-.034,-.011)],.009);
      surface(g,m.redPaint,4,19,(u,v)=>hook(.081+(u-.5)*.023+.034*v,.002-.240*v,
        -.003+.004*Math.sin(7*v)+.004*u),true);
    }
  }
  curve(g,m.black,[[-.544,.869,2.629],[-.539,1.118,2.629],[-.483,1.329,2.631],
    [-.439,1.405,2.632],[-.340,1.430,2.632],[0,1.430,2.632],[.340,1.430,2.632],
    [.439,1.405,2.632],[.483,1.329,2.631],[.539,1.118,2.629],[.544,.869,2.629]],.037);
  line(g,m.black,[[-.536,1.057,2.630],[.536,1.057,2.630]],.032);
  const bar=(u,v,d)=>[u,1.156+v,2.668+d];
  relief(g,m.grille,'exp98-light-bar',bar,roundRect(0,0,.568,.093,.016),-.081,.005,.051);
  relief(g,m.black,'exp98-light-bar-inner',bar,roundRect(0,0,.531,.079,.011),.001,.008,.052);
  for(const s of [-1,1]){
    line(g,m.black,[bar(s*.271,0,-.033),bar(s*.306,-.042,-.033),bar(s*.326,-.099,-.040)],.011);
    for(const y of [-.027,.027])relief(g,m.satinMetal,'exp98-spot-screw',bar,oval(s*.273,y,.0045,.0045,6),.003,.010,.033);
  }
  for(let i=0;i<12;i++){
    const x=(i-5.5)*.0423;
    turned(g,m.chrome,'exp98-spot-reflector',bar,x,0,[[.021,.008],[.020,.014],[.017,.013],[.008,.009]],{aspect:1.49,n:16});
    relief(g,m.white,'exp98-spot-led',bar,oval(x,0,.009,.013,12),.006,.014,.1);
  }
  relief(g,m.lens,'exp98-spot-lens',bar,roundRect(0,0,.511,.067,.010),.011,.017,.03);
}

export function nprDoor(g,m,map,s,window,pull,lower){
  const flip=s>0;
  strip(g,m.rubber,'exp98-door-seal',map,window,1.62,2.061,
    [[1.022,-.004],[1.018,.006],[1.004,.008],[.980,.006],[.958,.002]],flip);
  // The handle sits inside a recess, with finger space behind the grip.
  cavity(g,m.rubber,'exp98-door-pull',map,pull,1.148,1.314,.032,.875,flip);
  strip(g,m.dark,'exp98-handle-shell',map,pull,1.148,1.314,
    [[1.06,-.003],[1.044,.005],[.945,.011],[.908,.004],[.885,-.021]],flip);
  const handle=(x,y,d)=>map(1.148-s*x,1.314+y,d);
  const grip=roundRect(0,0,.041,.159,.014);
  strip(g,m.grille,'exp98-handle',handle,grip,0,0,[[.94,-.001],[1,.014],[.834,.023]]);
  relief(g,m.dark,'exp98-grip',handle,grip,.010,.024,.15);
  for(const y of [-.083,.083])relief(g,m.black,'exp98-catch',handle,roundRect(0,y,.05,.045,.010),-.033,.013,.075);
  relief(g,m.chrome,'exp98-lock',handle,oval(-.032,-.079,.009,.009,16),-.030,.006,.052);
  relief(g,m.black,'exp98-key',handle,roundRect(-.032,-.079,.0025,.010,.0008,2),.005,.008,.03);
  const plaque=(x,y,d)=>map(2.112-s*x,1.052+y,d);
  relief(g,m.black,'exp98-npr-plate',plaque,roundRect(0,0,.319,.041,.005),-.004,.004,.042);
  for(const [name,word,u,w] of [['brand','ISUZU',-.082,.113],['model','NPR',.065,.122]]){
    inscription(g,m.badge,'exp98-'+name,(x,y,d)=>plaque(u+x,y,d+.005),word,w,.022,
      {gap:.134,depth:.0018,bevel:.00023});
  }
  const marker=(u,v,d)=>map(2.222-s*u,.980+v,d);
  relief(g,m.rubber,'exp98-side-lamp-seat',marker,roundRect(0,0,.185,.096,.024),-.002,.015,.055);
  for(const a of [-1,1]){
    relief(g,m.satinMetal,'exp98-side-lamp-bowl',marker,roundRect(a*.045,0,.078,.061,.014),.011,.019,.054);
    for(let k=-3;k<=3;k++){
      const x=a*.045+k*.009;
      line(g,m.white,[marker(x,-.021,.020),marker(x,.021,.020)],.0016);
    }
  }
  relief(g,m.lens,'exp98-side-lamp',marker,roundRect(0,0,.177,.083,.019),.012,.023,.042);
  // A black inner shield turns back from the painted arch by 38 cm.
  // No section of the lip hangs below the actual lower boundary.
  const liner=(material,profile)=>{
    surface(g,material,lower.length-1,profile.length-1,(u,v)=>{
      const [z,y]=lower[Math.round(u*(lower.length-1))];
      const [dy,d]=profile[Math.round(v*(profile.length-1))];
      return map(z,y+dy,d);
    },!flip);
  };
  liner(m.paint,[[.076,-.010],[.057,.001],[.044,.011],[.028,.013],[0,.008]]);
  liner(m.rubber,[[.016,.011],[-.004,.010],[-.012,.003],[-.012,-.068],[.002,-.38]]);
  const mud=(y,z,x)=>[s*x,y,z];
  surface(g,m.rubber,12,16,(u,v)=>mud(.309+.476*v,1.058-.096*(1-v)**2-.023*u,.667+u*.326),s<0);
  for(let j=0;j<5;j++)line(g,m.black,[[s*(.69+j*.068),.313,.962-.005*j],[s*(.69+j*.068),.417,1.002-.005*j]],.004);
  box(g,m.dark,[s*.964,.678,2.318],[.087,.056,.218],.012);
  box(g,m.amber,[s*1.007,.683,2.302],[.019,.029,.121],.007);
  line(g,m.dark,[[s*.973,.692,2.242],[s*.973,.541,2.259],[s*.973,.541,2.473],[s*.973,.709,2.473]],.014);
  for(let j=0;j<5;j++)line(g,m.grille,[[s*.805,.540,2.255+j*.049],[s*.977,.540,2.255+j*.049]],.009);
  line(g,m.dark,[[s*.806,.538,2.245],[s*.806,.538,2.481]],.013);
  // NPR mirror. A swinging lower arm and upper U brace meet a single case.
  const pivot=(u,v,d)=>map(2.086-s*u,1.486+v,d);
  relief(g,m.black,'exp98-lower-standoff',pivot,roundRect(0,0,.148,.160,.024),-.013,.045,.104);
  relief(g,m.dark,'exp98-upper-standoff',map,roundRect(1.843,2.422,.172,.043,.010),-.008,.038,.08,flip);
  curve(g,m.dark,[pivot(.003,.028,.031),pivot(.003,.084,.036),
    [s*1.085,1.586,2.056],[s*1.151,1.604,1.940],[s*1.173,1.624,1.878],
    [s*1.176,1.677,1.867],[s*1.176,1.885,1.867]],.014);
  curve(g,m.dark,[map(1.889,2.420,.021),[s*1.016,2.420,1.884],[s*1.132,2.402,1.867],
    [s*1.169,2.377,1.867],[s*1.176,2.336,1.867],[s*1.176,2.241,1.867]],.011);
  const mirror=(x,y,d)=>[s*1.173-x,2.068+y,1.827-d+s*.093*x];
  const shell=roundRect(0,0,.174,.431,.042,6);
  strip(g,m.dark,'exp98-mirror-pod',mirror,shell,0,0,
    [[.61,-.091],[.865,-.082],[.973,-.068],[1,-.043],[1,-.004],[.976,.004],[.883,.009],[.842,-.005]]);
  relief(g,m.dark,'exp98-case',mirror,scaleLoop(shell,0,0,.836),-.091,-.028,.04);
  relief(g,m.black,'exp98-reveal',mirror,scaleLoop(shell,0,0,.916),-.042,-.011,.057);
  for(const [y,h] of [[.041,.286],[-.144,.071]]){
    const glass=roundRect(0,y,.140,h,.021,6);
    relief(g,silver(s,y<0),'exp98-reflection',(x,v,d)=>mirror(x,v,d-.009*(x/.070)**2),glass,-.019,-.001,.037);
  }
  for(const y of [-.212,.212])line(g,m.grille,[mirror(0,y*.84,-.048),mirror(0,y*1.07,-.048)],.019);
}
export function nprTrim(g,m,face){
  for(const s of [-1,1]){
    // Black pillar grab straps, visor rails, A-pillar rubber and dash vents.
    const at=(y,d)=>face(s*.881,y,-.039-d);
    curve(g,m.interior,[at(1.804,0),at(1.838,.067),at(1.897,.088),at(2.130,.088),
      at(2.171,.068),at(2.187,0)],.017);
    const visor=box(g,m.interior,[s*.510,2.412,2.024],[.587,.029,.187],.012);
    visor.rotation.x=.163;
    for(const x of [.278,.742])line(g,m.black,[[s*x,2.399,2.088],[s*x,2.482,2.067]],.009);
    box(g,m.dark,[s*.532,1.582,2.207],[.442,.014,.064],.006);
    for(let j=-8;j<=8;j++)box(g,m.black,[s*(.532+j*.023),1.591,2.207],[.008,.005,.056],.002);
    for(const z of [1.25,1.573])line(g,m.black,[[s*.878,2.486,z],[s*.878,2.440,z]],.012);
    line(g,m.interior,[[s*.878,2.440,1.24],[s*.878,2.440,1.583]],.014);
    // Bolstered seat insert and double stitch rows visible through glass.
    surface(g,m.interior,16,38,(u,v)=>{
      const x=(u-.5)*.252,y=1.284+.486*v;
      return [s*.507+x,y,1.266-.046*v+.009*Math.cos(1.17*v-1.1)-.014*(x/.126)**2];
    });
    for(const dx of [-.116,.116])for(const gap of [0,.003]){
      const x=dx+gap;
      line(g,m.upholstery,Array.from({length:14},(_,i)=>[s*.507+x,1.293+i*.036,1.262-i*.00333]),.001);
    }
    for(const x of [-.073,.073])line(g,m.black,[[s*.507+x,1.794,1.119],[s*.507+x,1.868,1.119]],.009);
    const seatbelt=(u,v)=>[s*(.814+.036*Math.sin(v*3.1))+u*.043,.941+1.14*v,1.105+.067*Math.sin(v*3)];
    surface(g,m.rubber,3,24,seatbelt);
    relief(g,m.black,'exp98-belt-end',(x,y,d)=>[s*.835+x,2.078+y,1.089+d],roundRect(0,0,.084,.081,.018),-.112,.025,.11);
  }
  box(g,m.headliner,[0,2.425,1.788],[.366,.114,.374],.038);
  for(let i=-2;i<=2;i++){
    box(g,m.black,[i*.056,2.365,1.791],[.033,.022,.055],.007);
    box(g,m.grille,[i*.056,2.350,1.799],[.022,.009,.036],.003);
  }
  // The stock observation display hangs from two short roof brackets.
  for(const s of [-1,1])line(g,m.dark,[[s*.064,2.275,1.977],[s*.064,2.437,1.930]],.009);
  box(g,m.black,[0,2.269,1.979],[.234,.120,.031],.012);
  box(g,m.screen,[0,2.269,1.961],[.213,.102,.007],.003);
}

function camLatch(g,m,map,x,y,h=.10){
  const f=(a,b,d)=>map(x+a,y+b,d);
  relief(g,m.rubber,'exp98-latch-seal',f,roundRect(0,0,.056,h+.009,.015,3),-.003,.008,.07);
  relief(g,m.dark,'exp98-latch-paddle',f,roundRect(0,.003,.045,h,.014,3),.006,.018,.067);
  relief(g,m.black,'exp98-latch-thumb',f,roundRect(0,.015,.028,.041,.008,3),.017,.020,.151);
  relief(g,m.chrome,'exp98-latch-lock',f,oval(0,-.025,.008,.008,14),.016,.022,.09);
  line(g,m.grille,[f(-.005,-.025,.022),f(.005,-.025,.022)],.0011);
}
function hatch(g,m,map,x,y,w,h){
  const ring=roundRect(x,y,w,h,.022);
  const centered=(u,v,d)=>map(x+u,y+v,d);
  const skirt=roundRect(x,y,w-.016,h-.016,.018);
  mappedPolygon(g,m.dark,ring,(x,y)=>map(x,y,.003),[skirt],false,6);
  strip(g,m.whiteShell,'exp98-locker-edge',map,skirt,x,y,
    [[1.002,-.006],[1,.006],[.995,.008],[.983,.009]]);
  mappedPolygon(g,m.whiteShell,scaleLoop(skirt,x,y,.987),(x,y)=>map(x,y,.009),[],false,6);
  for(const side of [-1,1])camLatch(g,m,(a,b,d)=>centered(a,b,d+.009),side*(w/2-.103),h/2-.089);
  for(const a of [-1,1]){
    const u=a*(w*.5-.159);
    line(g,m.badge,[centered(u-.046,-h*.5,.006),centered(u+.046,-h*.5,.006)],.0043);
  }
}
export function coachWindows(g,m,map,s,windows,door){
  for(const [z,y,w,h] of windows){
    const frame=(u,v,d=0)=>map(z-s*u,y+v,d);
    const border=roundRect(0,0,w+.026,h+.024,.032);
    const inside=roundRect(0,0,w-.065,h-.068,.019);
    // Wrapped double skin: inner frame, blackout border and slightly
    // convex smoked acrylic over a completely open wall aperture.
    const layer=([outline,d])=>outline.map(p=>frame(...p,d));
    const spans=[[border,-.005],[border,.012],[scaleLoop(border,0,0,.99),.020],
      [inside,.025],[inside,-.027],[scaleLoop(inside,0,0,1.014),-.035]];
    loft(g,m.dark,'exp98-sash-return',spans.map(layer));
    const blade=(u,v,d)=>frame(u,v,d+.021+.008*(1-(u/(w*.51))**2)*(1-(v/(h*.51))**2));
    mappedPolygon(g,m.privacyGlass,inside,(x,y)=>blade(x,y,0),[],false,7);
    strip(g,m.rubber,'exp98-sash-wiper',frame,inside,0,0,[[1.04,.024],[1.003,.028],[.992,.024],[.992,.017]]);
    strip(g,m.headliner,'exp98-inside-trim',frame,inside,0,0,[[1.10,-.005],[1.064,-.030],[.982,-.035]]);
    line(g,m.grille,[frame(-w*.44,h*.5-.013,.021),frame(w*.44,h*.5-.013,.021)],.009);
    for(const t of [-1,1]){
      const u=w*.325*t;
      line(g,m.interior,[frame(u,-h*.50+.081,-.022),frame(u,-h*.5+.035,-.033)],.008);
      line(g,m.dark,[frame(u,-h*.5+.082,-.020),frame(u+t*.045,-h*.5+.082,-.020)],.006);
      line(g,m.satinMetal,[frame(t*w*.457,h*.265,-.052),frame(t*w*.428,-h*.225,-.054)],.005);
    }
    // Wedge-mounted white courtesy lamp looks down at the access door.
    const light=(x,y,d)=>frame(x,y-h*.5-.147,d+.47*y);
    relief(g,m.black,'exp98-utility-light',light,roundRect(0,0,.137,.074,.013),-.028,.064,.063);
    relief(g,m.satinMetal,'exp98-utility-lip',light,roundRect(0,-.005,.095,.040,.009),.063,.068,.08);
    for(let i=-2;i<=2;i++)relief(g,m.white,'exp98-led',light,oval(i*.015,-.005,.006,.007,10),.067,.071,.07);
    relief(g,m.lens,'exp98-cover',light,roundRect(0,-.005,.086,.036,.009),.069,.073,.044);
  }
  if(s<0){
    const local=(x,y,d)=>map(x,y,d);
    strip(g,m.rubber,'exp98-entry-seal',local,door,-.914,1.724,
      [[1.024,-.012],[1.012,.003],[1,.005],[.978,.006],[.968,-.04]]);
    const skin=scaleLoop(door,-.914,1.724,.979,.992);
    mappedPolygon(g,m.whiteShell,skin,(z,y)=>map(z,y,.011),[],false,7);
    strip(g,m.whiteShell,'exp98-entry-fold',map,skin,-.914,1.724,[[.997,-.032],[1,.002],[1,.011]]);
    mappedPolygon(g,m.headliner,skin,(z,y)=>map(z,y,-.032),[],true,7);
    camLatch(g,m,(a,b,d)=>map(a,b,.014+d),-1.128,1.892,.111);
    for(const y of [1.182,2.196]){
      relief(g,m.dark,'exp98-door-stop',map,oval(-.914,y,.018,.018,16),.008,.018,.10);
      relief(g,m.satinMetal,'exp98-door-stud',map,oval(-.914,y,.010,.010,6),.016,.020,.07);
    }
    for(const y of [1.174,1.575,2.203]){
      relief(g,m.whiteShell,'exp98-hinge-base',map,roundRect(-.613,y,.073,.047,.007),-.003,.015,.073);
      line(g,m.badge,[map(-.613,y-.036,.016),map(-.613,y+.036,.016)],.0086);
    }
    // Stowed ribbed entry stair sits in the black sill below the door.
    box(g,m.dark,[-1.048,.862,-.906],[.058,.225,.565],.012);
    for(const dy of [-.090,-.045,.045,.090])
      line(g,m.black,[[-1.078,.861+dy,-1.175],[-1.078,.861+dy,-.642]],.010);
    for(const z of [-1.122,-.679])relief(g,m.satinMetal,'exp98-step-release',(x,y,d)=>[-1.08-d,y,x],oval(z,.862,.010,.010,6),-.006,.007,.09);
    hatch(g,m,map,-2.643,1.377,1.058,.474);
    // Small service door immediately over the tire, with inset corner.
    const hatchCenter=-1.799;
    const service=roundRect(hatchCenter,1.321,.347,.401,.031);
    relief(g,m.whiteShell,'exp98-service-hatch',map,service,-.005,.013,.049);
    strip(g,m.badge,'exp98-service-lip',map,service,hatchCenter,1.321,[[.997,.008],[.979,.015],[.961,.013]]);
    line(g,m.badge,[[-.119,-.140],[-.119,.082],[-.066,.089],[-.061,.140],[.127,.140]]
      .map(([x,y])=>map(hatchCenter+x,1.321+y,.014)),.002);
    relief(g,m.dark,'exp98-service-lock',map,oval(-1.828,1.224,.025,.025,18),.008,.022,.11);
    relief(g,m.black,'exp98-hold-open',map,roundRect(-1.582,1.884,.063,.062,.011),-.006,.021,.12);
    relief(g,m.chrome,'exp98-striker',map,oval(-1.582,1.884,.012,.012,12),.015,.024,.12);
  }else{
    // The driver wall has just one large locker and two exposed fittings.
    // There is no second entry door, toilet hatch or paired work-side locker.
    const side=(x,y,d)=>map(-x,y,d);
    hatch(g,m,side,2.633,1.371,1.064,.496);
    for(const x of [.908,1.635]){
      relief(g,m.rubber,'exp98-gland',side,oval(x,1.814,.030,.048,20),-.004,.010,.11);
      relief(g,m.satinMetal,'exp98-fitting',side,oval(x,1.828,.016,.016,12),.007,.025,.15);
      line(g,m.grille,[side(x,1.778,.024),side(x,1.855,.024)],.006);
      relief(g,m.grille,'exp98-weeps',side,oval(x,1.751,.010,.010,12),-.003,.005,.07);
    }
    const frame=(x,y,d)=>[1.084+d,y,x];
    curve(g,m.grille,[frame(.983,1.379,-.068),frame(.784,1.379,0),frame(.733,1.478,0),
      frame(.733,2.335,0),frame(.759,2.576,0),frame(.857,2.668,0),frame(1.03,2.676,-.085)],.014);
    line(g,m.grille,[frame(1.033,1.353,0),frame(1.033,2.653,0),frame(1.079,2.682,-.086)],.014);
    for(const y of [1.405,1.686,1.976,2.261,2.545]){
      line(g,m.dark,[frame(.733,y,0),frame(1.033,y,0)],.013);
      line(g,m.dark,[frame(1.033,y,0),frame(1.033,y,-.091)],.012);
    }
  }
  for(const [z,y] of [[-.304,1.181],[-2.870,.899],[-.375,.823],[.670,.824]]){
    const side=(x,y,d)=>map(z-s*x,y,d);
    relief(g,m.dark,'exp98-thru-bolt',side,oval(0,y,.016,.016,16),-.005,.010,.05);
    relief(g,m.badge,'exp98-thru-lock',side,oval(0,y,.008,.008,6),.008,.014,.15);
  }
  const skirt=(z,y,d)=>map(-s*z,y,d);
  const lower=roundRect(s*2.735,.904,.598,.201,.050,4);
  strip(g,m.black,'exp98-cubby',skirt,lower,s*2.735,.904,[[1.015,.003],[1,.014],[.984,.015],[.980,.002]]);
  relief(g,m.badge,'exp98-cubby-lock',skirt,oval(s*2.729,.874,.010,.010,6),-.001,.012,.11);
  // Flaps hang across the width of the tire and return at their ends.
  const flap=(x,y,d)=>[s*.868-x,y,-2.224-d-.041*((.607-y)/.321)**2];
  const bottom=roundRect(0,.548,.363,.488,.026);
  mappedPolygon(g,m.rubber,bottom,(x,y)=>flap(x,y,.022),[],false,8);
  mappedPolygon(g,m.rubber,bottom,(x,y)=>flap(x,y,-.004),[],true,8);
  strip(g,m.rubber,'exp98-mudflap',flap,bottom,0,.548,[[1,-.004],[1,.022]]);
  for(let i=-3;i<=3;i++){
    line(g,m.black,Array.from({length:9},(_,j)=>flap(i*.045,.335+.046*j,.022)),.003);
  }
  relief(g,m.badge,'exp98-flap-tag',flap,roundRect(0,.339,.216,.021,.004),.019,.026,.061);
  for(const x of [-.105,.105]){
    line(g,m.grille,[flap(x,.703,.024),flap(x,.858,.031),flap(x,.914,-.018)],.025);
    relief(g,m.satinMetal,'exp98-flap-rivet',flap,oval(x,.745,.009,.009,6),.041,.055,.066);
  }
}

// Cloth draped over the stowed 37-inch tire. The two tapes and the
// draw-string share this surface, including the uneven gathered shoulder.
function coveredSpare(g,m,rear){
  const face=(x,y,d)=>[-.575-x,1.568+y,rear-d];
  const cloth=(x,y)=>{
    const t=Math.hypot(x,y)/.445,a=Math.atan2(y,x);
    const hem=.43*Math.sin(22*a+4*t)+.30*Math.sin(34*a-1.6*t)+.27*Math.cos(47*a+t*5);
    const bend=.8*Math.sin(22*y)+4.5*x;
    const pleats=.52*Math.sin(y*61-49*x*x+bend)+.26*Math.sin(y*97+14*x-3*bend)
      +.22*Math.cos(34*y+6*x+bend);
    const gathers=smooth(y,.169,.412)*Math.cos(132*x+5*y+26*x*y);
    const bow=.007*(1-Math.min(1,(x/.248)**2));
    return -.013-bow+.0068*pleats*(.36+smooth(Math.abs(x),.115,.246))*(1-.6*t**4)
      -.016*t**5*(1+.45*hem)+.010*gathers-.008*Math.exp(-(((Math.abs(x)-.255)/.031)**2));
  };
  const top=(x,y,d)=>face(x,y,cloth(x,y)+d);
  const sections=Array.from({length:45},(_,i)=>[.003+.442*i/44,0]);
  sections.push([.457,.007],[.471,.022],[.480,.043],[.485,.068],[.487,.105],
    [.487,.172],[.482,.243],[.473,.303],[.457,.338],[.416,.356],[.104,.358]);
  const wrap=(r,z,a)=>{
    const u=Math.min(.445,r)*Math.cos(a),v=Math.min(.445,r)*Math.sin(a);
    const f=cloth(u,v);
    const wrinkled=r+.0018*smooth(r,.424,.46)*Math.cos(a*40+z*17);
    const h=f*(1-smooth(z,0,.144))-.028*smooth(z,0,.144)-z;
    return face(wrinkled*Math.cos(a),wrinkled*Math.sin(a),h);
  };
  const circumference=(r,z,n=168)=>Array.from({length:n},(_,i)=>wrap(r,z,i*Math.PI*2/n));
  loft(g,m.canvas,'exp98-tensioned-cover',sections.map(p=>circumference(...p)),true);
  relief(g,m.canvas,'exp98-cover-centre',top,oval(0,0,.0036,.0036,18),-.002,.0005,.03);
  for(const [r,z] of [[.437,0],[.487,.077],[.473,.303]]){
    const hem=circumference(r,z,130);
    line(g,m.canvas,[...hem,hem[0]],.003);
  }
  for(const side of [-1,1]){
    const path=(u,v,d)=>{
      const x=(u-.5)*.029+side*(.249-.010*v+.008*Math.sin(2*Math.PI*v))+.047*(v-.5);
      const more=Math.max(0,Math.abs(v-.5)-.465);
      const y=(2*v-1)*Math.sqrt(.444**2-x*x);
      return top(x,y,d-.108*(more/.035)**2);
    };
    surface(g,m.rubber,5,92,(u,v)=>path(u,v,.006));
    // Roll the tape over the top and bottom, back to the tie-down eyes.
    for(const end of [0,1])surface(g,m.rubber,6,16,(u,v)=>{
      const a=path(u,end,.006),dy=end?1:-1,local=a[0]+.575;
      const radius=Math.sqrt(.489**2-local*local);
      const y=1.568+dy*radius;
      return [a[0],lerp(a[1],y,Math.min(1,v*3)),lerp(a[2],rear+.329,v)];
    },!end);
    for(const u of [.13,.87])line(g,m.dark,Array.from({length:60},(_,i)=>path(u,i/59,.0066)),.0009);
    for(const v of [.081,.858]){
      const buckle=(x,y,d)=>path(.50+x/.029,v+y/.704,d);
      strip(g,m.black,'exp98-tape-clip',buckle,roundRect(0,0,.051,.071,.009),0,0,
        [[1,.001],[1,.013],[.891,.019],[.740,.018],[.719,.006]]);
      relief(g,m.grille,'exp98-tape-bar',buckle,roundRect(0,0,.049,.011,.003),.005,.019,.065);
    }
  }
  const cord=Array.from({length:40},(_,i)=>{
    const x=-.245+.489*i/39;
    return top(x,.319-.047*x-.27*x*x,.009);
  });
  line(g,m.dark,cord,.0046);
  for(let i=-3;i<=3;i++){
    const x=.068*i;
    relief(g,m.grille,'exp98-eyelet',top,oval(x,.319-.047*x-.27*x*x,.008,.008,12),-.002,.011,.12);
  }
  line(g,m.black,[top(-.024,.325,.009),top(.007,.234,.011),top(.033,.313,.009)],.004);
  relief(g,m.rubber,'exp98-cord-lock',top,roundRect(.003,.216,.034,.077,.009),.000,.017,.11);
}

export function expTail(g,m,tail,back){
  // Staggered upper lamps, big storage box on the left and the tire on
  // the right. Amber, stop and reverse positions are separate circuits.
  const wall=(u,v,d=0)=>tail(-u,v,d);
  // The travel cap ends 11 mm behind the centre of the curved rear wall.
  // Keep the name on its flat face and bridge that step at each fastener.
  const cap=(x,y,d)=>[-x,y,-3.311-d];
  inscription(g,m.dark,'exp98-cap-earth',(u,v,d)=>cap(u-.682,2.683+v,d-.0002),
    'EARTH',.269,.055,{gap:.313,depth:.00125,bevel:.00014});
  inscription(g,m.black,'exp98-cap-cruiser',(u,v,d)=>cap(u-.339,2.683+v,d-.0002),
    'CRUISER',.397,.055,{gap:.127,depth:.0014,bevel:.0011});
  relief(g,m.rubber,'exp98-camera-gland',wall,roundRect(0,2.542,.031,.110,.012),-.006,.012,.076);
  line(g,m.dark,[wall(0,2.451,.021),wall(0,2.531,.019),wall(0,2.577,.011)],.0062);

  for(const s of [-1,1]){
    for(const [ax,y,emitter,cover] of [[.473,2.415,m.reverse,m.lens],
      [.584,2.293,m.red,m.redLens],[.695,2.165,m.amber,m.lens]]){
      const center=s*ax,ratio=.462;
      const profile=(material,name,rings)=>turned(g,material,name,wall,center,y,rings,{aspect:ratio});
      profile(m.rubber,'exp98-oval-seat',[[.104,-.005],[.102,.017],[.098,.023],[.090,.024],[.087,.012]]);
      profile(m.badge,'exp98-oval-rim',[[.092,.015],[.089,.024],[.083,.024],[.078,.018]]);
      const shape=oval(center,y,.088,.088*ratio,42);
      relief(g,emitter,'exp98-lamp-plate',wall,shape,.003,.017,.037);
      for(let i=-3;i<=3;i++)for(let j=-1;j<=1;j++){
        if(Math.abs(i)===3&&j!==0)continue;
        const x=center+i*.021,h=y+j*.0175;
        turned(g,m.grille,'exp98-prism-well',wall,x,h,[[.010,.017],[.008,.021],[.006,.020]],{n:10,aspect:.837});
        relief(g,emitter,'exp98-diode',wall,oval(x,h,.0067,.0060,10),.017,.023,.15);
      }
      relief(g,cover,'exp98-oval-lens',wall,shape,.020,.032,.10);
    }
    const post=.888*s;
    const clasp=(x,y,d)=>cap(post+x,y,d);
    line(g,m.badge,[wall(post,2.275,.008),wall(post,2.514,.009),clasp(0,2.563,.018)],.008);
    relief(g,m.dark,'exp98-cap-strap',clasp,roundRect(0,2.612,.028,.125,.006),-.041,.006,.093);
    relief(g,m.satinMetal,'exp98-cap-seat',clasp,roundRect(0,2.667,.052,.046,.005),-.012,.010,.042);
    for(const dx of [-.017,.017])
      relief(g,m.dark,'exp98-cap-stud',clasp,oval(dx,2.668,.0038,.0038,6),.009,.013,.082);
    relief(g,m.grille,'exp98-draw-catch',clasp,roundRect(0,2.569,.039,.083,.008),-.003,.016,.143);
    relief(g,m.satinMetal,'exp98-catch-handle',clasp,roundRect(0,2.577,.021,.051,.006),.011,.020,.116);
    line(g,m.satinMetal,[clasp(-.013,2.593,.019),clasp(-.012,2.650,.014),clasp(0,2.659,.014),
      clasp(.012,2.650,.014),clasp(.013,2.593,.019)],.0029);
    relief(g,m.whiteShell,'exp98-corner-strut',wall,roundRect(.888*s,2.370,.045,.171,.017),-.009,.033,.152);
  }
  relief(g,m.black,'exp98-camera-foot',wall,roundRect(0,2.418,.075,.069,.015),-.007,.050,.092);
  turned(g,m.grille,'exp98-camera',wall,0,2.414,[[.027,.042],[.025,.056],[.016,.064],[.013,.056]]);
  relief(g,m.glossBlack,'exp98-camera-glass',wall,oval(0,2.414,.014),.046,.060,.1);
  relief(g,m.dark,'exp98-flood',wall,roundRect(0,2.278,.186,.110,.025),-.006,.047,.14);
  relief(g,m.grille,'exp98-lamp-case',wall,roundRect(0,2.278,.161,.082,.014),.040,.051,.073);
  for(const x of [-.051,-.026,0,.026,.051]){
    turned(g,m.satinMetal,'exp98-led-cup',wall,x,2.278,[[.013,.051],[.013,.06],[.008,.056]],{n:16});
    relief(g,m.white,'exp98-work-lamp',wall,oval(x,2.278,.008,.008,14),.050,.058,.08);
  }
  relief(g,m.lens,'exp98-flood-glass',wall,roundRect(0,2.278,.152,.061,.011),.050,.064,.08);
  box(g,m.whiteShell,[.505,1.535,-3.425],[.938,.985,.31],.043);
  const locker=(x,y,d)=>[.505-x,1.535+y,-3.581-d];
  relief(g,m.dark,'exp98-cargo-seal',locker,roundRect(0,-.024,.788,.831,.019),-.006,.008,.015);
  relief(g,m.whiteShell,'exp98-rear-locker',locker,roundRect(0,-.024,.769,.812,.013),.003,.015,.036);
  for(const x of [-.232,.232]){
    camLatch(g,m,(x,y,d)=>locker(x,y,d+.015),x,-.334,.105);
    line(g,m.badge,[locker(x-.047,.391,.004),locker(x+.047,.391,.004)],.006);
  }
  coveredSpare(g,m,back);
  // Frame head, swing-arm pedestal and retaining bolts sit on the bumper.
  box(g,m.black,[-.572,1.262,-3.405],[.225,.821,.137],.019);
  box(g,m.dark,[-.572,1.035,-3.457],[.227,.083,.171],.012);
  box(g,m.grille,[0,1.014,-3.388],[.819,.228,.176],.011);
  box(g,m.black,[.043,1.066,-3.511],[.568,.199,.028],.008);
  const beam=(x,y,d)=>[-x,y,-3.529-d];
  for(const u of [-.167,.159])for(const v of [1.002,1.129])
    relief(g,m.satinMetal,'exp98-frame-stud',beam,oval(u,v,.009,.009,6),-.008,.005,.06);
  box(g,m.dark,[0,.879,-3.399],[2.063,.176,.257],.011);
  for(const s of [-1,1]){
    box(g,m.dark,[s*.423,.701,-3.216],[.124,.323,.508],.014);
    line(g,m.grille,[[s*.428,.494,-2.95],[s*.428,.514,-3.298],[s*.425,.709,-3.480]],.042);
    box(g,m.black,[s*.592,.856,-3.403],[.091,.209,.276],.014);
    const fitting=(x,y,d)=>beam(s*.580+x,y,d);
    strip(g,m.grille,'exp98-tow-pocket',fitting,roundRect(0,.763,.123,.11,.024),0,.763,
      [[1,-.149],[1,.041],[.87,.052],[.644,.052],[.599,-.094]]);
    const station=(x,y,d)=>beam(s*(.847+x),.875+y,d);
    const seg=(x,y,d)=>station(s*x,y,d);
    relief(g,m.black,'exp98-lamp-assy',seg,roundRect(0,0,.356,.147,.016),-.016,.027,.071);
    for(const [u,w,emitter,cover] of [[-.126,.057,m.reverse,m.lens],[-.016,.153,m.red,m.redLens],[.114,.091,m.amber,m.lens]]){
      const shape=roundRect(s*u,0,w,.093,.008);
      relief(g,emitter,'exp98-lower-signal',seg,shape,.018,.037,.15);
      for(let k=1;k<Math.round(w/.011);k++){
        const x=s*(u-w/2+.011*k);
        line(g,m.grille,[seg(x,-.033,.037),seg(x,.033,.037)],.0012);
      }
      relief(g,cover,'exp98-lower-lens',seg,shape,.032,.041,.083);
    }
  }
  box(g,m.dark,[0,.665,-3.276],[.847,.169,.275],.019);
  const winch=(u,v,d)=>[-u,.673+v,-3.425-d];
  const slot=roundRect(0,0,.286,.077,.030);
  strip(g,m.satinMetal,'exp98-aft-fairlead',winch,slot,0,0,
    [[1.11,-.016],[1.11,.009],[.97,.023],[.771,.022],[.722,-.033]]);
  relief(g,m.rubber,'exp98-winch',winch,slot,-.023,-.007,.11);
  line(g,m.rubber,[winch(0,0,-.019),winch(-.095,-.006,.019),winch(-.322,-.058,.069)],.011);
  line(g,m.satinMetal,[[-.563,.530,-3.242],[.563,.530,-3.242]],.022);
  curve(g,m.redPaint,[winch(-.256,-.041,.057),winch(-.366,-.067,.069),winch(-.413,-.039,.072),
    winch(-.391,-.015,.069),winch(-.36,-.025,.059)],.010);
}
