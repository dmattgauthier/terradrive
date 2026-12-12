// Mouldings and pressed front guards in the finished body's coordinate
// system. The brackets meet the fixed front frame, never the steering rack.
// Dimensions between visible bolt rows are photo estimates in metres.
import {T,box,lerp,surface,station,finishMaterial,rod} from './reference-vehicle-kit.mjs';
import {oval,relief} from './formed-trim.mjs';

const ease=T.MathUtils.smoothstep;
const fade=(z,a,b,r)=>ease(z,a,a+r)*(1-ease(z,b-r,b));
const bead=(x,w,t=.021)=>1-ease(Math.abs(x),w-t,w);

function panel(g,steel,rows,draw){
  // A single continuous pressing across all the depressions, with a
  // reverse sheet and closed sheared edges through the full bend.
  const start=rows[0][0],end=rows.at(-1)[0];
  const skin=(x,z,d=0)=>{
    const w=station(rows,z,1);
    const fold=ease(Math.abs(x)/w,.936,1)*station(rows,z,3);
    return [x,station(rows,z,2)+fold+draw(x,z)-d,z];
  };
  const point=(u,v,t)=>{
    const z=lerp(start,end,v);
    return skin((2*u-1)*station(rows,z,1),z,-t*.006);
  };
  const nx=100,nz=Math.ceil((end-start)/.010);
  for(const t of [0,1]){
    surface(g,steel,nx,nz,(u,v)=>point(u,v,t),!!t).name=t?'nose-guard-inner':'nose-guard-pressing';
    surface(g,steel,1,nz,(u,v)=>point(t,v,u),!t).name='nose-guard-fold';
    surface(g,steel,nx,1,(u,v)=>point(u,t,v),!t).name='nose-guard-end';
  }
  return skin;
}

function socket(g,m,map,x,z){
  relief(g,m.black,'nose-guard-washer',map,oval(x,z,.017,.017,18),-.004,.002,.07);
  relief(g,m.satinMetal,'nose-guard-bolt',map,oval(x,z,.010,.010,6),.001,.007,.087);
  relief(g,m.dark,'nose-guard-hex',map,oval(x,z,.004,.004,6),.006,.0075,.05);
}

// Paired cheeks with a folded heel and a transverse bolt through the frame.
function bracket(g,m,steel,map,x,z,railY,railX){
  const foot=map(x,z)[1],height=railY-foot;
  const sign=Math.sign(x);
  const span=Math.max(.088,2*Math.abs(x-railX)+.050);
  box(g,steel,[x,foot+.013,z],[span,.022,.095],.006).name='nose-guard-saddle';
  for(const s of [-1,1]){
    const xx=railX+s*.032;
    box(g,steel,[xx,foot+height*.5+.021,z],[.009,height+.042,.078],.004).name='nose-guard-cheek';
  }
  rod(g,m.dark,[railX-.046,railY,z],[railX+.046,railY,z],.017,20);
  rod(g,m.satinMetal,[railX+.045*sign,railY,z],[railX+.053*sign,railY,z],.011,6);
}

