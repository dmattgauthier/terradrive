// Profiles in bead-seat radii. Work from the hub out to the rolled bead.
// Both faces go on the same rotating rim asset the vehicle rig already uses.
import {machinePad} from './mounted-wheel.mjs';
import {shield} from './performante-detail.mjs';
import {T} from './body-surface.mjs';
import {loft,oval,relief,roundRect,turned} from './formed-trim.mjs';
import {inscription} from './casting.mjs';
import {hondaMark} from './civic-sport.mjs';
import {broncoHorse} from './jl-bronco-trim.mjs';

// A tapered arm with a smooth crown, opposed fillets and a stepped return.
// Stations are [radius, inner tangent, outer tangent, axial offset / width].
// The thin machined land is cut into the upper face along its own path.
export function wheelArm(g,material,name,map,stations,web=.120,cut=.016){
  const rings=stations.map(([r,a,b,d])=>{
    const fillet=Math.min(cut,(b-a)*.19,web*.26);
    return [[a+fillet,d],[b-fillet,d],[b-.22*fillet,d-.25*fillet],
      [b,d-fillet],[b,d-web+fillet],[b-fillet,d-web],[a+fillet,d-web],
      [a,d-web+fillet],[a,d-fillet],[a+.22*fillet,d-.25*fillet]].map(([t,h])=>map(r,t,h));
  });
  const arm=loft(g,material,name,rings,true);
  // Faces at the very ends follow the return and disappear into the hub
  // and barrel. Cap them so no light can enter through the machined edge.
  const geom=arm.geometry,index=[...geom.index.array];
  const n=rings[0].length,last=(rings.length-1)*(n+1);
  for(let i=1;i<n-1;i++)index.push(0,i,i+1,last,last+i+1,last+i);
  geom.setIndex(index);geom.computeVertexNormals();
  return arm;
}

export function wheelPolar(side,w,r,angle){
  const ca=Math.cos(angle),sa=Math.sin(angle);
  return (u,v,d)=>[side*w*d,r*(ca*u-sa*v),side*r*(sa*u+ca*v)];
}

export function wheelHub(g,m,side,w,r,count,pitch,phase,cap,outer,id,activeLugs=null,front=true){
  const face=(u,v,d)=>[side*(w*.390+d),v,-side*u];
  const circle=(name,material,section,n=64)=>turned(g,material,name,face,0,0,section,{n});
  const rim=(name,material,section)=>circle(name,material,section.map(([rad,d])=>[rad*r,d*w]));
  rim('alloy-outer-lip',m.base,[[.998,.034],[.995,.056],[.982,.068],[.946,.070],[.930,.064],[.909,.021],[.907,-.083]]);
  rim('alloy-hub-shoulder',m.base,[[outer+.016,-.114],[outer+.018,-.011],[outer,.018],[outer-.027,.024],[cap+.012,.021],[cap,.012]]);
  machinePad(g,m.base,id,side,r*outer,w*.265,front);
  relief(g,m.base,'cast-hub-back',face,oval(0,0,r*outer,r*outer,60),-w*.125,.002,.075);
  circle('cap-seat',m.black,[[r*cap+.004,.004],[r*cap+.002,.011],[r*cap,.012],[r*cap-.002,.009]]);
  if(!activeLugs)relief(g,m.black,'cast-centre-cap',face,oval(0,0,r*cap,r*cap,48),.006,.012,.075);
  if(!activeLugs)circle('cap-pinstripe',m.silver,[[r*cap-.0005,.011],[r*cap-.0015,.0125],[r*cap-.002,.012]],48);
  for(let i=0;i<count;i++){
    const a=(i+phase)*Math.PI*2/count,y=pitch*.5*Math.cos(a),x=-pitch*.5*Math.sin(a);
    const lug=(material,name,rings,n)=>turned(g,material,name,face,x,y,rings,{n});
    if(id==='mercedes-g580-ev'||id==='urus-performante'){
      lug(m.base,'cast-lug-pocket',[[.025,.003],[.022,.012],[.019,.015],[.016,.015],[.014,.013],[.014,.005]],28);
      relief(g,m.black,'black-wheel-seat',face,oval(x,y,.014,.014,28),.002,.004,.07);
      lug(m.base,'dark-lug',[[.011,.004],[.011,.006],[.010,.010],[.009,.011]],6);
      relief(g,m.base,'hex-end',face,oval(x,y,.009,.009,6),.010,.011,.04);
      continue;
    }
    lug(m.base,'wheel-lug-reveal',[[.019,.005],[.018,.009],[.015,.010],[.013,.007]],24);
    relief(g,m.black,'wheel-lug-seat',face,oval(x,y,.014,.014,24),.004,.009,.08);
    if(activeLugs&&!activeLugs.includes(i))continue;
    lug(m.silver,'flanged-lug',[[.012,.009],[.011,.011],[.010,.012],[.010,.022],[.009,.024],[.007,.0245]],6);
    relief(g,m.silver,'hex-end',face,oval(x,y,.0073,.0073,6),.022,.0246,.03);
  }
  if(id==='mercedes-g580-ev')return (x,y,d)=>face(x,y,d+.0125);
  const valveAngle=(phase+(id==='urus-performante'?2.5:0))*2*Math.PI/count;
  const valve=(u,v,d)=>face(-.899*r*Math.sin(valveAngle)+u,.899*r*Math.cos(valveAngle)+v,.008+d);
  turned(g,m.black,'schrader-stem',valve,0,0,[[.006,0],[.005,.003],[.0035,.006],[.0035,.018]],{n:16});
  relief(g,m.black,'valve-cap',valve,oval(0,0,.0046,.0046,10),.015,.024,.13);
  return (x,y,d)=>face(x,y,d+.0125);
}

