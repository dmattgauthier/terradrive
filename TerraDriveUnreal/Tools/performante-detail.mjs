// Exterior hardware for the V8 Performante. The mounting functions belong
// to urus-body.mjs, so each piece follows the same folds as the apertures.
import {T,lerp,smooth,surface,mappedPolygon,line,curve} from './body-surface.mjs';
import {urusScript} from './urus-script.mjs';
import {hood} from './urus-bonnet.mjs';
import {turned,relief,roundRect,oval,scaleLoop} from './formed-trim.mjs';
import {inscription,casting} from './casting.mjs';

// Shared ellipse for the door stamping, the carbon lip and both halves
// of the tub. The rear axle needs room for a 325-section tire and its
// small countersteer angle. The front tub is deeper at the footwell.
export const urusOpening={radius:.463,height:.514,rearSill:-1.056,frontSill:1.052};

export function extractor(g,materials,s,outline,inner){
  const {black,carbon,dark}=materials;
  const outer=outline.map(([x,z])=>hood(s*x,z,.0005));
  mappedPolygon(g,carbon,outline,(x,z)=>hood(s*x,z,.001),[inner],s>0,7).name='urus-bonnet-vent-lip';
  mappedPolygon(g,dark,inner,(x,z)=>hood(s*x,z,-.046),[],s>0,8).name='urus-bonnet-vent-floor';
  for(let j=0;j<inner.length;j++){
    const a=outline[j],b=outline[(j+1)%outline.length],c=inner[j],d=inner[(j+1)%inner.length];
    surface(g,carbon,9,5,(u,v)=>hood(s*lerp(lerp(a[0],b[0],u),lerp(c[0],d[0],u),v),
      lerp(lerp(a[1],b[1],u),lerp(c[1],d[1],u),v),lerp(.0005,-.046,v)),s<0)
      .name='urus-bonnet-vent-nested-return';
  }
  line(g,black,[...outer,outer[0]],.0013);
  const span=z=>{
    const xs=[];
    for(const [i,[ax,az]] of inner.entries()){
      const [bx,bz]=inner[(i+1)%inner.length];
      if((az<=z&&bz>z)||(bz<=z&&az>z))xs.push(lerp(ax,bx,(z-az)/(bz-az)));
    }
    if(xs.length!==2)throw new Error('Hood section outside extractor '+z);
    return [Math.min(...xs),Math.max(...xs)];
  };
  const section=(u,z,d)=>{
    const [a,b]=span(z);
    return hood(s*lerp(a,b,u),z,d);
  };
  // Between the inner fillet and the much wider outboard carbon spar
  // are five open diagonal mouths. The rear-most one tapers to a point.
  const low=1.031,high=1.868;
  for(const [from,to,outboard] of [[-.015,.109,false],[.736,1.015,true]]){
    surface(g,carbon,7,56,(u,v)=>{
      const rise=outboard?.005*Math.sin(u*Math.PI):.0015*Math.sin(u*Math.PI);
      return section(lerp(from,to,u),lerp(low,high,v),-.002+rise);
    },s>0).name='urus-bonnet-vent-spar';
    surface(g,carbon,4,56,(u,v)=>section(outboard?from:to,lerp(low,high,v),-.002-.039*u),
      outboard?s<0:s>0).name='urus-bonnet-vent-spar-return';
  }
  const slot=(i,u)=>1.115+.155*i+(.5-u)*.062;
  const slotEnd=(i,u)=>slot(i,u)+(i?.041:.005+.040*u);
  for(let j=-1;j<5;j++){
    const point=(u,v)=>{
      const z0=j<0?low:slotEnd(j,u),z1=j===4?high:slot(j+1,u);
      const d=j===4?-.010+.008*v:j<0?-.003-.011*v:
        -.025+.021*v+.003*Math.sin(v*Math.PI)+.016*(1-v)*(2*u-1)**6;
      return section(lerp(.107,.738,u),lerp(z0,z1,v),d);
    };
    surface(g,carbon,12,9,point,s>0)
      .name=j===4||j<0?'urus-bonnet-vent-end-cap':'urus-bonnet-vent-recessed-louver';
    for(const v of [0,1])surface(g,carbon,12,1,(u,h)=>{
      const p=point(u,v);p[1]-=.003*h;return p;
    },(s>0)===(v===1)).name='urus-bonnet-vent-trailing-edge';
  }
}

