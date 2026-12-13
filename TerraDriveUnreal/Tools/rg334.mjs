// Forged BBS RG334, 17 x 8.5 JJ. Wheel centerline is at the middle of
// the tread. The rotor mount is 48 mm outboard from that plane.
import {wheelFace} from './mounted-wheel.mjs';
import {T,surface,finishMaterial,rod} from './reference-vehicle-kit.mjs';
import {turned,oval,relief} from './formed-trim.mjs';
import {inscription} from './casting.mjs';

export function forgedBBS(spec,m){
  const wheel=new T.Group(),r=spec.rimDiameterInches*.0127;
  const gold=finishMaterial('#dbb574','wheel',.306,.72);
  const light=finishMaterial('#e5c383','satinMetal',.225,.71);
  const red=finishMaterial('#b6354c','paint',.38);
  const root=.048,seat=8.5*.0127;
  const wall=[
    [.889,0],[.934,.056],[.946,.071],[.993,.095],[1.012,seat-.004],
    [1.014,seat],[1.006,seat+.002],[.989,seat+.003],[.967,seat+.002],
    [.956,seat],[.937,.105],[.924,.100],[.918,.094],[.899,.068],[.85,0]
  ];
  turned(wheel,gold,'native-reference-closed-drop-centre-barrel',(u,v,d)=>[d,v,-u],0,0,
    [...wall,...wall.slice(1,-1).reverse().map(([a,b])=>[a,-b]),wall[0]].map(([a,b])=>[a*r,b]),{n:92});
  const assembly=wheel;
  for(const side of [-1,1]){
    const wheel=wheelFace(assembly,side);
    const axial=(u,v,d)=>[side*d,v,-side*u];
    turned(wheel,light,'22b-gold-outer-lip',axial,0,0,[
      [.211,.109],[.210,.111],[.209,.1113],[.208,.1109],[.207,.109]
    ],{n:96});
    turned(wheel,gold,'22b-dished-pad',axial,0,0,[
      [.039,root],[.077,root],[.085,.055],[.090,.066],[.089,.076],
      [.085,.081],[.078,.084],[.073,.084],[.070,.083],[.067,.080],
      [.065,.074],[.061,.071],[.038,.070],[.034,.074],[.033,.078],[.019,.078],[.018,root],[.039,root]
    ],{n:88});
    for(let i=0;i<8;i++){
      const center=(i+.5)*Math.PI/4;
      // Rounded section. Wide merged roots separate into slender webs
      // that sweep nearly tangentially into the inner step of the lip.
      for(const branch of [-1,1]){
        surface(wheel,gold,26,16,(u,v)=>{
          const angle=center+branch*(.008+.261*u**.87);
          const s=Math.sin(angle),c=Math.cos(angle);
          const q=v*2*Math.PI;
          const radius=.073+.131*u;
          const width=.0053+.0161*(1-u)**4+.0023*u**14;
          const skirt=.0134-.0042*u;
          const t=Math.cos(q)*width*(1+.142*Math.sin(q));
          const d=.0697+.0234*u+.0036*Math.sin(u*Math.PI)+skirt*Math.sin(q);
          return axial(radius*c-t*s,radius*s+t*c,d);
        },true).name='22b-bbs-web';
      }
    }
    // Five tapered bores on the 100 mm circle. The flat at the center
    // is left dark, with a separate rounded chrome and enamel center cap.
    for(let i=0;i<5;i++){
      const a=Math.PI*.5+i*Math.PI*.4,x=.050*Math.cos(a),y=.050*Math.sin(a);
      turned(wheel,gold,'22b-bolt-countersink',axial,x,y,[
        [.014,.0695],[.0134,.0725],[.012,.073],[.010,.0715],[.009,.070]
      ],{n:24});
      relief(wheel,m.dark,'22b-lug-well',axial,oval(x,y,.011,.011,18),.069,.072,.074);
      relief(wheel,m.chrome,'22b-wheel-nut',axial,oval(x,y,.009,.009,6),.071,.082,.122);
      relief(wheel,m.satinMetal,'22b-nut-flank',axial,oval(x,y,.0064,.0064,12),.081,.083,.09);
    }
    turned(wheel,light,'22b-bbs-cap-ring',axial,0,0,[
      [.034,.077],[.032,.079],[.030,.0803],[.027,.0803],[.026,.078]
    ],{n:56});
    relief(wheel,m.glossBlack,'22b-bbs-enamel',axial,oval(0,0,.027),.074,.081,.085);
    inscription(wheel,red,'22b-rg334-script',(u,v,d)=>axial(u,v,d+.081),'BBS',.039,.011,
      {gap:.12,depth:.001,bevel:.00018,slant:.16});
    const a=1.648;
    const stem=(R,d)=>axial(R*Math.cos(a),R*Math.sin(a),d);
    rod(wheel,m.black,stem(.201,.092),stem(.192,.107),.004,10).name='22b-valve';
    rod(wheel,m.satinMetal,stem(.194,.106),stem(.190,.111),.0045,8);
  }
  wheel.name='22b-eight-fork-17in-wheel';
  return wheel;
}
