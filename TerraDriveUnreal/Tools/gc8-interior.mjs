import {T,surface,box,line,lerp,station,rod,ring,finishMaterial} from './reference-vehicle-kit.mjs';
import {oval,relief,turned,roundRect,loft} from './formed-trim.mjs';

const curve=points=>y=>station(points,y,1);
const width=curve([[.461,.195],[.551,.239],[.714,.222],[.805,.239],[.926,.263],
  [.972,.249],[1.025,.182],[1.145,.132],[1.182,.111],[1.192,.069]]);
const crown=curve([[.461,.051],[.585,.139],[.740,.099],[.922,.119],[.977,.085],
  [1.035,.017],[1.133,.010],[1.192,0]]);

// The upper cushions join around an arched through-hole. Draw the front,
// lining and reverse over the same boundaries. No black decal across the gap.
export function stiBuckets(g,m,script){
  const edging=finishMaterial('#222227','alcantara',.84);
  for(const x of [-.354,.354]){
    const base=(u,y,d=0)=>{
      const contour=Math.min(1,Math.abs(u)/width(y));
      const wrap=T.MathUtils.smoothstep(contour,.47,.87)-.39*T.MathUtils.smoothstep(contour,.90,1.0);
      return [x+u,y,-.232-.205*(y-.502)+wrap*crown(y)-d];
    };
    const slot=(u,t)=>{
      const s=2*u-1;
      return [s*.114,1.020+.023*(1-s*s)+(.010+.053*Math.sqrt(Math.max(0,1-s*s)))*t];
    };
    const outer=(u,t)=>{
      const s=2*u-1;
      const y=lerp(.461,1.192,t);
      return [s*width(y),y];
    };
    const face=(a,b,d,invert)=>{
      const back=d>.01;
      return surface(g,m.interior,22,back?11:22,(u,v)=>{
        const p=a(u),q=b(u);
        return base(lerp(p[0],q[0],v),lerp(p[1],q[1],v),d);
      },invert).name='22b-seat-shell';
    };
    for(const d of [0,.093]){
      surface(g,m.interior,30,19,(u,v)=>base(...outer(u,.671*v),d),d>0).name='22b-lower-bucket';
      face(u=>outer(u,.671),u=>slot(u,0),d,d>0);
      face(u=>slot(u,1),u=>outer(u,.937),d,d>0);
      surface(g,m.interior,18,6,(u,v)=>base(...outer(u,lerp(.937,1,v)),d),d>0).name='22b-headrest';
      for(const side of [-1,1]){
        const edge=(p,q,t)=>p.map((n,i)=>lerp(n,q[i],t));
        const bottom=outer((side+1)*.5,.671),top=outer((side+1)*.5,.937);
        const cheek=(u,v)=>{
          const a=v<.375?edge(bottom,slot((side+1)*.5,0),v/.375):
            v<.625?slot((side+1)*.5,(v-.375)/.25):
              edge(slot((side+1)*.5,1),top,(v-.625)/.375);
          const b=outer((side+1)*.5,lerp(.671,.937,v));
          return base(...edge(a,b,u),d);
        };
        surface(g,m.interior,7,16,cheek,(side<0)!==(d>0)).name='22b-bucket-shoulder';
      }
    }
    const path=[...Array.from({length:25},(_,i)=>slot(i/24,0)),
      ...Array.from({length:25},(_,i)=>slot(1-i/24,1))];
    loft(g,m.black,'22b-harness-opening',[0,.093].map(d=>path.map(p=>base(...p,d))));
    const rim=[...Array.from({length:38},(_,i)=>outer(1,i/37)),
      ...Array.from({length:38},(_,i)=>outer(0,1-i/37))];
    loft(g,m.interior,'22b-seat-backing',[0,.093].map(d=>rim.map(p=>base(...p,d))),true);
    for(const [a,b] of [[.546,.823],[.907,1.012]]){
      surface(g,m.upholstery,14,14,(u,v)=>{
        const s=2*u-1,y=lerp(a,b,v)+.022*(1-s*s);
        return base(.114*s,y,-.007);
      }).name='22b-suede-insert';
    }
    script(g,m.thread,(a,b,d)=>base(a,.885+b,-.006-d),.063,.023,'22b-seat-embroidery');
    for(const s of [-1,1]){
      line(g,edging,Array.from({length:22},(_,i)=>base(s*.118,.55+i*.022,-.004)),.0022);
    }
    surface(g,m.interior,24,12,(u,v)=>{
      const t=u*2-1;
      return [x+t*.237,.488+.024*v+.078*Math.max(0,1-((Math.abs(t)-.81)/.26)**2),lerp(-.309,.066,v)];
    }).name='22b-seat-bolsters';
    box(g,m.interior,[x,.443,-.122],[.476,.112,.379]);
    surface(g,m.upholstery,12,12,(u,v)=>[x+(u-.5)*.258,.501+.026*v,lerp(-.264,.066,v)])
      .name='22b-blue-seat-base';
  }
}

