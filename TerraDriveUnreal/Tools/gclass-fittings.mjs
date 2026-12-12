// G-Class exterior details. Values are in metres, measured either on the
// fitted production shell or on a rigid local component. +X is driver side.
import {silver} from './driving-mirrors.mjs';
import {T,box,lerp,smooth,line,station,surface,mappedPolygon} from './body-surface.mjs';
import {loft,oval,relief,roundRect,scaleLoop,turned} from './formed-trim.mjs';
import {inscription} from './casting.mjs';
import {mercedesStar} from './mercedes-stars.mjs';

// The opening follows the crease in the outer face. D is distance along
// the truck from the wheel centre. The long straight sides end in a shoe.
const inner=[[0,.913],[.145,.911],[.235,.904],[.288,.887],[.329,.854],
  [.363,.799],[.509,.507],[.535,.450],[.570,.398]];
const outer=[[0,.984],[.147,.982],[.244,.973],[.316,.950],[.371,.904],
  [.418,.833],[.566,.539],[.593,.481],[.626,.398]];

export function electricOpening(z){
  const d=Math.abs(Math.abs(z)-1.445);
  return Math.max(.465,station(inner,d,1));
}

export function electricArch(g,m,s,axle,bodyX){
  const name=s+'-'+axle;
  const path=(u,v)=>{
    const d=u*2-1;
    const a=Math.abs(d)*inner.at(-1)[0],b=Math.abs(d)*outer.at(-1)[0];
    const z=axle-Math.sign(d)*lerp(a,b,v);
    const y=lerp(station(inner,a,1),station(outer,b,1),v);
    const x=.955+.0105*Math.sin(v*Math.PI)-.006*smooth(Math.abs(d),.41,1);
    return [s*x,y,z];
  };
  // A soft outer roll with a planar outward-facing shoulder. The dark
  // inner lining follows all four diagonal legs back to the wheel tub.
  surface(g,m.paint,96,6,path,s<0).name='gclass-box-shouldered-fender-'+name;
  surface(g,m.paint,96,7,(u,v)=>{
    const [x,y,z]=path(u,1);
    return [lerp(s*(bodyX(y,z)-.002),x,v),y+.006*Math.sin(v*Math.PI),z];
  },s>0).name='gclass-fender-upper-return-'+name;
  const fold=(u,v)=>{
    const [x,y,z]=path(u,0),t=2*u-1;
    return [x-s*.012*v,y-.009*v,z+.009*v*t];
  };
  surface(g,m.paint,96,4,fold,s>0).name='gclass-folded-arch-edge-'+name;
  surface(g,m.gTrim,96,6,(u,v)=>{
    const [x,y,z]=fold(u,1);
    return [lerp(s*.711,x,v),y+.012*(1-v),z];
  },s<0).name='gclass-closed-inner-wheelwell-'+name;
  for(const u of [0,1]){
    // Turn the open ends back into the running board or painted bumper.
    surface(g,m.paint,8,5,(t,v)=>{
      const [x,y,z]=path(u,t);
      return [lerp(s*.883,x,v),y,z];
    },s*(2*u-1)>0).name='gclass-fender-tip-cap';
  }
  // Return the liner to a recessed, dark splash shield. The floor is
  // narrow at both axles and stops short of the moving tire volume.
  const tub=Array.from({length:97},(_,i)=>{
    const [,y,z]=fold(i/96,1);
    return [z,y+.012];
  });
  tub.push([axle-.203,.433],[axle-.179,.564],[axle+.181,.564],[axle+.209,.433]);
  const wall=axle>0?.423:.548;
  mappedPolygon(g,m.rubber,tub,(z,y)=>[s*wall,y,z],[],s>0,4).name='g580-wheelhouse';
  surface(g,m.gTrim,96,2,(u,v)=>{
    const [,y,z]=fold(u,1);
    return [s*lerp(wall,.711,v),y+.012,z];
  },s<0);
  if(axle>0)return;
  const map=(x,y,d=0)=>[s*(.948+d),y,-.942-.525*(y-.688)-s*x];
  relief(g,m.gBlackPanel,'g580-rear-arch-air-curtain-'+s,map,
    roundRect(0,.680,.053,.189,.017),-.042,.013,.077);
  surface(g,m.paint,24,8,(u,v)=>{
    const y=lerp(.474,.827,u),lead=-.819-.52*(y-.474);
    return [s*lerp(.894,.967,Math.sin(v*Math.PI/2)),y,lead-.042*v];
  },s>0).name='g580-rounded-air-curtain-fairing-'+s;
}

// Use the final contact datum for these parts, particularly the very
// narrow strip crossing both the side and front-wing height sections.
export function installed(g,build){
  const start=g.children.length;
  build();
  for(const child of g.children.slice(start))child.traverse(o=>{
    if(o.isMesh)o.userData.gClassReferenceSpace=true;
  });
}

