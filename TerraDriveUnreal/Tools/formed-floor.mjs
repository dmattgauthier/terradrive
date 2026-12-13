// Native floor pressings. Stations measure from the center of the wheelbase.
// Chassis rails, shafts, fuel delivery, motors and the suspension are attached
// by the game so they can follow the selected driveline and live axles.
import {combustionParts} from './combustion-parts.mjs';
import {T,surface,station,lerp,box,mappedPolygon,cylinder,rod,finishMaterial,mesh} from './reference-vehicle-kit.mjs';
import {roundRect,loft,oval,turned,relief} from './formed-trim.mjs';

export function floorPressing(g,m,name,rows,thickness,beads=0){
  // Sample every station, including breaks between a sill and the inner
  // wheelhouse. A long flat chord across a tapered cut would hit a tire.
  const samples=rows.slice(1).flatMap(([z],i)=>{
    const first=rows[i][0],count=Math.max(4,Math.ceil((z-first)/.063));
    return Array.from({length:count},(_,j)=>lerp(first,z,j/count));
  });
  samples.push(rows.at(-1)[0]);
  const point=(u,v,t)=>{
    const z=samples[Math.round(v*(samples.length-1))],w=station(rows,z,1);
    const y=station(rows,z,2);
    const rib=.006*Math.sin(Math.PI*v)**.48*Math.sin(Math.PI*u*beads)**6;
    return [w*(2*u-1),y+thickness*(t-.5)-rib,z];
  };
  const n=Math.max(4,beads*9),length=samples.length-1;
  for(const t of [0,1]){
    surface(g,m,n,length,(u,v)=>point(u,v,t),!!t).name=name+(t?'-top':'-bottom');
    surface(g,m,1,length,(i,v)=>point(t,v,i),!t).name=name+'-sill';
    surface(g,m,n,1,(u,i)=>point(u,t,i),!t).name=name+'-end';
  }
}

function bentPipe(g,m,name,stations,radius){
  const path=new T.CatmullRomCurve3(stations.map(p=>new T.Vector3(...p)),false,'centripetal');
  return mesh(g,new T.TubeGeometry(path,8*(stations.length-1),radius,18,false),m).name=name;
}

// Behind the live rear axle. The tail of the JL has a tucked slash cut.
// The Ford uses an offset case and one rolled, rear-facing neck.
export function trailSilencer(g,m,bronco){
  const steel=finishMaterial(bronco?'#a5a5a0':'#8d8373','satinMetal',.46,.68);
  const rY=bronco?.089:.080,rZ=bronco?.135:.129;
  const centerY=bronco?.412:.411,centerZ=bronco?-2.004:-2.008;
  const start=bronco?-.358:-.379,end=bronco?.456:.386;
  const section=oval(0,0,rZ,rY,48);
  const side=(z,y,x)=>[x,centerY+y,centerZ-z];
  const edge=(x,s)=>[[x-.011*s,.89],[x-.011*s,.97],[x-.008*s,1.017],
    [x-.003*s,1.026],[x,1.012],[x,1],[x+.008*s,.995]];
  const rings=[...edge(start,1),...edge(end,-1).reverse()];
  loft(g,steel,'trail-seamed-rear-silencer',rings.map(([x,k])=>section.map(([z,y])=>side(z*k,y*k,x))));
  for(const [x,s] of [[start,1],[end,-1]]){
    relief(g,steel,'trail-can-end',(u,v,d)=>side(-s*u,v,x-d*s),section,-.009,.008,.083);
    const lug=x+.068*s;
    rod(g,m.satinMetal,[lug,centerY+.041,centerZ],[lug,centerY+.129,centerZ+.017],.011,12);
    box(g,m.black,[lug,centerY+.116,centerZ+.017],[.067,.040,.039],.010);
    rod(g,m.satinMetal,[lug,centerY+.116,centerZ+.012],[lug,.551,centerZ+.081],.007,8);
  }
  // Continuous rolled lap seam across the back plate and the upper shield.
  rod(g,steel,[start,centerY+.022,centerZ-rZ],[end,centerY+.022,centerZ-rZ],.0028,8);
  const holder=[.319,.508,centerZ+.241];
  bentPipe(g,steel,'trail-rear-inlet',[holder,[.411,.457,centerZ+.216],
    [end+.064,centerY,centerZ+.110],[end+.053,centerY,centerZ+.039],[end-.007,centerY,centerZ+.018]],.031);
  const dx=bronco?-.579:-.532;
  bentPipe(g,steel,'trail-exit-elbow',[[start+.006,centerY,centerZ-.012],
    [start-.075,centerY,centerZ-.026],[dx+.026,centerY-.004,centerZ-.055],[dx,centerY-.013,centerZ-.117]],.032);
  const tip=(u,v,d)=>{
    const t=(d+.075)/.075;
    return [dx-u,centerY-.012-.018*t+v,centerZ-.191-d-(bronco?0:v*.46*t)];
  };
  turned(g,steel,'trail-stainless-tailpipe',tip,0,0,[
    [.032,-.082],[.032,-.037],[.032,-.011],[.033,-.004],[.032,.0005],[.030,0],[.029,-.003],[.029,-.011]
  ],{n:40});
  turned(g,m.grille,'trail-soot-lining',tip,0,0,[[.029,-.010],[.029,-.043],[.028,-.065]],{n:40});
  relief(g,m.grille,'trail-dark-bore',tip,oval(0,0,.029),-.069,-.062,.03);
}

