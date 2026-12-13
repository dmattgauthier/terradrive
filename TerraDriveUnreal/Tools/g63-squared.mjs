// 2023 4x4² with the factory machined 22-inch wheels and no roof rack.
// Coordinates here are in metres. Raised chassis parts use the actual
// portal frame, fascia parts use the common pre-lift reference space.
import {combustionParts} from './combustion-parts.mjs';
import {T,mesh,box,surface,lerp,line,station,mappedPolygon} from './body-surface.mjs';
import {roundRect,relief,turned,oval,loft} from './formed-trim.mjs';
import {inscription} from './casting.mjs';
import {mercedesStar} from './mercedes-stars.mjs';
import {panelJoint} from './coachwork-craft.mjs';

const arch=[[0,1.114],[.193,1.114],[.247,1.109],[.290,1.098],[.332,1.075],
  [.365,1.031],[.400,.969],[.551,.629],[.573,.597]];
export const portalAxleZ=1.436;
export const portalOpening=z=>station(arch,Math.abs(Math.abs(z)-portalAxleZ),1);

// US clearance lamps run independently of the brakes. Share the front
// spoiler's swept/tipped tool surface, including both outboard lenses.
export function portalMarkers(g,m,carbon,front){
  const lip=box(g,carbon,[0,2.209,-2.197],[1.739,.054,.146],.024);
  lip.name='g63-squared-rear-roof-lip';
  box(g,m.gTrim,[0,2.184,-2.254],[1.714,.016,.026],.006).name='g63-squared-header-rubber';
  for(const forward of [true,false]){
    const tint=forward?'#ff900e':'#ea1016';
    const led=new T.MeshPhysicalMaterial({color:tint,emissive:tint,emissiveIntensity:.78,
      roughness:.23,clearcoat:.81,clearcoatRoughness:.095});
    led.userData.nativeRole='lens';
    const role=forward?'amber':'red';
    const h=forward?2.188:2.209;
    for(const x of [-.779,-.165,0,.165,.779]){
      const map=(u,v,d)=>{
        if(!forward)return [x-u,h+v,-2.270-d];
        const p=front(x+u,h+v);
        p[2]+=d;
        return p;
      };
      relief(g,m.gTrim,'g63-clearance-bezel',map,roundRect(0,0,.050,.021,.008,3),-.003,.003,.086);
      relief(g,m.gSatin,'g63-clearance-reflector',map,roundRect(0,0,.043,.015,.006,3),.002,.004,.05);
      for(const dx of [-.013,0,.013])
        relief(g,led,'g63-clearance-'+role,map,oval(dx,0,.0063,.00585,10),.003,.0052,.166);
      relief(g,m.lens,'g63-clearance-lens',map,roundRect(0,0,.044,.016,.007,3),.0025,.0075,.081);
    }
    for(const s of [-1,1]){
      const z=forward?1.944:-2.015,w=forward?.324:.233;
      const strip=(u,v,d)=>[s*(.932+d),1.266+v,z-s*u];
      relief(g,m.gTrim,'g63-side-marker-frame',strip,roundRect(0,0,w,.023,.004,2),-.006,.0017,.017);
      relief(g,led,'g63-side-marker-'+role,strip,roundRect(0,0,w-.009,.015,.003,2),.001,.0028,.018);
      for(const t of [-1,1]){
        const offset=t*(w*.5-.016);
        relief(g,m.gSatin,'g63-side-marker-screw',strip,oval(offset,0,.00235,.00235,8),.002,.0035,.15);
      }
      relief(g,m.lens,'g63-side-marker-lens',strip,roundRect(0,0,w-.006,.019,.003,2),.001,.005,.024);
    }
  }
}

