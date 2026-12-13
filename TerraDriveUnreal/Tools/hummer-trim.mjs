// MY24 3X SUV, not the pickup. Detail pieces take the actual panel samplers
// used by the body so the light bar, emblems and charge hatch follow the draw.
import {silver} from './driving-mirrors.mjs';
import {scaleLoop,loft,roundRect,oval,relief,turned} from './formed-trim.mjs';
import {inscription} from './casting.mjs';
import {moldedOptic,opticFace,passiveRuby} from './vehicle-optics.mjs';

const offset=(surface,x,y,d=0)=>(u,v,h)=>surface(x+u,y+v,d+h);
const onSheet=read=>(u,v,d)=>{
  const [x,y,z]=read(u,v);
  return [x,y,z+d];
};

export function hummerSignature(g,m,{surface,curvedLine},face){
  // The six letter cells use about three fifths of the bar width. Each
  // outer DRL is about one and a half cells wide. See the head-on 3X.
  const front=onSheet(face),pitch=.206;
  for(const [i,letter] of [...'HUMMER'].entries()){
    const x=(i-2.5)*pitch,bar=offset(front,x,1.258);
    const surround=[[.204,.083,.007,-.016],[.204,.080,.006,-.003],
      [.199,.077,.005,.002],[.191,.068,.004,.002],[.188,.063,.003,-.002]];
    loft(g,m.satinMetal,'3x-six-bay-edge',surround.map(([w,h,r,d])=>
      roundRect(0,0,w,h,r).map(([a,b])=>bar(a,b,d))));
    relief(g,m.white,'3x-white-light-guide',bar,roundRect(0,0,.192,.067,.004),-.007,.001,.035);
    inscription(g,m.glossBlack,'3x-block-'+i,offset(bar,0,0,.001),letter,.104,.039,
      {depth:.00175,bevel:.00035});
    for(const v of [-.022,.022]){
      surface(g,m.headlampReflector,36,3,(u,t)=>bar((u-.5)*.186,v+(t-.5)*.013,
        .001+.0015*Math.sin(u*12*Math.PI)**2)).name='3x-fresnel-border';
    }
    surface(g,m.lens,36,6,(u,v)=>bar((u-.5)*.196,(v-.5)*.070,
      .005+.002*Math.sin(u*Math.PI)+.00035*Math.cos(u*36*Math.PI)))
      .name='3x-signature-cover-'+i;
    // The dark lower half forms a forward lip, then turns back under
    // the light. It catches a single long reflection just below each H.
    relief(g,m.black,'3x-recess-below-guide',front,roundRect(x,1.178,.204,.080,.007),-.016,-.006);
    surface(g,m.glossBlack,18,18,(u,v)=>bar((u-.5)*.199,-.119+v*.081,
      -.005+.017*Math.sin(v*Math.PI)**2)).name='3x-folded-facet';
    relief(g,m.satinMetal,'3x-bar-reveal',front,roundRect(x,1.209,.195,.005,.002),-.006,.002,.04);
  }
  const vent=offset(front,0,1.073);
  relief(g,m.black,'3x-hooding-slot',vent,roundRect(0,0,1.127,.050,.017),-.012,.004,.06);
  for(const side of [-1,1]){
    for(let i=0;i<22;i++){
      const x=side*(.018+.024*i);
      relief(g,m.grille,'3x-vent-web',vent,[[x-.012,-.011],[x-.005,-.011],[x+.009,.011],[x+.002,.011]],
        .001,.006,.06);
    }
    curvedLine(g,m.dark,[1.048,1.082,1.137,1.275,1.325].map(y=>front(side*.620,y,.001)),.0024);
    const corner=offset(front,side*.777,1.258);
    relief(g,m.glossBlack,'3x-lateral-pocket',corner,roundRect(0,-.032,.308,.153,.017),-.018,.0005,.033);
    relief(g,m.chrome,'3x-running-light-edge',corner,roundRect(0,-.006,.303,.076,.008),-.006,.004,.050);
    relief(g,m.white,'3x-running-strip',corner,roundRect(0,.003,.294,.039,.004),.002,.009);
    surface(g,m.headlampReflector,108,4,(u,v)=>corner((u-.5)*.293,-.052+.028*v,
      .003+.005*Math.sin(u*18*Math.PI)**2)).name='3x-sawtooth-return';
    const turn=offset(front,side*.954,1.245);
    relief(g,m.black,'3x-blinker-seat',turn,roundRect(0,0,.057,.135,.014),-.016,.004);
    for(let i=0;i<8;i++)
      relief(g,m.amber,'3x-fluted-marker',turn,roundRect(side*(i-3.5)*.002,i*.014-.049,.036,.0135,.003),.002,.011);
    surface(g,m.lens,48,14,(u,v)=>front(side*.803+(u-.5)*.357,1.235+.142*(v-.5),
      .013+.003*Math.sin(Math.PI*u)+.00042*Math.cos(u*42*Math.PI)));
  }
}

