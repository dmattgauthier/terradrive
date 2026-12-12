// The side trim is fitted after the exterior and ride-height transforms,
// in metres above the tire contact plane. +Z forward, +X vehicle left.
import {T,lerp,smooth,surface,line} from './body-surface.mjs';
import {glassFace} from './cabin-hardware.mjs';
import {box} from './cabin-fitting.mjs';
import {oval,roundRect,relief,turned} from './formed-trim.mjs';

// Kick plates close the *end* of the footwell. The former box extended
// back to the seat, projecting across door pockets, armrests and handles.
export function kickPanel(g,m,s,{floor,top,face,wall,half,sill}){
  const height=top-floor;
  const rear=v=>face-.016-.063*(1-smooth(v,.026,.67));
  function skin(u,v,t=0){
    const shoulder=smooth(v,.035,.59);
    const z=lerp(rear(v),wall-.011,u);
    const x=lerp(sill-.006,half-.009,shoulder)-.010*Math.sin(Math.PI*u)*(1-shoulder);
    return [s*(x+t),floor+v*height,z];
  }
  surface(g,m.trim,6,14,skin,s<0).name='footwell-end-'+s;
  surface(g,m.trim,5,14,(u,v)=>{
    const p=skin(0,v,.026*u*u);
    p[2]-=.007*Math.sin(Math.PI*u);
    return p;
  },s>0);
  surface(g,m.trim,6,2,(u,v)=>skin(u,1,.026*v),s<0);
}

// Inner B post. Rows encode the lower mounting, beltline, roof rail,
// and the adjustable shoulder guide. The shell tapers independently of
// the belt, which hangs between its fasteners on an unoccupied seat.
// [y, x of inner face, z, half width, depth back toward skin]
const gelandewagen=[
  [.559,.711,-.291,.074,.045],[1.270,.797,-.291,.071,.085],
  [1.845,.785,-.291,.068,.067],1.553
];
const uprights={
  jeep:[[.605,.731,-.449,.059,.048],[1.190,.707,-.445,.050,.107],
        [1.792,.689,-.452,.049,.100],1.568],
  bronco:[[.617,.770,-.449,.064,.052],[1.225,.751,-.445,.059,.101],
          [1.814,.744,-.452,.058,.104],1.615],
  sedan:[[.374,.724,-.302,.063,.046],[.975,.746,-.300,.049,.052],
         [1.357,.642,-.299,.047,.038],1.204],
  van:[[.622,.854,.484,.116,.073],[1.454,.865,.480,.122,.077],
       [2.272,.787,.471,.118,.059],1.765],
  hummer:[[.624,.891,-.204,.061,.040],[1.421,.937,-.204,.067,.060],
          [1.901,.908,-.212,.055,.053],1.662],
  urus:[[.557,.772,-.293,.073,.074],[1.198,.839,-.292,.052,.053],
        [1.560,.692,-.219,.048,.056],1.362],
  g580:gelandewagen,g63:gelandewagen,g63six:gelandewagen
};

