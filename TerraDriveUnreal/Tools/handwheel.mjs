// The hub and controls turn with the rim. The column boot, stalks and
// switch housings behind them stay attached to the dashboard.
import {box} from './cabin-fitting.mjs';
import {T,mesh,line,surface,lerp,smooth} from './body-surface.mjs';
import {roundRect,oval,turned,loft,relief} from './formed-trim.mjs';
import {casting,inscription} from './casting.mjs';
import {shield} from './performante-detail.mjs';
import {hondaMark} from './civic-sport.mjs';
import {toward} from './cabin-hardware.mjs';
import {thumbControls} from './thumb-controls.mjs';

const at=toward([0,0,0]),face=z=>toward([0,0,-z]);
const PI=Math.PI;
function rim(g,m,r){
  const {style}=m,gt=style==='urus',race=style==='monster',six=style==='g63six';
  const flat=gt?.81:style==='g63'?.88:style==='hummer'?.92:1;
  const thick=race?.015:style==='subaru22b'?.014:style==='earthcruiser'?.016:.018;
  // Scallop the inside of each hand grip and wrap the section around
  // the flat lower bridge without pinching at the transition.
  function point(a,b,extra=0){
    const x=Math.sin(a),y=Math.cos(a);
    const thumb=smooth(Math.abs(x),.83,.99)*(1-smooth(Math.abs(y-.24),.10,.31));
    const radius=thick+.005*thumb+extra;
    const pos=theta=>[Math.sin(theta)*r,Math.max(-flat,Math.cos(theta))*r];
    const [u,v]=pos(a),[p,q]=pos(a-.021),[s,t]=pos(a+.021);
    const scale=radius*Math.cos(b)/Math.max(.0001,Math.hypot(s-p,t-q));
    return at(u-(t-q)*scale,v+(s-p)*scale,.88*radius*Math.sin(b)+.003*thumb);
  }
  const grip=gt?m.fabric:m.hide;
  for(let i=0;i<4;i++){
    const a=-PI/4+i*PI/2,b=a+PI/2;
    const leather=i%2?grip:six?m.cushion:m.hide;
    surface(g,leather,38,14,(u,v)=>point(lerp(a,b,u),2*PI*v),true).name='handwheel-grip';
    if(!race)surface(g,m.black,3,14,(u,v)=>point(a+(u-.5)*.016,2*PI*v,.00035),true);
  }
  if(['g580','g63','g63six','sedan'].includes(style)){
    // Elliptical punched leather on the thumbs. Evaluate on the same
    // bulged section as the wrap, including the two palm swells.
    const vertices=[],indices=[];
    for(const s of [-1,1])for(let i=-22;i<=22;i++)for(let j=0;j<7;j++){
      const a=s*(PI/2+.030*(i+.5*(j%2))),b=.49+.35*j;
      const k=vertices.length/3;
      vertices.push(...point(a,b,.00015));
      for(let q=0;q<6;q++){
        const u=q*PI/3;
        vertices.push(...point(a+.0051*Math.cos(u),b+.056*Math.sin(u),.00014));
        indices.push(k,k+1+(q+1)%6,k+1+q);
      }
    }
    const holes=new T.BufferGeometry();
    holes.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    holes.setIndex(indices);holes.computeVertexNormals();
    mesh(g,holes,m.black).name='thumb-perforations';
  }
  if(style==='hummer'){
    // Unlit driver-assist window across the top of the steering rim.
    surface(g,m.piano,38,10,(u,v)=>point(.92*(u-.5),.47+2.16*v,.00048),true).name='ev-light-window';
  }
  if(gt||race){
    surface(g,gt?m.red:m.contrast,6,14,(u,v)=>point((u-.5)*.071,2*PI*v,.0007),true).name='steering-index';
  }
  if(!race&&style!=='van'&&style!=='earthcruiser'){
    // Individual diagonal stitches run along the inner seam.
    const count=132,vertices=[],indices=[];
    for(let j=0;j<count;j++){
      const a=(j+.13)*2*PI/count,b=(j+.79)*2*PI/count;
      const k=vertices.length/3;
      for(const [u,v] of [[a,2.56],[b,2.81],[b,2.885],[a,2.635]])vertices.push(...point(u,v,.00045));
      indices.push(k,k+2,k+1,k,k+3,k+2);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setIndex(indices);geo.computeVertexNormals();
    mesh(g,geo,m.stitch).name='handwheel-cross-stitch';
  }
}

function star(w,m,map,r){
  turned(w,m.alloy,'steering-star-ring',map,0,0,[[r,-.001],[r,.0015],[r*.95,.0023],[r*.905,.001],[r*.9,-.001]],{n:48});
  for(let j=0;j<3;j++){
    const a=j*2*PI/3;
    const pt=(x,y,d)=>map((x*Math.cos(a)-y*Math.sin(a))*r,(x*Math.sin(a)+y*Math.cos(a))*r,d);
    const loops=[[-.10,0],[.10,0],[0,.94]];
    relief(w,m.alloy,'handwheel-star',pt,loops,0,.0026,.24);
  }
}

function mark(w,m){
  const {style}=m;
  const emblem=face(.052);
  if(['van','g63','g63six','g580'].includes(style)){
    if(style!=='van'&&style!=='g63six')relief(w,m.piano,'boss-inlay',at,oval(0,0,.036),.047,.052);
    star(w,m,emblem,style==='van'?.025:.032);
  }else if(style==='jeep'){
    turned(w,m.alloy,'jeep-horn-ring',at,0,0,[[.045,.049],[.044,.053],[.042,.053],[.041,.049]]);
    inscription(w,m.alloy,'wrangler-horn',emblem,'Jeep',.058,.018,{depth:.0011,bevel:.00022});
  }else if(style==='bronco'){
    // Raised pony medallion. The contour is drawn for this small casting.
    const pony=[[-28,-10],[-26,1],[-20,8],[-21,4],[-16,4],[-12,0],[-7,-1],[2,3],[8,10],[14,16],[21,18],[19,15],[27,12],
      [26,8],[18,9],[15,6],[14,0],[11,-3],[20,-3],[23,-9],[20,-12],[19,-7],[13,-7],[17,-12],[13,-16],[13,-12],[7,-7],
      [2,-7],[-5,-9],[-11,-8],[-14,-15],[-23,-18],[-20,-14],[-17,-13],[-17,-8],[-23,-12],[-26,-11],[-21,-7],[-20,0],[-24,-3]];
    casting(w,m.alloy,'bronco-boss',emblem,pony.map(([x,y])=>[x*.00091,y*.00091]),[],.0012,.00023);
  }else if(style==='sedan'){
    relief(w,m.piano,'honda-horn-inlay',at,roundRect(0,0,.063,.050,.014),.049,.052);
    hondaMark(w,m.alloy,emblem,.056);
  }else if(style==='urus'){
    const outer=[[-.046,.014],[-.031,-.022],[-.023,-.031],[.023,-.031],[.031,-.022],[.046,.014],[.034,.031],[-.034,.031]];
    relief(w,m.piano,'performante-horn-border',at,outer,.047,.053,.065);
    relief(w,m.fabric,'performante-horn-mesh',at,outer.map(([x,y])=>[x*.94,y*.94]),.0529,.0536,.04);
    shield(w,m.piano,face(.0537),.036);
  }else if(style==='subaru22b'){
    turned(w,m.alloy,'22b-nardi-bezel',at,0,0,[[.031,.049],[.030,.052],[.026,.052],[.025,.050]]);
    inscription(w,m.stitch,'22b-horn-embroidery',emblem,'STI',.034,.012,{depth:.00085,bevel:.0002,slant:.22});
  }else{
    inscription(w,m.black,'steering-id',emblem,'HUMMER',.087,.012,{depth:.00135,bevel:.00022,slant:.095});
    inscription(w,m.alloy,'ev-suffix',toward([-.054,-.003,-.048]),'EV',.014,.006,{depth:.001,bevel:.00015});
    for(const sign of [-1,1]){
      relief(w,m.piano,'ev-boss-recess',at,roundRect(0,sign*.034,.101,.006,.002),.0445,.0498);
      relief(w,m.contrast,'ev-boss-rail',at,roundRect(0,sign*.034,.094,.0026,.001),.0496,.0504);
    }
  }
}

function racing(w,m,r){
  const anodized=new T.MeshStandardMaterial({color:0x6f3483,roughness:.28,metalness:.52});
  const spoke=roundRect(0,r*.50,.045,r*.98,.006);
  for(let j=0;j<3;j++){
    const a=j*2*PI/3;
    const pt=(u,v,d)=>at(Math.cos(a)*u+Math.sin(a)*v,Math.cos(a)*v-Math.sin(a)*u,d);
    relief(w,anodized,'race-steering-spoke',pt,spoke,-.005,.008,.033);
    relief(w,m.alloy,'race-spoke-washer',pt,oval(0,.023,.009,.009,20),.007,.009);
    relief(w,m.alloy,'race-boss-fastener',pt,oval(0,.023,.0078,.0078,6),.0089,.014);
    // The three small ports are between, not in line with, the bolts.
    relief(w,m.black,'race-steering-port',pt,oval(0,-.018,.003,.003,16),.007,.0085);
    if(j===0){
      relief(w,m.alloy,'race-nameplate',pt,roundRect(0,.061,.036,.038,.0015),.0079,.0087);
      relief(w,m.piano,'race-field',pt,roundRect(0,.074,.034,.010,.0007),.0086,.0092);
      for(let k=-1;k<=1;k++){
        const star=Array.from({length:10},(_,i)=>{
          const a=Math.PI*i/5,r=i%2?.00177:.00435;
          return [k*.011+r*Math.sin(-a),.074+r*Math.cos(a)];
        });
        relief(w,m.alloy,'race-star',pt,star,.0091,.0096,.018);
      }
      for(const [word,y,h] of [['MADE IN',.066,.0047],['USA',.058,.0096]])
        inscription(w,m.black,'race-legend',(u,v,d)=>pt(u,v+y,.0087+d),word,.031,h,
          {depth:.0004,bevel:.00007,slant:.16});
      for(let k=-1.5;k<2;k++)
        relief(w,m.red,'race-stripe',pt,roundRect(k*.009,.048,.0038,.008,.0007),.0086,.0092);
    }else{
      const sign=j===1?1:-1;
      const words=j===1?[['MAMA',.009,.016],['TRIED',-.009,.016]]:[['KRUST',0,.025]];
      for(const [word,y,h] of words){
        const map=(u,v,d)=>pt(-sign*(v+y),.089+sign*u,.008+d);
        inscription(w,m.alloy,'race-spoke-print',map,word,.084,h,
          {depth:.0005,bevel:.00012,slant:word==='TRIED'?.34:0});
      }
    }
  }
  turned(w,m.alloy,'quick-release',at,0,0,[[.043,-.044],[.043,-.021],[.034,-.016],[.035,-.005]]);
  relief(w,anodized,'race-steering-boss',at,oval(0,0,.033),-.013,.007);
  relief(w,m.piano,'race-centre',at,oval(0,0,.008),.007,.009);
}

// NPR two-spoke wheel. The pad has a concave bottom edge, a deep
// perimeter shadow and a recessed panel near the top for the wordmark.
function nprHorn(w,m){
  const pad=new T.MeshStandardMaterial({color:0x414143,roughness:.59});
  pad.userData={nativeRole:'cabin',automotive:'plastic',automotiveOwner:m.style};
  const ring=(k,d)=>roundRect(0,0,.217,.150,.022,12).map(([x,y])=>
    at(k*x*(1-y*.89),.003+k*(y-.014*(x/.110)**2),d));
  const lip=(width,height,radius,d)=>roundRect(0,.039,width,height,radius,12)
    .map(([x,y])=>at(x,y,d));
  loft(w,m.black,'npr-perimeter-seam',[ring(.96,-.03),ring(1.018,.003),ring(1.012,.021),ring(.94,.026)]);
  loft(w,pad,'handwheel-formed-hub',[ring(1,.017),ring(.996,.024),ring(.978,.029),
    ring(.920,.037),ring(.82,.045),lip(.128,.047,.014,.051),lip(.105,.042,.014,.053),
    lip(.100,.038,.012,.053),lip(.096,.034,.011,.051),lip(.092,.032,.009,.050),
    lip(.079,.020,.004,.050)]);
  relief(w,m.trim,'npr-recess',at,roundRect(0,.039,.080,.021,.004),.048,.05015,.02);
  inscription(w,m.black,'steering-id',toward([0,.039,-.05015]),'ISUZU',.070,.012,
    {depth:.0012,bevel:.00028,gap:.135});
  // The small moulded horn pictogram sits just below the inset.
  const horn=[[-.005,.007],[-.001,.007],[.004,.010],[.004,.001],[-.001,.004],[-.005,.004]];
  casting(w,m.black,'npr-horn-symbol',face(.049),horn,[],.0016,.00014);
}

function boss(w,m){
  const {style}=m;
  if(style==='earthcruiser')return nprHorn(w,m);
  const circular=style==='jeep'||style==='g580'||style==='g63';
  const size={bronco:[.154,.123,.039],hummer:[.159,.129,.018],van:[.208,.146,.053],
    urus:[.139,.125,.036],sedan:[.145,.129,.048],
    g63six:[.155,.133,.051],subaru22b:[.118,.097,.041]}[style];
  const wide=style==='van',r=style==='jeep'?.073:.077;
  const outline=circular?oval(0,0,r,r,64):roundRect(0,0,...size,10).map(([x,y])=>{
    const taper=wide?-.06:style==='sedan'||style==='urus'?.21:.08;
    return [x*(1+taper*y*12),y-(wide?.003:.008)*(x/.064)**2+(wide?-.006:0)];
  });
  const cross=(scale,d)=>outline.map(([x,y])=>at(x*scale,y*scale,d));
  loft(w,m.hide,'handwheel-formed-hub',[cross(.75,-.040),cross(.98,-.003),cross(1,.018),
    cross(.98,.033),cross(.93,.040),cross(.81,.045),cross(.66,.049),cross(.55,.051),cross(.46,.052)]);
  // Close the same formed section under the emblem, avoiding a round
  // button superimposed on a rectangular airbag.
  relief(w,m.hide,'handwheel-airbag',at,outline.map(([x,y])=>[x*.47,y*.47]),.047,.052,.02);
  mark(w,m);
}

function spokes(w,m,r){
  const {style}=m;
  const four=style==='van'||style==='g63six';
  const sporty=style==='urus'||style==='g63',isuzu=style==='earthcruiser',classic=style==='subaru22b';
  function beam(part,material,points,depth,z){
    // A tapered web with a back, a relieved side wall and a continuous crown.
    const path=points.map(([x,y])=>[x*r,y*r]);
    if(T.ShapeUtils.isClockWise(path.map(p=>new T.Vector2(...p))))path.reverse();
    casting(w,material,part,face(z),path,[],depth,.002);
  }
  for(const s of [-1,1]){
    const across=four?.21:classic?.084:.045;
    const half=four?.14:.202;
    const profile=[[.21,.175],[.82,across+half],[1,across+half*.65],
      [.995,across-half*.66],[.81,across-half],[.31,-.21]];
    const map=([x,y])=>[x*s,y];
    if(isuzu){
      beam('handwheel-side-spoke',m.hide,[[.33,.072],[.56,.038],[.77,-.127],
        [.88,-.161],[.979,-.132],[.961,-.32],[.871,-.48],[.801,-.567],
        [.772,-.462],[.707,-.401],[.552,-.374],[.339,-.27]].map(map),.038,-.022);
      continue;
    }
    if(style==='g580'){
      for(const lane of [-.07,.136]){
        const blade=[[.27,lane+.07],[.81,lane+.052],[1,lane+.046],
          [.96,lane-.053],[.81,lane-.072],[.31,lane-.073]];
        beam('eq-control-bridge',m.piano,blade.map(map),.029,-.014);
      }
    }else beam('handwheel-side-spoke',m.hide,profile.map(map),.037,-.021);
    if(!four&&!classic){
      beam('handwheel-lower-spoke',m.hide,[[.18,-.24],[.36,-.25],[.28,-.65],
        [.196,-.93],[.071,-.95],[.14,-.63]].map(map),.035,-.021);
      beam('handwheel-lower-rib',style==='sedan'?m.piano:m.alloy,
        [[.25,-.342],[.30,-.424],[.255,-.603],[.174,-.913],[.045,-.911],[.128,-.818]].map(map),.008,.014);
    }else if(four){
      const outer=[[.105,-.28],[.277,-.272],[.70,-.67],[.48,-.874],[.226,-.538]];
      beam('handwheel-fourth-spoke',m.hide,outer.map(map),.036,-.021);
      beam('handwheel-fourth-inlay',style==='van'?m.trim:m.alloy,outer.map(([x,y])=>[s*(.34+(x-.34)*.79),-.43+(y+.43)*.82]),.009,.014);
    }
    if(classic||style==='van')continue;
    thumbControls(w,m,s);
    if(sporty||style==='sedan'||style==='g580'||style==='g63six'){
      const tab=box(w,style==='urus'?m.alloy:m.trim,at(s*.119,.054,-.050),[.028,.091,.017],.007);
      tab.rotation.z=s*.22;
      line(w,m.lamp,[at(s*.104,.078,-.041),at(s*.118,.078,-.041)],.001);
      if(s>0)line(w,m.lamp,[at(s*.111,.071,-.041),at(s*.111,.085,-.041)],.001);
    }
  }
  if(classic)beam('22b-third-spoke',m.hide,[[-.208,-.16],[.208,-.16],[.104,-.71],[.144,-1],[-.144,-1],[-.104,-.71]],.036,-.020);
  else if(!four&&!isuzu){
    const y=-r*(style==='urus'?.81:style==='g63'?.88:.916);
    box(w,style==='sedan'?m.piano:m.alloy,[0,y,-.009],[r*.388,.031,.021],.008);
    if(style==='hummer'){
      inscription(w,m.alloy,'hummer-spoke',(u,v,d)=>at(u,y+v,.020+d),'H',.029,.014,{depth:.001,bevel:.00018});
    }
    if(style==='urus'){
      for(const [i,c] of [new T.MeshStandardMaterial({color:0x338250}),m.alloy,m.red].entries())
        box(w,c,at((i-1)*.011,y,.020),[.011,.005,.003],.0007);
    }
  }
}

export function steeringWheel(body,m,cfg,mount){
  const w=new T.Group(),{hub,tilt,radius}=cfg;
  w.name='handwheel-'+m.style;
  w.position.set(...hub);w.rotation.x=tilt*PI/180;
  body.add(w);
  rim(w,m,radius);
  if(m.style==='monster')racing(w,m,radius);
  else{
    spokes(w,m,radius);
    boss(w,m);
  }
  // Closed hub, with a sleeve behind the boss. Leave a clear shoulder
  // behind the rim so the stalks do not rotate through the driver.
  const classic=m.style==='subaru22b';
  const journal=mesh(w,new T.CylinderGeometry(m.style==='monster'?.030:.041,.049,.074,32),m.black,[0,0,m.style==='monster'?.040:.014]);
  journal.rotation.x=PI/2;journal.name=classic?'22b-steering-hub':'handwheel-journal';
  const from=w.position.clone(),to=new T.Vector3(...mount),axis=to.clone().sub(from);
  const stem=mesh(body,new T.CylinderGeometry(.034,.031,axis.length(),24),m.hide,from.clone().lerp(to,.5).toArray());
  stem.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.clone().normalize());
  stem.name=classic?'22b-steering-column':m.style==='earthcruiser'?'exp98-steering-column':'cabin-steering-column';
  if(m.style!=='monster'){
    const collar=from.clone().lerp(to,.54);
    if(classic)collar.y-=.018;
    const shroud=box(body,m.trim,collar.toArray(),[.102,.087,.098],.018);
    shroud.rotation.x=w.rotation.x;
    for(const s of [-1,1]){
      const a=collar.clone().add(new T.Vector3(s*.04,0,0)),b=collar.clone().add(new T.Vector3(s*.167,.025,-.024));
      line(body,m.trim,[a.toArray(),b.toArray()],.009);
      line(body,m.hide,[a.clone().lerp(b,.65).toArray(),b.toArray()],.015);
      for(const t of [.78,.906])line(body,m.alloy,[a.clone().lerp(b,t).toArray(),a.clone().lerp(b,t+.012).toArray()],.0152);
    }
  }
  return w;
}