export function panamericana(g,m,opening,frontDepth){
  const face=(u,v,d)=>[u,v,2.199+d-.010*(u/.438)**2];
  const layer=(mat,name,x,y,w,h,r,base,high)=>relief(g,mat,name,face,
    roundRect(x,y,w,h,r,3),base,high,.042);
  // Let the grille return towards the heat exchanger. The vertical
  // strakes narrow and step forward in their upper third.
  const edge=opening.map(([x,y])=>frontDepth(x,y));
  const back=opening.map(([x,y])=>face(x,y,-.034));
  loft(g,m.gGrille,'g63-throat',[edge,back]);
  mappedPolygon(g,m.gTrim,opening,(x,y)=>face(x,y,-.034),[],false,4).name='g63-radiator';
  for(let i=0;i<8;i++){
    const y=.793+i*.033;
    layer(m.gGrille,'g63-radiator-crossbar',0,y,.872,.008,.002,-.034,-.020);
  }
  for(let i=-6;i<=6;i++){
    const x=i*.067;
    const heights=[[.781,.024],[.817,.031],[.879,.042],[.942,.052],[1.009,.047],[1.051,.037]];
    const rings=heights.map(([h,d])=>{
      const f=.0065+.001*Math.cos(i);
      return [[-.004,-.055],[-f,-.011],[-f,-.005],[-.004,0],
        [.004,0],[f,-.005],[f,-.012],[.004,-.055]].map(([u,z])=>face(x+u,h,d+z));
    });
    loft(g,m.gSatin,'g63-panamericana-grille-bar',rings);
  }
  const star=(u,v,d)=>[u,.912+v,2.263+d];
  turned(g,m.gBlackPanel,'g63-radiator-boss',star,0,0,[
    [.119,-.079],[.122,-.055],[.121,-.007],[.116,.001],[.106,.003]
  ],{n:72});
  mercedesStar(g,m.chrome,m.gBlackPanel,star,.112,'g63-faceted-star');
  const badge=(u,v,d)=>face(u+.371,v+.883,d+.049);
  relief(g,m.gBlackPanel,'g63-plaque',badge,roundRect(0,0,.105,.023,.004),-.029,.002,.072);
  inscription(g,m.chrome,'g63-front-script',(u,v,d)=>badge(u+.009,v,d+.002),
    'AMG',.063,.012,{depth:.0014,bevel:.00017,gap:.084,slant:.191});
  for(let i=0;i<4;i++){
    const x=-.041+i*.005;
    line(g,m.gSatin,[badge(x-.002,-.006,.003),badge(x+.002,.006,.003)],.00135);
  }
  relief(g,m.gTrim,'g63-camera-socket',star,roundRect(0,.136,.055,.028,.009),-.042,.002,.125);
  relief(g,m.optic,'g63-camera',star,oval(0,.136,.008,.008,18),0,.006,.053);
}

export function portalBumper(g,m,bumper){
  const panel=(x,y,d)=>{
    const p=bumper(x,y);p[2]+=d;return p;
  };
  for(const s of [-1,1]){
    const post=(u,v,d)=>panel(u+s*.449,v,d);
    relief(g,m.gTrim,'g63-bumper-cap',post,roundRect(0,.723,.102,.242,.011),
      -.019,.012,.032);
    relief(g,m.gSatin,'g63-satin-overrider',post,roundRect(0,.726,.089,.239,.008),
      .010,.016,.029);
    const shelf=(x,y,d)=>panel(x+s*.697,y,d);
    for(const y of [.644,.735]){
      relief(g,m.gGrille,'g63-bumper-blade',shelf,roundRect(0,y,.361,.021,.007),
        -.067,-.004,.027);
    }
    const u=s*.119;
    turned(g,m.gTrim,'g63-side-duct-sensor',shelf,u,.69,
      [[.037,-.049],[.038,-.021],[.034,-.014],[.023,-.014],[.022,-.020]],{n:24});
    relief(g,m.gBlackPanel,'g63-duct-eye',shelf,oval(u,.69,.023,.026,22),-.043,-.016,.036);
  }
}

