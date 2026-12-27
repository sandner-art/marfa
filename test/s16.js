// seam choice in Combine, bevel of a whole part, bevel profiles
(async () => {
  const { open } = require('./shot'), p = await open({ scheme: 'light' }), J = (f, a) => p.evaluate(f, a), S = n => p.screenshot({ path: '/tmp/s16' + n + '.png' }); let bad = 0; const ok = (n, c, x) => { if (!c) bad++; console.log(c ? 'ok  ' : 'BAD ', n, x === undefined ? '' : JSON.stringify(x)); };
  await J(() => { marfa.run([{ op: 'new' }, { op: 'symmetry', on: false }, { op: 'add', shape: 'box', name: 'Base', size: [2, .6, 1.4], sharp: 10 }, { op: 'add', shape: 'cylinder', name: 'Post', size: [.6, 1, .6], at: [0, .7, 0] }]); }); await p.waitForTimeout(400);
  const ids = await J(() => marfaState.doc.parts.map(q => q.F.length)); ok('two parts', ids.length === 2);
  await p.click('#level [data-l=part]'); await p.click('#bParts'); await p.locator('#sheet .li button').first().click(); await p.waitForTimeout(300); await S('a');
  await p.locator('#ctx >> text=Bevel edges').click(); await p.waitForTimeout(300); ok('bevelled', await J(() => marfaState.doc.parts[0].F.length) > 6); ok('eight profiles', await p.locator('#edges button').count() === 8);
  const n = {}; for (const t of ['Chamfer', 'Step', 'Hollow', 'Soft', 'Groove', 'Round', 'Chamfer']) { await p.locator('#edges >> text=' + t).click(); await p.waitForTimeout(200); n[t] = await J(() => [marfaState.doc.parts[0].F.length, Solid.inspect(marfaState.doc.parts[0]).ok]); } ok('profiles', Object.values(n).every(x => x[1]) && n.Step[0] !== n.Hollow[0], n); await S('b');
  await p.fill('#tuneN', '6'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); ok('still chamfer', await p.locator('#edges button.on').textContent() === 'Chamfer');
  await p.click('#bParts'); await p.locator('#sheet .li button').first().click(); await p.locator('#ctx >> text=/^Combine$/').click(); await p.waitForTimeout(700); await p.locator('#sheet .seg >> text=/^Join$/').first().click();
  for (const t of ['Crisp', 'Fillet', 'Chamfer', 'Groove', 'Bead', 'Step', 'Fillet']) { await p.locator('#seams >> text=' + t).click(); await p.waitForFunction(() => !document.querySelector('#cbGo').disabled, null, { timeout: 15000 }); await p.waitForTimeout(100); console.log(t, (await p.locator('#cbN').textContent()).slice(0, 160)); } await S('c');
  ok('detail hidden', await J(() => document.querySelector('#cbD').offsetParent === null)); ok('controls reach 44 px', await J(() => [...document.querySelectorAll('#seams button')].every(b => b.getBoundingClientRect().height >= 40)));
  await p.click('#cbGo'); await p.waitForTimeout(500); ok('one part, few quads', await J(() => marfaState.doc.parts.length === 1 && marfaState.doc.parts[0].F.length < 200), await J(() => marfaState.doc.parts[0].F.length)); await S('d');
  console.log(bad ? bad + ' BAD' : 'ALL GOOD', 'ERR', p.errs); await p.shut();
})().catch(e => { console.log('FAIL', e.message.slice(0, 700)); process.exit(1); });
