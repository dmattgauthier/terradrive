import * as T from '../../TerraDrive-v1.13/dist/vendor/three.module.js';
import {exportPrint} from './paint-raster.mjs';

// [catalogue length, pivot X, drive radius along X at rest,
//  centre height at rest] in millimetres, then park and sweep in degrees.
// The tandem linkage is estimated from the frontage. Mirror for a RHD car.
const modernG=[[425,565,384,68,-2,101],[425,-97,394,59,3,109]];
const fittings={
  jeep:[[406,531,333,62,-2,100],[406,-80,348,50,2,106]],
  bronco:[[432,548,333,61,-2,103],[432,-87,336,53,2,109]],
  sedan:[[600,504,396,98,-6,93],[475,-52,405,64,4,108]],
  van:[[650,693,535,97,-4,92],[600,20,511,70,3,108]],
  hummer:[[360,660,348,54,-2,105],[360,137,348,54,2,109],[360,-361,339,55,4,110]],
  urus:[[650,654,356,83,-5,63],[500,-1,366,61,3,112]],
  earthcruiser:[[500,653,515,80,-2,95],[500,-10,525,69,3,116]],
  g580:modernG,g63:modernG,g63six:[[400,587,379,76,-2,99],[400,-83,387,67,3,112]],
  monster:[],
  subaru22b:[[525,461,352,108,-6,89],[450,17,382,60,3,111]]
};

// The rear mechanisms use their own crank and a frame turned 180 degrees
// about the vehicle's vertical axis. A positive local X points to the
// passenger side on the two hardtops. Dimensions use the front convention.
const tailMounts={
  jeep:      {hand:-1,blade:[305,23,261,75,5,139]},
  bronco:    {hand:-1,blade:[203,23,255,80,5,145]},
  g580:      {hand:1, blade:[300,-6,283,75,4,143]},
  g63:       {hand:1, blade:[300,-6,283,75,4,143]},
  subaru22b: {hand:1, blade:[425,66,277,62,5,134]}
};

