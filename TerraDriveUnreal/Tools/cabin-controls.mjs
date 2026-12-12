import {aimMirrors} from './driving-mirrors.mjs';
import {box} from './cabin-fitting.mjs';
import {T,surface,line,curve,lerp} from './body-surface.mjs';
import {oval,roundRect,relief} from './formed-trim.mjs';
import {inscription} from './casting.mjs';
import {gauges} from './dashboard-art.mjs';
import {cabinMaterials,glassFace,dial,toward,switchBank,rotary,turbine,register} from './cabin-hardware.mjs';
import {steeringWheel} from './handwheel.mjs';

// Measured in the finished local body, Y up and positive Z forward.
// The driver looks toward +Z so positive X points to the driver's left.
// Positions are metres, wheel inclination and lock-to-lock turns are
// visual estimates. The source of road-wheel steer stays in TerraVehicle.
export const cabins={
  jeep:       {hub:[.400,1.178,.078],eye:[.268,.410,-10,89],radius:.176,tilt:22,turns:3.55},
  bronco:     {hub:[.420,1.210,.078],eye:[.268,.410,-10,89],radius:.176,tilt:22,turns:3.12},
  sedan:      {hub:[.389,.920,.448],eye:[.209,.399,-10,90],radius:.172,tilt:21,turns:2.4},
  van:        {hub:[.462,1.347,1.518],eye:[.235,.421,-9,92],radius:.188,tilt:33,turns:3.9},
  hummer:     {hub:[.488,1.294,.441],eye:[.222,.449,-9,90],radius:.181,tilt:21,turns:3.1},
  urus:       {hub:[.400,.969,.032],eye:[.232,.452,-10,88],radius:.175,tilt:19,turns:2.38},
  earthcruiser:{hub:[.510,1.532,1.744],eye:[.26,.392,-9,94],radius:.202,tilt:39,turns:4.4},
  g580:       {hub:[.400,1.169,.165],eye:[.288,.426,-10,90],radius:.178,tilt:19,turns:3.1},
  g63:        {hub:[.400,1.433,.165],eye:[.295,.422,-9,90],radius:.178,tilt:19,turns:3.1},
  g63six:     {hub:[.400,1.400,.812],eye:[.327,.419,-9,91],radius:.177,tilt:24,turns:3.55},
  monster:    {hub:[0,2.465,.343],eye:[.265,.333,-9,94],radius:.156,tilt:22,turns:1.45},
  subaru22b:  {hub:[-.342,.837,.226],eye:[.215,.391,-9,89],radius:.168,tilt:21,turns:2.7}
};

// The rectangular TFT panels share the same three atlas regions and
// material as the older mechanical clusters. Keep their edges contiguous.
function wide(g,m,[x,y,z],height,left,centre,right){
  const panel=(id,dx,w,span)=>glassFace(g,m,id,[x+dx,y,z],w,height,
    {rectangle:true,radius:.001,clip:Math.max(0,(span-232*w/height)*.5)});
  panel('left',(centre+left)*.5,left,232);
  panel('speed',0,centre,480);
  panel('right',-(centre+right)*.5,right,232);
}

function pair(g,m,[x,y,z],r,offset,{classic=false,digital=false,depth=.019}={}){
  const coupe=m.style==='subaru22b';
  const w=coupe?.316:2*(offset+r+.013),h=2*r+.025;
  if(!digital){
    box(g,m.trim,[x,y,z+.049],[w+.021,h+.015,.093],.024).name=
      m.style==='g63six'?'g63-six-analogue-instrument-binnacle':'cabin-instrument-shroud';
    box(g,m.black,[x,y,z+.005],[w,h,.012],.005);
    // A curved hood casts a shadow on the recess.
    surface(g,m.hide,36,6,(u,v)=>[x+(u-.5)*w,
      y+h*(.405+.115*Math.sin(Math.PI*u)),z+.052-v*(.052+depth)],true);
  }
  for(const s of [-1,1]){
    const u=x+s*offset-(coupe?.041:0);
    dial(g,m,[u,coupe&&s<0?y-.007:y,z-.003],r,s<0,!digital&&m.style!=='sedan');
  }
  if(!classic){
    const gap=2*(offset-r)-.011;
    glassFace(g,m,'speed',[x,y,z-.003],gap,r*1.78,{clip:gap<r*1.6?149:110});
  }
}
function screen(g,m,center,w,h,id='radio',tilt=0){
  const a=new T.Group();
  a.position.set(...center);a.rotation.x=tilt;g.add(a);
  box(a,m.piano,[0,0,.015],[w+.029,h+.023,.029],.010);
  glassFace(a,m,id,[0,0,-.001],w,h,{radius:.005});
  return a;
}

