// Rebuild native coachwork with curved-surface normals and rounded solid parts.
// Mechanical hardpoints and the preserved browser implementation are untouched.
import {finishCombustionParts} from './combustion-parts.mjs';
import {VehicleView} from '../../TerraDrive-v1.13/dist/src/vehicle-view.js';
import {trailFloor,sportFloor,vanFloor} from './formed-floor.mjs';
import {buildNativeHummer,buildHummerUnderbody} from './hummer-body.mjs';
import {buildCivic} from './civic-body.mjs';
import {buildSprinter} from './sprinter-body.mjs';
import {buildSUV} from './suv-body.mjs';
import {silver} from './driving-mirrors.mjs';
import {frontGuard} from './nose-guards.mjs';
import {nativeGeometry as geo,mergeStaticMeshes} from './vehicle-geometry.mjs';
import {nativeInterior} from './vehicle-cabin.mjs';
import {rearHeating} from './glass-grid.mjs';
import {fitWipers} from './windscreen.mjs';
import {finishCabin} from './cabin-controls.mjs';
import {nativeFender} from './vehicle-fenders.mjs';
import {urusView} from './urus-body.mjs';
import {refineVehicle,refineFactoryWheel} from './vehicle-fidelity.mjs';
import {bodyRefinement} from './body-refinement.mjs';
import {buildEarthCruiser,refineEarthCruiser} from './earthcruiser-exp.mjs';
import {gClassView,refineGClass} from './mercedes-gclass.mjs';
import {gClassSquaredView,gClassSixView,refineGVariant} from './gclass-variants.mjs';
import {graveDiggerView,refineGraveDigger} from './grave-digger.mjs';
import {subaru22bView,refineSubaru22b} from './subaru-22b.mjs';
export function nativeVehicle(spec){
  if(spec.bodyStyle==='monster')return graveDiggerView(spec);
  if(spec.bodyStyle==='subaru22b')return subaru22bView(spec);
  if(spec.bodyStyle==='g63six')return gClassSixView(spec);
  if(spec.gClassVariant==='squared')return gClassSquaredView(spec);
  if(spec.bodyStyle==='earthcruiser')return buildEarthCruiser(spec);
  if(['g580','g63'].includes(spec.bodyStyle))return gClassView(spec);
  if(spec.bodyStyle==='urus')return urusView(spec);
  const view=new VehicleView(new geo.THREE.Scene(),spec);
  const originalWheel=view._wheel.bind(view);
  view._wheel=function(spare=false){const wheel=originalWheel(spare);if(spare)refineFactoryWheel(wheel,spec,view.materials,true);return wheel;};
  const old=new Set();view.body.traverse(o=>{if(o.isMesh)old.add(o.geometry);});
  view.body.clear();old.forEach(g=>g.dispose());view.lamps=[];
  view._interior=nativeInterior;view._fender=nativeFender;
  const palette={jeep:['#252a2c','#303335'],bronco:['#292d30','#3d4448'],sedan:['#202428','#2d3136'],van:['#303538','#363c40'],hummer:['#202529','#343a3d']}[spec.bodyStyle];
  view.materials.interior.color.set(palette[0]);view.materials.upholstery.color.set(palette[1]);
  if(spec.bodyStyle==='hummer')buildNativeHummer(view,geo);
  else if(spec.bodyStyle==='sedan')buildCivic(view,geo);
  else if(spec.bodyStyle==='van')buildSprinter(view,geo);
  else buildSUV(view,geo,spec.bodyStyle==='bronco',silver);
  if(spec.bodyStyle==='jeep'||spec.bodyStyle==='bronco')trailFloor(view,spec.bodyStyle==='bronco');
  else if(spec.bodyStyle==='sedan')sportFloor(view);
  else if(spec.bodyStyle==='van')vanFloor(view);
  else if(spec.bodyStyle==='hummer')buildHummerUnderbody(view,geo);
  else throw new RangeError('No native floor for '+spec.bodyStyle);
  const inspected=new Set(['sprinter-rear-door-aperture-return','wrangler-forged-rear-recovery-hook',
    'badlands-rear-recovery-loop','trail-dark-bore','trail-stainless-tailpipe','sport-silencer','sport-tip-inlet',
    'w906-diesel-bore','w906-spare-holder','w906-spare-casing','w906-spare-dish','w906-spare-lug-hole']);
  if(['jeep','bronco'].includes(spec.bodyStyle))for(const name of ['gate-camera-glass',
    'gate-camera-iris','jl-camera-shroud','bronco-camera-tube','flanged-lug','wheel-lug-seat'])inspected.add(name);
  if(spec.bodyStyle==='hummer')for(const name of ['3x-folded-facet','3x-projector-cup','3x-forged-eye',
    'hummer-sculpted-bumper-openings','3x-pin-saddle','3x-pin-rib'])inspected.add(name);
  if(spec.bodyStyle==='van')for(const name of ['inner-cargo-frame','cargo-card','lower-card','roof-rail']){
    inspected.add('w906-'+name+'-edge');
  }
  if(spec.bodyStyle==='sedan')for(const name of ['civic-corner-prisms','civic-corner-brow',
      'civic-middle-shield','civic-low-emitter','civic-sport-headlamp-cover','civic-split-reflector-facet',
      'civic-centre-surround','civic-bright-lip','civic-guide-vane','civic-lower-blind',
      'civic-optic-shelf','civic-horizontal-flutes','civic-inset-optic','civic-turn-bulb',
      'civic-corner-glass','civic-pillar-foot','civic-straight-a-pillar-left','civic-straight-a-pillar-right']){
    inspected.add(name);
  }
  mergeStaticMeshes(view.body,o=>o.userData.screenSide!=='rear'&&!inspected.has(o.name)&&!o.name.startsWith('model-plate-face-'));
  geo.roundBodyEnds(view.body,spec.bodyStyle);geo.roundRoofShoulders(view.body,spec.bodyStyle);
  view.root.userData.nativeConstruction={version:3,bodySurfaceRevision:12,ceramicGlazingBorders:true,analyticSurfaceNormals:true,roundedSolidParts:true,thinnerWindowSeals:true,glazingReturns:true,continuousUpholsteryNormals:true,nativeFenders:['jeep','bronco'].includes(spec.bodyStyle),formedCowls:['jeep','bronco'].includes(spec.bodyStyle),formedCabSheets:['sedan','van'].includes(spec.bodyStyle),recessedMeshGrilles:spec.bodyStyle==='sedan',recessedBonnetVents:spec.bodyStyle==='hummer'};
  if(spec.bodyStyle==='sedan')Object.assign(view.root.userData.nativeConstruction,{bodySurfaceRevision:12,straightAPillarEdges:true,formedBonnetAndTrunk:true});
  return view;
}
export function vehicleFinishes(view,spec){
  const m=view.materials;
  const roles={paint:'paint',glossBlack:'black',black:'plastic',dark:'plastic',hardtop:'plastic',chrome:'metal',satinMetal:'satinMetal',badge:'metal',grille:'plastic',rubber:'rubber',tread:'rubber',interior:'plastic',upholstery:'alcantara',headliner:'alcantara',hummerAccent:'satinMetal',hummerInteriorAccent:'plastic'};
  for(const [key,role]of Object.entries(roles))if(m[key]){
    m[key].userData.automotive=role;m[key].userData.automotiveOwner=spec.bodyStyle;
  }
  // The exporter's material key includes the role. Split by use even
  // where the colours match. Some cars intentionally share a slot
  // between the headliner and thread or the cushion and its insert.
  const panels=[
    ['headliner','cabinRoof'],['upholstery','cabinSeat'],
    ['nativeSeatInsert','cabinInsert'],['nativeSeatStitch','cabinThread']
  ];
  for(const [key,use] of panels){
    const data=m[key]?.userData;
    if(data?.automotive==='alcantara'&&!data.nativeRole){
      data.nativeRole=use;
      data.automotiveOwner=spec.bodyStyle;
    }
  }
  // Solid factory colors and road-car black window trim are dielectric.
  m.paint.metalness=0;
  for(const [key,mat]of Object.entries(m)){
    if(!mat?.isMaterial)continue;
    if(mat.userData.vehicleGlass){mat.color.set(key==='privacyGlass'?'#202c31':'#3d4c50');mat.opacity=key==='privacyGlass'?.79:key==='windscreen'?.40:.47;mat.roughness=.035;}
    if(mat.userData.vehicleLampLens){mat.roughness=.075;mat.opacity=mat.userData.vehicleTintedLens?.42:.18;}
  }
  view.root.userData.nativeConstruction={...view.root.userData.nativeConstruction,version:3,automotiveFinishes:true};
}