export function shield(g,base,map,width){
  const gold=new T.MeshStandardMaterial({color:'#bc9350',metalness:.82,roughness:.31});
  const loop=[[-.49,.36],[-.44,.398],[-.24,.430],[0,.442],[.24,.430],[.44,.398],[.49,.36],
    [.47,.057],[.42,-.100],[.33,-.242],[.18,-.387],[0,-.482],[-.18,-.387],
    [-.33,-.242],[-.42,-.100],[-.47,.057]].reverse();
  const badge=(u,v,d)=>map(u*width,v*width,d*width);
  relief(g,gold,'sant-agata-bevel',badge,loop,-.012,.042,.035);
  relief(g,base,'sant-agata-enamel',badge,scaleLoop(loop,0,0,.913),.037,.052,.033);
  // Sculpt the little charging silhouette and a separate curved tail.
  const bull=[[-.306,.032],[-.25,.111],[-.119,.067],[.024,.099],[.112,.070],[.210,.066],
    [.297,.038],[.324,.109],[.355,.088],[.338,-.004],[.256,-.049],[.289,-.122],
    [.213,-.156],[.124,-.107],[.091,-.166],[.186,-.250],[.143,-.282],
    [-.008,-.177],[-.046,-.074],[-.158,-.053],[-.198,-.121],[-.298,-.178],
    [-.341,-.148],[-.243,-.078],[-.240,-.019]];
  casting(g,gold,'relief-bull',badge,bull,[],.006,.004,.052);
  curve(g,gold,[[-.223,.063],[-.330,.137],[-.361,.073],[-.345,.008]].map(([u,v])=>badge(u,v,.057)),.017*width);
  inscription(g,gold,'hood-crest-script',(u,v,d)=>badge(u,v+.254-.344*u*u,d+.052),
    'LAMBORGHINI',.706,.074,{gap:.18,depth:.009,bevel:.0014});
}

