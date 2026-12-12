// Shared removable-roof tooling with separate MY24 fascias and gate hardware.
// All distances are body-local metres. See docs/reference-coachwork.md.
import {casting,inscription} from './casting.mjs';
import {nativeGeometry as geo} from './vehicle-geometry.mjs';
import {loft,oval,relief,roundRect,scaleLoop,turned} from './formed-trim.mjs';
const {THREE:T,perforatedFace,roundedBox,cylinder,surface,curvedLine,line}=geo;
const {lerp,smoothstep}=T.MathUtils;
const front=sheet=>(x,y,d=0)=>[x,y,sheet(x,y)[2]+d];
const at=(map,shape,z)=>shape.map(([x,y])=>map(x,y,z));

export function jlGrille(g,m,grillePoint,outline,insert){
  const map=front(grillePoint),holes=[];
  const bezel=m.wranglerGrilleBezel=m.grille.clone();
  bezel.color.set('#727677');bezel.metalness=.54;bezel.roughness=.36;
  // The outermost columns bow inward where the headlamp bucket intrudes.
  // Shape the opening, the reveal AND the wide grille cells on this contour.
  const bend=(x,y)=>{
    const r=(y-1.051)/.161;
    return [x-Math.sign(x)*.031*smoothstep(Math.abs(x),.376,.480)*Math.max(0,1-r*r),y];
  };
  for(let i=-3;i<=3;i++){
    const x=i*.139,y=1.039;
    const rect=(w,h,r)=>{
      const shape=roundRect(x,y,w,h,r,7);
      return shape.flatMap(([u,v],j)=>{
        const [u1,v1]=shape[(j+1)%shape.length],n=Math.max(1,Math.ceil(Math.abs(v1-v)/.016));
        return Array.from({length:n},(_,k)=>bend(lerp(u,u1,k/n),lerp(v,v1,k/n)));
      });
    };
    const mouth=rect(.125,.291,.028);
    holes.push(mouth);
    loft(g,bezel,'jl-satin-slot-'+i,[
      at(map,mouth,-.001),at(map,rect(.124,.290,.028),.006),
      at(map,rect(.120,.286,.027),.010),at(map,rect(.110,.276,.024),.011),
      at(map,rect(.104,.270,.022),.007),at(map,rect(.102,.268,.021),.001)]);
    const floor=rect(.098,.262,.019);
    loft(g,m.black,'jl-slot-reveal-'+i,[at(map,rect(.102,.268,.021),.001),at(map,floor,-.038)]);
    perforatedFace(g,m.black,floor,[],(u,v)=>map(u,v,-.038),.050);
    // One open octagonal cell across, six high. Secondary horizontal ribs
    // and the radiator are set back so their parallax survives a close orbit.
    const stack=(u,v,d)=>map(...bend(x+u,y+v),d);
    for(let row=0;row<6;row++){
      const cy=(row-2.5)*.043;
      const cell=(w,h,c)=>[[w,h-c],[w-c,h],[-w+c,h],[-w,h-c],[-w,-h+c],[-w+c,-h],[w-c,-h],[w,-h+c]].map(([a,b])=>[a,b+cy]);
      const lip=cell(.048,.020,.013),bore=cell(.042,.015,.010);
      loft(g,m.grille,'jl-open-cell',[
        at(stack,lip,-.015),at(stack,lip,-.004),at(stack,cell(.046,.018,.012),-.002),
        at(stack,bore,-.003),at(stack,bore,-.019)]);
      for(const s of [-1,1]){
        const tab=roundRect(s*.048,cy,.013,.009,.002,2);
        relief(g,m.black,'jl-cell-bridge',stack,tab,-.026,-.005);
      }
    }
    for(let j=-8;j<=8;j++){
      const y0=j*.014;
      surface(g,m.grille,6,1,(u,v)=>stack((u-.5)*.096,y0+v*.003,-.034+v*.002));
    }
  }
  for(const s of [-1,1]){
    const x=s*.613,y=1.052;
    holes.push(oval(x,y,.148,.148,72));
    turned(g,m.grille,'jl-headlight-well',map,x,y,
      [[.148,0],[.145,.002],[.139,.001],[.130,-.010],[.121,-.026],[.110,-.029]],{n:72});
    for(let i=0;i<10;i++){
      const row=.890+i*.010;
      const aperture=Math.sqrt(Math.max(0,.152**2-(row+.005-y)**2));
      for(const [inner,outer] of [[.482,.613-aperture],[.613+aperture,.753]]){
        if(outer>inner+.004)surface(g,m.grille,5,2,(u,v)=>
          map(s*lerp(inner,outer,u),row+v*.005,.002+.002*Math.sin(v*Math.PI)),s<0);
      }
    }
  }
  perforatedFace(g,m.paint,outline,[insert],grillePoint).name='wrangler-my24-painted-grille-surround';
  perforatedFace(g,m.black,insert,holes,grillePoint,.036).name='wrangler-my24-seven-slot-grille';
  // Narrow grille strips between the seven protruding bezels.
  for(let i=-2.5;i<3;i++)for(let j=-9;j<=9;j++){
    const y=1.037+j*.013;
    surface(g,m.grille,1,1,(u,v)=>map(i*.139+(u-.5)*.015,y+.003*v,.002*v+.001));
  }
}

