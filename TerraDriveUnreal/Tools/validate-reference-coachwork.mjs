// First-hit tests in post-draw, body-local metres. Run on one index for an
// iteration, or with no arguments for the complete production catalogue.
// These check visible structure, not fidelity to a CAD surface.
import assert from 'node:assert/strict';
import {checkCargoShell} from './cargo-fit.mjs';
import {T} from './body-surface.mjs';
import {prepareNativeVehicle} from './vehicle-realism.mjs';
import {VEHICLES} from './native-vehicles.mjs';

function inspect(spec,view,parts){
  const {body,materials:m}=view;
  view.root.updateMatrixWorld(true);
  // Wheels are detached in the export view. Propagate the actual barrel
  // orientation before checking spokes and the lug circles.
  parts.rim.updateWorldMatrix(true,true);
  const inverse=body.matrixWorld.clone().invert(),checks=[];
  const label=o=>o?.name||Object.keys(m).find(k=>m[k]===o?.material)||o?.material?.color?.getHexString();
  const check=(caseName,pass,observed={})=>{
    assert.ok(pass,spec.id+' / '+caseName+' '+JSON.stringify(observed));
    checks.push({caseName,...observed});
  };
  const probe=(origin,direction)=>{
    const ray=new T.Raycaster(body.localToWorld(new T.Vector3(...origin)),
      new T.Vector3(...direction).transformDirection(body.matrixWorld),0,14);
    return ray.intersectObject(body,true).map(h=>{
      const material=Array.isArray(h.object.material)?h.object.material[h.face.materialIndex]:h.object.material;
      const point=h.point.applyMatrix4(inverse);
      const normal=h.face.normal.clone().transformDirection(h.object.matrixWorld).transformDirection(inverse);
      return {material,point,name:label(h.object),distance:h.distance,object:h.object,normal};
    });
  };
  const removableChrome=hit=>hit?.name==='amg-functional-side-exhaust-tip'&&
    hit.material.userData.nativeRole==='combustion'&&hit.material!==m.chrome&&
    hit.material.color.equals(m.chrome.color)&&hit.material.metalness===m.chrome.metalness&&
    hit.material.roughness===m.chrome.roughness&&hit.material.userData.automotive==='metal';
  const front=(x,y)=>probe([x,y,6],[0,0,-1]);
  const rear=(x,y)=>probe([x,y,-6],[0,0,1]);
  const side=(s,z,y)=>probe([s*3,y,z],[-s,0,0]);
  const roof=(x,z)=>probe([x,5,z],[0,-1,0]);
  const solid=hits=>hits.find(h=>!h.material.transparent);
  const optic=(name,hits,where,material)=>{
    const lens=hits.find(h=>h.material.userData.vehicleLampLens),back=solid(hits);
    const gap=back?.distance-lens?.distance;
    check(name,!!lens&&!!back&&back.material===material&&gap>where[0]&&gap<where[1],
      {first:back?.name,depthMm:gap*1000});
  };
  const countNamed=(name,group=body)=>{
    let count=0;
    group.traverse(o=>{if(o.name===name)count++;});
    return count;
  };
  for(const [end,[cmX,cmY,cmZ]] of spec.recoveryPorts.slice(0,2).entries()){
    const x=-cmY*.01,y=spec.cgHeight+cmZ*.01;
    const z=cmX*.01-body.getWorldPosition(new T.Vector3()).z;
    const h=solid((end?rear:front)(x,y)),gap=Math.abs(z-h?.point.z);
    check('tow point on solid panel or frame '+end,gap<.002,
      {x,y,z,face:h?.name,actual:h?.point.z,gapMm:gap*1000});
  }
  const printCounts={jeep:[12],bronco:[11],hummer:[11],van:[16,16],g580:[11],g63:[11],subaru22b:[13]}[spec.bodyStyle];
  if(printCounts){
    const panes=[],dots=[],direction=new T.Vector3(0,0,1).transformDirection(body.matrixWorld);
    body.traverseVisible(o=>{
      if(o.isMesh&&o.material.userData.vehicleGlass)panes.push(o);
      if(o.isMesh&&o.name.startsWith('inside-heater-'))dots.push(o);
    });
    check('independent rear defroster grids',dots.length===printCounts.length,{total:dots.length});
    for(const [i,element] of dots.entries()){
      const pt=new T.Vector3(),mat=inverse.clone().multiply(element.matrixWorld),box=new T.Box3();
      const v=element.geometry.attributes.position;
      for(let k=0;k<v.count;k++)box.expandByPoint(pt.fromBufferAttribute(v,k).applyMatrix4(mat));
      const {min,max}=box,rows=printCounts[i],height=max.y-min.y;
      const wagon=spec.bodyStyle==='g580'||spec.bodyStyle==='g63';
      const coupe=spec.bodyStyle==='subaru22b';
      const limits=coupe?[.515,.260]:[.504,.474];
      const single=Math.abs(-min.x-limits[0])<.0002&&Math.abs(max.x-limits[0])<.0002&&
                    Math.abs(height-limits[1])<.0002;
      check('heater stays inside one pane '+i,wagon||coupe?single:
        height>.35&&(spec.bodyStyle!=='van'?min.x<-.65&&max.x>.65:
        (i?min.x>.07&&max.x>.73:max.x<-.07&&min.x<-.73)),{min:min.toArray(),max:max.toArray()});
      let worst=0,readings=0;
      const scan=(x,y)=>{
        const ray=new T.Raycaster(body.localToWorld(new T.Vector3(x,y,-7)),direction,0,7);
        const pane=ray.intersectObjects(panes,false)[0],hit=ray.intersectObject(element,false)[0];
        if(pane&&hit){
          readings++;
          worst=Math.max(worst,Math.abs(hit.distance-pane.distance-.0012));
        }
      };
      // Project through both contact strips and the centre of every line.
      for(let j=0;j<rows;j++){
        const y=T.MathUtils.lerp(min.y+.010,max.y-.010,j/(rows-1));
        for(const t of [.031,.241,.519,.788,.961])scan(T.MathUtils.lerp(min.x,max.x,t),y);
        scan(min.x+.003,y+.004);
        scan(max.x-.003,y+.004);
      }
      check('printed lines follow the inner glass '+i,readings===7*rows&&worst<.00002,
        {readings,maxErrorMm:1000*worst});
    }
  }
  if(['g580','g63'].includes(spec.bodyStyle)){
    const lift=spec.bodyStyle==='g63'?.271:0;
    const at=(x,y)=>new T.Raycaster(body.localToWorld(new T.Vector3(x,y+lift,-2.241)),
      new T.Vector3(0,0,1).transformDirection(body.matrixWorld),0,.07).intersectObject(body,true)[0];
    const onGate=(x,y)=>at(x,y)?.object?.material;
    for(const s of [-1,1]){
      check('glass terminates inside the gate '+s,[1.390,1.561,1.706].every(y=>
        onGate(.520*s,y)?.userData.vehicleGlass&&onGate(.560*s,y)===m.paint));
      const edges=[1.312,1.492,1.659,1.773].map(y=>{
        for(let j=573;j<=621;j++)if(onGate(s*j*.001,y)===m.gTrim)return j;
        return null;
      });
      check('jamb remains above hinge '+s,edges.every(x=>x!==null&&x>=582&&x<=601)&&
        Math.max(...edges)-Math.min(...edges)<.015*1000,{mm:edges});
      check('unbroken painted D-pillar '+s,[1.366,1.614,1.762].every(y=>
        onGate(.692*s,y)===m.paint&&onGate(.789*s,y)===m.paint));
    }
  }
  const title={jeep:'WRANGLER',bronco:'BRONCO',sedan:'CIVIC',van:'SPRINTER'}[spec.bodyStyle];
  if(title){
    // The corner forming pass reparents each glyph to the body.
    const letters=[...title].map((_,i)=>body.getObjectByName('model-plate-face-'+i));
    const visible=[];
    let last=Infinity;
    for(const glyph of letters){
      if(!glyph)continue;
      const {attributes,index}=glyph.geometry;
      const triangle=new T.Triangle(),matrix=inverse.clone().multiply(glyph.matrixWorld);
      let center,max=0;
      for(let i=0;i<(index?.count??attributes.position.count);i+=3){
        const p=n=>new T.Vector3().fromBufferAttribute(attributes.position,index?index.getX(n):n).applyMatrix4(matrix);
        triangle.set(p(i),p(i+1),p(i+2));
        const area=triangle.getArea();
        if(area<=max||triangle.getNormal(new T.Vector3()).z>-.9)continue;
        max=area;center=triangle.getMidpoint(new T.Vector3());
      }
      if(!center)continue;
      const first=solid(rear(center.x,center.y));
      if(first?.object===glyph&&center.x<last)visible.push(glyph.name);
      last=center.x;
    }
    check('raised model plate faces the rear and all characters are visible',visible.length===title.length,{visible});
  }
  if(spec.bodyStyle==='jeep'||spec.bodyStyle==='bronco'){
    const ford=spec.bodyStyle==='bronco';
    // Independent end stations from the two manufacturer dimension tables.
    // Cut the finished body, including the plate fasteners, eyes and camera.
    const [wheelbase,frontEnd,rearEnd,step]=ford?[2.94894,.822,1.067,.818]:[3.008,.7416,1.0363,.830];
    const box=new T.Box3().setFromObject(body,true).translate(body.getWorldPosition(new T.Vector3()).negate());
    const span=box.max.x-box.min.x;
    check('open mirror span matches the fitted housings',Math.abs(span-(ford?2.189:2.004))<.002,{span});
    const leading=box.max.z-wheelbase*.5,carrier=-box.min.z-wheelbase*.5;
    check('wheelbase and complete front overhang',Math.abs(spec.wheelbase-wheelbase)<.001&&
      Math.abs(leading-frontEnd)<.001,{wheelbase:spec.wheelbase,millimetres:1000*leading});
    check('camera and carrier overhang',Math.abs(carrier-rearEnd)<.001,{millimetres:1000*carrier});
    const bumper=-solid(rear(0,.530))?.point.z-wheelbase*.5;
    check('rear step under the tire',Math.abs(bumper-step)<.001&&carrier-bumper>.19,
      {overhangMm:1000*bumper,projectionMm:1000*(carrier-bumper)});
    const nose=spec.bodyFrontEndM-wheelbase*(1-spec.frontWeightFraction);
    const tail=spec.bodyRearEndM-wheelbase*spec.frontWeightFraction;
    check('bumper collisions measured from the mass centre',
      Math.abs(leading-nose)<.001&&Math.abs(bumper-tail)<.001,{nose,tail});
    for(const sign of [-1,1]){
      const paths=ford?[[.854,1.336],[.850,1.480],[.833,1.661]]:
        [[.809,1.320],[.787,1.474],[.767,1.635]];
      const edges=paths.map(([x,y])=>solid(rear(sign*x,y)));
      check('molded rear corner closes the header and weather seal '+sign,
        // The exporter batches the formed corners with the hardtop.
        edges.every((hit,i)=>hit?.material===m.hardtop&&
          Math.abs(hit.point.z+(ford?[2.077,2.072,2.036]:[2.115,2.121,2.116])[i])<.005&&
          hit.normal.z<-.12&&sign*hit.normal.x>.12),
        {edges:edges.map(hit=>[hit?.name,hit?.normal.z,hit?.point.z])});
    }
    const registers=ford?[-.462,-.385,-.308,-.231,-.154,-.077,0,.077,.154,.231,.308,.385,.462]:
      [-.3502,-.2363,-.11815,0,.11815,.2363,.3502];
    for(const x of registers){
      // Both rays hit the finished assembly. The slot floor must be black
      // and well behind its web. Paint across either opening is a failure.
      const floor=solid(front(x,ford?1.188:1.0605)),rib=solid(front(x,ford?1.168:1.079));
      const relief=rib?.point.z-floor?.point.z;
      check('grille opening '+x,floor?.material===m.black&&rib?.material===m.grille&&
        relief>(ford?.018:.028)&&relief<.045,{reliefMm:1000*relief,floor:floor?.name,rib:rib?.name});
    }
    for(const s of [-1,1]){
      optic('round headlight '+s,front(s*(ford?.638:.526),ford?1.033:1.049),[.004,.030],ford?m.white:m.headlampCore);
      optic('reverse chambers '+s,rear(s*(ford?.775:.734),ford?1.119:1.043),[.002,.012],m.reverse);
      optic('stop lamp '+s,rear(s*(ford?.835:.734),ford?1.117:1.100),[.002,.016],m.red);
      const ridge=solid(roof(s*(ford?.531:.544),-.89)),trough=solid(roof(s*.478,-.89));
      const height=ridge?.point.y-trough?.point.y;
      check('pressed roof flutes '+s,ridge?.material===m.hardtop&&height>.005&&height<.016,{heightMm:height*1000});
      if(!ford){
        optic('fender corner '+s,front(s*.938,.935),[.001,.008],m.amber);
        const catchFace=solid(side(s,1.970,1.114)),mount=solid(side(s,1.906,1.114));
        check('bonnet clamp at leading corner '+s,catchFace?.material===m.grille&&
          mount?.material===m.paint&&catchFace.point.x*s>mount.point.x*s+.012);
      }
    }
    const recovery=ford?'badlands-rear-recovery-loop':'wrangler-forged-rear-recovery-hook';
    check('factory rear recovery points',countNamed(recovery)===(ford?2:1));
    for(const x of ford?[-.461,.461]:[.504]){
      const hit=solid(rear(x,ford?.390:.404));
      check('exposed rear attachment '+x,hit?.name===recovery,{first:hit?.name});
    }
    const outlet=solid(rear(ford?-.579:-.532,.381));
    check('open exhaust across from driver rail',outlet?.name==='trail-dark-bore'&&outlet.material.userData.nativeRole==='combustion',{first:outlet?.name});
    if(ford)check('raised gate mark',solid(rear(-.544,.983))?.material===m.satinMetal);
    check('appropriate wheel pockets on both faces',
      countNamed(ford?'badlands-machined-rail':'jl-machined-arc',parts.rim)===(ford?24:10));
    check('three nuts on spare, empty seats and single camera bezel',countNamed('flanged-lug')===3&&
      countNamed('wheel-lug-seat')===(ford?6:5)&&countNamed(ford?'bronco-camera-tube':'jl-camera-shroud')===1);
    const opticY=1.092+(ford?0:.008),bezel=rear(.003,opticY);
    check('unobstructed backup optic',bezel[0]?.name==='gate-camera-glass'&&
      solid(bezel)?.name==='gate-camera-iris',{face:bezel[0]?.name,iris:solid(bezel)?.name});
    let blade;
    body.traverse(o=>{if(o.name==='tail-wiper-contact')blade=o;});
    const rubber=blade.geometry.attributes.position;
    const middle=i=>new T.Vector3().fromBufferAttribute(rubber,i*8).lerp(
      new T.Vector3().fromBufferAttribute(rubber,i*8+1),.5);
    // Measure the wiping edge at each station. The broad upper section
    // of the rubber adds its own width to a projected bounding box.
    const edge=Array.from({length:41},(_,i)=>middle(i)),rootTip=edge[0],last=edge.at(-1);
    const arc=edge.slice(1).reduce((sum,p,i)=>sum+p.distanceTo(edge[i]),0);
    const angle=Math.acos(Math.abs(last.x-rootTip.x)/last.distanceTo(rootTip))*180/Math.PI;
    const park=new T.Box3().setFromObject(blade).max.x;
    check('lift glass parks to passenger side behind spare',Math.abs(arc-(ford?.203:.305))<.0005&&
      Math.abs(angle-5)<.6&&park<-.08,{arc,angle,park});
    check('lug circles at both ends of the shared rim',countNamed('flanged-lug',parts.rim)===(ford?12:10));
  }
  if(spec.bodyStyle==='sedan'){
    for(const s of [-1,1]){
      optic('headlamp bowl '+s,front(.492*s,.703),[.022,.040],m.headlampCore);
      // Check the full brow alongside the join, where the exterior hood
      // radius would otherwise push the cover behind its own LEDs.
      for(const x of [.473,.536,.606,.682,.738,.756,.780,.812,.835]){
        const y=x<.758?.7645+.088*(x-.758):.7645+.066*(x-.758);
        optic('running light blade '+s*x,front(x*s,y),[.002,.017],m.white);
      }
      const middle=solid(front(.596*s,.712)),outer=solid(front(.706*s,.720));
      check('distinct centre shield and outer LED behind Sport cover '+s,
        middle?.name==='civic-middle-shield'&&outer?.name==='civic-low-emitter',
        {centre:middle?.name,outer:outer?.name});
      for(const [x,y] of [[.495,.704],[.596,.712],[.705,.720]]){
        const left=front((x-.02)*s,y-.006),right=front((x+.02)*s,y+.008);
        check('split reflector surfaces under clear screen '+x*s,
          [left,right].every(hits=>hits[0]?.name==='civic-sport-headlamp-cover'&&
            solid(hits)?.name==='civic-split-reflector-facet'&&solid(hits).distance-hits[0].distance>.019),
          {left:solid(left)?.name,right:solid(right)?.name});
      }
      optic('lifted boot guide '+s,rear(.477*s,.818),[.003,.015],m.red);
      optic('reverse chamber '+s,rear(.491*s,.749),[.004,.018],m.reverse);
      for(const x of [.454,.478,.503,.517]){
        const hits=rear(x*s,.749),emit=solid(hits);
        const flutes=hits.find(h=>h.name==='civic-horizontal-flutes');
        const depth=emit?.distance-flutes?.distance;
        check('reverse window through fluted cover '+s*x,
          emit?.material===m.reverse&&depth>.002&&depth<.010,{depthMM:depth*1000});
      }
      const indicator=rear(.710*s,.749);
      check('indicator behind separate optic '+s,solid(indicator)?.material===m.civicIndicatorBulb&&
        indicator.some(h=>h.name==='civic-horizontal-flutes')&&countNamed('civic-optic-shelf')===16);

      optic('descending stop lamp '+s,rear(.803*s,.718),[.003,.014],m.red);
      optic('wrapped quarter '+s,side(s,-1.92,.832),[.002,.010],m.redPaint);
      optic('bumper reflector '+s,rear(s*.690,.460),[.0005,.005],m.redPaint);
      for(const y of [.658,.693,.728]){
        const blade=solid(front(.20*s,y)),back=solid(front(.20*s,y+.015));
        const depth=blade?.point.z-back?.point.z;
        check('upper bar '+s+' / '+y,blade?.material===m.glossBlack&&back?.material===m.black&&depth>.017&&depth<.037,
          {depthMm:depth*1000,front:blade?.name,back:back?.name});
      }
      for(const z of [-.805,.06,.82]){
        const lip=solid(side(s,z,.222));
        check('outward painted rocker '+s+' / '+z,lip?.material===m.paint&&s*lip.normal.x>.94,
          {material:lip?.name,nx:lip?.normal.x});
      }
      const cut=solid(side(s,-.245,.39)),door=solid(side(s,-.245,.47));
      check('lower swage '+s,s*(cut?.point.x-door?.point.x)>.004,
        {cut:cut?.point.x,door:door?.point.x});
    }
    const group=name=>{
      const matches=[];
      body.traverse(o=>{if(o.name===name)matches.push(o);});
      return matches;
    };
    const localPoint=(o,i)=>new T.Vector3().fromBufferAttribute(o.geometry.attributes.position,i)
      .applyMatrix4(o.matrixWorld).applyMatrix4(inverse);
    const wipers=group('civic-wiper-edge');
    check('pair of rubber wiping edges',wipers.length===2);
    for(const o of wipers){
      const p=o.geometry.attributes.position,points=Array.from({length:p.count},(_,i)=>localPoint(o,i));
      points.sort((a,b)=>a.x-b.x);
      const a=points[0],b=points.at(-1),length=b.x>0?.600:.475,span=a.distanceTo(b);
      const normal=new T.Vector3(0,.87,.49).normalize();
      let worst=0;
      for(let j=1;j<40;j++){
        const x=T.MathUtils.lerp(a.x,b.x,j/40);
        const lip=points.filter(p=>Math.abs(p.x-x)<.0049).sort((p,q)=>p.dot(normal)-q.dot(normal))[0];
        const hits=lip?probe(lip.clone().addScaledVector(normal,.015).toArray(),normal.clone().negate().toArray()):[];
        const wind=hits.find(h=>h.material===m.windscreen);
        worst=Math.max(worst,wind?Math.abs(wind.distance-.015):Infinity);
      }
      check('full wiping edge follows the curved windscreen '+length,
        Math.abs(span-length)<.005&&worst<.001,{spanMm:span*1000,worstMm:worst*1000});
    }
    check('black bezels, inboard vanes and stepped headlamp shelves',
      countNamed('civic-centre-surround')===2&&countNamed('civic-bright-lip')===4&&
      countNamed('civic-guide-vane')===8&&countNamed('civic-split-reflector-facet')===48&&
      countNamed('civic-lower-blind')===10);
    const prisms=group('civic-corner-prisms');
    check('both Sport markers have a cut prism',prisms.length===2);
    for(const o of prisms){
      const p=o.geometry.attributes.position;
      const axis=new T.Vector3(Math.sign(localPoint(o,0).x),.18,.88).normalize();
      const pts=Array.from({length:p.count},(_,i)=>localPoint(o,i)).filter(p=>p.y>.712&&p.y<.743);
      let visible=0;
      for(let k=1;k<16;k++){
        const point=pts[Math.floor(k*pts.length/16)];
        if(!point)continue;
        const hits=probe(point.clone().addScaledVector(axis,.085).toArray(),axis.clone().negate().toArray());
        const face=solid(hits);
        if(hits[0]?.name==='civic-corner-glass'&&
           (face?.material===m.civicPrism||face?.material===m.civicRetroreflector))++visible;
      }
      check('unbroken amber field behind a clear return '+Math.sign(axis.x),visible===15,{visible});
    }
    for(const s of [-1,1]){
      const name='civic-straight-a-pillar-'+(s>0?'left':'right');
      const pillar=body.getObjectByName(name);
      let visible=0;
      for(const i of [2,3,4,5])for(const j of [4,6,8]){
        const p=i*13+j;
        const point=localPoint(pillar,p).add(localPoint(pillar,p+1)).add(localPoint(pillar,p+13)).multiplyScalar(1/3);
        const direction=new T.Vector3(.70*s,.42,.68).normalize();
        const hits=probe(point.addScaledVector(direction,.065).toArray(),direction.negate().toArray());
        if(solid(hits)?.name===name)++visible;
      }
      check('seal clears lower painted pillar '+s,visible===12,{visible});
    }
    const {hole,web}=view.root.userData.coachworkDetail.lowerGrilleProbe;
    const cell=solid(front(...hole)),rib=solid(front(...web)),depth=rib?.point.z-cell?.point.z;
    check('open screen behind the lower blades',depth>.010&&depth<.032,{depthMm:depth*1000,hole,web});
    for(const value of ['sport','civic']){
      const group=body.getObjectByName('civic-fitted-'+value+'-badge');
      const bounds=new T.Box3().setFromObject(group).applyMatrix4(inverse);
      check('nameplate above the light guide '+value,bounds.min.y>.855&&bounds.max.y<.912,{y:bounds.min.y});
    }
    check('18-inch black split forks',countNamed('civic-sport-fork',parts.rim)===20&&
      countNamed('flanged-lug',parts.rim)===10&&countNamed('honda-bridge',parts.rim)===2);
  }
  if(spec.bodyStyle==='van'){
    checkCargoShell(view,check);
    const spare=solid(probe([0,-1,-2.803],[0,1,0]));
    const dish=solid(probe([.102,-1,-2.512],[0,1,0]));
    const pipe=solid(rear(-.557,.357));
    check('R65 spare beneath load floor',spare?.name==='w906-spare-casing'&&dish?.name==='w906-spare-dish'&&
      countNamed('w906-spare-holder')===2&&countNamed('w906-spare-lug-hole')===6,
      {tire:spare?.name,dish:dish?.name});
    check('straight K60 outlet behind rear wheel',pipe?.name==='w906-diesel-bore'&&pipe.material.userData.nativeRole==='combustion',{first:pipe?.name});
    check('rosette on the center glass divide',solid(rear(0,1.52))?.material===m.chrome);
    check('plate remains on the left door',solid(rear(.441,.715))?.material===m.badge&&solid(rear(-.441,.715))?.material===m.paint);
    for(const s of [-1,1]){
      optic('free-form H7 '+s,front(s*.794,.993),[.012,.025],m.headlampCore);
      optic('side reflector '+s,front(s*.910,1.123),[.003,.014],m.amber);
      optic('upper stop '+s,rear(s*.923,1.48),[.005,.022],m.red);
      optic('amber beneath clear lens '+s,rear(s*.923,1.315),[.004,.016],m.amber);
      optic('lower reverse stripe '+s,rear(s*.916,1.078),[.005,.022],m.reverse);
      optic('non-emissive base '+s,rear(s*.917,.895),[.005,.022],m.redPaint);
      for(const x of [.818,.885,.933])optic('bumper reflector '+s+' / '+x,rear(s*x,.467),[.0004,.004],m.redPaint);
      check('no body paint through bumper corner '+s,solid(front(s*.904,.445))?.material===m.black);
      const pad=solid(rear(s*.639,1.282)),steel=solid(rear(s*.572,1.282));
      const stand=steel?.point.z-pad?.point.z;
      check('two door buffers '+s,pad?.material===m.dark&&stand>.025&&stand<.061,{standMm:stand*1000});
      const web=solid(front(.318*s,1.013)),slot=solid(front(.322*s,1.034));
      check('perforated slats '+s,web?.material===m.grille&&slot?.material===m.black&&web.point.z-slot.point.z>.024);
      const draw=solid(side(s,-.40,1.05)).point.x-solid(side(s,-.40,1.167)).point.x;
      check('formed waist '+s,draw*s>.012&&draw*s<.04,{reliefMm:1000*s*draw});
      const pane=rear(s*.32,1.83);
      check('glazing in a real opening '+s,pane[0]?.material?.userData.vehicleGlass&&
        (solid(pane)?.point.z??2)>-2.54);
    }
    check('slider track only on passenger side',solid(side(-1,-1.762,1.304))?.material===m.satinMetal&&
      solid(side(1,-1.762,1.304))?.material===m.paint);
    // Sample the dish itself. The port centers must see through the
    // steel while rays in between must reach a web on the outward side.
    const rim=parts.rim;
    rim.updateWorldMatrix(true,true);
    for(const s of [-1,1]){
      const reachesSteel=t=>{
        const r=.687*.2032,p=new T.Vector3(.30*s,r*Math.sin(t),-s*r*Math.cos(t));
        const ray=new T.Raycaster(rim.localToWorld(p),new T.Vector3(-s,0,0).transformDirection(rim.matrixWorld),0,.288);
        return ray.intersectObject(rim,true).some(h=>h.object.name==='sprinter-steel-18-port-dish');
      };
      let openings=0,webs=0;
      for(let i=0;i<18;i++){
        if(!reachesSteel(i*Math.PI/9))openings++;
        if(reachesSteel((i+.5)*Math.PI/9))webs++;
      }
      check('ventilated stamped wheel '+s,openings===18&&webs===18,{openings,webs});
    }
  }
  if(spec.bodyStyle==='hummer'){
    for(let i=0;i<6;i++){
      const x=(i-2.5)*.206;
      optic('running light cell '+i,front(x+.077,1.266),[.002,.008],m.white);
      const ridge=solid(front(x,1.178)),lip=solid(front(x,1.148));
      check('turned light return '+i,ridge?.name==='3x-folded-facet'&&lip?.name==='3x-folded-facet'&&
        ridge.point.z-lip.point.z>.009&&ridge.point.z-lip.point.z<.020);
    }
    check('two projector cups and two forged eyes',countNamed('3x-projector-cup')===2&&countNamed('3x-forged-eye')===2);
    for(const s of [-1,1]){
      optic('projector '+s,front(s*.904,.96),[.021,.031],m.headlampCore);
      optic('flutes '+s,front(s*.827,.946),[.016,.029],m.headlampReflector);
      optic('outboard DRL '+s,front(s*.674,1.261),[.002,.009],m.white);
      const wing=solid(front(s*1.008,.906)),daylight=solid(front(s*1.008,.764));
      check('bumper clears front tire '+s,wing?.name==='hummer-sculpted-bumper-openings'&&
        wing.point.z>2.19&&(!daylight||daylight.point.z<2.14),{wing:wing?.name,top:wing?.point.z,below:daylight?.point.z});
      const slot=solid(front(s*.135,.55)),crest=solid(front(s*.135,.612));
      check('vent through lower skid '+s,slot?.material===m.black&&crest?.material===m.hummerAccent&&
        crest.point.z-slot.point.z>.087,{slot:slot?.name,crest:crest?.name});
      const eye=solid(front(s*.492,.6)),gap=solid(front(s*.492,.642)),pin=solid(front(s*.492,.695));
      check('open bow under clevis '+s,eye?.name==='3x-forged-eye'&&eye.point.z-gap?.point.z>.04&&
        pin?.name?.startsWith('3x-pin-'),{eye:eye?.name,inner:gap?.name,pin:pin?.name});
      optic('corner '+s,front(s*.955,1.246),[.001,.008],m.amber);
      optic('side turn '+s,side(s,2.259,1.246),[.001,.007],m.amber);
      optic('reverse '+s,rear(s*.959,.956),[.004,.013],m.reverse);
      optic('vertical blade '+s,rear(s*.959,1.095),[.010,.019],m.chrome);
      optic('inset red guide '+s,rear(s*.998,1.11),[.004,.011],m.red);
      const tread=solid(roof(s*1.070,.302)),step=solid(roof(s*1.070,.314));
      check('open step '+s,tread?.material===m.grille&&step?.material===m.black&&
        tread.point.y-step.point.y>.001&&tread.point.y<.389);
      const mirror=solid(rear(s*1.093,1.501));
      check('rear-facing mirror '+s,mirror?.material?.userData.mirror?.side===-s&&mirror.material.metalness>.9&&mirror.point.z>.63&&mirror.point.z<.68);
      check('no apron bleed '+s,solid(rear(s*.8,.513))?.material!==m.paint);
      const gate=solid(rear(s*.815,.913)),badge=solid(rear(s*.731,.910));
      const stand=gate?.point.z-badge?.point.z;
      check('tailgate castings '+s,badge?.material===m.chrome&&gate?.material===m.paint&&
        stand>.001&&stand<.006,{standMm:stand*1000});
    }
    check('mirror inside windscreen',front(0,1.81)[0]?.material===m.windscreen&&solid(front(0,1.81))?.point.z<.60);
    check('driver side charge flap',solid(side(1,-2.306,1.319))?.material===m.dark&&
      solid(side(-1,-2.306,1.319))?.material===m.paint);
    const seats=[];
    parts.rim.updateWorldMatrix(true,true);
    parts.rim.traverse(o=>{
      if(o.name==='hex-end'){
        const c=new T.Box3().setFromBufferAttribute(o.geometry.attributes.position).getCenter(new T.Vector3());
        seats.push(Math.hypot(c.y,c.z)*2000);
      }
    });
    check('eight lugs on each face / six pairs of lands',seats.length===16&&
      seats.every(mm=>Math.abs(mm-165.1)<.1)&&countNamed('3x-machined-face',parts.rim)===12&&
      countNamed('3x-rim-ear',parts.rim)===24,
      {lugCircleMm:seats[0],totalStuds:seats.length});
    for(const s of [-1,1]){
      const rim=parts.rim;
      const port=t=>{
        const r=.592*.2286,p=new T.Vector3(s*.28,r*Math.cos(t),s*r*Math.sin(t));
        return new T.Raycaster(rim.localToWorld(p),new T.Vector3(-s,0,0).transformDirection(rim.matrixWorld),0,.27)
          .intersectObject(rim,true).length===0;
      };
      let openings=0,webs=0;
      for(let i=0;i<12;i++){
        if(port(i*Math.PI/6))openings++;
        if(!port((i+.5)*Math.PI/6))webs++;
      }
      check('triangular and elongated windows '+s,openings===12&&webs===12,{openings,webs});
    }
  }
  if(spec.bodyStyle==='urus'){
    const bare=new T.Box3(),bounds=new T.Box3(),point=new T.Vector3();
    body.traverse(o=>{
      if(!o.isMesh||!o.visible||o.material.map?.isCanvasTexture)return;
      const p=o.geometry.attributes.position,matrix=inverse.clone().multiply(o.matrixWorld);
      for(let i=0;i<p.count;i++){
        bounds.expandByPoint(point.fromBufferAttribute(p,i).applyMatrix4(matrix));
        if(o.parent.name!=='urus-side-mirror')bare.expandByPoint(point);
      }
    });
    const size=bounds.getSize(new T.Vector3());
    check('finished length including lip',Math.abs(size.z-spec.length)<.003,{lengthM:size.z});
    check('finished height',Math.abs(bounds.max.y-spec.height)<.003,{heightM:bounds.max.y});
    check('mirror span',Math.abs(size.x-2.181)<.003,{spanM:size.x});
    check('body width including pulls and wheel moldings',countNamed('urus-side-mirror')===2&&
      Math.abs(bare.max.x-1.013)<.001&&Math.abs(bare.min.x+1.013)<.001,
      {widthM:bare.max.x-bare.min.x,leftM:bare.max.x,rightM:bare.min.x});
    check('three dividers in separate bumper opening',countNamed('urus-valance-divider')===3&&
      solid(rear(.150,.56))?.name==='urus-rear-slot-shadow'&&
      solid(rear(0,.56))?.name==='urus-valance-divider');
    check('five shallow guard ribs',countNamed('urus-drawn-diffuser-rib')===5&&
      solid(rear(.130,.361))?.name==='urus-diffuser-guard');
    for(const x of [-.33,-.185,-.04])for(const z of [-2.036,-2.019,-1.993,-1.966]){
      const pane=roof(x,z)[0];
      check('clear backlight '+x+' / '+z,pane?.name==='urus-formed-rear-glass',{first:pane?.name});
    }
    check('right fuel flap only',solid(side(-1,-1.65,1.221))?.name==='urus-tank-door-seal'&&
      solid(side(1,-1.65,1.221))?.material===m.paint);
    for(const s of [-1,1]){
      // Side profile landmarks projected from the wheel centres. Read
      // the sheet itself behind hardware, then verify the actual handles
      // in front. Compare the long highlight to both sides of the fold.
      const skin=(z,y)=>side(s,z,y).find(h=>h.name?.startsWith('urus-continuous-door-sheet-'));
      for(const [z,y] of [[-.035,.946],[-1.155,1.049]]){
        const grab=solid(side(s,z,y)),dish=skin(z,y);
        const depth=dish?.distance-grab?.distance;
        check('separate horizontal door pull '+s+' / '+z,
          grab?.name==='urus-sculpted-door-handle'&&depth>.035&&depth<.053,{depth});
        const below=z+.252,h=y-.180;
        const p=[-.11,0,.11].map(t=>skin(below+t,h-t*.09));
        const dent=p[1]?.distance-(p[0]?.distance+p[2]?.distance)*.5;
        check('continuous draw below handle '+s+' / '+z,Math.abs(dent)<.0065,{dent});
      }
      for(const [z,y] of [[-.93,1.081],[-.54,1.052],[-.12,1.012],[.32,.963],[.66,.927]]){
        const strip=[-.038,0,.038].map(t=>skin(z,y+t)?.distance);
        const crown=(strip[0]+strip[2])*.5-strip[1];
        check('shoulder ridge '+s+' / '+z,crown>.004&&crown<.022,{crown});
      }
      check('raised sill kick ahead of the rear arch '+s,
        solid(side(s,-.466,.447))?.name==='urus-formed-carbon-sill'&&
        solid(side(s,.650,.447))?.material===m.paint);
      const guide=front(.713*s,.919);
      check('open light guide beneath cover '+s,guide[0]?.name==='urus-formed-clear-headlamp-cover'&&
        solid(guide)?.name==='urus-headlamp-lower-light-guide'&&solid(guide).distance-guide[0].distance>.002);
      check('seam between fixed and moving lamps '+s,solid(rear(s*.711,1.080))?.name==='urus-lamp-gate-seal');
      for(const x of [.680,.744])optic('horizontal rear guide '+s+' / '+x,rear(s*x,1.080),[.004,.014],m.red);
      optic('lower fork '+s,rear(s*.870,1.055),[.003,.013],m.red);
      optic('upper fork '+s,rear(s*.856,1.102),[.003,.013],m.red);
      optic('segmented reverse optics '+s,rear(s*.733,1.054),[.004,.013],m.reverse);
      optic('quarter lens '+s,side(s,-2.235,1.107),[.001,.008],m.red);
      check('bumper reflector sits in the outer cheek '+s,
        solid(rear(s*.76,.522))?.name==='urus-bumper-reflector');
      check('no tail skin over end casting '+s,solid(rear(s*.683,.481))?.name==='urus-aero-shoulder');
    }
    const rim=parts.rim;
    rim.updateWorldMatrix(true,true);
    for(const s of [-1,1]){
      const first=(u,t)=>{
        const r=.2794*u,p=new T.Vector3(.32*s,r*Math.cos(t),s*r*Math.sin(t));
        return new T.Raycaster(rim.localToWorld(p),new T.Vector3(-s,0,0).transformDirection(rim.matrixWorld),0,.31)
          .intersectObject(rim,true)[0];
      };
      for(let i=0;i<5;i++){
        const t=i*.4*Math.PI;
        check('Helianthus web and both open cells '+s+' / '+i,first(.53,t)?.object?.name==='helianthus-spine'&&
          !first(.604,t+.2*Math.PI)&&!first(.834,t));
      }
    }
  }
  if(spec.bodyStyle==='earthcruiser'){
    check('ISUZU crest and offset EXP',solid(front(0,1.312))?.material===m.chrome&&
      solid(front(.53,1.457))?.material===m.dark&&solid(front(-.53,1.457))?.material===m.paint);
    const slot=solid(front(.053,.650)),fascia=solid(front(.012,.776));
    check('winch opens through crossmember',slot?.material===m.black&&fascia.point.z-slot.point.z>.050,
      {recessMm:(fascia?.point.z-slot?.point.z)*1000});
    check('entry assembly is only on the passenger side',
      solid(side(-1,-1.128,1.890))?.material===m.black&&solid(side(-1,-1.828,1.224))?.material===m.dark&&
      solid(side(1,-1.128,1.890))?.material===m.whiteShell&&solid(side(1,-1.828,1.224))?.material===m.whiteShell);
    // The camper is batched by material at export. Probe all twelve stems
    // or crossbars in the finished cap rather than counting source meshes.
    const cap=solid(rear(-.339,2.683));
    for(const [finish,points] of [[m.dark,[.811,.739,.698,.625,.585]],
      [m.black,[.530,.467,.404,.339,.295,.253,.189]]]){
      const marks=points.map(x=>solid(rear(x,x===.739?2.671:2.683)));
      const depths=marks.map(h=>(cap?.point.z-h?.point.z)*1000);
      check('all strokes visible on closed cap '+points[0],cap?.material===m.whiteShell&&
        marks.every(h=>h?.material===finish)&&depths.every(d=>d>.94&&d<2.3),{depths});
    }
    for(const s of [-1,1]){
      const seat=solid(rear(s*.888,2.668)),clasp=solid(rear(s*.888,2.577));
      check('draw catch holds the overhanging lid '+s,seat?.material===m.satinMetal&&
        clasp?.material===m.satinMetal&&clasp.point.z<seat.point.z-.008&&seat.point.z<cap.point.z-.007,
        {seat:seat?.name,clasp:clasp?.name});
    }
    const cover=solid(rear(-.575,1.518)),locker=solid(rear(.49,1.45));
    check('covered spare sits beside the rear locker',cover?.material===m.canvas&&locker?.material===m.whiteShell&&
      locker.point.z-cover.point.z>.117&&locker.point.z-cover.point.z<.154);
    const {rim}=parts;
    rim.updateWorldMatrix(true,true);
    for(const s of [-1,1]){
      optic('NPR reflector '+s,front(s*.754,1.028),[.014,.024],m.headlampCore);
      optic('swept indicator '+s,front(s*.754,1.238),[.012,.021],m.amber);
      optic('recessed corner seat '+s,front(s*.695,.758),[.008,.018],m.grille);
      for(let j=0;j<6;j++)optic('light bar '+s+' / '+j,front(s*(j+.5)*.0423,1.156),[.002,.004],m.white);
      for(const [x,y,mat] of [[.473,2.415,m.reverse],[.584,2.293,m.red],[.695,2.165,m.amber],[.847,.875,m.red]])
        optic('EXP rear '+s+' / '+y,rear(s*x,y),[.002,.012],mat);
      for(const z of [-2.581,.347]){
        const hit=side(s,z,2.239)[0],reply=side(s,z,1.883)[0];
        check('coach sash and utility light '+s+' / '+z,
          hit?.material===m.privacyGlass&&s*hit.point.x>1.077&&s*reply.point.x>1.100,
          {sash:hit?.point.x,lamp:reply?.point.x});
      }
      for(const y of [.682,.703,.768,.964]){
        const hit=solid(side(s,spec.wheelbase*.5,y));
        check('open front arch '+s+' / '+y,!hit||s*hit.point.x<.574,{firstX:hit?.point.x});
      }
      const tape=rear(-.575+s*.249,1.57),cloth=tape.find(h=>h.material===m.canvas);
      const gap=cloth?.distance-tape[0]?.distance;
      check('webbing follows the spare '+s,tape[0]?.material===m.rubber&&gap>.002&&gap<.009,
        {gapMm:gap*1000});
      const cheek=solid(front(s*.95,1.945)),handle=solid(side(s,1.148,1.314));
      check('front cheek and rebated cab handle '+s,cheek?.material===m.paint&&
        cheek.point.z>2.22&&handle?.material===m.dark&&s*handle.point.x>1.021);
      let open=0,web=0,fasteners=0;
      for(let j=0;j<24;j++){
        const cast=(r,t)=>new T.Raycaster(new T.Vector3(.30*s,r*Math.cos(t),s*r*Math.sin(t)),
          new T.Vector3(-s,0,0),0,.29).intersectObject(rim,true);
        const t=j*Math.PI/12,hits=cast(.150,t);
        if(j%2===0&&!hits.length)open++;
        if(j%2===1&&hits[0]?.distance<.188)web++;
        if(cast(.1991,t+Math.PI/24).some(h=>h.object.material.userData.automotive==='satinMetal'))fasteners++;
      }
      check('12 open ports, 12 lands and 24 rim fasteners '+s,open===12&&web===12&&fasteners===24,
        {open,web,fasteners});
    }
  }
  if(spec.bodyStyle==='g580'||spec.bodyStyle==='g63six'){
    const ev=spec.bodyStyle==='g580';
    const ribs=body.getObjectsByProperty('name',ev?'gclass-step-flute':'g63-six-step-flute');
    let swept=0;
    for(const rib of ribs){
      const b=new T.Box3().setFromObject(rib).applyMatrix4(inverse),c=b.getCenter(new T.Vector3());
      for(const t of [-.82,0,.82]){
        const origin=new T.Vector3(c.x,c.y+.030,c.z+t*(b.max.z-c.z));
        const ray=new T.Raycaster(body.localToWorld(origin),new T.Vector3(0,-1,0).transformDirection(body.matrixWorld));
        const hit=ray.intersectObject(rib,false)[0];
        if(hit&&Math.abs(hit.distance-(ev?.028:.0275))<.00015&&
            Math.abs(b.max.z-b.min.z-(ev?1.685:1.725))<.0001)swept++;
      }
    }
    check('four raised running board ribs on each side retain the full stock span',ribs.length===8&&swept===24,{swept});
  }
  if(spec.bodyStyle==='g580'||spec.gClassVariant==='squared'||spec.bodyStyle==='g63six'){
    check('fluted indicators, rolled corners and bonnet seal',countNamed('gclass-indicator-prism')===50&&
      countNamed('gclass-rolled-bonnet-fold')===2&&countNamed('gclass-folded-bonnet-seal')===1);
    const podZ=spec.bodyStyle==='g63six'?2.674:2.034;
    for(const s of [-1,1]){
      const indicator=roof(s*.815,podZ),prism=solid(indicator);
      const height=indicator[0]?.point.y-prism?.point.y;
      check('indicator prism beneath clear cap '+s,indicator[0]?.name==='gclass-indicator-lens-cap-'+s&&
        indicator[0].material.transparent&&prism?.name==='gclass-indicator-prism'&&height>.003&&height<.008,
        {heightMm:height*1000,first:indicator[0]?.name,back:prism?.name});
    }
  }
  if(spec.bodyStyle==='g580'||spec.gClassVariant==='squared'){
    const ev=spec.bodyStyle==='g580',rise=ev?0:.271;
    const emblem=solid(roof(0,2.126));
    check('bonnet medallion sits above the pressing',emblem?.name==='gclass-bonnet-star-facets',{first:emblem?.name});
    const face=solid(front(0,.650+rise));
    check('plate sits ahead of the central bumper',face?.name.startsWith('gclass-front-plate-lettering')||
      face?.name==='gclass-number-plate',{first:face?.name});
    for(const s of [-1,1]){
      const pupil=solid(front(s*.658,.918+rise));
      const edges=[[.642,.918],[.674,.918],[.658,.902],[.658,.934]]
        .map(([x,y])=>solid(front(s*x,y+rise)));
      const lip=solid(front(s*.683,.918+rise));
      check('convex projector inside chrome lip '+s,pupil?.name==='gclass-projector-core'&&
        edges.every(h=>h?.name===pupil.name&&pupil.point.z-h.point.z>.0025&&pupil.point.z-h.point.z<.007)&&
        lip?.name==='gclass-projector-lip'&&lip.point.z<pupil.point.z-.005);
      const left=s*.635;
      optic('projector within its glass '+s,front(left+s*.022,.918+rise),[.004,.017],m.optic);
      optic('split light guide '+s,front(left,1.003+rise),[.002,.016],m.drl);
      optic('inner LED cup '+s,front(left-s*.053,.917+rise),[.004,.021],m.drl);
      optic('open tail guide '+s,rear(s*.746,.795+rise),[.0015,.009],m.red);
      optic('white bar nested inside guide '+s,rear(s*.746,.756+rise),[.0015,.009],m.reverse);
      const outer=solid(rear(s*.866,.756+rise)),inner=solid(rear(s*.629,.756+rise));
      check('red light guide wraps outboard and stays open inboard '+s,outer?.material===m.red&&
        inner?.material!==m.red,{inside:inner?.name,outside:outer?.name});
      for(const z of [-.101,-.986]){
        const hits=side(s,z,.995+rise),floor=hits.find(h=>h.material===m.paint);
        const space=floor?.distance-hits[0]?.distance;
        check('drawn door grip '+s+' / '+z,hits[0]?.name==='gclass-raised-grip'&&space>.054&&space<.084,
          {depthMm:space*1000,first:hits[0]?.name});
      }
      const rim=parts.rim,bolts=ev?5:8,pitch=ev?.130:.1651;
      const test=(r,a)=>new T.Raycaster(new T.Vector3(.31*s,r*Math.cos(a),s*r*Math.sin(a)),
        new T.Vector3(-s,0,0),0,.307).intersectObject(rim,true)[0]?.object.name;
      let nuts=0,rails=0,gaps=0;
      for(let j=0;j<bolts;j++){
        if(test(pitch*.5,j*Math.PI*2/bolts)==='hex-end')nuts++;
      }
      let ledges=0;
      for(let j=0;j<(ev?5:8);j++){
        const theta=Math.PI*2/(ev?5:8),a=theta*(j+(ev?0:.5)),r=(ev?.254:.2794)*.816;
        if(ev){
          for(const branch of [-1,1]){
            if(test(r,a+branch*.284)==='g580-spoke-channel'&&
               test(r,a+branch*.227)==='g580-twin-lip'&&
               test(r,a+branch*.340)==='g580-twin-lip'&&
               test(r,a+branch*.249)==='g580-paired-spoke')rails++;
          }
          if(!test(.254*.642,a))gaps++;
          if(!test(.254*.620,a+theta*.5))gaps++;
          if(test(.254*.792,a+theta*.5)==='g580-aero-ledge')ledges++;
        }else{
          for(const branch of [-1,1])if(test(r,a+branch*.18)==='g63-polished-fork')rails++;
          if(!test(r,a))gaps++;
          if(!test(r,a+theta*.5))gaps++;
        }
      }
      check('alloy lug pattern and daylight between spokes '+s,nuts===bolts&&
        rails===(ev?10:16)&&gaps===rails&&ledges===(ev?5:0),{nuts,rails,gaps,ledges});
    }
    if(ev){
      for(const s of [-1,1]){
        const sensor=solid(front(s*.732,.586));
        check('bumper sensor '+s,sensor?.name==='gclass-radar-eye',{first:sensor?.name});
        const bar=solid(front(s*.734,.549)),cell=solid(front(s*.71475,.505));
        check('open rectangular radiator cell '+s,bar?.name.startsWith('gclass-recessed-lower')&&
          cell?.material===m.gTrim&&bar.point.z-cell.point.z>.039,{web:bar?.name,cavity:cell?.name});
        check('twin bars terminate next to the emblem '+s,[.843,.917].every(y=>
          solid(front(s*.360,y))?.name==='g580-black-panel-louver'&&
          solid(front(s*.134,y))?.name!=='g580-black-panel-louver'));
        const pad=solid(rear(s*.461,.532)),reflect=solid(rear(s*.738,.554));
        check('two step pads and passive reflectors '+s,pad?.name==='gclass-step-pad'&&
          reflect?.material===m.gReflector);
        for(const axle of [-1.445,1.445]){
          const flat=solid(side(s,axle,.945)),liner=solid(side(s,axle,.857));
          check('square arch and dark recessed tub '+s+' / '+axle,flat?.material===m.paint&&s*flat.point.x>.946&&
            liner?.material===m.rubber&&s*liner.point.x<.702,{crown:flat?.name,tub:liner?.name});
        }
      }
      const port=solid(side(-1,-1.445,1.133)),opposite=solid(side(1,-1.445,1.133));
      check('closed charging door on passenger side only',port?.name==='g580-body-color-charge-door'&&
        opposite?.name!=='g580-body-color-charge-door');
      const star=solid(rear(.067,1.185)),top=solid(rear(.067,1.44));
      check('offset crowned box and separate lid',star?.name==='g580-box-star-facets'&&
        top?.name==='g580-design-box-compound-lid'&&star.point.z<top.point.z-.009);
      // The whole back of the box moves 29 mm outward for the arm.
      // A seal at 52 percent of the return shifts by 15 mm. Both its
      // hinge pins should still meet one vertical axis.
      const latch=solid(side(-1,-2.305,1.254)),grip=solid(side(-1,-2.305,1.203));
      check('design box release above handle on right',latch?.name==='g580-box-release'&&
        grip?.name==='g580-box-grip',{upper:latch?.name,lower:grip?.name});
      for(const h of [1.067,1.308]){
        const pivot=solid(side(1,-2.297,h+(1.17-h)*.038));
        check('left hinge on box '+h,pivot?.name==='g580-box-pivot',{at:pivot?.name});
      }
      const seal=solid(side(-1,-2.2974,1.124));
      check('box split behind lid and roof seal',seal?.name==='g580-box-side-gasket'&&
        [-.74,0,.74].every(x=>solid(rear(x,1.937))?.name==='g580-header-gasket'),{seal:seal?.name});
      const hand=solid(rear(-.458,.995)),dish=solid(rear(-.458,1.025));
      check('tailgate grasp and finger bowl',hand?.name==='gclass-boot-grip-highlight'&&
        dish?.name==='gclass-tailgate-finger-bowl'&&dish.point.z-hand.point.z>.050);
    }
  }
  if(spec.gClassVariant==='squared'){
    const {rim}=parts;
    for(const [face,ray,y] of [['amber',front,2.188],['red',rear,2.209]]){
      for(const x of [-.779,-.165,0,.165,.779]){
        const hits=ray(x,y),lamp=solid(hits),first=hits[0];
        const gap=lamp?.distance-first?.distance;
        check('clearance lamp under lens '+face+' / '+x,first?.name==='g63-clearance-lens'&&
          lamp?.name==='g63-clearance-'+face&&lamp.material.userData.nativeRole==='lens'&&
          lamp.material.emissiveIntensity>0&&gap>.001&&gap<.004,
          {first:first?.name,lamp:lamp?.name,depthMm:gap*1000});
      }
      for(const s of [-1,1]){
        const hits=side(s,face==='amber'?1.995:-2.011,1.266),back=solid(hits);
        check('unobstructed side marker '+face+' / '+s,hits[0]?.name==='g63-side-marker-lens'&&
          back?.name==='g63-side-marker-'+face&&Math.abs(back.point.x-s*.932)<.004,
          {first:hits[0]?.name,back:back?.name});
      }
    }
    const spoke=solid(front(.336,1.216)),slot=solid(front(.306,1.216));
    check('vertical slats ahead of a visible radiator',spoke?.name==='g63-panamericana-grille-bar'&&
      slot?.point.z<spoke.point.z-.035&&countNamed('g63-panamericana-grille-bar')===13,
      {slat:spoke?.name,slot:slot?.name,depthMm:(spoke?.point.z-slot?.point.z)*1000});
    check('machined forging and portal wheel',countNamed('g63-stem-land',rim)===16&&
      countNamed('g63-polished-fork',rim)===32&&countNamed('hex-end',rim)===16);
    const star=solid(rear(.078,1.587)),top=solid(rear(.078,1.918));
    check('covered hub with exposed spare shoulder',star?.name==='g63-spare-star-facets'&&
      (top?.material===m.rubber||top?.material===m.tread)&&star.point.z<top.point.z-.027,
      {emblem:star?.name,tread:top?.name});
    check('both carrier hoops',countNamed('g63-squared-spare-loop')===2&&countNamed('g63-spare-hinge-fastener')===4);
    let through=0,lands=0;
    const drilled=body.getObjectByName('g63-squared-rear-underride-guard');
    for(const cx of [0,...Array.from({length:8},(_,i)=>.18+.067*i).flatMap(x=>[x,-x])]){
      const hit=x=>rear(x,.501).some(h=>h.object===drilled);
      if(!hit(cx))through++;
      if(hit(cx+.032))lands++;
    }
    check('pierced rear underride bar',through===17&&lands===17&&
      countNamed('g63-squared-rear-underride-guard-bore')===17,{through,lands});
    for(const s of [-1,1]){
      for(const y of [2.202,2.230]){
        const beam=front(s*.491+.0099,y);
        optic('glazed auxiliary emitter '+s+' / '+y,beam,[.001,.009],m.drl);
      }
      for(const z of [-.717,-.587]){
        const pipe=solid(side(s,z,.598)),edge=solid(side(s,z,.627));
        check('open exhaust under step '+s+' / '+z,removableChrome(edge)&&
          pipe?.name==='g63-recessed-pipe'&&pipe.distance-edge.distance>.064,
          {outer:edge?.name,pipe:pipe?.name,depthMm:1000*(pipe?.distance-edge?.distance)});
      }
      for(const axle of [-1.436,1.436]){
        const flags=[];
        for(const dz of [-.42,-.30,0,.30,.42]){
          const probe=solid(side(s,axle+dz,Math.abs(dz)>.40?.79:1.013));
          if(probe?.material===m.paint||s*probe?.point.x>.842)flags.push([dz,probe.name,probe.point.x]);
        }
        check('clear raised arch and no donor paint crescent '+s+' / '+axle,!flags.length,{flags});
      }
    }
  }
  if(spec.bodyStyle==='g63six'){
    const {rim}=parts,beadRadius=spec.rimDiameterInches*.0127;
    check('beadlock hardware on both sides',countNamed('beadlock-locknut',rim)===36&&
      countNamed('beadlock-hub-inlay',rim)===2&&countNamed('beadlock-outer-inlay',rim)===2&&
      countNamed('beadlock-star-facets',rim)===2);
    for(const s of [-1,1]){
      let open=0,closed=0;
      const window=t=>{
        const start=new T.Vector3(s*.5,.548*beadRadius*Math.cos(t),s*.548*beadRadius*Math.sin(t));
        const ray=new T.Raycaster(start.applyMatrix4(rim.matrixWorld),
          new T.Vector3(-s,0,0).transformDirection(rim.matrixWorld),0,.496);
        return ray.intersectObject(rim,true).length;
      };
      for(let j=0;j<6;j++){
        if(!window(j*Math.PI/3))open++;
        if(window((j+.5)*Math.PI/3))closed++;
      }
      check('six through openings between solid webs '+s,open===6&&closed===6,{open,closed});
      optic('xenon projector '+s,front(s*.650,1.239),[.010,.025],m.optic);
      check('washer '+s,solid(front(s*.494,1.232))?.name==='g63-six-washer-jet');
      for(let i=-2;i<=2;i++)
        optic('numbered DRL '+s+' / '+i,front(s*.635+i*.046,1.079),[.001,.006],m.drl);
      for(const z of [-.248,-.118]){
        const edge=solid(side(s,z,.669)),bore=solid(side(s,z,.640));
        check('recessed side pipe '+s+' / '+z,removableChrome(edge)&&
          bore?.name==='g63-recessed-pipe'&&bore.distance-edge.distance>.064);
      }
      const windowGlass=side(s,-.689,1.822)[0],post=side(s,-.817,1.822)[0];
      check('bounded cab quarter pane '+s,windowGlass?.material===m.privacyGlass&&post?.material===m.paint,
        {glass:windowGlass?.name,pillar:post?.name});
      const at=(z,y)=>side(s,z,y)[0];
      for(const y of [1.642,1.828,1.977]){
        const vent=at(-.848+.112*(y-1.818),y);
        check('sloping pickup vent on the rear pillar '+s+' / '+y,
          /^g63-six-cab-(vent|louvre)$/.test(vent?.name)&&
          at(-.554,y)?.material===m.privacyGlass&&at(-.763+.103*(y-1.828),y)?.material===m.privacyGlass,
          {vent:vent?.name});
      }
      check('wider glass at the base of the fixed quarter '+s,
        at(-.789,1.664)?.material===m.privacyGlass&&at(-.789,1.976)?.material===m.paint);
      optic('rear inboard brake '+s,rear(s*.697,1.041),[.003,.018],m.red);
      optic('rear outboard reverse '+s,rear(s*.839,.992),[.003,.018],m.reverse);
      optic('rear outboard amber '+s,rear(s*.839,1.043),[.002,.014],m.amber);
    }
    for(const s of [-1,1]){
      for(const z of [-1.13,-1.795,-2.272,-2.590]){
        const strip=solid(side(s,z,1.276)),edge=solid(side(s,z,1.311));
        check('waist strip continues across pickup '+s+' / '+z,
          strip?.name==='g63-six-bed-protective-molding-'+s&&edge?.material===m.paint,
          {strip:strip?.name,edge:edge?.name});
      }
      const lid=solid(side(s,-2.636,1.174));
      check('single rear filler '+s,(lid?.name==='g63-six-filler-cap')===(s===-1)&&lid?.material===m.paint,{first:lid?.name});
      check('four horizontal bed boards '+s,[1.582,1.514,1.446,1.378].every((y,i)=>{
        const p=solid(probe([0,y,-1.710],[s,0,0]));
        return p?.name==='g63-six-bamboo-inner-side-'+s+'-'+i;
      }));
      check('both guard rails beyond drilled pan '+s,[.563,.508].every(y=>
        solid(rear(s*.74,y))?.name==='g63-six-rear-tube'));
    }
    check('closed short sliding panel',solid(roof(0,.58))?.name==='g63-six-closed-hatch'&&
      solid(roof(.538,.58))?.name==='g63-six-hatch-seal');
    check('all six lamps behind each roof lens',countNamed('g63-six-roof-emitter')===12);
    check('four lashing eyes and two recessed channels',countNamed('g63-six-lashing-eye')===4&&
      countNamed('g63-six-channel-inlay')===2&&countNamed('g63-six-bamboo-end-board')===30);
    const backlight=rear(.139,1.903)[0],press=rear(.139,1.689)[0];
    check('short backlight and stamped return',backlight?.material===m.privacyGlass&&press?.material===m.paint,
      {glass:backlight?.name,press:press?.name});
    // Prove the actual bores clear each face, including its return and
    // liner. A black decal or backing in the hole would fail this check.
    for(const [guard,n,pitch,cy,cz,ny,nz,step] of [
      ['vented-front-skid-plate',10,.115,.637256,2.860068,-.698,.716,.048],
      ['forward-sump-guard',5,.192,.553106,2.675862,-.966,.258,.063],
      ['rear-apron',3,.179,.651787,-2.806014,-.458,-.889,.070],
      ['rear-pan',5,.181,.539444,-2.648048,-.952,-.306,.057]
    ]){
      let open=0,lands=0;
      const cast=x=>solid(probe([x,cy+ny*.4,cz+nz*.4],[0,-ny,-nz]));
      for(let j=0;j<n;j++){
        const x=(j-(n-1)*.5)*pitch;
        const center=cast(x),edge=cast(x+(x>0?-step:step));
        if(!center||center.distance>.43)open++;
        if(edge?.name==='g63-six-'+guard)lands++;
      }
      check('open holes and face between holes / '+guard,open===n&&lands===n,{open,lands,n});
    }
    check('front plate clear on both lines',[.882,.921,.969,.989].every(y=>
      solid(front(.099,y))?.name==='g63-six-licence-board'));
    const center=solid(front(0,1.275));
    check('single raised three-point star',center?.name==='g63-six-star-facets'&&
      countNamed('g63-six-star-facets')===1,{center:center?.name});
    const web=solid(front(.280,1.307536)),surface=solid(front(.280,1.318694));
    check('two levels in diamond screen',web?.name==='g63-six-open-upper-grille'&&
      surface?.name==='g63-six-radiator'&&web.point.z-surface.point.z>.028,{a:web?.name,b:surface?.name});
  }
  if(spec.bodyStyle==='monster'){
    for(const s of [-1,1]){
      // Sample across each cap, avoiding the shared fan vertex in its center.
      const points=[[-.016,.003],[.015,-.004],[.005,.018],[-.003,-.017]];
      const lit=(x,material,z)=>points.every(([u,v])=>{
        const h=solid(rear(s*(x+u),1.605+v));
        return h?.material===material&&Math.abs(h.point.z-z)<.001;
      });
      check('rear lenses remain visible inside the uprights '+s,
        lit(.398,m.red,-2.151)&&lit(.300,m.reverse,-2.172));
    }
    const flank=body.getObjectByName('grave-digger-panel-wagon-side');
    const roofSheet=body.getObjectByName('grave-digger-domed-wagon-roof');
    const flag=body.getObjectByName('grave-skull-flag');
    const plate=body.getObjectByName('monster-contingency-plate');
    for(const [obj,id] of [[flank,'PanelNight'],[roofSheet,'Crown'],[flag,'Pirate'],[plate,'Belly']]){
      const uv=obj.geometry.attributes.uv;
      let high=-Infinity,low=Infinity;
      for(let i=0;i<uv.count;i++){
        const a=uv.getX(i),b=uv.getY(i);
        high=Math.max(high,a,b);low=Math.min(low,a,b);
      }
      const print=obj.material.map?.userData.print;
      check('in-range UVs on '+id,print?.name==='TD_'+id&&typeof print.draw==='function'&&
        high<=1.000001&&low>=-1e-6&&high-low>.72,{low,high});
    }
    flag.geometry.computeBoundingBox();
    check('one gathered black flag with both hems',countNamed('grave-skull-flag')===1&&
      countNamed('grave-stitched-hem')===2&&flag.geometry.boundingBox.max.x-flag.geometry.boundingBox.min.x>.22);
    for(const s of [-1,1]){
      const face=front(s*.849,2.181),center=solid(face);
      const inner=solid(front(s*.881,2.18)),outer=solid(front(s*.913,2.179)),trim=solid(front(s*.939,2.18));
      check('bright core, red annulus and silver trim '+s,center?.name==='monster-focus'&&
        inner?.name==='monster-constant-red-headlight'&&outer?.name==='monster-sealed-beam'&&
        trim?.name==='monster-sealed-trim'&&center.point.z-outer.point.z>.012&&
        center.material.emissiveIntensity>inner.material.emissiveIntensity&&inner.material.emissiveIntensity>outer.material.emissiveIntensity,
        {center:center?.name,inner:inner?.name,outer:outer?.name,trim:trim?.name});
      const engine=solid(rear(s*.193,1.919)),fan=solid(rear(s*.193+.105,1.967));
      check('visible motor and cooling blades through open rear '+s,engine?.name==='grave-cooling-center'&&
        fan?.name==='grave-cooling-fan-blade'&&fan.point.z-engine.point.z>.024,{first:engine?.name,second:fan?.name});
      const skull=solid(side(s,-.795,2.719));
      check('unobstructed skull with correct height on panel '+s,skull?.name===flank.name&&
        skull.material===flank.material&&skull.point.x*s>.90,{hit:skull?.name});
      const belly=solid(side(s,.578,1.231)),tip=solid(side(s,-.177,1.067));
      check('green plate behind collector '+s,belly?.name===plate.name&&tip?.name==='grave-exhaust-collector'&&
        s*(tip.point.x-belly.point.x)>.16,{belly:belly?.name,tip:tip?.name});
      const forward=new T.Vector3(s*.358,-.421,.837).normalize();
      const base=new T.Vector3(s*.741,1.148,-.328).addScaledVector(forward,.355);
      const bore=solid(probe(base.toArray(),forward.negate().toArray()));
      check('deep uncapped exhaust at exit '+s,bore?.name==='grave-exhaust-bore'&&bore.distance>.302,
        {hit:bore?.name,depth:bore?.distance});
      // The billboard and lettering must be outside the window. A chassis
      // cross-brace through the usable aperture would fail either ray.
      for(const z of [-.085,-.047]){
        check('open side between hoop and sill '+s+'/'+z,!side(s,z,2.699).some(h=>s*h.point.x>.45));
      }
      const ring=new T.Raycaster(new T.Vector3(s,0,.291),new T.Vector3(-s,0,0),0,.71)
        .intersectObject(parts.rim,true)[0];
      const dish=new T.Raycaster(new T.Vector3(s,0,.17),new T.Vector3(-s,0,0),0,.98)
        .intersectObject(parts.rim,true)[0];
      check('bright bead and recessed inner bowl '+s,ring?.object.name.startsWith('monster-')&&
        dish?.object.name==='monster-hub-dish'&&dish.distance-ring.distance>.34,
        {first:ring?.object.name,second:dish?.object.name,recessM:dish?.distance-ring?.distance});
    }
    const lip=solid(front(.006,2.08)),top=solid(roof(.205,-1.637));
    check('nose shield and painted skull panel exposed',lip?.name==='monster-nose-shield'&&top?.name===roofSheet.name);
    check('40 bead screws per face',countNamed('monster-ring-fastener',parts.rim)===80);
    check('four ribs on long and short shoulder supports',countNamed('monster-shoulder-pad',parts.tire)===384);
    check('white lettering in opposed pairs',countNamed('monster-white-bkt',parts.tire)===4);
  }
  if(spec.bodyStyle==='subaru22b'){
    const first=(location,hits,expected)=>{
      const hit=solid(hits);
      check(location,hit?.name==='22b-'+expected,{visible:hit?.name});
    };
    for(const s of [-1,1]){
      first('headlight filament '+s,front(s*.530,.614),'headlight-bulb');
      first('outboard parabolic reflector '+s,front(s*.720,.616),'parabolic-reflector');
      first('formed blanking plate '+s,front(s*.520,.337),'contoured-sti-fog-cover');
      first('stop chamber '+s,rear(s*.570,.718),'period-incandescent-stop-cell');
      first('inboard reverse reflector '+s,rear(s*.459,.646),'period-clear-reverse-cell');
      first('side lamp return '+s,side(s,-1.920,.714),'red-corner-return');
      first('clear lower return '+s,side(s,-1.977,.636),'clear-corner-return');
      first('paddle above grip '+s,side(s,-.331,.761),'painted-paddle');
      first('fender emblem '+s,side(s,.885,.475),'titanium-oval');
      first('side rubbing strip '+s,side(s,.522,.538),'body-side-molding');
      const tub=solid(side(s,-.983,.487));
      check('bench behind inner wheel well '+s,tub?.name==='22b-wheelhouse-inner-wall'&&
        Math.abs(s*tub.point.x-.590)<.001,{first:tub?.name,x:tub?.point.x});
      const slot=front(s*.36,1.071);
      check('harness aperture '+s,slot.filter(h=>h.name==='reference-open-window').length===2&&!solid(slot));
      first('closed headrest above aperture '+s,front(s*.36,1.155),'headrest');
    }
    check('six separate tapered star inlays',countNamed('22b-crest-star')===6);
    first('large star',front(-.014,.617),'crest-star');
    first('small star',front(.020,.622),'crest-star');
    first('pink field',front(.001,.627),'crest-enamel');
    for(const s of [-1,1]){
      const h=side(s,-1.91,.714)[0];
      check('tinted red lens around corner '+s,h?.name==='22b-ruby-shoulder'&&h.material.transparent&&
        h.material.color.r>.4&&h.material.color.g<.01,{first:h?.name});
    }
    first('intercooler opening',front(0,.864),'recessed-intercooler-mouth');
    first('thin upper wing',roof(.063,-1.972),'adjustable-rear-wing');
    first('lamp in lower bridge',rear(0,.985),'bridge-stop-light');
    first('left side badge',rear(.292,.645),'badge-field');
    first('uncapped left pipe',rear(.389,.262),'exhaust-bore');
    first('right rear fuel door',side(-1,-1.455,.793),'fuel-door');
    check('single right fill port',countNamed('22b-fuel-door')===1);
    check('eight split forks per side',countNamed('22b-bbs-web',parts.rim)===32);
    const glassL=body.getObjectByName('tail-wiper-contact');
    const wiper=new T.Box3().setFromObject(glassL);
    check('rear blade parks left from the middle',wiper.max.x>.414&&wiper.min.x>-.059&&wiper.min.x<.009,
      {min:wiper.min.x,max:wiper.max.x});
    for(const s of [-1,1]){
      const upper=side(s,-.487,1.223),glass=side(s,-1.008,1.196);
      const pillar=solid(upper);
      const belt=upper.find(h=>h.name==='22b-belt-anchor');
      check('anchor under raked pillar '+s,pillar?.name==='22b-black-pillar'&&
        belt?.distance-pillar.distance>.010&&belt.distance-pillar.distance<.045,
        {first:pillar?.name,gapMm:(belt?.distance-pillar?.distance)*1000});
      check('both quarter flanges enclose the glass '+s,glass[0]?.name==='22b-stamped-side-window-frame-'+s&&
        side(s,-1.008,1.117)[0]?.material===m.privacyGlass&&
        side(s,-.514,.98)[0]?.name==='22b-black-pillar');
      const outer=side(s,-1.954,1.105),plate=outer[0],inner=outer[1];
      check('solid curved wing upright '+s,plate?.name==='22b-wing-endplate'&&inner?.name==='22b-wing-inboard'&&
        plate.point.x*s>.705&&inner.distance-plate.distance>.042&&inner.distance-plate.distance<.055&&
        solid(rear(s*.685,1.074))?.name==='22b-wing-rolled-edge'&&
        solid(rear(s*.638,1.220))?.name==='22b-wing-rolled-edge');
      for(const y of [.699,.737]){
        const rays=rear(s*.450,y);
        check('inner rear prism behind cover '+s+' / '+y,rays[0]?.material.transparent&&
          solid(rays)?.name==='22b-inner-ruby-bar'&&solid(rays).distance-rays[0].distance>.0008);
      }
    }
    first('top camber spans centre of glass',rear(0,1.265),'adjustable-rear-wing');
    first('open lower apron shows silencer',rear(.28,.25),'muffler');
    check('three spindles on two panes',countNamed('22b-wiper-spindle')===2&&countNamed('tail-22b-wiper-spindle')===1);
  }
  // Test the first exterior faces on *both* sides. Two-sided materials
  // can hide reversed normals until the sun, viewer or clearcoat moves.
  const mirrored={
    jeep:[[-1.78,1.49,'privacyGlass'],[-1.269,1.31,'hardtop'],[.12,1.488,'glass']],
    bronco:[[-1.68,1.458,'privacyGlass'],[-1.29,1.31,'hardtop'],[.12,1.488,'glass'],[2.02,.63,'black']],
    sedan:[[.27,1.071,'glass'],[1.351,.521,'black']],
    van:[[-1.83,.755,'black'],[1.87,.701,'black'],[1.831,.91,'paint'],[.88,1.583,'glass']],
    hummer:[[-1.72,1.869,'glossBlack'],[-2.2,1.598,'privacyGlass'],[-1.72,1.54,'paint'],[.214,1.556,'glass']]
  };
  for(const s of [-1,1]){
    if(spec.bodyStyle==='bronco'){
      // The shorter bumper turns forward by this station. The straight
      // side return is also probed 100 mm aft.
      const wing=side(s,2.12,.63)[0];
      check('folded front corner '+s,wing?.material===m.black&&
        wing.normal.x*s>.40&&wing.normal.z>.80,{point:wing?.point.toArray(),normal:wing?.normal.toArray()});
    }
    for(const [z,y,material] of mirrored[spec.bodyStyle]??[]){
      const h=side(s,z,y)[0];
      check('outward '+material+' face '+s+'/'+z,h?.material===m[material]&&s*h.normal.x>.82,
        {first:h?.name,normal:h?.normal.x});
    }
    if(['jeep','bronco','sedan'].includes(spec.bodyStyle)){
      const h=probe([s*spec.trackFront/2,spec.tireRadius+.07,spec.wheelbase/2-.017],[0,1,0])[0];
      check('wheel arch faces tread '+s,h?.material===m.black&&h.normal.y<-.96,{first:h?.name,y:h?.normal.y});
    }
    if(spec.bodyStyle==='van'){
      const h=roof(s*.451,2.245)[0];
      check('raised cowl vent '+s,h?.material===m.black&&h.normal.y>.88,{first:h?.name,y:h?.normal.y});
    }
    if(spec.bodyStyle==='g63six')for(const z of [-1.124,-2.095]){
      // At the old wall sample the air store is now the first surface.
      // Probe the open slot between the damper and tank as well.
      const tank=side(s,z,1.130)[0],wall=side(s,z,1.106)[0],top=probe([s*.793,.5,z],[0,1,0])[0];
      check('tandem liner faces wheel '+s+'/'+z,
        tank?.name==='g63-six-accumulator-'+s+'-'+(z< -1.7?1:0)&&tank.normal.x*s>.22&&
        wall?.name==='g63-six-tandem-wheel-liner-'+s&&wall.normal.x*s>.999&&
        top?.name==='g63-six-tandem-wheel-ceiling-'+s&&top.normal.y<-.94,
        {tank:tank?.name,wall:wall?.name,ceiling:top?.name});
    }
    if(spec.bodyStyle==='subaru22b'){
      const mirror=side(s,.629,.974)[0],ledge=roof(s*.552,-1.487)[0];
      check('mirror cap faces outward '+s,mirror?.name==='22b-rounded-mirror-shell-'+s&&mirror.normal.x*s>.8);
      check('painted sill faces sky '+s,ledge?.name==='22b-closed-rear-window-sill'&&ledge.normal.y>.70);
    }
  }
  const pan={
    jeep:[.400,2.09,2.193,.302,1.892,.644,6],
    bronco:[.412,2.098,2.218,.270,1.862,.637,6],
    g580:[.331,2.062,2.221,.323,1.766,.397,6],
    g63:[.538,1.971,2.220,.323,1.766,.668,8]
  }[spec.bodyStyle];
  if(pan){
    const [y,z,lip,x,bolt,rail,n]=pan;
    const underside=(x,z)=>probe([x,-1,z],[0,1,0]);
    const plate=solid(front(0,y));
    check('pressed guard faces the approach with a raked, outward surface',
      plate?.name==='nose-guard-pressing'&&Math.abs(plate.point.z-z)<.006&&
      plate.normal.y<-.6&&plate.normal.z>.11,{at:plate?.point.toArray(),name:plate?.name});
    for(const s of [-1,1]){
      const overlap=underside(.211*s,lip),edge=overlap.find(h=>h.name==='nose-guard-pressing');
      check('forward fold enters behind the bumper '+s,edge&&edge.point.y>overlap[0].point.y&&
        edge.point.y-overlap[0].point.y<.012,{from:overlap[0]?.name,to:edge?.point.y});
      const stay=underside(s*x,bolt),pan=stay.find(h=>h.name==='nose-guard-pressing');
      const saddle=stay.find(h=>h.name==='nose-guard-saddle');
      const frame=probe([s*.60,rail,bolt],[-s,0,0]).filter(h=>h.name==='nose-guard-cheek'&&s*h.point.x>0);
      check('both cheeks reach the frame and the saddle meets the plate '+s,
        saddle&&pan&&Math.abs(saddle.point.y-pan.point.y)<.006&&new Set(frame.map(h=>h.object)).size===2,
        {saddle:saddle?.point.y,sheet:pan?.point.y,cheeks:frame.length});
    }
    check('captive hex heads in the depressions',countNamed('nose-guard-hex')===n);
    if(spec.bodyStyle==='g580'){
      for(const z of [-.835,.126,.714])for(const x of [-.28,0,.28]){
        const floor=solid(underside(x,z));
        check('continuous composite slide plate '+x+' '+z,
          floor?.name==='g580-battery-protector'&&Math.abs(floor.point.y-.257)<.001,{floor:floor?.name});
      }
    }
  }
  return {vehicle:spec.id,count:checks.length,checks};
}

const selected=process.argv.length>2?process.argv.slice(2).map(Number):VEHICLES.map((_,i)=>i);
const results=[];
for(const index of selected){
  const spec=VEHICLES[index],{view,parts}=prepareNativeVehicle(spec);
  try{
    const result=inspect(spec,view,parts);
    assert.ok(result.count,spec.id+' requires geometry checks');
    results.push(result);
    console.log(JSON.stringify(result));
  }finally{view.dispose();}
}
console.log(JSON.stringify({vehicles:results.length,passed:results.reduce((sum,v)=>sum+v.count,0)}));
