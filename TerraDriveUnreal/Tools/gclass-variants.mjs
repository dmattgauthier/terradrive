// Original variant coachwork. Factory photographs/dimensions are references,
// never redistributed meshes. Y up, +Z nose, metres above tyre contact plane.
import {T,box,mesh,surface,mappedPolygon,line,lerp,smooth} from './body-surface.mjs';
import {sixRim} from './gclass-rims.mjs';
import {sixGuard} from './six-fascia.mjs';
import {gClassSteering,instrumentDial,instrumentDisplay} from './cabin-controls.mjs';
import {bumperCorners,portalCarrier,portalGuard,portalOpening,portalSteps} from './g63-squared.mjs';
import {gClassView,gClassRim} from './mercedes-gclass.mjs';
import {refineFactoryTire} from './vehicle-fidelity.mjs';
import {SIX_PICKUP,sixOpeningY,buildSixPickup,buildSixRoof,sixWall,sixFrame} from './g63-six-pickup.mjs';

// Selected dimension/axle envelopes. Unlike the retained modern-G donor
// brochure, an inspectable first-party variant dimension table was not found;
// these remain reference estimates rather than certified OEM measurements.
export const G_VARIANTS=Object.freeze({
 squared:{height:2.250,width:2.100,wheelbase:2.890,bodyRise:.271,tireRadius:.45815,rimInches:22},
 six:SIX_PICKUP
});
const named=(o,n)=>{o.name=n;return o;};
function moveChildren(g,offset){const inner=new T.Group();for(const child of [...g.children]){g.remove(child);inner.add(child);}inner.position.set(...offset);g.add(inner);return inner;}
function markMaterial(m,role){m.userData.automotive=role;m.userData.nativeRole=role;return m;}
function carbon(){return markMaterial(new T.MeshPhysicalMaterial({color:'#171d20',roughness:.32,metalness:0,clearcoat:.7,clearcoatRoughness:.24}),'carbon');}

