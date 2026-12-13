// Orthogonal projection into a vertical plane normal to the forward
// axis. Coordinates are metres on the same rest plane as the body
// recipe. Each sample contributes once even behind the cab or another
// wheel. Glass blocks the flow, empty spans through the frame do not.
import {Matrix4} from '../../TerraDrive-v1.13/dist/vendor/three.module.js';

export class FrontalGrid {
  constructor(width,height,density){
    if(!(width>0&&width<12&&height>0&&height<12&&Number.isInteger(density)&&density>=50&&density<=1024))
      throw Error('Invalid projection dimensions');
    this.scale=density;
    this.width=2*Math.ceil(width*density/2);
    this.height=Math.ceil(height*density);
    this.mask=new Uint8Array(this.width*this.height);
    this.xy=new Float64Array(256);
  }
  area(){
    let count=0;
    for(const v of this.mask)count+=v;
    return count/(this.scale*this.scale);
  }
  // Split the triangle into two trapezoids at the middle vertex.
  // Half-open boundaries give each shared edge to exactly one face.
  fill(i,j,k){
    const a=this.xy;
    if(a[i+1]>a[j+1]){const t=i;i=j;j=t;}
    if(a[j+1]>a[k+1]){const t=j;j=k;k=t;}
    if(a[i+1]>a[j+1]){const t=i;i=j;j=t;}
    const x0=a[i],x1=a[j],x2=a[k],y0=a[i+1],y1=a[j+1],y2=a[k+1];
    const start=Math.max(0,Math.ceil(y0)),end=Math.ceil(y2);
    if(start>=end||y2-y0<1e-10)return;
    const from0=(x2-x0)/(y2-y0);
    const low=y1>y0?(x1-x0)/(y1-y0):0,high=y2>y1?(x2-x1)/(y2-y1):0;
    for(let y=start;y<end;y++){
      const x=x0+(y-y0)*from0;
      const b=y<y1?x0+(y-y0)*low:x1+(y-y1)*high;
      const l=Math.ceil(Math.min(x,b)),r=Math.ceil(Math.max(x,b));
      if(r>l)this.mask.fill(1,y*this.width+l,y*this.width+r);
    }
  }
  draw(root,x,y,scaleX=1){
    root.updateWorldMatrix(true,true);
    const d=this.scale,deltaX=this.width*.5+x*d-.5,deltaY=y*d-.5;
    const mat=new Matrix4(),instance=new Matrix4();
    root.traverseVisible(o=>{
      if(!o.isMesh)return;
      const g=o.geometry,p=g.getAttribute('position'),index=g.index?.array;
      if(!p||!p.count)return;
      if(this.xy.length<2*p.count)this.xy=new Float64Array(2*p.count);
      const a=this.xy;
      const count=o.isInstancedMesh?o.count:1;
      for(let n=0;n<count;n++){
        mat.copy(o.matrixWorld);
        if(o.isInstancedMesh){o.getMatrixAt(n,instance);mat.multiply(instance);}
        const e=mat.elements;
        for(let i=0;i<p.count;i++){
          const u=p.getX(i),v=p.getY(i),w=p.getZ(i);
          const column=deltaX+scaleX*d*(u*e[0]+v*e[4]+w*e[8]+e[12]);
          const row=deltaY+d*(u*e[1]+v*e[5]+w*e[9]+e[13]);
          if(!(column>=0&&column<this.width-1&&row>-.25*d&&row<this.height-1))
            throw Error('Out-of-bounds projected surface '+o.name+' '+column+' '+row);
          a[2*i]=column;a[2*i+1]=row;
        }
        if(index){
          for(let i=0;i<index.length;i+=3)this.fill(2*index[i],2*index[i+1],2*index[i+2]);
        }else{
          for(let i=0;i<p.count;i+=3)this.fill(2*i,2*i+2,2*i+4);
        }
      }
    });
  }
}

export function measureFrontal(spec,view,parts,density=400){
  const grid=new FrontalGrid(spec.width+1.8,spec.height+1.4,density);
  grid.draw(view.root,0,spec.cgHeight);
  const shell=grid.area();
  const front=spec.trackFront??spec.track,rear=spec.trackRear??spec.track;
  const axle=(track,tire,rim,wide)=>{
    for(const hand of [1,-1]){
      grid.draw(tire,hand*track/2,spec.tireRadius,hand*wide);
      grid.draw(rim,hand*track/2,spec.tireRadius,hand);
    }
  };
  axle(front,parts.tire,parts.rim,1);
  const width=parts.rearTire?1:(spec.rearTireWidth??spec.tireWidth)/spec.tireWidth;
  if(rear!==front||width!==1||parts.rearTire||parts.rearRim){
    axle(rear,parts.rearTire||parts.tire,parts.rearRim||parts.rim,width);
  }
  const area=grid.area();
  const scale=area/(spec.width*spec.height);
  const wheels=area-shell;
  if(!(scale>.38&&scale<1.12&&wheels>.012&&shell>1.0))
    throw Error('Invalid stock projection '+JSON.stringify({id:spec.id,shell,wheels,area,scale}));
  return {area,shell,wheels,scale};
}
