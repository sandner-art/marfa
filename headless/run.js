/* Runs one request in Marfa without anyone at the screen. Every question to the model becomes a file; the answer is read from a file.
   node run.js <run folder> <task> <steps|single>
   steps: Marfa's normal way with the pause after the layout off. single: one answer, no repair, no checking, no pictures. */
const fs = require('fs'), path = require('path'), { open } = require('../test/shot');
const [dir, task, mode] = process.argv.slice(2), ask = require('./tasks.json')[task]; if (!ask || !/^(steps|single)$/.test(mode)) throw new Error('unknown task or mode');
fs.mkdirSync(dir, { recursive: true }); const F = n => path.join(dir, n), put = (n, x) => { fs.writeFileSync(F(n) + '.tmp', x); fs.renameSync(F(n) + '.tmp', F(n)); }, calls = []; let n = 0;
(async () => {
  const p = await open({ desk: true }); p.setDefaultTimeout(0);
  const guide = await p.evaluate(() => Language.GUIDE + '\n\n' + Language.FORMAT);
  await p.exposeFunction('askOut', async (txt, img) => {
    if (mode === 'single') { if (n) return { text: '{"commands":[],"say":""}' }; const s = await p.evaluate(() => Design.SAY.start); txt = txt.replace(s, 'This is the only answer you can give. Build the complete, finished model in it.'); }
    const i = ++n; if (i > 1 && txt.startsWith(guide)) txt = '(The guide to the commands and the answer format are the same as in question 1.)' + txt.slice(guide.length);
    if (img && mode === 'steps') fs.writeFileSync(F(`q${i}.jpg`), Buffer.from(img, 'base64'));
    put(`q${i}.txt`, txt); const t0 = Date.now(), a = F(`a${i}.json`); while (!fs.existsSync(a)) { if (Date.now() - t0 > 40 * 60e3) throw new Error('no answer'); await new Promise(k => setTimeout(k, 200)); }
    const t1 = fs.statSync(a).mtimeMs, text = fs.readFileSync(a, 'utf8'); calls.push({ i, ms: Math.round(t1 - t0), inChars: txt.length, outChars: text.length }); return { text };
  });
  await p.evaluate(({ mode }) => {
    marfa.run([{ op: 'new' }]); const f = async (t, o) => { let b = null; if (o && o.images && o.images[0]) { const x = o.images[0]; const blob = x instanceof Blob ? x : typeof x === 'string' ? await (await fetch(x)).blob() : x.data ? null : x.blob || x; b = x.data && typeof x.data === 'string' ? x.data : await new Promise(k => { const r = new FileReader(); r.onload = () => k(r.result.split(',')[1]); r.readAsDataURL(blob); }); } const a = await askOut(t, b); return a; };
    f.limits = async () => ({ images: mode === 'steps' }); marfaState.sample = f; localStorage.setItem('marfa.layout', '0'); if (mode === 'single') localStorage.setItem('marfa.check', '0');
  }, { mode });
  // the two switches are read when the page opens, so they are set by their checkboxes
  await p.click('[data-m=ask]'); await p.click('#bLog'); await p.waitForTimeout(200); const chk = async (re, on) => { for (const l of await p.locator('#sheet label').all()) if (re.test(await l.textContent())) { const c = l.locator('input'); if (await c.isChecked() !== on) await c.click(); return true; } return false; };
  const found = [await chk(/rough layout/i, false), await chk(/check|look/i, mode === 'steps')]; if (found.includes(false)) throw new Error('switch not found ' + found); await p.click('#sheet [data-close]'); if (await p.isHidden('#ask')) await p.click('[data-m=ask]');
  const t0 = Date.now(); await p.fill('#askI', ask); await p.click('#askGo'); await p.waitForFunction(() => document.querySelector('#askGo').textContent === 'Stop'); await p.waitForFunction(() => document.querySelector('#askGo').textContent === 'Build', null, { timeout: 0 }); const total = Date.now() - t0;
  const m = await p.evaluate(async () => {
    const d = marfaState.doc, r = { log: marfaState.asklog.mem[0], unit: d.unit || 100, parts: d.parts.length }; const get = (k, f) => { try { r[k] = f(); } catch (e) { r[k] = 'error: ' + e.message; } };
    get('checks', () => Language.checks(d).map(x => ({ kind: x.kind, bad: x.bad, text: x.text }))); get('rules', () => Recipes.check(d).map(x => ({ kind: x.kind, part: x.part, fail: x.fail, lines: x.lines }))); get('joints', () => d.rig ? d.rig.bones.filter(b => b.joint).map(b => ({ name: b.name, ...b.joint })) : []); get('clips', () => (d.clips || d.rig && d.rig.clips || []).map(c => c.name)); get('groups', () => Relations.relations(d).groups.length);
    get('faces', () => { let q = 0, n = 0; for (const p of d.parts) for (const f of p.F) { n++; if (f.length === 4) q++; } return { n, quads: q }; }); get('closed', () => d.parts.filter(p => C_closed(p)).length); function C_closed(p) { return Core.isClosed(p.F) || !!p.shell; }
    get('size', () => { const b = Core.bounds(Core.expand(d).parts.flatMap(p => Array.from(Core.limitVerts(p)))); return { min: b.min, max: b.max, mm: b.max.map((x, i) => Math.round((x - b.min[i]) * r.unit)) }; }); get('budget', () => { const b = Game.budget(d) || Game.uniform(d, 2); return { set: d.budget || null, tris: b.tris, fits: b.fits }; }); get('uv', () => { const u = Game.uvs(d); return { charts: u.charts, stretch: u.mean, flips: u.flips, use: u.pack.use }; }); get('save', () => Core.save(d)); return r;
  });
  const shot = await p.evaluate(async () => { const b = await marfaState.view.snapshot(true), blob = b instanceof Blob ? b : typeof b === 'string' ? await (await fetch(b)).blob() : b.blob || b; return b.data && typeof b.data === 'string' ? b.data : new Promise(k => { const r = new FileReader(); r.onload = () => k(r.result.split(',')[1]); r.readAsDataURL(blob); }); }); fs.writeFileSync(F('result.jpg'), Buffer.from(shot, 'base64'));
  put('model.json', JSON.stringify(m.save)); delete m.save; put('result.json', JSON.stringify({ task, mode, ask, total, calls, pageErrors: p.errs, ...m }, null, 1)); await p.shut(); process.exit(0);
})().catch(e => { put('failed.txt', String(e.stack)); process.exit(1); });