// A closed toe board and carpet return meet below the knee pad. Keep
// them inboard of the wheel tubs at the corners of the footwell.
function footwell(g,m,cfg,params){
  const [floor,top,face,wall,half,sill,matStart]=params;
  const x=cfg.hub[0],sedan=m.style==='sedan',sport=m.style==='urus';
  const truck=m.style==='earthcruiser',coupe=m.style==='subaru22b';
  const bottom=top-(truck?.18:.225),depth=wall-face;
  const panel=box(g,m.trim,[0,top-.11,face+depth/2],[half*2,.231,depth],.035);
  panel.name='cabin-knee-return';
  box(g,m.black,[0,(bottom+floor)/2,wall-.012],[half*2,bottom-floor+.04,.037],.012).name='cabin-firewall';
  box(g,m.fabric,[0,floor-.009,(matStart+wall)/2],[sill*2,.023,wall-matStart],.009).name='cabin-carpet';
  for(const s of [-1,1]){
    const foot=wall-.108;
    box(g,m.black,[s*Math.abs(x),floor+.005,foot-.077],[.277,.010,.348],.004);
    for(let i=-8;i<=8;i++)box(g,m.hide,[s*Math.abs(x)+i*.014,floor+.011,foot-.072],[.004,.004,.287]);
    if(sport)for(let i of [-1,1])line(g,m.contrast,[[s*.40+i*.137,floor+.011,foot-.24],[s*.40+i*.137,floor+.011,foot+.068]],.002);
    const outer=lerp(half,sill,.47);
    box(g,m.trim,[s*outer,top-.155,(matStart+wall)/2],[.034,.313,wall-matStart],.014);
  }
  if(!truck){
    const glove=[-Math.sign(x)*.437,bottom+.112,face-.006];
    relief(g,m.hide,'cabin-glovebox',toward(glove),roundRect(0,0,.401,.162,.023),-.006,.004,.057);
    box(g,m.black,[glove[0],glove[1]+.027,glove[2]-.010],[.102,.031,.014],.006);
    box(g,sedan||sport?m.alloy:m.trim,[glove[0],glove[1]+.034,glove[2]-.018],[.094,.012,.007],.003);
  }
  const z=wall-.087;
  for(const [dx,w,h] of [[-.090,.042,.109],[.020,coupe?.059:.087,.061],...(coupe?[[.130,.059,.061]]:[])]){
    const at=[x+dx,floor+.10,z];
    line(g,m.black,[[x+dx,bottom+.012,wall-.068],at],.012);
    const pedal=new T.Group();pedal.position.set(...at);pedal.rotation.x=.44;g.add(pedal);
    box(pedal,coupe||sport||m.style==='g63'?m.alloy:m.hide,[0,0,0],[w,h,.016],.006);
    for(let j=0;j<6;j++)box(pedal,m.trim,[0,(j-2.5)*h*.14,-.009],[w*.81,h*.045,.004]);
  }
}