function doorPull(g,m,map){
  const mat=m.gTrim,black=m.gBlackPanel;
  // Separate feet leave the underside of the handle and body pocket open.
  for(const a of [-1,1]){
    const w=a>0?.053:.037;
    relief(g,mat,'gclass-handle-pad',map,roundRect(a*.080,0,w,.047,.008,3),-.023,.019,.10);
    relief(g,black,'gclass-handle-end',map,roundRect(a*.080,0,w-.005,.038,.006,3),.011,.042,.095);
  }
  const bar=(u,v,d)=>map(u,v,d+.0035*(1-(u/.081)**2));
  relief(g,black,'gclass-raised-grip',bar,roundRect(0,0,.172,.031,.006,3),.027,.045,.068);
  const x=.079;
  turned(g,mat,'gclass-button-seat',map,x,0,[[.016,.041],[.015,.047],[.012,.049],[.011,.046]],{n:20});
  relief(g,m.gSatin,'gclass-button',map,oval(x,0,.011,.011,20),.043,.05,.09);
  line(g,m.black,[map(x-.005,0,.0508),map(x+.006,0,.0508)],.001);
  line(g,m.gSatin,[map(-.077,.014,.043),map(0,.014,.047),map(.055,.014,.045)],.00072);
}

function hinge(g,m,map,s){
  for(const end of [-1,1]){
    const base=roundRect(end*.018,0,.030,.066,.005,2);
    relief(g,m.gTrim,'gclass-hinge-seal',map,base,-.022,.004,.083);
    relief(g,m.paint,'gclass-hinge-leaf',map,scaleLoop(base,end*.018,0,.92,.95),.002,.012,.094);
  }
  const knuckle=(u,v,d)=>map(u,s*d,.015+s*v);
  turned(g,m.paint,'gclass-exposed-door-hinge',knuckle,0,0,
    [[.005,-.036],[.009,-.034],[.010,-.020],[.012,-.019],[.012,.019],
      [.010,.020],[.010,.034],[.007,.036]],{n:14,flip:true});
  for(const dy of [-.036,-.020,.020,.036])
    line(g,Math.abs(dy)>.03?m.gSatin:m.gTrim,[map(0,dy-.0009,.015),map(0,dy+.0009,.015)],.0105);
}

export function sideFittings(g,m,s,ev,classic){
  const local=(z,h,x)=>(u,v,d)=>[s*(x+d),h+v,z-s*u];
  for(const z of [-.101,-.986]){
    const group=new T.Group();group.name='gclass-rigid-door-handle';
    g.add(group);
    doorPull(group,m,local(z,.995,.900));
  }
  for(const z of [.682,-.300])for(const y of [.728,1.084])hinge(g,m,local(z,y,.901),s);
  // Stop the rub strips before each push-button handle and end each upper
  // inlay inboard of the raised moulded caps. No bar behind the fingers.
  for(const [a,b] of [[-2.156,-1.166],[-.860,-.345],[.024,.647],[.967,2.126]]){
    const d=b-a,z=(a+b)*.5;
    const band=local(z,.995,.904);
    const section=new T.Group();section.name='gclass-level-protective-molding';g.add(section);
    relief(section,m.gTrim,'gclass-band-base',band,
      roundRect(0,0,d,.03185,.006,3),-.028,.024,.016);
    relief(g,m.gBlackPanel,'gclass-band-face',band,roundRect(0,0,d-.012,.026,.005,3),.022,.027,.024);
    relief(g,ev?m.gBlue:m.gSatin,'gclass-level-molding-inlay',band,
      roundRect(0,.001,d-.018,ev?.009:.012,.002,2),.026,.028,.029);
    if(ev)line(g,m.gSatin,[band(-d*.5+.011,.009,.027),band(d*.5-.011,.009,.027)],.0011);
  }
  const nameplate=local(.815,.922,.900);
  if(ev){
    relief(g,m.gSatin,'g580-wing-signet',nameplate,oval(0,0,.051,.011,26),-.02,.004,.054);
    relief(g,m.gBlackPanel,'g580-wing-signet-inlay',nameplate,oval(0,0,.043,.008,24),.002,.005,.074);
    line(g,m.gBlue,[nameplate(-.018,0,.006),nameplate(.019,0,.006)],.002);
  }else{
    inscription(g,m.gSatin,'g63-wing-v8',(u,v,d)=>nameplate(u,v+.004,d+.004),
      'V8',.065,.029,{depth:.0028,bevel:.0006,gap:.12});
    inscription(g,m.gSatin,'g63-wing-biturbo',(u,v,d)=>nameplate(u,v-.022,d+.003),
      'BITURBO',.118,.016,{depth:.0021,bevel:.0003,gap:.157});
  }
  const repeater=local(.804,.995,.903);
  relief(g,m.gTrim,'gclass-cowl-inset',repeater,roundRect(0,0,.100,.033,.006,3),-.018,.009,.08);
  relief(g,classic?m.optic:m.gBlackPanel,'gclass-cowl-plaque',repeater,
    roundRect(0,0,.086,.022,.004,3),.007,.011,.076);
  line(g,m.gSatin,[repeater(-.030,-.002,.011),repeater(.031,-.002,.011)],.002);
}