export function stiDashboard(g,m,driver,script){
  const rearward=(u,v,d)=>[driver-u,.894+v,.333-.223*v-d];
  for(const a of [0,Math.PI,-Math.PI/2]){
    const fore=(u,v,d)=>rearward(u*Math.cos(a)-v*Math.sin(a),u*Math.sin(a)+v*Math.cos(a),d-.014);
    relief(g,m.interior,'22b-nardi-spoke',fore,roundRect(.096,0,.126,.045,.013),-.014,.008,.123);
  }
  turned(g,m.satinMetal,'22b-nardi-bezel',rearward,0,0,[[.039,-.007],[.037,.006],[.034,.008],[.028,.008],[.024,.004]]);
  relief(g,m.black,'22b-nardi-horn',rearward,oval(0,0,.029),0,.009,.081);
  script(g,m.thread,(u,v,d)=>rearward(u,v,d+.009),.034,.012,'22b-horn-embroidery');
  const dash=(u,v,d)=>[-u,v,.426-d];
  for(const x of [-.610,-.066,.066,.610]){
    const y=Math.abs(x)>.3?.829:.845;
    relief(g,m.black,'22b-dash-vent',dash,roundRect(x,y,.108,.067,.013),-.020,.004,.142);
    for(let i=-2;i<=2;i++){
      rod(g,m.dark,dash(x-.041,y+i*.010,.004),dash(x+.041,y+i*.010,.004),.0029,6);
    }
  }
  // Blue door cards, leather armrests and a recessed handle insert.
  for(const side of [-1,1]){
    const inner=(u,v,d)=>[side*(.737-d),v,side*u];
    relief(g,m.interior,'22b-inner-door',inner,roundRect(0,.624,.968,.477,.072),-.013,.019,.091);
    relief(g,m.upholstery,'22b-suede-door-insert',inner,roundRect(-side*.026,.763,.802,.149,.059),.016,.042,.133);
    relief(g,m.glossBlack,'22b-inside-release',inner,roundRect(side*.238,.763,.133,.059,.021),.039,.048,.069);
    relief(g,m.dark,'22b-armrest',inner,roundRect(0,.624,.613,.067,.024),.011,.101,.104);
    const anchor=[side*.620,1.223,-.497];
    rod(g,m.black,[side*.636,1.223,-.497],anchor,.022,12).name='22b-belt-anchor';
    surface(g,m.black,3,14,(u,v)=>[
      side*(lerp(.672,.620,v)-.010*Math.sin(Math.PI*v)),lerp(.459,1.223,v),
      -.497+.042*(u-.5)
    ],side>0).name='22b-shoulder-belt';
  }
  rod(g,m.dark,[-.095,.565,.144],[-.113,.768,-.117],.015,10);
  rod(g,m.black,[-.113,.737,-.085],[-.117,.795,-.157],.024,12);
  ring(g,m.glossBlack,[0,.690,.211],.073,.009,'y');
}
