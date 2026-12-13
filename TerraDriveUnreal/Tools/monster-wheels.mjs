// The bead ring, hub and sidewall lettering use different axial datums.
// Width and tread radius stay on the same 66 x 43 inch physics cylinder.
import {wheelFace} from './mounted-wheel.mjs';
import {T,mesh,ring,surface,finishMaterial,lerp} from './reference-vehicle-kit.mjs';
import {oval,turned,relief,roundRect} from './formed-trim.mjs';
import {inscription,casting} from './casting.mjs';

export function monsterTire(spec,m){
  const group=new T.Group(),r=spec.tireRadius,w=spec.tireWidth;
  // The center ribs stand proud of a rounded carcass. Inboard and outboard
  // sidewalls stop at the same turned seat as the two bead rings.
  const flank=[[.372,.409],[.404,.448],[.445,.466],[.482,.476],[.553,.488],
    [.619,.496],[.686,.501],[.730,.500],[.774,.494],[.813,.478],[.861,.447],
    [.906,.389],[.932,.312],[.943,.225],[.948,.119],[.949,0]];
  const profile=[...flank.map(([h,x])=>[h,-x]),...flank.slice(0,-1).reverse()];
  const points=profile.map(([rad,x])=>new T.Vector2(rad*r,x*w));
  const carcass=mesh(group,new T.LatheGeometry(points,144),m.rubber);
  carcass.rotation.z=Math.PI/2;carcass.name='monster-bulged-66in-carcass';
  const axial=radius=>{
    const i=flank.findIndex(([a])=>a*r>=radius);
    if(i<1)throw new Error('Tire print outside the formed sidewall');
    const [a,x]=flank[i-1],[b,y]=flank[i];
    return w*lerp(x,y,(radius/r-a)/(b-a));
  };
  for(const side of [-1,1]){
    function letterMap(angle,h){
      return (u,v,d)=>{
        const radius=h*r+v,a=angle-side*u/(h*r);
        return [side*(axial(radius)+d),Math.cos(a)*radius,Math.sin(a)*radius];
      };
    }
    for(let j=0;j<4;j++){
      const ink=j%2?m.rubber:m.white;
      inscription(group,ink,j%2?'monster-raised-bkt':'monster-white-bkt',
        letterMap(j*Math.PI/2,.567),'BKT',.384,.116,
        {depth:j%2?.004:.0045,bevel:.0007,gap:.131,slant:.048});
    }
    for(const h of [.462,.670]){
      const radius=h*r;
      ring(group,m.rubber,[side*(axial(radius)-.00065),0,0],radius,.0035).name='monster-sidewall-molding';
    }
    inscription(group,m.tread,'monster-tire-size',letterMap(.768,.544),
      '66 X 43 R25',.287,.024,{depth:.0029,bevel:.0005,gap:.18});
    for(let i=0;i<24;i++){
      // The end of the chevron rolls into the sidewall instead of ending
      // abruptly at a radial cliff. Both root walls meet the lathe.
      const pitch=i*Math.PI/12+(side>0?.016:0);
      const lug=(u,t,drop=0)=>{
        const x=side*lerp(.009,w*.452,u);
        const sweep=.143*u+.255*u*u-.027*Math.sin(Math.PI*u);
        const half=lerp(.050,.073,Math.sin(u*Math.PI*.92));
        const angle=pitch+sweep+(2*t-1)*half;
        const shoulder=.031*u*u+.067*u**6;
        const rounding=.007*Math.abs(2*t-1)**5+.005*(1-u)**14;
        const radius=r-shoulder-rounding-drop;
        return [x,Math.cos(angle)*radius,Math.sin(angle)*radius];
      };
      surface(group,m.tread,21,9,(u,t)=>lug(u,t),side>0).name='monster-directional-chevron-lug';
      for(const edge of [0,1]){
        surface(group,m.tread,21,3,(u,t)=>lug(u,edge,t*(.060-.022*u)),(side>0)!==!!edge)
          .name='monster-tread-wall';
      }
      for(const end of [0,1]){
        surface(group,m.tread,9,3,(u,t)=>lug(end,u,t*(.060-.022*end)),(side<0)!==!!end)
          .name='monster-tread-end';
      }
      // Ribbed shoulder supports just below the outer ends. The map puts
      // every bridge and chamfer back on the actual radiused carcass.
      for(let gap=0;gap<2;gap++){
        const at=letterMap(pitch+.389+gap*Math.PI/24,.778);
        for(let row=0;row<4;row++){
          const h=(row-1.5)*.0245;
          const block=roundRect(0,h,gap?.043:.067,.019,.004,2);
          relief(group,m.tread,'monster-shoulder-pad',at,block,-.003,.005+row*.0008,.12);
        }
      }
    }
  }
  return group;
}