function trail(g,m,cfg){
  const ford=m.style==='bronco',x=cfg.hub[0],belt=ford?1.225:1.19,y=belt+.020;
  glassFace(g,m,'radio',[0,belt-(ford?.057:.003),.288],ford?.270:.290,ford?.168:.122);
  if(ford){
    box(g,m.trim,[x,y,.312],[.342,.142,.101],.021);
    box(g,m.black,[x,y,.261],[.328,.123,.012],.005);
    dial(g,m,[x+.0782,y+.002,.252],.04335);
    glassFace(g,m,'speed',[x-.0187,y+.002,.252],.09775,.0833,{clip:104,radius:.001});
    glassFace(g,m,'right',[x-.098175,y+.002,.252],.0612,.0833,{rectangle:true,clip:31,radius:.001});
    switchBank(g,m,[0,belt-.274,.272],.163,6,3);
    inscription(g,m.trim,'bronco-dash-type',toward([-.459,1.125,.317]),'BRONCO',.28,.034,
      {depth:.0025,bevel:.00041});
  }else{
    pair(g,m,[x,y,.262],.046,.092);
    switchBank(g,m,[0,belt-.212,.279],.227,7,3);
    box(g,m.red,[.080,.870,.256],[.057,.038,.020],.008);
    for(const s of [-1,1])box(g,m.black,[.080+s*.014,.870,.243],[.019,.012,.009],.003);
  }
  footwell(g,m,cfg,[.568,.904,.348,.628,.724,.670,.056]);
  return [x,belt-.109,.386];
}

function civic(g,m,cfg){
  const x=cfg.hub[0];
  pair(g,m,[x,.98,.660],.048,.084);
  screen(g,m,[0,1.052,.720],.158,.087);
  box(g,m.black,[0,.990,.745],[.198,.039,.045],.008);
  for(const s of [-1,1])rotary(g,m,[s*.083,1.009,.716],.008);
  switchBank(g,m,[0,.99,.714],.146,5);
  // The long honeycomb panel is a single perforated strip in a bright rail.
  const strip=toward([0,.902,.667]);
  for(const y of [-.033,.033])box(g,m.alloy,strip(0,y,0),[1.286,.0037,.012],.0016);
  box(g,m.black,strip(0,0,-.008),[1.29,.064,.014],.004);
  const all=[],indices=[];
  for(let j=-2;j<=2;j++)for(let i=-57;i<=57;i++){
    const x=(i+(j%2)*.5)*.011;
    if(x<-.166&&x>-.588)continue;
    const id=all.length/3;
    for(let a=0;a<6;a++)for(const r of [.007,.00555]){
      const t=(a+.5)*Math.PI/3;
      all.push(...strip(x+r*Math.cos(t),j*.010+r*Math.sin(t),.0002));
    }
    for(let a=0;a<6;a++){
      const p=id+a*2,q=id+(a+1)%6*2;
      indices.push(p,q,p+1,q,q+1,p+1);
    }
  }
  const cells=new T.BufferGeometry();
  cells.setAttribute('position',new T.Float32BufferAttribute(all,3));
  cells.setIndex(indices);cells.computeVertexNormals();
  const grille=new T.Mesh(cells,m.alloy);grille.name='civic-honeycomb-air-register';g.add(grille);
  for(const x of [-.60,-.105,.09,.60])box(g,m.piano,strip(x,0,.009),[.018,.024,.030],.006);
  box(g,m.piano,strip(0,0,.002),[.040,.048,.012],.003);
  line(g,m.red,[[-.010,-.007],[0,.010],[.010,-.007],[-.010,-.007]].map(v=>strip(...v,.01)),.0016);
  box(g,m.piano,[0,.817,.686],[.340,.082,.071],.025);
  switchBank(g,m,[0,.790,.645],.206,6);
  for(const x of [-.107,0,.107])rotary(g,m,[x,.827,.642],.022);
  footwell(g,m,cfg,[.324,.804,.704,.841,.673,.675,.345]);
  return [x,.829,.793];
}

