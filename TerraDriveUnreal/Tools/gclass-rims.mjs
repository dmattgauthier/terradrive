// The 20-inch electric and 22-inch portal wheels have different centres,
// pitch circles, spoke patterns and lathe profiles.
import {wheelFace,machinePad} from './mounted-wheel.mjs';
import {wheelPolar,wheelArm,wheelHub,piercedDish} from './alloy-faces.mjs';
import {T,mesh} from './body-surface.mjs';
import {turned,relief,oval,roundRect} from './formed-trim.mjs';
import {casting,inscription} from './casting.mjs';
import {mercedesStar} from './mercedes-stars.mjs';

// Edition One. Each pair folds inward around a wheel bolt, then opens
// again near the rim. Narrow windows and an aerodynamic ledge alternate
// with the large through openings, including one pocket for the valve.
function editionOne(g,dark,black,silver,side,w,r){
  const satin=dark.clone();
  satin.color.setHex(0x3e4143);satin.roughness=.33;
  for(let i=0;i<5;i++){
    const angle=i*2*Math.PI/5;
    const fork=wheelPolar(side,w,r,angle);
    const web=wheelPolar(side,w,r,angle+Math.PI/5);
    for(const s of [-1,1]){
      const sweep=(m,name,profile,depth,lip)=>{
        const stations=profile.map(([u,v,h,z])=>[u,v*s-h,v*s+h,z]);
        wheelArm(g,m,name,fork,stations,depth,lip);
      };
      sweep(dark,'g580-paired-spoke',[
        [.262,.102,.067,.394],[.320,.086,.082,.406],[.385,.068,.085,.427],
        [.438,.075,.093,.444],[.470,.112,.083,.453],[.531,.156,.075,.462],
        [.626,.187,.070,.467],[.771,.224,.072,.469],[.876,.255,.075,.462],
        [.924,.270,.079,.454]
      ],.123,.022);
      sweep(black,'g580-spoke-channel',[
        [.340,.079,.018,.419],[.405,.079,.035,.439],[.457,.104,.038,.455],
        [.514,.146,.032,.465],[.631,.190,.028,.471],[.793,.232,.027,.472],
        [.897,.261,.021,.463]
      ],.028,.009);
      for(const e of [-1,1]){
        const ridge=[[.298,.101,.415],[.367,.079,.433],[.421,.079,.445],[.472,.119,.461],
          [.539,.158,.468],[.631,.189,.475],[.796,.230,.476],[.895,.263,.467]];
        sweep(dark,'g580-twin-lip',ridge.map(([u,v,d])=>[u,v+e*.045,.013,d]),.039,.006);
      }
    }
    wheelArm(g,dark,'g580-lug-shoulder',web,[
      [.166,-.065,.065,.400],[.248,-.085,.085,.419],[.296,-.118,.118,.429],
      [.365,-.135,.135,.435],[.404,-.143,.143,.431],[.431,-.151,.151,.425]
    ],.109,.016);
    wheelArm(g,black,'g580-recess',web,[
      [.198,-.016,.016,.416],[.224,-.048,.048,.422],[.252,-.052,.052,.426],
      [.310,-.039,.039,.434],[.373,-.021,.021,.438],[.396,-.012,.012,.437]
    ],.036,.008);
    for(const s of [-1,1]){
      const returnLip=[[.34,.085,.072,.435],[.409,.097,.067,.438],
        [.438,.125,.046,.441],[.491,.162,.036,.448],[.570,.211,.018,.446]];
      wheelArm(g,dark,'g580-scalloped-bridge',web,
        returnLip.map(([u,v,h,d])=>[u,s*v-h,s*v+h,d]),.084,.018);
    }
    const inset=(u,v,d)=>web(u,v,d+.235*(u-.808));
    const ring=(inner,outer,sideWidth,steps=18)=>{
      const path=[];
      for(let j=0;j<=steps;j++){
        const t=(j/steps-.5)*2*sideWidth;
        path.push([outer*Math.cos(t),outer*Math.sin(t)]);
      }
      for(let j=steps;j>=0;j--){
        const t=(j/steps-.5)*2*sideWidth;
        path.push([inner*Math.cos(t),inner*Math.sin(t)]);
      }
      return path;
    };
    const slots=i===2?[roundRect(.856,0,.129,.149,.023,4)]:[];
    casting(g,satin,'g580-aero-ledge',inset,ring(.748,.972,.258),slots,.044,.005,.357);
    if(i===2){
      const port=(u,v,d)=>web(.865+u,v,d);
      turned(g,black,'g580-valve-seat',port,0,0,[[.047,.32],[.046,.40],[.038,.407],[.028,.406],[.026,.368]],{n:20});
      relief(g,silver,'g580-valve',port,oval(0,0,.023,.023,12),.351,.440,.14);
    }
  }
}

