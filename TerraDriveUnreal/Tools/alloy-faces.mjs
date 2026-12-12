// Profiles in bead-seat radii. Work from the hub out to the rolled bead.
// Both faces go on the same rotating rim asset the vehicle rig already uses.
import {T} from './body-surface.mjs';
import {loft,oval,relief,turned} from './formed-trim.mjs';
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

export function wheelHub(g,m,side,w,r,count,pitch,phase,cap,outer){
  const face=(u,v,d)=>[side*(w*.390+d),v,-side*u];
  const circle=(name,material,section,n=64)=>turned(g,material,name,face,0,0,section,{n});
  const rim=(name,material,section)=>circle(name,material,section.map(([rad,d])=>[rad*r,d*w]));
  rim('alloy-outer-lip',m.base,[[.998,.034],[.995,.056],[.982,.068],[.946,.070],[.930,.064],[.909,.021],[.907,-.083]]);
  rim('alloy-hub-shoulder',m.base,[[outer+.016,-.114],[outer+.018,-.011],[outer,.018],[outer-.027,.024],[cap+.012,.021],[cap,.012]]);
  relief(g,m.base,'cast-hub-back',face,oval(0,0,r*outer,r*outer,60),-w*.125,.002,.075);
  circle('cap-seat',m.black,[[r*cap+.004,.004],[r*cap+.002,.011],[r*cap,.012],[r*cap-.002,.009]]);
  relief(g,m.black,'cast-centre-cap',face,oval(0,0,r*cap,r*cap,48),.006,.012,.075);
  circle('cap-pinstripe',m.silver,[[r*cap-.0005,.011],[r*cap-.0015,.0125],[r*cap-.002,.012]],48);
  for(let i=0;i<count;i++){
    const a=(i+phase)*Math.PI*2/count,y=pitch*.5*Math.cos(a),x=-pitch*.5*Math.sin(a);
    const lug=(material,name,rings,n)=>turned(g,material,name,face,x,y,rings,{n});
    lug(m.base,'wheel-lug-reveal',[[.019,.005],[.018,.009],[.015,.010],[.013,.007]],24);
    relief(g,m.black,'wheel-lug-seat',face,oval(x,y,.014,.014,24),.004,.009,.08);
    lug(m.silver,'flanged-lug',[[.012,.009],[.011,.011],[.010,.012],[.010,.022],[.009,.024],[.007,.0245]],6);
    relief(g,m.silver,'hex-end',face,oval(x,y,.0073,.0073,6),.022,.0246,.03);
  }
  const valveAngle=phase*2*Math.PI/count;
  const valve=(u,v,d)=>face(-.899*r*Math.sin(valveAngle)+u,.899*r*Math.cos(valveAngle)+v,.008+d);
  turned(g,m.black,'schrader-stem',valve,0,0,[[.006,0],[.005,.003],[.0035,.006],[.0035,.018]],{n:16});
  relief(g,m.black,'valve-cap',valve,oval(0,0,.0046,.0046,10),.015,.024,.13);
  return (x,y,d)=>face(x,y,d+.0125);
}

export function removableSUVWheel(g,m,side,w,r,ford){
  const n=ford?6:5;
  const cap=wheelHub(g,m,side,w,r,n,ford?.1397:.127,.5,ford?.176:.157,ford?.401:.380);
  if(ford)broncoHorse(g,{chrome:m.silver,satinMetal:m.silver},cap,.046);
  else inscription(g,m.silver,'jl-hub-script',cap,'JEEP',.051,.012,{depth:.00055,bevel:.00012,gap:.105});
  for(let i=0;i<n;i++){
    const rotation=i*2*Math.PI/n;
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
  const cap=wheelHub(g,m,side,w,r,5,.1143,.5,.136,.329);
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
