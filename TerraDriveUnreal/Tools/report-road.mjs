// The published numbers are context only. They never enter the simulation.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

// See docs/stock-road.md for the corresponding test articles and equipment.
// Times have the older 3 mph start on Wrangler, Sprinter and 22B. Otherwise
// quote both elapsed time from rest and time beyond 1 ft of rollout.
const cars=[
  ['Wrangler Rubicon','three'],['Bronco Badlands'],['Civic Sport'],['Sprinter Crew','three'],
  ['Hummer 3X'],['Urus Performante'],['EXP98'],['G 580'],['G 63 4×4²'],
  ['G 63 6×6','three'],['Grave Digger'],['Impreza 22B','three']
];

function paired(values,read){
  const both=values.map(read);
  if(!both.every(x=>Number.isFinite(x)&&x>=0))return null;
  return {mean:(both[0]+both[1])*.5,spread:Math.abs(both[1]-both[0])};
}
function summary(runs){
  const by=(key,i)=>{
    const pair=runs[key].filter(t=>t.vehicle===i).sort((a,b)=>a.dir-b.dir);
    assert.deepEqual(pair.map(t=>t.dir),[-1,1],key+' both directions for '+i);
    return pair;
  };
  return cars.map(([name,roll='foot'],i)=>{
    const strip=by('Strip',i),road=by('Road',i),circle=by('Circle',i);
    const street=by('Street',i);
    const elapsed=key=>paired(strip,t=>t[roll]>=0?t[key]-t[roll]:null);
    return {name,roll,
      rest:paired(strip,t=>t.t60),rolling:paired(street,t=>t.t60),sixty:elapsed('t60'),
      hundred:paired(strip,t=>t.t100k),
      quarter:elapsed('quarter'),trap:paired(strip,t=>t.trap),
      brakeMetric:paired(strip,t=>t.stop100km),brake70:paired(strip,t=>t.stop70m/.3048),brake60:paired(strip,t=>t.stop60m/.3048),
      road60:paired(road,t=>t.t60),roadBrake:paired(road,t=>t.stop60m/.3048),
      peakG:paired(circle,t=>t.peakG)};
  });
}

function format(rows,stat='mean'){
  const fmt=(v,digits=2)=>v?v[stat].toFixed(digits):'—';
  const header='| Vehicle | Rest to 60 mph (s) | 60 mph after rollout (s) | Rolling 5–60 (s) | Rest to 100 km/h (s) | ¼ mi after rollout (s) | Trap (mph) | 70–0 (ft) | 100–0 km/h (m) | 60–0 (ft) | Circle (g) | Park 0–60 (s) | Park 60–0 (ft) |';
  const out=[header,'| --- |'+ ' ---: |'.repeat(12)];
  for(const r of rows)out.push('| '+[r.name,fmt(r.rest),fmt(r.sixty),fmt(r.rolling),fmt(r.hundred),fmt(r.quarter),fmt(r.trap,1),
    fmt(r.brake70,1),fmt(r.brakeMetric,1),fmt(r.brake60,1),fmt(r.peakG,3),fmt(r.road60),fmt(r.roadBrake,1)].join(' | ')+' |');
  return out.join('\n');
}

const read=(folder,name)=>JSON.parse(fs.readFileSync(path.join(folder,name),'utf8').replace(/^\uFEFF/,''));
const directories=process.argv.slice(2);
assert.ok(directories.length===4,'Supply Road, Strip, Street and Circle output directories at the same rate from one build');
const trials={};
let build,clock;
for(const folder of directories){
  const receipt=read(folder,'receipt.json');
  assert.ok(receipt.pass&&receipt.build?.revision&&receipt.build.executableSHA256===receipt.executableSHA256,folder);
  assert.ok(!trials[receipt.mode]&&['Road','Strip','Street','Circle'].includes(receipt.mode),receipt.mode);
  build??=receipt.build;
  clock??=receipt.simulationClock;
  assert.deepEqual(receipt.build,build,'do not mix executables or imports');
  assert.equal(receipt.simulationClock,clock,'do not mix simulation rates');
  const rows=read(folder,'trials.json');
  assert.equal(rows.length,24);
  trials[receipt.mode]=rows;
}
const rows=summary(trials);
console.log('Vehicle pairs at '+clock+' on '+build.revision+' with executable SHA-256 '+build.executableSHA256+'.');
console.log('Rollout uses 3 mph for the Wrangler, Sprinter, 6×6 and 22B. The rest use 1 ft.');
console.log('A dash means at least one direction did not bracket the measurement.');
console.log('\n## Mean of both directions\n\n'+format(rows));
console.log('\n## Absolute difference between directions\n\n'+format(rows,'spread'));
