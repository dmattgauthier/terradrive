// 2014 W463 6x6. Nose hardware in the fitted cab datum before its translation
// onto the portal frame. Guard and licence carrier below use contact metres.
import {T,line,mappedPolygon} from './body-surface.mjs';
import {diamondMesh} from './formed-grilles.mjs';
import {loft,oval,relief,roundRect,scaleLoop,turned} from './formed-trim.mjs';
import {mercedesStar} from './mercedes-stars.mjs';
import {inscription} from './casting.mjs';
import {drilledGuard} from './g63-squared.mjs';

export function classicProjector(g,m,x,y,frontDepth){
  const s=Math.sign(x),lamp=new T.Group();
  lamp.name='g63-six-classic-projector-headlamp';
  g.add(lamp);
  const map=(u,v,d)=>[x+u,y+v,frontDepth(x+u,y+v)[2]+d];
  const ring=(mat,name,section)=>turned(lamp,mat,'g63-six-'+name,map,0,0,section,{n:72});
  ring(m.gTrim,'lamp-seal',[[.114,-.024],[.114,.003],[.112,.006],[.108,.007],[.101,.005],[.099,-.031]]);
  ring(m.chrome,'lamp-reveal',[[.108,-.019],[.107,.005],[.101,.006],[.098,.004],[.094,-.003],
    [.092,-.003],[.091,.001],[.087,.001],[.086,-.005],[.074,-.018],[.059,-.026],[.032,-.036]]);
  relief(lamp,m.gGrille,'g63-six-optic-back',map,oval(0,0,.090),-.043,-.034,.086);
  for(let k=0;k<28;k++){
    const a=k*Math.PI/14;
    const p=(r,d)=>map(r*Math.cos(a),r*Math.sin(a),d);
    line(lamp,m.gSatin,[p(.064,-.021),p(.081,-.008),p(.086,-.004)],.00095);
  }
  // The dipped-beam lens is offset from the centre of the reflector.
  const cx=s*.015,cy=.011;
  turned(lamp,m.chrome,'g63-six-projector-step',map,cx,cy,
    [[.056,-.031],[.056,-.008],[.054,-.002],[.047,.001],[.042,-.001],[.041,-.004]]);
  turned(lamp,m.gTrim,'g63-six-projector-mask',map,cx,cy,[[.043,-.003],[.037,-.002],[.035,-.011]]);
  relief(lamp,m.optic,'g63-six-projector',map,oval(cx,cy,.038),-.022,-.008,.25);
  turned(lamp,m.lens,'g63-six-asphere',map,cx,cy,
    [[.037,-.009],[.033,-.004],[.023,.0002],[.012,.002],[.0001,.003]]);
  relief(lamp,m.lens,'g63-six-headlight-cover',map,oval(0,0,.106,.106,72),.005,.009,.092);
  relief(lamp,m.gTrim,'g63-six-headlight-washer',map,oval(-s*.141,.002,.0165,.017,24),.008,.022,.142);
  relief(lamp,m.gGrille,'g63-six-washer-jet',map,oval(-s*.141,.004,.006,.0031,16),.021,.024);
  const strip=(u,v,d)=>map(u,v-.149,d);
  relief(g,m.paint,'g63-six-lower-casting',strip,roundRect(0,0,.300,.059,.015),-.004,.018,.09);
  relief(g,m.gTrim,'g63-six-separate-lower-drl-housing',strip,roundRect(0,0,.257,.037,.007),.014,.021,.062);
  relief(g,m.chrome,'g63-six-reflector-rail',strip,roundRect(0,0,.248,.028,.005),.020,.022,.09);
  for(let j=-2;j<=2;j++){
    const u=j*.046;
    turned(g,m.gSatin,'g63-six-drl-socket',strip,u,0,
      [[.014,.021],[.013,.023],[.011,.024],[.008,.022]],{n:20});
    relief(g,m.drl,'g63-six-running-light',strip,oval(u,0,.0088,.0088,20),.021,.024,.21);
  }
  relief(g,m.lens,'g63-six-drl-lens',strip,roundRect(0,0,.252,.034,.006),.020,.027,.037);
}

export function classicRadiator(g,m,opening,frontDepth){
  const cy=.947;
  const face=(u,v,d=0)=>[u,v,frontDepth(u,v)[2]+d];
  const ring=(scale,d)=>scaleLoop(opening,0,cy,scale,1+(scale-1)*3)
    .map(([u,v])=>face(u,v,d));
  loft(g,m.gSatin,'g63-six-alloy-grille-frame',[ring(1.022,-.003),ring(1.022,.012),
    ring(1.016,.017),ring(.999,.017),ring(.989,.015),ring(.982,.010),ring(.982,-.021)]);
  loft(g,m.gTrim,'g63-six-grille-duct',[ring(.982,-.020),ring(.985,-.054)]);
  mappedPolygon(g,m.gGrille,opening,(x,y)=>face(x,y,-.053),[],false,3).name='g63-six-radiator';
  diamondMesh(g,m.gSatin,'g63-six-open-upper-grille',(x,y,d)=>face(x,y,d-.012),
    scaleLoop(opening,0,cy,.986,.950),.028,.0031,.797);
  relief(g,m.gBlackPanel,'g63-six-enamel-core',face,roundRect(0,cy,.859,.079,.008),-.031,.019,.032);
  for(const s of [-1,1]){
    const blade=(x,y,d)=>face(x,cy+s*.028+y,d+.011*(1-(x/.438)**2));
    relief(g,m.chrome,'g63-six-twin-blade-grille',blade,roundRect(0,0,.861,.014,.005),.006,.026,.105);
  }
  relief(g,m.gBlackPanel,'g63-six-grille-plate',face,oval(0,cy,.132,.132,72),-.019,.044,.084);
  const star=new T.Group();star.name='g63-six-classic-star-badge';g.add(star);
  mercedesStar(star,m.chrome,m.gTrim,(u,v,d)=>face(u,v+cy,.052+d),.121,'g63-six-star');
  inscription(g,m.gSatin,'g63-six-grille-amg',(u,v,d)=>face(u-.294,v+cy,.019+d),
    'AMG',.074,.017,{slant:.18,depth:.0025});
}