export function trailFloor(view,bronco){
  const {body:g,materials:m,spec}=view;
  const f=spec.wheelbase*.5,r=-f;
  floorPressing(g,m.black,'trail-belly',[
    [-2.047,.559,.524],[r-.326,.573,.611],[r+.110,.576,.670],
    [r+.454,.586,.566],[r+.546,.763,.519],[.723,.763,.512],
    [f-.543,.542,.511],[f-.460,.359,.545],[f+.430,.354,.583]
  ],.036,11);
  const shield=finishMaterial('#696b69','satinMetal',.58,.55);
  floorPressing(g,shield,'silencer-heat-shield',[
    [-2.117,.442,.515],[-2.016,.488,.510],[-1.843,.499,.526],[-1.774,.351,.564]
  ],.004,18);
  // Radiused return at both edges, with pairs of recessed strap fixings.
  for(const s of [-1,1]){
    const x=s*(bronco?.706:.684);
    box(g,m.dark,[x,.475,-.064],[.089,.081,1.657],.017);
    for(const z of [-.674,-.123,.548]){
      box(g,m.dark,[s*.571,.457,z],[.257,.052,.082],.008);
      cylinder(g,m.satinMetal,[x,.432,z],.015,.012,'y',6);
    }
  }
  floorPressing(g,m.dark,'trail-center-guard',[
    [-.476,.352,.339],[-.369,.378,.324],[.195,.369,.324],[.311,.307,.357]
  ],.022,6);
  const assemblyStart=g.children.length;
  trailSilencer(g,m,bronco);
  combustionParts(g,assemblyStart);
  view.root.userData.visualModel.drivenAxles={front:true,rear:true};
  view.root.userData.visualModel.underbody='four-wheel-drive ladder frame';
}