export function hummerProjector(g,m,side,bumperFace){
  // One outboard projector under a swept lens. The inboard section is a
  // fluted reflector. Both pieces follow the increasing corner rake.
  const front=onSheet(bumperFace),local=offset(front,side*.904,.960);
  turned(g,m.glossBlack,'3x-projector-shell',local,0,0,[
    [.042,-.067],[.042,-.031],[.039,-.020],[.033,-.021],[.033,-.031]],{aspect:.94});
  turned(g,m.headlampReflector,'3x-projector-cup',local,0,0,[
    [.033,-.030],[.032,-.024],[.029,-.025],[.019,-.037]],{aspect:.94});
  relief(g,m.headlampCore,'3x-led',local,oval(0,0,.022,.019,32),-.051,-.033,.10);
  relief(g,m.lens,'3x-collimator',local,oval(0,0,.027,.025,32),-.037,-.027,.22);
  for(let i=0;i<6;i++){
    const y=.922+i*.012;
    relief(g,m.headlampReflector,'3x-corner-return',front,roundRect(side*.827,y,.059,.009,.003),
      -.066,-.027-.0008*i);
  }
  for(const [x,y] of [[.752,.861],[1.033,.928]]){
    const sensor=offset(front,side*x,y);
    turned(g,m.black,'3x-echo-seat',sensor,0,0,[[.015,-.006],[.014,.003],[.012,.003],[.011,.0004]],{n:24});
    relief(g,m.grille,'3x-range-sensor',sensor,oval(0,0,.0115,.0115,24),-.004,.0018);
  }
}

export function hummerCooling(g,m,{surface},bumperFace){
  const front=onSheet(bumperFace);
  // Staggered, diagonally braced louvres inside the lower intake.
  for(const y of [.859,.905,.952]){
    surface(g,m.grille,96,5,(u,v)=>front((u-.5)*1.265,y+(v-.5)*.013,
      -.021-.005*(1-Math.sin(v*Math.PI)))).name='3x-airfoil';
    for(const s of [-1,1]){
      for(let i=0;i<24;i++){
        const x=s*(.010+i*.016);
        surface(g,m.grille,2,3,(u,v)=>front(x+.003*(u-.5)+v*s*.012,y-.008+v*.017,
          -.036+v*.012)).name='3x-blade-brace';
      }
    }
  }
  for(const side of [-1,1]){
    const cheek=offset(front,side*.521,.912);
    relief(g,m.grille,'3x-intake-stop',cheek,roundRect(0,0,.203,.139,.012),-.080,-.040);
    for(let i=0;i<5;i++){
      surface(g,m.black,28,5,(u,v)=>cheek((u-.5)*.199,.026*(i-2)+(v-.5)*.017,
        -.046+.025*v)).name='3x-shutter';
    }
  }
  inscription(g,m.chrome,'3x-grille-script',offset(front,.521,.940,-.016),
    'GMC',.105,.026,{border:m.dark,line:.00055,depth:.0021,gap:.079});
  const eye=offset(front,0,.914);
  relief(g,m.glossBlack,'3x-front-camera-seat',eye,roundRect(0,0,.060,.058,.011),-.078,-.014);
  turned(g,m.black,'3x-camera-tube',eye,0,0,[[.018,-.014],[.017,-.005],[.014,-.003],[.011,-.005]],{n:28});
  relief(g,m.lens,'3x-camera',eye,oval(0,0,.012,.012,32),-.011,-.004);
}