export function gMirror(g,m,s,classic,painted=false){
  const assembly=new T.Group();
  assembly.name='gclass-rigid-mirror';g.add(assembly);
  const mount=(u,v,d)=>[s*(.896+d),1.251+v,.556-s*u];
  const foot=roundRect(0,0,.163,.090,.022);
  relief(assembly,m.gTrim,'gclass-mirror-plinth',mount,foot,-.019,.046,.11);
  const pivot=(x,z,d)=>[s*.975+x,1.252+d,.533-z];
  turned(assembly,m.gTrim,'gclass-folding-arm',pivot,0,0,
    [[.070,-.027],[.070,-.020],[.063,-.011],[.052,.003],[.042,.030],[.042,.045]],{aspect:1.035});
  const lens=(u,v,d=0)=>[s*.9985-u,1.337+v,.452-d-s*.069*u];
  const loop=classic?roundRect(0,0,.188,.166,.034,5):
    Array.from({length:56},(_,i)=>{
      const a=i*Math.PI/28,c=Math.cos(a),t=Math.sin(a);
      return [.0944*Math.sign(c)*Math.abs(c)**.79,
        (t>0?.085:.064)*Math.sign(t)*Math.abs(t)**.767+.006*s*c];
    });
  const scale=(k,b,h,d)=>loop.map(([x,y])=>lens(k*x+s*b,k*y+h,d));
  loft(assembly,m.gTrim,'gclass-mirror-frame',[scale(.835,0,0,-.022),scale(.844,0,0,.002),
    scale(.875,0,0,.005),scale(.957,0,0,.003),scale(1,0,0,-.014)],true);
  loft(assembly,classic||painted?m.paint:m.gBlackPanel,'gclass-sculpted-mirror-shell-'+s,[
    scale(.994,0,0,-.012),scale(.999,0,0,-.045),scale(.937,.005,.002,-.080),
    scale(.827,.012,.006,-.108),scale(.636,.017,.009,-.126),
    scale(.392,.020,.014,-.137),scale(.21,.021,.017,-.141),
    scale(.053,.022,.017,-.143)
  ],true);
  const nose=(x,y,d)=>lens(s*.022-x,y+.017,-.144-d);
  relief(assembly,classic||painted?m.paint:m.gBlackPanel,'gclass-mirror-tip',nose,oval(0,0,.013,.012,16),-.006,0,.22);
  mappedPolygon(assembly,m.gTrim,scaleLoop(loop,0,0,.925),(x,y)=>lens(x,y,-.017),[],false,4);
  mappedPolygon(assembly,silver(s),scaleLoop(loop,0,0,.848),(x,y)=>
    lens(x,y,-.004-.0027*(x/.09)**2),[],false,6).name='gclass-rear-facing-mirror-glass-'+s;
  const signal=(u,v,d)=>{
    const a=lerp(-.008,1.997,u);
    return [s*(1.004+(.081+d)*Math.cos(a)),1.328+.013*(v-.5)+.014*(1-u)**2,
      .496+(.090+d)*Math.sin(a)];
  };
  surface(assembly,m.gSatin,32,3,(u,v)=>signal(u,v,.006),s>0).name='gclass-mirror-repeat-strip';
  surface(assembly,m.lens,32,3,(u,v)=>signal(u,v,.008),s>0);
  for(let j=0;j<11;j++)line(assembly,m.gTrim,[signal(j*.084,.05,.007),signal(j*.084,.95,.007)],.0011);
  const base=(x,z,d)=>[s*.996+x,1.275-d,.532+z];
  turned(assembly,m.rubber,'gclass-mirror-camera',base,0,0,[[.016,-.008],[.016,.008],[.012,.015],[.008,.016]],{n:24});
  relief(assembly,m.optic,'gclass-mirror-optic',base,oval(0,0,.009,.009,20),.002,.016,.066);
}

export function indicatorPod(g,m,s,y){
  // Tapered, ribbed glass slopes aft on its shallow black rubber base.
  const base=(u,v,d)=>[s*.812+u,y+d,1.969-v];
  const outer=roundRect(0,0,.166,.119,.014,5);
  const band=(u,d)=>outer.map(([x,z])=>base(x*u,z*u+.008*d/.04,d+.105*z*u));
  loft(g,m.gTrim,'gclass-indicator-shoe',[band(1,-.019),band(1,-.012),band(.965,-.005),band(.880,.003)]);
  loft(g,m.gIndicatorLens,'gclass-neutral-wing-indicator-'+s,
    [band(.895,.002),band(.876,.012),band(.697,.044),band(.598,.048)]);
  mappedPolygon(g,m.gIndicatorLens,scaleLoop(outer,0,0,.599),
    (x,z)=>base(x,z+.0096,.048+.105*z),[],false,3).name='gclass-indicator-lens-cap-'+s;
  // Ribbed inner reflector under a clear cap with a stepped lower edge.
  // The louvers wrap onto the front face of the pod. Two nested ridges
  // run around the top and a narrow light pipe crosses its centre.
  const lens=(u,v,d)=>base(u,v+.008*d/.04,d+.105*v);
  relief(g,m.gGrille,'gclass-wing-indicator-case',lens,roundRect(0,0,.136,.090,.010),-.007,.008,.055);
  loft(g,m.gSatin,'gclass-wing-indicator-foil',[band(.808,.004),band(.801,.013),
    band(.611,.034),band(.557,.036)]);
  relief(g,m.gGrille,'gclass-indicator-panel',lens,roundRect(0,0,.100,.071,.008),.025,.035,.09);
  relief(g,m.gSatin,'gclass-indicator-bar',lens,roundRect(0,-.001,.092,.019,.004),.034,.039,.065);
  for(const z of [-.019,.019]){
    relief(g,m.chrome,'gclass-indicator-light-pipe',lens,roundRect(0,z,.084,.006,.002),.034,.039,.06);
  }
  for(let i=-12;i<=12;i++){
    const u=i*.0050;
    const points=[[u,-.048,.004],[u*.917,-.045,.012],[u*.712,-.031,.037],
      [u*.670,-.025,.042],[u*.670,.025,.042],[u*.712,.031,.037],[u*.917,.045,.012]];
    line(g,i%2?m.gSatin:m.chrome,points.map(p=>lens(...p)),.00063).name='gclass-indicator-prism';
  }
}

