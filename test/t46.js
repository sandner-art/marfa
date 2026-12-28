/* a correction with bad steps in it: only those are left out */
const D = __dirname + '/../app/', assert = require('assert'); for (const n of ['core', 'solid', 'boolean', 'graft', 'relations', 'dims', 'recipes', 'design', 'game', 'joins', 'rig', 'mech', 'decals', 'curved', 'recess', 'print', 'lames', 'headdata', 'face', 'fender', 'flow', 'fit', 'crease', 'light', 'panels', 'style', 'export', 'bake', 'outline', 'language']) require(D + n + '.js');
let bad = 0; const T = async (n, f) => { try { const x = await f(); console.log('ok   ' + n + (x ? '  ' + x : '')); } catch (e) { bad++; console.log('BAD  ' + n + '  ' + (e.stack || e).split('\n').slice(0, 3).join(' | ')); } };
const S = Language.salvage, go = (d, ...l) => l.reduce((d, c) => Core.apply(d, c).doc, d), box = (name, at, size) => ({ op: 'add', shape: 'box', name, at, size }), knot = n => ({ op: 'add', shape: 'sweep', name: n, points: [[.6, .2, 0], [.7, .5, 0], [.6, .25, 0], [.8, .4, 0]], radius: .2 }), base = go({ ...Core.newDoc(), sym: false }, box('Box', [0, .5, 0], [1, 1, 1])), lid = box('Lid', [0, 1.05, 0], [1.1, .1, 1.1]), foot = box('Foot', [0, -.04, 0], [1.2, .1, 1.2]);
(async () => {
  await T('nothing bad: all stays', async () => { const k = await S(base, [lid, foot]); assert(k.out.length === 0 && k.doc.parts.length === 3); });
  await T('two bad steps among good ones', async () => { const k = await S(base, [lid, knot('K1'), foot, knot('K2')]); assert.deepEqual(k.out.map(o => o.cmd.name).sort(), ['K1', 'K2']); assert.equal(k.doc.parts.length, 3); assert.equal(k.docs.length, k.good.length); });
  await T('a fault that a later step takes away again is no reason', async () => { const k = await S(base, [knot('K1'), lid, { op: 'remove', part: 'K1' }]); assert(!k.out.length && k.good.length === 3); });
  await T('such a step before a really bad one', async () => { const k = await S(base, [knot('K1'), { op: 'remove', part: 'K1' }, lid, knot('K2'), foot]); assert(k && k.out.length === 1 && k.out[0].cmd.name === 'K2', JSON.stringify(k && k.out)); });
  await T('only bad steps: nothing to keep', async () => { assert.equal(await S(base, [knot('K1')]), null); });
  await T('more bad steps than it will drop', async () => { assert.equal(await S(base, [lid, ...[1, 2, 3, 4, 5].map(i => knot('K' + i))]), null); });
  console.log(bad ? bad + ' BAD' : 'ALL GOOD'); process.exit(bad ? 1 : 0); })();