export function hummerSkid(g,m,{perforatedFace,curvedLine,surface,interpolate},nose,round,inset){
  const metal=m.hummerAccent;
  // Y,Z section across the skid. Return it beneath the chassis at the
  // base. Two slots and the recesses under the shackle pins are openings.
  const profile=[[.425,-.320],[.464,-.199],[.523,-.064],[.575,.025],
    [.636,.088],[.734,.134],[.788,.137],[.825,.108]];
  const front=(x,y,d=0)=>{
    const u=Math.abs(x);
    const crease=.005*Math.exp(-(((u-.214)/.006)**2));
    const crown=.009*Math.exp(-(((u-.291)/.047)**4));
    const pad=.037*Math.exp(-(((u-.494)/.134)**8))*Math.exp(-(((y-.689)/.113)**4));
    return [x,y,nose+interpolate(profile,y,1)+d-.019*(x/.625)**2+pad-crease+crown];
  };
  const contour=round([[-.516,.425],[.516,.425],[.609,.534],[.649,.749],[.609,.826],[.356,.826],
    [.318,.795],[-.318,.795],[-.356,.826],[-.609,.826],[-.649,.749],[-.609,.534]],.012);
  const sides=[-1,1];
  const pockets=sides.map(s=>round([[s*.362,.599],[s*.577,.599],[s*.607,.755],
    [s*.586,.789],[s*.396,.789],[s*.361,.756]],.014));
  const vents=sides.map(s=>round([[s*.036,.521],[s*.279,.521],[s*.334,.580],[s*.038,.580]],.016));
  perforatedFace(g,metal,contour,[...pockets,...vents],front,.014).name='hummer-formed-front-skid';
  for(const [i,s] of sides.entries()){
    inset(vents[i],front,.059,.071,m.dark,m.black);
    inset(pockets[i],front,.098,.084,m.black,m.dark);
    // Flanged edges turn into the wing return, covering the join up to
    // the cooler opening. Follow the same profile down to the first bend.
    const shoulder=[[.425,.516],[.534,.609],[.749,.649],[.826,.609]];
    surface(g,metal,16,30,(u,v)=>{
      const y=.425+.401*v,p=front(s*interpolate(shoulder,y,1),y);
      return [p[0]-s*.014*u,p[1],p[2]-.113*u];
    },s>0).name='3x-skid-fold';
    curvedLine(g,m.dark,Array.from({length:22},(_,i)=>{
      const y=.594+.198*i/21;
      return front(s*.214,y,.001);
    }),.0017);
    // A cast bow with an open throat pivots on the ribbed cross pin.
    const bow=(x,y,z)=>[s*(.492+x),y,nose+z];
    const ring=curvedLine(g,m.black,[
      bow(-.066,.712,.114),bow(-.066,.637,.146),bow(-.060,.611,.148),
      bow(-.046,.601,.148),bow(0,.600,.148),bow(.046,.601,.148),
      bow(.060,.611,.148),bow(.066,.637,.146),bow(.066,.712,.114)
    ],.017);
    ring.name='3x-forged-eye';
    const pin=(x,y,d)=>bow(s*x,.710+y,.102+d);
    relief(g,m.grille,'3x-clevis',pin,roundRect(0,0,.161,.077,.021),-.069,.021,.116);
    relief(g,m.black,'3x-pin-saddle',pin,roundRect(0,-.012,.084,.087,.011),.018,.043);
    for(let k=0;k<6;k++){
      relief(g,m.grille,'3x-pin-rib',pin,roundRect(0,-.011+(k-2.5)*.011,.066,.006,.002),.040,.047);
    }
    for(const y of [.474,.787])relief(g,m.grille,'3x-skid-fixing',front,
      oval(s*.234,y,.006,.005,6),-.004,.003);
  }
}

function evBadge(g,m,map){
  const small=offset(map,.048,-.0135);
  inscription(g,m.chrome,'ev-h',offset(map,-.020,0),'H',.082,.043,{border:m.dark,line:.0008});
  inscription(g,m.glossBlack,'ev-script',small,'EV',.046,.014,
    {gap:.10,depth:.0017,bevel:.00028,slant:.09});
}