function pathAt(pane,fitting,phase,hand){
  const [mm,px,r,h,angle,stroke]=fitting;
  const phi=stroke*phase*Math.PI/180,theta=phi+angle*Math.PI/180;
  const sin=Math.sin(phi),cos=Math.cos(phi),pivot=px*.001*hand;
  const cx=pivot+hand*(h*sin-r*cos)*.001,ch=(h*cos+r*sin)*.001;
  const tx=-Math.cos(theta)*hand,th=Math.sin(theta);
  let half=mm*.0005;
  let lip;
  // Preserve the physical arc length as the rubber follows the crown.
  for(let k=0;k<3;k++){
    lip=[];
    let total=0;
    for(let i=0;i<=40;i++){
      const span=half*(i/20-1),x=cx+span*tx,h=ch+span*th,d=pane.depth(x,h);
      if(d===null)throw Error('Blade misses glass at '+[x,h,phase].map(v=>v.toFixed(4)));
      if(i){
        const [a,b,c]=lip[i-1];total+=Math.hypot(x-a,h-b,d-c);
      }
      lip.push([x,h,d]);
    }
    half*=mm*.001/total;
  }
  return {pivot,lip};
}
// Use each completed pane, including the pressed crown and the changes of
// rake between body styles. Work in metres in the car's own reference frame.
// X runs towards the left front seat. H climbs the inclined windshield.
function paneSurface(points,indices){
  let ny=0,nz=0;
  const faces=[];
  for(let i=0;i<indices.length;i+=3){
    const a=points[indices[i]],b=points[indices[i+1]],c=points[indices[i+2]];
    const y=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
    const z=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    ny+=z<0?-y:y;nz+=Math.abs(z);
    faces.push([indices[i],indices[i+1],indices[i+2]]);
  }
  const hyp=Math.hypot(ny,nz);
  if(hyp<.1)throw Error('No front glass found');
  ny/=hyp;nz/=hyp;
  const X=points.map(p=>p[0]),H=points.map(p=>p[1]*nz-p[2]*ny);
  const left=Math.min(...X),bottom=Math.min(...H);
  const width=Math.max(...X)-left,height=Math.max(...H)-bottom;
  const uv=(x,h)=>[(x-left)/width,h/height];
  const grid=Array.from({length:32*16},()=>[]);
  const col=x=>Math.max(0,Math.min(31,Math.floor(32*(x-left)/width)));
  const row=h=>Math.max(0,Math.min(15,Math.floor(16*h/height)));
  const vertices=points.map(([x,y,z],i)=>[x,H[i]-bottom,y*ny+z*nz]);
  for(const ids of faces){
    const [[x,h,d],[a,b,c],[j,k,l]]=ids.map(i=>vertices[i]);
    const det=(a-x)*(k-h)-(j-x)*(b-h);
    if(Math.abs(det)<1e-12)continue;
    const f={x,h,d,ax:(k-h)/det,ah:(x-j)/det,bx:(h-b)/det,bh:(a-x)/det,da:c-d,db:l-d};
    const x0=col(Math.min(x,a,j)),x1=col(Math.max(x,a,j));
    const y0=row(Math.min(h,b,k)),y1=row(Math.max(h,b,k));
    for(let r=y0;r<=y1;r++)for(let v=x0;v<=x1;v++)grid[v+32*r].push(f);
  }
  // Barycentric intersection with a line perpendicular to the mean pane.
  function depth(x,h){
    for(const f of grid[col(x)+32*row(h)]){
      const a=(x-f.x)*f.ax+(h-f.h)*f.ah,b=(x-f.x)*f.bx+(h-f.h)*f.bh;
      if(a>=-1e-6&&b>=-1e-6&&a+b<=1.000001)return f.d+f.da*a+f.db*b;
    }
    return null;
  }
  function lift(x,h,d){
    return [x,(h+bottom)*nz+d*ny,d*nz-(h+bottom)*ny];
  }
  return {width,height,left,ny,nz,uv,vertices,depth,lift};
}

// Loft recessed lip, swept spine, end caps, adapter, spring arm and hinge.
// All sections use the pane tangent frame, including on the return stroke.
const rounded=(w,h)=>[[-.72*w,-h],[.72*w,-h],[w,-.64*h],[w,.64*h],
                     [.72*w,h],[-.72*w,h],[-w,.64*h],[-w,-.64*h]];
const strip=[[-1,-.24],[1,-.24],[2,4.6],[5.2,5.5],[5.2,7],[-5.2,7],[-5.2,5.5],[-2,4.6]];
const circle=(n,r)=>Array.from({length:n},(_,i)=>[r*Math.cos(i*2*Math.PI/n),r*Math.sin(i*2*Math.PI/n)]);

