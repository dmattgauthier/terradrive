// Fabricated parts visible through the open tail and on both sides of
// the frame. All positions are in the shell reference frame in metres.
import {T,surface,curve,rod,station,lerp} from './reference-vehicle-kit.mjs';
import {turned,relief,oval,roundRect} from './formed-trim.mjs';
import {drawFlag,drawContingencies} from './grave-art.mjs';

export function printedSkin(name,draw,fabric=false){
  const skin=new T.MeshPhysicalMaterial({color:0xffffff,side:T.DoubleSide,metalness:0,
    roughness:fabric?.79:.33,clearcoat:fabric?0:.89,clearcoatRoughness:.151});
  skin.map=new T.Texture();
  skin.map.userData.print={name,draw};
  return skin;
}

// Pair each bank of the V8 with one swept, rolled collector. The round
// ports terminate inside its throat. Keep the two dedicated exhaust slots
// so the cooked test also checks the curved tube, rim and inner wall.
export function fourIntoOne(g,header,outlet,side){
  const axis=new T.Vector3(side*.358,-.421,.837).normalize();
  const across=new T.Vector3(axis.z,0,-axis.x).normalize();
  const up=axis.clone().cross(across);
  const base=new T.Vector3(side*.741,1.148,-.328);
  const map=(u,v,d)=>base.clone().addScaledVector(across,u).addScaledVector(up,v)
    .addScaledVector(axis,d).toArray();
  for(let port=0;port<4;port++){
    const z=-.988+.171*port;
    const u=side*(port<2?.031:-.031),v=port%2?.031:-.031;
    const points=[[side*.351,1.454,z],[side*(.489-.019*port),1.437,z+.020],
      [side*(.638-.023*port),1.323+v,z+.100-.029*port],
      map(u,v,-.087),map(u,v,.021)];
    curve(g,header,points,.0298).name='grave-exhaust-header';
  }
  turned(g,header,'grave-exhaust-collector',map,0,0,[
    [.068,.007],[.078,-.004],[.081,-.004],[.083,.004],[.082,.012],
    [.082,.041],[.080,.103],[.078,.248],[.080,.249],[.081,.255],
    [.079,.258],[.073,.258],[.071,.254],[.071,.241]
  ]);
  turned(g,outlet,'grave-exhaust-outlet',map,0,0,[[.071,.244],[.070,.101],[.074,.039]]);
  relief(g,outlet,'grave-exhaust-bore',map,oval(0,0,.076),.029,.041,.013);
}

const skirts=[
  // station, outside edge, sill, top edge
  [-.885,.482,.872,1.084],[-.772,.583,.805,1.180],[-.596,.657,.778,1.189],
  [-.362,.708,.764,.965],[-.125,.718,.763,.901],[.034,.702,.769,1.029],
  [.208,.674,.779,1.298],[.422,.631,.801,1.456],[.706,.552,.835,1.502],
  [.794,.512,.877,1.484],[.881,.448,.974,1.342]
];

export function bellyPlates(g,m){
  const paint=printedSkin('TD_Belly',drawContingencies);
  for(const side of [-1,1]){
    const point=(z,v,d=0)=>{
      const y=lerp(station(skirts,z,2),station(skirts,z,3),v);
      return [side*(station(skirts,z,1)+d-.057*(1-v)**4+.055*v),y,z];
    };
    const skin=surface(g,paint,84,12,(u,v)=>point(lerp(-.885,.881,u),v),side>0);
    skin.name='monster-contingency-plate';
    // Keep the printing off the inboard face even when imported double sided.
    surface(g,m.dark,84,12,(u,v)=>point(lerp(-.885,.881,u),v,-.003),side<0)
      .name='monster-black-skid-liner';
    const uv=skin.geometry.attributes.uv,p=skin.geometry.attributes.position;
    for(let i=0;i<uv.count;i++)uv.setXY(i,.5-side*p.getZ(i)/1.8,(p.getY(i)-.68)/.9);
    for(const edge of [0,1]){
      const rail=skirts.map(([z])=>point(z,edge,-.013));
      curve(g,m.glossBlack,rail,.014).name='monster-rolled-skid-edge';
      for(const [z] of skirts.slice(1,-1)){
        const a=point(z,edge?.889:.111,-.013),b=point(z,edge?.889:.111,.007);
        rod(g,m.satinMetal,a,b,.009,8).name='monster-skid-pin';
      }
    }
    for(const [z,x,y] of [[-.772,.37,.85],[-.125,.675,.775],[.706,.429,.865],[.422,.611,1.398]]){
      rod(g,m.dark,[side*x,y,z],point(z,z===.422?.905:.134,-.015),.018,10);
    }
  }
  // Turn the bottom lip into the skid under the engine and transmission.
  surface(g,m.dark,44,10,(u,v)=>{
    const z=lerp(-.885,.881,u);
    return [(2*v-1)*(station(skirts,z,1)-.053),station(skirts,z,2)-.023*Math.cos((v-.5)*Math.PI),z];
  },true).name='monster-belly-skid';
}