export function gClassWheel(g,dark,silver,side,w,r,portal){
  const black=dark.clone();black.color.setHex(0x090e11);black.roughness=.36;
  const m={black,silver,base:dark};
  const hub=wheelHub(g,m,side,w,r,portal?8:5,portal?.1651:.130,
    0,portal?.145:.155,portal?.387:.330,portal?'mercedes-amg-g63':'mercedes-g580-ev');
  mercedesStar(g,silver,null,(u,v,d)=>hub(u,v,d*.45+.001),.032,'gclass-hub-star');
  if(!portal){
    editionOne(g,dark,black,silver,side,w,r);
    const stamp=wheelPolar(side,w,r,0);
    inscription(g,silver,'edition-one-rim-mark',(u,v,d)=>stamp(.947+v/r,-u/r,.462+d/w),
      'AMG',.054,.011,{gap:.065,slant:.28,depth:.0006,bevel:.00009});
  }
  if(portal)for(let i=0;i<8;i++){
    const angle=(i+.5)*Math.PI/4;
    const map=wheelPolar(side,w,r,angle);
    const cast=(material,name,stations,web,cut)=>wheelArm(g,material,name,map,stations,web,cut);
    // Eight Y's with a black forging behind each machined land.
    const stem=[[.342,-.062,.062,.394],[.406,-.070,.070,.412],[.511,-.071,.071,.437],
      [.580,-.079,.079,.459],[.626,-.080,.080,.462]];
    cast(dark,'g63-portal-stem',stem,.119,.015);
    cast(silver,'g63-stem-land',[[.383,-.027,.027,.412],[.460,-.029,.029,.428],
      [.508,-.031,.031,.440],[.571,-.036,.036,.462],[.610,-.042,.042,.465]],.018,.006);
    for(const s of [-1,1]){
      const fork=[[.566,.022,.458],[.617,.044,.463],[.730,.100,.480],
        [.884,.172,.473],[.947,.201,.461]];
      cast(dark,'g63-portal-fork',fork.map(([a,b,d])=>[a,b*s-.054,b*s+.054,d]),.104,.011);
      cast(silver,'g63-polished-fork',fork.map(([a,b,d])=>[a,b*s-.021,b*s+.021,d+.003]),.026,.005);
    }
  }
  const face=wheelPolar(side,w,r,0);
  turned(g,portal?silver:dark,'gclass-rolled-lip',face,0,0,[
    [.988,.445],[.987,.456],[.979,.464],[.966,.467],[.956,.463],[.950,.454]
  ],{n:96});
}