function geometryAt(pane,model,progress,rear){
  const tail=rear?tailMounts[model]:null;
  const hand=tail?tail.hand:model==='subaru22b'?-1:1,meshes=[],positions=[];
  const framed=['subaru22b','g63six','earthcruiser','jeep'].includes(model);
  const N=new T.Vector3(0,pane.ny,pane.nz),U=new T.Vector3(0,pane.nz,-pane.ny);
  const point=v=>new T.Vector3(...pane.lift(...v));
  const advance=(v,t,d)=>v.clone().addScaledVector(t,d*.001);
  const frame=(p,dir,normal)=>{
    const b=normal.clone().cross(dir).normalize(),n=dir.clone().cross(b).normalize();
    return (x,y,z=0)=>advance(advance(advance(p,b,x),n,y),dir,z);
  };
  function sweep(name,rings){
    const base=positions.length,count=rings[0].length,indices=[];
    for(let r=0;r<rings.length;r++)for(let i=0;i<count;i++){
      const j=r*count+i,k=r*count+(i+1)%count;
      positions.push(rings[r][i]);
      if(r)indices.push(j-count,k-count,k,j-count,k,j);
    }
    const end=(rings.length-1)*count;
    for(let i=1;i<count-1;i++)indices.push(0,i+1,i,end,end+i,end+i+1);
    meshes.push({name,base,count:positions.length-base,indices});
  }
  const strokes=(tail?[tail.blade]:fittings[model]).map(f=>pathAt(pane,f,progress,hand));
  for(const {pivot,lip} of strokes){
    const edge=lip.map(point);
    const sections=edge.map((p,i)=>{
      // A spring strip spans a number of little facets. Fit its attitude
      // across a 40 mm neighbourhood while the lip itself keeps the exact
      // triangle intersection. A single face normal can jump between poses.
      const [x,h]=lip[i];
      let dx=0,dh=0,area=0;
      for(const span of [.008,.014,.020]){
        const r=pane.depth(x+span,h),l=pane.depth(x-span,h);
        const a=pane.depth(x,h+span),b=pane.depth(x,h-span);
        if(r===null||l===null||a===null||b===null)break;
        dx+=r-l;dh+=a-b;area+=2*span;
      }
      if(!area)throw Error('Wiper touches the window surround');
      dx/=area;dh/=area;
      const normal=N.clone().addScaledVector(U,-dh);normal.x=-dx;
      const across=lip[40][0]-lip[0][0],rise=lip[40][1]-lip[0][1];
      const tangent=U.clone().multiplyScalar(rise).addScaledVector(N,dx*across+dh*rise);
      tangent.x=across;
      return frame(p,tangent.normalize(),normal.normalize());
    });
    sweep(model==='sedan'?'civic-wiper-edge':'wiper-contact',
      sections.map(at=>strip.map(([x,y])=>at(x,y))));
    const profile=(i,w,h,d,z=0)=>rounded(w,h).map(([x,y])=>sections[i](x,y+d,z));
    const beam=i=>framed?9.5:10.4+2.8*Math.sin(i*Math.PI/40)**2;
    sweep('wiper-spring',Array.from({length:21},(_,j)=>{
      const i=2*j;return profile(i,framed?6.2:8.2,framed?2.6:beam(i)-6,beam(i));
    }));
    for(const i of [0,40]){
      const s=i?1:-1;
      sweep('wiper-end',[-6,0,6].map(z=>profile(i,z*s>0?6.3:8.5,4.3,10,z-4*s)));
    }
    if(framed){
      for(const center of [8,32]){
        sweep('wiper-bow',[-5,0,5].map(k=>profile(center+k,3.6,1.6,k?11:16)));
      }
      sweep('wiper-bridge',[8,18,22,32].map(i=>profile(i,5,2.4,i===8||i===32?17:22)));
    }
    const boss=framed?26:21;
    sweep('wiper-adapter',[-26,-20,16,24].map(z=>profile(20,z===24?7.5:11.5,6.6,boss,z)));
    const mount=point([pivot,0,pane.depth(pivot,.029)]);
    const start=advance(mount,N,31),end=sections[20](0,boss+7);
    const axis=end.clone().sub(start).normalize();
    const bladeside=N.clone().cross(axis).normalize().multiplyScalar(hand);
    // A slight dogleg keeps the arm clear of the rubber and its carrier.
    const elbow=(t,width,height,offset,gap)=>{
      const at=frame(advance(advance(start.clone().lerp(end,t),bladeside,offset),N,gap),axis,N);
      return rounded(width,height).map(([x,y])=>at(x,y));
    };
    sweep('wiper-arm',[
      elbow(0,12,6,0,0),elbow(.10,12,6.2,2,4),elbow(.29,9,5,6,6),
      elbow(.33,5.8,4.1,6.5,6),elbow(.75,5.4,3.6,9,4),elbow(.93,5.8,3.5,8,2),
      elbow(.985,6,3.8,0,0),elbow(1.02,6,3.9,0,0)
    ]);
    sweep('wiper-pivot',[-8,0,7].map(z=>circle(16,z===7?10.5:13).map(([x,y])=>
      frame(start,N,U)(x,y,z))));
    sweep('wiper-nut',[7,10].map(z=>circle(6,6.5).map(([x,y])=>frame(start,N,U)(x,y,z))));
    sweep(model==='subaru22b'?'22b-wiper-spindle':'wiper-spindle',
      [[20,-28],[20,9],[17,18],[11,25]].map(([r,z])=>circle(20,r).map(([x,y])=>
        frame(mount,N,U)(x,y,z))));
  }
  return {strokes,meshes,positions};
}