export function wipers(g,m,windMap){
  for(const pivot of [-.081,.634]){
    const map=(x,y,d)=>{
      const p=windMap(x,y);
      p[1]+=.34*d;p[2]+=d;return p;
    };
    const blade=(u,d)=>map(pivot-.114-.584*u,1.450+.013*Math.sin(Math.PI*u)-.023*u,d);
    turned(g,m.gTrim,'gclass-spindle',map,pivot,1.331,[[.023,-.016],[.020,.011],[.012,.025]],{n:20});
    relief(g,m.gBlackPanel,'gclass-spindle-nut',map,oval(pivot,1.331,.012,.012,8),.013,.027,.14);
    for(const [d,r] of [[.005,.0042],[.011,.0038]])
      line(g,m.rubber,Array.from({length:20},(_,i)=>blade(i/19,d)),r);
    for(const u of [.205,.502,.806]){
      line(g,m.gTrim,[blade(u-.132,.012),blade(u,.020),blade(u+.132,.011)],.0028);
    }
    line(g,m.gTrim,[blade(.205,.020),blade(.463,.025),blade(.806,.020)],.0042);
    line(g,m.gTrim,[map(pivot,1.331,.022),map(pivot-.040,1.363,.022),
      blade(.121,.026),blade(.474,.029)],.0078);
  }
  // Seal the outboard corner between the rounded front screen surround
  // and the inclined ends of the door pressings.
  for(const s of [-1,1]){
    surface(g,m.paint,10,52,(u,v)=>{
      const y=lerp(1.285,1.946,v),a=windMap(s*lerp(.888,.856,v),y);
      const b=[s*(.899-.043*smooth(y,1.285,1.947)),y,lerp(.719,.441,v)];
      return a.map((x,i)=>lerp(x,b[i],u));
    },s<0);
  }
  const pods=(x,y,d)=>{
    const p=windMap(x,y);
    p[2]+=-.044+d;
    return p;
  };
  relief(g,m.gTrim,'gclass-rain-sensor',pods,roundRect(0,1.870,.207,.070,.023),-.057,.014,.086);
  for(const x of [-.045,.045])relief(g,m.optic,'gclass-sensor-eye',pods,oval(x,1.864,.012,.012,14),.009,.017,.070);
}

