import assert from 'node:assert/strict';
import {T} from './body-surface.mjs';
import {VEHICLES} from './native-vehicles.mjs';
import {prepareNativeVehicle} from './vehicle-realism.mjs';
import {motionMaps} from './windscreen.mjs';

const lengths=[[406,406],[432,432],[600,475],[650,600],[360,360,360],[650,500],
  [500,500],[425,425],[425,425],[400,400],[],[525,450]];
const mm=v=>Math.round(v*100000)/100;
const back={0:305,1:203,7:300,8:300,11:425};
// Search parallel to the pane normal, through the volume between the glass
// and each moving part. Include the outside spare, trim and gate hardware,
// omitting the glass itself, the moving assembly and the fixed spindle.
// Bucket the finished triangles in the tangent plane so an entire stroke
// can be checked without a bounding-box approximation of the carrier.
function tailClearance(body,rig){
  const {pane,material,screen}=rig;
  const origin=new T.Vector3(...pane.lift(0,0,0));
  const project=({x,y,z})=>[-x,(y-origin.y)*pane.nz+(z+origin.z)*pane.ny,y*pane.ny-z*pane.nz];
  const cols=64,rows=32,bins=Array.from({length:cols*rows},()=>[]);
  const col=x=>Math.max(0,Math.min(cols-1,Math.floor((x-pane.left)/pane.width*cols)));
  const row=h=>Math.max(0,Math.min(rows-1,Math.floor(h/pane.height*rows)));
  const inv=body.matrixWorld.clone().invert();
  const low=Math.min(...pane.vertices.map(v=>v[2]))-.01;
  body.traverseVisible(o=>{
    if(!o.isMesh||o.material===material||o.material===screen)return;
    const {index,attributes:{position}}=o.geometry;
    const m=inv.clone().multiply(o.matrixWorld),v=new T.Vector3();
    const pts=Array.from({length:position.count},(_,i)=>project(v.fromBufferAttribute(position,i).applyMatrix4(m)));
    const vertex=i=>pts[index?index.getX(i):i];
    for(let i=0;i<(index?.count??pts.length);i+=3){
      const [x,h,d]=vertex(i),[a,b,c]=vertex(i+1),[p,q,r]=vertex(i+2);
      if(Math.max(d,c,r)<low||Math.max(h,b,q)<0||Math.min(h,b,q)>pane.height||
          Math.min(x,a,p)>pane.left+pane.width||Math.max(x,a,p)<pane.left)continue;
      const det=(a-x)*(q-h)-(p-x)*(b-h);
      if(Math.abs(det)<1e-12)continue;
      const f={x,h,d,ax:(q-h)/det,ah:(x-p)/det,bx:(h-b)/det,bh:(a-x)/det,
               ad:c-d,bd:r-d,name:o.name||o.material.name||o.id};
      const y1=row(Math.max(h,b,q)),x1=col(Math.max(x,a,p));
      for(let j=row(Math.min(h,b,q));j<=y1;j++)for(let k=col(Math.min(x,a,p));k<=x1;k++)bins[k+cols*j].push(f);
    }
  });
  let probes=0,seen=0,gap=.6,nearest;
  const test=(point,part,t)=>{
    const [x,h,d]=project(point);
    if(h<.008)return; // exemption only for the bottom seal at the motor
    const flat=pane.depth(x,h);
    assert.ok(flat!==null,'Off the pane '+JSON.stringify({part,t,x,h}));
    probes++;
    let clearance=Infinity,name,face;
    for(const f of bins[col(x)+row(h)*cols]){
      const a=f.ax*(x-f.x)+f.ah*(h-f.h),b=f.bx*(x-f.x)+f.bh*(h-f.h);
      if(a<0||b<0||a+b>1)continue;
      const depth=f.d+a*f.ad+b*f.bd;
      if(depth<=flat+.0005)continue;
      // The lower arm passes *above* the glass seal, but *below* the
      // lamp bracket and spare. Bound the seal to the 20 mm deep,
      // 30 mm high footer and test each face on its correct side.
      const seal=part==='wiper-arm'&&h<.030&&depth-flat<.020;
      const delta=seal?d-depth:depth-d;
      if(delta<clearance){clearance=delta;face=depth;name=f.name;}
    }
    if(Number.isFinite(clearance)){
      seen++;
      if(clearance<gap){
        gap=clearance;
        nearest={part,obstruction:name,t,x:mm(x),h:mm(h),standOff:mm(d-flat),toFace:mm(face-flat)};
      }
    }
  };
  return {
    check:({positions,meshes},t)=>{
      for(const m of meshes){
        if(/spindle|pivot|nut/.test(m.name))continue;
        for(let i=m.base;i<m.base+m.count;i++)test(positions[i],m.name,t);
        if(m.name==='wiper-arm'){
          const p=new T.Vector3();
          for(let i=m.base;i<m.base+m.count-8;i++)for(const f of [.25,.5,.75]){
            test(p.lerpVectors(positions[i],positions[i+8],f),m.name,t);
          }
        }
      }
    },
    report:id=>{
      assert.ok(probes>90000&&gap>.002,id+' rear hardware '+JSON.stringify({nearest,probes,seen,gap:mm(gap)}));
      return {probes,seen,clearanceMM:gap===.6?null:mm(gap)};
    }
  };
}