// Cut triangles, not their bounding boxes: roof/cab side sheets cross the
// pickup's rear wall and must terminate exactly at that wall without spikes.
function clipCabAtZ(body,cut,select=()=>true,keepField=null){
 body.updateWorldMatrix(true,true);const inverse=body.matrixWorld.clone().invert();
 body.traverse(o=>{
  if(!o.isMesh||!select(o))return;
  const g=o.geometry,p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv,idx=g.index;
  const rel=inverse.clone().multiply(o.matrixWorld),back=rel.clone().invert(),P=[],N=[],UV=[],groups=[];
  // The cab is cut at its back. A part wholly forward keeps its authored
  // UV seams, hard edges and indexing intact.
  if(!keepField){
   if(!g.boundingBox)g.computeBoundingBox();
   if(g.boundingBox.clone().applyMatrix4(rel).min.z>=cut)return;
  }
  const sample=i=>({p:new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(rel),n:new T.Vector3().fromBufferAttribute(n,i),uv:uv?[uv.getX(i),uv.getY(i)]:[0,0]});
  const mix=(a,b,t)=>({p:a.p.clone().lerp(b.p,t),n:a.n.clone().lerp(b.n,t).normalize(),uv:a.uv.map((v,k)=>lerp(v,b.uv[k],t))});
  const push=v=>{const q=v.p.clone().applyMatrix4(back);P.push(...q.toArray());N.push(...v.n.toArray());UV.push(...v.uv);};
  for(let i=0;i<(idx?.count??p.count);i+=3){
   const polygon=[0,1,2].map(k=>sample(idx?idx.getX(i+k):i+k)),out=[];
   for(let j=0;j<3;j++){
    const a=polygon[j],b=polygon[(j+1)%3],da=keepField?keepField(a.p):a.p.z-cut,db=keepField?keepField(b.p):b.p.z-cut,insideA=da>=0,insideB=db>=0;
    if(insideA)out.push(a);
    if(insideA!==insideB){
     let t=da/(da-db);
     if(keepField){let lo=0,hi=1;for(let k=0;k<18;k++){const mid=(lo+hi)/2;if((keepField(a.p.clone().lerp(b.p,mid))>=0)===insideA)lo=mid;else hi=mid;}t=(lo+hi)/2;}
     out.push(mix(a,b,t));
    }
   }
   if(out.length<3)continue;
   const start=P.length/3;for(let j=1;j<out.length-1;j++){push(out[0]);push(out[j]);push(out[j+1]);}
   const mat=g.groups.find(group=>i>=group.start&&i<group.start+group.count)?.materialIndex??0;
   if(P.length/3>start)groups.push({start,count:P.length/3-start,materialIndex:mat});
  }
  // Reuse identical position/normal/UV tuples after clipping. Flattening the
  // entire cab into unindexed triangles tripled vertex storage needlessly.
  const VP=[],VN=[],VT=[],indices=[],seen=new Map();
  for(let i=0;i<P.length/3;i++){
   const values=[...P.slice(i*3,i*3+3),...N.slice(i*3,i*3+3),...UV.slice(i*2,i*2+2)],key=values.map(v=>Math.round(v*1e7)).join(',');let at=seen.get(key);
   if(at===undefined){at=VP.length/3;seen.set(key,at);VP.push(...values.slice(0,3));VN.push(...values.slice(3,6));VT.push(...values.slice(6));}indices.push(at);
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(VP,3));geo.setAttribute('normal',new T.Float32BufferAttribute(VN,3));geo.setAttribute('uv',new T.Float32BufferAttribute(VT,2));geo.setIndex(indices);
  if(Array.isArray(o.material))for(const group of groups)geo.addGroup(group.start,group.count,group.materialIndex);
  o.geometry=geo;g.dispose();if(!P.length)o.visible=false;
 });
}
function wideArch(g,m,liner,side,axle,outer,name,paint){
 // The 4×4² has a low, almost level opening above the 325-section tire
 // with straight sloping legs. The outer return fades into both bumper ends.
 const arch=(u,v)=>{
   const d=(2*u-1)*.573;
   const end=1-smooth(Math.abs(d),.28,.552);
   const z=axle+d+v*.061*(1-end)*Math.sign(d);
   return[z,portalOpening(axle+d)+v*(.018+.060*end),end];
 };
 const faceX=(end,v)=>outer-.017*(1-end)-.012*(1-Math.sin(v*Math.PI));
 named(surface(g,m,56,8,(u,v)=>{
   const [z,y,end]=arch(u,v);
   return[side*faceX(end,v),y,z];
 },side>0),name+'-outer-'+side+'-'+axle);
 for(const [v,material,key] of [[1,paint,'crown'],[0,liner,'inner-return']]){
   named(surface(g,material,56,3,(u,w)=>{
     const [z,y,end]=arch(u,v),lip=faceX(end,v);
     return[side*lerp(.884,lip,w),y+(v?.017:-.012)*Math.sin(w*Math.PI)-(v?.023*(1-w):0),z];
   },side*(v?1:-1)<0),name+'-'+key+'-'+side+'-'+axle);
 }
 // The carbon lip stops at the cab skin. Behind it the wheel tub rises
 // inboard to leave room for the steered tire as the suspension compresses.
 const tub=(u,v)=>{
   const [z,y]=arch(u,0);
   return[side*lerp(.884,.342,v),y+.064*smooth(v,0,1),z];
 };
 named(surface(g,liner,56,6,tub,side<0),name+'-tub-roof-'+side+'-'+axle);
 named(surface(g,liner,56,6,(u,v)=>{
   const [x,top,z]=tub(u,1);
   const bottom=.578+.029*(1-smooth(Math.abs(z-axle),.22,.53));
   return[x-side*.014*Math.sin(Math.PI*v),lerp(bottom,top,v),z];
 },side>0),name+'-tub-inboard-wall-'+side+'-'+axle);
 for(const u of [0,1])named(surface(g,m,2,2,(v,w)=>{
   const [z,y,end]=arch(u,v);
   return[side*lerp(.884,faceX(end,v),w),y-.023*v*(1-w),z];
 },side*(u?1:-1)>0),name+'-closed-end-'+side+'-'+axle+'-'+u);
}