function shoulderBelt(g,m,s,[foot,belt,crown,height]){
  const at=(y,index)=>{
    const [a,b]=y<belt[0]?[foot,belt]:[belt,crown];
    return lerp(a[index],b[index],(y-a[0])/(b[0]-a[0]));
  };
  const face=(y,d=0,z=0)=>[s*(at(y,1)-d),y,at(y,2)+z];
  // Round both long edges into the rubber glazing seals. The half-width
  // of the flange against the steel stays narrower than the inner cap.
  for(const [i,a,b] of [[0,foot,belt],[1,belt,crown]]){
    surface(g,i===0?m.trim:m.fabric,16,5,(u,v)=>{
      const y=lerp(a[0],b[0],v),e=u*2-1,t=Math.abs(e);
      return face(y,-at(y,4)*t**7,at(y,3)*e*(1.10-.10*t**4-.25*t**12));
    },s<0).name=(i?'upper':'lower')+'-pillar-trim-'+s;
    for(const edge of [-1,1]){
      const seam=y=>face(y,-.27*at(y,4),edge*.866*at(y,3));
      line(g,m.black,[seam(a[0]),seam(b[0])],.003);
    }
  }
  const mount=(u,y,d)=>face(y,d,u*s);
  const plate=(mat,name,y,w,h,r,a,b)=>
    relief(g,mat,name+'-'+s,mount,roundRect(0,y,w,h,r,3),a,b,.10);
  plate(m.trim,'guide-recess',height+.007,.080,.180,.025,-.006,.004);
  plate(m.black,'height-track',height,.052,.153,.021,.003,.007);
  const lower=foot[0]+.052,upper=height-.031;
  plate(m.hide,'shoulder-guide',height,.070,.066,.013,.005,.031);
  plate(m.trim,'guide-button',height+.010,.045,.021,.006,.030,.036);
  for(let i=-1;i<=1;i++)line(g,m.black,[mount(-.012,height+.010+i*.004,.036),mount(.012,height+.010+i*.004,.036)],.0008);
  plate(m.black,'belt-base',lower,.072,.077,.014,-.005,.023);
  const dRing=[[-.026,.003],[-.032,-.012],[-.032,-.028],[-.026,-.034],
    [.026,-.034],[.032,-.028],[.032,-.012],[.026,.003]];
  line(g,m.hide,dRing.map(([z,y])=>face(height+y,.028,z)),.0045).name='belt-ring-'+s;
  const top=face(upper,.032),base=face(lower,.019,-.010);
  const web=(u,v,d=0)=>{
    const x=lerp(base[0],top[0],v),y=lerp(lower,upper,v);
    const bow=.012*Math.sin(Math.PI*v),camber=.0012*(1-(2*u-1)**2);
    return [x-s*(bow+camber+d),y,lerp(base[2],top[2],v)+(u-.5)*.046];
  };
  surface(g,m.hide,4,16,web,s<0).name='stowed-belt-'+s;
  for(const e of [0,1])line(g,m.trim,Array.from({length:13},(_,i)=>web(e,i/12)),.0008);
  // The loose tongue and keeper sit on the ribbon, away from the glass.
  const t=.32,clasp=(u,v,d)=>web(.5+s*u/.046,t+v/(upper-lower),d);
  relief(g,m.black,'belt-tongue-'+s,clasp,roundRect(0,0,.062,.031,.007),-.006,.006);
  relief(g,m.alloy,'belt-tab-'+s,clasp,roundRect(s*.035,-.011,.044,.020,.004),-.0008,.0016);
  relief(g,m.black,'belt-slot-'+s,clasp,roundRect(s*.048,-.011,.008,.011,.002),.0014,.0019);
}

// All door ornaments use the same inward-facing local frame. Positive
// depth projects into the cabin. Mirror both coordinates and winding.
function door(g,m,s,x){
  const pt=(z,y,d=0)=>[s*(x-d),y,z],map=(u,v,d)=>pt(s*u,v,d);
  const rim=(mat,name,loop,a,b,fillet=.07)=>
    relief(g,mat,name+'-'+s,pt,loop,a,b,fillet,s<0);
  const pad=(mat,name,z,y,w,h,r,a,b)=>
    rim(mat,name,roundRect(z,y,w,h,r,3),a,b);
  const bead=(mat,d,zy,r=.002)=>line(g,mat,zy.map(([z,y])=>pt(z,y,d)),r);
  function key(z,y,d,w=.020){
    pad(m.black,'lock',z,y,w,.025,.004,d-.002,d+.004);
    // Tumbled key cap with a tiny satin thumb bar.
    bead(m.alloy,d+.004,[[z-.004,y+.004],[z+.004,y+.004]],.0011);
  }
  function switches(z,y,d,count){
    box(g,m.piano,pt(z,y,d),[.059,.014,.139],.005).name='door-switch-pack-'+s;
    for(let i=0;i<count;i++){
      const u=d+(count>1?(i%2-.5)*.024:0),t=z+(count>2?((i>>1)-.5)*.049:0);
      box(g,m.trim,pt(t,y+.008,u),[.021,.012,.038],.003).rotation.x=-.10;
      box(g,m.alloy,pt(t+.010,y+.015,u),[.012,.002,.002]);
    }
  }
  // A satin draw lever stands clear of a dark bowl, with its own pivot.
  function release(z,y,d,w=.171){
    const a=z-w*.5,b=z+w*.5;
    rim(m.black,'release-pocket',[[a,y-.028],[b-.023,y-.033],[b,y+.007],
      [b-.008,y+.033],[a+.004,y+.033],[a-.005,y+.020]],d-.007,d+.004,.095);
    rim(m.alloy,'inside-release',[[a+.029,y],[b-.039,y-.022],[b-.015,y+.013],
      [b-.023,y+.020],[a+.027,y+.015],[a+.022,y+.007]],d+.002,d+.015,.14);
  }
  return {pt,map,rim,pad,bead,key,switches,release};
}