function sprinter(g,m,cfg){
  const x=cfg.hub[0];
  pair(g,m,[x,1.404,1.719],.049,.088);
  for(const s of [-1,1]){
    box(g,m.alloy,[s*.279,1.381,1.763],[.044,.254,.030],.009);
    for(let j=0;j<5;j++)box(g,m.trim,[s*.115,1.347+j*.021,1.711],[.028,.015,.009],.004);
    rotary(g,m,[s*.112,1.317,1.707],.013);
  }
  box(g,m.piano,[0,1.391,1.736],[.292,.181,.039],.011);
  glassFace(g,m,'radio',[0,1.390,1.714],.185,.077);
  switchBank(g,m,[0,1.327,1.714],.151,6);
  for(const x of [-.094,0,.094])rotary(g,m,[x,1.232,1.734],.028);
  switchBank(g,m,[0,1.157,1.748],.268,7,3);
  return [x,1.274,1.851];
}

function hummer(g,m,cfg){
  const x=cfg.hub[0];
  // 3X has two separated light displays, a horizontal passenger recess,
  // a toggle row, and a narrow second opening below the centre stack.
  box(g,m.piano,[x,1.347,.731],[.349,.163,.048],.014);
  wide(g,m,[x,1.334,.699],.104,.080,.120,.080);
  screen(g,m,[0,1.353,.686],.309,.149);
  glassFace(g,m,'climate',[0,1.242,.683],.303,.046);
  box(g,m.black,[0,1.215,.709],[.343,.132,.043],.012);
  switchBank(g,m,[0,1.188,.676],.302,7,3);
  for(const x of [-.157,.157])rotary(g,m,[x,1.259,.679],.014);
  register(g,m,[0,1.116,.682],.303,.067);
  register(g,m,[.803,1.291,.706],.081,.154,true);
  register(g,m,[-.807,1.291,.706],.081,.154,true);
  box(g,m.trim,[-.461,1.262,.704],[.497,.049,.025],.009);
  box(g,m.black,[-.461,1.261,.693],[.464,.033,.009],.004);
  for(const dy of [-.010,0,.010])box(g,m.trim,[-.461,1.261+dy,.686],[.449,.002,.007]);
  box(g,m.trim,[0,1.010,.526],[.368,.216,.406],.026);
  box(g,m.piano,[0,1.075,.472],[.320,.114,.292],.019);
  const lever=box(g,m.hide,[.083,1.111,.260],[.085,.061,.150],.021);
  lever.rotation.x=-.19;
  for(let j=0;j<4;j++)box(g,j===0?m.red:m.alloy,[.083+j*.011,1.145,.274],[.005,.005,.011]);
  box(g,m.hide,[0,1.033,-.196],[.304,.103,.36],.032);
  box(g,m.black,[0,1.084,-.196],[.11,.005,.291],.002);
  footwell(g,m,cfg,[.57,1.205,.753,.978,.854,.812,.237]);
  return [x,1.190,.809];
}