export function sportFloor(view){
  const {body:g,materials:m,spec}=view;
  const f=spec.wheelbase*.5,r=-f;
  // Stamped unibody. The sill channels run to the toe boards. Alongside
  // the tires the floor follows the inner wall of the molded wheel tubs.
  floorPressing(g,m.black,'sport-undertray',[
    [-2.193,.635,.294],[-1.804,.631,.303],[r-.385,.577,.294],
    [r+.359,.578,.268],[r+.447,.720,.232],[-.715,.743,.227],
    [.706,.743,.229],[f-.441,.709,.239],[f-.352,.415,.253],
    [f+.379,.408,.264],[f+.435,.652,.281],[2.054,.683,.275]
  ],.018,13);
  for(const side of [-1,1]){
    box(g,m.dark,[side*.718,.240,-.025],[.094,.066,1.77],.019);
    for(const z of [-.765,-.324,.328,.746]){
      box(g,m.dark,[side*.448,.213,z],[.543,.028,.097],.013);
      cylinder(g,m.satinMetal,[side*.699,.192,z],.011,.014,'y',6);
    }
  }
  floorPressing(g,m.dark,'sport-front-belly-pan',[
    [.857,.407,.217],[1.044,.393,.194],[1.438,.376,.193],
    [1.683,.376,.207],[1.765,.455,.225],[1.883,.537,.252]
  ],.010,8);
  // The right-hand oval silencer and rolled outlet share a centerline.
  // The last bend meets the finisher after the rear corner forming pass.
  const assemblyStart=g.children.length;
  const steel=finishMaterial('#928977','satinMetal',.52,.66);
  const face=(u,v,d)=>[-.533-u,.265+v,-1.932-d];
  turned(g,steel,'sport-silencer',face,0,0,[
    [.040,-.169],[.119,-.168],[.127,-.161],[.127,-.156],[.122,-.153],
    [.122,.135],[.128,.138],[.128,.145],[.122,.153],[.036,.154]
  ],{n:54,aspect:.547});
  for(const h of [-.112,.091])turned(g,m.satinMetal,'sport-strap',face,0,0,
    [[.120,h-.013],[.124,h-.012],[.125,h+.012],[.120,h+.013]],{n:54,aspect:.547});
  bentPipe(g,steel,'sport-silencer-inlet',[[.264,.273,-1.624],[.205,.277,-1.732],
    [-.253,.278,-1.826],[-.499,.268,-1.744],[-.533,.265,-1.798]],.029);
  bentPipe(g,steel,'sport-tip-inlet',[[-.533,.265,-2.077],[-.566,.276,-2.106],
    [-.592,.281,-2.146],[-.595,.288,-2.199]],.033);
  combustionParts(g,assemblyStart);
  floorPressing(g,m.satinMetal,'sport-insulator',[
    [-2.141,.638,.360],[-2.004,.679,.360],[-1.818,.679,.358],[-1.74,.581,.349]
  ],.005,19);
  view.root.userData.visualModel.drivenAxles={front:true,rear:false};
  view.root.userData.visualModel.underbody='transverse front-drive unibody';
}