export function frontTrim(g,m,map,ev,fit,squared){
  const black=m.gBlackPanel;
  // Body colour continues to the inner valance and over the bumper.
  surface(g,m.paint,64,6,(u,v)=>{
    const x=lerp(-.89,.89,u),y=.923-.025*(Math.abs(x)/.89)**24;
    return [x,y+.003*Math.sin(v*Math.PI),lerp(map(x,y)[2],2.114,v)];
  }).name='gclass-bumper-shelf';
  surface(g,m.gTrim,48,4,(u,v)=>{
    const x=lerp(-.925,.925,u);
    return [x,.472-.025*Math.sin(v*Math.PI/2),lerp(map(x,.472)[2],2.101,v)];
  },true).name='gclass-undertray';
  for(const s of [-1,1]){
    const cx=s*(ev?.732:.692),y=ev?.731:.788;
    // Forward sensors inset into the upper part of the two side inlets.
    const cup=(x,y,d)=>{const p=map(x,y);p[2]+=d;return p;};
    if(!squared)turned(g,black,'gclass-radar-socket',cup,cx,y,[
      [.033,-.067],[.034,-.023],[.031,-.017],[.024,-.015],[.022,-.020]],{n:28});
    if(!squared)relief(g,m.gGrille,'gclass-radar-eye',cup,oval(cx,y,.022,.022,26),-.037,-.017,.036);
    if(ev){
      const post=(u,v,d)=>cup(s*(.556+.017*(.65-v))+u,v,d);
      relief(g,black,'g580-vertical-bumper-pad',post,roundRect(0,.716,.079,.313,.014),
        -.038,.012,.085);
      for(const edge of [-1,1])line(g,m.gTrim,[post(edge*.031,.602,.012),
        post(edge*.031,.780,.012),post(edge*.031,.849,.012)],.0014);
    }
    const socket=ev?[.874,.636]:[squared?.907:.883,.638];
    for(const [px,py] of [socket,[.355,.525]]){
      const x=s*px;
      relief(g,m.gTrim,'gclass-parking-sensor',cup,oval(x,py,.012,.014,18),-.004,.003,.05);
      relief(g,m.paint,'gclass-painted-sensor',cup,oval(x,py,.010,.012,18),.002,.0037,.067);
    }
  }
  const sill=(x,y,d)=>[x,y,2.236-.016*(Math.abs(x)/.59)**3+d];
  relief(g,m.gGrille,'gclass-skid-edge',sill,roundRect(0,.489,1.187,.080,.026),-.132,.018,.071);
  relief(g,m.gSatin,'gclass-front-protection-trim',sill,roundRect(0,.493,1.104,.067,.018),.014,.020,.073);
  if(!squared)for(let i=-3;i<=3;i++){
    const x=i*.131;
    relief(g,m.gTrim,'gclass-pan-slot',sill,roundRect(x,.494,.039,.050,.006,3),.017,.022,.082);
  }
  const plinth=new T.Group();plinth.name='gclass-front-plate-plinth';g.add(plinth);
  installed(plinth,()=>{
    // Mount the plate at its true height. Its lower edge sits ahead of
    // the rounded break in the painted bumper, even at the centre.
    const plate=(u,v,d)=>[u,.650+v,fit(0,.788,2.249)[2]+d-.121*v];
    relief(plinth,m.gTrim,'gclass-plate-bracket',plate,roundRect(0,0,.525,.119,.011),-.042,-.003,.06);
    relief(plinth,black,'gclass-number-plate',plate,roundRect(0,0,.507,.100,.007),-.004,-.001,.052);
    inscription(plinth,m.gSatin,'gclass-front-plate-lettering',(u,v,d)=>plate(u,v,d-.0012),
      ev?'G 580':'AMG G 63',ev?.229:.334,.046,{depth:.0016,bevel:.00028,gap:.255});
    for(const x of [-.226,.226])
      relief(plinth,m.gSatin,'gclass-plate-bolt',plate,oval(x,0,.004,.004,10),-.004,.0006,.113);
  });
}

export function swingGate(g,m,outer,window,map,bodyX,cabX){
  const x=-.458,y=1.072;
  const flange=roundRect(x,y,.255,.190,.022);
  mappedPolygon(g,m.paint,outer,map,[window,flange],true,6).name='gclass-swing-gate-skin';
  const grip=(u,v,d)=>{
    const p=map(x-u,y+v);p[2]-=d;
    return p;
  };
  // Continuous swage and finger recess inside the punched opening.
  const rim=flange.map(([u,v])=>map(u,v)),inside=roundRect(0,0,.242,.174,.021);
  const corners=scaleLoop(flange,x,y,.950,.916).map(([u,v])=>grip(x-u,v-y,-.007));
  loft(g,m.paint,'gclass-pressed-tailgate-handle-recess',[rim,corners],true);
  const dish=oval(0,0,.065,.068);
  mappedPolygon(g,m.paint,inside,(u,v)=>grip(u,v,-.007),[dish],false,3);
  turned(g,m.paint,'gclass-tailgate-finger-bowl',grip,0,0,
    [[.065,-.007],[.061,-.010],[.055,-.020],[.047,-.026],[.035,-.029]],{aspect:.068/.065});
  relief(g,m.paint,'gclass-grip-recess-floor',grip,oval(0,0,.037,.039),-.032,-.029,.043);
  const handle=(u,v,d)=>grip(u,v,d-.006);
  doorPull(g,m,handle);
  relief(g,m.gSatin,'gclass-boot-grip-highlight',handle,roundRect(0,0,.122,.024,.006),.046,.049,.036);
  for(const h of [.879,1.271])hinge(g,m,(u,v,d)=>{
    const p=map(.600-u,h+v);p[2]-=d;
    return p;
  },1);
  const seam=[[-.600,.629],[-.600,1.207],[-.730,1.313],[-.782,1.356],
    [-.782,1.900],[-.764,1.927],[.764,1.927],[.782,1.900],[.782,1.356],
    [.600,1.207],[.600,.629],[-.600,.629]];
  line(g,m.gTrim,seam.flatMap(([x,y],i)=>{
    if(!i){const p=map(x,y);p[2]-=.002;return[p];}
    const [a,b]=seam[i-1];
    const n=Math.max(1,Math.ceil(Math.hypot(x-a,y-b)/.049));
    return Array.from({length:n},(_,j)=>{
      const t=(j+1)/n,p=map(lerp(a,x,t),lerp(b,y,t));p[2]-=.002;return p;
    });
  }),.0022);
  // The rear wall and the pulled-in D-pillars have different stations.
  // A thin formed corner bridges the two, including the roof taper.
  for(const s of [-1,1]){
    for(const upper of [false,true]){
      surface(g,m.paint,8,24,(u,v)=>{
        const y=upper?lerp(1.285,1.914,v):lerp(.516,1.285,v);
        const x=upper?cabX(y):bodyX(y,-2.287);
        const a=map(s*.896,y);
        const turn=.003*Math.sin(u*Math.PI);
        return [s*(lerp(.896,x,u)+turn),y,lerp(a[2],-2.287,u)-turn];
      },s>0).name='gclass-rear-corner-return-'+s;
    }
    const fold=Array.from({length:25},(_,i)=>{
      const p=map(s*.894*i/24,1.285);p[2]-=.002;return p;
    });
    line(g,m.gTrim,fold,.0012);
  }
}