export function monsterWheel(spec,m){
  const g=new T.Group(),r=spec.rimDiameterInches*.0127,w=spec.tireWidth;
  // One uninterrupted, closed drop-centre section through the wheel.
  // The undercut at either end seats behind the green lock ring.
  const wall=[[.832,0],[.852,.119],[.885,.349],[.889,.425],[.875,.447],
    [.851,.454],[.824,.448],[.812,.436],[.810,.394],[.797,.309],
    [.756,.120],[.731,.090],[.737,0]];
  const profile=[...wall,...wall.slice(1,-1).reverse().map(([a,b])=>[a,-b]),wall[0]];
  turned(g,m.satinMetal,'native-reference-closed-drop-centre-barrel',(u,v,d)=>[d,v,-u],0,0,
    profile.map(([a,b])=>[a*r,b*w]),{n:88});
  const green=finishMaterial('#17e545','wheel',.34);
  for(const side of [-1,1]){
    const axial=(u,v,d)=>[side*d,v,-side*u];
    const lathe=(mat,name,profile,n=88)=>turned(g,mat,name,axial,0,0,
      profile.map(([x,d])=>[x*r,d*w]),{n});
    lathe(green,'monster-bright-lock-ring',[
      [1,.390],[1.017,.440],[1.018,.450],[1.009,.455],[.985,.456],[.981,.459],
      [.964,.462],[.881,.462],[.857,.458],[.851,.452],[.862,.433],[.907,.400],[1,.390]
    ],112);
    const hub=wheelFace(g,side);
    turned(hub,m.dark,'monster-hub-dish',axial,0,0,[
      [.761,.118],[.737,.126],[.712,.112],[.601,.089],[.513,.081],[.450,.101],
      [.384,.108],[.305,.110],[.255,.103]
    ].map(([x,d])=>[x*r,d*w]),{n:88});
    relief(hub,m.dark,'monster-drive-flange',axial,oval(0,0,r*.331,r*.331,60),w*.103,w*.127,.076);
    casting(hub,m.dark,'monster-hub-back',(u,v,d)=>axial(u,v,w*.103+d),
      oval(0,0,r*.331,r*.331,60),[oval(0,0,.051,.051,36)],.006,0);
    turned(hub,m.black,'monster-hub-step',axial,0,0,[[.264,.126],[.252,.134],[.159,.134],[.155,.126]].map(([x,d])=>[x*r,d*w]),{n:88});
    for(let i=0;i<40;i++){
      const a=i*Math.PI/20,u=r*.921*Math.cos(a),v=r*.921*Math.sin(a);
      relief(g,m.dark,'monster-bead-washer',axial,oval(u,v,.009,.009,12),w*.461,w*.464,.10);
      relief(g,m.satinMetal,'monster-ring-fastener',axial,oval(u,v,.0069,.0069,6),w*.463,w*.469,.077);
    }
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,u=r*.395*Math.cos(a),v=r*.395*Math.sin(a);
      relief(hub,m.black,'monster-drive-seat',axial,oval(u,v,.020,.020,20),w*.099,w*.114,.119);
      relief(hub,m.satinMetal,'monster-drive-lug',axial,oval(u,v,.013,.013,6),w*.113,w*.126,.09);
    }
  }
  g.name='monster-deep-25in-beadlock-wheel';
  return g;
}