export function hummerGate(g,m,geometry,tail,roofRear){
  const {surface,roundedBox,sweptBumper}=geometry;
  const back=(u,v,d)=>[-u,v,tail-d];
  const ruby=passiveRuby(m.red);
  for(const side of [-1,1]){
    // An hourglass made from two mirrored notches, both in the guide
    // and its bezel. A slim silver blade runs inside the opening.
    const local=offset(back,-side*.959,1.107);
    relief(g,m.glossBlack,'3x-tail-tub',local,roundRect(0,0,.177,.553,.035),-.070,.064,.18);
    relief(g,m.black,'3x-tail-pocket',local,roundRect(0,0,.142,.445,.021),.056,.070);
    for(const y of [-.21,.21])for(const i of [-1,0,1])
      relief(g,m.grille,'3x-case-rib',local,roundRect(0,y+i*.006,.112,.003,.001),.068,.072);
    const notch=(x,y)=>[[-x,-y],[x,-y],[x,-.079],[x-.010,-.051],[x-.010,.051],
      [x,.079],[x,y],[-x,y],[-x,.079],[.010-x,.051],[.010-x,-.051],[-x,-.079]];
    const border=(name,material,loops)=>loft(g,material,name,loops.map(([x,y,d])=>
      notch(x,y).map(([u,v])=>local(u,v,d))));
    border('3x-molded-stop-carrier',ruby,[
      [.068,.200,.062],[.066,.198,.076],[.064,.195,.078],[.038,.169,.078],[.037,.168,.069]]);
    border('3x-stop-guide',m.red,[
      [.060,.192,.076],[.059,.191,.080],[.054,.186,.081],[.045,.176,.081],[.043,.174,.077]]);
    relief(g,m.chrome,'3x-centre-light-blade',local,roundRect(0,.014,.014,.241,.005),.069,.075,.088);
    moldedOptic(g,m.reverse,'3x-reverse-cell',opticFace([side*.959,.956,tail-.076],.063,.022,.004,.002),
      {cells:9,rows:5,relief:.00085});
    const cover=opticFace([side*.959,1.107,tail-.084],.146,.446,.019,.005);
    surface(g,m.lens,14,24,(u,v)=>cover(u,v,0),true).name='3x-tail-crystal';
    const wrap=(u,v,d)=>[side*(1.040+d),1.106+v,tail-.007-side*u];
    relief(g,ruby,'3x-side-reflector',wrap,roundRect(0,0,.069,.191,.014),-.015,.008,.13);
    // The black D-post meets a dark header and the painted quarter ahead.
    roundedBox(g,m.glossBlack,side*.954,1.376,tail+.019,.142,.105,.130,.029);
    // Rear step has a wide setback in the middle and two raised tread pads,
    // directly over the protector boxes. Reflectors sit in the high returns.
    const block=offset(back,-side*.454,.588);
    relief(g,m.black,'3x-rear-protector',block,roundRect(0,0,.433,.267,.032),-.097,.152,.16);
    relief(g,m.dark,'3x-protector-door',block,roundRect(0,.020,.340,.169,.012),.146,.158,.044);
    for(let i=0;i<3;i++)
      relief(g,m.grille,'3x-door-ridge',block,roundRect(0,-.077-i*.016,.316,.009,.003),.145,.156);
    for(let i=0;i<16;i++){
      const board=(u,v,d)=>[side*.50+(i-7.5)*.021+u,.722+d,tail-.049-v];
      relief(g,m.grille,'3x-step-tread',board,roundRect(0,0,.012,.151,.004),-.011,.010);
    }
    const corner=offset(back,-side*.936,.744);
    relief(g,m.dark,'3x-bumper-reflector-pocket',corner,roundRect(0,0,.074,.142,.010),-.012,.085,.083);
    moldedOptic(g,ruby,'3x-passive-reflector',opticFace([side*.936,.744,tail-.086],.058,.119,.008,.003),
      {cells:10,rows:9,relief:.001});
    for(const y of [.810,1.307])if(side<0)
      relief(g,m.dark,'3x-gate-hinge',back,roundRect(.874,y,.047,.069,.009),.019,.056);
  }
  sweptBumper(g,m.black,[
    [-1.044,.638,.822,tail+.278,tail+.014],[-.964,.596,.823,tail+.176,tail-.074],
    [-.819,.536,.810,tail+.156,tail-.121],[-.699,.524,.723,tail+.111,tail-.132],
    [-.575,.506,.712,tail+.058,tail-.151],[0,.498,.642,tail+.068,tail-.078],
    [.575,.506,.712,tail+.058,tail-.151],[.699,.524,.723,tail+.111,tail-.132],
    [.819,.536,.810,tail+.156,tail-.121],[.964,.596,.823,tail+.176,tail-.074],
    [1.044,.638,.822,tail+.278,tail+.014]
  ],.63);
  // Bolted plate frame on the driver's side and a central receiver.
  const plate=offset(back,-.454,.604);
  relief(g,m.black,'3x-plate-frame',plate,roundRect(0,0,.324,.170,.009),.155,.164,.045);
  relief(g,m.grille,'3x-plate-blank',plate,roundRect(0,0,.304,.151,.006),.161,.167,.018);
  inscription(g,m.satinMetal,'3x-plate-name',offset(plate,0,0,.167),'HUMMER EV',.218,.019,
    {gap:.11,depth:.0006,bevel:.00015});
  for(const x of [-.089,.089])for(const y of [-.061,.061])
    relief(g,m.dark,'3x-plate-bolt',plate,oval(x,y,.004,.004,8),.166,.172,.19);
  const receiver=offset(back,0,.536);
  relief(g,m.black,'3x-receiver-tube',receiver,roundRect(0,0,.104,.099,.011),.012,.139);
  loft(g,m.grille,'3x-receiver-edge',[[.095,.136],[.094,.144],[.068,.145],[.064,.140]]
    .map(([w,d])=>roundRect(0,0,w,w,.008).map(([u,v])=>receiver(u,v,d))));
  // Rear letters read from outside, so positive local u is vehicle -X.
  evBadge(g,m,offset(back,-.705,.910,.0395));
  inscription(g,m.chrome,'3x-chrome-truck-mark',offset(back,.708,.910,.0395),
    'GMC',.189,.038,{border:m.dark,gap:.099,line:.001,depth:.0023});
  const spoiler=(u,v,d)=>[-u,1.911+v-.019*(u/.913)**6,roofRear-.024-d+.028*(u/.913)**4];
  relief(g,m.hardtop,'3x-spoiler',spoiler,divide(roundRect(0,0,1.852,.068,.021),.05),-.072,.097,.14);
  relief(g,m.glossBlack,'3x-smoked-header',spoiler,divide(roundRect(0,-.018,1.680,.036,.009),.05),.069,.100);
  relief(g,m.red,'3x-header-lamp',spoiler,divide(roundRect(0,-.015,.624,.013,.004),.05),.096,.103);
  // Camera lives in the hub, with the sidewall just proud of the housing.
  const center=offset(back,0,1.112);
  relief(g,m.black,'3x-spare-carrier',center,oval(0,0,.061),.189,.236,.12);
  relief(g,m.grille,'3x-hub-camera-box',center,roundRect(0,0,.071,.057,.009),.231,.243,.074);
  turned(g,m.glossBlack,'3x-hub-camera-bezel',center,0,0,[[.020,.240],[.018,.246],[.013,.247],[.011,.245]]);
  relief(g,m.lens,'3x-camera-cover',center,oval(0,0,.012),.242,.247);
}

