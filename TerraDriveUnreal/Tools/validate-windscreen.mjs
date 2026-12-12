import assert from 'node:assert/strict';
import {T} from './body-surface.mjs';
import {VEHICLES} from './native-vehicles.mjs';
import {prepareNativeVehicle} from './vehicle-realism.mjs';
import {motionMaps} from './windscreen.mjs';

const lengths=[[406,406],[432,432],[600,475],[650,600],[360,360,360],[650,500],
  [500,500],[400,400],[400,400],[400,400],[],[525,450]];
const mm=v=>Math.round(v*100000)/100;
function inspect(index){
  const car=VEHICLES[index];
  const {view}=prepareNativeVehicle(car);
  try{
    view.root.updateMatrixWorld(true);
    const {rest,sample,pane,material}=view.wipers,{motion,coverage}=motionMaps(view);
    const glass=[],keyed=[];
    view.body.traverse(o=>{
      if(!o.isMesh)return;
      if(o.material===view.materials.windscreen)glass.push(o);
      if(o.material===material)keyed.push(o);
    });
    assert.ok(pane.width>1.25&&pane.width<2&&pane.height>.5&&pane.height<1.1&&glass.length>0);
    assert.equal(rest.strokes.length,lengths[index].length);
    assert.equal(keyed.length,rest.meshes.length);
    if(index===10){
      assert.ok(!motion&&!coverage&&!keyed.length);
      return {id:car.id,blades:0,paneWidthMM:mm(pane.width)};
    }
    const linear=new T.Matrix3().setFromMatrix4(view.body.matrixWorld);
    const normal=new T.Vector3(0,pane.ny,pane.nz).transformDirection(view.body.matrixWorld);
    const point=v=>new T.Vector3(...pane.lift(...v));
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
    const sign=index===11?-1:1;
    for(let j=0;j<96;j++)for(let i=0;i<192;i++){
      const x=pane.left+pane.width*(i+.5)/192,h=pane.height*(j+.5)/96;
      if(pane.depth(x,h)===null)continue;
      const hit=Number(!!(mapAt(x,h,0)||mapAt(x,h,1)||mapAt(x,h,2)));
      swept+=hit;total++;
      if(Math.abs(x*sign-.385)<.125&&h/pane.height>.34&&h/pane.height<.68){
        driver+=hit;passed++;
      }
    }
    assert.ok(swept/total>.51&&swept/total<.88&&driver===passed&&driver>250,
      car.id+' swept area '+JSON.stringify({swept,total,driver,passed}));
    let separation=1,lengthError=0,phaseError=0,armChange=0,contactError=0,poseError=0,rays=0;
    const radius=({pivot,lip})=>{
      const [x,h,d]=lip[20];
      return Math.hypot(pivot-x,h,pane.depth(pivot,.029)-d);
    };
    for(let t=0;t<=126;t++){
      const {positions,strokes,meshes}=sample(t/126),n=t>>1;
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
        lengthError=Math.max(lengthError,Math.abs(span-.001*lengths[index][blade]));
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
    const evidence={id:car.id,blades:rest.strokes.length,poses:127,vertices:count,rays,
      separationMM:mm(separation),contactMM:mm(contactError),armDriftMM:mm(armChange),
      midPoseMM:mm(poseError),lengthErrorMM:mm(lengthError),phaseError:+phaseError.toFixed(5),
      coveragePercent:+(100*swept/total).toFixed(1),clearedDriverSamples:passed};
    assert.ok(separation>.026&&contactError<.0005&&armChange<.0025&&lengthError<.0005&&
              poseError<.0006&&phaseError<.014,JSON.stringify(evidence));
    return evidence;
  }finally{view.dispose();}
}

for(const k of process.argv.length>2?process.argv.slice(2).map(Number):VEHICLES.keys())
  console.log(JSON.stringify(inspect(k)));
