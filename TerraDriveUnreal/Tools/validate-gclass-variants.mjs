// Factory-envelope, cavity and shading checks for the original portal models.
// These complement native photographs; they do not establish CAD precision.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import * as T from '../../TerraDrive-v1.13/dist/vendor/three.module.js';
import {VEHICLES} from './native-vehicles.mjs';
import {prepareNativeVehicle} from './vehicle-realism.mjs';
import {SIX_PICKUP,sixOpeningY} from './g63-six-pickup.mjs';
import {vehicleAdditions} from './native-models.mjs';
export const portalStyle=s=>s.bodyStyle==='g63six'||s.gClassVariant==='squared';
export function inspectGVariant(view,spec,parts){
 const six=spec.bodyStyle==='g63six',tests=[],check=(name,pass,observed={})=>{tests.push({case:name,pass,...observed});assert.ok(pass,spec.id+': '+name+' '+JSON.stringify(observed));};
 view.root.updateMatrixWorld(true);const inv=view.body.matrixWorld.clone().invert(),bounds=new T.Box3();let vertices=0,triangles=0,bad=0,nonunit=0;const names=[];
 view.body.traverse(o=>{if(!o.isMesh)return;names.push(o.name);const p=o.geometry.attributes.position,n=o.geometry.attributes.normal,rel=inv.clone().multiply(o.matrixWorld);vertices+=p.count;triangles+=(o.geometry.index?.count??p.count)/3;
  for(let i=0;i<p.count;i++){const q=new T.Vector3().fromBufferAttribute(p,i);bad+=![q.x,q.y,q.z,n.getX(i),n.getY(i),n.getZ(i)].every(Number.isFinite);nonunit+=Math.abs(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))-1)>.001;bounds.expandByPoint(q.applyMatrix4(rel));}});
 const size=bounds.getSize(new T.Vector3());
 check('finite source positions and normals',bad===0,{vertices,nonfinite:bad});
 check('unit shading normals',nonunit/vertices<.001,{nonunit,normalizedFraction:1-nonunit/vertices});
 check('bounded triangle budget without cab duplication',triangles<(six?450000:460000),{triangles,vertices});
 check('roof and roll bar follow the selected reference envelope',Math.abs(bounds.max.y-(six?SIX_PICKUP.height:2.255))<(six?.0254:.001),{actualM:bounds.max.y,referenceStatus:'Photo-based variant envelope; not a certified dimension drawing.'});
 check('body length follows the selected reference envelope',Math.abs(size.z-(six?5.875:4.939))<(six?.065:.001),{actualM:size.z,referenceStatus:six?'Variant dimension estimate.':'4×4² with the factory spare.'});
 check('mirror envelope matches the fitted variant',six?size.x>2.10&&size.x<2.25:Math.abs(size.x-2.285)<.001,{actualM:size.x});
 check('body uses the actual simulator CG',Math.abs(view.body.position.y+spec.cgHeight)<1e-7,{bodyY:view.body.position.y,cg:spec.cgHeight});
 check('detached wheel assets are centred at their export hubs',view.wheels.length===(six?6:4)&&view.wheels.every(w=>w.root.position.length()<1e-8),{wheelCount:view.wheels.length});
 const tire=new T.Box3().setFromObject(parts.tire).getSize(new T.Vector3()),rim=new T.Box3().setFromObject(parts.rim).getSize(new T.Vector3()),rimR=Number(spec.tireSize.match(/R(\d+)/)[1])*.0254/2;
 check('tire outer radius agrees with the physical tire',Math.abs(Math.max(tire.y,tire.z)/2-spec.tireRadius)<.004,{renderM:Math.max(tire.y,tire.z)/2,physicsM:spec.tireRadius});
 check('tire section width retains its source dimension',tire.x>=spec.tireWidth*.99&&tire.x<spec.tireWidth*1.10,{renderM:tire.x,physicsM:spec.tireWidth});
 check('bead-seat wheel size is independent of the larger tire',Math.abs(Math.max(rim.y,rim.z)/2-rimR)<.006,{renderRadiusM:Math.max(rim.y,rim.z)/2,beadRadiusM:rimR});
 const ray=(a,d)=>new T.Raycaster(view.body.localToWorld(new T.Vector3(...a)),new T.Vector3(...d).transformDirection(view.body.matrixWorld),0,12).intersectObject(view.body,true);
 const mat=h=>Array.isArray(h.object.material)?h.object.material[h.face.materialIndex]:h.object.material;
 function glass(name,a,d){const h=ray(a,d)[0];check(name+' is actual first-hit glazing',!!h&&!!mat(h).userData.vehicleGlass,{firstDistanceM:h?.distance});}
 const rise=six?SIX_PICKUP.bodyRise:.271,shift=six?.655:0;
 for(const s of [-1,1])for(const [label,z]of [['front door',.15],['rear door',-.70]])glass(label+' '+s,[s*3,1.61+rise,z+shift],[-s,0,0]);
 glass('windshield',[0,1.61+rise,4],[0,0,-1]);
 if(six){
  check('all three axle positions retain the selected 123-inch first wheelbase and 43-inch tandem spacing',spec.axleOffsetsM?.length===3&&Math.abs(spec.axleOffsetsM[0]-spec.axleOffsetsM[1]-3.12)<.001&&Math.abs(spec.axleOffsetsM[1]-spec.axleOffsetsM[2]-1.10)<.001,{axles:spec.axleOffsetsM,referenceStatus:'Variant wheelbase estimates.'});
  check('2014 Japanese kerb mass, body dimensions and track centres',
    spec.track===1.774&&spec.trackFront===1.774&&spec.trackRear===1.774&&spec.mass===3850&&
    spec.width===2.110&&spec.length===5.875&&spec.wheelbase===4.220);
  check('six-wheel geometry uses explicit CG-relative hardpoints',Math.abs(view.body.position.z)<1e-7,{offsetZ:view.body.position.z});
  glass('rear cab window',[0,1.8,-1.25],[0,0,1]);
  for(const z of [-1.85,-2.35]){const h=ray([0,3,z],[0,-1,0]).find(h=>!mat(h).transparent),y=h&&view.body.worldToLocal(h.point.clone()).y;check('cargo bed is open over its bamboo floor '+z,!!h&&y>.95&&y<1.015,{firstSurfaceM:y});}
  check('pickup has distinct tailgate and closed cab back',names.includes('g63-six-sculpted-tailgate')&&names.includes('g63-six-closed-cab-rear-wall'),{});
  const tailgateZ=x=>{
   const hit=ray([x,1.17,-4],[0,0,1]).find(h=>h.object.name==='g63-six-sculpted-tailgate');
   return hit&&view.body.worldToLocal(hit.point.clone()).z;
  };
  const centre=tailgateZ(0),returns=[-.887,.887].map(x=>tailgateZ(x)-centre);
  check('pickup tailgate is a formed sheet tapering into both rear corners',returns.every(d=>d>.023&&d<.045)&&names.includes('g63-six-tailgate-inner-sheet'),{returnDepthM:returns});
  check('classic AMG front uses twin blades instead of thirteen modern slats',names.filter(n=>n==='g63-six-twin-blade-grille').length===2&&!names.includes('g63-panamericana-grille-bar'),{});
  check('classic front has one emblem with no retained donor badge group',view.body.getObjectsByProperty('name','g63-six-classic-star-badge').length===1&&!view.body.getObjectByName('gclass-rigid-star-badge'),{});
  check('classic front retains two projector assemblies',view.body.getObjectsByProperty('name','g63-six-classic-projector-headlamp').length===2,{});
  const grille=view.body.getObjectByName('g63-six-open-upper-grille');
  check('classic front has open grille cells, separate bumper DRLs and vented skid plate',
    grille?.userData.openCells>50&&names.filter(n=>n==='g63-six-separate-lower-drl-housing').length===2&&
    names.filter(n=>n==='g63-six-skid-vent-recess').length===10&&names.includes('g63-six-vented-front-skid-plate'),
    {cells:grille?.userData.openCells});
  check('classic cabin has separate analogue binnacle and tablet',names.includes('g63-six-analogue-instrument-binnacle')&&names.includes('g63-six-separate-command-tablet')&&!names.includes('gclass-modern-widescreen-frame'),{});
  check('factory front roof spoiler has two recessed LED housings',names.filter(n=>n.startsWith('g63-six-roof-carbon-light-housing-')).length===2,{});
  for(const s of [-1,1]){const o=view.body.getObjectByName('g63-six-cab-lower-rear-closure-'+s),n=o.geometry.attributes.normal;let facing=0;for(let i=0;i<n.count;i++)facing+=n.getX(i)*s;check('lower cab repair faces outward '+s,facing/n.count>.95,{meanNormalX:facing/n.count});}
  let face=0;parts.rim.traverse(o=>{if(o.name==='g63-six-beadlock-perforated-face')face++;});check('both faces have original perforated beadlock wheel plates',face===2,{faces:face});
  const localBounds=o=>new T.Box3().setFromObject(o).applyMatrix4(view.body.matrixWorld.clone().invert());
  let donorStepParts=0;
  view.body.traverse(o=>{if(o.userData.gClassRunningBoard)donorStepParts++;});
  check('pickup carries only the dedicated running boards',donorStepParts===0,{donorStepParts});
  // The largest selectable tire has 12% more radius and 21% more width.
  // Compare full side projections irrespective of travel height or track width.
  // A steered front tire fits within the conservative diagonal bound.
  const largestRadius=Math.max(tire.y,tire.z)*.5*1.12;
  const largestFrontReach=Math.hypot(largestRadius,tire.x*.5*1.21);
  const rearTireFront=spec.axleOffsetsM[1]+largestRadius;
  const frontTireRear=spec.axleOffsetsM[0]-largestFrontReach;
  const longitudinalClearance=b=>({middleGapM:b.min.z-rearTireFront,frontGapM:frontTireRear-b.max.z});
  const clear=c=>c.middleGapM>.05&&c.frontGapM>.05;
  const hoop=view.body.getObjectByName('g63-six-transverse-main-hoop'),hoopBox=localBounds(hoop),hoopTop=hoopBox.max.y;
  check('main hoop reaches above the cab instead of peaking halfway up the bed',hoopTop>SIX_PICKUP.cabRoofY+.025&&hoopTop<SIX_PICKUP.cabRoofY+.10,{cabRoofM:SIX_PICKUP.cabRoofY,hoopTopM:hoopTop});
  check('main hoop is immediately behind the cab and spans the pickup shoulders',hoopBox.max.z<SIX_PICKUP.cabRearZ-.008&&hoopBox.max.z>SIX_PICKUP.cabRearZ-.025&&hoopBox.max.x-hoopBox.min.x>1.50,{bounds:[hoopBox.min.toArray(),hoopBox.max.toArray()]});
  check('native stock envelope includes the new bar and wider fenders',spec.height>=hoopTop-.002&&Math.abs(spec.width-SIX_PICKUP.width)<1e-6,{heightM:spec.height,widthM:spec.width});
  for(const s of [-1,1]){
   const step=view.body.getObjectByName('g63-six-double-cab-step-'+s);
   const stepClearance=longitudinalClearance(localBounds(step));
   check('running board clears both adjacent tire profiles through travel '+s,clear(stepClearance),stepClearance);
   const upright=view.body.getObjectByName('g63-six-hoop-upright-'+s),stay=view.body.getObjectByName('g63-six-rear-stay-'+s),u=localBounds(upright),b=localBounds(stay);
   // Use section centroids for rake. The lowest vertex is on the
   // leading edge of the inclined cut and depends on tube radius.
   const section=(o,end=false)=>{
    const p=o.geometry.attributes.position,n=o.geometry.parameters.radialSegments;
    const sum=new T.Vector3();
    for(let i=0;i<n;i++){
      const point=new T.Vector3().fromBufferAttribute(p,(end?p.count-1-n:0)+i);
      sum.add(view.body.worldToLocal(o.localToWorld(point)));
    }
    return sum.multiplyScalar(1/n);
   };
   const foot=section(upright),peak=section(upright,true),aft=section(stay,true);
   // The ends run inside the rolled wall. The visible tips on the
   // two profile photographs land about 0.16–0.20 and 0.09–0.11 m
   // behind the respective hubs. Check both the hidden termination
   // and the first visible metal on the rendered panel.
   check('upright rakes forward from the bed shoulder '+s,
     u.min.y<1.46&&u.max.y>2.28&&u.max.z<SIX_PICKUP.cabRearZ-.006&&
     peak.z-foot.z>.28&&peak.z-foot.z<.34,{foot:foot.toArray(),peak:peak.toArray()});
   check('long stay returns to the shoulder over the last hub '+s,
     b.max.z> -1.02&&b.max.y>2.27&&b.min.y<1.46&&Math.abs(aft.y-foot.y)<.012&&
     aft.z<foot.z-.94&&aft.z>foot.z-1.02,
     {bounds:[b.min.toArray(),b.max.toArray()],aft:aft.toArray()});
   const sideSkin=view.body.getObjectByName('g63-six-scalloped-bed-side-'+s);
   for(const [pipe,axleIndex,tip,offset] of [[upright,1,foot,.19],[stay,2,aft,.095]]){
     const positions=pipe.geometry.attributes.position,axle=spec.axleOffsetsM[axleIndex];
     let hidden=0,cut=0;
     for(let i=0;i<positions.count;i++){
       const p=view.body.worldToLocal(pipe.localToWorld(new T.Vector3().fromBufferAttribute(positions,i)));
       if(p.y>tip.y+.03)continue;
       cut++;
       const probe=new T.Raycaster(view.body.localToWorld(new T.Vector3(s*1.2,p.y,p.z)),
         new T.Vector3(-s,0,0).transformDirection(view.body.matrixWorld));
       const h=probe.intersectObject(sideSkin,false)[0];
       const x=s*p.x;
       if(h&&x>.889&&x<s*view.body.worldToLocal(h.point.clone()).x-.002)hidden++;
     }
     check('all lower cut vertices lie inside the double skin '+s+' / '+axleIndex,
       hidden===cut&&cut>=16,{hidden,cut});
     const z0=axle-offset;
     const widths=[];
     let first;
     for(const y of [1.470,1.495,1.520,1.565,1.620]){
       let n=0;
       for(let j=-20;j<=38;j++){
         const z=z0+j*.004;
         const probe=new T.Raycaster(view.body.localToWorld(new T.Vector3(s*1.2,y,z)),
           new T.Vector3(-s,0,0).transformDirection(view.body.matrixWorld));
         const h=probe.intersectObjects([pipe,sideSkin],false)[0];
         if(h?.object===pipe){
           if(!first)first=view.body.worldToLocal(h.point.clone());
           n++;
         }
       }
       widths.push(n*.004);
     }
     check('tapered foot enters the upper shoulder just behind the hub '+s+' / '+axleIndex,
       first&&Math.abs(first.z-z0)<.052&&first.y>1.47&&first.y<1.54&&
       widths[0]===0&&widths[2]>0&&widths[2]<widths[3]&&widths[3]<=widths[4]&&
       widths[4]>.054&&widths[4]<.084,
       {axle,first:first?.toArray(),widths});
   }
   check('stainless bar is explicitly structural for rollover collision '+s,upright.material.userData.nativeRole==='structural'&&stay.material.userData.nativeRole==='structural',{});
   for(let j=0;j<2;j++){
    const label=s+'-'+j,tank=view.body.getObjectByName('g63-six-accumulator-'+label);
    const b=localBounds(tank),mid=b.getCenter(new T.Vector3()),geo=tank.geometry;
    // Integrate actual triangles about the tank centre. The 4 mm ports
    // beneath the unions change the result by less than 0.004 litre.
    const vertex=k=>view.body.worldToLocal(tank.localToWorld(
      new T.Vector3().fromBufferAttribute(geo.attributes.position,geo.index.getX(k)))).sub(mid);
    let litres=0;
    for(let k=0;k<geo.index.count;k+=3)litres+=vertex(k).dot(vertex(k+1).cross(vertex(k+2)))*1000/6;
    const belts=view.body.getObjectsByProperty('name','g63-six-tank-strap-'+label);
    for(const band of belts)b.union(localBounds(band));
    const clear=b.min.y-2*spec.tireRadius-.145;
    const hit=ray([mid.x,1.104,mid.z],[0,1,0])[0];
    const roof=ray([mid.x,b.max.y+.001,mid.z],[0,1,0])[0];
    check('formed 20 L air vessel and two bands fit between the tire at bump and the tub '+label,
      Math.abs(litres-20)<.05&&belts.length===2&&clear>.029&&hit?.object===tank&&
      roof?.object.name==='g63-six-tandem-wheel-ceiling-'+s&&roof.distance>.010&&roof.distance<.024,
      {litres,belts:belts.length,clearanceAt145mmBumpM:clear,below:hit?.object.name,above:roof?.object.name,headroomM:roof?.distance});
   }
   for(const [j,hub]of spec.axleOffsetsM.entries()){
    const label=s+'-'+j;
    const item=view.body.getObjectByName('g63-six-damper-reservoir-'+label);
    const b=localBounds(item),c=b.getCenter(new T.Vector3());
    const hit=ray([s*1.38,c.y,c.z],[-s,0,0])[0];
    const gap=spec.track*.5-spec.tireWidth*.5-Math.max(Math.abs(b.min.x),Math.abs(b.max.x));
    const hose=view.body.getObjectByName('g63-six-damper-hose-'+label);
    const gapToEye=hose.geometry.parameters.path.getPoint(1).distanceTo(
      new T.Vector3(s*(j?.638:.560),1.0199,hub+(j?.019:-.058)));
    check('external damper reservoir is visible through the wheel opening and plumbed to the eye '+label,
      hit?.object===item&&Math.abs(c.z-hub)<.10&&b.max.z-b.min.z>.228&&gap>.042&&gapToEye<.0015,
      {firstHit:hit?.object.name,reservoir:c.toArray(),gap,gapToEye});
   }
   const tandem=view.body.getObjectByName('g63-six-carbon-tandem-arch-outer-'+s),t=localBounds(tandem);
   const flare=s>0?t.max.x:-t.min.x;
   check('tandem flare reaches the published width over the nominal tire '+s,
    Math.abs(flare-1.055)<.0005&&flare>spec.track/2+spec.tireWidth/2,
    {flare,tireEdge:spec.track/2+spec.tireWidth/2});
   check('one joined rear fender spans both actual tandem tire centres '+s,t.min.z<spec.axleOffsetsM[2]-.55&&t.max.z>spec.axleOffsetsM[1]+.55,{fenderZM:[t.min.z,t.max.z],axleZM:spec.axleOffsetsM.slice(1)});
   let oldPaint=0,openingProbes=0;
   for(let z=1.54;z<=2.60;z+=.04){
    const hits=ray([s*1.6,sixOpeningY(z)-.025,z],[-s,0,0]);++openingProbes;
    oldPaint+=hits.some(h=>mat(h)===view.materials.paint&&view.body.worldToLocal(h.point.clone()).x*s>.88);
   }
   check('front wheel opening contains no retained rounded donor paint crescent '+s,oldPaint===0,{openingProbes,oldPaint});
   for(let axle=0;axle<3;axle++){
    // Probe actual triangles from the outside through each tire's upper
    // silhouette. A bounding-box test misses painted sheets behind an arch.
    let blocked=0,probes=0;const failures=[];
    for(const bump of [0,.10])for(let deg=15;deg<=165;deg+=5){
     const angle=deg*Math.PI/180,y=spec.tireRadius+bump+Math.sin(angle)*spec.tireRadius,z=spec.axleOffsetsM[axle]+Math.cos(angle)*spec.tireRadius;
     const h=ray([s*1.6,y,z],[-s,0,0]).find(h=>!mat(h).transparent);++probes;
     const x=h?Math.abs(view.body.worldToLocal(h.point.clone()).x):0;
     if(x>spec.track/2-spec.tireWidth/2+.003){blocked++;failures.push({bump,deg,x,y,z,mesh:h.object.name});}
    }
    check('tire silhouette is clear of bed and cab sheets at axle '+axle+' side '+s,blocked===0,{probes,blocked,failures});
   }
   for(const prefix of ['g63-six-carbon-front-arch-crown-','g63-six-carbon-tandem-arch-crown-','g63-six-painted-bed-rail-','g63-six-tandem-inner-tub-crown-']){
    const o=view.body.getObjectByName(prefix+s),n=o.geometry.attributes.normal;let up=0;for(let i=0;i<n.count;i++)up+=n.getY(i);
    check('upper sheet faces upward '+prefix+s,up/n.count>.35,{meanNormalY:up/n.count});
   }
  }
  const roofHit=ray([0,3,.1],[0,-1,0])[0];
  check('classic pickup roof is solid painted metal instead of the donor panoramic glass',!!roofHit&&mat(roofHit)===view.materials.paint,{mesh:roofHit?.object.name});
  check('rear lamps use the wide horizontal factory layout',[-1,1].every(s=>{const b=localBounds(view.body.getObjectByName('g63-six-horizontal-rear-lamp-housing-'+s));return b.max.x-b.min.x>1.8*(b.max.y-b.min.y);}),{});
  const {armor}=vehicleAdditions(spec);view.root.add(armor);view.root.updateMatrixWorld(true);
  for(const s of [-1,1]){
   const rail=armor.getObjectByName('g63-six-armor-slider-'+s);
   const mounts=armor.getObjectsByProperty('name','g63-six-armor-slider-mount-'+s);
   const sliderBounds=localBounds(rail);
   for(const mount of mounts)sliderBounds.union(localBounds(mount));
   const sliderClearance=longitudinalClearance(sliderBounds);
   check('optional slider and mounts clear both tire profiles in side view '+s,mounts.length===3&&clear(sliderClearance),sliderClearance);
   let blocked=0,probes=0;
   for(const z0 of spec.axleOffsetsM)for(const bump of [0,.10])for(let deg=0;deg<360;deg+=10){
    const a=deg*Math.PI/180,y=spec.tireRadius+bump+Math.sin(a)*spec.tireRadius,z=z0+Math.cos(a)*spec.tireRadius;
    const hits=new T.Raycaster(view.body.localToWorld(new T.Vector3(s*1.6,y,z)),new T.Vector3(-s,0,0),0,3).intersectObject(armor,true);++probes;
    blocked+=hits.some(h=>{const x=Math.abs(view.body.worldToLocal(h.point.clone()).x);return x>spec.track/2-spec.tireWidth/2+.003&&x<spec.track/2+spec.tireWidth/2-.003;});
   }
   check('optional armor and outriggers clear all three moving tire volumes '+s,blocked===0,{probes,blocked});
  }
  armor.removeFromParent();armor.traverse(o=>o.geometry?.dispose());
 }else{
  check('portal axle stations and track centers match the 4×4²',spec.wheelbase===2.872&&spec.trackFront===1.764&&spec.trackRear===1.758,{wheelbaseM:spec.wheelbase});
  check('portal curb mass and front load share',spec.mass===2865&&spec.frontWeightFraction===.55);
  check('portal spec includes the spare and excludes mirror width',spec.length===4.939&&spec.height===2.255&&spec.width===2.095);
  check('newer 4x4 squared uses 22-inch wheels with 325/55 tires',spec.tireSize==='325/55R22'&&spec.rimDiameterInches===22,{tireSize:spec.tireSize});
  check('squared has four wide carbon arch faces',names.filter(n=>n.startsWith('g63-squared-carbon-extension-outer-')).length===4,{});
  const top=view.body.getObjectByName('g63-squared-formed-roof-spoiler'),topSize=new T.Box3().setFromObject(top).getSize(new T.Vector3());
  const faceAt=x=>ray([x,2.232,2.85],[0,0,-1]).find(h=>h.object.name==='g63-squared-roof-spoiler-front-return');
  check('formed roof spoiler connects both real aperture recesses',topSize.x>1.60&&topSize.z>.39&&!!faceAt(0)&&!faceAt(.574)&&!faceAt(-.574)&&
    names.filter(n=>n.startsWith('g63-squared-roof-carbon-light-housing-')).length===2,{spoilerWidthM:topSize.x,spoilerDepthM:topSize.z});
  for(const s of [-1,1])for(const axle of [-1.436,1.436]){
   const wall=view.body.getObjectByName('g63-squared-carbon-extension-tub-inboard-wall-'+s+'-'+axle);
   let screened=0;
   for(const dz of [-.30,0,.30])for(const y of [.78,.94,1.04]){
    if(!wall)continue;
    const caster=new T.Raycaster(view.body.localToWorld(new T.Vector3(s*1.20,y,axle+dz)),
      new T.Vector3(-s,0,0).transformDirection(view.body.matrixWorld),0,2);
    const hit=caster.intersectObject(wall)[0];
    // A backing placed on the tire's sidewall would hide the daylight
    // as well. It must sit inboard of the swept tire and face the wheel.
    if(hit&&s*view.body.worldToLocal(hit.point.clone()).x<.40&&s*hit.face.normal.x>.94)screened++;
   }
   const arch=view.body.getObjectByName('g63-squared-carbon-extension-outer-'+s+'-'+axle);
   const bounds3=new T.Box3().setFromObject(arch);
   const lip=s>0?bounds3.max.x:-bounds3.min.x;
   check('carbon lip at factory width and axle station '+s+'/'+axle,
     Math.abs(lip-1.0475)<.0005&&Math.abs(bounds3.getCenter(new T.Vector3()).z-view.body.position.z-axle)<.0005);
   check('4×4² dark tub screens the far side behind tire '+s+'/'+axle,screened===9,{screened});
  }
  const frontArch=view.body.getObjectByName('g63-squared-carbon-extension-outer-1-1.436').geometry.attributes.position;
  const lipGap=Math.min(...Array.from({length:frontArch.count},(_,i)=>Math.abs(frontArch.getZ(i)-1.436)<.05?frontArch.getY(i)-2*spec.tireRadius:Infinity));
  check('4×4² fender crown follows the taller stock tire with a bounded opening',lipGap>.17&&lipGap<.22,{radialClearanceM:lipGap});
  const spare=view.body.getObjectByName('g63-squared-exposed-spare'),box=spare&&new T.Box3().setFromObject(spare).getSize(new T.Vector3());
  check('exposed spare is round and matches the larger tires',!!box&&Math.abs(box.x-box.y)<.002&&Math.abs(box.x/2-spec.tireRadius)<.003,{diametersM:box?.toArray()});
  const carcass=spare.getObjectByName('g63-squared-spare-carcass');
  for(const [side,origin,out,bound] of [
   ['rear sidewall',[.026,-.25,-spec.tireRadius*.82],[0,-1,0],.105],
   ['outer tread',[.026,.015,-spec.tireRadius-.15],[0,0,-1],spec.tireRadius-.004]
  ]){
   const outside=new T.Vector3(...out);
   const direction=outside.clone().negate().transformDirection(carcass.matrixWorld);
   const hit=new T.Raycaster(carcass.localToWorld(new T.Vector3(...origin)),direction).intersectObject(carcass)[0];
   const hitCoordinate=hit&&carcass.worldToLocal(hit.point.clone()).dot(outside);
   const outward=hit?.face.normal.dot(outside);
   const shadingOutward=hit?.normal.dot(outside);
   check('exposed spare '+side+' faces the outside ray',hitCoordinate>bound&&outward>.85&&shadingOutward>.85,{hitCoordinate,outward,shadingOutward});
  }
  const normals=carcass.geometry.attributes.normal;
  const ring=carcass.geometry.parameters.points.length;
  let worstLengthError=0,worstSeamDelta=0;
  for(let i=0;i<normals.count;i+=ring){
   const start=new T.Vector3().fromBufferAttribute(normals,i),end=new T.Vector3().fromBufferAttribute(normals,i+ring-1);
   worstLengthError=Math.max(worstLengthError,Math.abs(start.length()-1),Math.abs(end.length()-1));
   worstSeamDelta=Math.max(worstSeamDelta,start.distanceTo(end));
  }
  check('spare bead seam has matching unit normals',worstLengthError<1e-6&&worstSeamDelta<1e-6,{worstLengthError,worstSeamDelta});
  const badge=view.body.getObjectByName('g63-squared-visible-variant-badge'),badgeBox=new T.Box3().setFromObject(badge);
  const carrier=view.body.getObjectByName('g63-squared-lower-carbon-spare-cover'),carrierBox=new T.Box3().setFromObject(carrier);
  const wheelCenter=new T.Box3().setFromObject(spare).getCenter(new T.Vector3());
  check('4x4 marking fits the lower-half carrier, leaving the wheel visible above',carrierBox.max.y<wheelCenter.y&&badgeBox.min.y>carrierBox.min.y&&badgeBox.max.y<carrierBox.max.y&&!!view.body.getObjectByName('g63-squared-raised-exponent'),{carrierTopY:carrierBox.max.y,wheelCenterY:wheelCenter.y});
 }
 const archNames=names.filter(n=>/-outer-/.test(n)&&/carbon-(arch|extension|front-arch|tandem-arch)/.test(n));
 check('front and rear fender exteriors are explicit closed surfaces',archNames.length===4,{faces:archNames.length,joinedTandem:six});
 for(const name of archNames){const o=view.body.getObjectByName(name),n=o.geometry.attributes.normal,mid=Math.floor(n.count/2),s=name.includes('outer--1')?-1:1;check('fender exterior faces out '+name,n.getX(mid)*s>.9,{normal:[n.getX(mid),n.getY(mid),n.getZ(mid)]});}
 check('brake and reverse remain distinct exported dynamic materials',view.materials.red!==view.materials.reverse&&names.some(n=>n.includes('rear-brake-lamp'))||(!six&&view.materials.red!==view.materials.reverse),{});
 return{vehicle:spec.name,id:spec.id,style:spec.bodyStyle,checks:tests.length,pass:true,sourceOnly:true,geometry:{vertices,triangles,bounds:[bounds.min.toArray(),bounds.max.toArray()]},tests,limitations:['Original photographic reconstruction, not manufacturer CAD or production-game scan.',six?'Reference height includes the visible hoop. The intermediate tandem position is a photo-based estimate.':'Commercial 4×4² dimensions can vary with market and equipment.','Native collision, six-wheel behavior and rendering require separate integration verification.']};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 const rows=[];for(const s of VEHICLES.filter(portalStyle)){const {view,parts}=prepareNativeVehicle(s);try{rows.push(inspectGVariant(view,s,parts));}finally{view.dispose();}}
 assert.equal(rows.length,2);const report={revision:32,sourceOnly:true,pass:true,checks:rows.reduce((n,r)=>n+r.checks,0),vehicles:rows};fs.writeFileSync(new URL('../docs/gclass-variants-validation.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:true,checks:report.checks,vehicles:rows.map(r=>({id:r.id,checks:r.checks,vertices:r.geometry.vertices,triangles:r.geometry.triangles}))}));
}
