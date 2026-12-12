// Native tire geometry, in metres. X is the hub axis. The fixed bead and the
// unladen section feed both the circumferential ribs and the tread sweep.
import * as THREE from '../../TerraDrive-v1.13/dist/vendor/three.module.js';

const tau=Math.PI*2;
const {lerp,smoothstep}=THREE.MathUtils;

// Angular pitch count, groove depth, solid fraction, lateral groove half-width
// (fraction of section width), and sweep of the outer tread in pitches.
const molds={
  'mud-terrain':       [34,.018,.64,.022,.48],
  'all-terrain':       [48,.011,.73,.014,.39],
  'road-performance':  [86,.006,.88,.019,.17],
  'highway-commercial':[66,.008,.85,.012,.10],
  'all-season':        [76,.007,.81,.016,.29]
};

// Sweep a closed, chamfered block along the actual section. Keep separate
// normals for its shoulders and for the road face. Share vertices along the
// sweep to carry a smooth highlight around the shoulder.
function addBlock({positions,uv,indices},sections){
  function vertex(p,cap=false){
    const [x,angle,r]=p;
    positions.push(x,Math.cos(angle)*r,Math.sin(angle)*r);
    uv.push(angle/tau,cap?r:x+.5);
  }
  for(let j=0;j<6;j++){
    for(const [i,section] of sections.entries()){
      const k=positions.length/3;
      vertex(section[j]);vertex(section[(j+1)%6]);
      if(i)indices.push(k-2,k,k-1,k-1,k,k+1);
    }
  }
  for(const end of [false,true]){
    const k=positions.length/3;
    for(const p of end?sections.at(-1):sections[0])vertex(p,true);
    for(let j=1;j<5;j++)indices.push(k,k+j+Number(end),k+j+Number(!end));
  }
}

