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

export function hummerSignature(g,m,{surface},face){
  const front=onSheet(face);
  for(const [i,letter] of [...'HUMMER'].entries()){
    const x=(i-2.5)*.248,bar=offset(front,x,1.265);
    const surround=[[.245,.084,.008,-.015],[.245,.081,.007,-.002],
      [.239,.078,.006,.002],[.228,.062,.005,.002],[.219,.055,.004,-.002]];
    loft(g,m.satinMetal,'3x-six-bay-edge',surround.map(([w,h,r,d])=>
      roundRect(0,0,w,h,r).map(([a,b])=>bar(a,b,d))));
    relief(g,m.white,'3x-white-light-guide',bar,roundRect(0,0,.225,.060,.005),-.007,.001,.035);
    inscription(g,m.glossBlack,'3x-block-'+i,offset(bar,0,0,.001),letter,.124,.039,
      {depth:.00175,bevel:.00035});
    // Follow the plan sweep even across the ends of the outboard panels.
    surface(g,m.lens,16,5,(u,v)=>bar((u-.5)*.230,(v-.5)*.063,.005+.002*Math.sin(u*Math.PI)))
      .name='3x-signature-cover-'+i;
    relief(g,m.black,'3x-recess-below-guide',front,roundRect(x,1.184,.242,.076,.009),-.016,-.006);
    for(const y of [1.161,1.180,1.199])
      relief(g,m.grille,'3x-horizontal-fin',front,roundRect(x,y,.215,.007,.002),-.008,-.001,.08);
  }
  // Front surround camera in the central divider.
  const eye=offset(front,0,1.184);
  relief(g,m.glossBlack,'3x-front-camera-seat',eye,roundRect(0,0,.055,.059,.010),-.017,.004);
  turned(g,m.black,'3x-camera-tube',eye,0,0,[[.019,.003],[.018,.011],[.014,.014],[.011,.012]],{n:28});
  relief(g,m.lens,'3x-camera',eye,oval(0,0,.012,.012,32),.008,.013);
  for(const side of [-1,1]){
    const corner=offset(front,side*.840,1.265);
    relief(g,m.glossBlack,'3x-lateral-pocket',corner,roundRect(0,-.027,.187,.137,.018),-.017,.003,.033);
    relief(g,m.chrome,'3x-running-light-edge',corner,roundRect(0,0,.179,.050,.008),.002,.007,.050);
    relief(g,m.white,'3x-running-strip',corner,roundRect(0,.004,.169,.030,.004),.005,.010);
    const turn=offset(front,side*.954,1.245);
    relief(g,m.black,'3x-blinker-seat',turn,roundRect(0,0,.057,.135,.014),-.016,.004);
    for(let i=0;i<8;i++)
      relief(g,m.amber,'3x-fluted-marker',turn,roundRect(side*(i-3.5)*.002,i*.014-.049,.036,.0135,.003),.002,.011);
    surface(g,m.lens,12,14,(u,v)=>front(side*.860+(u-.5)*.237,1.248+.124*(v-.5),.013+.003*Math.sin(Math.PI*u)));
  }
}

export function hummerProjector(g,m,side,bumperFace){
  // Two stepped optics in each recessed lower housing. Map the bowls as
  // well as their covers to the corner sweep to avoid a flat blade sticking
  // through one end of the lens.
  const front=onSheet(bumperFace);
  for(const x of [.795,.905]){
    const local=offset(front,side*x,.940);
    turned(g,m.glossBlack,'3x-projector-shell',local,0,0,[
      [.051,-.054],[.050,-.021],[.047,-.015],[.041,-.015],[.040,-.022]],{aspect:.81});
    turned(g,m.headlampReflector,'3x-projector-cup',local,0,0,[
      [.041,-.022],[.040,-.020],[.034,-.024],[.028,-.030],[.024,-.044]],{aspect:.81});
    relief(g,m.headlampCore,'3x-led',local,roundRect(0,0,.049,.032,.006),-.047,-.030,.10);
    relief(g,m.lens,'3x-collimator',local,oval(0,0,.028,.022,32),-.032,-.025,.28);
  }
  for(const y of [.713,.739,.765])
    relief(g,m.grille,'3x-hook-pivot',onSheet((x,b)=>[x,b,bumperFace(0,b)[2]+.047]),
      roundRect(side*.495,y,.099,.019,.003),-.050,-.029);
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
