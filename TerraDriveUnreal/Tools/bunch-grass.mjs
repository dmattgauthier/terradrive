// Sculpted bunches for the gaps between the imported grass stands. Units
// are metres. UVs encode hue and height for root shading and tip movement.
import * as T from '../../TerraDrive-v1.13/dist/vendor/three.module.js';

const stem=new T.MeshStandardMaterial({color:0x858947,roughness:.87});
stem.userData.nativeRole='meadowStem';

export function bunchGrass(kind){
  const wet=kind===2,dry=kind===1;
  const P=[],UV=[],F=[];
  let seed=41973+1753*kind;
  const rng=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const offset=(a,r,y)=>new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r);
  function ribbon(path,widths,angle,tone){
    for(const [i,point] of path.entries()){
      const base=P.length/3;
      const edge=offset(angle+i*.22,widths[i]*.5,0);
      for(const sign of [-1,1]){
        P.push(...point.clone().addScaledVector(edge,sign).toArray());
        UV.push(tone+sign*.007,Math.max(0,point.y));
      }
      if(i)F.push(base-2,base,base-1,base-1,base,base+1);
    }
  }
  const count=wet?20:dry?24:17;
  for(let i=0;i<count;++i){
    const a=i*2.39996+.26*rng();
    const opening=rng(),reach=opening*.124+.027;
    const h=(wet?.30:dry?.28:.216)*(.68+.57*rng())*(1-opening*.38);
    const root=offset(a,.055*Math.sqrt(rng()),-.037);
    const path=[root];
    for(const t of [.42,.79,1]){
      const lean=offset(a,reach*t*t,h*(t-.42*opening*t*t*t));
      path.push(root.clone().add(lean).add(new T.Vector3(.022*t*t,.028*t,.004*t)));
    }
    // A tapered strip represents a small fan of close-set leaves.
    const w=(dry?.010:.015)*(.72+.62*rng());
    const shade=(wet?.022:dry?.34:.18)+rng()*(wet?.41:.46);
    ribbon(path,[w,w*.93,w*.55,.0006],a+1.25+rng()*.6,shade);
  }
  if(kind>0)for(let i=0;i<(wet?3:4);++i){
    const a=1.9*i+rng(),h=(wet?.56:.40)*(.86+rng()*.35);
    const root=offset(a,.042*rng(),-.031);
    const crown=offset(a,.086,h*.76),tip=offset(a,.13,h);
    ribbon([root,offset(a,.053,h*.46),crown,tip],[.005,.0045,.003,.002],a+.86,wet?.49:.78);
    // Upright, narrow heads on exposed ground. More widely separated
    // pairs of side branches in the stream margin plants.
    for(let k=0;k<6;k++){
      const yaw=a+k*2.38,rise=k/7;
      const joint=crown.clone().lerp(tip,rise);
      const seed=joint.clone().add(offset(yaw,(wet?.072:.019)*(1-rise*.8),h*.087));
      const end=seed.clone().add(offset(yaw,.009,.018));
      ribbon([joint,seed,end],[.002,.009,.0008],yaw+1.42,wet?.858:.962);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(P,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(UV,2));
  geometry.setIndex(F);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const grass=new T.Mesh(geometry,stem);
  grass.name=['meadow_fine','meadow_bunch','meadow_margin'][kind];
  return grass;
}