function performante(g,m,cfg){
  const x=cfg.hub[0];
  box(g,m.piano,[x,1.029,.261],[.343,.128,.036],.017);
  // Put the large rev dial in the middle, consumption on its left
  // and the two slope instruments on its right.
  glassFace(g,m,'speed',[x+.0799,1.023,.239],.0731,.0867,{clip:142,radius:.001});
  glassFace(g,m,'left',[x,1.023,.239],.0867,.0867,{rectangle:true,radius:.001});
  glassFace(g,m,'right',[x-.0799,1.023,.239],.0731,.0867,{rectangle:true,clip:18,radius:.001});
  // Dash crown behind the four cast hexagonal outlets.
  surface(g,m.fabric,64,24,(u,v)=>{
    const x=lerp(-.855,.855,u);
    return [x,1.088-.045*x*x+.029*Math.sin(v*Math.PI),lerp(.29,.975,v)];
  },true);
  box(g,m.trim,[0,.93,.396],[1.59,.147,.198],.022);
  // Continue both edges of the panel to the windscreen and door caps.
  // The floor closes against the inner face of each leather card.
  for(const s of [-1,1]){
    box(g,m.fabric,[s*.809,1.044,.51],[.087,.062,.435],.017);
    box(g,m.trim,[s*.825,.582,-.003],[.059,.290,1.116],.025);
    box(g,m.hide,[s*.776,.489,-.038],[.100,.047,1.138],.017);
    box(g,m.fabric,[s*.814,.913,-.21],[.045,.169,.612],.018);
    curve(g,m.stitch,[[s*.790,.948,.065],[s*.790,.951,-.231],[s*.790,.963,-.483]],.0014);
    box(g,m.trim,[s*.785,.853,-.21],[.073,.053,.390],.019);
    box(g,m.alloy,[s*.782,.965,-.034],[.020,.023,.137],.007);
  }
  curve(g,m.stitch,[[-.766,1.057,.289],[-.52,1.078,.287],[0,1.088,.287],[.197,1.084,.287],[.228,1.112,.287],[.396,1.146,.287],[.607,1.128,.287],[.758,1.061,.287]],.0013);
  for(const s of [-1,1]){
    box(g,m.alloy,[s*.195,.867,.203],[.014,.154,.047],.005).rotation.x=.45;
    for(const y of [.920,.942,.963])box(g,m.lamp,[s*.171,y,.220],[.007,.004,.004]);
  }
  screen(g,m,[0,.94,.202],.285,.086,'radio',.35);
  screen(g,m,[0,.849,.108],.259,.068,'climate',.83);
  box(g,m.trim,[0,.807,.178],[.305,.086,.105],.014).rotation.x=.83;
  switchBank(g,m,[0,.89,.157],.286,9,4);
  for(const s of [-1,1])rotary(g,m,[s*.135,.839,.076],.014);
  footwell(g,m,cfg,[.473,.922,.315,.546,.767,.768,.104]);
  return [x,.919,.401];
}

function expedition(g,m,cfg){
  const x=cfg.hub[0];
  pair(g,m,[x,1.590,1.908],.052,.088,{classic:true});
  glassFace(g,m,'speed',[x,1.625,1.905],.059,.0285,{radius:.002});
  for(const x of [-.751,.256,.777])register(g,m,[x,1.489,1.914],.085,.179,true);
  box(g,m.black,[0,1.508,1.912],[.355,.137,.022],.009);
  box(g,m.black,[0,1.562,1.889],[.274,.035,.025],.008);
  screen(g,m,[0,1.489,1.885],.192,.043);
  for(const x of [-.114,.114])rotary(g,m,[x,1.487,1.883],.014);
  for(const x of [-.077,0,.077])rotary(g,m,[x,1.387,1.889],.023);
  switchBank(g,m,[0,1.328,1.914],.208,6,0);
  box(g,m.trim,[0,1.309,1.976],[.436,.200,.160],.017);
  for(const s of [-1,1]){
    switchBank(g,m,[.510+s*.186,1.473,1.918],.057,2);
    switchBank(g,m,[.510+s*.186,1.550,1.918],.057,2);
  }
  box(g,m.trim,[0,1.349,1.581],[.411,.146,.444],.036);
  box(g,m.black,[.119,1.423,1.605],[.139,.009,.235],.004);
  line(g,m.alloy,[[.125,1.423,1.575],[.125,1.549,1.604]],.009);
  box(g,m.hide,[.125,1.564,1.625],[.077,.057,.080],.015).rotation.x=-.21;
  for(let j=0;j<6;j++)box(g,j===0?m.red:m.alloy,[.069,1.430,1.682-j*.025],[.011,.004,.004]);
  footwell(g,m,cfg,[1.068,1.362,1.962,2.151,.768,.578,1.526]);
  return [x,1.376,2.039];
}