// A bright vertical protector separates the central intake from each side
// cooler. Its contact surface follows the bend of the pre-fit bumper.
export function classicBumper(g,m,bumper){
  for(const s of [-1,1]){
    const map=(u,v,d)=>{
      const p=bumper(s*.488+u,.690+v);
      p[2]+=d+.004*Math.cos(10*v);
      return p;
    };
    relief(g,m.gTrim,'g63-six-upright-seal',map,roundRect(0,0,.084,.404,.012),-.026,.012,.046);
    relief(g,m.chrome,'g63-six-bumper-upright',map,roundRect(0,0,.073,.405,.009),.004,.021,.126);
    const sensor=(u,v,d)=>{
      const p=bumper(s*.807+u,.778+v);
      p[2]+=d;
      return p;
    };
    relief(g,m.gTrim,'g63-six-sensor-socket',sensor,oval(0,0,.021),-.073,-.010,.121);
    turned(g,m.gSatin,'g63-six-sensor-collar',sensor,0,0,
      [[.016,-.013],[.016,-.008],[.013,-.007],[.011,-.008]],{n:24});
    relief(g,m.gGrille,'g63-six-sensor',sensor,oval(0,0,.011),-.011,-.007);
  }
}

export function sixPlate(g,m,at){
  relief(g,m.gTrim,'g63-six-factory-plate-plinth',at,roundRect(0,0,.331,.159,.007),-.034,0,.018);
  relief(g,m.gGrille,'g63-six-licence-board',at,roundRect(0,0,.308,.150,.006),-.002,.004,.029);
  const type=(u,v,d)=>at(u,v+.039,d+.004);
  inscription(g,m.gInk,'g63-six-display-type',type,'G 63 AMG',.192,.025,{depth:.001});
  for(const s of [-1,1]){
    relief(g,m.gSatin,'g63-six-plate-screw',at,oval(.129*s,.042,.0065,.0065,16),.003,.008);
    const number=(u,v,d)=>at(u+s*.055,v-.024,d+.004);
    inscription(g,m.gInk,'g63-six-display-six',number,'6',.039,.069,{depth:.001});
  }
  inscription(g,m.gInk,'g63-six-display-times',(u,v,d)=>at(u,v-.023,d+.004),
    'X',.040,.038,{depth:.001});
}

export function sixGuard(g,m){
  const black=m.gTrim,alloy=m.gSatin;
  const mount=(u,v,d)=>[u,.935+v,2.968+d+.083*v];
  relief(g,black,'g63-six-front-plate-rail',mount,roundRect(0,.043,.569,.060,.011),-.130,-.011,.021);
  for(const s of [-1,1]){
    relief(g,black,'g63-six-plate-cleat',mount,roundRect(s*.204,.002,.088,.108,.013),-.082,-.017,.108);
    relief(g,m.gGrille,'g63-six-slider-bolt',mount,oval(s*.220,-.018,.010,.010,6),-.019,-.015,.09);
  }
  sixPlate(g,m,mount);
  // Front and return are two separate bends. The ten circular mouths have
  // walls through the metal. Five further cutouts face down below the bend.
  const guard=(x,t,d)=>[x,.590+.716*t-.698*d,2.814+.698*t+.716*d];
  const chute=(x,t,d)=>[x,.590+.258*t-.966*d,2.814+.966*t+.258*d];
  const holes=Array.from({length:10},(_,i)=>[(i-4.5)*.115,.066,.039]);
  drilledGuard(g,alloy,m.gGrille,'g63-six-vented-front-skid-plate',guard,
    [[-.541,0],[.541,0],[.600,.041],[.608,.132],[-.608,.132],[-.600,.041]],
    holes,.019,'g63-six-skid-vent-recess');
  drilledGuard(g,alloy,m.gGrille,'g63-six-forward-sump-guard',chute,
    [[-.469,-.348],[.469,-.348],[.543,.004],[-.543,.004]],
    [-2,-1,0,1,2].map(i=>[i*.192,-.143,.046]),.014);
  const rim=(x,v,d)=>[x,.691+v,2.911+d];
  relief(g,black,'g63-six-skid-seal',rim,roundRect(0,0,1.231,.042,.011),-.095,.006,.091);
  for(const s of [-1,1]){
    const support=(u,v,d)=>[s*.419+u,.607+d+.267*(.062-v),2.547-v];
    relief(g,black,'g63-six-skid-mount',support,roundRect(0,0,.068,.127,.009),-.094,.068,.057);
    relief(g,alloy,'g63-six-lower-bolt',chute,oval(.427*s,-.297,.014,.014,6),-.011,.004);
  }
}