// Shaped upper and lower light wells replace a flat, fully opaque lens back.
export function jlBumper(g,m,point,nose,depth){
  const map=front(point);
  const panel=roundRect(0,.608,.344,.169,.014);
  relief(g,m.dark,'jl-plate-stand',map,panel,-.008,.022,.04);
  relief(g,m.black,'jl-plate-carrier',map,roundRect(0,.608,.333,.158,.010),.019,.026,.045);
  for(const s of [-1,1]){
    for(const y of [.569,.617]){
      const x=s*.126;
      loft(g,m.grille,'jl-bracket-aperture',[at(map,roundRect(x,y,.017,.019,.002),.0265),
        at(map,roundRect(x,y,.014,.016,.002),.029),at(map,roundRect(x,y,.012,.014,.002),.0263)]);
    }
    for(const z of [.669,.546])turned(g,m.grille,'jl-plate-screw',map,s*.092,z,[[.005,.026],[.004,.029],[.002,.029],[.0018,.026]],{n:12});
    const corner=(u,v,d)=>map(s*u,v,d);
    // Chamfered pods enclose the inboard end of the fog-light cutouts.
    const end=roundRect(.449,.61,.269,.179,.048,6).map(([x,y])=>[x,y+.018*(x-.449)]);
    relief(g,m.dark,'jl-wing-boss',corner,end,-.007,.028,.11,s<0);
    const edge=roundRect(.721,.620,.297,.155,.046,7);
    const inner=scaleLoop(edge,.721,.620,.923,.86);
    loft(g,m.dark,'jl-wing-pocket',[at(corner,edge,-.002),at(corner,edge,.008),
      at(corner,inner,.011),at(corner,inner,-.013)],s<0);
    const cx=s*.648,cy=.619;
    turned(g,m.black,'jl-fog-bezel',map,cx,cy,[[.066,-.015],[.062,.011],[.057,.015],[.053,.013],[.049,.002]]);
    turned(g,m.chrome,'jl-fog-dish',map,cx,cy,[[.049,.002],[.044,.003],[.034,-.010],[.018,-.017],[.012,-.017]]);
    relief(g,m.white,'jl-fog-emitter',map,oval(cx,cy,.018,.012,24),-.022,-.010);
    turned(g,m.lens,'jl-fog-cover',map,cx,cy,[[.051,.005],[.048,.011],[.035,.015],[.004,.018]]);
    for(let row=-2;row<=2;row++)for(let col=0;col<6;col++){
      const x=.724+.019*col+(row%2)*.006;
      if(col===5&&row===2)continue;
      turned(g,m.grille,'jl-fog-mesh',map,s*x,.620+.018*row,[[.010,-.010],[.007,-.009],[.007,-.024]],{n:6});
    }
    const ledge=roundRect(.51,depth*.52,.148,depth*.87,.035);
    relief(g,m.dark,'jl-raised-hook-pad',(x,z,d)=>[x*s,.759+d,nose+z],ledge,-.019,.007,.12,s>0);
  }
}