// UV0 addresses the swept pose by vertex. Half-float UVs keep these
// centres exact on the imported mesh and on the procedural damage proxy.
const columns=1024,frames=64;
export function fitWipers(view,spec){
  const {body,materials:m}=view,model=spec.bodyStyle;
  body.updateWorldMatrix(true,true);
  view.wipers=fitPane(body,m.windscreen,model);
  if(!tailMounts[model])return;
  const windows=[];
  body.traverseVisible(o=>{
    if(o.isMesh&&o.userData.screenSide==='rear')windows.push(o);
  });
  if(windows.length!==1||!windows[0].material.userData.vehicleGlass)
    throw Error(model+' requires one independent rear pane');
  const screen=windows[0].material.clone();
  screen.userData.nativeRole='glass';
  windows[0].material=screen;
  m.tailGlass=screen;
  view.tailWiper=fitPane(body,screen,model,true);
}

function fitPane(body,screen,model,rear=false){
  const inv=body.matrixWorld.clone().invert(),points=[],indices=[],windows=[];
  const rotate=v=>v.set(-v.x,v.y,-v.z);
  body.traverse(o=>{
    if(!o.isMesh||o.material!==screen)return;
    const g=o.geometry,mat=inv.clone().multiply(o.matrixWorld),base=points.length;
    const attr=g.attributes.position;
    for(let i=0;i<attr.count;i++){
      const vertex=new T.Vector3().fromBufferAttribute(attr,i).applyMatrix4(mat);
      points.push((rear?rotate(vertex):vertex).toArray());
    }
    for(let i=0;i<(g.index?.count??attr.count);i++)indices.push(base+(g.index?g.index.getX(i):i));
    windows.push({g,base});
  });
  const pane=paneSurface(points,indices);
  for(const {g,base} of windows){
    const uv=new T.BufferAttribute(new Float32Array(g.attributes.position.count*2),2);
    for(let i=0;i<uv.count;i++)uv.setXY(i,...pane.uv(...pane.vertices[base+i]));
    g.setAttribute('uv',uv);
  }
  const material=new T.MeshStandardMaterial({color:'#24272a',metalness:.18,roughness:.48});
  material.userData.nativeRole='wiper';
  const sample=t=>{
    const pose=geometryAt(pane,model,t,rear);
    if(rear)for(const v of pose.positions)rotate(v);
    return pose;
  };
  const rest=sample(0);
  for(const {name,base,count,indices} of rest.meshes){
    const g=new T.BufferGeometry(),position=new Float32Array(count*3),uv=new Float32Array(count*2);
    for(let i=0;i<count;i++){
      const k=base+i;
      rest.positions[k].toArray(position,i*3);
      uv[2*i]=(k%columns+.5)/columns;
      uv[2*i+1]=.5+Math.floor(k/columns);
    }
    g.setAttribute('position',new T.BufferAttribute(position,3));
    g.setAttribute('uv',new T.BufferAttribute(uv,2));
    g.setIndex(indices);g.computeVertexNormals();
    const part=new T.Mesh(g,material);
    part.name=rear?'tail-'+name:name;
    body.add(part);
  }
  return {pane,sample,material,rest,screen,rear};
}