export function coolingPack(g,m){
  // The heat exchanger is inclined towards the opening. Orient the front
  // of the fans and their guards to its face, slightly above the X brace.
  const plane=(u,v,d)=>[-u,1.911+v*.940+d*.341,-1.922+v*.341-d*.940];
  relief(g,m.satinMetal,'grave-heat-exchanger',plane,roundRect(0,0,.836,.430,.034),-.097,0,.05);
  relief(g,m.glossBlack,'grave-cooling-core',plane,roundRect(0,0,.793,.393,.021),-.007,.004,.03);
  for(let i=0;i<40;i++){
    const x=(i-19.5)*.0189;
    rod(g,m.dark,plane(x,-.18,.005),plane(x,.18,.005),.0046,5);
  }
  for(const side of [-1,1]){
    const x=.193*side;
    turned(g,m.black,'grave-fan-shroud',plane,x,0,[
      [.190,.004],[.191,.054],[.184,.067],[.177,.067],[.174,.055],[.174,.003]
    ]);
    for(let i=0;i<9;i++){
      surface(g,m.dark,6,3,(u,v)=>{
        const a=i*Math.PI*2/9+(v-.5)*(.49-.14*u)-.4*u*u,r=lerp(.039,.169,u);
        return plane(x+r*Math.cos(a),r*Math.sin(a),.016+.023*v);
      }).name='grave-cooling-fan-blade';
    }
    for(let i=0;i<4;i++){
      const a=(i+.5)*Math.PI/2;
      rod(g,m.black,plane(x,0,.055),plane(x+.184*Math.cos(a),.184*Math.sin(a),.060),.009,8);
    }
    for(const r of [.085,.126,.165]){
      turned(g,m.satinMetal,'grave-fan-wire',plane,x,0,[[r+.002,.061],[r,.065],[r-.002,.061]]);
    }
    relief(g,m.black,'grave-cooling-motor',plane,oval(x,0,.053),.004,.070,.078);
    relief(g,m.satinMetal,'grave-cooling-center',plane,oval(x,0,.025,.025,18),.069,.073,.124);
    const outlet=plane(side*.377,.072,-.070);
    curve(g,m.black,[outlet,[-side*.418,2.013,-1.728],[-side*.340,1.986,-1.343],
      [-side*.238,1.692,-1.031],[-side*.246,1.514,-.998]],.028).name='grave-radiator-hose';
    for(const v of [-.135,.146]){
      rod(g,m.dark,plane(.384*side,v,-.052),[-side*.416,1.568,-2.115],.015);
    }
  }
}

export function pennant(g,m){
  // Short gathered flag, posed as cloth in a light wake. Keep the mast
  // under the roof height and both hems within the tail overhang.
  const fabric=printedSkin('TD_Pirate',drawFlag,true);
  const staff=t=>[-.260-.193*t,1.554+t*1.629,-2.124-.300*t];
  rod(g,m.black,staff(0),staff(1),.014).name='grave-mast';
  for(const t of [.053,.329]){
    const p=staff(t);
    rod(g,m.satinMetal,staff(t-.022),staff(t+.022),.022).name='grave-mast-clamp';
    rod(g,m.black,p,t>.3?[-.391,2.044,-1.901]:[-.437,1.502,-2.133],.017);
  }
  const sheet=(u,v)=>{
    const [x,y,z]=staff(.718+v*.273);
    const fold=Math.sin(9.45*u-1.80*v+.42)+.39*Math.sin(18.12*u+1.066*v);
    return [x-.27*u+.098*fold*Math.min(1,u*3),
      y-.082*u+.042*u*fold+.017*Math.sin(12*u),
      z-.528*u+.021*u*Math.sin(13*u-3*v)];
  };
  surface(g,fabric,38,21,sheet).name='grave-skull-flag';
  for(const v of [0,1]){
    const hem=Array.from({length:15},(_,i)=>sheet(i/14,v));
    curve(g,m.dark,hem,.003).name='grave-stitched-hem';
    rod(g,m.satinMetal,staff(.718+.273*v-.007),staff(.718+.273*v+.007),.018);
  }
}