function trailGuard(g,m,steel,ford,axle,railY){
  const rows=ford?[
    [axle+.244,.278,.343,.010],[axle+.322,.344,.333,.016],
    [1.881,.367,.340,.022],[2.002,.417,.373,.028],
    [2.096,.482,.411,.024],[2.182,.539,.453,.010],[2.227,.484,.488,.005]
  ]:[
    [axle+.253,.266,.336,.016],[axle+.331,.366,.335,.016],
    [1.941,.399,.356,.033],[2.050,.433,.395,.044],
    [2.134,.449,.442,.020],[2.196,.421,.483,.006]
  ];
  const map=panel(g,steel,rows,(x,z)=>{
    const u=Math.abs(x);
    if(ford){
      const r=ease(z,1.781,2.159);
      return -.017*bead(u-.115-.039*r,.061+.027*r)*fade(z,1.773,2.167,.045)
        +.012*bead(u-.270,.040)*fade(z,1.811,1.930,.023)
        +.009*bead(u-.435,.048)*fade(z,2.108,2.200,.022);
    }
    return -.016*(bead(u,.046)+bead(u-.144,.046))*fade(z,1.837,2.144,.034)
      +.013*bead(u-.302,.055)*fade(z,1.840,2.159,.025);
  });
  for(const s of [-1,1]){
    const x=s*(ford?.270:.302);
    const z=axle+.388;
    bracket(g,m,steel,map,x,z,railY,s*.330);
    socket(g,m,map,x,z);
    if(ford){
      // Two wings return onto the lower edge of the modular steel bumper.
      socket(g,m,map,s*.435,2.151);
      box(g,steel,[s*.435,.479,2.151],[.063,.061,.065],.006).name='badlands-guard-pad';
      const xx=s>0?.183:-.228;
      for(const b of [-1,1]){
        box(g,steel,[xx+b*.023,.344,axle+.240],[.023,.009,.079],.004).name='badlands-fork-tab';
      }
      box(g,steel,[xx,.372,axle+.219],[.072,.036,.056],.008).name='badlands-fork-seat';
      rod(g,steel,[xx,.370,axle+.219],[s*.330,railY,axle+.243],.023,10);
      rod(g,m.dark,[xx,.338,axle+.217],[xx,.364,axle+.217],.011,12);
      socket(g,m,(u,v,d)=>[u,.339-d,v],xx,axle+.217);
    }else{
      for(const at of [2.018,2.116])socket(g,m,map,x,at);
      box(g,steel,[x,.459,2.081],[.071,.113,.153],.012).name='jl-guard-front-bracket';
    }
  }
}

function wagonGuard(g,m,steel,ev){
  // The rear lip of the EQ pressing overlaps the edge of the battery
  // protector. The raised 4x4 has a separate sump plate below its V8.
  const rows=ev?[
    [1.268,.362,.252,.006],[1.543,.353,.258,.015],[1.746,.373,.275,.020],
    [1.945,.418,.308,.019],[2.154,.513,.354,.011],[2.236,.545,.389,.003]
  ]:[
    [1.310,.262,.441,.024],[1.613,.318,.447,.034],[1.746,.374,.469,.034],
    [1.921,.415,.519,.037],[2.090,.456,.592,.024],[2.226,.515,.659,.004]
  ];
  const map=panel(g,steel,rows,(x,z)=>{
    const u=Math.abs(x);
    if(ev){
      const edge=bead(u-.239,.046)*fade(z,1.355,1.972,.046);
      return .009*edge+.005*bead(u,.108)*fade(z,1.426,1.910,.048);
    }
    // Recesses carry paired outer fixings and the second, inboard row.
    return .014*bead(u-.236,.054)*fade(z,1.445,1.930,.043)
      +.012*bead(u-.137,.062)*fade(z,1.535,1.933,.045)
      +.013*bead(u-.272,.065)*fade(z,1.962,2.150,.032);
  });
  for(const s of [-1,1]){
    bracket(g,m,steel,map,s*.323,1.766,ev?.397:.668,s*.384);
    for(const [x,z] of (ev?[[.239,1.442],[.239,1.774],[.324,2.027]]:
        [[.236,1.548],[.236,1.842],[.137,1.617],[.272,2.063]])){
      socket(g,m,map,x*s,z);
    }
    rod(g,steel,[s*.384,ev?.395:.666,1.788],[s*.356,ev?.419:.690,2.214],.035,8);
    rod(g,steel,map(s*.337,2.062,-.005),[s*.367,ev?.414:.683,2.062],.019,12);
  }
}

export function frontGuard(view,spec){
  const style=spec.bodyStyle;
  const trail=style==='bronco'||style==='jeep',ev=style==='g580';
  if(!trail&&!ev&&spec.gClassVariant!=='squared')return;
  const {body:g,materials:m}=view;
  const steel=finishMaterial(trail?'#272b2d':'#232629','satinMetal',.59,.40);
  steel.userData.automotiveOwner=style;
  if(trail)trailGuard(g,m,steel,style==='bronco',spec.wheelbase*.5,spec.clearance+.370);
  else wagonGuard(g,m,steel,ev);
}
