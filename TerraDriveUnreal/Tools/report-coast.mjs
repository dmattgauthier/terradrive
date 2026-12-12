// Independent integration of EPA target force over each actual speed band,
// using the two moments of the distance-weighted velocity read from the log.
// The experiment measures lost vehicle, wheel and potential energy per metre.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const references=[
  [1,'Bronco 2.7',48.13,.2982,.04577],
  [2,'Civic Sport',31.43,-.1444,.01920],
  [4,'Hummer EV SUV',54.26,.3984,.04629],
  [5,'Urus Performante',65.05,.1686,.03167],
  [7,'G 580',49.46,.2532,.03917],
  [8,'G 63 4×4²',66.32,.7234,.06600]
];

function estimate(trials){
  assert.equal(trials.length,36);
  const mean=rows=>rows.reduce((sum,v)=>sum+v,0)/rows.length;
  const results=[];
  for(const [id,name,a,b,c] of references)for(const speed of [30,45,60]){
    const rows=trials.filter(t=>t.vehicle===id&&t.band===speed).sort((u,v)=>u.dir-v.dir);
    assert.deepEqual(rows.map(t=>t.dir),[-1,1]);
    const bands=rows.map(t=>{
      assert.ok([t.loadN,t.translation,t.rotation,t.grade,t.mph,t.mph2].every(Number.isFinite));
      assert.ok(Math.abs(t.loadN-t.translation-t.rotation-t.grade)<.003);
      return {loadN:t.loadN,gradeN:t.grade,mph:t.mph,
        referenceN:4.448221615*(a+b*t.mph+c*t.mph2)};
    });
    const reference=mean(bands.map(x=>x.referenceN));
    const measured=mean(bands.map(x=>x.loadN));
    results.push({id,name,speed,mph:mean(bands.map(x=>x.mph)),reference,measured,
      spread:Math.abs(bands[1].loadN-bands[0].loadN),percent:100*(measured-reference)/reference});
  }
  return {results,absolutePercent:mean(results.map(v=>Math.abs(v.percent))),
    peakPercent:Math.max(...results.map(v=>Math.abs(v.percent)))};
}

function table({results,absolutePercent,peakPercent}){
  return [
    '| Vehicle | Band (mph) | Mean mph | Target (N) | Measured (N) | Difference (%) | Direction gap (N) |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...results.map(r=>'| '+[r.name,r.speed,r.mph.toFixed(2),r.reference.toFixed(1),r.measured.toFixed(1),
      r.percent.toFixed(2),r.spread.toFixed(1)].join(' | ')+' |'),
    '',
    'Absolute differences across 18 vehicle and speed pairs averaged '+absolutePercent.toFixed(2)+
      '%. The largest was '+peakPercent.toFixed(2)+'%.'
  ].join('\n');
}

const [folder]=process.argv.slice(2);
assert.ok(folder,'Supply the output directory for one Coast run');
const read=name=>JSON.parse(fs.readFileSync(path.join(folder,name),'utf8').replace(/^\uFEFF/,''));
const receipt=read('receipt.json');
assert.ok(receipt.pass&&receipt.mode==='Coast'&&receipt.checks===108);
assert.ok(receipt.build?.revision&&receipt.executableSHA256===receipt.build.executableSHA256);
const result=estimate(read('trials.json'));
console.log('Coasting on '+receipt.build.revision+' at '+receipt.simulationClock+
  ' with executable SHA-256 '+receipt.executableSHA256+'.\n');
console.log(table(result));