function squaredRoofSpoiler(g,carbon,trim,m){
 const {drl,gSatin:silver}=m;
 const half=.831;
 const pod=x=>smooth(Math.abs(x),.170,.309)*(1-smooth(Math.abs(x),.728,.830));
 const topY=x=>2.240+.022*pod(x)-.006*(x/half)**6;
 const leadingZ=x=>.586-.042*(x/half)**6;
 const lowerY=x=>2.164+.011*(x/half)**6;
 const front=(x,y)=>[x,y,leadingZ(x)-.35*(y-topY(x))];
 const top=(u,v)=>{
  const x=lerp(-half,half,u),z=lerp(.139+.066*(x/half)**4,leadingZ(x),v);
  const hump=(.014+.005*pod(x))*Math.sin(Math.PI*v);
  return[x,lerp(2.237,topY(x),v)+hump,z];
 };
 const underside=(u,v)=>{
  const p=top(u,v);
  p[1]=lerp(p[1]-.008,lowerY(p[0]),v);
  p[2]-=.35*(p[1]-topY(p[0]))*v;
  return p;
 };
 named(surface(g,carbon,48,20,top,true),'g63-squared-formed-roof-spoiler');
 const upper=Array.from({length:65},(_,i)=>{const x=lerp(-half,half,i/64);return[x,topY(x)];});
 const lower=upper.map(([x])=>[x,lowerY(x)]).reverse();
 const bays=[-1,1].map(s=>Array.from({length:28},(_,i)=>{
  const a=2*Math.PI*i/28;return[s*.491+.190*Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.34+s*.460*.030*Math.sin(a),
    2.216+.032*Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.41];
 }));
 named(mappedPolygon(g,carbon,[...upper,...lower],front,bays,false,4),'g63-squared-roof-spoiler-front-return');
 for(const [i,s]of [-1,1].entries()){
  const opening=bays[i];
  named(mappedPolygon(g,trim,opening,(x,y)=>{const p=front(x,y);p[2]-=.018;return p;},[],false,3),'g63-squared-roof-carbon-light-housing-'+s);
  for(const row of [-1,1]){
   const h=2.216+row*.014;
   const pos=(x,y,d)=>{const p=front(x,y);p[2]+=d;return p;};
   const bed=pos(s*.491,h,-.015);
   box(g,silver,bed,[.318,.022,.006]).name='g63-light-bridge';
   for(let j=0;j<16;j++){
    const x=s*.491+(j-7.5)*.0198;
    const q=pos(x,h,-.008);
    const cup=box(g,m.optic,q,[.019,.017,.009]);
    cup.name='g63-rack-led-cup';
    box(g,drl,pos(x,h,-.003),[.015,.012,.003]).name='g63-rack-led';
   }
  }
  mappedPolygon(g,m.lens,opening,(x,y)=>{
   const p=front(x,y);p[2]+=.002;return p;
  },[],false,4).name='g63-lightbar-glass';
  for(let j=0;j<opening.length;j++){
   const a=opening[j],b=opening[(j+1)%opening.length];
   surface(g,trim,2,2,(u,v)=>{const p=front(lerp(a[0],b[0],u),lerp(a[1],b[1],u));p[2]-=.018*v;return p;},true);
  }
  named(surface(g,carbon,24,5,(u,v)=>{
   const edge=s===1?1:0,a=top(edge,u),b=underside(edge,u);
   return a.map((value,i)=>lerp(value,b[i],v));
  },s<0),'g63-squared-spoiler-end-return-'+s);
 }
 named(surface(g,carbon,48,20,underside),'g63-squared-roof-spoiler-underside');
}