function sweepTread(spec,section){
  const {tireRadius:R,tireWidth:W,tireType:type}=spec;
  const [count,depth,fill,gap,sweep]=molds[type];
  const mud=type==='mud-terrain',offroad=mud||type==='all-terrain';
  const boundary=mud?.153:.084,outer=mud?boundary:.255;
  const rows=[[0,[-boundary+gap,0,boundary-gap]]];
  for(const side of [-1,1]){
    if(!mud)rows.push([side,[boundary+gap,.162,.191,outer-gap]]);
    rows.push([side*2,[outer+gap,.31,.37,.413,offroad?.484:.445]]);
  }
  const data={positions:[],uv:[],indices:[]};
  // A periodic variation in pitch avoids a uniform ladder of identical
  // blocks. Both ends use the same pitch boundary across the wrap seam.
  const boundaryAt=i=>tau/count*(i+.065*Math.sin(tau*i*Math.floor(count*.37)/count));
  for(const [row,band] of rows){
    const shoulder=Math.abs(row)===2;
    for(let i=0;i<count;i++){
      const phase=row===0?0:shoulder?.31:.68;
      const start=boundaryAt(i+phase),span=boundaryAt(i+1+phase)-start;
      const cross=band.map((q,j)=>{
        // Longer alternating side lugs turn onto the sidewall.
        if(shoulder&&offroad&&j===band.length-1&&i%2)q=.496;
        const x=q*(Math.sign(row)||1)*W;
        const k=section.findIndex(([w])=>w>=Math.abs(q));
        const [x1,r1]=section[k],[x0,r0]=section[Math.max(0,k-1)];
        const base=k?lerp(r0,r1,(Math.abs(q)-x0)/(x1-x0)):r1;
        const turn=smoothstep(Math.abs(q),.31,.50);
        const lift=depth*(1-.65*turn),wrap=(Math.sign(row)||1)*turn*depth*.35;
        const t=(q-band[0])/(band.at(-1)-band[0]);
        const bend=row===0?Math.abs(q)/boundary*.38:shoulder?t:(j<2?t*.55:t*.55+.36);
        const mid=start+span*(.5-bend*sweep);
        const corner=j===0||j===band.length-1;
        const half=span*fill*.5*(corner?.83:1);
        const bevel=Math.min(.0013,lift*.16);
        const point=(u,h)=>[x+wrap*h/lift,mid+u,base+h];
        return [point(-half,-.001),point(half,-.001),
          point(half*.96,lift-bevel),point(half*.96-bevel/R,lift),
          point(-half*.96+bevel/R,lift),point(-half*.96,lift-bevel)];
      });
      addBlock(data,row<0?cross.reverse():cross);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(data.positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(data.uv,2));
  geometry.setIndex(data.indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function factoryTire(spec,materials,letters){
  const group=new THREE.Group(),{tireRadius:R,tireWidth:W,tireType:type}=spec;
  const rim=Number(spec.tireSize.match(/R(\d+)/)[1])*.0254*.5;
  const depth=molds[type][1];
  const section=[[0,R],[.15,R],[.31,R],[.413,R*.982],[.484,R*.947],[.516,R*.880],
    [.495,lerp(rim*1.045,R,.45)],[.447,rim*1.045],[.425,rim*.97]]
    .map(([q,r])=>[q,r-depth*smoothstep(r/R,.82,1)]);
  const path=[...section.slice(1).reverse().map(([q,r])=>[-q,r]),...section];
  const carcass=new THREE.Mesh(new THREE.LatheGeometry(path.map(([q,r])=>new THREE.Vector2(r,q*W)),96),materials.rubber);
  carcass.geometry.normalizeNormals();
  carcass.rotation.z=Math.PI/2;
  carcass.name='native-formed-tire-carcass';
  const blocks=new THREE.Mesh(sweepTread(spec,section),materials.tread);
  blocks.name='native-beveled-'+type+'-tread';
  blocks.castShadow=blocks.receiveShadow=true;
  group.add(carcass,blocks);

  // Seat the raised letters on the sloping sidewall. A constant axial offset
  // leaves them suspended on narrow sections. Keep OE size strokes last so a taller
  // replacement can retain the ribs and compound legends without the size.
  const size=spec.bodyStyle==='urus'?spec.tireSize.replace('R','ZR'):spec.tireSize.toUpperCase();
  const legends=[['TERRA DRIVE',0],[type.toUpperCase().replace('-',' '),Math.PI]];
  // Stamping is opt-in. Some molds are shared across diameters or axles.
  if(spec.stampStockSize)legends.push([size,Math.PI/2]);
  const dimensions=new THREE.Group();
  dimensions.name='factory-size-'+size;
  const [innerX,innerR]=section[7],[outerX,outerR]=section[6];
  const at=r=>lerp(innerX,outerX,(r-innerR)/(outerR-innerR))*W;
  const center=(innerR+outerR)*.5,height=Math.min(.028,(outerR-innerR)*.46);
  for(const side of [-1,1]){
    for(const t of [.10,.90]){
      const r=lerp(innerR,outerR,t);
      const rib=new THREE.Mesh(new THREE.TorusGeometry(r,.00125,6,96),materials.tread);
      rib.position.x=side*at(r);rib.rotation.y=Math.PI/2;
      rib.name='native-molded-rib';group.add(rib);
    }
    for(const [label,angle] of legends){
      const step=height*.86;
      for(const [i,ch] of [...label].entries()){
        let previous=null;
        for(const p of letters[ch]||[]){
          if(!p){previous=null;continue;}
          const r=center+(p[1]-.5)*height;
          const a=angle-side*(i-(label.length-1)*.5+(p[0]-.5)*.78)*step/center;
          const point=new THREE.Vector3(side*(at(r)+.00025),Math.cos(a)*r,Math.sin(a)*r);
          if(previous){
            const axis=point.clone().sub(previous),stroke=height*.064;
            const mark=new THREE.Mesh(new THREE.CylinderGeometry(stroke,stroke,axis.length(),5),materials.tread);
            mark.position.lerpVectors(previous,point,.5);
            mark.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
            mark.name='native-molded-letter';
            if(label===size){mark.userData.factorySize=true;dimensions.add(mark);}
            else group.add(mark);
          }
          previous=point;
        }
      }
    }
  }
  if(dimensions.children.length)group.add(dimensions);
  return group;
}