export function performanteFlanks(g,m,s,skin,pullY,pulls,grip,rocker,round){
  const {carbon,black,grille,rubber,chrome,red,lens}=m;
  const at=(z,y,d=0)=>skin(s,z,y,d);
  const overlay=(name,material,points,d)=>
    mappedPolygon(g,material,points,(a,b)=>at(a,b,d),[],s>0,12).name=name;
  // The shut line around the fuel flap follows the quarter panel and
  // tips forward at the rocker end. It belongs on the right only.
  if(s<0){
    const rim=round([[-1.484,1.218],[-1.752,1.224],[-1.810,1.191],
      [-1.780,1.082],[-1.533,1.081],[-1.497,1.122]],.040,6);
    mappedPolygon(g,rubber,rim,(z,y)=>at(z,y,.0018),[scaleLoop(rim,-1.643,1.153,.973,.956)],false,9)
      .name='urus-tank-door-seal';
  }
  for(const z of pulls){
    const y=pullY(z);
    const dish=round([[z-.122,y+.019],[z-.116,y-.008],[z-.080,y-.011],
      [z+.081,y-.029],[z+.121,y-.026],[z+.114,y+.006],[z-.089,y+.026]],.008,4);
    mappedPolygon(g,black,dish,(a,b)=>at(a,b,.002),[scaleLoop(dish,z,y,.94,.83)],s>0,10)
      .name='urus-black-handle-frame';
    for(const e of [-1,1]){
      const pin=(u,v,d)=>at(z+e*.099+u,y-.089*(e*.099+u)+v,d);
      relief(g,black,'urus-handle-pin',pin,oval(0,0,.010,.008,18),-.003,grip(z,e*.099,0));
    }
    line(g,grille,Array.from({length:12},(_,i)=>{
      const dz=(i/11-.5)*.153;
      const dy=.010-.089*dz;
      return at(z+dz,y+dy,grip(z,dz,.010,.0073));
    }),.0011);
  }
  // Three air-guide blades meet the little tricolour plaque.
  for(let i=0;i<3;i++){
    const z=.955+i*.037;
    overlay('urus-extractor-strake',black,
      [[z,1.057-.010*i],[z+.014,1.021-.010*i],[z+.025,1.017-.010*i],[z+.013,1.054-.010*i]],.008);
  }
  // Black edge trim and a silver script just ahead of the back wheel.
  surface(g,black,66,4,(u,v)=>{
    const p=rocker(u,.21+.105*v);p[0]+=s*(.0014+.002*Math.sin(v*Math.PI));return p;
  },s>0).name='urus-lower-rocker-blade';
  const sill=(u,v,d)=>{
    const z=-.738-s*u,y=.399+v-.026*(z+.738);
    const alpha=(z-urusOpening.rearSill)/(urusOpening.frontSill-urusOpening.rearSill);
    const low=rocker(alpha,0)[1],high=rocker(alpha,1)[1];
    const p=rocker(alpha,(y-low)/(high-low));
    p[0]+=s*(d+.001);return p;
  };
  inscription(g,chrome,'urus-performante-sill',sill,'PERFORMANTE',.233,.015,
    {slant:.29,gap:.087,depth:.00073,bevel:.00015});
  // Bronze-red smoked tip of the taillamp rolls onto the side. Its upper
  // crease sweeps forward into the swollen haunch over the fuel flap.
  const tip=[[-2.475,1.125],[-2.156,1.153],[-2.041,1.145],
    [-2.221,1.068],[-2.480,1.003]];
  overlay('urus-quarter-lamp-pocket',black,tip,.0037);
  overlay('urus-return-reflector',m.ruby,scaleLoop(tip,-2.28,1.094,.94),.0056);
  overlay('urus-return-y-arm',red,
    [[-2.470,1.111],[-2.228,1.125],[-2.303,1.106],[-2.471,1.093]],.0085);
  overlay('urus-return-lens',lens,tip,.012);
  // The dark corner duct terminates at the black arch molding.
  const duct=round([[-1.824,.886],[-1.953,.906],[-2.131,.846],
    [-2.351,.669],[-2.236,.673],[-2.074,.807]],.011,4);
  overlay('urus-rear-quarter-air-curtain',carbon,duct,.0035);
  overlay('urus-quarter-duct-mouth',m.dark,scaleLoop(duct,-2.091,.809,.84,.85),.006);
  overlay('urus-quarter-duct-lip',black,[[-1.893,.893],[-1.959,.899],[-2.127,.842],
    [-2.251,.752],[-2.098,.837]],.010);
  curve(g,rubber,[[-1.981,.695],[-2.09,.681],[-2.34,.663],[-2.478,.659]]
    .map(([z,y])=>at(z,y,.0018)),.0017);
}

export function mirrorBand(g,m,s,loop){
  // Running strip on the swept leading side of the cap. Using the same
  // perimeter and radius as the cap keeps the inner tip on the base.
  // The band follows a horizontal section through the actual mirror at
  // its upper and lower elevations.
  const lineAt=(t,q,d)=>{
    const {x,y}=loop.getPoint(t);
    return [s*(.988+x*Math.cos(q)+Math.sign(x)*d*Math.cos(q)),
      1.222+y*Math.cos(q),.465+(.215+d)*Math.sin(q)];
  };
  const stripe=(name,material,d,y0,y1)=>surface(g,material,20,4,(u,v)=>
    lineAt(lerp(y0,y1,v),.392+1.101*u,d),s<0).name=name;
  stripe('urus-mirror-trim',m.black,.001,.556,.626);
  stripe('urus-mirror-repeater',m.chrome,.002,.576,.605);
  stripe('urus-mirror-clear-strip',m.lens,.003,.568,.613);
}