// Press-launch 18-inch two-piece wheel. Six flared windows, with three
// external cap screws per bay. The two red rings are flush enamel inlays.
export function sixRim(spec){
  const g=new T.Group(),r=spec.rimDiameterInches*.0127,w=spec.tireWidth;
  const finish=(color,metalness,roughness)=>{
    const material=new T.MeshStandardMaterial({color,metalness,roughness});
    material.userData={nativeRole:'wheel',automotive:metalness>.8?'satinMetal':'wheel',automotiveOwner:'g63six'};
    return material;
  };
  const grey=finish('#42474a',.65,.38),black=finish('#171b1e',.46,.41);
  const steel=finish('#ced2d3',.86,.29),red=finish('#d62028',.21,.28);
  const lathe=[[.95,-.425],[1,-.398],[.962,-.363],[.921,-.311],[.921,.311],
    [.962,.363],[1,.398],[.95,.425],[.892,.391],[.872,.305],[.872,-.305],[.892,-.391],[.95,-.425]];
  const barrel=mesh(g,new T.LatheGeometry(lathe.map(([u,v])=>new T.Vector2(u*r,v*w)),96),black);
  barrel.rotation.z=Math.PI/2;
  const assembly=g;
  for(const side of [-1,1]){
    const g=wheelFace(assembly,side);
    const map=wheelPolar(side,w,r,0),holes=[];
    for(let j=0;j<6;j++){
      const angle=Math.PI*j/3,c=Math.cos(angle),s=Math.sin(angle);
      const port=roundRect(.548,0,.195,.285,.056,4).map(([u,v])=>{
        const t=v*(1+.98*(u-.540));
        return [u*c-t*s,u*s+t*c];
      });
      holes.push(port);
      const radial=wheelPolar(side,w,r,angle+Math.PI/6);
      turned(g,grey,'beadlock-recess',radial,.548,0,
        [[.054,.404],[.051,.422],[.046,.425],[.036,.418],[.035,.407]],{n:22});
      relief(g,black,'beadlock-index',radial,oval(.548,0,.037,.037,22),.410,.415,.14);
    }
    piercedDish(g,grey,'g63-six-beadlock-perforated-face',map,holes,.365,.902,.081,
      rad=>.369+.055*T.MathUtils.smoothstep(rad,.378,.697));
    turned(g,grey,'beadlock-pressure-ring',map,0,0,[
      [.997,.389],[.997,.422],[.983,.449],[.962,.453],[.920,.453],[.911,.446],
      [.897,.439],[.730,.439],[.704,.431],[.693,.404]
    ],{n:96});
    turned(g,red,'beadlock-outer-inlay',map,0,0,
      [[.974,.451],[.971,.454],[.947,.454],[.944,.451]],{n:96});
    for(let i=0;i<18;i++){
      const radial=wheelPolar(side,w,r,(i+.5)*Math.PI/9);
      turned(g,black,'beadlock-washer',radial,.795,0,
        [[.070,.438],[.070,.447],[.064,.451],[.050,.451],[.048,.444]],{n:20});
      relief(g,grey,'beadlock-locknut',radial,oval(.795,0,.051,.051,6),.439,.478,.112);
      relief(g,black,'beadlock-stud',radial,oval(.795,0,.031,.031,14),.475,.484,.111);
    }
    machinePad(g,black,'mercedes-amg-g63-6x6',side,r*.419,w*.257);
    relief(g,black,'beadlock-covered-hub',map,oval(0,0,.419,.419,64),.257,.419,.074);
    turned(g,grey,'beadlock-dome',map,0,0,
      [[.401,.416],[.395,.424],[.336,.432],[.274,.438],[.201,.439],[.191,.416]],{n:64});
    turned(g,red,'beadlock-hub-inlay',map,0,0,
      [[.231,.435],[.226,.444],[.166,.444],[.157,.439],[.156,.415]],{n:64});
    const cap=(u,v,d)=>[side*(w*.444+d),v,-side*u];
    mercedesStar(g,steel,black,cap,r*.159,'beadlock-star');
    for(const s of [-1,1]){
      relief(g,grey,'beadlock-hub-retainer',cap,oval(0,s*r*.309,.008,.008,20),-.007,.001);
      relief(g,black,'beadlock-hub-socket',cap,oval(0,s*r*.309,.003,.003,6),0,.0013);
    }
  }
  g.name='g63-six-hutchinson-style-18in-beadlock';
  return g;
}