export function removableSUVWheel(g,m,side,w,r,ford,spare=false){
  // Both carriers use a pair of upper studs and one at six o'clock.
  // The spare has a camera sleeve in place of the road cap and script.
  const phase=ford&&spare?0:.5,studs=spare?(ford?[1,3,5]:[0,2,4]):null;
  const n=ford?6:5;
  const cap=wheelHub(g,m,side,w,r,n,ford?.1397:.127,phase,ford?.176:.157,
    ford?.401:.380,ford?'bronco-badlands':'wrangler-rubicon',studs);
  if(!spare){
    if(ford)broncoHorse(g,{chrome:m.silver,satinMetal:m.silver},cap,.046);
    else inscription(g,m.silver,'jl-hub-script',cap,'Jeep',.051,.015,{depth:.00055,bevel:.00012,gap:.105});
  }
  for(let i=0;i<n;i++){
    const rotation=(i+phase-.5)*2*Math.PI/n;
    const map=wheelPolar(side,w,r,rotation);
    const arm=(name,material,stations,web,cut)=>wheelArm(g,material,name,map,stations,web,cut);
    for(const s of [-1,1]){
      const orient=rows=>s>0?rows:rows.map(([rad,l,h,d])=>[rad,-h,-l,d]);
      if(ford){
        // Six broad Y openings. Dark, deeper webs remain visible on both
        // flanks of the satin machined rails and below the raised toe.
        arm('badlands-split-web',m.base,orient([
          [.325,-.006,.152,.386],[.405,.023,.175,.410],[.494,.046,.187,.434],
          [.676,.076,.203,.457],[.827,.092,.246,.448],[.932,.100,.313,.434]]));
        arm('badlands-machined-rail',m.silver,orient([
          [.374,.042,.100,.407],[.415,.043,.139,.424],[.494,.061,.153,.441],
          [.676,.095,.175,.463],[.827,.120,.212,.454],[.929,.143,.278,.441]]),.014,.004);
      }else{
        arm('jl-fork',m.base,orient([
          [.297,-.004,.155,.392],[.438,.018,.189,.424],[.630,.047,.203,.459],
          [.751,.057,.216,.464],[.852,.060,.234,.451],[.936,.071,.265,.433]]));
        arm('jl-cut-pocket-edge',m.silver,orient([
          [.689,.165,.202,.469],[.751,.154,.211,.470],[.852,.143,.228,.459],[.929,.134,.244,.455]]),.018,.005);
      }
    }
    if(!ford){
      // An arcuate machined land joins the two ears of each dark fork.
      const rings=[[.964,.453],[.962,.464],[.851,.465],[.837,.460],[.835,.434]];
      const segments=rings.map(([radius,height])=>Array.from({length:17},(_,j)=>{
        const angle=(j-8)*.038;
        return map(Math.cos(angle)*radius,Math.sin(angle)*radius,height);
      }));
      // The sector is open on its sides, so use a ruled surface rather
      // than closing the ends of each ring with a chord across the spoke.
      const part=new T.BufferGeometry(),ix=[],uv=[];
      for(let k=0;k<segments.length;k++)for(let j=0;j<=16;j++){
        const a=k*17+j;uv.push(j/16,k/4);
        if(k&&j)ix.push(a-18,a-17,a-1,a-17,a,a-1);
      }
      part.setAttribute('position',new T.Float32BufferAttribute(segments.flat(2),3));
      part.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      part.setIndex(ix);part.computeVertexNormals();
      const lip=new T.Mesh(part,m.silver);
      lip.name='jl-machined-arc';g.add(lip);
    }
  }
}
export function sportAlloy(g,m,side,w,r){
  const cap=wheelHub(g,m,side,w,r,5,.1143,.5,.136,.329,'civic-sport');
  hondaMark(g,m.silver,cap,.041);
  for(let i=0;i<5;i++){
    const map=wheelPolar(side,w,r,i*2*Math.PI/5);
    // A crowned Y, flat across the lug bowl, with a separate recessed
    // inner facet running out to the rolled edge of the black barrel.
    for(const s of [-1,1]){
      const profile=[[.276,-.003,.104,.389],[.368,.004,.121,.422],[.480,.030,.157,.443],
        [.690,.090,.218,.465],[.824,.143,.277,.461],[.894,.176,.328,.442]];
      // Move the crown beneath the bead at the farther corner.
      wheelArm(g,m.base,'civic-sport-fork',map,s>0?profile:profile.map(([u,a,b,h])=>[u,-b,-a,h]),.124,.021);
    }
  }
}