export function gateScript(g,m,ev,rear){
  const add=(value,name,x,width,h)=>{
    const map=(u,v,d)=>{
      const p=rear(x-u,1.002+v);p[2]-=d+.0002;
      return p;
    };
    inscription(g,m.gSatin,name,map,value,width,h,{depth:.003,bevel:.00051,gap:.140,slant:ev?0:.16});
  };
  if(ev)add('G 580','g580-tail-badge',.713,.160,.025);
  else{
    add('AMG','g63-amg-badge',.713,.164,.030);
    add('G 63','g63-tail-badge',-.712,.147,.030);
  }
}

export function designBox(g,m){
  // Dimensions are in the assembled car's contact space. The top of
  // the lid obscures just the lower portion of the rear glass.
  const center=.067,breakY=1.298;
  const section=[[.798,.040],[.801,.162],[.809,.222],[.826,.267],[.857,.313],
    [.901,.345],[.966,.362],[1.065,.370],[1.205,.373],[1.298,.371],
    [1.381,.363],[1.441,.348],[1.482,.321],[1.519,.278],[1.538,.229],
    [1.548,.158],[1.553,.044]];
  const lid=(u,y)=>{
    const r=station(section,y,1),q=2*u-1;
    // Keep the highlight curving smoothly around each corner. The
    // return to the mounting flange sits behind this bright shoulder.
    return [center+r*q,y,-2.379+.055*q**6+.047*(Math.abs(y-1.176)/.38)**6];
  };
  const map=(u,v,d)=>[center-u,1.17+v,-2.220-d];
  relief(g,m.gTrim,'g580-design-box-mount',map,
    roundRect(0,0,.639,.658,.111,9),-.013,.074,.095);
  const wall=(u,y,v)=>{
    const p=lid(u,y);
    p[2]=lerp(p[2],-2.244,v);
    p[0]=lerp(p[0],center,.073*v);
    p[1]=lerp(p[1],1.17,.074*v);
    return p;
  };
  for(const [lo,hi,mat,name] of [[.798,breakY,m.paint,'g580-rear-design-box'],
    [breakY,1.553,m.gTrim,'g580-design-box-compound-lid']]){
    // Cluster samples at the high-curvature ends, including the true
    // end stations on both sides of the break.
    const y=t=>lerp(lo,hi,lo===breakY?1-(1-t)**2:t*t);
    surface(g,mat,60,38,(u,v)=>lid(u,y(v)),true).name=name;
    for(const edge of [0,1]){
      surface(g,mat,38,6,(u,v)=>wall(edge,y(u),v),!edge).name='g580-design-box-side-return-'+edge;
    }
  }
  for(const h of [.798,1.553]){
    surface(g,h>breakY?m.gTrim:m.paint,60,5,(u,v)=>wall(u,h,v),h>breakY)
      .name='g580-design-box-end-return-'+h;
  }
  line(g,m.gTrim,Array.from({length:61},(_,i)=>{
    const p=lid(i/60,breakY);p[2]-=.0008;return p;
  }),.0014);
  // The box opens to the left as seen from behind. Carry the seal around
  // all four returns, behind the change from the lid cap to body colour.
  const join=.52;
  for(const edge of [0,1]){
    const s=2*edge-1;
    const rim=(u,y,v)=>{
      const p=wall(u,y,join+.064*(v-.5));
      const dy=(y-1.17)/.377;
      p[0]+=(2*u-1)*.0019;
      p[1]+=.002*dy**5;
      return p;
    };
    surface(g,m.gTrim,68,2,(u,v)=>rim(edge,lerp(.798,1.553,.5-.5*Math.cos(u*Math.PI)),v),
      !edge).name='g580-box-side-gasket';
    surface(g,m.gTrim,40,2,(u,v)=>rim(u,edge?1.553:.798,v),!!edge).name='g580-box-end-gasket';

    const onFlank=h=>(u,v,d)=>{
      const p=wall(edge,h+v,join-s*u/.079);
      p[0]+=s*d;
      return p;
    };
    if(edge){
      for(const h of [1.067,1.308]){
        const tab=onFlank(h);
        relief(g,m.gTrim,'g580-box-hinge',tab,roundRect(0,0,.039,.068,.006,3),-.006,.007,.102);
        relief(g,m.gBlackPanel,'g580-box-pivot',tab,roundRect(0,0,.017,.066,.007,3),.006,.012,.19);
      }
    }else{
      const handle=onFlank(1.209);
      relief(g,m.gTrim,'g580-box-handle',handle,roundRect(-.006,0,.055,.142,.015,4),-.009,.014,.065);
      relief(g,m.gBlackPanel,'g580-box-grip',handle,roundRect(-.012,-.015,.028,.095,.011,3),.012,.018,.091);
      relief(g,m.gGrille,'g580-box-release',handle,roundRect(-.012,.049,.025,.024,.007,4),.012,.019,.12);
    }
  }
  box(g,m.gTrim,[0,1.937,-2.217],[1.740,.017,.031],.008).name='g580-header-gasket';
  for(const s of [-1,1]){
    line(g,m.gTrim,[[s*.862,1.938,-2.224],[s*.879,1.932,-2.211],[s*.881,1.924,-2.179]],.0055);
  }
  const star=(u,v,d)=>{
    const p=lid(.5-u*.5/station(section,1.185+v,1),1.185+v);
    p[2]-=d+.004;return p;
  };
  mercedesStar(g,m.chrome,null,star,.064,'g580-box-star');
}