// A continuous ledge with an upturned black lip closes the gap from
// the inner moulding to the lower window seal. Inner shoulder rolls
// into the door. Outer edge stays behind the paint and weather strip.
function waist(g,m,s,rear,front,y,inset,outer){
  surface(g,m.trim,1,8,(u,v)=>{
    const a=Math.PI*v/2;
    return [s*(inset+(outer-inset)*(1-Math.cos(a))),y-.046*(1-Math.sin(a)),lerp(rear,front,u)];
  },s<0).name='window-ledge-'+s;
  line(g,m.black,[[s*outer,y+.003,rear],[s*outer,y+.003,front]],.006);
}

// Elastic storage mesh. Clip the two families of diagonals to a
// trapezoid before the panel mapping so every cord ends at the frame.
function net(g,m,s,door,z,y,width,height,ford){
  const {pt,rim}=door,shape=(u,v,d)=>pt(z+width*(u-.5)*lerp(.84,1,v),y+height*v,d);
  rim(m.black,'door-net-recess',[[z-.421*width,y],[z+.421*width,y],
    [z+.509*width,y+height],[z-.509*width,y+height]],-.002,.011,.027);
  const n=Math.round(width/.030),rise=height/.026;
  for(const k of [-1,1]){
    for(let i=1;i<n+rise;i++){
      const low=Math.max(0,(i-n)/rise),high=Math.min(1,i/rise);
      if(high-low<.025)continue;
      const p=v=>{
        const u=(i-rise*v)/n;
        return shape(k<0?1-u:u,v,.019+.012*Math.sin(v*Math.PI)+k*.0008);
      };
      line(g,m.cushion,Array.from({length:5},(_,j)=>p(lerp(low,high,j/4))),.0014);
    }
  }
  line(g,ford?m.contrast:m.hide,[shape(0,1,.021),shape(1,1,.021)],.005).name='door-net-binding-'+s;
  for(const u of [0,1]){
    line(g,m.trim,[0,.25,.5,.75,1].map(v=>shape(u,v,.017+.012*Math.sin(v*Math.PI))),.009);
    if(ford)for(const v of [.12,.5,.88])box(g,m.alloy,shape(u,v,.026+.012*Math.sin(v*Math.PI)),[.005,.007,.008],.002);
  }
  line(g,m.trim,[shape(0,0,.017),shape(1,0,.017)],.006);
}

