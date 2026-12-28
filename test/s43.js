/* a fender from a picked body and wheel, and its sliders */
const { open } = require('./shot'); let bad = 0; const ok = (t, x, m) => { if (!x) bad++; console.log(x ? 'ok ' : 'BAD', t, m === undefined ? '' : m); };
(async () => {
  for (const desk of [true, false]) {
    const p = await open({ desk }), st = () => p.evaluate(() => { const q = marfaState.doc.parts.find(x => x.fan); return q && { c: q.fan.c, n: marfaState.hist.length, top: Core.bounds(q.P).max[1], both: !!q.repeat, faces: q.F.length }; });
    await p.evaluate(() => { marfa.run([{ op: 'new' }, { op: 'add', shape: 'loft', name: 'Body', color: '#b03a2e', sections: [[-2, .5, .4, .7], [-1.4, .85, .75, .75], [-.3, 1, 1, .9], [.6, .95, .7, .8], [1.4, .75, .6, .7], [2, .4, .35, .6]].map(([z, w, h, y]) => ({ at: [0, y, z], w, h, square: .3 })) }, { op: 'add', shape: 'cylinder', name: 'Wheel', axis: 'x', size: [.66, .18, .66], at: [.68, .33, 1.2] }]); const q = marfaState.doc.parts; marfaState.sel = { whole: true, part: q[0].id, parts: q.map(x => x.id) }; });
    await p.waitForTimeout(300); const b = p.locator('#ctx').getByRole('button', { name: 'Fender', exact: true }); ok('offered for a body and a wheel', await b.count() === 1); await b.click(); await p.waitForTimeout(500); let a = await st(); ok('made, on both sides', a && a.both && a.faces <= 140, JSON.stringify(a));
    const n = a.n, s = p.locator('#sheet input[aria-label=Height]'), v = +(await s.inputValue()); await s.fill(String(await s.evaluate((i, v) => { const x = v * 1.5; return +(Math.round((x - +i.min) / +i.step) * +i.step + +i.min).toFixed(6); }, v))); await p.waitForTimeout(400); let c = await st(); ok('higher', c.top > a.top + .02, `${a.top} ${c.top}`); await p.screenshot({ path: `/tmp/dr/w/s43_${desk ? 'd' : 'm'}.png` });
    ok('no sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await p.click('#bUndo'); ok('undo', Math.abs((await st()).top - a.top) < 1e-9); ok('no errors', !p.errs.length); await p.shut();
  } console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log(e.message); process.exit(1); });
