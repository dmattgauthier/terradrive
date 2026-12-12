// The 20-inch electric and 22-inch portal wheels have different centres,
// pitch circles, spoke patterns and lathe profiles.
import {wheelFace} from './mounted-wheel.mjs';
import {wheelPolar,wheelArm,wheelHub,piercedDish} from './alloy-faces.mjs';
import {T,mesh} from './body-surface.mjs';
import {turned,relief,oval,roundRect} from './formed-trim.mjs';
import {mercedesStar} from './mercedes-stars.mjs';

export function gClassWheel(g,dark,silver,side,w,r,portal){
  const black=dark.clone();black.color.setHex(0x090e11);black.roughness=.36;
  const m={black,silver,base:dark};
  const hub=wheelHub(g,m,side,w,r,portal?8:5,portal?.1651:.130,
    portal?0:.25,portal?.145:.155,portal?.387:.330);
  mercedesStar(g,silver,null,(u,v,d)=>hub(u,v,d*.45+.001),.032,'gclass-hub-star');
  const count=portal?8:10;
  for(let i=0;i<count;i++){
    const angle=(i+(portal?.5:0))*2*Math.PI/count;
    const map=wheelPolar(side,w,r,angle);
    const cast=(material,name,stations,web,cut)=>wheelArm(g,material,name,map,stations,web,cut);
    if(!portal){
      // Each broad foot narrows into a straight rail with two raised
      // shoulders around a shallow black centre flute.
      cast(dark,'gclass-ten-spoke',[
        [.305,-.091,.091,.398],[.378,-.105,.105,.448],[.457,-.098,.098,.464],
        [.542,-.076,.076,.471],[.676,-.073,.073,.470],[.893,-.081,.081,.456],
        [.944,-.092,.092,.459],[.971,-.096,.096,.449]
      ],.118,.019);
      for(const s of [-1,1]){
        const land=[[.328,.065,.413],[.383,.083,.459],[.457,.078,.475],[.542,.056,.484],
          [.676,.052,.483],[.893,.061,.468],[.950,.066,.464]];
        cast(dark,'g580-raised-spoke-ridge',land.map(([rad,t,d])=>[rad,s*t-.014,s*t+.014,d]),.034,.007);
      }
      const returnArm=wheelPolar(side,w,r,angle+Math.PI/count);
      wheelArm(g,black,'g580-aero-pocket',returnArm,[
        [.288,-.064,.064,.361],[.350,-.086,.086,.381],[.429,-.070,.070,.406],
        [.483,-.029,.029,.409],[.509,-.014,.014,.402]
      ],.066,.013);
    }else{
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
    material.userData={nativeRole:'wheel',automotive:'wheel'};
    return material;
  };
  const grey=finish('#24282a',.74,.39),black=finish('#0d1011',.51,.42);
  const steel=finish('#a0a3a4',.86,.29),red=finish('#d62028',.21,.28);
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
