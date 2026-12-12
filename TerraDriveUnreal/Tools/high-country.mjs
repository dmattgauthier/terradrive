// Four needle-tree habits with paired geometry for each branch and spray.
// The placement matrices and actual breakable trunks come from the reference.
import * as T from '../../TerraDrive-v1.13/dist/vendor/three.module.js';
import {PINE_TWIG_UV_CROP as uv} from '../../TerraDrive-v1.13/dist/src/environment-models.js';

const TAU=2*Math.PI, aspect=5.2;
const forms=[
  // Short leader, broad uneven shoulders and a high clear trunk.
  {name:'shelter',base:.30,tiers:13,spread:1.10,exponent:.50,fall:.13,lift:.31,tint:0xf8efc4},
  // More continuous, narrower taper, leader still visible against the sky.
  {name:'spire',base:.16,tiers:17,spread:.83,exponent:.86,fall:.18,lift:.23,tint:0xc4deca},
  // Dense, low, pendulous spruce boughs on the snow margin.
  {name:'basin',base:.12,tiers:16,spread:1,exponent:.71,fall:.35,lift:.12,tint:0xcedfe5},
  // Exposed ridge tree with one side swept by a prevailing wind.
  {name:'ridge',base:.23,tiers:14,spread:.98,exponent:.67,fall:.25,lift:.16,tint:0xefe1ae}
];

function random(seed){
  let state=(seed^0x6968549)>>>0;
  return ()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
}
function stream(){
  const positions=[],coords=[],indices=[],up=[];
  function put(v,u,w,normal=null){
    positions.push(v.x,v.y/aspect,v.z);coords.push(u,w);
    if(normal)up.push(normal.x,normal.y*aspect,normal.z);
    return positions.length/3-1;
  }
  function quad(a,b,c,d){indices.push(a,b,c,a,c,d);}
  function finish(){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
    geo.setIndex(indices);
    if(up.length){
      if(up.length!==positions.length)throw Error('incomplete normals on a spray');
      geo.setAttribute('normal',new T.Float32BufferAttribute(up,3));
      geo.normalizeNormals();
    }else geo.computeVertexNormals();
    geo.computeBoundingBox();
    return geo;
  }
  return {put,quad,finish};
}
function pole(angle){return new T.Vector3(Math.sin(angle),0,Math.cos(angle));}
const vertical=new T.Vector3(0,1,0);
function limb(out,path,gauge,offset){
  const sides=4;
  let first,length=offset;
  for(let i=0;i<path.length;i++){
    const current=path[i],next=path[Math.min(i+1,path.length-1)],prev=path[Math.max(0,i-1)];
    const tangent=next.clone().sub(prev).normalize();
    const a=vertical.clone().cross(tangent).normalize(),b=tangent.clone().cross(a);
    length+=current.distanceTo(prev);
    let ring;
    for(let j=0;j<=sides;j++){
      const p=j*TAU/sides;
      const v=current.clone().addScaledVector(a,gauge[i]*Math.cos(p)).addScaledVector(b,gauge[i]*Math.sin(p));
      const id=out.put(v,j/sides,length*1.15);
      if(j===0)ring=id;
      else if(i)out.quad(first+j-1,first+j,id,id-1);
    }
    first=ring;
  }
}

function spray(out,base,axis,width,tilt,flip){
  const dir=axis.clone().normalize();
  const side=vertical.clone().cross(dir).normalize().applyAxisAngle(dir,tilt).multiplyScalar(width);
  const normal=side.clone().cross(dir).normalize();
  const tip=base.clone().add(axis);
  // Bend normals into a rough crown envelope to avoid alternating stripes
  // of fully dark and fully bright cards. The back face is two-sided.
  const blend=normal.clone().addScaledVector(dir,.28).normalize();
  const u=flip?uv.uMax:uv.uMin,v=flip?uv.uMin:uv.uMax;
  out.quad(out.put(base.clone().sub(side),u,uv.vMin,normal),
           out.put(base.clone().add(side),v,uv.vMin,normal),
           out.put(tip.clone().addScaledVector(side,.73),v,uv.vMax,blend),
           out.put(tip.clone().addScaledVector(side,-.73),u,uv.vMax,blend));
}