// Extrude a pierced face, then press it into a dish. Both the back of the
// casting and the lips of the holes follow the same change in dish depth.
export function piercedDish(g,material,name,map,apertures,inner,outer,depth,profile){
  const shape=new T.Shape();
  shape.absarc(0,0,outer,0,Math.PI*2,false);
  const centre=new T.Path();
  centre.absarc(0,0,inner,0,Math.PI*2,true);
  shape.holes.push(centre);
  for(const points of apertures){
    const port=new T.Path();
    points.forEach(([x,y],i)=>port[i?'lineTo':'moveTo'](x,y));
    port.closePath();shape.holes.push(port);
  }
  const source=new T.ExtrudeGeometry(shape,{steps:1,depth,bevelEnabled:true,
    bevelThickness:.009,bevelSize:.01,bevelSegments:3,curveSegments:48});
  const p=source.attributes.position;
  for(let i=0;i<p.count;i++){
    const a=p.getX(i),b=p.getY(i),r=Math.hypot(a,b);
    p.setXYZ(i,...map(a,b,profile(r)+p.getZ(i)-depth));
  }
  // Discard zero-area triangles at the join of each circular path.
  const keep=[],a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  for(let i=0;i<p.count;i+=3){
    a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1).sub(a);c.fromBufferAttribute(p,i+2).sub(a);
    if(b.cross(c).lengthSq()>1e-18)keep.push(i,i+1,i+2);
  }
  source.setIndex(keep);
  const geometry=source.toNonIndexed();
  source.dispose();geometry.computeVertexNormals();
  const web=new T.Mesh(geometry,material);
  web.name=name;g.add(web);return web;
}

const rotatePort=(shape,t)=>shape.map(([u,v])=>[
  u*Math.cos(t)-v*Math.sin(t),u*Math.sin(t)+v*Math.cos(t)
]);

