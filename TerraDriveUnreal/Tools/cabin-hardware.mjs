import {box} from './cabin-fitting.mjs';
import {T,mesh,line} from './body-surface.mjs';
import {oval,roundRect,turned,relief} from './formed-trim.mjs';
import {instrumentArt} from './dashboard-art.mjs';

// Keep the switch markings separate from both roof fabric and the printed
// instrument atlas before the body is batched by material.
export function instrumentMarks(m){
  if(!m.instrumentMarks){
    const marks=new T.MeshStandardMaterial({color:m.headliner.color,roughness:.5,side:T.DoubleSide});
    marks.userData={vehicleInterior:true,nativeRole:'instrumentMarks'};
    m.instrumentMarks=marks;
  }
  return m.instrumentMarks;
}

export function cabinMaterials(style){
  const make=(color,kind='',roughness=.48,metalness=0)=>{
    const m=new T.MeshStandardMaterial({color,roughness,metalness});
    m.userData={nativeRole:'cabin'};
    if(kind)Object.assign(m.userData,{automotive:kind,automotiveOwner:style});
    return m;
  };
  const led=color=>{const m=make(color);m.emissive.set(color);m.emissiveIntensity=.36;return m;};
  const instruments=make(0x2d3034,'',.29);
  instruments.userData.nativeRole='instruments';
  instruments.map=new T.Texture();
  instruments.map.userData.print={name:'Cabin_'+style,draw:()=>instrumentArt(style)};
  const accent={jeep:0xc23b26,bronco:0xd99222,sedan:0x888a8b,van:0x737982,
    hummer:0xc39e72,urus:0xf2cb23,earthcruiser:0x8c9195,g580:0x2b9fc9,
    g63:0x454ade,g63six:0xf2e4d1,monster:0x84ce17,subaru22b:0xb32731}[style];
  return {instruments,trim:make(0x222325,'plastic'),hide:make(0x1d1f21,'rubber'),
    alloy:make(0xb2b4b6,'satinMetal',.26,.94),black:make(0x080a0c,'',.47),
    fabric:make(0x252729,'alcantara'),piano:make(0x0b0c10,'black'),
    cushion:make(style==='g63six'?0xe0d6c8:style==='subaru22b'?0x135095:0x393c42,'alcantara'),
    contrast:make(accent),stitch:make(style==='g63six'?0xcf3945:accent,'',.73),
    lamp:led(style==='g63'?0x4949fc:style==='g580'?0x42c4fc:0xcce3ff),
    red:led(0xdc251b),style};
}

// The occupant is on the negative Z side of a panel. Offsets in a panel
// face increase to the occupant's right and toward the occupant.
export const toward=([x,y,z])=>(u,v,d)=>[x-u,y+v,z-d];

const faces={
  left:[8,8,232,232],right:[784,8,232,232],speed:[272,8,480,232],
  radio:[8,264,576,240],climate:[608,264,408,108],
  airFront:[630,268,100,100],airMiddle:[762,268,100,100],airRear:[894,268,100,100],
  leftKeys:[612,385,187,100],rightKeys:[825,385,187,100]
};
export function glassFace(g,m,id,center,w,h,{radius=.003,clip=0,tilt=0,turn=0,rectangle=false}={}){
  const [u,v,du,dv]=faces[id],round=!rectangle&&(id==='left'||id==='right'||id.startsWith('air'));
  const edge=round?oval(0,0,w/2,h/2,64):roundRect(0,0,w,h,Math.min(radius,w*.44,h*.44),6);
  const coords=[[0,0],...edge],idx=[];
  for(let i=0;i<edge.length;i++)idx.push(0,i+1,(i+1)%edge.length+1);
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(coords.flatMap(([x,y])=>[-x,y,0]),3));
  geom.setAttribute('uv',new T.Float32BufferAttribute(coords.flatMap(([x,y])=>[
    (u+du*.5+(du-2*clip)*x/w)/1024,1-(v+dv*(.5-y/h))/512]),2));
  geom.setIndex(idx);geom.computeVertexNormals();
  const o=mesh(g,geom,m.instruments,center);
  o.name='cabin-print-'+id;
  o.rotation.set(tilt,turn,0,'YXZ');
  return o;
}