// Tubular mount, spare retainer, end closures, hinge and latch. The
// winged carbon face exposes the sidewall and the shoulder of the tire.
function tube(g,m,name,points,r,turn=.024){
  const route=panelJoint(points,turn,false);
  const o=mesh(g,new T.TubeGeometry(route,Math.max(18,points.length*7),r,10,false),m);
  o.name=name;
  return o;
}
export function portalCarrier(holder,spare,m,carbon,r){
  const black=m.gTrim,back=(u,v,d)=>[-u,v,-d];
  const outer=(u,v,d)=>back(u,v,.157+d);
  // The central saddle is bolted to the door below the window. It must
  // contact both skins even with the thick spare lifted away from them.
  relief(holder,black,'g63-squared-spare-foot',back,
    roundRect(0,-.125,.427,.386,.053),-.248,-.077,.075);
  const rib=(mat,name,radius,depth,thickness,n=72)=>{
    turned(spare,mat,name,back,0,0,[[radius+.004,depth-thickness],[radius+.004,depth],
      [radius,depth+.002],[radius-.004,depth],[radius-.004,depth-thickness]],{n});
  };
  rib(m.rubber,'g63-spare-sidewall-rib',.379,.117,.009);
  rib(m.rubber,'g63-spare-bead',.330,.119,.007);
  rib(black,'g63-spare-flange',.288,.115,.019);
  for(let i=0;i<64;i++){
    const a=i*2*Math.PI/64;
    const tread=(x,y,d)=>{
      const h=r-.011+d;
      const t=a+(x+.179*y)/r;
      return [h*Math.cos(t),h*Math.sin(t),-y];
    };
    for(const s of [-1,1]){
      const y=s*.051;
      relief(spare,m.tread,'g63-spare-block',tread,roundRect(0,y,.033,.094,.008,2),-.019,.0119,.088,true);
      const lip=(x,y,d)=>{
        const t=a+x/.429;
        const radius=.417+y;
        return [radius*Math.cos(t),radius*Math.sin(t),-.116+.502*y-d];
      };
      if(s===1)relief(spare,m.tread,'g63-spare-shoulder',lip,
        roundRect(0,.002,.027,.054,.006,2),-.017,.002,.108);
    }
  }
  // Turned carbon cap. The lower casting carries the raised 4 × 4² type.
  turned(holder,carbon,'g63-squared-carbon-disc',back,0,0,[
    [.269,.016],[.305,.089],[.313,.115],[.310,.119],[.296,.125],[.240,.156],[.224,.158]
  ],{n:84});
  relief(holder,carbon,'g63-squared-spare-carapace',outer,oval(0,0,.229,.229,72),-.039,.004,.026);
  relief(holder,carbon,'g63-squared-lower-carbon-spare-cover',outer,
    roundRect(0,-.078,.363,.135,.035),-.006,.005,.042);
  for(const s of [-1,1]){
    const ear=(u,v,d)=>outer(u+s*.208,v,d);
    relief(holder,carbon,'g63-squared-lock-ear',ear,roundRect(0,.002,.203,.243,.025),-.041,.006,.061);
    const run=[[s*.227,.110,-.123],[s*.363,.110,-.123],[s*.456,.104,-.104],
      [s*.475,.056,-.078],[s*.477,-.065,-.071],[s*.445,-.118,-.088],
      [s*.361,-.124,-.120],[s*.239,-.124,-.132]];
    tube(holder,black,'g63-squared-spare-loop',run,.0165,.044);
    if(s<0){
      relief(holder,m.gBlackPanel,'g63-spare-lock',ear,oval(-.048,.01,.014,.014,24),.001,.011,.073);
      line(holder,m.gSatin,[ear(-.052,.010,.012),ear(-.044,.010,.012)],.001);
    }else{
      for(const y of [-.084,-.054,.055,.087]){
        relief(holder,m.gGrille,'g63-spare-hinge-fastener',ear,oval(.089,y,.009,.009,12),.003,.012,.055);
      }
    }
  }
  tube(holder,black,'g63-squared-spare-arm',[[.455,.088,-.083],[.507,.059,-.043],
    [.512,-.095,.090],[.512,-.196,.199],[.512,-.329,.201]],.022,.037);
  relief(holder,black,'g63-carrier-hinge-anchor',back,roundRect(-.513,-.299,.066,.217,.022),
    -.233,-.173,.081);
  mercedesStar(holder,m.gSatin,black,(u,v,d)=>outer(u,v+.065,.012+.69*d),.053,'g63-spare-star');
  const script=(u,v,d)=>outer(u-.008,v-.083,.006+d);
  inscription(holder,m.gSatin,'g63-squared-visible-variant-badge',script,'4X4',.243,.072,
    {depth:.004,bevel:.001,slant:.218,gap:.16,border:m.gBlackPanel,line:.0023});
  inscription(holder,m.gSatin,'g63-squared-raised-exponent',(u,v,d)=>script(u+.158,v+.039,d),
    '2',.042,.038,{depth:.003,bevel:.0009,slant:.19,border:m.gBlackPanel,line:.0016});
}