function mercedes(g,m,cfg){
  const classic=m.style==='g63six',ev=m.style==='g580',x=cfg.hub[0];
  const rise=ev?0:classic?.281:.271,z=classic?.655:0;
  const panel=new T.Group();
  panel.position.set(0,rise,z);g.add(panel);
  if(classic){
    pair(panel,m,[x,1.140,.351],.049,.084);
    glassFace(panel,m,'radio',[-.045,1.264,.394],.286,.146);
    box(panel,m.trim,[x,1.047,.409],[.341,.102,.113],.017);
    // Upper shell follows the arch rather than an oversized second screen.
    surface(panel,m.fabric,56,8,(u,v)=>[x+(u-.5)*.336,
      1.196+.036*Math.sin(u*Math.PI)-.013*v,.34+.201*v],true);
    for(const x of [-.683,-.145,.091,.683])register(panel,m,[x,1.057,.336],.127,.074);
    switchBank(panel,m,[-.025,1.056,.327],.103,3);
    box(panel,m.piano,[-.035,.912,.344],[.292,.179,.060],.016);
    for(const y of [.894,.931,.972])switchBank(panel,m,[-.035,y,.30],.249,8);
    for(const x of [.070,-.127])rotary(panel,m,[x,.841,.299],.021);
  }else{
    // The two 12.3-inch screens share a single housing.
    box(panel,m.piano,[.187,1.203,.430],[.804,.189,.060],.019).name='gclass-modern-widescreen-frame';
    for(const x of [.398,.002])box(panel,m.black,[x,1.204,.398],[.364,.151,.009],.004);
    if(ev)wide(panel,m,[x,1.184,.387],.098,.098,.088,.098);
    else pair(panel,m,[x,1.184,.390],.049,.093,{digital:true});
    glassFace(panel,m,'radio',[.002,1.204,.390],.35,.143);
    for(const x of [-.685,-.171,.171,.685])turbine(panel,m,[x,1.042,.338],.059);
    box(panel,m.black,[0,1.043,.327],[.188,.086,.027],.011);
    switchBank(panel,m,[0,1.042,.305],.157,3);
    for(const y of [.955,.898])switchBank(panel,m,[0,y,.290],.326,y>.929?8:10);
    if(!ev){
      const at=toward([0,.904,.257]);
      relief(panel,m.alloy,'amg-clock',at,oval(0,0,.027),-.025,.001);
      relief(panel,m.black,'amg-clock-face',at,oval(0,0,.024),0,.0014);
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        line(panel,m.alloy,[at(.019*Math.cos(a),.019*Math.sin(a),.002),at(.022*Math.cos(a),.022*Math.sin(a),.002)],.0007);
      }
      line(panel,m.lamp,[at(-.011,.006,.002),at(0,0,.002),at(.015,.011,.002)],.0012);
    }
  }
  box(panel,m.trim,[0,1.014,.417],[1.549,.152,.157],.022);
  const pad=classic?m.cushion:m.trim;
  box(panel,pad,[-.449,1.044,.337],[.397,.112,.049],.014);
  line(panel,m.alloy,[[-.630,1.026,.318],[-.618,1.026,.258],[-.296,1.026,.258],[-.279,1.026,.318]],.014);
  box(panel,m.hide,[-.457,1.026,.253],[.271,.040,.041],.010);
  for(const s of [-1,1]){
    if(classic){
      for(const zc of [-.068,-.734]){
        surface(panel,m.cushion,48,16,(u,v)=>{
          const a=(u*6-v*2)*Math.PI,b=(u*6+v*2)*Math.PI;
          const puff=.007*Math.sqrt(Math.abs(Math.sin(a)*Math.sin(b)));
          return [s*(.722-puff),.836+.205*v,zc+(u-.5)*.602];
        },s<0);
        box(panel,m.cushion,[s*.718,.809,zc],[.069,.066,.604],.016);
        box(panel,m.trim,[s*.687,.824,zc],[.048,.037,.419],.008);
        box(panel,m.alloy,[s*.695,.979,zc+.184],[.030,.027,.102],.008);
      }
    }
    const a=[s*.76,1.1,.397],b=[s*.74,1.107,-.405];
    line(panel,classic?m.stitch:m.lamp,[a,b],.00165);
    if(!classic)line(panel,m.lamp,[[s*.755,1.108,.344],[s*.29,1.108,.344]],.0017);
    box(panel,m.alloy,[s*.672,.839,.138],[.017,.044,.212],.007);
    box(panel,m.trim,[s*.677,.841,.116],[.031,.066,.165],.011);
  }
  // Raised transmission tunnel, narrow switch console and palm rest.
  box(panel,m.trim,[0,.779,.12],[.341,.218,.48],.032);
  box(panel,m.piano,[0,.878,.07],[.298,.038,.421],.014).rotation.x=.091;
  box(panel,m.hide,[0,.906,.027],[.103,.056,.132],.023).rotation.x=-.34;
  for(const s of [-1,1])for(let i=0;i<5;i++){
    box(panel,m.trim,[s*.10,.904+i*.003,.010+i*.032],[.046,.013,.026],.005);
    box(panel,m.alloy,[s*.10,.912+i*.003,.010+i*.032],[.017,.002,.004]);
  }
  footwell(panel,m,cfg,[.579,.996,.360,.672,.749,.637,-.017]);
  // Follow the steering shaft down to the fixed cross-dash support
  // after setting the hub and driver's eye above the parked blades.
  const support=.471+z;
  return [x,cfg.hub[1]-(support-cfg.hub[2])*Math.tan(cfg.tilt*Math.PI/180),support];
}