export function prepareNativeVehicle(spec){
 const view=nativeVehicle(spec);let parts;
 frontGuard(view,spec);
 if(spec.bodyStyle==='monster')parts=refineGraveDigger(view,spec);
 else if(spec.bodyStyle==='subaru22b')parts=refineSubaru22b(view,spec);
 else if(spec.bodyStyle==='g63six'||spec.gClassVariant==='squared')parts=refineGVariant(view,spec);
 else if(spec.bodyStyle==='earthcruiser')parts=refineEarthCruiser(view,spec);
 else if(['g580','g63'].includes(spec.bodyStyle))parts=refineGClass(view,spec);
 else {bodyRefinement(view,spec);vehicleFinishes(view,spec);parts=refineVehicle(view,spec);}
 if(['earthcruiser','g580','g63','g63six','monster','subaru22b'].includes(spec.bodyStyle))vehicleFinishes(view,spec);
 finishCombustionParts(view.materials);
 // Bind the coating to the main shell only. Secondary parts may use
 // the same paint parent for emblems, reflectors and satin trim.
 const finish={jeep:'solid',bronco:'metallic',sedan:'solid',van:'utility',
   hummer:'solid',urus:'pearl',earthcruiser:'utility',g580:'solid',
   g63:'satin',g63six:'metallic',monster:'solid',subaru22b:'pearl'}[spec.bodyStyle];
 if(!finish||view.materials.paint.userData.automotive!=='paint')throw Error('Missing coachwork finish for '+spec.id);
 view.materials.paint.userData.bodyCoat=finish;
 view.root.userData.nativeFidelity={...view.root.userData.nativeFidelity,surfaceCraftRevision:1,referenceCraftRevision:Math.max(24,view.root.userData.nativeFidelity?.referenceCraftRevision??0)};
 finishCabin(view,spec);
 if(['g580','g63','subaru22b'].includes(spec.bodyStyle))rearHeating(view,spec);
 fitWipers(view,spec);
 return {view,parts};
}