function trailDoor(g,m,s){
  const ford=m.style==='bronco',x=ford?.801:.759,y=ford?1.238:1.187;
  const d=door(g,m,s,x),{rim,pad,bead,release,key}=d;
  pad(m.trim,'trail-card',.06,(.645+y)/2,.954,y-.645,.039,-.018,.001);
  waist(g,m,s,-.416,.540,y,x-.007,ford?.856:.813);
  if(ford){
    rim(m.cushion,'badlands-pad',[[-.376,1.045],[.157,1.044],[.394,1.132],
      [.478,1.210],[-.363,1.210],[-.404,1.170]],-.003,.021);
    pad(m.cushion,'trail-armrest',-.114,.989,.533,.084,.034,-.001,.097);
    bead(m.stitch,.097,[[-.327,1.004],[.112,1.004]],.00135);
    // Brushed diagonal bridge. The opening behind it remains empty.
    rim(m.alloy,'badlands-bridge',[[.065,.973],[.166,.972],[.302,1.127],
      [.254,1.141]],.054,.088);
    rim(m.trim,'badlands-grip',[[.071,.988],[.136,.988],[.277,1.126],
      [.257,1.133]],.084,.091);
    pad(m.black,'badlands-pivot',.259,1.128,.105,.061,.017,.003,.084);
    release(.147,1.132,.022,.152);
    for(const z of [.008,.039])key(z,1.134,.021,.028);
    net(g,m,s,d,.300,.697,.375,.195,true);
  }else{
    pad(m.hide,'rubicon-door-top',.029,1.114,.832,.116,.031,-.004,.014);
    pad(m.black,'rubicon-pull-surround',.138,1.075,.339,.098,.037,.003,.027);
    release(.188,1.079,.027,.182);
    for(const z of [.022,.056])key(z,1.079,.026,.029);
    pad(m.black,'jl-lower-grip',-.032,.954,.579,.087,.034,-.002,.076);
    pad(m.hide,'trail-armrest',-.073,.986,.466,.055,.019,.006,.097);
    bead(m.stitch,.096,[[-.279,.997],[-.253,1.001],[.127,1.001],[.145,.996]],.00125);
    bead(m.stitch,.014,[[-.354,1.157],[.349,1.157]],.00115);
    pad(m.hide,'jl-pull-end',.226,.978,.084,.106,.019,-.002,.087);
    pad(m.hide,'jl-grip',.170,.986,.194,.043,.015,.064,.097);
    net(g,m,s,d,.013,.684,.673,.169,false);
  }
}

// Small dark recesses on the speaker faces share a single indexed sheet.
// They follow the surface of the cone and the rolled edge of its bezel.
function vents(g,m,name,at,holes){
  const positions=[],indices=[],uv=[];
  for(const [x,y,r] of holes){
    const start=positions.length/3;
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3,u=x+r*Math.cos(a),v=y+r*Math.sin(a);
      positions.push(...at(u,v));uv.push(u,v);
      if(i>1)indices.push(start,start+i-1,start+i);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,m);mesh.name=name;g.add(mesh);
}

function hummerDoor(g,m,s,stock){
  const x=.918,{pad,rim,release,bead,switches,pt,key}=door(g,m,s,x);
  const light=stock.hummerInteriorAccent,bronze=m.contrast;
  bronze.metalness=.63;bronze.roughness=.32;
  pad(m.trim,'3x-door',.359,1.005,1.059,.799,.040,-.019,.002);
  waist(g,m,s,-.165,.890,1.412,.908,.998);
  // Lunar Shadow upper insert runs down around the outboard grab bar.
  rim(light,'3x-door-wing',[[-.158,1.084],[.273,.969],[.552,.961],[.805,1.226],
    [.781,1.359],[-.109,1.364],[-.158,1.348]],-.002,.020,.043);
  rim(m.black,'3x-inset',[[-.143,1.112],[.191,1.085],[.517,1.075],[.604,1.201],
    [.579,1.308],[.522,1.323],[-.140,1.323]],.015,.029,.041);
  release(.333,1.228,.030,.220);
  bead(bronze,.030,[[.232,1.275],[.491,1.275],[.518,1.251]],.0023);
  for(const y of [1.205,1.234])key(.171,y,.030,.038);
  // The middle of the bronze bridge is freestanding.
  for(const [z,y] of [[.534,1.267],[.487,1.071]])
    pad(m.hide,'3x-bridge-foot',z,y,.114,.073,.016,.013,.104);
  rim(bronze,'3x-grab',[[.437,1.046],[.538,1.047],[.583,1.294],[.492,1.288]],.074,.113,.12);
  rim(m.trim,'3x-grip',[[.463,1.057],[.504,1.069],[.551,1.281],[.513,1.269]],.110,.117);
  pad(bronze,'3x-armrest-edge',.178,1.027,.639,.081,.028,.006,.108);
  pad(light,'3x-armrest',.177,1.041,.635,.059,.022,.005,.114);
  pad(m.hide,'3x-bin-lip',.121,.875,.479,.177,.028,.002,.064);
  pad(m.trim,'3x-pocket',.090,.862,.391,.134,.021,.051,.069);
  switches(.354,1.070,.067,s>0?4:1);
  rim(m.cushion,'3x-speaker',[[.234,.686],[.720,.686],[.789,.757],[.766,.919],[.445,.920]],.001,.022,.07);
  const holes=[];
  for(let i=0;i<15;i++)for(let j=0;j<36;j++){
    const z=.309+(j+(i%2)*.5)*.011,y=.721+i*.0114;
    if(z>.298+(y-.71)*.96)holes.push([s*z,y,.0034]);
  }
  vents(g,m.black,'3x-grille-'+s,(u,v)=>pt(s*u,v,.0226),holes);
  for(let i=0;i<4;i++)bead(m.alloy,.024,[[.292+i*.027,.706],[.485+i*.027,.908]],.0022);
}