export function rearStep(g,m,map,squared){
  // Stamp the shelf down at the corners. The step and its two narrow
  // tread strips rest on the bumper, clear of the opening door.
  surface(g,m.paint,64,10,(u,v)=>{
    const x=lerp(-.914,.914,u),front=map(x,.607)[2];
    return [x,.607+.005*Math.sin(v*Math.PI),lerp(front,-2.179,v)];
  },true).name='g580-cargo-sill';
  const back=(u,v,d)=>{
    const p=map(-u,v);p[2]-=d;return p;
  };
  for(const s of [-1,1]){
    const mapTop=(u,v,d)=>[s*.461+u,.612+d,-2.313-v];
    const pad=(u,v,d)=>back(u,v,d+.004+.015*(1-smooth(v,.420,.526)));
    relief(g,squared?m.gSatin:m.gTrim,'gclass-step-pad',pad,roundRect(s*.461,.513,.074,.205,.010),
      -.024,.011,.033);
    relief(g,m.gTrim,'g580-step-overhang',mapTop,roundRect(0,0,.135,.073,.012),-.014,.004,.056);
    for(let i=-3;i<=3;i++){
      const x=i*.0157;
      line(g,m.gSatin,[mapTop(x,-.024,.004),mapTop(x,.024,.004)],.0019);
    }
    for(const [cx,y] of [[.346,.504],[.817,.492]]){
      relief(g,m.gTrim,'g580-rear-sonar-rim',back,oval(s*cx,y,.012,.012,20),-.003,.002,.045);
      relief(g,m.paint,'g580-rear-sonar-cap',back,oval(s*cx,y,.010,.010,20),.001,.004,.063);
    }
    const edge=s*.738;
    const ribbon=roundRect(edge,.554,.194,.035,.008);
    relief(g,m.gTrim,'g580-reflector-flange',back,ribbon,-.006,.002,.050);
  }
  const flat=(u,v,d)=>[-u,v,-2.352-d+.012*(u/.62)**4];
  relief(g,m.gTrim,'g580-step-edge',flat,roundRect(0,.405,1.292,.068,.028),-.130,.013,.087);
  relief(g,m.gGrille,'g580-step-insert',flat,roundRect(0,.397,.610,.033,.007),.009,.020,.092);
  const camera=(u,v,d)=>back(u,v+.599,d);
  relief(g,m.gTrim,'g580-reversing-camera',camera,roundRect(0,0,.061,.024,.009),-.017,.008,.091);
  relief(g,m.optic,'g580-camera-glass',camera,oval(0,0,.009,.009,18),.006,.011,.131);
  const plate=(u,v,d)=>[-u,.515+v,-2.312-d];
  relief(g,m.black,'gclass-rear-license-recess',plate,roundRect(0,0,.509,.105,.009),-.010,.005,.033);
  inscription(g,m.gSatin,'gclass-rear-show-plate',(u,v,d)=>plate(u,v,.005+d),
    squared?'AMG G 63':'G 580',squared?.347:.236,.045,{depth:.0013,bevel:.00027,gap:.19});
  for(const x of [-.228,.228])relief(g,m.gSatin,'g580-rear-plate-screw',plate,oval(x,0,.004,.004,10),.003,.007,.103);
}

// The straight portions of the fender opening turn into painted bumper
// corners at the ends and rocker caps next to the board. Keep the liner
// behind these parts, with the actual wheel aperture open to the ground.
export function electricEnds(g,m,s){
  for(const nose of [false,true]){
    const dir=nose?1:-1;
    const last=nose?2.145:2.287;
    const end=(u,v)=>{
      const y=lerp(.397,nose?.930:.606,v);
      const edge=1.445+.626-(y-.398)*.520;
      const z=lerp(edge,last,u);
      const x=.951-.044*u**3-.005*(1-u)-.006*(1-v)**3;
      return [s*x,y,dir*z];
    };
    surface(g,m.paint,24,18,end,s*dir>0).name='g580-contoured-bumper-end-'+s+'-'+dir;
    for(const v of [0,1]){
      surface(g,m.paint,24,4,(u,t)=>{
        const p=end(u,v);
        p[0]=s*lerp(Math.abs(p[0]),.856,t);return p;
      },s*dir*(v*2-1)>0).name='g580-bumper-end-flange';
    }
    const shoe=(u,v,d)=>[s*(.882+d),v,-s*u+dir*(.842+.512*(v-.401))];
    relief(g,m.gSatin,'g580-arch-foot',shoe,roundRect(0,.445,.097,.087,.012),
      -.018,.086,.055);
    const flap=(u,v,d)=>[dir*u+s*.852,v,dir*(1.987+d-.266*(v-.397))];
    relief(g,m.gTrim,'g580-splash-lip',flap,roundRect(0,.398,.186,.164,.016),.008,.046,.073);
    for(const x of [-.052,.052])
      line(g,m.rubber,[flap(x,.329,.046),flap(x,.408,.046)],.0035);
  }
}

