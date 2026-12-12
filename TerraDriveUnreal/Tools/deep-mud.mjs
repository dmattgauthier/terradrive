import * as T from '../../TerraDrive-v1.13/dist/vendor/three.module.js';
export const DEEP_MUD=Object.freeze({center:[-107,-51],radii:[34,20],waterLevel:3.265,maxSinkM:.60});
export function deepMudWeight(x,y){
 const dx=(x-DEEP_MUD.center[0])/DEEP_MUD.radii[0],dy=(y-DEEP_MUD.center[1])/DEEP_MUD.radii[1];
 const radius=Math.hypot(dx,dy)+.045*Math.sin(x*.37+y*.21)*Math.sin(y*.43-x*.16);
 return 1-T.MathUtils.smoothstep(radius,.62,1.12);
}
export function deepMudHeight(x,y,height){
 const w=deepMudWeight(x,y);
 // A shallow basin over a finite firm substrate, with an irregular soft shore.
 return T.MathUtils.lerp(height,DEEP_MUD.waterLevel-.10-.14*(.5+.5*Math.sin(x*.19+y*.13)),w);
}
export function adventureRoutes(terrain){
 const gate=(x,y,z)=>[x*100,y*100,(z??terrain.heightAt(-y,x))*100];
 return [
  {name:'Blackwater bog crossing',hint:'Deep wet mud: use momentum without excessive wheelspin. Air down, fit mud tires and use low range. The firmer outside line offers a bypass.',zone:3,yaw:0,spawn:gate(-150,-51),gateWidth:10,gates:[gate(-137,-51),gate(-118,-51),gate(-97,-51),gate(-72,-51)]},
  {name:'Summit rhythm jumps',hint:'Three progressive take-offs and real gaps. Approach straight; manage speed between the landings.',zone:6,yaw:0,spawn:gate(-163,202,4.6),gateWidth:7,gates:[gate(-118,202,6.2),gate(-91,202,4.6),gate(-58,202,6.7),gate(-26,202,4.6),gate(5,202,7.1),gate(45,202,4.6)]},
  {name:'Summit cross-axle staircase',hint:'Offset steps load opposite wheels. Crawl in low range, try rear lock, then add front lock if a tire lifts.',zone:6,yaw:0,spawn:gate(-44,170,4.6),gateWidth:5,gates:[gate(-25,170,4.9),gate(-4,170,5.05),gate(18,170,5.15),gate(43,170,4.6)]},
  {name:'Summit banked hairpin',hint:'Follow the raised bank through the turn. Look ahead, use a smooth steering arc and avoid the outside edge.',zone:6,yaw:0,spawn:gate(112,202,4.6),gateWidth:7,gates:[gate(135,202,4.72),gate(156,195,4.72),gate(161,184,4.72),gate(151,171,4.72),gate(131,166,4.6)]}
 ];
}