export function rearHardware(g,m,tail,diffuser){
  const {grille,black,carbon,ruby,dark}=m;
  // Small angled script, swept across the curved center panel. Trace
  // each joined pen stroke separately so there is air in the counters.
  const map=points=>points.map(([x,y])=>tail(.25-.548*x,1.066+.048*y,.0064));
  urusScript(points=>{
    curve(g,m.chrome,map(points),.0017).name='urus-chrome-script-stroke';
  },points=>line(g,m.chrome,map(points),.0022));
  // Molded horizontal guides sit over nested black masks and above a
  // separate fluted reverse cell. Keep all pieces behind the outer lens.
  for(const s of [-1,1]){
    const panel=(x,y,d)=>tail(s*x,y,d);
    const mask=[[.338,1.083],[.427,1.116],[.851,1.123],[.889,1.084],[.854,1.033],[.380,1.058]];
    mappedPolygon(g,ruby,mask,(x,y)=>panel(x,y,.0116),[],s>0,6).name='urus-taillight-reflector';
    mappedPolygon(g,black,scaleLoop(mask,.63,1.083,.957,.84),(x,y)=>panel(x,y,.0101),[],s>0,6)
      .name='urus-taillight-mask';
    for(let i=0;i<14;i++){
      const x=.493+i*.019;
      surface(g,grille,1,2,(u,v)=>panel(x+u*.003,1.059+v*.009,.008),s>0).name='urus-taillight-ribs';
    }
    const guide=(name,path)=>mappedPolygon(g,m.red,path,(x,y)=>panel(x,y,.003),[],s>0,7).name=name;
    guide('urus-horizontal-led',[[.386,1.082],[.399,1.094],[.784,1.095],[.806,1.084],
      [.787,1.071],[.401,1.069]]);
    guide('urus-upper-led',[[.736,1.086],[.856,1.115],[.879,1.102],[.791,1.075]]);
    guide('urus-lower-led',[[.754,1.086],[.790,1.089],[.875,1.056],[.855,1.042],[.839,1.044]]);
    for(let j=0;j<9;j++){
      surface(g,m.reverse,2,2,(u,v)=>panel(.690+.0091*(j+u),1.049+.008*v,
        .005-.0012*Math.sin(u*Math.PI)),s>0).name='urus-reverse-flute';
    }
    // Layer the two planes of the lower extractor and the swept exhaust
    // cheeks around the true throat, leaving the bore unobstructed.
    const points=[[.487,.532],[.563,.544],[.767,.543],[.913,.561],[.934,.528],
      [.919,.461],[.681,.431],[.617,.494],[.536,.487]];
    mappedPolygon(g,carbon,points,(x,y)=>diffuser(s*x,y,-.009),[],s>0,9)
      .name='urus-aero-shoulder';
    const lens=[[.569,.531],[.738,.539],[.914,.556],[.907,.521],[.725,.499],[.617,.497]];
    mappedPolygon(g,m.rubber,lens,(x,y)=>diffuser(s*x,y,-.014),[],s>0,9);
    mappedPolygon(g,m.passiveReflector,scaleLoop(lens,.763,.525,.95,.77),
      (x,y)=>diffuser(s*x,y,-.018),[],s>0,9).name='urus-bumper-reflector';
    const flange=(x,y,d)=>diffuser(-x,y,-.010-d);
    turned(g,m.rubber,'urus-rear-park-bezel',flange,-s*.818,.465,[[.011,-.003],[.011,.002],[.008,.004]],{n:18});
    relief(g,m.rubber,'urus-rear-park-head',flange,oval(-s*.818,.465,.008,.008,16),-.001,.003);
    const port=(x,y,d)=>diffuser(-x,y,-.038-d);
    relief(g,m.rubber,'urus-service-plug',port,roundRect(-s*.542,.361,.068,.040,.004),-.013,-.002,.12);
    const lower=[[.576,.432],[.679,.467],[.925,.483],[.888,.405],[.805,.433],[.695,.415],[.651,.386]];
    mappedPolygon(g,black,lower,(x,y)=>diffuser(s*x,y,-.006),[],s>0,8).name='urus-rear-vent-return';
  }
  // Keep the body-colour strip below the gate. The glossy opening beneath
  // it carries three narrow vertical dividers and a rolled carbon ledge.
  const duct=[[-.561,.529],[-.463,.606],[.463,.606],[.561,.529]];
  const surround=(x,y,d)=>diffuser(-x,y,-.006-d);
  mappedPolygon(g,black,duct,(x,y)=>surround(x,y,.002),[],false,11).name='urus-diffuser-brow';
  mappedPolygon(g,dark,scaleLoop(duct,0,.56,.935,.78),(x,y)=>surround(x,y,.007),[],false,14)
    .name='urus-rear-slot-shadow';
  for(const x of [-.301,0,.301]){
    relief(g,black,'urus-valance-divider',surround,[[x-.013,.534],[x+.013,.534],[x+.005,.601],[x-.005,.601]],
      .004,.026,.11);
  }
  surface(g,carbon,74,6,(u,v)=>diffuser(1.137*(u-.5),.532-.018*v,-.015-.018*Math.sin(v*Math.PI)))
    .name='urus-rear-valance-fold';
  // Two-part recess at the liftgate release, with its rear-facing camera.
  const latch=(u,v,d)=>tail(-u,.883+v,-.001-d);
  relief(g,black,'urus-liftgate-button',latch,roundRect(.0,0,.064,.022,.006),-.002,.011,.085);
  turned(g,dark,'urus-park-camera',latch,0,0,[[.017,.009],[.016,.013],[.012,.015],[.010,.014]]);
  relief(g,m.lens,'urus-park-glass',latch,oval(0,0,.010),.012,.016,.25);
}