export function hummerSides(g,m,{line,roundedBox,surface},side,sheetX,outer,axles){
  const skin=(z,y)=>(u,v,d)=>{
    const a=z-side*u,b=y+v;
    return [side*(sheetX(b,a)+.0007+d),b,a];
  };
  evBadge(g,m,skin(.739,.788));
  if(side>0){
    const port=skin(-2.316,1.208);
    const outline=divide(roundRect(0,0,.182,.225,.016),.016);
    const cut=[[.182,.225,-.002],[.182,.225,.002],[.173,.216,.002],[.173,.216,-.001]];
    loft(g,m.dark,'3x-left-charge-port',cut.map(([w,h,d])=>
      scaleLoop(outline,0,0,w/.182,h/.225).map(([u,v])=>port(u+.067*v,v,d))));
  }
  // Fold above the sill and narrow leading line of the rear haunch.
  surface(g,m.black,52,6,(u,v)=>{
    const z=.908-u*1.858,y=.502+v*.019;
    return [side*(sheetX(y,z)+.003),y,z];
  },side<0);
  for(const axle of axles){
    const face=(u,v,d)=>[side*(outer-.003+d),1.117+v,axle-side*u];
    const section=(w,h,d)=>roundRect(0,0,w,h,h*.31).map(([u,v])=>face(u,v,d));
    loft(g,m.glossBlack,'3x-flare-upper-laminate',[
      section(.761,.062,-.024),section(.757,.053,-.0035),
      section(.743,.046,.0015),section(.735,.033,.002),section(.735,.025,-.003)]);
    for(const end of [-1,1]){
      relief(g,m.dark,'3x-molding-stop',face,roundRect(end*.316,.012,.096,.024,.006),-.009,.0024);
    }
  }
  // The open assist step hangs under the higher rocker protector. Its
  // grip ribs are on top of the board, clear of the large upper tube.
  roundedBox(g,m.black,side*.991,.455,-.036,.104,.075,2.128,.015);
  roundedBox(g,m.black,side*1.018,.365,-.034,.152,.036,2.069,.009);
  for(const z of [-.939,-.163,.696]){
    line(g,m.dark,[side*.817,.403,z],[side*1.074,.373,z],.024);
    line(g,m.dark,[side*1.029,.443,z+.036],[side*1.070,.373,z-.023],.024);
    roundedBox(g,m.grille,side*1.046,.427,z+.041,.057,.029,.131,.007);
  }
  const step=(u,v,h)=>[u+side*1.029,.383+h,-v];
  for(let i=0;i<65;i++){
    const z=-.957+i*.031;
    relief(g,m.grille,'3x-step-grip',step,roundRect(0,z,.112,.013,.004)
      .map(([x,y])=>[x,y+side*.155*x]),-.002,.0035,.103);
  }
}

