// Validate the actual exported slots and, after import, the readback from
// locally acquired material instances. Run --source-only between the two.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=path=>JSON.parse(fs.readFileSync(new URL('../'+path,import.meta.url),'utf8'));
const data=read('SourceAssets/import.json');
const expected={
  jeep:'solid',bronco:'metallic',sedan:'solid',van:'utility',hummer:'solid',urus:'pearl',
  earthcruiser:'utility',g580:'solid',g63:'satin',g63six:'metallic',monster:'solid',subaru22b:'pearl'
};
const imported=!process.argv.includes('--source-only');
const bound=new Map(imported?read('Saved/automotive-bindings.json').bindings.map(r=>[r.slot,r]):[]);
const table=new Map(data.materials.map(m=>[m.id,m]));
const stats={bodies:0,coated:0,brakes:0,instruments:0,panes:0,weather:0,carbon:0,instances:0,imported};
for(const v of data.vehicles){
  const name=v.asset+'_body',slots=data.assets.find(a=>a.name===name).slots;
  const c=v.cockpit;
  const handwheel=data.assets.find(a=>a.name===v.asset+'_steering');
  assert.ok(handwheel?.slots.length>=3,name+' complete handwheel');
  assert.ok(slots.includes(c.material)&&!v.weatherSlots.includes(c.material),name+' independent live cluster');
  const ink=table.get(c.material);
  assert.equal(ink.role,'instruments');
  assert.ok(ink.diffuse.startsWith('vehicle/Cabin_'+v.bodyStyle+'_'));
  const png=fs.readFileSync(new URL('../SourceAssets/'+ink.diffuse,import.meta.url));
  assert.equal(png.readUInt32BE(16),2048,name+' atlas width');
  assert.equal(png.readUInt32BE(20),1024,name+' atlas height');
  assert.ok(c.gauges.length===2&&c.gauges.every(d=>d.maximum>d.step&&d.step>0));
  assert.ok(c.gauges.some(d=>d.unit===(['subaru22b','g63six'].includes(v.bodyStyle)?'KM/H':'MPH')));
  assert.ok(c.gauges.some(d=>d.unit===(['hummer','g580'].includes(v.bodyStyle)?'POWER':'RPM')));
  const views=c.mirrors;
  assert.equal(views.length,v.bodyStyle==='monster'?0:v.bodyStyle==='earthcruiser'?2:3,name+' mirrors');
  const mirrorMaterials=views.flatMap(view=>view.slots);
  assert.equal(mirrorMaterials.length,new Set(mirrorMaterials).size,name+' individual panes');
  for(const view of views){
    const truck=view.side&&['earthcruiser','van'].includes(v.bodyStyle);
    assert.equal(view.slots.length,truck?2:1,name+' dual radius glass');
    for(const id of view.slots){
      assert.ok(slots.includes(id)&&table.get(id).role==='mirror'&&!v.weatherSlots.includes(id));
      stats.panes++;
    }
  }
  assert.equal(slots.filter(id=>table.get(id).role==='mirror').length,mirrorMaterials.length);
  stats.instruments++;
  const main=slots.filter(id=>table.get(id).bodyCoat);
  assert.equal(main.length,1,name+' needs one primary body coating');
  assert.equal(table.get(main[0]).bodyCoat,expected[v.bodyStyle],name);
  assert.equal(new Set(v.weatherSlots).size,v.weatherSlots.length,name);
  assert.ok(v.weatherSlots.includes(main[0]),name+' primary coating receives deposits');
  for(const id of v.weatherSlots){
    const r=table.get(id);
    assert.ok(slots.includes(id)&&r.opacity===1&&!['brake','reverse','glass','lens'].includes(r.role),name+' deposit slot '+id);
    stats.weather++;
  }
  for(const role of ['brake','reverse']){
    assert.ok(v.lamps.some(l=>l.role===role&&slots.includes(l.material)&&table.get(l.material).role===role),name+' '+role);
  }
  stats.brakes++;
  if(v.bodyStyle==='earthcruiser')assert.ok(slots.some(id=>table.get(id).automotive==='canvas'));
  if(v.bodyStyle==='g63six')for(const hand of ['_rim','_rim_right']){
    const parts=data.assets.find(a=>a.name===v.asset+hand).slots.map(id=>table.get(id));
    assert.ok(parts.some(r=>r.automotive==='satinMetal')&&parts.some(r=>r.automotive==='wheel'));
    assert.ok(parts.every(r=>r.automotiveOwner!=='urus'));
  }
  stats.bodies++;
}
assert.equal(stats.bodies,Object.keys(expected).length);
for(const m of data.materials.filter(m=>m.automotive)){
  if(m.bodyCoat){
    assert.equal(m.automotive,'paint');
    if(['pearl','metallic','satin'].includes(m.bodyCoat))stats.coated++;
  }
  if(!imported)continue;
  const record=bound.get(m.id);
  assert.ok(record&&record.role===m.automotive,'missing '+m.id);
  const {role,coat,switches,scalarReadback:s}=record;
  assert.equal(coat,m.bodyCoat??'',m.id);
  if(['paint','wheel'].includes(role)){
    assert.equal(switches.UsePearl,coat==='pearl',m.id);
    assert.equal(switches.UseFlakes,['pearl','metallic','satin'].includes(coat),m.id);
    assert.ok(switches.UseOrangePeel&&s.OrangePeelIntensity>0,m.id);
    assert.ok(s.MinRoughness>0&&s.MinRoughness<s.MaxRoughness&&s.MaxRoughness<.55,m.id);
    if(coat==='satin')assert.ok(s.MinRoughness>.2);
    if(switches.UseFlakes)assert.ok(s.FlakeDensity>=.10&&s.FlakeDensity<=.25);
    if(switches.UsePearl){
      const [r,g,b]=record.boundLinearColor;
      const yellow=record.owner==='urus';
      assert.ok(yellow?r>.8&&g>.54&&b<.012:b>.22&&b>2*g&&g>5*r,m.id+' base coat');
      assert.ok(s.PearlIntensity>.01&&s.PearlIntensity<=(yellow?.025:.04)&&
        s.PearlGradient<.14&&s.BinderOpacity>.40,m.id+' subtle pearl reflection');
    }
  }
  if(role==='carbon'){
    assert.ok(s['Normal Intensity']>=.4&&s['Clear Coat Amount']>.7&&switches['Use Clear Coat']);
    assert.ok(s['UV Tile U']>0&&s['UV Tile U']===s['UV Tile V']);
    stats.carbon++;
  }
  if(role==='canvas')assert.match(record.parent,/Interior\/Textile\//);
  stats.instances++;
}
assert.equal(stats.coated,5);
assert.equal(stats.panes,36);
if(imported)assert.ok(stats.carbon>=1&&stats.instances===bound.size);
console.log(JSON.stringify(stats));