function urusDoor(g,m,s,stock){
  const {pad,rim,bead,release,switches,key}=door(g,m,s,.826),carbon=stock.doorCarbon;
  // Chamfered diagonal intersections pick up the instrument and air vent cuts.
  rim(m.fabric,'performante-panel',[[-.222,.788],[.159,.725],[.478,.864],
    [.500,1.073],[.433,1.120],[-.129,1.150],[-.224,1.110]],-.047,.016,.058);
  rim(carbon,'performante-carbon',[[-.207,.988],[.062,.910],[.364,.966],
    [.457,1.080],[.386,1.101],[-.152,1.132],[-.202,1.104]],.013,.025);
  bead(m.stitch,.026,[[-.183,.978],[.062,.901],[.366,.957],[.424,1.031]],.0017);
  rim(m.black,'performante-latch',[[-.016,1.011],[.028,.970],[.204,.970],
    [.267,1.057],[.237,1.073],[.022,1.072]],.023,.033);
  release(.111,1.024,.034,.201);
  for(const z of [.035,.066])key(z,1.084,.026,.027);
  pad(m.trim,'performante-arm',.020,.840,.532,.082,.027,-.001,.096);
  rim(m.fabric,'performante-pull',[[-.209,.820],[.156,.792],[.339,.930],
    [.289,.966],[-.189,.883],[-.218,.856]],.064,.104,.049);
  rim(m.hide,'performante-base',[[.204,.868],[.328,.917],[.331,.963],[.272,.959]],.001,.088);
  bead(m.stitch,.105,[[-.194,.856],[-.169,.866],[.153,.908],[.266,.931]],.00136);
  switches(.113,.899,.051,s>0?4:1);
  rim(m.hide,'performante-lower-bin',[[-.182,.559],[.269,.559],[.300,.669],
    [.186,.726],[-.182,.701]],-.024,.046);
  rim(carbon,'performante-bin-edge',[[-.172,.695],[.179,.712],[.222,.725],
    [.185,.743],[-.173,.718]],.019,.053,.130);
  // Upper door cap returns to the curved lower edge of the glass.
  surface(g,m.hide,24,7,(u,v)=>{
    const z=lerp(-.223,.483,u),a=v*Math.PI/2;
    return [s*lerp(.802,.886,1-Math.cos(a)),1.158-.054*z-.069*(1-Math.sin(a)),z];
  },s<0).name='window-ledge-'+s;
}

function cabOverDoor(g,m,s){
  const d=door(g,m,s,.897),{rim,pad,switches,release,bead}=d;
  pad(m.cushion,'npr-upper-pad',1.583,1.518,.746,.167,.028,-.009,.014);
  rim(m.trim,'npr-bridge',[[1.232,1.404],[1.722,1.397],[1.817,1.454],
    [1.817,1.491],[1.271,1.490]],-.007,.071);
  pad(m.hide,'npr-armrest',1.422,1.478,.332,.052,.017,.007,.076);
  switches(1.701,1.499,.040,s>0?2:1);
  release(1.552,1.556,.015);
  bead(m.trim,.016,[[1.255,1.594],[1.896,1.594]],.0028);
  rim(m.black,'npr-bin',[[1.249,1.319],[1.754,1.319],[1.706,1.391],[1.273,1.392]],-.008,.039);
}