// Through-drilled guards, including the inside wall of each bore. Orient
// map(U,V,D) with positive D facing outwards for either end of the car.
export function drilledGuard(g,mat,edge,name,map,outline,holes,depth,boreName=name+'-bore'){
  const punch=holes.map(([x,y,r])=>oval(x,y,r,r,24));
  const side=d=>(x,y)=>map(x,y,d);
  const front=side(0),back=side(-depth);
  mappedPolygon(g,mat,outline,front,punch,false,1).name=name;
  mappedPolygon(g,mat,outline,back,punch,true,1).name=name+'-back';
  const ring=(loop,fn)=>loop.map(([x,y])=>fn(x,y));
  loft(g,mat,name+'-box-section',[ring(outline,back),ring(outline,front)]);
  for(const [x,y,r] of holes){
    turned(g,edge,boreName,map,x,y,[[r,-.0001],[r-.003,-.003],[r-.003,-depth+.003],[r,-depth]],{n:24});
  }
}

export function portalGuard(g,m){
  const holes=[[0,0,.024]];
  for(const s of [-1,1]){
    for(let i=0;i<8;i++)holes.push([s*(.18+.067*i),0,.025]);
  }
  const map=(u,v,d)=>[-u,.501+v,-2.276-d];
  drilledGuard(g,m.gTrim,m.gGrille,'g63-squared-rear-underride-guard',
    map,roundRect(0,0,1.847,.102,.009),holes,.096);
  for(const s of [-1,1]){
    for(const v of [-.018,.018]){
      relief(g,m.gSatin,'g63-guard-bolt',map,oval(s*.132,v,.009,.009,6),-.005,.004,.079);
    }
    // The stays reach the crossmember. They are between the small pairs
    // of fasteners and stay outside all seventeen circular holes.
    tube(g,m.gTrim,'g63-guard-stay',[map(s*.132,0,-.065),map(s*.132,0,-.161),
      map(s*.248,.057,-.310),map(s*.369,.229,-.356)],.030,.046);
    const flap=(u,v,d)=>[s*.856-u,.412+v,-2.051-d+.091*v];
    const shape=roundRect(0,0,.316,.398,.025);
    relief(g,m.rubber,'g63-squared-splash-guard',flap,shape,-.024,.005,.026);
    for(let k=-11;k<=11;k++){
      const x=k*.012;
      line(g,m.gTrim,[flap(x,-.176,.005),flap(x,.166,.005)],.0023);
    }
    for(const x of [-.134,.134]){
      relief(g,m.gGrille,'g63-splash-rivet',flap,oval(x,-.167,.008,.008,14),.005,.009,.110);
    }
    box(g,m.gTrim,[s*.864,.621,-2.001],[.309,.077,.172],.011).name='g63-splash-mount';
  }
}