export function performanteInlets(g,m,face){
  const {grille,black,carbon,dark,chrome}=m;
  // Raised leading facets on the pressed rails. Their lower faces turn
  // back into the duct. Keep the mesh behind the fins, never on the skin.
  for(const y0 of [.777,.695,.608]){
    const edge=(x,v,d)=>{
      const y=y0+.058*smooth(Math.abs(x),.50,.94);
      return face(x,y+v,d);
    };
    surface(g,carbon,96,5,(u,v)=>edge(1.828*(u-.5),-.007-.007*v,-.029-.035*v),true)
      .name='urus-fin-bottom';
    surface(g,grille,96,3,(u,v)=>edge(1.824*(u-.5),.004+.003*v,-.026+.003*Math.sin(v*Math.PI)))
      .name='urus-fin-light-edge';
  }
  for(const s of [-1,1]){
    const at=(x,y,d)=>face(x*s,y,d);
    for(const [name,x0,x1,y0,y1] of [
      ['shoulder',.526,.729,.560,.816],['outer',.807,.910,.473,.817]
    ]){
      // Black angular returns around the two outboard heat exchangers.
      surface(g,black,21,5,(u,v)=>at(lerp(x0,x1,u)+v*.017,lerp(y0,y1,u),
        -.065+.011*Math.sin(v*Math.PI)),s>0).name='urus-air-duct-'+name;
    }
    const strake=[[.496,.421],[.553,.425],[.699,.312],[.833,.318],
      [.910,.352],[.863,.292],[.703,.276],[.625,.313]];
    mappedPolygon(g,black,strake,(x,y)=>at(x,y,.012),[],s<0,8)
      .name='urus-lower-inlet-lip';
    const sensor=(u,v,d)=>at(.417+u*s,.477+v,-.004+d);
    turned(g,grille,'urus-front-park-ring',sensor,0,0,[[.013,0],[.011,.006],[.010,.0065],[.009,.005]],{n:24});
    relief(g,black,'urus-front-park-sensor',sensor,oval(0,0,.0095,.0095,24),.002,.005);
  }
  const camera=(u,v,d)=>face(u,v+.796,d-.015);
  relief(g,black,'urus-camera-pedestal',camera,
    [[-.083,0],[-.056,-.041],[.056,-.041],[.083,0],[.054,.037],[-.054,.037]],-.106,-.001,.064);
  turned(g,grille,'urus-camera-barrel',camera,0,0,[[.031,-.006],[.029,.007],[.025,.010],[.018,.010],[.016,.006]]);
  relief(g,dark,'urus-camera-back',camera,oval(0,0,.019),-.004,.003);
  relief(g,m.lens,'urus-camera-coating',camera,oval(0,0,.016),.004,.011,.25);
  for(const x of [-.332,.332]){
    relief(g,dark,'urus-inlet-beam-mount',face,roundRect(x,.477,.112,.094,.012),-.120,-.002);
  }
  const bridge=(u,v,d)=>face(u,.678+v,d-.049);
  relief(g,black,'urus-front-sensor-bridge',bridge,roundRect(0,0,.146,.062,.019),-.028,.010);
  for(const x of [-.040,.040]){
    turned(g,chrome,'urus-bridge-bevel',bridge,x,0,[[.017,.007],[.016,.012],[.015,.012],[.014,.010]],{n:24});
    relief(g,black,'urus-bridge-plug',bridge,oval(x,0,.014,.014,20),.007,.012);
  }
}