function mercedesLiners(g,m,s){
  const old=m.style==='g63six',face=.737,upholstery=old?m.cushion:m.fabric;
  const {map,pt,pad,rim,bead,key,switches,release}=door(g,m,s,face);
  // The painted external window frames have curved corners. Include
  // their rubber channels and the padded A-post, out to the roof rail.
  const post=(u,v)=>{
    const z=lerp(.656,.404,v),x=lerp(.884,.843,v);
    return [s*(x-.065*u-.026*Math.sin(Math.PI*u)),lerp(1.264,1.846,v),z+.037*u];
  };
  surface(g,m.fabric,8,12,post,s<0).name='g-a-liner-'+s;
  surface(g,m.fabric,1,8,(u,v)=>[s*(.834-.296*v),1.784+.109*(1-(1-v)**5),
    lerp(-1.279,.441,u)],s<0).name='g-cantrail-'+s;
  surface(g,m.trim,1,6,(u,v)=>[s*(.847-.066*Math.sin(Math.PI*v/2)),1.777+.061*v,
    lerp(-1.279,.411,u)],s<0);
  for(const edge of [0,1])line(g,m.black,[post(edge,0),post(edge,1)],.007);
  for(const [rear,front,cap] of [[-.225,.641,.401],[-1.071,-.354,-.354]]){
    const seal=[[rear,1.332],[rear+.011,1.302],[rear+.043,1.284],[rear+.069,1.277],
      [front-.063,1.277],[front-.030,1.285],[front-.015,1.312],[front-.014,1.338],
      [cap-.005,1.726],[cap-.018,1.756],[cap-.052,1.778],[rear+.065,1.778],
      [rear+.028,1.767],[rear+.009,1.739],[rear,1.704],[rear,1.332]];
    line(g,m.black,seal.map(([z,y])=>[s*lerp(.864,.835,(y-1.277)/.501),y,z]),.009);
    const c=(rear+front)*.5,w=front-rear;
    waist(g,m,s,rear,front,1.271,.742,.861);
    // A broad sloping upper return meets the glazing ledge. Formerly the
    // inner face of the exterior paint was visible above the door card.
    surface(g,m.hide,1,10,(u,v)=>[
      s*(.724+.021*v-.009*Math.sin(v*Math.PI)),1.124+.113*v,lerp(rear,front,u)
    ],s<0).name='g-upper-return-'+s;
    pad(m.trim,'g-insert',c,1.042,w,.351,.027,-.025,.015);
    pad(m.piano,'g-upper-band',c,1.122,w-.024,.149,.028,.009,.024);
    const z=rear<-.4?-.692:.057,span=rear<-.4?.529:.509;
    // Quilting is a raised insert, keeping the valleys and the perimeter
    // welt present in grazing light from either side of the glass.
    surface(g,upholstery,36,14,(u,v)=>{
      const a=Math.PI*(6*u-2*v),b=Math.PI*(6*u+2*v);
      const loft=.007*Math.sqrt(Math.abs(Math.sin(a)*Math.sin(b)));
      return pt(z+(u-.5)*span,.846+.196*v,.021+loft);
    },s<0).name='g-quilting-'+s;
    bead(old?m.stitch:m.lamp,.024,[[rear+.040,1.012],[rear+.057,1.044],
      [rear+.088,1.053],[front-.052,1.053],[front-.024,1.080]],.0021);
    pad(upholstery,'g-armrest',z,.815,span+.048,.074,.024,-.012,.080);
    pad(m.hide,'g-arm-top',z,.835,span-.051,.046,.016,.015,.095);
    switches(z+.135,.862,.057,rear>-.4&&s>0?4:1);
    bead(old?m.stitch:m.lamp,.080,[[z-span*.45,.789],[z+span*.43,.789]],.0015);
    if(rear<-.4)release(z+.117,1.124,.025);
  }
  if(old){
    // The 2014 double cab has the earlier bright rectangular release
    // and four separate memory keys instead of the round metal tweeter.
    release(.179,1.123,.025,.184);
    for(let i=0;i<4;i++)key(-.133+i*.031,1.107,.025,.025);
    rim(m.alloy,'g-old-grip',[[.038,.847],[.103,.846],[.279,1.023],[.201,1.023]],.061,.081);
    pad(m.trim,'g-old-mount',.236,1.008,.112,.050,.014,.017,.076);
    return;
  }
  // Seat-shaped electric adjuster. The headrest, recliner and base
  // are three separate chrome paddles on the lacquered beltline rail.
  rim(m.alloy,'g-seat-base',[[-.064,1.111],[.033,1.111],[.046,1.127],[.031,1.137],
    [-.052,1.137],[-.068,1.131]],.023,.035);
  rim(m.alloy,'g-seat-back',[[-.109,1.162],[-.085,1.118],[-.068,1.119],[-.074,1.152],
    [-.090,1.167]],.023,.035);
  pad(m.alloy,'g-headrest',-.100,1.178,.043,.017,.006,.023,.032);
  for(let i=0;i<4;i++){
    const z=-.101+i*.037;
    pad(m.trim,'g-memory',z,1.087,.033,.023,.004,.024,.030);
    bead(m.alloy,.030,[[z-.006,1.091],[z+.006,1.091]],.0008);
  }
  release(.148,1.128,.024,.177);
  for(const ky of [1.103,1.134])key(.262,ky,.024,.028);
  const c=s*.324,y=1.135;
  turned(g,m.alloy,'g-speaker-rim-'+s,map,c,y,[[.057,.019],[.057,.025],[.054,.030],[.050,.031],[.048,.028]],{n:32});
  relief(g,m.alloy,'g-speaker-'+s,map,oval(c,y,.049,.049,32),.023,.029);
  const holes=[];
  // Burmester radial pattern. Turn each successive ring off the prior one.
  for(let i=1;i<=8;i++)for(let j=0;j<i*5;j++){
    const a=j*2*Math.PI/(i*5)+.13*i;
    holes.push([c+.0055*i*Math.cos(a),y+.0055*i*Math.sin(a),.0017]);
  }
  vents(g,m.black,'g-perforations-'+s,(u,v)=>map(u,v,.0296),holes);
}