export function conifer(kind){
  const form=forms[kind],rng=random(1713+kind*1363),wood=stream(),leaves=stream();
  const {tiers,base,spread,exponent,fall,lift}=form;
  const anchors=[];
  for(let i=0;i<tiers;i++){
    const t=i/(tiers-1),station=base+(.953-base)*t;
    const count=Math.round(6.2-t*2.7+rng()-.5);
    const gap=rng()*.57,phase=i*2.39996+gap;
    for(let j=0;j<count;j++){
      const bearing=phase+j*TAU/count+(rng()-.5)*.49;
      const y=station+(rng()-.5)*(.045-.026*t);
      const f=pole(bearing),side=pole(bearing+Math.PI*.5);
      const sweep=(rng()-.5)*.44+(kind===3?.27*Math.cos(bearing):0);
      const vigor=kind===3?.77+.33*Math.sin(bearing):
        kind===0?.78+.23*Math.cos(1.4*bearing+i*2.3):1;
      const reach=spread*Math.pow(1-.95*t,exponent)*vigor*(.62+.46*rng());
      // Short bare remnants where a mature tree has shed a lower limb.
      const broken=i<5&&rng()<(kind===0?.19:.055);
      const span=broken?reach*.38:reach;
      const sag=fall*(.62+rng()*.52),upturn=lift*(.45+rng()*.88)+.12*t;
      function point(q){
        const p=f.clone().multiplyScalar(span*q);
        p.y=y*aspect+span*(upturn*q*q-sag*Math.sin(1.78*q));
        return p.addScaledVector(side,span*q*q*sweep);
      }
      const path=[0,.36,.69,1].map(point);
      const d=.007+.018*span;
      limb(wood,path,[d,.74*d,.44*d,.003],rng());
      if(broken)continue;
      const steps=6+Math.round(6*span);
      for(let k=0;k<steps;k++){
        const s=k%2?1:-1;
        const loc=k===steps-1?.875:(k+rng()*.46)/steps*.83+.053;
        // Interpolate on the rendered segment itself, including the bend.
        const segment=loc<.36?0:loc<.69?1:2;
        const begin=[0,.36,.69][segment],end=[.36,.69,1][segment];
        const joint=path[segment].clone().lerp(path[segment+1],(loc-begin)/(end-begin));
        anchors.push({joint,path,segment});
        const turn=s*(.65+.55*rng())*(1-.41*loc);
        const length=(.12+.36*span)*(.66+rng()*.51)*(1-.24*loc);
        const axis=pole(bearing+sweep*loc+turn);
        // Downward curtains form near the lower boughs. The youngest
        // shoots are more upright and shorter near the terminal bud.
        axis.y=(rng()-.20)*.97+.47*t-(kind===2?.72*(1-t):0);
        axis.normalize().multiplyScalar(length);
        const width=length*(.29+.08*rng()),tilt=(rng()-.5)*1.37;
        spray(leaves,joint,axis,width,tilt,s<0);
        const fork=axis.clone().applyAxisAngle(vertical,-s*(.3+.22*rng()));
        fork.y+=length*(.20+rng()*.59);
        spray(leaves,joint,fork,width*.91,tilt+s*1.19,s>0);
      }
    }
  }
  for(let i=0;i<10;i++){
    const p=pole(i*2.39996),h=.077+rng()*(base-.055);
    const start=new T.Vector3(0,h*aspect,0),s=.07+.25*rng();
    limb(wood,[start,start.clone().addScaledVector(p,.67*s),
      start.clone().addScaledVector(p,s).addScaledVector(vertical,.06-rng()*.11)],
      [.016,.009,.004],rng());
  }
  const leader=[.896,.954,.998].map((v,i)=>new T.Vector3(i*.016,v*aspect,i*.008));
  limb(wood,leader,[.022,.012,.004],rng());
  for(let i=0;i<35;i++){
    const root=leader[0].clone().lerp(leader[2],i/35);
    const axis=pole(i*2.4).multiplyScalar(.04+.08*(1-i/35));
    axis.y=.104+rng()*.074;
    spray(leaves,root,axis,.057,i%2?.67:-.67,rng()<.5);
  }
  return {branches:wood.finish(),foliage:leaves.finish(),anchors};
}

export function restock(world){
  const planted=world.treeRecords.filter(t=>t.species==='pine');
  if(!planted.length)throw Error('No native conifers found');
  const sample=planted[0].meshes;
  const batches=forms.map(()=>[]);
  for(const tree of planted){
    const rng=random(22311+Math.imul(4919,tree.index));rng();
    const p=rng();
    const high=world.terrain.surfaceAt(tree.x,tree.z)==='snow';
    const kind=high?(p<.66?2:1):p<.26?0:p<.51?1:p<.75?2:3;
    batches[kind].push(tree);
  }
  const trunk=sample.trunks.geometry.clone();
  // Texture repeat on a material isn't present in an exported OBJ.
  const grain=trunk.getAttribute('uv');
  for(let i=0;i<grain.count;i++)grain.setY(i,grain.getY(i)*5);
  for(const key of ['trunks','branches','foliage'])world.scene.remove(sample[key]);
  const matrix=new T.Matrix4(),tint=new T.Color();
  sample.foliage.material.userData.nativeRole='needles';
  for(const [kind,trees] of batches.entries()){
    if(!trees.length)continue;
    const variant=conifer(kind);
    const assets={trunks:trunk,branches:variant.branches,foliage:variant.foliage};
    const batch={};
    for(const [key,geo] of Object.entries(assets)){
      const original=sample[key];
      const group=batch[key]=new T.InstancedMesh(geo,original.material,trees.length);
      group.name='pine-'+forms[kind].name+'-'+key;
      for(const [i,tree] of trees.entries()){
        const src=tree.meshes.index;
        original.getMatrixAt(src,matrix);
        group.setMatrixAt(i,matrix);
        if(key==='foliage'){
          original.getColorAt(src,tint);
          tint.multiply(new T.Color(forms[kind].tint));
          group.setColorAt(i,tint);
        }
      }
      world.scene.add(group);
    }
    trees.forEach((tree,index)=>{tree.meshes={...batch,index};});
  }
  return batches.map(t=>t.length);
}
