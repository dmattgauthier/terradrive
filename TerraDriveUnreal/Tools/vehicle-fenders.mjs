// Native molded flares: flatter shelves and continuous surface normals.
import {mappedPolygon} from './body-surface.mjs';
import {loft,relief,roundRect,scaleLoop} from './formed-trim.mjs';
import {nativeGeometry as geo} from './vehicle-geometry.mjs';
const {THREE,v3,surface,polygon,curvedLine,roundedOutline,line}=geo;
export function nativeFender(side, axle, half, bronco,skinX) {
    const m = this.materials, g = this.body, front = axle > 0;
    const outline = bronco
      ? [[-.577,.48],[-.551,.704],[-.423,.949],[-.271,1.034],[.265,1.034],[.426,.950],[.555,.709],[.578,.48]]
      : front
        ? [[-.591,.47],[-.548,.687],[-.403,.942],[-.244,1.042],[.285,1.047],[.464,1.025],[.615,.965]]
        : [[-.577,.47],[-.545,.70],[-.409,.948],[-.270,1.031],[.264,1.032],[.418,.941],[.554,.682],[.582,.47]];
    const curve = new THREE.CatmullRomCurve3(outline.map(([z,y]) => v3(0,y,axle+z)), false, 'centripetal');
    const reach = bronco ? .091 : .130, inner = half - (bronco ? .046 : front?.190:.073);
    const molding=(u,v,face=false)=>{
      const p=curve.getPoint(u),t=curve.getTangent(u),width=bronco?.063:.052;
      const ny=t.z,nz=-t.y,outer=half+reach-.008*Math.sin(u*Math.PI);
      if(face)return [side*(outer+.003*Math.sin(v*Math.PI)),p.y-ny*v*width,p.z-nz*v*width];
      return [side*THREE.MathUtils.lerp(inner,outer,v),p.y+.014*(1-v*v),p.z];
    };
    surface(g, m.black, 128, 10, (u,v) => {
      return molding(u,v);
    }, side < 0);
    // The lip follows the normal of the arch all the way down its legs; a
    // simple vertical drop used to turn the ends into thin hanging strips.
    surface(g, m.black, 128, 7, (u,v) => {
      return molding(u,v,true);
    }, side < 0);
    surface(g,m.dark,128,4,(u,v)=>{
      const p=molding(u,1,true);return [THREE.MathUtils.lerp(p[0],side*inner,v),p[1]+.007*v,p[2]];
    },side>0);
    for(const u of [0,1])polygon(g,m.black,[molding(u,0),molding(u,1),molding(u,1,true),[side*inner,molding(u,1,true)[1]+.007,molding(u,1,true)[2]]]);
    const edge = Array.from({length:129},(_,i) => {const p=molding(i/128,.84,true);p[0]+=side*.0008;return p;});
    curvedLine(g,m.dark,edge,.0024);
    // Connect the rolled flare to the inner arch. The old circular liner
    // stopped below the square-topped lip, leaving a strip of body colour
    // visible above each tire and daylight at the shoulders of the arch.
    const liner=(u,v)=>{
      const end=molding(u,1,true),dz=end[2]-axle,dy=end[1]-.477;
      const distance=Math.hypot(dz,dy),k=THREE.MathUtils.lerp(.499/distance,1,v);
      return [side*(half+.015+v*.034+.009*Math.sin(v*Math.PI)),.477+Math.max(dy,0)*k,axle+dz*k];
    };
    surface(g,m.dark,128,5,liner,side>0).name='suv-inner-arch-apron';
    for(const v of [.29,.38,.82])curvedLine(g,m.black,
      Array.from({length:97},(_,k)=>liner(k/96,v)),.0025);
    if (!bronco && front) {
      // A slight return beneath the fender places the daylight strip in
      // front of the lip, with the amber chamber wrapping onto the side.
      const lamp=(u,v,d)=>[side*(.836+1.38*u),.936+v*1.15-.058*u,axle+.651-.018*(u/.094)**2+d];
      const outline=roundRect(0,0,.192,.071,.016,6);
      const inner=scaleLoop(outline,0,0,.914,.75);
      const ring=(loop,z)=>loop.map(([x,y])=>lamp(x,y,z));
      relief(g,m.dark,'jl-fender-lamp-body',lamp,outline,-.042,-.009,.08,side<0);
      loft(g,m.black,'jl-fender-lamp-seal',[ring(outline,-.013),ring(outline,.002),
        ring(inner,.005),ring(inner,-.008)],side<0);
      relief(g,m.satinMetal,'jl-fender-chrome',lamp,roundRect(-.011,0,.149,.046,.009),-.009,-.002,.09,side<0);
      relief(g,m.white,'jl-daylight',lamp,roundRect(-.013,-.004,.143,.019,.005),-.003,.002,.04,side<0);
      for(let i=0;i<13;i++)relief(g,m.headlampReflector,'jl-corner-flute',lamp,
        roundRect(-.077+i*.011,.014,.006,.012,.0015,2),-.003,.001,.1,side<0);
      relief(g,m.amber,'jl-amber-corner',lamp,roundRect(.073,0,.025,.047,.008),-.006,.004,.065,side<0);
      relief(g,m.lens,'jl-daylight-lens',lamp,roundRect(0,0,.179,.056,.010),.0045,.009,.09,side<0);
      const marker=(u,v,d)=>[side*(half+.129+d),.938+.13*u+v,axle+.585-u];
      relief(g,m.black,'jl-marker-frame',marker,roundRect(0,0,.099,.057,.013),-.017,.002,.075,side<0);
      relief(g,m.amber,'jl-marker',marker,roundRect(0,0,.090,.043,.011),.001,.006,.080,side<0);
      for(let i=-3;i<=3;i++)relief(g,m.amber,'jl-marker-prism',marker,
        roundRect(.011*i,0,.004,.036,.0015,2),.005,.007,.16,side<0);
      // Shaped dark extractor recess behind the front arch, following the
      // actual angled wing panel rather than a free-standing row of rods.
      const vent=roundedOutline([[axle-.452,1.069,0],[axle-.395,1.048,0],[axle-.476,.888,0],[axle-.544,.913,0]],.016);
      const onWing=(z,y,d)=>[side*(skinX(y,z,side)+d),y,z];
      mappedPolygon(g,m.black,vent.map(([z,y])=>[z,y]),(z,y)=>onWing(z,y,.0025),[],side>0,4);
      curvedLine(g,m.dark,[...vent,vent[0]].map(([z,y])=>onWing(z,y,.005)),.0033);
      for(let i=0;i<6;i++)line(g,m.grille,onWing(axle-.447-i*.012,1.046-i*.023,.005),
        onWing(axle-.413-i*.012,1.035-i*.023,.005),.0025);
    }
    // The steerable axle needs room inside both frame bends. The rear
    // stays narrower. A return around each edge keeps the dash out of view.
    const inboard=front?.374:.606;
    const crown=t=>[.477+Math.sin(t)*.499,axle+Math.cos(t)*.499];
    surface(g,m.black,72,8,(u,v)=>{
      const [y,z]=crown(Math.PI*u);
      return [side*THREE.MathUtils.lerp(inboard,half+.015,v),y,z];
    },side<0).name='suv-front-and-rear-wheelhouse';
    const innerWall=[];
    for(let i=0;i<=72;i++)innerWall.push([side*inboard,...crown(Math.PI*(1-i/72))]);
    innerWall.push([side*inboard,.403,axle+.499],[side*inboard,.403,axle+.159],
      [side*inboard,.649,axle+.133],[side*inboard,.649,axle-.133],
      [side*inboard,.403,axle-.159],[side*inboard,.403,axle-.499]);
    mappedPolygon(g,m.dark,innerWall.map(([,y,z])=>[y,z]),(y,z)=>[side*inboard,y,z],[],side<0,1)
      .name='suv-inboard-shield';
  }