export function closeDeck(g,m,tail,sidePoint,belt,deck){
  for(const s of [-1,1]){
    // The swept deck and D-pillar intersect in two different planes. Close
    // the wedge with the actual edge of each sheet instead of a chord.
    surface(g,m.paint,22,9,(u,v)=>{
      const z=lerp(-2.48,-2.20,u),a=deck((s+1)*.5,u),b=sidePoint(s,z,belt(z));
      return a.map((q,k)=>lerp(q,b[k],v)+(k===1?.0028*Math.sin(v*Math.PI)*u:0));
    },s<0).name='urus-deck-quarter-closure';
    const joint=(u,v,d)=>{
      const y=lerp(1.023,1.126,v);
      const x=.856+.023*Math.sin(Math.PI*v);
      const a=tail(s*x,y,-d*.30),b=sidePoint(s,-2.472,y,.003+d);
      const bend=.005*Math.sin(Math.PI*u);
      return [lerp(a[0],b[0],u)+s*bend,y,lerp(a[2],b[2],u)-bend-d*.75];
    };
    // A narrow dark break runs through the lens where the hatch opens.
    for(const [material,name,d] of [[m.black,'seal',.002],[m.ruby,'ruby',.004],[m.lens,'glass',.007]])
      surface(g,material,14,20,(u,v)=>joint(u,v,d),s>0).name='urus-rear-corner-'+name;
    surface(g,m.black,3,20,(u,v)=>joint(.30+.079*u,v,.0075),s>0)
      .name='urus-tailgate-lens-joint';
  }
}