export function broncoGrille(g,m,point,outline){
  const map=front(point),holes=[];
  // Long staggered slots follow the circular ends of the graphite panel.
  for(const row of [-3,-2,-1,1,2,3]){
    const y=1.040+row*.042+Math.sign(row)*.022;
    const count=Math.abs(row)===2?12:13;
    for(let i=0;i<count;i++){
      const x=(i-(count-1)*.5)*.077;
      const slot=roundRect(x,y,.063,.026,.010,3);
      if(slot.some(([u,v])=>Math.hypot(Math.abs(u)-.638,v-1.029)<.155))continue;
      holes.push(slot);
      loft(g,m.dark,'bronco-aperture-return',[
        at(map,slot,0),at(map,scaleLoop(slot,x,y,.93,.84),-.004),at(map,scaleLoop(slot,x,y,.92,.82),-.017)]);
    }
  }
  for(const s of [-1,1]){
    holes.push(oval(s*.638,1.029,.144,.144,72));
    turned(g,m.black,'bronco-projector-rim',map,s*.638,1.029,
      [[.144,-.001],[.142,.003],[.133,.003],[.127,-.006],[.116,-.020]],{n:72});
  }
  const perimeter=scaleLoop(outline,0,1.030,.978,.927);
  loft(g,m.dark,'bronco-grille-gasket',[
    at(map,outline,-.010),at(map,outline,.001),at(map,perimeter,.003),at(map,perimeter,0)]);
  perforatedFace(g,m.grille,perimeter,holes,point,.041).name='bronco-graphite-vent-field';
  // Lamp bridge runs behind the raised letters. The ends are lens inserts.
  const trim=roundRect(0,1.041,1.046,.084,.038);
  relief(g,m.dark,'bronco-lettering-plinth',map,trim,-.002,.007,.05);
  for(const s of [-1,1]){
    for(const y of [1.013,1.070]){
      const x=s*.5;
      relief(g,m.grille,'bronco-trim-step',map,roundRect(x,y,.097,.005,.0015),.006,.010);
    }
  }
}

export function removableRoof(g,m,bronco,frontZ,tailZ,profile,width){
  const ranges=bronco?[[tailZ+.13,-1.20],[-1.066,-.493],[-.365,frontZ-.10]]:
    [[tailZ+.13,-.545],[-.393,frontZ-.092]];
  for(const [i,[start,end]] of ranges.entries()){
    // Flat crowned ribs with rolled shoulders and tapered closed ends.
    const pitch=bronco?.195:.198,halfRib=bronco?.030:.036;
    for(const k of [-3,-2,-1,1,2,3]){
      const center=k*pitch+(k<0?.050:-.050);
      const part=surface(g,m.hardtop||m.black,10,28,(u,v)=>{
        const x=center+(2*u-1)*halfRib,z=lerp(start,end,v);
        const rise=(bronco?.010:.012)*(1-smoothstep(Math.abs(2*u-1),.46,1))
          *smoothstep(Math.min(z-start,end-z),0,.058);
        return [x,profile(x,width(z))-.0016+rise,z];
      },true);
      part.name='roof-panel-flute-'+i+'-'+k;
    }
  }
  for(const s of [-1,1]){
    // Rain channel and the rear hatch's two hinge caps.
    const x=bronco?.854:.802,top=bronco?1.790:1.787;
    curvedLine(g,m.black,[[s*(x-.044),top+.016,tailZ+.015],[s*x,top,tailZ+.115],
      [s*x,top,tailZ+.35],[s*x,top,-.42],[s*x,top,frontZ-.08]],.008);
    const map=(u,v,d)=>[u,v,tailZ-d];
    relief(g,m.black,'hardtop-glass-hinge',map,roundRect(s*.503,top-.026,.077,.103,.013),-.017,.030,.19,true);
    cylinder(g,m.dark,s*.503,top+.004,tailZ-.030,.012,.081,'x',16);
  }
}