// Paired oval tips. The bends, inner rolled edge and dark bore remain
// visible below the steps as each suspension moves.
export function sideExhaust(g,m,s,y,z,x){
  const assemblyStart=g.children.length;
  const dark=m.gGrille;
  for(const sign of [-1,1]){
    const axial=z+sign*.065;
    const map=(u,v,d)=>[s*(x+d+.094*v),y+v,axial-s*u];
    const height=.030,width=.054;
    const rings=[[.911,-.199],[.965,-.168],[1,-.129],[1,-.009],
      [.993,-.003],[.960,0],[.911,.0004],[.871,-.002],[.857,-.009]];
    const roll=(mat,name,rings)=>loft(g,mat,name,
      rings.map(([scale,d])=>oval(0,0,width*scale,height*scale,40)
        .map(([u,v])=>map(u,v,d))));
    roll(m.chrome,'amg-functional-side-exhaust-tip',rings);
    roll(m.gTrim,'g63-oval-pipe-throat',[[.863,-.008],[.820,-.028],[.800,-.080]]);
    relief(g,m.gTrim,'g63-recessed-pipe',map,oval(0,0,.045,.025,32),-.109,-.079,.035);
    tube(g,dark,'g63-tailpipe-elbow',[map(0,0,-.174),map(0,0,-.301),
      [s*.611,y+.003,axial+.049],[s*.467,y+.024,axial+.197],
      [s*.379,y+.035,axial+.329]],.030,.067);
  }
  combustionParts(g,assemblyStart);
}

export function portalSteps(g,m,s){
  const step=(u,v,d)=>[s*(.909+d),v,-s*u];
  relief(g,m.gTrim,'g63-squared-lower-rocker',step,
    roundRect(0,.713,1.798,.115,.027),-.153,.011,.033);
  relief(g,m.gTrim,'g63-squared-step-core',step,roundRect(0,.682,1.861,.067,.023),-.056,.166,.026);
  relief(g,m.gSatin,'g63-squared-wide-stainless-step-'+s,step,
    roundRect(0,.672,1.829,.029,.009),.143,.169,.026);
  for(const z of [-.803,.056,.776]){
    tube(g,m.gTrim,'g63-step-mount',[[s*.602,.712,z],[s*.793,.654,z],[s*1.027,.654,z]],.018);
  }
  for(let i=0;i<8;i++){
    const x=s*(.921+i*.020);
    line(g,m.rubber,[[x,.716,-.86],[x,.716,.86]],.0044);
  }
  for(const sign of [-1,1]){
    const cap=(x,y,d)=>[s*.966+x,.694+y,sign*(.861+d+.228*y)];
    relief(g,m.gSatin,'g63-step-end',cap,roundRect(0,0,.219,.083,.018),-.026,.012,.079,sign<0);
  }
  sideExhaust(g,m,s,.598,-.652,1.068);
}

export function bumperCorners(g,m,s){
  for(const direction of [-1,1]){
    const front=direction>0,high=front?.997:.866;
    const end=(u,v)=>{
      const y=lerp(.682,high,v);
      const z0=portalAxleZ+.628-.442*(y-.614);
      const z=lerp(z0,front?2.136:2.175,u);
      const height=1-(1-v)**5;
      return [s*lerp(1.019,.939,u**.807)-s*.020*(1-height),y,direction*z];
    };
    surface(g,m.paint,18,12,end,s*direction>0).name='g63-squared-bumper-corner';
    for(const v of [0,1]){
      surface(g,m.paint,18,4,(u,w)=>{
        const p=end(u,v);p[0]=lerp(p[0],s*.870,w);p[1]+=(v?1:-1)*.006*Math.sin(w*Math.PI);return p;
      },s*direction*(2*v-1)>0).name='g63-squared-bumper-corner-return';
    }
  }
  const curtain=(x,y,d)=>[s*.899+x,.57+y,.831-d-.080*y];
  relief(g,m.rubber,'g63-squared-front-flap',curtain,roundRect(0,0,.228,.255,.013),-.013,.001,.049,true);
  line(g,m.gTrim,[curtain(-.077,-.103,.001),curtain(.077,-.103,.001)],.003);
}