// A stowed five-point belt for the centre-mounted bucket. The webbing
// follows the seat over the cushion and into the rotary cam. All five
// tails meet the same buckle. This geometry is visual only.
function raceHarness(g,m){
  const buckle=[0,2.232,.086],up=(u,v,d)=>[u,buckle[1]+d,buckle[2]-v];
  function strap(name,path,width,across){
    const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)),false,'centripetal');
    const at=(u,v)=>{
      const p=curve.getPoint(v),t=curve.getTangent(v);
      const side=across.clone().addScaledVector(t,-across.dot(t)).normalize();
      return p.addScaledVector(side,(u-.5)*width).toArray();
    };
    surface(g,m.hide,3,24,at).name='harness-'+name;
    for(const k of [.06,.94])line(g,m.cushion,Array.from({length:20},(_,i)=>at(k,i/19)),.00073);
  }
  for(const s of [-1,1]){
    const x=s*.114;
    const frame=(u,v,d)=>[x+u,2.569+v,-.057+d];
    relief(g,m.trim,'harness-eyelet-'+s,frame,roundRect(0,0,.087,.059,.016),-.097,.006);
    relief(g,m.black,'harness-slot-'+s,frame,roundRect(0,0,.069,.027,.011),.005,.008);
    strap('shoulder-'+s,[[x,2.439,-.516],[x,2.483,-.386],[x,2.558,-.187],
      [x,2.568,-.053],[x,2.539,-.028],[s*.086,2.371,-.025],
      [s*.065,2.264,-.018],[s*.044,2.228,.023],buckle],.053,new T.Vector3(-1,0,0));
    const slider=box(g,m.alloy,[s*.092,2.411,-.024],[.065,.036,.012],.004);
    slider.rotation.z=-s*.16;
    box(g,m.hide,[s*.092,2.410,-.016],[.052,.021,.010],.004).rotation.z=slider.rotation.z;
    strap('hip-'+s,[[s*.296,2.06,.012],[s*.282,2.142,.023],
      [s*.232,2.206,.053],[s*.135,2.214,.073],buckle],.064,new T.Vector3(0,0,-s));
    box(g,m.trim,[s*.291,2.080,.015],[.028,.044,.081],.005);
    box(g,m.alloy,[s*.116,2.22,.074],[.029,.010,.072],.003).rotation.y=-s*.12;
    box(g,m.hide,[s*.116,2.226,.074],[.016,.005,.062],.002).rotation.y=-s*.12;
  }
  strap('fifth',[[0,2.053,.342],[0,2.165,.336],[0,2.204,.290],
    [0,2.219,.142],buckle],.047,new T.Vector3(1,0,0));
  relief(g,m.alloy,'harness-latch',up,oval(0,0,.044),-.019,.005);
  relief(g,m.black,'harness-cam',up,oval(0,0,.037),.003,.012);
  relief(g,m.red,'harness-release',up,roundRect(0,0,.052,.020,.007),.011,.020);
}