export function jlHardware(g,m,side,hoodPoint,skinX){
  // The over-centre latch closes at the front of the wing. Its pivot and
  // clamping lever sit outboard of the black strap and the bonnet joint.
  const latch=(u,v,d)=>[side*(.770+d),v,1.986-side*u];
  for(const [y,w,h] of [[1.105,.092,.055],[1.189,.063,.034]]){
    relief(g,m.black,'jl-latch-foot',latch,roundRect(0,y,w,h,.011),-.009,.013);
  }
  relief(g,m.dark,'jl-latch-link',latch,roundRect(0,1.149,.033,.078,.009),.008,.028,.16);
  for(const y of [1.112,1.177]){
    cylinder(g,m.dark,side*.794,y,1.986,.010,.069,'z',18);
    for(const z of [1.951,2.021])cylinder(g,m.satinMetal,side*.794,y,z,.004,.003,'z',12);
  }
  relief(g,m.grille,'jl-latch-lever',latch,roundRect(0,1.128,.045,.061,.011),.027,.035,.13);
  for(const u of [-.030,.030])turned(g,m.satinMetal,'jl-latch-bolt',latch,u,1.098,
    [[.005,.012],[.004,.016],[.002,.016],[.002,.013]],{n:10});

  const stop=(x,z,d)=>[x,hoodPoint(x,z)[1]+d,z];
  relief(g,m.black,'jl-windshield-stop',stop,roundRect(side*.263,1.170,.049,.065,.010),-.005,.012,.24,true);
  relief(g,m.dark,'jl-stop-pad',stop,roundRect(side*.263,1.170,.036,.042,.007),.010,.016,.2,true);
  const onWing=(u,y,d)=>[side*(skinX(y,.762-side*u,side)+.002+d),y,.762-side*u];
  turned(g,m.redPaint,'jl-trail-medallion',onWing,0,1.104,[[.032,0],[.032,.004],[.028,.005],[.026,.003]]);
  relief(g,m.black,'jl-trail-badge',onWing,oval(0,1.104,.027,.027,28),.001,.004);
  const ridge=[[-.021,1.097],[-.014,1.105],[-.010,1.101],[.002,1.114],[.016,1.102],[.021,1.097]];
  casting(g,m.satinMetal,'jl-mountain-mark',onWing,ridge,[],.0006,.0001,.004);
  const badge=(u,v,d)=>onWing(u,v+.791,d);
  inscription(g,m.dark,'jl-side-badge',badge,'Jeep',.164,.051,
    {gap:.14,border:m.redPaint,depth:.003,bevel:.00045,line:.0016});
  inscription(g,m.black,'jl-side-script',(u,v,d)=>onWing(u,.744+v,d),'WRANGLER',.173,.014,
    {gap:.24,depth:.00055,bevel:0});
}