function inspect(index,view,rear=false){
  const car=VEHICLES[index];
  view.root.updateMatrixWorld(true);
  assert.equal(!!view.tailWiper,index in back);
  const rig=rear?view.tailWiper:view.wipers;
  const {rest,sample,pane,material,screen}=rig,{motion,coverage}=motionMaps(view,rig);
  const nominal=rear?[back[index]]:lengths[index];
  const flip=v=>rear?v.set(-v.x,v.y,-v.z):v;
  const glass=[],keyed=[];
  view.body.traverse(o=>{
    if(!o.isMesh)return;
    if(o.material===screen)glass.push(o);
    if(o.material===material)keyed.push(o);
  });
  assert.ok(pane.width>(rear?1:1.25)&&pane.width<2&&pane.height>(rear?.42:.5)&&pane.height<1.1&&glass.length>0);
  assert.equal(rest.strokes.length,nominal.length);
  assert.equal(keyed.length,rest.meshes.length);
  if(index===10){
    assert.ok(!motion&&!coverage&&!keyed.length);
    return {id:car.id,blades:0,paneWidthMM:mm(pane.width)};
  }
  const linear=new T.Matrix3().setFromMatrix4(view.body.matrixWorld);
  const normal=flip(new T.Vector3(0,pane.ny,pane.nz)).transformDirection(view.body.matrixWorld);
  const point=v=>flip(new T.Vector3(...pane.lift(...v)));
  assert.equal(motion.width,1024);
  const bank=motion.width*motion.height*1.5;
  const decoded=(vertex,n,c)=>{
    const pixel=(n+64*Math.floor(vertex/1024))*1024+vertex%1024;
    const off=pixel*3+c;
    return (motion.pixels[off]*256+motion.pixels[off+bank]-32768)/19200;
  };
  let count=0;
  for(const mesh of keyed){
    const attr=mesh.geometry.attributes;
    for(let i=0;i<attr.uv.count;i++){
      assert.equal(attr.uv.getX(i)*1024,count%1024+.5);
      assert.equal(attr.uv.getY(i),Math.floor(count/1024)+.5);
      assert.ok(new T.Vector3().fromBufferAttribute(attr.position,i).distanceTo(rest.positions[count])<1e-6);
      count++;
    }
  }
  const mapAt=(x,h,c)=>{
    const [u,v]=pane.uv(x,h);
    return coverage.pixels[(Math.floor((1-v)*coverage.height)*coverage.width+Math.floor(u*coverage.width))*3+c];
  };
  let swept=0,total=0,driver=0,passed=0;
  const sign=rear?([0,1].includes(index)?1:-1):index===11?-1:1;
  for(let j=0;j<96;j++)for(let i=0;i<192;i++){
    const x=pane.left+pane.width*(i+.5)/192,h=pane.height*(j+.5)/96;
    if(pane.depth(x,h)===null)continue;
    const hit=Number(!!(mapAt(x,h,0)||mapAt(x,h,1)||mapAt(x,h,2)));
    swept+=hit;total++;
    if(Math.abs(x*sign-.385)<.125&&h/pane.height>.34&&h/pane.height<.68){
      driver+=hit;passed++;
    }
  }
  if(rear)assert.ok(swept/total>.13&&swept/total<.78&&mapAt(0,.48*pane.height,0)>0,
    car.id+' rear view '+JSON.stringify({swept,total}));
  else assert.ok(swept/total>.51&&swept/total<.88&&driver===passed&&driver>250,
    car.id+' swept area '+JSON.stringify({swept,total,driver,passed}));
  let separation=1,lengthError=0,phaseError=0,armChange=0,contactError=0,poseError=0,rays=0;
  const radius=({pivot,lip})=>{
    const [x,h,d]=lip[20];
    return Math.hypot(pivot-x,h,pane.depth(pivot,.029)-d);
  };
  const carrier=rear?tailClearance(view.body,rig):null;
  for(let t=0;t<=126;t++){
    const {positions,strokes,meshes}=sample(t/126),n=t>>1;
    carrier?.check({positions,meshes},t);
    assert.equal(positions.length,count);
    for(let k=0;k<count;k++){
      const v=positions[k].clone().sub(rest.positions[k]).applyMatrix3(linear);
      for(const [c,y] of [v.z,-v.x,v.y].entries()){
        const x=t%2?(decoded(k,n,c)+decoded(k,n+1,c))*.5:decoded(k,n,c);
        poseError=Math.max(poseError,Math.abs(x-y));
      }
    }
    const lips=meshes.filter(m=>m.name==='civic-wiper-edge'||m.name==='wiper-contact');
    assert.equal(lips.length,strokes.length);
    for(let blade=0;blade<strokes.length;blade++){
      const path=strokes[blade],lip=path.lip.map(point);
      armChange=Math.max(armChange,Math.abs(radius(path)-radius(rest.strokes[blade])));
      const span=lip.slice(1).reduce((sum,p,i)=>sum+p.distanceTo(lip[i]),0);
      lengthError=Math.max(lengthError,Math.abs(span-.001*nominal[blade]));
      if(t===126)assert.ok(sign*(lip[20].x-point(rest.strokes[blade].lip[20]).x)>.22);
      if(blade)for(const a of lip)for(const b of strokes[blade-1].lip){
        separation=Math.min(separation,a.distanceTo(point(b)));
      }
      for(let j=0;j<=40;j++){
        const [x,h]=path.lip[j];
        for(const [dx,dh] of [[.008,0],[-.008,0],[0,.008],[0,-.008]]){
          assert.ok(pane.depth(x+dx,h+dh)!==null,car.id+' tip touches surround');
        }
        if(t>3&&t<123&&j>=2&&j<=38){
          const marker=mapAt(x,h,blade);
          assert.ok(marker>0,car.id+' unwiped lip sample '+[t,j,blade]);
          phaseError=Math.max(phaseError,Math.abs((marker-1)/254-t/126));
        }
        if(t%9===0&&j%4===0){
          // Independent three.js intersections with the finished body,
          // measured at the geometric centre of the actual contact lip.
          const k=lips[blade].base+8*j;
          const vertex=positions[k].clone().lerp(positions[k+1],.5).applyMatrix4(view.body.matrixWorld);
          const ray=new T.Raycaster(vertex.addScaledVector(normal,.02),normal.clone().negate(),0,.04);
          const hit=ray.intersectObjects(glass,false)[0];
          assert.ok(hit,car.id+' glass ray '+[t,j,blade]);
          contactError=Math.max(contactError,Math.abs(hit.distance-.02));rays++;
        }
      }
    }
  }
  const evidence={id:car.id,pane:rear?'back':'front',blades:rest.strokes.length,poses:127,vertices:count,rays,
    carrier:carrier?.report(car.id),separationMM:mm(separation),contactMM:mm(contactError),armDriftMM:mm(armChange),
    midPoseMM:mm(poseError),lengthErrorMM:mm(lengthError),phaseError:+phaseError.toFixed(5),
    coveragePercent:+(100*swept/total).toFixed(1),clearedDriverSamples:rear?undefined:passed};
  assert.ok(separation>.026&&contactError<.0005&&armChange<.0025&&lengthError<.0005&&
            poseError<.0006&&phaseError<.014,JSON.stringify(evidence));
  return evidence;
}

for(const k of process.argv.length>2?process.argv.slice(2).map(Number):VEHICLES.keys()){
  const {view}=prepareNativeVehicle(VEHICLES[k]);
  try{
    console.log(JSON.stringify(inspect(k,view)));
    if(k in back)console.log(JSON.stringify(inspect(k,view,true)));
  }finally{view.dispose();}
}
