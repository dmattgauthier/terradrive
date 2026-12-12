// The 20-inch electric and 22-inch portal wheels have different centres,
// pitch circles, spoke patterns and lathe profiles.
import {wheelPolar,wheelArm,wheelHub} from './alloy-faces.mjs';
import {turned} from './formed-trim.mjs';
import {mercedesStar} from './mercedes-stars.mjs';

export function gClassWheel(g,dark,silver,side,w,r,portal){
  const black=dark.clone();black.color.setHex(0x090e11);black.roughness=.36;
  const m={black,silver,base:dark};
  const hub=wheelHub(g,m,side,w,r,portal?8:5,portal?.1651:.130,
    portal?0:.25,portal?.145:.155,portal?.387:.330);
  mercedesStar(g,silver,null,(u,v,d)=>hub(u,v,d*.45+.001),.032,'gclass-hub-star');
  const count=portal?8:10;
  for(let i=0;i<count;i++){
    const angle=(i+(portal?.5:0))*2*Math.PI/count;
    const map=wheelPolar(side,w,r,angle);
    const cast=(material,name,stations,web,cut)=>wheelArm(g,material,name,map,stations,web,cut);
    if(!portal){
      // Each broad foot narrows into a straight rail with two raised
      // shoulders around a shallow black centre flute.
      cast(dark,'gclass-ten-spoke',[
        [.305,-.091,.091,.398],[.378,-.105,.105,.448],[.457,-.098,.098,.464],
        [.542,-.076,.076,.471],[.676,-.073,.073,.470],[.893,-.081,.081,.456],
        [.944,-.092,.092,.459],[.971,-.096,.096,.449]
      ],.118,.019);
      for(const s of [-1,1]){
        const land=[[.328,.065,.413],[.383,.083,.459],[.457,.078,.475],[.542,.056,.484],
          [.676,.052,.483],[.893,.061,.468],[.950,.066,.464]];
        cast(dark,'g580-raised-spoke-ridge',land.map(([rad,t,d])=>[rad,s*t-.014,s*t+.014,d]),.034,.007);
      }
      const returnArm=wheelPolar(side,w,r,angle+Math.PI/count);
      wheelArm(g,black,'g580-aero-pocket',returnArm,[
        [.288,-.064,.064,.361],[.350,-.086,.086,.381],[.429,-.070,.070,.406],
        [.483,-.029,.029,.409],[.509,-.014,.014,.402]
      ],.066,.013);
    }else{
      // Eight Y's with a black forging behind each machined land.
      const stem=[[.342,-.062,.062,.394],[.406,-.070,.070,.412],[.511,-.071,.071,.437],
        [.580,-.079,.079,.459],[.626,-.080,.080,.462]];
      cast(dark,'g63-portal-stem',stem,.119,.015);
      cast(silver,'g63-stem-land',[[.383,-.027,.027,.412],[.460,-.029,.029,.428],
        [.508,-.031,.031,.440],[.571,-.036,.036,.462],[.610,-.042,.042,.465]],.018,.006);
      for(const s of [-1,1]){
        const fork=[[.566,.022,.458],[.617,.044,.463],[.730,.100,.480],
          [.884,.172,.473],[.947,.201,.461]];
        cast(dark,'g63-portal-fork',fork.map(([a,b,d])=>[a,b*s-.054,b*s+.054,d]),.104,.011);
        cast(silver,'g63-polished-fork',fork.map(([a,b,d])=>[a,b*s-.021,b*s+.021,d+.003]),.026,.005);
      }
    }
  }
  const face=wheelPolar(side,w,r,0);
  turned(g,portal?silver:dark,'gclass-rolled-lip',face,0,0,[
    [.988,.445],[.987,.456],[.979,.464],[.966,.467],[.956,.463],[.950,.454]
  ],{n:96});
}