export function performanteFloor(g,m,wy,rocker=null,s=0,splitter=null,rearLip=null){
  if(rocker){
    // Earth-facing closing strip from the side skirt to the tray.
    surface(g,m.rubber,67,8,(u,v)=>{
      const p=rocker(u,.008);
      return [lerp(p[0],s*.649,v),lerp(p[1],.194,v)-.019*Math.sin(Math.PI*v),p[2]];
    },s<0).name='urus-sill-return';
    for(const axle of [-1.503,1.503]){
      const innerX=axle>0?.402:.610;
      const arc=(u,r)=>[s*innerX,wy+(urusOpening.height+r)*Math.sin(u),axle+(urusOpening.radius+r)*Math.cos(u)];
      surface(g,m.rubber,64,7,(u,v)=>{
        const t=lerp(-.29,Math.PI+.29,u),p=arc(t,.001);
        p[0]=s*lerp(innerX,.762,v);p[1]+=.006*Math.sin(v*Math.PI);
        return p;
      },s<0).name='urus-inner-wheelhouse';
      // A small inboard hub opening remains for moving suspension parts.
      const inner=Array.from({length:50},(_,j)=>arc(lerp(-.29,Math.PI+.29,j/49),.002));
      const well=inner.map(p=>[p[2],p[1]]);
      well.push([axle-.232,.254],[axle-.214,.527],[axle-.149,.613],
        [axle+.149,.613],[axle+.215,.527],[axle+.230,.254]);
      mappedPolygon(g,m.rubber,well,(z,y)=>[s*innerX,y,z],[],s>0,3)
        .name='urus-wheelhouse-splash-shield';
    }
    return;
  }
  // Close the central floor and the bays ahead of the engine tray and
  // behind the axle. The runtime running gear remains free in the tunnel.
  const underside=(u,v)=>{
    const z=lerp(-2.435,2.260,v);
    const flank=smooth(Math.abs(z),.951,1.092)*(1-smooth(Math.abs(z),1.947,2.088));
    const x=(2*u-1)*(.694-(z>0?.284:.10)*flank+.032*smooth(Math.abs(z),2.06,2.30));
    const ribs=.005*(1+Math.cos(x*44))*smooth(Math.abs(x),.30,.38);
    const y=.187+ribs+.069*(1-smooth(Math.abs(x),.113,.215))*(1-smooth(z,1.88,2.25))
      +.041*smooth(z,1.88,2.38)+.109*(1-smooth(z,-2.47,-1.92));
    // Expand behind the wheels to meet the formed diffuser. Keep the
    // underside below the bores. The old vertical return bisected both
    // inboard openings and projected through the bumper at the corners.
    if(z< -2.06){
      const past=(-2.06-z)/.375,p=rearLip(u);
      return [lerp(x,p[0],past*past),lerp(y,p[1]-.030,past*past),
        lerp(-2.06,p[2]+.048,past)];
    }
    return [x,y,z];
  };
  surface(g,m.rubber,68,72,underside).name='urus-drawn-undertray';
  // Pressed service covers and raised fasteners follow the tunnel. Leave
  // the driveshaft, transmission and the conversion-specific hardware to UE.
  const floor=(x,z,d)=>{
    const u=.5+.5*x/.694;
    const p=underside(u,(z+2.435)/4.695);
    return [p[0],p[1]-d,p[2]];
  };
  for(const side of [-1,1]){
    for(const z of [-.843,-.130,.756]){
      const center=.327*side,length=z>0?.9:.662;
      relief(g,m.black,'urus-service-cover',floor,roundRect(center,z,.211,length,.024),-.006,.004,.079);
      for(const s of [-1,1])for(const end of [-1,1])
        relief(g,m.grille,'urus-cover-fastener',floor,oval(center+s*.081,z+end*(length*.5-.025),.008,.008,6),.002,.007,.15);
    }
  }
  for(const end of [0,1])surface(g,m.rubber,68,4,(u,v)=>{
    const p=underside(u,end);
    if(end){
      // The front return meets the back of the bowed splitter. A straight
      // upturn crosses the central cooling duct and protrudes at the corners.
      const q=splitter(.5+.5*p[0]/.974,1);
      return p.map((a,k)=>lerp(a,q[k],v));
    }
    const q=rearLip(u);
    return p.map((a,k)=>lerp(a,q[k],v));
  },end===0).name='urus-tray-end-return';
  for(const u of [0,1])surface(g,m.rubber,72,5,(v,h)=>{
    const p=underside(u,v);p[1]+=h*lerp(.003,.109,smooth(v,0,.088));return p;
  },u===1);
}
