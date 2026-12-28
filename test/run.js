/* Runs the tests several at a time: node run.js <geometry|page> [names, such as t12 s30]
   A test fails when it stops with an error or prints a line that starts with BAD. */
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const [kind, ...only] = process.argv.slice(2), first = { geometry: 't', page: 's' }[kind];
if (!first) { console.log('node run.js <geometry|page> [names]'); process.exit(1); }
const number = f => parseInt(f.slice(1), 10);
const list = fs.readdirSync(__dirname).filter(f => new RegExp(`^${first}\\d+[a-z]?\\.js$`).test(f) && (!only.length || only.includes(f.slice(0, -3)))).sort((a, b) => number(a) - number(b) || a.localeCompare(b));
if (!list.length) { console.log('No such tests'); process.exit(1); }
fs.mkdirSync('/tmp/dr/w', { recursive: true }); // some page tests put their pictures here
const run = f => new Promise(done => {
  let out = ''; const p = spawn(process.execPath, [f], { cwd: __dirname }), stop = setTimeout(() => { out += '\nBAD stopped after 10 minutes'; p.kill('SIGKILL'); }, 600e3);
  p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  p.on('close', code => { clearTimeout(stop); done({ f, out, bad: code !== 0 || /^BAD/m.test(out), skip: (out.match(/^SKIP.*/gm) || []) }); });
});
(async () => {
  if (list.includes('s9.js') && !fs.existsSync('/tmp/bool.json')) await run('t3.js'); // s9 shows the models that t3 makes
  const todo = [...list], failed = []; let skipped = 0;
  const work = async () => { for (let f; (f = todo.shift());) { const r = await run(f); if (r.bad) failed.push(r); skipped += r.skip.length; console.log((r.bad ? 'FAIL ' : 'ok   ') + f + (r.skip.length ? '  ' + r.skip.join('; ') : '')); } };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(4, os.cpus().length - 1)) }, work));
  for (const r of failed) console.log(`\n--- ${r.f}\n${r.out.slice(-3000)}`);
  console.log(`\n${list.length - failed.length} of ${list.length} passed` + (skipped ? `, ${skipped} skipped a part or all of their checks` : '')); process.exit(failed.length ? 1 : 0);
})();