export function broncoSteel(g,m,point,hoodPoint){
  const map=front(point);
  // A folded modular bumper. Each recovery mount wraps its eye and
  // presents a pair of recessed bolts along the seam to the outer wing.
  for(const side of [-1,1]){
    const plate=(x,y,d)=>map(side*x,y,d);
    const foot=[[.485,.485],[.575,.485],[.595,.503],[.595,.704],[.549,.725],[.499,.698]];
    relief(g,m.dark,'bronco-recovery-bracket',plate,foot,-.008,.018,.075,side<0);
    for(const x of [.103,.273,.397,.564,.661,.820,.899]){
      for(const y of x===.564?[.527,.689]:x===.899?[.638]:[.721]){
        const X=x*side;
        turned(g,m.grille,'bronco-bumper-recess',map,X,y,[[.014,0],[.013,.004],[.009,.003],[.008,.001]],{n:22});
        turned(g,m.satinMetal,'bronco-bumper-torx',map,X,y,[[.008,.001],[.006,.005],[.0035,.005],[.002,.002]],{n:6});
      }
    }
    const seam=Array.from({length:15},(_,i)=>plate(.615,.494+i*.017,.002));
    curvedLine(g,m.grille,seam,.002);
    const corner=roundRect(.732,.620,.245,.160,.028);
    loft(g,m.dark,'bronco-wing-fold',[at(plate,corner,-.006),at(plate,corner,.005),
      at(plate,scaleLoop(corner,.732,.620,.944,.925),.007),
      at(plate,scaleLoop(corner,.732,.620,.861,.710),-.005)],side<0);
  }
  for(let j=0;j<7;j++)surface(g,m.grille,18,2,(u,v)=>map(.64*(u-.5),.56+j*.018+.004*v,-.066-.004*v));
  // Right cowl, slightly aft of the bonnet joint. Keep the aerial clear of
  // the windshield with its own boot, wide base ring and capped whip.
  const x=-.802,z=.803,h=hoodPoint(x,z)[1];
  cylinder(g,m.black,x,h+.004,z,.023,.018,'y',24);
  cylinder(g,m.grille,x,h+.018,z,.015,.016,'y',16);
  for(let i=0;i<5;i++)cylinder(g,m.black,x,h+.029+i*.006,z,.011-i*.001,.005,'y',16);
  const whip=curvedLine(g,m.dark,[[x,h+.050,z],[x,h+.243,z-.006],[x,1.735,z-.017],[x,1.913,z-.032]],.0025);
  whip.name='bronco-cowl-aerial';
  cylinder(g,m.black,x,1.914,z-.032,.0045,.013,'y',12);
}

// A shallow, original raised silhouette on the right half of the swing gate.
export function broncoHorse(g,m,map,span){
  const coat=[[.11,.40],[.03,.47],[.09,.57],[.14,.71],[.18,.75],[.17,.88],
    [.23,.82],[.27,.87],[.30,.81],[.40,.80],[.53,.76],[.65,.81],[.72,.93],
    [.72,.80],[.66,.72],[.78,.77],[.89,.93],[.97,.96],[.96,.89],[.92,.89],
    [.82,.68],[.72,.58],[.81,.50],[.91,.38],[.89,.31],[.84,.34],[.85,.38],
    [.74,.48],[.65,.53],[.56,.47],[.50,.35],[.52,.21],[.57,.16],[.56,.10],
    [.49,.13],[.42,.27],[.41,.42],[.35,.38],[.30,.31],[.31,.09],[.26,.025],
    [.22,.08],[.25,.12],[.21,.30],[.24,.41],[.32,.52],[.29,.64],[.22,.58],
    [.19,.49],[.16,.41],[.15,.44]];
  casting(g,m.satinMetal,'bronco-gate-horse',map,coat.map(([x,y])=>[(x-.5)*span,(y-.5)*span*1.16]),[],span*.021,span*.006);
  const linework=[[.30,.73],[.48,.68],[.60,.69],[.66,.73]];
  curvedLine(g,m.chrome,linework.map(([x,y])=>map((x-.5)*span,(y-.5)*span*1.16,span*.025)),span*.011);
}

