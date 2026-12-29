/* reading a picture sends nothing to anyone: no request leaves the page's own host, also after a minute, when a library would report */
const { open } = require('./shot'); let bad = 0; const ok = (t, x, m) => { if (!x) bad++; console.log(x ? 'ok ' : 'BAD', t, m === undefined ? '' : m); };
if (!require('fs').existsSync(__dirname + '/../app/read/depth_small_q.onnx')) { console.log('SKIP needs the picture reader: node tools/get-reader.js'); process.exit(0); }
(async () => {
  const p = await open({ desk: true }), out = []; let read = 0; p.setDefaultTimeout(60000);
  p.context().on('request', r => { const u = new URL(r.url()); if (/^https?:$/.test(u.protocol) && !/^(localhost|127\.)/.test(u.hostname)) out.push(r.method() + ' ' + u.hostname + u.pathname); if (/read\//.test(u.pathname)) read++; });
  const tap = t => p.locator('#sheet').getByRole('button', { name: t, exact: true }).first().click();
  await p.evaluate(() => marfa.run([{ op: 'new' }])); await p.waitForTimeout(300); await p.click('[data-m=add]'); await p.waitForTimeout(200); await tap('Face'); await p.waitForTimeout(700); // the picture: a goblin head made here
  await tap('Goblin'); await p.waitForTimeout(500); await p.evaluate(() => { document.querySelector('#sheet').style.visibility = 'hidden'; }); await p.waitForTimeout(200); const pic = await p.screenshot(); await p.evaluate(() => { document.querySelector('#sheet').style.visibility = ''; }); await tap('Plain'); await p.waitForTimeout(400);
  const [ch] = await Promise.all([p.waitForEvent('filechooser'), tap('Fit to a picture')]); await ch.setFiles({ name: 'goblin.png', mimeType: 'image/png', buffer: pic }); await p.waitForFunction(() => { const h = marfaState.hist.at(-1); return h && h.op === 'face' && h.fit; });
  await p.waitForTimeout(65000); ok('the reader ran and is seen here', read > 3, read); ok('nothing went to another host', !out.length, out.join(', ')); await p.shut(); console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log(e.message); process.exit(1); });