export function electricUndertray(g,m){
  // Inset the axle ends of the battery protector between the rear
  // sidewalls and behind the steering sweep. Maintain the lower datum.
  const profile=[[-1.452,.587],[-1.020,.596],[-.920,.636],[-.839,.733],
    [.775,.733],[.852,.661],[.973,.494],[1.104,.407],[1.281,.397]];
  const width=z=>station(profile,z,1);
  const map=(u,v,d)=>[u,.257-d,v];
  for(const upper of [false,true]){
    surface(g,m.gTrim,12,64,(u,v)=>{
      const z=lerp(-1.452,1.281,v);
      return map((2*u-1)*width(z),z,upper?-.103:0);
    },upper).name='g580-battery-protector';
  }
  for(const s of [-1,1]){
    surface(g,m.gGrille,64,5,(u,v)=>{
      const z=lerp(-1.452,1.281,u);
      return map(s*(width(z)+.005*Math.sin(Math.PI*v)),z,-.103*v);
    },s>0).name='g580-battery-flange';
    for(let i=0;i<19;i++){
      const z=-1.346+i*.137;
      const point=s*(width(z)-.026);
      relief(g,m.gGrille,'g580-shield-seat',map,oval(point,z,.015,.015,12),-.003,.002,.083);
      relief(g,m.gSatin,'g580-shield-fastener',map,oval(s*(width(z)-.026),z,.008,.008,8),-.003,.003,.083);
    }
  }
  for(const z of [-1.452,1.281]){
    surface(g,m.gTrim,10,5,(u,v)=>map((2*u-1)*width(z),z,-.103*v),z<0);
  }
  // The sliding face of the composite protection plate is uninterrupted.
  // Shallow pressed channels run across the shorter end covers only.
  for(const end of [-1,1]){
    const z=end<0?-1.031:.850,face=end<0?-1.273:1.055;
    const w=end<0?.569:.389;
    relief(g,m.gGrille,'g580-shield-end-joint',map,roundRect(0,z,2*w,.014,.005),-.003,.004,.042);
    for(const x of [-.299,-.137,.137,.299]){
      relief(g,m.gTrim,'g580-cover-pressing',map,roundRect(x,face,.092,.334,.032),-.005,.005,.049);
      for(const n of [-1,1]){
        relief(g,m.gGrille,'g580-cover-boss',map,oval(x,face+n*.131,.026,.026,18),.004,.006,.084);
        relief(g,m.gSatin,'g580-cover-bolt',map,oval(x,face+n*.131,.012,.012,6),.005,.007,.069);
      }
    }
  }
}

export function boxedFrame(g,m){
  // Kick in ahead of the footwell. A pair of straight rails the width of
  // the rear crossmember occupied both front tires when turned.
  const profile=[[-1.958,.541,.401],[-1.480,.540,.406],[-1.10,.556,.386],
    [-.794,.578,.370],[.336,.569,.370],[.700,.471,.375],
    [.964,.398,.388],[1.445,.390,.404],[1.837,.397,.388]];
  const ends=Array.from({length:65},(_,i)=>lerp(-1.958,1.837,i/64));
  const xt=z=>station(profile,z,1),ht=z=>station(profile,z,2);
  for(const s of [-1,1]){
    const loop=roundRect(0,0,.081,.114,.008,3);
    const rings=ends.map(z=>loop.map(([u,v])=>[s*xt(z)+u,ht(z)+v,z]));
    loft(g,m.gTrim,'gclass-boxed-frame-rail',rings);
    for(const z of [ends[0],ends.at(-1)]){
      mappedPolygon(g,m.gTrim,loop,(u,v)=>[s*xt(z)+u,ht(z)+v,z],[],z<0,1);
    }
    for(const z of [-1.19,-.616,.175,.692,1.214]){
      const side=(u,v,d)=>[s*(xt(z)+.040+d),ht(z)+v,z-s*u];
      relief(g,m.gGrille,'gclass-frame-cleat',side,roundRect(0,0,.097,.095,.012),-.018,.008,.062);
      for(const y of [-.026,.026]){
        relief(g,m.gSatin,'gclass-frame-fastener',side,oval(0,y,.009,.009,6),.007,.014,.056);
      }
    }
  }
  for(const z of [-1.25,-.35,.80,1.40]){
    const plate=roundRect(0,ht(z)-.017,2*(xt(z)+.007),.082,.007);
    const front=(u,v,d)=>[u,v,z+d];
    relief(g,m.gTrim,'gclass-crossmember',front,plate,-.034,.034,.014);
    mappedPolygon(g,m.gTrim,plate,(u,v)=>front(u,v,-.034),[],true,1);
  }
}