function squaredSpare(g,m,carbon){
 const holder=named(new T.Group(),'g63-squared-rear-wheel-carrier');
 holder.position.set(.078,1.522,-2.399);
 g.add(holder);
 const spare=named(new T.Group(),'g63-squared-exposed-spare');
 holder.add(spare);
 const r=G_VARIANTS.squared.tireRadius;
 // The outer tread runs from low to high along the lathe axis for outward winding.
 const sidewall=[[.285,.097],[.285,-.092],[.311,-.115],[r*.86,-.119],[r*.95,-.098],
   [r,-.066],[r,.072],[r*.95,.105],[r*.86,.121],[.311,.117],[.285,.097]];
 const profile=sidewall.map(p=>new T.Vector2(...p));
 const segments=72,geometry=new T.LatheGeometry(profile,segments);
 const normals=geometry.getAttribute('normal');
 // Both UV seam vertices at the bead need the same unit normal. Use the
 // adjacent profile edges just as LatheGeometry does for the interior rings.
 const before=profile.at(-1).clone().sub(profile.at(-2));
 const after=profile[1].clone().sub(profile[0]);
 const tangent=before.add(after).normalize();
 for(let i=0;i<=segments;i++){
   const phi=i/segments*2*Math.PI,first=i*profile.length;
   const x=tangent.y*Math.sin(phi),y=-tangent.x,z=tangent.y*Math.cos(phi);
   normals.setXYZ(first,x,y,z);
   normals.setXYZ(first+profile.length-1,x,y,z);
 }
 const carcass=named(mesh(spare,geometry,m.rubber),'g63-squared-spare-carcass');
 carcass.rotation.x=Math.PI/2;
 portalCarrier(holder,spare,m,carbon,r);
}

export function gClassSquaredView(spec){
 const view=gClassView({...spec,tireRadius:.3974,height:1.979}),g=view.body,m=view.materials;
 view.spec=spec;
 const cab=moveChildren(g,[0,G_VARIANTS.squared.bodyRise,0]);cab.name='g63-squared-raised-production-coachwork';
 const donorParts=[];
 cab.traverse(o=>{
   if(o.userData.gClassRunningBoard||
     /gclass-(box-shouldered-fender|fender-upper-return|folded-arch-edge|closed-inner-wheelwell|fender-tip-cap|backlight-roof-lip)|g63-covered-factory-spare/.test(o.name)){
     donorParts.push(o);
   }
 });
 for(const o of donorParts)o.removeFromParent();
 const c=carbon(),black=m.gTrim,metal=m.gSatin;
 squaredSpare(g,m,c);
 named(box(g,m.paint,[0,2.209,-2.197],[1.739,.054,.146],.024),'g63-squared-rear-roof-lip');
 box(g,black,[0,2.184,-2.254],[1.714,.016,.026],.006).name='g63-squared-header-rubber';
 portalGuard(g,m);
 for(const s of [-1,1]){
  for(const axle of [-1.445,1.445])wideArch(g,c,black,s,axle,1.050,'g63-squared-carbon-extension',m.paint);
  portalSteps(g,m,s);
  bumperCorners(g,m,s);
 }
 squaredRoofSpoiler(g,c,black,m);
 view.root.userData.nativeConstruction={...view.root.userData.nativeConstruction,bodySurfaceRevision:32,factoryPortalVariant:true,raisedBodyM:.271,wideCarbonArches:true,roofLEDModules:2,coveredFactorySpare:false,exposedFactorySpare:true};
 view.root.userData.visualModel={...view.root.userData.visualModel,version:32,modelYear:spec.year,variant:'G63 4x4 squared',dimensions:G_VARIANTS.squared,selectedEquipment:'Factory portal stance, 325/55R22 off-road tires, carbon wheel arch extensions, machined Y spokes, tubular spare carrier and carbon cover'};
 view.root.userData.bodyRefinement={version:32,variant:'g63squared',factoryPortalBodyRiseM:.271,closedArchReturns:true};
 return view;
}

