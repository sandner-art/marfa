/* the texture layout does not depend on how fast the device is */
const D = __dirname + '/../app/', assert = require('assert'); for (const n of ['core', 'solid', 'boolean', 'graft', 'relations', 'dims', 'recipes', 'design', 'game']) require(D + n + '.js');
const make = () => Core.run({ ...Core.newDoc(), sym: false }, [{ op: 'add', shape: 'sphere', name: 'A', size: 3, at: [0, 1.5, 0] }, { op: 'add', shape: 'cylinder', name: 'B', size: [1, 3, 1], at: [4, 1.5, 0], segs: 12 }]).doc;
const lay = () => make().parts.map(p => { const r = Game.unwrap(p); return { n: r.charts.length, uv: Array.from(r.uv), cid: Array.from(r.cid) }; });
const real = Date.now, fast = lay(); let t = 0; Date.now = () => t += 5000; let slow; try { slow = lay(); } finally { Date.now = real; }
let bad = 0; fast.forEach((a, i) => { try { assert.deepEqual(slow[i], a); console.log('ok  part ' + i + ' has the same layout on a slow device, islands ' + a.n); } catch { bad++; console.log('BAD part ' + i + ' ' + a.n + ' / ' + slow[i].n); } }); console.log(bad ? bad + ' BAD' : 'all ok'); process.exit(bad ? 1 : 0);