// W906 R65. The stowed wheel lies across the aft frame, steel dish
// down, without the hub cap or six road fasteners. The two slings turn
// up to pivots at the front and hooks inside the rear crossmember.
function spareCarrier(g,m,spec){
  const r=spec.tireRadius,w=spec.tireWidth;
  const y=.405,z=-2.512;
  const bottom=(u,v,d)=>[u,y-d,z+v];
  const shell=[[.201,-.100],[.250,-.114],[.311,-.126],[.350,-.127],
    [.367,-.119],[.380,-.093],[r,-.071],[r,-.061],[r-.008,-.058],[r-.008,-.052],
    [r,-.049],[r,-.005],[r-.008,-.003],[r-.008,.003],[r,.005],
    [r,.049],[r-.008,.052],[r-.008,.058],[r,.061],[r,.071],[.380,.093],
    [.367,.119],[.352,.126],[.344,.127],[.336,.126],[.331,.128],
    [.329,.126],[.307,.125],[.257,.116],[.251,.117],[.249,.115],[.201,.100]];
  turned(g,m.rubber,'w906-spare-casing',bottom,0,0,shell,{n:72});
  // Separate raised shoulder blocks allow the two sidewall returns to
  // roll into the end of the groove beneath the rear sill.
  for(const s of [-1,1])for(let i=0;i<66;i++){
    const a=Math.PI*(i*2+s*.31)/66;
    const cleat=box(g,m.tread,[.379*Math.sin(a),y+s*w*.354,z+.379*Math.cos(a)],[.029,.044,.012]);
    cleat.rotation.set(s*.25,a,s*.096,'YXZ');
  }
  turned(g,m.satinMetal,'w906-spare-barrel',bottom,0,0,
    [[.205,-.107],[.209,-.100],[.201,-.091],[.189,-.028],[.181,0],[.189,.029],
      [.191,.091],[.200,.094],[.206,.103],[.205,.108],[.197,.111],[.187,.106],
      [.181,.068],[.172,.052],[.156,.054]],{n:72});
  const holes=[oval(0,0,.043,.043,32)];
  for(const [count,offset,radius] of [[18,.139,.015],[6,.065,.009]]){
    for(let i=0;i<count;i++){
      const a=i*2*Math.PI/count;
      holes.push(oval(offset*Math.sin(a),offset*Math.cos(a),radius,radius,16));
    }
  }
  const dish=(u,v,d=0)=>bottom(u,v,.107-.055*T.MathUtils.smoothstep(Math.hypot(u,v),.088,.165)+d);
  mappedPolygon(g,m.satinMetal,oval(0,0,.171,.171,72),dish,holes,false,6).name='w906-spare-dish';
  for(const [i,ring] of holes.entries()){
    loft(g,m.satinMetal,i>18?'w906-spare-lug-hole':'w906-spare-vent',
      [0,-.006].map(d=>ring.map(([u,v])=>dish(u,v,d))));
  }
  for(const s of [-1,1]){
    const x=.172*s;
    bentPipe(g,m.dark,'w906-spare-holder',[[x,.543,-2.110],[x,.377,-2.151],
      [x,.295,-2.177],[x,.267,-2.246],[x,.267,-2.780],[x,.291,-2.855],
      [x,.369,-2.888],[x,.406,-2.892]],.011);
    for(const at of [-2.110,-2.889]){
      box(g,m.black,[x,.528,at],[.080,.048,.072],.008);
      rod(g,m.satinMetal,[x,.545,at],[x,.399,at],.009,12);
      cylinder(g,m.satinMetal,[x,.393,at],.015,.025,'y',6);
    }
  }
  for(const at of [-2.199,-2.839])rod(g,m.dark,[-.171,.282,at],[.171,.282,at],.010,10);
}

export function vanFloor(view){
  const {body:g,materials:m,spec}=view;
  const f=spec.wheelbase*.5,r=-f;
  floorPressing(g,m.black,'w906-belly',[
    [-2.972,.870,.550],[r-.492,.880,.549],[r-.428,.680,.546],[r+.412,.669,.542],
    [r+.482,.843,.534],[.354,.833,.509],[f-.501,.812,.504],[f-.395,.440,.539],
    [f+.371,.432,.568],[f+.448,.682,.583],[2.661,.732,.590]
  ],.029,14);
  for(const h of [-2.870,-2.132,-1.269,-.794,-.299,.233,.656,1.224]){
    const width=h<-2.5?.818:h<-1.51?.525:.769;
    box(g,m.dark,[0,h<-1.51?.527:.478,h],[2*width,.055,.071],.010);
    for(const s of [-1,1])cylinder(g,m.satinMetal,[s*(width-.046),h<-1.51?.496:.446,h],.012,.012,'y',6);
  }
  // K60 tailpipe under the passenger rail just ahead of the rear step.
  const assemblyStart=g.children.length;
  const tip=(u,v,d)=>[-.557-u,.357+v,-2.949-d];
  const steel=finishMaterial('#898176','satinMetal',.55,.70);
  turned(g,steel,'w906-rear-tailpipe',tip,0,0,[[.036,-.680],[.036,-.163],[.035,-.022],
    [.035,0],[.033,0],[.032,-.006],[.032,-.091]],{n:36});
  relief(g,m.black,'w906-diesel-bore',tip,oval(0,0,.032),-.105,-.084,.014);
  for(const z of [-2.298,-2.784]){
    rod(g,m.satinMetal,[-.557,.376,z],[-.618,.531,z],.009,12);
    box(g,m.black,[-.614,.5,z],[.054,.036,.037],.009);
  }
  combustionParts(g,assemblyStart);
  spareCarrier(g,m,spec);
  view.root.userData.visualModel.drivenAxles={front:false,rear:true};
  view.root.userData.visualModel.underbody='W906 pressed floor with underframe carrier';
}