// The arm sits behind the tire on the lower lift glass. The two bodies
// use different blade lengths. Both park toward the passenger quarter.
function parkedLiftArm(g,m,pane,belt,ford){
  const y=belt+(ford?.118:.097);
  const length=ford?.203:.305,center=ford?.248:.279;
  const screen=new T.Mesh(pane.geometry,pane.material);
  const at=(x,y,d)=>{
    const hit=new T.Raycaster(new T.Vector3(-x,y,-3),new T.Vector3(0,0,1),0,2).intersectObject(screen)[0];
    if(!hit)throw Error('Lift glass misses rear arm at '+x);
    return [-x,y,hit.point.z-d];
  };
  const blade=(u,d,t=0)=>at(center+length*(u-.5),y+.021+.032*u+t,d);
  const foot=at(.046,y,.012);
  cylinder(g,m.dark,...foot,.021,.044,'z',24);
  const boss=[.046,.059,.092,.150,center-.021,center];
  const shell=boss.map((x,i)=>roundRect(0,0,i<3?.032:.024,i<3?.026:.018,.005,3)
    .map(([h,d])=>at(x,y+lerp(.004,.033,i/5)+h,.031+d)));
  loft(g,m.black,'rear-arm-cover',shell);
  loft(g,m.rubber,'gate-blade-edge',Array.from({length:25},(_,i)=>
    [[-.001,-.0001],[.001,-.0001],[.004,.007],[-.004,.007]].map(([t,d])=>blade(i/24,d,t))));
  loft(g,m.black,'rear-blade-spine',Array.from({length:25},(_,i)=>
    roundRect(0,0,.012,.010,.003,2).map(([t,d])=>blade(i/24,d+.010+.005*Math.sin(i*Math.PI/24),t))));
  line(g,m.dark,blade(.5,.014),blade(.5,.027),.008);
}

export function carrierCamera(g,m,tail,ford,rise,width){
  const face=(x,y,d)=>[-x,1.092+rise+y,tail-.20-.39*width-d];
  turned(g,m.rubber,'carrier-collar',face,0,0,[[.034,.003],[.035,.012],[.031,.017],[.027,.018]],{n:40});
  if(ford){
    turned(g,m.dark,'bronco-camera-tube',face,0,0,
      [[.030,.011],[.029,.041],[.026,.054],[.021,.061],[.010,.061],[.009,.059]],{n:44});
  }else{
    const profile=[[.010,.029,.029,0],[.031,.027,.030,-.001],[.054,.021,.032,-.004],[.060,.018,.030,-.006]];
    loft(g,m.black,'jl-camera-shroud',profile.map(([z,a,b,y])=>at(face,roundRect(0,y,2*a,2*b,.009,5),z)));
    relief(g,m.dark,'jl-camera-seat',face,roundRect(0,.009,.035,.023,.008),.059,.061,.046);
    turned(g,m.dark,'jl-lock-ring',face,0,-.017,[[.007,.060],[.006,.062],[.004,.062],[.002,.061]],{n:24});
    relief(g,m.grille,'jl-lock-torx',face,oval(0,-.017,.0026,.0026,6),.061,.062,.07);
  }
  const cy=ford?0:.008;
  turned(g,m.black,'gate-camera-socket',face,0,cy,[[.010,.059],[.009,.063],[.005,.064]],{n:32});
  relief(g,m.grille,'gate-camera-iris',face,oval(0,cy,.006,.006,24),.062,.064,.08);
  turned(g,m.lens,'gate-camera-glass',face,0,cy,[[.007,.063],[.006,.065],[.003,.066],[.0005,.066]],{n:32});
}

