/* A fender (wing, mudguard) as a fan of sections round the axle: few even rows of quads that turn with the wheel, with the inner edge
   laid onto the body it belongs to. {"op":"fender","name":"Front fender","on":"Body","wheels":["Wheel"],...}. No DOM. */
(function (root) {
'use strict';
const C = root.Core || require('./core.js'), { V } = C, fail = m => { throw new Error(m); }, rad = Math.PI / 180, R3 = x => +x.toFixed(3);
const num = (v, d, lo, hi, n) => { if (v === undefined || v === null) return d; const x = Number(v); if (!isFinite(x) || x < lo || x > hi) fail(`"${n}" of a fender is a number from ${R3(lo)} to ${R3(hi)}`); return x; };
/* one number, or a list spread evenly over the sections, joined by a smooth line */
function along(v, d, n, lo, hi, name) {
  if (!Array.isArray(v)) { const x = num(v, d, lo, hi, name); return () => x; } if (!v.length) fail(`"${name}" is an empty list`); const l = v.map(x => num(x, 0, lo, hi, name)); if (l.length === 1) return () => l[0];
  return t => { const u = Math.min(.999999, Math.max(0, t)) * (l.length - 1), i = Math.floor(u), f = u - i, g = k => l[Math.max(0, Math.min(l.length - 1, k))], a = g(i), b = g(i + 1), m = (g(i + 1) - g(i - 1)) / 2, w = (g(i + 2) - g(i)) / 2, f2 = f * f, f3 = f2 * f; return Math.max(Math.min(a, b), Math.min(Math.max(a, b), (2 * f3 - 3 * f2 + 1) * a + (f3 - 2 * f2 + f) * m + (3 * f2 - 2 * f3) * b + (f3 - f2) * w)); };
}
/* the outermost place of the finished body on a line along x, seen from the side s; null where the line misses it */
function skin(p, s) {
  const { t, pos } = C.evaluate(p, 2), fv = t.last.fv, G = new Map(), box = C.bounds(pos), g = Math.max(box.max[1] - box.min[1], box.max[2] - box.min[2]) / 40 || 1, T = [];
  for (let i = 0; i < fv.length; i += 4) for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) { const q = [a, b, c].map(k => C.pt(pos, fv[i + k])), y = q.map(v => v[1]), z = q.map(v => v[2]), id = T.push(q) - 1; for (let u = Math.floor(Math.min(...y) / g); u <= Math.floor(Math.max(...y) / g); u++) for (let w = Math.floor(Math.min(...z) / g); w <= Math.floor(Math.max(...z) / g); w++) { const k = u + '_' + w; G.has(k) ? G.get(k).push(id) : G.set(k, [id]); } }
  return (y, z) => { let best = null; for (const i of G.get(Math.floor(y / g) + '_' + Math.floor(z / g)) || []) { const [a, b, c] = T[i], d = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]); if (Math.abs(d) < 1e-14) continue; const u = ((y - a[1]) * (c[2] - a[2]) - (z - a[2]) * (c[1] - a[1])) / d, v = ((b[1] - a[1]) * (z - a[2]) - (b[2] - a[2]) * (y - a[1])) / d; if (u < -1e-7 || v < -1e-7 || u + v > 1 + 1e-7) continue; const x = s * (a[0] + u * (b[0] - a[0]) + v * (c[0] - a[0])); if (best === null || x > best) best = x; } return best; };
}
const M = 12; // points of a section: 0 lip, 1-3 side, 4 shoulder, 5 crown, 6 roll, 7 inner edge, 8 inside the body, 9 inside at the well, 10-11 well
/* w: {c, r} of the wheel opening, all in the frame where the outside is +x */
function build(c, w, hit, s) { /* a very tight section can fold where the surface is drawn through its points: then with less of that */
  let g; for (const pull of [8, 3, 1, 0]) { g = shape(c, w, hit, s, pull); if (!root.Solid || !root.Solid.crossings(g, 1).length) break; } return g;
}
function shape(c, w, hit, s, pull) {
  const n = Math.round(num(c.sections, 11, 5, 40, 'sections')), a0 = num(c.from, -5, -90, 170, 'from'), a1 = num(c.to, 185, 10, 270, 'to'); if (a1 - a0 < 40) fail('"from" and "to" are angles round the axle in degrees, 0 = front, 90 = top, 180 = back, at least 40 apart');
  const R = w.r, height = along(c.height, R * .5, n, R * .03, R * 4, 'height'), out = along(c.out, w.out, n, -R * 10, R * 20, 'out'), full = num(c.full, .5, 0, 1, 'full'), sink = num(c.into, R * .08, 0, R, 'into'), tuck = num(c.lip, R * .05, 0, R * .5, 'lip');
  const S = [], miss = [], seam = []; let reach = c.inner === undefined ? null : s * Number(c.inner);
  const P2 = (a, x, r) => [x, w.c[1] + r * Math.sin(a), w.c[2] + r * Math.cos(a)];
  /* how far in the body is, half way up the fender, for the arc that the top rolls down on */
  if (reach === null) { const l = []; for (let i = 0; i < n; i++) { const t = i / (n - 1), a = (a0 + (a1 - a0) * t) * rad; for (const f of [.15, .5, .85]) { const q = P2(a, 0, R + height(t) * f), h = hit && hit(q[1], q[2]); if (h !== null && h !== undefined && h < out(t)) l.push(h); } } l.sort((p, q) => p - q); reach = l.length ? l[Math.floor(l.length * .08)] - sink * 2 : w.out - R * .9; }
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), a = (a0 + (a1 - a0) * t) * rad, H = height(t), xo = out(t), wide = Math.max(xo - reach, R * .2), xc = xo - Math.min(wide * .5, H * 1.1) * (.55 + .3 * (1 - full)), far = { x: reach }, arc = f => { const g = f * Math.PI / 2, e = 2 / 2.6; return [xc - (xc - far.x) * Math.sin(g) ** e, R + H * Math.cos(g) ** e]; };
    /* roll down from the crown until the body is met */
    let f = null, last = 0; if (hit) { const l = [.05, .2, .4, .6, .8].map(u => { const p = P2(a, 0, R + H * u); return hit(p[1], p[2]); }).filter(h => h !== null); if (l.length && c.inner === undefined) far.x = Math.min(reach, Math.max(...l) - sink); /* where the body is narrower than elsewhere the top reaches further in */ }
    if (hit) for (let k = 1; k <= 120; k++) { const u = k / 120, q = arc(u), p = P2(a, q[0], q[1]), h = hit(p[1], p[2]); if (h !== null && h >= q[0]) { let lo = last, hi = u; for (let j = 0; j < 20; j++) { const m = (lo + hi) / 2, q = arc(m), p = P2(a, ...q), h = hit(p[1], p[2]); h !== null && h >= q[0] ? hi = m : lo = m; } f = hi; break; } last = u; }
    /* a body that already stands wider than the crown: the top runs straight into it */
    let e = null; if (hit) { const p = P2(a, 0, R + H), h = hit(p[1], p[2]); if (h !== null && h > xc) { if (h > xo - R * .02) fail(`At ${Math.round(a / rad)} degrees the body is as wide as the fender. Raise "out" there (now ${R3(xo)}, the body reaches ${R3(h)}), or end the fender earlier with "from" and "to"`); e = [h, R + H]; f = 0; } }
    if (f === null) miss.push(i); S.push({ a, t, H, xo, xc, arc, f, e, far: far.x });
  }
  if (hit && miss.length === n) fail(`This fender does not reach the body anywhere. Give "inner", the x where it ends, or move it closer`);
  /* where a section passes in front of the body or below it, it ends like its neighbours */
  for (const i of miss) { const near = S.map((q, j) => [Math.abs(j - i), q.f]).filter(q => q[1] !== null).sort((p, q) => p[0] - q[0])[0]; S[i].f = near ? near[1] : 1; S[i].free = true; }
  const W = [], K = new Map(), F = [];
  S.forEach((q, i) => {
    const { a, H, xo, arc } = q, e = q.e || arc(q.f), xc = Math.max(q.xc, e[0] + (xo - e[0]) * .3), bx = (xc + e[0]) / 2, b = [bx, R + H * (bx >= q.xc ? 1 : (1 - ((q.xc - bx) / (q.xc - q.far)) ** 2.6) ** (1 / 2.6))], side = Math.min(xo - xc, H) * .5, low = () => { if (!hit) return e[0] - sink; const p = P2(a, 0, R), h = hit(p[1], p[2]); return h === null ? e[0] - sink : Math.min(e[0], h) - sink; }, xi = Math.min(low(), e[0] - sink), rr = Math.max(R * 1.001, e[1] - Math.min(sink, (e[1] - R) * .3)), xl = xo - tuck;
    const l = [[xl, R], [xl + tuck * .55, R + H * .1], [xo, R + H * .3], [xo - side * .25, R + H * .62], [xo - (xo - xc) * .5 - side * .12, R + H * .9], [xc, R + H], b, e, [Math.min(xi, e[0] - sink), rr], [xi, R], [xi + (xl - xi) * .4, R], [xi + (xl - xi) * .85, R]];
    l.forEach(p => W.push(P2(a, ...p))); seam.push(P2(a, ...e));
  });
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < M; k++) F.push([i * M + k, i * M + (k + 1) % M, (i + 1) * M + (k + 1) % M, (i + 1) * M + k]);
  const cap = [[0, 1, 10, 11], [1, 2, 9, 10], [2, 3, 8, 9], [3, 4, 7, 8], [4, 5, 6, 7]]; for (const g of cap) { F.push(g.slice().reverse()); F.push(g.map(x => (n - 1) * M + x)); }
  const edge = num(c.sharp, 2.5, 0, 10, 'sharp'); for (let i = 0; i < n - 1; i++) { K.set(C.ek(i * M, (i + 1) * M), edge); K.set(C.ek(i * M + 9, (i + 1) * M + 9), 3); K.set(C.ek(i * M + 8, (i + 1) * M + 8), 3); } const endE = num(c.ends, 2, 0, 10, 'ends'); for (const i of [0, n - 1]) for (let k = 0; k < M; k++) K.set(C.ek(i * M + k, i * M + (k + 1) % M), endE);
  const p = { P: W.flat(), F, C: K };
  /* the finished surface passes through the wanted points, not the cage */
  const free = W.map((_, i) => ![8, 9].includes(i % M)); for (let k = 0; k < pull; k++) { const L = C.limitVerts({ ...p, P: p.P.slice() }); W.forEach((q, i) => { if (free[i]) for (let e = 0; e < 3; e++) p.P[3 * i + e] += .7 * (q[e] - L[3 * i + e]); }); }
  if (s < 0) { for (let i = 0; i < p.P.length; i += 3) p.P[i] = -p.P[i]; seam.forEach(q => { q[0] = -q[0]; }); }
  if (C.volume(p.P, p.F) < 0) p.F = p.F.map(f => f.slice().reverse()); return { ...p, seam, miss: miss.length, sections: n };
}
const KEEP = ['radius', 'gap', 'from', 'to', 'sections', 'height', 'out', 'full', 'into', 'lip', 'inner', 'sharp', 'ends'];
/* the wheel a fender goes round: a part, or a place with a radius */
function around(doc, c, wheel, at) {
  if (wheel) { const b = C.bounds(C.limitVerts(wheel)), r = Math.max(b.max[1] - b.min[1], b.max[2] - b.min[2]) / 2, m = [0, 1, 2].map(e => (b.min[e] + b.max[e]) / 2); return { s: m[0] < 0 ? -1 : 1, c: m, r: num(c.radius, r + num(c.gap, r * .12, 0, r, 'gap'), r * .5, r * 4, 'radius'), out: Math.max(b.max[0], -b.min[0]) + r * .06 }; }
  const r = num(c.radius, null, 1e-6, 1e6, 'radius'); if (!r) fail('With "at" a fender needs "radius", the opening round the wheel'); const m = C.vec(at); return { s: m[0] < 0 ? -1 : 1, c: m, r, out: Math.abs(m[0]) + r * .3 };
}
const cache = new WeakMap(), skinOf = (p, s) => { let o = cache.get(p); if (!o) cache.set(p, o = {}); return o[s] = o[s] || skin(p, s); };
const beadOf = (g, w, bead) => { const t = bead === true ? w.r * .02 : num(bead, .01, 1e-6, w.r * .2, 'bead'); return C.apply({ parts: [], sym: false, next: 1 }, { op: 'add', shape: 'sweep', points: g.seam.map(q => q.map(R3)), radius: t, sharp: 3 }).doc.parts[0]; };
/* what a fender part remembers: its values, the body, the wheel or the place, and its bead */
function make(doc, f) {
  const by = id => doc.parts.find(p => p.id === id), body = f.on ? by(f.on) : null, wheel = f.wheel ? by(f.wheel) : null, w = around(doc, f.c, wheel, f.at), c = { ...f.c }; if (c.out !== undefined) c.out = Array.isArray(c.out) ? c.out.map(x => Math.abs(Number(x))) : Math.abs(Number(c.out)); const g = build(c, w, body ? skinOf(body, w.s) : null, w.s); return { g, w, body, bead: f.bead ? beadOf(g, w, f.bead) : null };
}
const says = (name, m) => `"${name}": ${m.g.F.length} faces, ${m.g.sections} sections${m.body ? `, its inner edge lies on "${m.body.name}"${m.g.miss ? ` except for ${m.g.miss} section${m.g.miss > 1 ? 's' : ''} beside it` : ''} and follows it` : ''}`;
const lipOf = g => Array.from({ length: g.sections - 1 }, (_, j) => C.ek(j * M, (j + 1) * M));
function command(doc, c) {
  let d = { ...doc, parts: doc.parts.slice() }; const values = Object.fromEntries(KEEP.filter(k => c[k] !== undefined && c[k] !== null).map(k => [k, c[k]]));
  if (c.part !== undefined && c.on === undefined && c.wheels === undefined && c.at === undefined) {
    const p = C.findPart(doc, c.part); if (!p.fan) fail(`"${p.name}" is not a fender any more, or was changed by hand. Make a new one with "on" and "wheels"`); const f = { ...p.fan, c: { ...p.fan.c, ...values } }; if (c.bead !== undefined && !p.fan.beadId) fail('Give "bead" when the fender is made'); const m = make(d, f), q = { ...p, P: m.g.P, F: m.g.F, C: m.g.C, fan: f, sets: (p.sets || []).filter(x => x.name !== 'lip').concat({ name: 'lip', kind: 'edges', ids: lipOf(m.g) }) }; C.check(q); d.parts = d.parts.map(x => x.id === p.id ? q : m.bead && x.id === f.beadId ? { ...x, P: m.bead.P, F: m.bead.F, C: m.bead.C } : x); return { doc: { ...d, active: p.id, last: null }, sel: { part: p.id }, info: { note: says(p.name, m) } };
  }
  const body = c.on === undefined ? null : C.findPart(doc, c.on), jobs = []; if (c.wheels !== undefined || c.wheel !== undefined) for (const n of [].concat(c.wheels === undefined ? c.wheel : c.wheels)) { if (typeof n !== 'string') fail('"wheels" are names of parts. Give a place with "at" and "radius"'); jobs.push({ wheel: C.findPart(doc, n).id }); } else for (const q of Array.isArray(c.at) && Array.isArray(c.at[0]) ? c.at : c.at ? [c.at] : fail('A fender needs "wheels", the wheel parts, or "at", the middle of the wheel, with "radius", the opening round it')) jobs.push({ at: C.vec(q) });
  const names = [], notes = [], made = [].concat(c.name || 'Fender');
  jobs.forEach((j, i) => {
    const f = { c: values, ...(body ? { on: body.id } : {}), ...j, ...(c.bead ? { bead: c.bead } : {}) }, m = make(d, f), p = { id: 'p' + d.next++, name: C.uname(d, String(made[Math.min(i, made.length - 1)])), color: C.color(c.color === undefined ? body ? body.color : undefined : c.color), P: m.g.P, F: m.g.F, C: m.g.C, fan: f, sets: [{ name: 'lip', kind: 'edges', ids: lipOf(m.g) }] }; C.check(p); if (body && c.color === undefined && body.mat) p.mat = { ...body.mat }; d.parts.push(p); names.push(p.name); notes.push(says(p.name, m));
    if (m.bead) { const b = { ...m.bead, id: 'p' + d.next++, name: C.uname(d, p.name + ' bead'), color: C.color(c.bead_color === undefined ? '#1c1c1e' : c.bead_color) }; f.beadId = b.id; d.parts.push(b); names.push(b.name); }
  });
  const mirror = c.mirror === true ? { axis: 'x', at: 0 } : c.mirror; if (mirror) for (const n of names) d = C.apply(d, { op: 'repeat', part: n, mirror }).doc;
  const ids = d.parts.filter(p => names.includes(p.name)).map(p => p.id); return { doc: { ...d, active: ids[0], last: null }, sel: { part: ids[0], parts: ids, whole: true }, info: { note: notes.join('. ') } };
}
/* after every edit: a fender goes with its body and its wheel. One that was edited by hand stays as it is from then on */
const alike = (a, b) => a === b || a && b && a.length === b.length && a.every((x, i) => x === b[i] || Array.isArray(x) && x.length === b[i].length && x.every((y, j) => y === b[i][j])), equal = (a, b) => alike(a.P, b.P) && alike(a.F, b.F) && a.C.size === b.C.size && [...a.C].every(([k, v]) => b.C.get(k) === v);
function after(doc, r, c) {
  if (c && c.op === 'fender') return r; let parts = r.doc.parts, note = ''; const was = new Map(doc.parts.map(p => [p.id, p]));
  for (const p of r.doc.parts) { if (!p.fan) continue; const old = was.get(p.id), f = p.fan, now = id => r.doc.parts.find(q => q.id === id), swap = q => { parts = parts.map(x => x.id === q.id ? q : x); }; if (!old || old.fan !== f) continue;
    if (!equal(p, old) || f.on && !now(f.on) || f.wheel && !now(f.wheel)) { const q = { ...p }; delete q.fan; swap(q); continue; }
    const same = id => { const a = was.get(id), b = now(id); return a && b && equal(a, b); }; if ((!f.on || same(f.on)) && (!f.wheel || same(f.wheel))) continue;
    try { const m = make(r.doc, f), q = { ...p, P: m.g.P, F: m.g.F, C: m.g.C }; C.check(q); swap(q); const b = f.beadId && now(f.beadId); if (b && m.bead) swap({ ...b, P: m.bead.P, F: m.bead.F, C: m.bead.C }); } catch (e) { note = `"${p.name}" could not follow: ${e.message}`; } }
  return parts === r.doc.parts && !note ? r : { ...r, doc: { ...r.doc, parts }, info: note ? { ...(r.info || {}), note: [r.info && r.info.note, note].filter(Boolean).join('. ') } : r.info };
}
const load = (f, id) => { if (!f || typeof f !== 'object' || !f.c) return null; const o = { c: Object.fromEntries(KEEP.filter(k => f.c[k] !== undefined).map(k => [k, f.c[k]])) }; for (const k of ['on', 'wheel', 'beadId']) if (f[k]) { const x = id(f[k]); if (!x) return null; o[k] = x; } if (Array.isArray(f.at)) o.at = f.at.map(Number); if (f.bead) o.bead = f.bead; return o.wheel || o.at ? o : null; };
const describe = doc => doc.parts.filter(p => p.fan).map(p => { const f = p.fan, n = i => (doc.parts.find(q => q.id === i) || {}).name; return `FENDER "${p.name}"${f.on ? ` lies on "${n(f.on)}"` : ''}${f.wheel ? ` round "${n(f.wheel)}"` : ''} and follows them. Values: ${JSON.stringify(f.c)}. Change it with {"op":"fender","part":"${p.name}", ...only what changes}; editing its faces ends that.`; });
root.Fender = { build, skin, command, after, load, describe }; if (typeof module !== 'undefined' && module.exports) module.exports = root.Fender;
})(typeof globalThis !== 'undefined' ? globalThis : this);
