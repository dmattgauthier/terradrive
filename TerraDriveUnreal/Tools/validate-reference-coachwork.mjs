// First-hit tests in post-draw, body-local metres. Run on one index for an
// iteration, or with no arguments for the complete production catalogue.
// These check visible structure, not fidelity to a CAD surface.
import assert from 'node:assert/strict';
import {T} from './body-surface.mjs';
import {prepareNativeVehicle} from './vehicle-realism.mjs';
import {VEHICLES} from './native-vehicles.mjs';

function inspect(spec,view,parts){
  const {body,materials:m}=view;
  view.root.updateMatrixWorld(true);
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
      return {material,point,name:label(h.object),distance:h.distance,object:h.object};
    });
  };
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
  if(spec.bodyStyle==='jeep'||spec.bodyStyle==='bronco'){
    const ford=spec.bodyStyle==='bronco';
    const registers=ford?[-.462,-.385,-.308,-.231,-.154,-.077,0,.077,.154,.231,.308,.385,.462]:
      [-.412,-.278,-.139,0,.139,.278,.412];
    for(const x of registers){
      // Both rays hit the finished assembly. The slot floor must be black
      // and well behind its web. Paint across either opening is a failure.
      const floor=solid(front(x,ford?1.188:1.0605)),rib=solid(front(x,ford?1.168:1.079));
      const relief=rib?.point.z-floor?.point.z;
      check('grille opening '+x,floor?.material===m.black&&rib?.material===m.grille&&
        relief>(ford?.018:.028)&&relief<.045,{reliefMm:1000*relief,floor:floor?.name,rib:rib?.name});
    }
    for(const s of [-1,1]){
      optic('round headlight '+s,front(s*(ford?.638:.613),ford?1.033:1.049),[.004,.030],ford?m.white:m.headlampCore);
      optic('reverse chambers '+s,rear(s*(ford?.775:.734),ford?1.119:1.043),[.002,.012],m.reverse);
      optic('stop lamp '+s,rear(s*(ford?.835:.734),ford?1.117:1.100),[.002,.016],m.red);
      const ridge=solid(roof(s*(ford?.531:.544),-.89)),trough=solid(roof(s*.478,-.89));
      const height=ridge?.point.y-trough?.point.y;
      check('pressed roof flutes '+s,ridge?.material===m.hardtop&&height>.005&&height<.016,{heightMm:height*1000});
      if(!ford){
        optic('fender corner '+s,front(s*.945,.935),[.001,.008],m.amber);
        const catchFace=solid(side(s,1.970,1.114)),mount=solid(side(s,1.906,1.114));
        check('bonnet clamp at leading corner '+s,catchFace?.material===m.grille&&
          mount?.material===m.paint&&catchFace.point.x*s>mount.point.x*s+.012);
      }
    }
    if(ford)check('raised gate mark',solid(rear(-.544,.983))?.material===m.satinMetal);
    check('appropriate wheel pockets on both faces',
      countNamed(ford?'badlands-machined-rail':'jl-machined-arc',parts.rim)===(ford?24:10));
    check('lug circles at both ends of the shared rim',countNamed('flanged-lug',parts.rim)===(ford?12:10));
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