export function gateFurniture(g,m,tail,belt,bronco,pane){
  const rear=(x,y,d)=>[-x,y,tail-d];
  // The two doors share a spare mount. JL has a vertical actuator, while
  // the Bronco pull goes horizontally into the recess below the glass.
  const x=-.541,y=bronco?1.109:1.009;
  const handle=(u,v,d)=>bronco?rear(x+u,y+v,d):rear(x+v,y-u,d);
  relief(g,m.dark,'swing-gate-hand-well',handle,roundRect(0,0,.193,.072,.031),-.010,.014,.10);
  for(const end of [-1,1])relief(g,m.black,'swing-gate-post',handle,roundRect(end*.079,0,.038,.047,.011),.007,.045);
  relief(g,m.black,'swing-gate-pull',handle,roundRect(0,0,.186,.032,.014),.040,.055,.11);
  turned(g,m.satinMetal,'gate-lock',handle,-.077,0,[[.008,.054],[.007,.057],[.004,.057],[.002,.056]],{n:20});
  if(bronco)broncoHorse(g,m,(u,v,d)=>rear(.550+u,1.022+v,.005+d),.136);
  for(const cy of [bronco?.819:.805,bronco?1.183:1.145]){
    const base=roundRect(.578,cy,.267,.065,.012);
    relief(g,m.dark,'swing-gate-hinge-gasket',rear,base,-.016,.008,.046);
    relief(g,m.paint,'swing-gate-leaf',rear,roundRect(.581,cy,.262,.060,.011),.004,.032,.049);
    const folded=[[.465,cy-.019],[.671,cy-.019],[.684,cy+.021],[.623,cy+.021],[.469,cy+.002]];
    relief(g,m.paint,'swing-gate-hinge-casting',rear,folded,.030,.045,.10);
    for(const dir of [-1,1])cylinder(g,m.paint,-.689,cy+dir*.021,tail-.043,.019,.040,'y',20);
    cylinder(g,m.dark,-.689,cy,tail-.043,.015,.087,'y',20);
    for(const x of [.485,.646])turned(g,m.dark,'swing-gate-fastener',rear,x,cy-.004,
      [[.005,.045],[.004,.047],[.002,.047],[.001,.0451]],{n:8});
  }
  parkedLiftArm(g,m,pane,belt,bronco);
}

export function spareRack(g,m,tail,bronco,rise,width){
  const cy=1.092+rise,back=tail-.200+width*.436;
  const mount=(u,v,d)=>[-u,cy+v,tail-d];
  const pad=roundRect(0,-.015,.338,.326,.048);
  relief(g,m.black,'swing-gate-spare-base',mount,pad,-.016,.021,.075);
  for(const s of [-1,1]){
    const shape=roundRect(0,0,.293,.073,.022);
    const brace=(u,v,d)=>mount((u-v*s)*.707,(s*u+v)*.707,d);
    relief(g,m.dark,'swing-gate-diagonal-brace',brace,shape,.020,tail-back+.004,.13);
    for(const sy of [-1,1]){
      turned(g,m.grille,'spare-mount-adjuster',mount,s*.137,sy*.128-.013,
        [[.014,.019],[.012,.029],[.006,.029],[.004,.021]],{n:8});
    }
    cylinder(g,m.black,s*.277,cy-.060,tail-.030,.044,.077,'z',24);
  }
  // Mounting boss protrudes into the back hub. The camera looks through
  // the centre bore. Its emitter and stalk remain above the largest spare.
  cylinder(g,m.dark,0,cy,back-.012,.087,.055,'z',36);
  cylinder(g,m.black,0,cy,tail-.25,.022,.179,'z',28);
  const lampY=1.545+rise*2,span=bronco?.176:.228;
  const stalk=[[0,cy+.103,back],[0,cy+.175,back-.009],
    [0,lampY-.060,back-.009],[0,lampY,tail-.193]];
  curvedLine(g,m.black,stalk,.022);
  const light=(u,v,d)=>[-u,lampY+v,tail-.193-d];
  relief(g,m.black,'high-level-lamp-case',light,roundRect(0,0,span+.022,.052,.018),-.035,.019,.10);
  relief(g,m.red,'high-level-lamp',light,roundRect(0,-.002,span,.025,.009),.018,.024,.07);
  for(let i=-5;i<=5;i++){
    relief(g,m.red,'high-level-prism',light,roundRect(i*span/12,-.002,span/18,.017,.004,2),.023,.025,.11);
  }
}
