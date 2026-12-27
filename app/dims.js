/* Exact dimensions in millimetres: sizes, diameters and distances, set once or kept through later edits. No DOM.
   doc.dims = [{id, kind:'size', part, axis, v} | {kind:'round', part, area?, axis, v} | {kind:'gap', from:{part, area?, side}, to:{...}, axis, v}], v in scene units. */
(function (root) {
'use strict';
const C = root.Core || require('./core.js'), { V, pt } = C, fail = m => { throw new Error(m); }, SO = () => root.Solid || require('./solid.js');
const AX = 'xyz', TOL = 2e-5, WORD = ['wide', 'high', 'deep'], memo = new WeakMap(), num = (v, n) => { const x = typeof v === 'string' ? parseFloat(v) : v; if (typeof x !== 'number' || !isFinite(x)) fail(n + ' must be a number in millimetres'); return x; };
const unit = d => d.unit || 100, show = (d, v) => +(v * unit(d)).toFixed(2) + ' mm';
/* the space a part really takes up, measured on the finished surface */
function extent(p) {
  const t = p.shell && p.shell.out ? p.shell.t : 0; let m = memo.get(p.P); if (m && m.F === p.F && m.C === p.C && m.t === t) return m.b;
  const q = t ? SO().of(p) : p; let L = 0; while (L < 5 && q.F.length * 4 ** (L + 1) < 7000) L++; const b = C.bounds(C.evaluate(q, Math.max(1, L)).pos); memo.set(p.P, { F: p.F, C: p.C, t, b }); return b;
}
const areaVerts = (p, a) => { const s = C.findSet(p, a); if (!s || !s.ids.length) return null; return s.kind === 'faces' ? C.vertsOf(p.F, s.ids) : s.kind === 'verts' ? s.ids : [...new Set(s.ids.flatMap(k => [C.kA(k), C.kB(k)]))]; };
const boxOf = (p, a) => { if (!a) return extent(p); const vs = areaVerts(p, a); return vs && C.bounds(vs.flatMap(v => C.pt(C.limitVerts(p), v))); };
const sideAt = (b, s, i) => s === 'center' ? (b.min[i] + b.max[i]) / 2 : s[0] === '-' ? b.min[i] : b.max[i];
/* a hole or a round boss: its axis, middle and the diameter that counts (what fits through, or what it takes up) */
function round(p, a, axis) {
  if (!a) { const b = extent(p), i = axis === undefined ? roundAxis(b.size) : axis, [j, k] = [0, 1, 2].filter(x => x !== i); return { axis: i, c: b.center, d: (b.size[j] + b.size[k]) / 2, off: Math.abs(b.size[j] - b.size[k]), hole: false }; }
  const s = C.findSet(p, a); if (!s || s.kind !== 'faces' || !s.ids.length) return null; const L = 3, { t, pos } = C.evaluate(p, L), fv = t.last.fv, own = new Set(s.ids), Q = []; for (let i = 0; i < fv.length; i += 4) if (own.has(t.parent[i >> 2])) { const f = [fv[i], fv[i + 1], fv[i + 2], fv[i + 3]]; Q.push({ p: C.mid(pos, f), n: C.faceN(pos, f) }); }
  const i = axis === undefined ? [0, 1, 2].map(x => Q.reduce((m, q) => m + Math.abs(q.n[x]), 0)).reduce((m, x, j, l) => x < l[m] ? j : m, 0) : axis, side = Q.filter(q => Math.abs(q.n[i]) < .3), c = C.bounds((side.length ? side : Q).flatMap(q => q.p)).center; if (side.length < Q.length * .25) return null;
  let lo = 1e9, hi = 0, inw = 0; for (const q of side) { const r = V.sub(q.p, c); r[i] = 0; const l = V.len(r); lo = Math.min(lo, l); hi = Math.max(hi, l); inw += V.dot(q.n, V.mul(r, 1 / (l || 1))); } return { axis: i, c, size: C.bounds(side.flatMap(q => q.p)).size, hole: inw < 0, d: 2 * (inw < 0 ? lo : hi), off: hi - lo };
}
const roundAxis = s => { let b = 0, bd = 1e9; for (let i = 0; i < 3; i++) { const [j, k] = [0, 1, 2].filter(x => x !== i), d = Math.abs(s[j] - s[k]) / Math.max(s[j], s[k], 1e-9); if (d < bd - 1e-4 || Math.abs(d - bd) <= 1e-4 && i === 1) { bd = d; b = i; } } return b; };
function measure(doc, m) {
  const P = i => doc.parts.find(p => p.id === i); if (m.kind === 'gap') { const a = P(m.from.part), b = P(m.to.part); if (!a || !b) return null; const x = boxOf(a, m.from.area), y = boxOf(b, m.to.area); return x && y ? sideAt(y, m.to.side, m.axis) - sideAt(x, m.from.side, m.axis) : null; }
  const p = P(m.part); if (!p) return null; if (m.kind === 'size') return extent(p).size[m.axis]; const r = round(p, m.area, m.axis); return r && r.d;
}
/* Resizing along one axis. Where a part ends in flat faces its corners, bevels and rounded ends keep their shape and only the middle gets longer; anything else is scaled. */
function flatEnds(p, i) { if (!p.C.size || p.F.length > 4000) return false; const S = C.limitVerts(p), b = C.bounds(S), [j, k] = [0, 1, 2].filter(x => x !== i), A = b.size[j] * b.size[k]; let lo = 0, hi = 0; for (const f of p.F) { const n = C.faceN(S, f); if (Math.abs(n[i]) < .985) continue; const c = C.mid(S, f)[i], a = V.len(V.cross(V.sub(pt(S, f[2]), pt(S, f[0])), V.sub(pt(S, f[f.length - 1]), pt(S, f[1])))) / 2; if (c > b.max[i] - b.size[i] * .02) hi += a; if (c < b.min[i] + b.size[i] * .02) lo += a; } return Math.min(lo, hi) > A * .3; }
function resize(p, i, T, anchor, plain) {
  const b0 = extent(p), keep = sideAt(b0, anchor, i); if (b0.size[i] < 1e-7) fail(`"${p.name}" is flat in that direction, so it cannot get a size there`); const flat = !plain && flatEnds(p, i); let q = p;
  // holes and round bosses are carried along whole, so they stay round
  const rigid = !flat ? [] : C.named(p).filter(s => s.kind === 'faces' && s.ids.length < p.F.length * .8).map(s => { const r = round(p, s.name); return r && r.axis !== i && r.off < r.d * .1 && r.size[i] < b0.size[i] * .8 ? areaVerts(p, s.name) : null; }).filter(Boolean);
  for (let n = 0; n < 40; n++) {
    const b = extent(q), d = T - b.size[i]; if (Math.abs(d) < TOL * .2) break; const c = b.center[i], P = Array.from(q.P), N = P.length / 3; let g = null; if (flat) { const t = []; let m = 0; for (let v = 0; v < N; v++) { const x = Math.abs(P[3 * v + i] - c); t.push(x); m = Math.max(m, x); } g = Math.min(...t.filter(x => x > m * .5)); if (g + d / 2 < m * .12 || g < 1e-6) g = null; }
    const r = Math.max(.05, T / b.size[i]); for (let v = 0; v < N; v++) { const x = P[3 * v + i] - c; P[3 * v + i] = c + (g === null ? x * r : Math.abs(x) >= g - 1e-9 ? x + Math.sign(x) * d / 2 : x * (g + d / 2) / g); }
    if (g !== null) for (const vs of rigid) { let lo = 1e9, hi = -1e9; for (const v of vs) { lo = Math.min(lo, q.P[3 * v + i]); hi = Math.max(hi, q.P[3 * v + i]); } const x = (lo + hi) / 2 - c, mv = Math.abs(x) >= g ? Math.sign(x) * d / 2 : x * (g + d / 2) / g - x; for (const v of vs) P[3 * v + i] = q.P[3 * v + i] + mv; } q = { ...q, P };
  }
  return shift(q, i, keep - sideAt(extent(q), anchor, i));
}
function shift(p, i, d) { if (Math.abs(d) < 1e-12) return p; const P = Array.from(p.P); for (let v = i; v < P.length; v += 3) P[v] += d; return { ...p, P }; }
const even = p => { const M = C.mirrorMap(p.P); for (let i = 0; i < p.P.length / 3; i++) if (M(i) < 0) return false; return true; };
function reshape(p, a, sym, f) { const vs = areaVerts(p, a), q = { ...p, P: Array.from(p.P) }; C.transformVerts(q, vs, f, sym && even(p)); return q; }
/* brings one dimension to its value; returns the changed part or null */
function fix(doc, m) {
  const P = i => doc.parts.find(p => p.id === i); if (m.kind === 'size') { const p = P(m.part); return resize(p, m.axis, m.v, m.anchor || (m.axis === 1 ? '-y' : 'center')); }
  if (m.kind === 'round') { let p = P(m.part); if (!m.area) { for (const i of [0, 1, 2]) if (i !== m.axis) p = resize(p, i, m.v, i === 1 ? '-y' : 'center', true); return p; } const c0 = round(p, m.area, m.axis).c; for (let n = 0; n < 24; n++) { const r = round(p, m.area, m.axis); if (!r || Math.abs(r.d - m.v) < TOL * .2) break; const [j, k] = [0, 1, 2].filter(x => x !== m.axis), mean = (r.size[j] + r.size[k]) / 2, s = [0, 1, 2].map(i => i === m.axis ? 1 : Math.max(.2, Math.min(5, m.v / r.d * mean / r.size[i]))); p = reshape(p, m.area, doc.sym && Math.abs(c0[0]) > 1e-4, q => q.map((x, i) => c0[i] + (x - c0[i]) * s[i])); } return p; }
  let p = P(m.to.part); if (!m.to.area) return shift(p, m.axis, m.v - measure(doc, m)); for (let n = 0; n < 30; n++) { const d = m.v - measure({ ...doc, parts: doc.parts.map(q => q.id === p.id ? p : q) }, m); if (Math.abs(d) < TOL * .2) break; p = reshape(p, m.to.area, doc.sym && !(m.axis === 0 && Math.abs(sideAt(boxOf(p, m.to.area), 'center', 0)) < 1e-4), q => { const r = q.slice(); r[m.axis] += d; return r; }); } return p;
}
const rank = { size: 0, round: 1, gap: 2 };
function solve(doc) { // sizes, then diameters, then distances in the order they were made
  let d = doc; const moved = new Set(), L = (doc.dims || []).slice().sort((a, b) => rank[a.kind] - rank[b.kind]); let off = [];
  for (let n = 0; n < 12; n++) { off = []; for (const m of L) { const v = measure(d, m); if (v === null || Math.abs(v - m.v) < TOL) continue; off.push(m); const p = fix(d, m); d = { ...d, parts: d.parts.map(q => q.id === p.id ? p : q) }; moved.add(m.id); } if (!off.length) break; }
  if (off.length) off = L.filter(m => { const v = measure(d, m); return v !== null && Math.abs(v - m.v) > TOL * 2; }); return { doc: d, off, moved };
}
const nm = (doc, r) => { const p = doc.parts.find(q => q.id === r.part); return (r.area ? `"@${r.area}" on ` : '') + `"${p ? p.name : '?'}"`; }, SIDE = { '-x': 'left side', '+x': 'right side', '-y': 'bottom', '+y': 'top', '-z': 'back', '+z': 'front', center: 'middle' };
function text(doc, m, v = m.v) {
  if (m.kind === 'size') return `${nm(doc, m)} is ${show(doc, v)} ${WORD[m.axis]} (${AX[m.axis]})`; if (m.kind === 'round') return `${nm(doc, m)} has a diameter of ${show(doc, v)}`; const flush = Math.abs(v) < TOL;
  return flush ? `The ${SIDE[m.to.side]} of ${nm(doc, m.to)} lines up with the ${SIDE[m.from.side]} of ${nm(doc, m.from)}${m.from.side === 'center' ? ' along ' + AX[m.axis] : ''}` : `The ${SIDE[m.to.side]} of ${nm(doc, m.to)} is ${show(doc, Math.abs(v))} ${[['left of', 'right of'], ['below', 'above'], ['behind', 'in front of']][m.axis][v > 0 ? 1 : 0]} the ${SIDE[m.from.side]} of ${nm(doc, m.from)}`;
}
const same = (a, b) => a.kind === b.kind && (a.kind === 'gap' ? a.axis === b.axis && a.from.part === b.from.part && a.to.part === b.to.part && a.from.area === b.from.area && a.to.area === b.to.area && (a.to.side === b.to.side || !a.to.area) : a.part === b.part && a.area === b.area && (a.kind === 'round' || a.axis === b.axis));
function place(doc, r, what) { // "Lid.+y", "Lid.center", "Body.@hole.center" or {part, area, side}
  let o = r; if (typeof r === 'string') { const m = /^(.*?)(?:\.@(.+?))?\.([+-][xyz]|center|middle)$/i.exec(r.trim()); o = m ? { part: m[1], area: m[2], side: m[3] } : { part: r, side: 'center' }; } if (!o || typeof o !== 'object') fail(`"${what}" needs a part and a side, such as "Lid.+y" or "Lid.center"`);
  const p = C.findPart(doc, o.part), side = String(o.side || 'center').toLowerCase().replace('middle', 'center'); if (!/^([+-][xyz]|center)$/.test(side)) fail('A side is +x, -x, +y, -y, +z, -z or center'); let area; if (o.area) { const s = C.findSet(p, String(o.area).replace(/^@/, '')); if (!s) fail(`"${p.name}" has no named area "${o.area}"`); area = s.name; } return { part: p.id, side, ...(area ? { area } : {}) };
}
const axisOf = a => { if (a === undefined || a === null) return undefined; const i = AX.indexOf(String(a).toLowerCase().replace(/^[+-]/, '')); if (i < 0) fail('axis is x, y or z'); return i; };
/* {"op":"dimension"}: returns {doc, sel, info} */
function command(doc, c) {
  let dims = (doc.dims || []).slice(); const U = unit(doc); if (c.off) { const all = c.part === undefined && c.from === undefined && c.id === undefined, id = c.part !== undefined ? C.findPart(doc, c.part).id : null, g = c.from !== undefined ? [place(doc, c.from, 'from').part, place(doc, c.to, 'to').part] : null; const keep = dims.filter(m => !(all || (c.id !== undefined ? m.id === c.id : g ? m.kind === 'gap' && m.from.part === g[0] && m.to.part === g[1] : m.part === id || m.kind === 'gap' && (m.from.part === id || m.to.part === id)))); return { doc: { ...doc, dims: keep }, sel: {} }; }
  const add = [], mk = (o, v) => add.push({ ...o, v: v / U }); let part = null;
  if (c.from !== undefined || c.to !== undefined) {
    if (c.from === undefined || c.to === undefined) fail('A distance needs "from" and "to"'); const from = place(doc, c.from, 'from'), to = place(doc, c.to, 'to'); if (from.part === to.part && !to.area) fail('For the size of one part give x, y, z or diameter. Inside one part, "to" must be a named area'); const sa = [to, from].map(q => q.side).find(s => s !== 'center'), ax = axisOf(c.axis) ?? (sa ? AX.indexOf(sa[1]) : undefined); if (ax === undefined) fail('Between two centers the distance needs "axis"'); if ([to, from].some(q => q.side !== 'center' && AX.indexOf(q.side[1]) !== ax)) fail('Both sides must lie on the same axis, such as "+y" and "-y"');
    const v = num(c.mm === undefined ? c.distance === undefined ? 0 : c.distance : c.mm, 'mm'), s = from.side === 'center' ? 1 : from.side[0] === '-' ? -1 : 1; mk({ kind: 'gap', from, to, axis: ax }, v * s); part = to.part; // outward from the "from" side
  } else {
    const p = C.findPart(doc, c.part); part = p.id; const area = c.area ? place(doc, { part: p.id, area: c.area }, 'area').area : undefined, anchor = c.anchor === undefined ? undefined : String(c.anchor).toLowerCase(); if (anchor !== undefined && !/^([+-][xyz]|center)$/.test(anchor)) fail('anchor is a side such as "-y", or "center"');
    if (c.diameter !== undefined) { const v = num(c.diameter, 'diameter'); if (!(v > 0)) fail('The diameter must be above zero'); const r = round(p, area, axisOf(c.axis)); if (!r) fail('That area is not round. Name the inside of a hole or the outside of a round boss'); mk({ kind: 'round', part: p.id, axis: r.axis, ...(area ? { area } : {}) }, v); } else if (area) fail('A named area takes "diameter", or "from" and "to"');
    const S = { x: c.x ?? c.width, y: c.y ?? c.height, z: c.z ?? c.depth }, given = [0, 1, 2].filter(i => S[AX[i]] !== undefined), b = extent(p).size; for (const i of given) if (!(num(S[AX[i]], AX[i]) > 0)) fail('A size must be above zero');
    if (c.proportional && given.length) { const f = num(S[AX[given[0]]]) / U / b[given[0]]; let q = p; for (const i of [0, 1, 2]) q = resize(q, i, b[i] * f, anchor && (anchor === 'center' || AX.indexOf(anchor[1]) === i) ? anchor : i === 1 ? '-y' : 'center', true); doc = { ...doc, parts: doc.parts.map(o => o.id === p.id ? q : o) }; }
    for (const i of given) mk({ kind: 'size', part: p.id, axis: i, ...(anchor && (anchor === 'center' || AX.indexOf(anchor[1]) === i) ? { anchor } : {}) }, num(S[AX[i]], AX[i])); if (!add.length) fail('dimension needs x, y, z, diameter, or "from" and "to" with "mm"');
  }
  let id = Math.max(0, ...dims.map(m => m.id)) + 1; for (const m of add) { dims = dims.filter(o => !same(o, m) && !(m.kind === 'size' && o.kind === 'round' && !o.area && o.part === m.part && o.axis !== m.axis) && !(m.kind === 'round' && !m.area && o.kind === 'size' && o.part === m.part && o.axis !== m.axis)); m.id = id++; }
  const r = solve({ ...doc, dims: dims.concat(add) }); if (r.off.length) { const x = r.off.find(m => !add.includes(m)); fail(x ? `That does not fit with a fixed dimension: ${text(doc, x)}. Change or remove that one first` : `${text(doc, add[0])} cannot be reached${add[0].area ? '. There may not be room for it' : ''}`); }
  for (const p of r.doc.parts) if (!doc.parts.includes(p) && (add.some(m => m.area || m.to && m.to.area)) && SO().inspect(p).cross.length && !SO().inspect(doc.parts.find(q => q.id === p.id)).cross.length) fail('There is no room for that. The shape would run through itself');
  return { doc: { ...r.doc, dims: c.keep ? dims.concat(add) : dims, active: part }, sel: { part }, info: { dims: add.map(m => text(r.doc, m)) } };
}
const GROW = new Set(['extrude', 'combine', 'bridge', 'delete']);
/* after any other command: drop what no longer exists, let go of sizes the command deliberately changed, hold the rest */
function after(doc, r, c) {
  const d = r.doc; if (!d.dims || !d.dims.length || c.op === 'dimension') return r; const released = [], held = [], P = new Set(d.parts.map(p => p.id));
  const L = d.dims.filter(m => { const ids = m.kind === 'gap' ? [m.from.part, m.to.part] : [m.part]; if (!ids.every(i => P.has(i))) { return false; } const v = measure(d, m); if (v === null || m.kind !== 'gap' && GROW.has(c.op) && Math.abs(v - m.v) > TOL) { released.push(text(doc, m)); return false; } return true; });
  const s = solve({ ...d, dims: L }); for (const m of L) if (s.moved.has(m.id) && (m.kind === 'gap' ? m.to.part : m.part) === (r.sel && r.sel.part)) held.push(text(s.doc, m)); return { ...r, doc: { ...s.doc, dims: L }, info: { ...r.info, ...(released.length ? { released } : {}), ...(held.length ? { held } : {}) } };
}
const unmet = doc => (doc.dims || []).filter(m => { const v = measure(doc, m); return v !== null && Math.abs(v - m.v) > TOL * 2; });
root.Dims = { extent, measure, round, command, after, unmet, text, solve, flatEnds };
if (typeof module !== 'undefined') module.exports = root.Dims;
})(typeof globalThis !== 'undefined' ? globalThis : window);