function divide(points,interval){
  return points.flatMap(([a,b],i)=>{
    const [x,y]=points[(i+1)%points.length],n=Math.ceil(Math.hypot(x-a,y-b)/interval);
    return Array.from({length:n},(_,j)=>[a+(x-a)*j/n,b+(y-b)*j/n]);
  });
}

export function hummerMirror(g,m,{profile,roundedBox},side){
  // A broad head on a short rising pedestal. The outer tip determines
  // the mirror span. A lip and an inboard return frame the optical face.
  const x=side*1.091,y=1.529,z=.729;
  profile(g,m.black,[[.659,1.381],[.815,1.368],[.857,1.419],[.745,1.496],[.644,1.479]],
    .073,.009).position.x=1.027*side;
  roundedBox(g,m.glossBlack,x-side*.036,y-.098,z,.152,.060,.129,.021);
  const head=(u,v,d)=>[x+u,y+v,z+d-.061*side*u];
  const outline=(w,h,r,d)=>roundRect(0,0,w,h,r,8).map(([u,v])=>head(u,v-.05*u*side,d));
  loft(g,m.black,'3x-mirror-head',[
    outline(.187,.167,.021,-.078),outline(.198,.178,.021,-.065),
    outline(.198,.178,.021,-.027),outline(.193,.174,.026,.028)]);
  loft(g,m.paint,'3x-mirror-cap',[
    outline(.194,.175,.027,.025),outline(.191,.173,.027,.048),
    outline(.166,.152,.030,.074),outline(.135,.124,.034,.081)]);
  relief(g,m.paint,'3x-mirror-front',head,roundRect(0,0,.152,.135,.030),.065,.084,.18);
  relief(g,m.dark,'3x-mirror-edge',head,roundRect(0,0,.165,.025,.009),.039,.085);
  relief(g,m.white,'3x-mirror-repeater',head,roundRect(0,0,.143,.013,.005),.084,.088,.044);
  const rear=(u,v,d)=>head(-u,v,-d);
  relief(g,m.glossBlack,'3x-mirror-seal',rear,roundRect(0,0,.194,.175,.022),.067,.082);
  relief(g,silver(side),'3x-mirror-glass',rear,roundRect(0,0,.175,.153,.015),.079,.084,.024);
}
