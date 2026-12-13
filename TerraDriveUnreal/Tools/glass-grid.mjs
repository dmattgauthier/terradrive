// Fired lines on the inside of the formed glass, in body-local metres.
// Width and spacing are estimates. The Sprinter has two separate doors.
import * as T from '../../TerraDrive-v1.13/dist/vendor/three.module.js';

const panes={
  jeep:[[-.681,.681,1.315,1.733,12]],
  bronco:[[-.701,.701,1.350,1.735,11]],
  g580:[[-.498,.498,1.284,1.738,11]],
  g63:[[-.498,.498,1.555,2.009,11]],
  subaru22b:[[-.509,.509,1.021,1.261,13]],
  hummer:[[-.806,.806,1.508,1.856,11]],
  van:[[-.748,-.089,1.557,2.161,16],[.089,.748,1.557,2.161,16]]
};

// Slice the triangles on the assembled mesh instead of bridging a curved
// pane with a straight wire. Both bus bars terminate on the same pane.
function cut(points,key,at,side){
  const out=[];
  let p=points.at(-1);
  if(!p)return out;
  for(const q of points){
    if((p[key]-at)*(q[key]-at)<0){
      out.push(p.clone().lerp(q,(at-p[key])/(q[key]-p[key])));
    }
    if(side*(q[key]-at)>=0)out.push(q);
    p=q;
  }
  return out;
}

function circuit(body,glass,material,[left,right,low,high,n],id){
  const bands=[],bar=.006,half=.00052;
  for(let i=0;i<n;i++){
    const y=T.MathUtils.lerp(low,high,i/(n-1));
    bands.push([left,right,y-half,y+half]);
  }
  bands.push([left-bar,left,low-.010,high+.010],[right,right+bar,low-.010,high+.010]);
  const xyz=[],uv=[],areas=bands.map(()=>0);
  const put=p=>{
    xyz.push(p.x,p.y,p.z+.0012);
    uv.push((p.x-left)/(right-left),(p.y-low)/(high-low));
  };
  for(const face of glass){
    const {xl,xh,yl,yh,points}=face;
    for(const [i,[x0,x1,y0,y1]] of bands.entries()){
      if(x1<=xl||x0>=xh||y1<=yl||y0>=yh)continue;
      const clipped=cut(cut(cut(cut(points,'x',x0,1),'x',x1,-1),'y',y0,1),'y',y1,-1);
      const a=clipped[0];
      for(let j=2;j<clipped.length;j++){
        const b=clipped[j-1],c=clipped[j];
        const area=((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))*.5;
        if(Math.abs(area)<1e-10)continue;
        areas[i]+=Math.abs(area);
        put(a);put(area<0?b:c);put(area<0?c:b);
      }
    }
  }
  for(const [i,[x0,x1,y0,y1]] of bands.entries()){
    const coverage=areas[i]/((x1-x0)*(y1-y0));
    if(Math.abs(1-coverage)>.0005)throw Error(id+' incomplete conductor '+i+' fraction '+coverage);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,material);
  mesh.name='inside-heater-'+id;
  body.add(mesh);
}

export function rearHeating(view,spec){
  // The standard AMG donor has the same rear pane height as the G 580.
  // Only the factory 4×4² raises the glass and heater by 271 mm.
  const standardAmg=spec.bodyStyle==='g63'&&spec.gClassVariant==='standard';
  const grids=standardAmg?panes.g580:panes[spec.bodyStyle];
  if(!grids)return;
  const {body}=view,glass=[];
  body.updateWorldMatrix(true,true);
  const toBody=body.matrixWorld.clone().invert();
  body.traverseVisible(o=>{
    if(!o.isMesh||!o.material.userData.vehicleGlass)return;
    const {attributes:{position},index}=o.geometry;
    const matrix=toBody.clone().multiply(o.matrixWorld);
    const vertex=i=>new T.Vector3().fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(matrix);
    for(let i=0;i<(index?.count??position.count);i+=3){
      const a=vertex(i),b=vertex(i+1),c=vertex(i+2);
      if(o.userData.screenSide!=='rear'&&Math.min(a.z,b.z,c.z)>-spec.wheelbase*.46)continue;
      const xl=Math.min(a.x,b.x,c.x),xh=Math.max(a.x,b.x,c.x);
      if(xh<grids[0][0]-.008||xl>grids.at(-1)[1]+.008)continue;
      glass.push({xl,xh,yl:Math.min(a.y,b.y,c.y),yh:Math.max(a.y,b.y,c.y),points:[a,b,c]});
    }
  });
  const heater=new T.MeshStandardMaterial({color:'#704e39',roughness:.63,metalness:.18,side:T.DoubleSide});
  grids.forEach((grid,i)=>circuit(body,glass,heater,grid,spec.bodyStyle+'-'+i));
}
