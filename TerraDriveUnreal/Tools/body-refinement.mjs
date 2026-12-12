// Body-wide continuous surface refinements, applied to seams, glass and trim
// together. This avoids disconnected patches and leaves all wheel hardpoints.
import {T,clamp,smooth} from './body-surface.mjs';
const gauss=(v,c,w)=>Math.exp(-(((v-c)/w)**2));
export function bodyRefinement(view,spec){
 const style=spec.bodyStyle, configurations={
  jeep:{belt:1.19,roof:1.86,half:.833,cabin:[-1.99,.43],door:[-1.1,.57],nose:2.13},
  bronco:{belt:1.277,roof:1.873,half:.874,cabin:[-2.00,.50],door:[-1.15,.64],nose:2.16},
  sedan:{belt:.977,roof:1.415,half:.887,cabin:[-1.57,1.03],door:[-1.05,.88],nose:2.29},
  van:{belt:1.14,roof:2.446,half:.993,cabin:[-2.89,1.40],door:[-1.46,1.05],nose:2.89},
  hummer:{belt:1.421,roof:1.948,half:1.018,cabin:[-2.33,.79],door:[-1.11,.98],nose:2.20},
  urus:{belt:1.17,roof:1.618,half:.99,cabin:[-2.20,.72],door:[-1.25,.85],nose:2.5685}
 },c=configurations[style];
 const warp=p=>{
  const [x,y,z]=p,ax=Math.abs(x),sign=Math.sign(x),side=smooth(ax,c.half*.74,c.half*.95),cab=smooth(z,c.cabin[0]-.06,c.cabin[0]+.15)*(1-smooth(z,c.cabin[1]-.15,c.cabin[1]+.12));
  const door=smooth(z,c.door[0]-.15,c.door[0]+.12)*(1-smooth(z,c.door[1]-.12,c.door[1]+.15));
  const level=clamp((y-.5)/(c.belt-.5),0,1),sheet=side*door*smooth(y,.49,.59)*(1-smooth(y,c.belt-.025,c.belt+.03));
  let dx=0,dy=0,dz=0;
  if(style==='jeep'){
   // JL's separate narrow bonnet, upright cabin and softly drawn door skins.
   dx+=sign*sheet*(.009*Math.sin(level*Math.PI)-.004*gauss(y,.69,.12));
   dx-=sign*cab*side*.019*smooth(y,1.32,1.84);
   dy+=.017*gauss(x,0,.56)*gauss(z,1.36,.62)*smooth(y,1.20,1.27);
   dy+=.010*cab*gauss(x,0,.65)*smooth(y,1.78,1.86);
   // The JL has a distinct upper door pressing, a tucked rocker and a
   // rolled rear corner. Carry its seams and fittings with the same sheet.
   dx+=sign*side*door*(.008*gauss(y,1.10,.065)-.008*gauss(y,.57,.10));
   dz+=.020*side*gauss(z,-2.07,.17)*gauss(y,.93,.37);
   // Draw the JL bonnet/cowl shoulder and rear tub around their flat planes;
   // keep the principal upright window/door edges fixed.
   dy+=.012*gauss(x,0,.50)*gauss(z,1.28,.57)*smooth(y,1.16,1.25);
   dx+=sign*.010*side*gauss(z,-1.46,.35)*gauss(y,1.05,.16);
   // Roll the ends of the upright grille into the fender tops and draw
   // the upper Freedom Top corners in behind the rear doors.
   const grilleCorner=smooth(z,1.95,2.18)*smooth(ax,.47,.85)*smooth(y,.86,1.19);
   dz-=.047*grilleCorner;
   // Keep the outboard edge of the JL bonnet over the lamps. A 21 mm
   // drop here narrowed the drawn lip to 1.43 m at the grille station.
   dy-=.007*grilleCorner;
   const hardtopTaper=gauss(z,-1.96,.44)*smooth(y,1.31,1.78);
   dx-=sign*.033*side*hardtopTaper;
  }else if(style==='bronco'){
   // Wide flatter bonnet, more tucked upper cabin, gentle door crown.
   dx+=sign*sheet*(.008*Math.sin(level*Math.PI)-.005*gauss(y,.72,.12));
   dx-=sign*cab*side*.028*smooth(y,1.31,1.85);
   dy+=.012*gauss(x,0,.72)*gauss(z,1.45,.64)*smooth(y,1.24,1.28);
   dy+=.014*cab*gauss(x,0,.71)*smooth(y,1.80,1.87);
   // Bronco quarters swell over the wheel and draw into the flatter doors;
   // the belt has a narrow folded highlight rather than a round tube.
   dx+=sign*side*(.017*gauss(z,-1.47,.40)*gauss(y,1.10,.14)
     +.006*door*gauss(y,1.215,.041)-.008*door*gauss(y,.59,.11));
   dy+=.014*gauss(Math.abs(x),.43,.105)*gauss(z,1.40,.53)*smooth(y,1.16,1.28);
   dz-=.020*gauss(z,2.16,.14)*smooth(ax,.52,.89)*gauss(y,.85,.25);
   // Move the entire front header and upper pillars rearward to give the
   // windscreen the rake seen in the side elevation. Close both hardtop
   // ends and their seals through the same deformation.
   const frontHeader=gauss(z,.365,.240)*smooth(y,1.405,1.845);
   dz-=.075*frontHeader;
   dz+=.052*gauss(z,-2.052,.235)*smooth(y,1.429,1.834);
   dx-=sign*.024*side*gauss(z,-1.957,.392)*smooth(y,1.43,1.82);
   dz-=.044*smooth(z,1.93,2.18)*smooth(ax,.51,.87)*smooth(y,.79,1.19);
  }else if(style==='sedan'){
   // Civic's low cowl, gently arched roof and integrated rear haunch.
   dx+=sign*sheet*(.016*Math.sin(level*Math.PI)-.014*gauss(y,.51-z*.025,.09));
   dx-=sign*cab*side*.023*smooth(y,1.02,1.40);
   dy+=.018*cab*gauss(x,0,.66)*gauss(z,-.21,.95)*smooth(y,1.32,1.415);
   dx+=sign*.017*side*gauss(z,-1.55,.34)*gauss(y,.88,.18);
   dy+=.009*gauss(x,0,.65)*gauss(z,1.64,.52)*smooth(y,.87,.95);
   // Restrict the new draw to below the glazing. This preserves the straight
   // principal A-pillar and its measured seal joint from the previous pass.
   const lower=1-smooth(y,.944,.975);
   dx+=sign*side*lower*(.009*gauss(z,-1.49,.39)*gauss(y,.85,.13)
     -.006*door*gauss(y,.54,.10));
   dz+=.025*gauss(z,-2.35,.15)*smooth(ax,.35,.83)*smooth(y,.50,.75);
   dz-=.014*gauss(z,2.29,.17)*smooth(ax,.38,.85)*(1-smooth(y,.94,1.00));
   dy+=.012*gauss(x,0,.53)*gauss(z,-1.95,.27)*smooth(y,.87,.96);
   dx+=sign*.011*side*gauss(z,-1.51,.31)*gauss(y,.86,.14);
   // The rear arch wears a broad stamped shoulder. Carry the swelling
   // forward into the rear door and fade it below the window reveal.
   const haunch=.021*gauss(z,-1.52,.44)*gauss(y,.894,.106)*lower;
   dx+=sign*side*haunch;
   // Long press through the handles follows the nose into the rear lights.
   // Carry the changes through both skins, lamp returns and door furniture.
   const flank=side*lower*smooth(z,-2.14,-1.93)*(1-smooth(z,1.78,2.1));
   const swage=.926-.025*z-.045*Math.max(0,z-1);
   dx+=sign*flank*(.010*gauss(y,swage,.022)-.009*gauss(y,swage-.053,.044));
   // The lower edges sit below the wheel centres. Keep the draw clear of
   // the tub and hard points. The separate wheels follow the existing rig.
   const rocker=(1-smooth(y,.302,.416))*smooth(y,.139,.233);
   dy-=rocker*(.044+.018*door)*(.4+.6*side);
   dy-=.038*smooth(z,1.86,2.20)*(1-smooth(y,.340,.52))*smooth(y,.152,.26)*(1-side);
   dy-=.019*(1-smooth(z,-2.21,-1.89))*(1-smooth(y,.39,.59))*smooth(y,.18,.26)*(1-side);
   // The C post continues back into the deck. Move its glass with it, and
   // tilt the front screen with a linear shear to keep both rails straight.
   dz-=.105*gauss(z,-1.522,.514)*smooth(y,.907,.997);
   dz-=.208*(y-.966)*smooth(z,-.275,.245)*smooth(y,.865,.958);
  }else if(style==='van'){
   // W906 body tapers into the roof and has a broad softly drawn cargo side.
   dx-=sign*cab*side*.042*smooth(y,1.50,2.42);
   dx+=sign*.018*side*gauss(y,1.38,.49)*gauss(z,-.75,1.72);
   dy+=.019*cab*gauss(x,0,.76)*smooth(y,2.32,2.44);
   dz-=.022*gauss(x,0,.65)*gauss(z,2.85,.16)*smooth(y,1.20,1.65);
   // W906 standard-roof corners tighten into the rear door frame; the
   // waist is softly drawn and the cabin windscreen has a shallow bow.
   dx-=sign*side*.018*gauss(z,-2.94,.23)*smooth(y,1.35,2.39);
   dx+=sign*side*door*(.010*gauss(y,1.10,.095)-.007*gauss(y,.66,.13));
   dz+=.020*gauss(x,0,.74)*gauss(z,1.80,.44)*gauss(y,1.91,.47);
   dx-=sign*.012*side*gauss(z,-2.91,.18)*smooth(y,1.21,2.35);
   dy+=.015*gauss(x,0,.64)*gauss(z,2.33,.44)*gauss(y,1.16,.21);
   // The W906 cab rolls from a crowned bonnet into the front wings.
   // Behind the long roof, progressively tuck the rear header and jambs.
   const bonnet=gauss(z,2.52,.365)*smooth(y,1.10,1.23)*(1-smooth(y,1.40,1.55));
   dy+=.035*bonnet*(1-1.44*smooth(ax,.42,.91));
   const rearHeader=gauss(z,-2.92,.282)*smooth(y,1.92,2.425);
   dz+=.073*rearHeader;
   dx-=sign*.028*side*rearHeader;
   dz+=.043*gauss(z,-3.04,.230)*smooth(ax,.56,.983)*smooth(y,1.30,1.64)
     *(1-smooth(y,2.19,2.40));
  }else if(style==='hummer'){
   // HUMMER's bluff hood, full rear haunch and tapered upper greenhouse.
   dx-=sign*cab*side*.037*smooth(y,1.45,1.93);
   dx+=sign*sheet*(.004*Math.sin(level*Math.PI)-.003*gauss(y,.83,.12));
   dx+=sign*.018*side*gauss(z,-1.19,.24)*gauss(y,1.20,.20);
   dy+=.013*gauss(x,0,.80)*gauss(z,1.49,.55)*smooth(y,1.32,1.46);
   dy+=.011*cab*gauss(x,0,.76)*smooth(y,1.88,1.95);
   dx+=sign*side*(.012*gauss(z,-1.60,.39)*gauss(y,1.32,.16)
     -.009*door*gauss(y,.66,.11));
   dz+=.018*gauss(z,-2.32,.17)*smooth(ax,.66,1.01)*gauss(y,1.37,.46);
   dx+=sign*.012*side*gauss(z,-1.58,.30)*gauss(y,1.31,.16);
   dy+=.011*gauss(Math.abs(x),.48,.15)*gauss(z,1.59,.43)*smooth(y,1.27,1.43);
   // The rear roof cap angles into the tailgate while its broad shoulders
   // remain low. Follow the inset corner glass and top of the rear pillars.
   const rearCanopy=gauss(z,-2.31,.432)*smooth(y,1.59,1.93);
   dz+=.056*rearCanopy;
   dx-=sign*.031*side*rearCanopy;
  }else{
   // Original V8 Performante: the shoulder flows into a full rear haunch,
   // then folds into a narrower hatch. The front doors have one shallow
   // swept lower draw, not multiple concave bands.
   const sheet=side*(1-smooth(y,1.265,1.32))*smooth(y,.39,.55);
   dx+=sign*sheet*(.015*gauss(z,-1.53,.40)*gauss(y,1.055,.18)
     -.007*door*gauss(y,.57+.048*z,.105));
   dx-=sign*.009*side*gauss(z,-1.94,.28)*smooth(y,1.33,1.52);
   dz+=.022*smooth(ax,.25,.87)*gauss(z,-2.48,.16)*gauss(y,.91,.32);
   // Turn the bonnet and lamp brow down into the splitter overhang. Apply
   // one shared profile to the fascia, duct returns and adjoining sheet.
   const browRoll=smooth(z,2.055,2.575)*smooth(y,.775,1.025);
   // Keep the upper edge above the lamp pods. A large vertical drop
   // flattened the DRLs into a slit when seen from the garage cameras.
   dy-=.024*browRoll;
   dz-=.084*browRoll+.046*gauss(x,0,.56)*smooth(z,2.18,2.56)*smooth(y,.80,.945);
   // Published length includes the splitter. The shell was already
   // full-length before adding that lip. Take the overrun out of the
   // whole front clip ahead of the arch and leave the axle fixed.
   dz-=.0254*smooth(z,2.02,2.44);
   // The lower valance tucks in toward the rear tyre below the hatch.
   const tailTuck=(1-smooth(z,-2.54,-2.06))*(1-smooth(y,.34,.68));
   dz+=.174*tailTuck*(.70+.30*smooth(ax,.44,.98));
   dy+=.032*tailTuck*smooth(ax,.42,.90);
  }
  return new T.Vector3(x+dx,y+dy,z+dz);
 };
 view.body.updateWorldMatrix(true,true);let count=0,maxMove=0;
 const invBody=view.body.matrixWorld.clone().invert();
 view.body.traverse(o=>{
  if(!o.isMesh||o.isInstancedMesh)return;
  // Clone before mutation: source geometries and mirrored references must stay
  // immutable, including any geometry shared with the separate wheel rig.
  o.geometry=o.geometry.clone();const geo=o.geometry,p=geo.attributes.position,n=geo.attributes.normal;
  const toBody=invBody.clone().multiply(o.matrixWorld),toLocal=toBody.clone().invert(),normalToBody=new T.Matrix3().getNormalMatrix(toBody),normalToLocal=new T.Matrix3().getNormalMatrix(toLocal);
  const eps=.0001;
  for(let i=0;i<p.count;i++){
   const original=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(toBody),a=original.toArray(),q=warp(a);
   maxMove=Math.max(maxMove,original.distanceTo(q));
   if(n){const columns=[];for(let k=0;k<3;k++){const left=[...a],right=[...a];left[k]-=eps;right[k]+=eps;columns.push(warp(right).sub(warp(left)).multiplyScalar(.5/eps));}
    const jac=new T.Matrix3().set(columns[0].x,columns[1].x,columns[2].x,columns[0].y,columns[1].y,columns[2].y,columns[0].z,columns[1].z,columns[2].z).invert().transpose();
    const nn=new T.Vector3().fromBufferAttribute(n,i).applyMatrix3(normalToBody).applyMatrix3(jac).applyMatrix3(normalToLocal).normalize();n.setXYZ(i,nn.x,nn.y,nn.z);
   }
   q.applyMatrix4(toLocal);p.setXYZ(i,q.x,q.y,q.z);count++;
  }
  geo.computeBoundingBox();geo.computeBoundingSphere();
 });
 view.root.userData.bodyRefinement={version:25,style,vertices:count,maximumSurfaceChangeM:maxMove,hardpointsPreserved:true,formedEndAndQuarterSurfaces:true};
}
