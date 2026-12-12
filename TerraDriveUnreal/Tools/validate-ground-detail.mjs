// Exercise the scalar masks from both the standalone and unified ground
// material source. Supply the noise samples and footprint as independent
// inputs. GPU filtering, lighting and scan bindings need the packaged game.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const shader = fs.readFileSync(new URL('./terrain-surface.hlsl', import.meta.url), 'utf8');
function scalarMask(defaults, names, source=shader) {
  const lines = names.map(name => {
    const matches = source.split('\n').filter(line => line.trim().startsWith('float ' + name + '='));
    assert.equal(matches.length, 1, 'single scalar assignment for ' + name);
    return matches[0].replace('float ', 'const ');
  });
  const evaluate = new Function('{' + Object.keys(defaults) + '}', `
    const max = Math.max, lerp = (a, b, x) => a + x * (b - a), saturate = x => Math.min(1, max(0,x));
    function smoothstep(a, b, x) {
      const t = Math.min(1, max(0, (x - a) / (b - a)));
      return t*t*(3 - 2*t);
    }
    ${lines.join('\n')}
    return {${names}};
  `);
  return inputs => evaluate({...defaults, ...inputs});
}
const clay = scalarMask({
  pixelFootprint: .004, clay: .5, n: {z: 1}, Wetness: .8, grassCover: 0,
  film: 0, packed: 1, excavation: .05, bank: 0, churn: 0
}, ['floorWear', 'looseBank', 'clayDetail', 'clod', 'rutCut', 'supply', 'drainage', 'glaze', 'exposed']);
const snow = scalarMask({
  pixelFootprint: .004, crust: 1, packed: 0, c: 0, slush: 0, looseBank: 0, scour: .1, frost: 1
}, ['intact', 'scoured', 'crystals', 'trough', 'powder']);
const tread = scalarMask({pixelFootprint: .004, heading: 1}, ['filtered']);
const pavement = scalarMask({pixelFootprint:.002,chips:.8,patches:.5,grit:.5}, ['chipDetail','weathering','flecks']);
const rain = scalarMask({RainFilm:1,GeoNormal:{z:1},terrainAtlas:{g:128/255},Wear:1,w:[0,1,0,0,0,0,0]},
    ['slopeDrain','basin','retention','damp','sheen'],fs.readFileSync(new URL('./terrain-ground-blend.py',import.meta.url),'utf8'));
assert.equal(rain({RainFilm:0}).sheen,0);
assert.equal(rain({GeoNormal:{z:.35}}).sheen,0);
assert.ok(rain({terrainAtlas:{g:1}}).sheen>rain({}).sheen);
assert.ok(rain({w:[0,0,0,0,0,1,0]}).damp<rain({}).damp);
assert.ok(rain({w:[0,0,0,0,0,0,1]}).damp<rain({w:[0,0,0,0,0,1,0]}).damp);
assert.equal(rain({terrainAtlas:{g:0}}).sheen,rain({}).sheen,'legacy terrain retains neutral drainage');
assert.ok(pavement({}).flecks>0 && pavement({chips:.10}).flecks<0);

// A pack-only mark has no excavated floor. A loaded groove deepens the
// highlight smoothly, with wet clay strongest in recesses between clods.
assert.equal(clay({excavation: 0}).glaze, 0);
assert.equal(clay({packed: 0}).glaze, 0);
assert.equal(clay({Wetness: 0}).glaze, 0);
assert.equal(clay({film: .9, n: {z: .9}}).glaze, 0);
assert.equal(clay({film: .9, bank: .03, excavation: 0}).glaze, 0);
assert.ok(clay({clay: .1}).glaze > clay({clay: .9}).glaze);
assert.ok(clay({churn: 1}).glaze > clay({churn: 0}).glaze);
assert.ok(clay({}).glaze > .7);
let cases = 0;
for (const film of [0, .4, .8]) for (const packed of [0, .5, 1]) {
  for (const grain of [0, .25, .5, .75, 1]) for (const churn of [0, .5, 1]) {
    let previous = 0;
    for (let mm = 0; mm <= 80; ++mm) {
      const {glaze, exposed} = clay({film, packed, clay: grain, churn, excavation: mm / 1000});
      assert.ok(glaze >= previous && glaze <= .8, 'bounded film grows with rut depth');
      assert.ok(exposed >= 0 && exposed <= 1, 'bounded clod strength');
      previous = glaze;
      ++cases;
    }
  }
}

// Compressing snow removes both pristine length scales. Crust emphasizes
// scouring while sheltered powder retains more of the fine frost texture.
for (const key of ['packed', 'slush', 'looseBank', 'c']) {
  const {trough, powder} = snow({[key]: 1});
  assert.ok(trough === 0 && powder === 0, 'no pristine snow over ' + key);
}
assert.ok(snow({}).trough > snow({crust: 0}).trough);
assert.ok(snow({}).powder < snow({crust: 0}).powder);
assert.equal(tread({heading: 0}).filtered, 0, 'a body scrape has no tire pattern');
assert.equal(tread({}).filtered, 1, 'a normal tire tangent retains its pattern');
const mid = snow({pixelFootprint: .025});
assert.ok(mid.trough > .9 && mid.powder === 0, 'coarse scouring outlives fine frost');
let previous = [1, 1, 1, 1, 1];
for (let mm = 0; mm <= 100; ++mm) {
  const input = {pixelFootprint: mm / 1000};
  const {scoured, crystals} = snow(input);
  const weights = [scoured, crystals, clay(input).clayDetail, tread(input).filtered, pavement(input).chipDetail];
  assert.ok(weights.every((v, i) => v >= 0 && v <= previous[i]), 'detail fades with distance');
  previous = weights;
  ++cases;
}
assert.deepEqual(previous, [0, 0, 0, 0, 0]);
console.log(JSON.stringify({pass: true, sweepCases: cases, scope: 'Scalar terrain shader masks'}));