export function gClassSixView(spec){
 const donor={...spec,bodyStyle:'g63',gClassVariant:'standard',height:1.979,wheelbase:2.89,frontWeightFraction:.5,tireRadius:.3974,cgHeight:spec.cgHeight};
 const view=gClassView(donor,{classicCabin:true}),g=view.body,m=view.materials;view.spec=spec;
 // The pickup build omits the tail door, rear glazing, removable spare
 // and sunroof. Cut only the continuous wagon sections at the rear wall.
 clipCabAtZ(g,-1.55);
 const cab=moveChildren(g,[0,SIX_PICKUP.bodyRise,.655]);cab.name='g63-six-double-cab';g.position.set(0,-spec.cgHeight,0);
 // Trim the lower sheet directly to the two pickup wing returns.
 clipCabAtZ(g,-.403,o=>o.name.startsWith('gclass-drawn-lower-door-sheet-'));
 clipCabAtZ(g,0,o=>o.name.startsWith('gclass-drawn-lower-door-sheet-'),p=>Math.max(SIX_PICKUP.frontOpening[0][0]-p.z,p.z-SIX_PICKUP.frontOpening.at(-1)[0],p.y-sixOpeningY(p.z)-.074));
 const trim=m.gTrim,metal=m.gSatin;
 // Factory front roof spoiler contains two recessed LED units. The housings
 // follow the leading roof edge without inflating the published roof height.
 buildSixRoof(g,m);
 // The 2014 truck predates the full-width digital dashboard. Its two
 // circular analogue instruments and separate central tablet remain visibly
 // distinct through the actual cab glazing.
 named(box(g,trim,[.402,1.435,1.100],[.443,.212,.092],.035),'g63-six-analogue-instrument-binnacle');
 for(const [x,angle] of [[.306,-.87],[.499,-1.47]]){
  instrumentDial(g,{face:m.gBlackPanel,bezel:metal,marks:m.headliner,needle:metal,center:[x,1.439,1.048],radius:.073,angle});
 }
 named(box(g,trim,[-.045,1.545,1.080],[.315,.180,.038],.014),'g63-six-separate-command-tablet');
 box(g,m.screen,[-.045,1.545,1.057],[.286,.148,.004]);
 instrumentDisplay(g,metal,[-.045,1.545,1.053],[.286,.148],'navigation');
 gClassSteering(g,m,[.400,1.335,.869],[.400,1.326,1.091],true);
 sixWall(g,m);
 buildSixPickup(g,m);
 sixGuard(g,m);
 sixFrame(g,m);
 while(view.wheels.length<6){const w=view._wheel();view.scene.add(w.root);view.wheels.push(w);}
 view.root.userData.nativeConstruction={version:4,bodySurfaceRevision:32,originalGeometry:true,importedManufacturerCAD:false,doubleCabPickup:true,closedCargoBed:true,threeAxleBody:true,frontAxleZ:2.10,middleAxleZ:-1.02,rearAxleZ:-2.12,openGlazing:true,formedBonnet:true,closedArchReturns:true,joinedTandemFenders:true,fullHeightHoop:true};
 view.root.userData.visualModel={type:'Original reference reconstruction; not OEM CAD',version:32,modelYear:2014,variant:'G63 AMG 6x6',dimensions:G_VARIANTS.six,selectedEquipment:'37in tires / 18in beadlock wheels, classic twin-blade grille, bamboo-lined open bed, joined tandem fenders and full-height stainless roll bar'};
 view.root.userData.bodyRefinement={version:32,variant:'g63six',wheelCount:6,closedDoubleCab:true,closedCargoBed:true,continuousDoorJoints:true};
 return view;
}

export function refineGVariant(view,spec){
 for(const w of view.wheels){refineFactoryTire(w,spec,view.materials);w.rimSpin.clear();w.rimSpin.add(spec.bodyStyle==='g63six'?sixRim(spec):gClassRim(spec));w.root.userData.factoryWheelRevision=24;}
 view.root.userData.nativeFidelity={version:4,referenceCraftRevision:24,splitTireAndRim:true,formedCarcass:true,beveledTread:true,geometryLettering:true,factoryPortalStance:true,wheelCount:spec.bodyStyle==='g63six'?6:4};
 return{tire:view.wheels[0].tireShape,rim:view.wheels[0].rimSpin};
}