export function hummerWheel(g,m,side,w,r,spare){
  // The rear mount has five unused lug seats around the camera. Its socket
  // pattern is independent of the six pairs of ears on the bead.
  const cap=wheelHub(g,m,side,w,r,8,.1651,0,.242,.467,'hummer-ev-suv-3x',spare?[0,3,5]:null);
  if(!spare){
    relief(g,m.base,'3x-cap-band',cap,roundRect(0,0,.104,.031,.003),-.002,.0018);
    inscription(g,m.black,'3x-hub',cap,'HUMMER EV',.086,.009,{gap:.11,depth:.0022,bevel:.00016});
  }
  const bead=wheelPolar(side,w,r,0),holes=[];
  turned(g,m.silver,'3x-diamond-cut-ring',bead,0,0,
    [[.996,.452],[.993,.461],[.987,.464],[.966,.464],[.958,.460],[.957,.455]],{n:96});
  for(let i=0;i<6;i++){
    const angle=i*Math.PI/3,map=wheelPolar(side,w,r,angle);
    holes.push(rotatePort([[.489,0],[.498,-.045],[.597,-.135],[.632,-.141],[.652,-.129],
      [.652,.129],[.632,.141],[.597,.135],[.498,.045]],angle));
    holes.push(rotatePort([[.484,0],[.491,-.045],[.515,-.073],[.547,-.085],
      [.879,-.105],[.909,-.092],[.910,.092],[.879,.105],[.547,.085],[.515,.073],[.491,.045]],angle+Math.PI/6));
    // A recessed bridge between two bolted ears, then just one wide
    // trapezoidal milled area per pair, continuing into the outer lip.
    wheelArm(g,m.base,'3x-fastener-bridge',map,[
      [.659,-.140,.140,.408],[.682,-.210,.210,.431],[.767,-.263,.263,.444],
      [.849,-.298,.298,.448],[.898,-.299,.299,.444]],.074,.017);
    for(const s of [-1,1]){
      const edge=[[.682,.109,.212,.429],[.742,.117,.268,.450],
        [.833,.173,.309,.468],[.908,.224,.327,.468],[.943,.244,.279,.462]];
      wheelArm(g,m.black,'3x-rim-ear',map,s>0?edge:edge.map(([u,a,b,d])=>[u,-b,-a,d]),.073,.008);
      turned(g,m.black,'3x-ear-seat',map,.742,s*.202,
        [[.041,.445],[.038,.455],[.033,.456],[.029,.453]],{n:18});
      relief(g,m.base,'3x-ear-fastener',map,oval(.742,s*.202,.028,.028,6),.451,.461,.091);
      relief(g,m.black,'3x-ear-socket',map,oval(.742,s*.202,.014,.014,6),.460,.462,.08);
    }
    const band=[[.747,-.092,.092,.452],[.761,-.104,.104,.455],[.814,-.138,.138,.461],
      [.917,-.210,.210,.466],[.949,-.216,.216,.465]];
    wheelArm(g,m.silver,'3x-machined-face',map,band,.044,.005);
    if(i===3)inscription(g,m.black,'3x-rim-signature',(u,v,d)=>map(.884-v/r,u/r,.466+d/w),
      'H EV',.072,.014,{gap:.079,depth:.0007,bevel:.00012});
  }
  piercedDish(g,m.base,'3x-lightening-ports',bead,holes,.439,.947,.129,
    u=>.394+.023*T.MathUtils.smoothstep(u,.46,.79));
}

export function helianthus(g,m,side,w,r,front=true){
  // Brochure panel 8, 22-inch glossy black. Five slim, dished Y castings
  // leave open hexagons between them and smaller triangles at the lip.
  const cap=wheelHub(g,m,side,w,r,5,.130,0,.120,.305,'urus-performante',null,front);
  shield(g,m.black,cap,.038);
  for(let i=0;i<5;i++){
    const map=wheelPolar(side,w,r,i*2*Math.PI/5);
    wheelArm(g,m.base,'helianthus-spine',map,[
      [.250,-.126,.126,.392],[.327,-.088,.088,.410],[.401,-.049,.049,.429],
      [.563,-.041,.041,.449],[.686,-.049,.049,.458],[.752,-.068,.068,.455]],.128,.015);
    for(const s of [-1,1]){
      const profile=[[.625,.000,.044,.451],[.688,-.016,.057,.458],[.746,-.014,.119,.459],
        [.817,.136,.249,.452],[.905,.259,.356,.432]];
      const rows=s>0?profile:profile.map(([u,a,b,h])=>[u,-b,-a,h]);
      wheelArm(g,m.base,'helianthus-split',map,rows,.131,.020);
      const crown=[[.332,.019,.052,.416],[.414,.012,.027,.438],[.656,.011,.031,.462],
        [.710,.013,.049,.466],[.746,.062,.092,.465],[.818,.170,.209,.457],[.904,.287,.325,.442]];
      wheelArm(g,m.base,'helianthus-raised-facet',map,s>0?crown:crown.map(([u,a,b,h])=>[u,-b,-a,h]),.026,.005);
    }
  }
}