// One channel per blade. A nonzero byte records when the lip passed over
// this location on its outward stroke. A return pass visits it in reverse.
function sweepMap(pane,poses,width=1024,height=512){
  const pixels=Buffer.alloc(width*height*3);
  const project=([x,h])=>{
    const [u,v]=pane.uv(x,h);
    return [u*width-.5,(1-v)*height-.5];
  };
  function stamp(channel,a,b,c,v0,v1,v2){
    const [x,y]=a,ux=b[0]-x,uy=b[1]-y,vx=c[0]-x,vy=c[1]-y;
    const det=ux*vy-uy*vx;
    if(Math.abs(det)<1e-9)return;
    const startX=Math.max(0,Math.ceil(Math.min(x,b[0],c[0])));
    const startY=Math.max(0,Math.ceil(Math.min(y,b[1],c[1])));
    const endX=Math.min(width-1,Math.floor(Math.max(x,b[0],c[0])));
    const endY=Math.min(height-1,Math.floor(Math.max(y,b[1],c[1])));
    for(let j=startY;j<=endY;j++)for(let i=startX;i<=endX;i++){
      const u=((i-x)*vy-(j-y)*vx)/det,v=((j-y)*ux-(i-x)*uy)/det;
      if(u>=-1e-5&&v>=-1e-5&&u+v<=1.00001)
        pixels[(j*width+i)*3+channel]=Math.round(1+254*(v0+(v1-v0)*u+(v2-v0)*v));
    }
  }
  for(let n=1;n<poses.length;n++)for(let j=0;j<poses[n].strokes.length;j++){
    const t=(n-1)/(poses.length-1),s=n/(poses.length-1);
    const a=poses[n-1].strokes[j].lip.map(project),b=poses[n].strokes[j].lip.map(project);
    for(let i=1;i<a.length;i++){
      stamp(j,a[i-1],a[i],b[i],t,t,s);
      stamp(j,a[i-1],b[i],b[i-1],t,s,s);
    }
  }
  return {width,height,pixels};
}

// Two uncompressed RGB byte planes form a signed 16-bit displacement in
// Unreal centimetres. Filtering the two halves separately reconstructs
// linear motion between poses. 1/192 cm leaves ample range for a full arc.
export function motionMaps(view,rig=view.wipers){
  const {pane,sample,rest}=rig;
  if(!rest.positions.length)return {};
  const poses=Array.from({length:frames},(_,i)=>i?sample(i/(frames-1)):rest);
  const pages=T.MathUtils.ceilPowerOfTwo(Math.ceil(rest.positions.length/columns));
  const bank=pages*frames,width=columns,height=bank*2,pixels=Buffer.alloc(width*height*3);
  const linear=new T.Matrix3().setFromMatrix4(view.body.matrixWorld);
  for(let n=0;n<frames;n++){
    const {positions}=poses[n];
    if(positions.length!==rest.positions.length)throw Error('Inconsistent wiper rig');
    for(let i=0;i<positions.length;i++){
      const d=positions[i].clone().sub(rest.positions[i]).applyMatrix3(linear);
      const pixel=(n+Math.floor(i/width)*frames)*width+i%width;
      let channel=pixel*3;
      for(const metres of [d.z,-d.x,d.y]){
        const value=Math.round(32768+metres*19200);
        if(value<0||value>65535||!Number.isFinite(value))throw Error('Wiper stroke out of range');
        pixels[channel]=value>>8;pixels[channel+bank*width*3]=value&255;
        channel++;
      }
    }
  }
  return {motion:{width,height,pixels},coverage:sweepMap(pane,poses)};
}

export function exportWipers(view,name,out){
  for(const rig of [view.wipers,view.tailWiper].filter(Boolean)){
    const {pane,material,screen,rear}=rig;
    const {motion,coverage}=motionMaps(view,rig);
    const save=(tag,data)=>exportPrint(out,{userData:{print:{
      name:tag+(rear?'_Rear_':'_')+name,draw:()=>data
    }}});
    const marker=rear?{rear:true}:{};
    screen.userData.rain={
      ...marker,width:pane.width,height:pane.height,sweep:coverage?save('Sweep',coverage):null
    };
    if(motion)material.userData.rain={...marker,poses:save('Blades',motion),height:motion.height,frames};
  }
}