// Three axle dials above the interior mirror. Directional keys flank
// the bezels, protected by the tubular rail across the top of the pod.
function tireConsole(g,m){
  const pod=new T.Group();pod.name='ctis-console';
  pod.position.set(0,1.836,.241);pod.rotation.x=-.503;g.add(pod);
  box(pod,m.trim,[0,0,.046],[.414,.084,.093],.013);
  box(pod,m.black,[0,0,.008],[.402,.076,.018],.006);
  const yellow=m.contrast.clone();
  yellow.color.set(0xf6bb16);
  for(const [i,key] of ['airFront','airMiddle','airRear'].entries()){
    const x=(1-i)*.105;
    const face=(u,v,d)=>[x-u,v,-d];
    turned(pod,m.alloy,'ctis-rim-'+i,face,0,0,
      [[.031,0],[.031,.004],[.029,.007],[.026,.006],[.026,.003]],{n:28});
    glassFace(pod,m,key,[x,0,-.0035],.052,.052);
    for(const v of [-1,1]){
      const button=(u,t,d)=>[x-.042-u,v*.014+t,-d];
      relief(pod,yellow,'ctis-button',button,oval(0,0,.009,.009,12),0,.009);
      line(pod,m.black,[[.004,-.002],[0,.003],[-.004,-.002]].map(([u,t])=>button(u,t*v,.0096)),.0008);
    }
  }
  for(const s of [-1,1]){
    box(pod,m.red,[s*.183,0,-.008],[.018,.044,.014],.003);
    box(pod,m.piano,[s*.183,-.007,-.017],[.012,.019,.006],.002);
  }
  line(pod,m.trim,[[-.197,.035,.008],[-.198,.035,-.012],[-.193,.035,-.023],
    [-.185,.035,-.027],[.185,.035,-.027],[.193,.035,-.023],[.198,.035,-.012],[.197,.035,.008]],.005);
}

function sprinterArmrest(g,m,s){
  const z=.921;
  box(g,m.trim,[s*.233,1.116,z],[.089,.074,.102],.014);
  box(g,m.fabric,[s*.191,1.119,z+.152],[.078,.065,.392],.027).name='w906-armrest-'+s;
  const at=(u,y,d)=>[s*(.153-d),y,z+s*u];
  relief(g,m.trim,'w906-pivot-'+s,at,oval(0,1.119,.026,.026,20),-.010,.006);
  relief(g,m.black,'w906-pivot-cap-'+s,at,oval(0,1.119,.017,.017,16),.005,.008);
}

export function doorLiners(parent,m,stock){
  const g=new T.Group();
  g.name='cabin-side-trim';
  parent.add(g);
  if(m.style==='g63six')g.position.set(0,.281,.655);
  if(m.style==='g63')g.position.y=.271;
  if(m.style==='monster')return raceHarness(g,m);
  if(m.style==='g63six')tireConsole(g,m);
  for(const s of [-1,1]){
    if(uprights[m.style])shoulderBelt(g,m,s,uprights[m.style]);
    switch(m.style){
    case 'jeep':case 'bronco':trailDoor(g,m,s);break;
    case 'hummer':hummerDoor(g,m,s,stock);break;
    case 'urus':urusDoor(g,m,s,stock);break;
    case 'earthcruiser':cabOverDoor(g,m,s);break;
    case 'g580':case 'g63':case 'g63six':mercedesLiners(g,m,s);break;
    case 'subaru22b':door(g,m,s,.718).switches(.153,.659,.042,s<0?2:1);break;
    case 'van':sprinterArmrest(g,m,s);break;
    }
  }
}