export function dial(g,m,center,r,second=false,analog=true){
  const face=toward(center);
  if(analog)turned(g,m.alloy,'cabin-gauge-rim',face,0,0,
    [[r+.006,-.010],[r+.005,.001],[r+.003,.004],[r+.0001,.003],[r,-.002]],{n:64});
  return glassFace(g,m,second?'right':'left',center,r*2,r*2);
}

export function switchBank(g,m,center,width,n,highlight=-1){
  const dx=width/n;
  box(g,m.black,center,[width+.005,.035,.019],.005);
  for(let i=0;i<n;i++){
    const x=center[0]+(i-(n-1)*.5)*dx,y=center[1],z=center[2];
    const mark=highlight===i?m.red:m.lamp;
    const cap=box(g,m.trim,[x,y,z-.010],[dx-.002,.030,.018],.003);
    cap.rotation.x=.15;
    box(g,mark,[x,y+.006,z-.019],[.008,.0019,.002],.0006);
    if(i===highlight)line(g,mark,[[x-.004,y-.005,z-.020],[x,y+.003,z-.020],
      [x+.004,y-.005,z-.020],[x-.004,y-.005,z-.020]],.00076);
    else box(g,m.alloy,[x,y-.010,z-.020],[dx*.69,.003,.002]);
  }
}

export function rotary(g,m,center,r=.021){
  const at=toward(center);
  relief(g,m.black,'cabin-switch-pedestal',at,oval(0,0,r*1.21,r*1.21,32),-.006,.003);
  turned(g,m.alloy,'cabin-outer-dial',at,0,0,[[r,.001],[r,.016],[r*.95,.0175],[r*.84,.0175],[r*.82,.016]],{n:32});
  for(let j=0;j<28;j++){
    const a=j*Math.PI/14,u=Math.cos(a)*r,v=Math.sin(a)*r;
    line(g,m.trim,[at(u,v,.003),at(u,v,.014)],r*.026);
  }
  relief(g,m.trim,'cabin-hvac-knob',at,oval(0,0,r*.84,r*.84,32),.014,.017);
  line(g,m.lamp,[at(0,r*.47,.017),at(0,r*.78,.017)],.00083);
}

export function turbine(g,m,center,r){
  const face=toward(center);
  relief(g,m.black,'cabin-turbine-well',face,oval(0,0,r,r,40),-.019,-.004);
  turned(g,m.alloy,'cabin-vent-rim',face,0,0,[[r,-.016],[r,.001],[r*.96,.004],[r*.90,.005],[r*.85,.002],[r*.82,-.005]]);
  turned(g,m.lamp,'cabin-vent-light',face,0,0,[[r*.85,-.005],[r*.85,.001],[r*.83,.001],[r*.83,-.004]]);
  for(let k=0;k<14;k++){
    const a=k*Math.PI/7,u=Math.cos(a)*r*.51,v=Math.sin(a)*r*.51;
    const o=box(g,m.trim,face(u,v,.001),[.70*r,.085*r,.27*r]);
    o.rotation.set(.5,0,-a,'ZXY');
  }
  relief(g,m.alloy,'cabin-vent-centre',face,roundRect(0,0,r*.8,r*.44,r*.19),0,.010);
  relief(g,m.piano,'cabin-vent-toggle',face,roundRect(0,0,r*.68,r*.34,r*.15),.009,.011);
}

export function register(g,m,center,w,h,vertical=false){
  const face=toward(center),r=Math.min(w,h)*.135;
  const frame=roundRect(0,0,w,h,r);
  relief(g,m.alloy,'cabin-vent-frame',face,frame,-.019,.003,.068);
  relief(g,m.black,'cabin-air-cone',face,roundRect(0,0,w-.007,h-.007,r*.84),.002,.004,.025);
  const run=vertical?w:h,count=Math.max(3,Math.floor(run/.013));
  for(let j=0;j<count;j++){
    const d=run*((j+.5)/count-.5)*.88;
    box(g,m.trim,face(vertical?d:0,vertical?0:d,.007),
      vertical?[.0034,h-.012,.010]:[w-.013,.0032,.010],.0013);
  }
  box(g,m.alloy,face(0,0,.015),vertical?[.010,h*.34,.007]:[w*.26,.009,.007],.003);
}