function raceCab(g,m){
  // Keep the bezel between the wheel and the cross tube. The alloy
  // foot must meet the back of the pod instead of crossing the dial.
  // Move the analogue tach just left of the upright spoke. The red
  // shift lights and the digital race display stay on the cage.
  const frame=toward([.075,2.492,.524]);
  relief(g,m.black,'tach-pod',frame,oval(0,0,.057),-.063,.003);
  dial(g,m,[.075,2.492,.518],.042);
  const right=new T.Group();
  g.add(right);right.position.set(-.337,2.498,.327);right.rotation.y=-.39;
  box(right,m.hide,[0,0,0],[.284,.152,.041],.014);
  box(right,m.black,[0,0,-.021],[.254,.118,.006],.002);
  glassFace(right,m,'speed',[.058,0,-.026],.115,.094,{clip:91});
  dial(right,m,[-.056,0,-.026],.049,true,false);
  for(const s of [-1,1]){
    line(g,m.alloy,[[-.341+s*.076,2.49,.349+s*.031],[-.341+s*.076,2.438,.470]],.012);
    // Light pods bolt to the roll-cage cross tube inside the laid-back glass.
    line(g,m.black,[[s*.522,2.435,.47],[s*.522,2.529,.450],[s*.501,2.680,.335]],.013);
    for(let j=0;j<9;j++){
      const x=s*(.522-j*.0027),y=2.537+j*.017,z=.426-j*.01291;
      box(g,m.black,[x,y,z],[.026,.021,.023]).rotation.x=-.645;
      box(g,j<5?m.contrast:m.red,[x,y-.008,z-.011],[.017,.012,.006]).rotation.x=-.645;
    }
  }
  switchBank(right,m,[0,-.111,0],.206,6,5);
  // Seat-side shifter, console bracket and guarded main switches.
  box(right,m.trim,[0,-.154,.033],[.261,.163,.066],.009);
  box(right,m.red,[-.091,-.161,-.019],[.044,.033,.031],.004);
  line(right,m.alloy,[[.066,-.227,0],[.054,-.124,-.131]],.010);
  box(right,m.hide,[.054,-.115,-.132],[.043,.059,.055],.014);
  // Tapered foot box, pedal tray, remote release and inboard wiring.
  box(g,m.trim,[0,2.033,.667],[.638,.055,.365],.016);
  box(g,m.trim,[0,2.189,.825],[.618,.335,.037],.012).rotation.x=.061;
  for(const s of [-1,1]){
    box(g,m.hide,[s*.318,2.185,.652],[.018,.330,.393],.006);
    const pedal=box(g,m.alloy,[s*.112,2.165,.716],[.104,.149,.012],.005);
    pedal.rotation.x=.26;
    for(let j=-3;j<=3;j++)box(g,m.black,[s*.112,2.165+j*.015,.709+j*.004],[.077,.005,.004]);
    curve(g,m.black,[[s*.521,2.438,.450],[s*.497,2.334,.457],[s*.414,2.280,.514],[s*.317,2.254,.620]],.008);
  }
  line(g,m.alloy,[[0,2.325,.618],[0,2.330,.82]],.043);
  line(g,m.alloy,[[.075,2.470,.571],[.075,2.409,.480]],.011);
  return [0,2.325,.618];
}

function coupe(g,m,cfg){
  const x=cfg.hub[0];
  pair(g,m,[x,.899,.412],.045,.0525,{classic:true});
  // Fuel and coolant both sit outboard of the rev counter, on its left.
  glassFace(g,m,'speed',[x+.111,.883,.408],.080,.0387,{radius:.003});
  for(let j=0;j<6;++j){
    box(g,m.black,[x+.064,.864+j*.008,.407],[.006,.004,.002],.0006);
  }
  for(const u of [-.135,-.116,-.097,-.078]){
    box(g,m.black,[x+u,.846,.408],[.015,.005,.002],.001);
  }
  box(g,m.trim,[0,.710,.451],[.287,.215,.111],.017);
  box(g,m.piano,[0,.748,.391],[.227,.069,.021],.009);
  for(const x of [-.065,0,.065])rotary(g,m,[x,.748,.378],.021);
  box(g,m.black,[0,.798,.408],[.213,.016,.017],.004);
  box(g,m.red,[-.115,.798,.407],[.029,.016,.017],.004);
  screen(g,m,[0,.668,.377],.184,.061);
  // Short shifter with a gathered leather gaiter at the base.
  surface(g,m.hide,36,20,(u,v)=>{
    const a=u*2*Math.PI,r=lerp(.070,.018,v)*(1+.093*Math.sin(v*5*Math.PI+Math.sin(a*4)));
    return [r*Math.cos(a),.605+.093*v,.134+r*1.17*Math.sin(a)-.011*v];
  });
  line(g,m.alloy,[[0,.611,.147],[0,.732,.118]],.0105);
  box(g,m.hide,[0,.746,.118],[.049,.057,.056],.021);
  box(g,m.alloy,[0,.774,.117],[.023,.003,.021],.001);
  for(const k of [-1,0,1])box(g,m.black,[k*.007,.776,.117],[.002,.001,.014]);
  box(g,m.black,[0,.776,.117],[.014,.001,.002]);
  for(const s of [-1,1])box(g,m.alloy,[s*.687,.765,.271],[.014,.021,.104],.005);
  footwell(g,m,cfg,[.299,.747,.451,.630,.667,.671,.032]);
  return [x,.782,.517];
}

export function finishCabin(view,spec){
  const {bodyStyle:style}=spec,cfg=cabins[style],m=cabinMaterials(style);
  const build={jeep:trail,bronco:trail,sedan:civic,van:sprinter,hummer,urus:performante,
    earthcruiser:expedition,g580:mercedes,g63:mercedes,g63six:mercedes,monster:raceCab,subaru22b:coupe}[style];
  const g=new T.Group();g.name='cabin-'+style;view.body.add(g);
  const mount=build(g,m,cfg);
  const wheel=steeringWheel(view.body,m,cfg,mount);
  // Position in the actual exported root, after the axle/CG offset,
  // raised factory cab and six-wheel deck offset have been applied.
  const origin=wheel.getWorldPosition(new T.Vector3());
  const [lift,reach,pitchDegrees,fovDegrees]=cfg.eye;
  const eye=view.body.localToWorld(wheel.position.clone().add(new T.Vector3(0,lift,-reach)));
  const cm=v=>[v.z*100,-v.x*100,v.y*100];
  const mirrors=aimMirrors(view.body,eye,style);
  view.cockpit={wheel,slot:m.instruments,mirrors,config:{wheelCM:cm(origin),eyeCM:cm(eye),pitchDegrees,fovDegrees,
    tiltDegrees:cfg.tilt,turns:cfg.turns,gauges:gauges[style]}};
}
