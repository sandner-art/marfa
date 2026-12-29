/* How a light game model carries its shading without a texture of its own: plain fields, one tone for each facet, shades picked
   from the palette, or a soft run from shadow to light. Corner shadows go into the corner colors, an ink line is a thin dark
   shell around the model. Whatever is chosen, it stays one mesh, one material and one tiny picture that a whole set shares. No DOM. */
(function (root) {
'use strict';
const C = root.Core || require('./core.js'), { V } = C, fail = m => { throw new Error(m); }, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), PA = () => root.Palette || require('./palette.js');
const LOOKS = { plain: { facets: false, unlit: false }, faceted: { facets: true, unlit: false }, steps: { facets: true, unlit: true }, gradient: { facets: false, unlit: false } }, ALIKE = { flat: 'faceted', facets: 'faceted', facet: 'faceted', palette: 'steps', cel: 'steps', toon: 'steps', gradients: 'gradient', smooth: 'plain', none: 'plain', off: 'plain' };
const amount = (v, was, full, what) => { if (v === undefined || v === null) return was; if (v === true) return full; if (v === false) return 0; const x = +v; if (!(x >= 0 && x <= 1)) fail(`"${what}" goes from 0 to 1`); return x; };
/* a light model as asked, over what was there */
function clean(c, was = {}) {
  let look = c.look === undefined ? was.look || 'plain' : String(c.look).toLowerCase(); look = ALIKE[look] || look; if (!LOOKS[look]) fail(`Unknown look "${c.look}". There is ${Object.keys(LOOKS).join(', ')}`); const base = c.look === undefined ? { ...LOOKS[look], ...was } : { ...LOOKS[look], shadow: was.shadow, outline: was.outline, over: was.over };
  if (c.over !== undefined && !['part', 'model'].includes(c.over)) fail('"over" is "part" or "model"'); const o = { look, facets: look === 'steps' || (c.facets === undefined ? base.facets : !!c.facets), unlit: c.unlit === undefined ? base.unlit : !!c.unlit, shadow: amount(c.shadow, base.shadow || 0, .6, 'shadow'), outline: amount(c.outline, base.outline || 0, .5, 'outline'), over: c.over || base.over || 'part' }; return o;
}
const same = o => o.look === 'plain' && !o.facets && !o.unlit && !o.shadow && !o.outline;
const load = x => { try { const o = clean(x || {}); return same(o) ? null : o; } catch (e) { return null; } };
function command(doc, c) {
  const d = { ...doc }; if (c.off) { delete d.low; return { doc: d, sel: {}, info: { note: 'The low-poly pack is plain again' } }; } if (['look', 'facets', 'unlit', 'shadow', 'outline', 'over'].every(k => c[k] === undefined)) fail('lowpoly needs "look": ' + Object.keys(LOOKS).join(', ') + ', or "shadow", "outline", "facets", "unlit"');
  const o = clean(c, doc.low); if (same(o)) delete d.low; else d.low = o; const note = [`Low-poly shading: ${says(o)}. It shows in the low-poly view and goes into the low-poly pack, the rest of the model stays as it is`];
  if (o.look === 'steps') { const l = (root.Game || require('./game.js')).colorsOf(doc).map(x => x.color), pal = doc.palette ? doc.palette.colors : l, alone = l.filter(h => ramp(h, pal).l.length < 2); if (alone.length) note.push(`${alone.slice(0, 5).join(', ')} ${alone.length > 1 ? 'have' : 'has'} no darker or lighter relative in the palette and stay${alone.length > 1 ? '' : 's'} one flat tone. Add shades of it, or grow a palette with "from" and "steps"`); }
  return { doc: d, sel: {}, info: { note: note.join('. ') } };
}
const says = o => [{ plain: 'plain colors', faceted: 'faceted', steps: 'shades from the palette, one for each facet', gradient: `a run from shadow to light over ${o.over === 'model' ? 'the whole model' : 'each part'}` }[o.look], o.facets && !['faceted', 'steps'].includes(o.look) ? 'faceted' : null, o.shadow ? `corner shadows ${o.shadow}` : null, o.outline ? `ink line ${o.outline}` : null, o.unlit ? 'shown without the light of the game' : null].filter(Boolean).join(', ');
const describe = doc => doc.low ? [`LOW-POLY SHADING ${says(doc.low)}`] : [];
/* ---------- shades that a palette has for one of its colors ---------- */
/* the next shade is the color nearest to what the shadow (or the light) would make of this one: darker and a little bluer, or lighter and a little yellower */
function next(h, pal, dir) {
  const P = PA(), [L, c, hu] = P.lch(h), to = dir < 0 ? 285 : 95, d = ((to - hu + 540) % 360) - 180, want = P.from(clamp(L + dir * .14, .05, .98), c * .92, c < .02 ? hu : hu + Math.sign(d) * Math.min(Math.abs(d), 8)); let b = null, bd = .16;
  for (const q of pal) { const l = P.lch(q)[0]; const z = P.lch(q), dh = Math.abs(((z[2] - hu + 540) % 360) - 180); if ((l - L) * dir < .045 || (l - L) * dir > .3 || (c > .05 ? z[1] < c * .5 || dh > 42 : z[1] > .05 + c)) continue; /* a relative, not just any dark color */ const e = P.apart(q, want); if (e < bd) { bd = e; b = q; } } return b;
}
function ramp(h, pal) { const l = [h]; let i = 0; for (let k = 0, x = h; k < 2 && (x = next(x, pal, -1)); k++) { l.unshift(x); i++; } const u = next(h, pal, 1); if (u) l.push(u); return { l, i }; }
/* ---------- the shared picture with a run for each color ---------- */
const CW = 8, CH = 32;
function runs(doc) {
  const P = PA(), l = P.atlas(doc).colors, cols = Math.max(4, 2 ** Math.ceil(Math.log2(Math.sqrt(l.length * 4)))), rows = 2 ** Math.ceil(Math.log2(Math.ceil(l.length / cols))), w = Math.max(cols * CW, rows * CH), px = w, color = new Uint8Array(4 * px * px).fill(255);
  l.forEach((h, k) => { const [L, c, hu] = P.lch(h), lean = (to, by) => { const d = ((to - hu + 540) % 360) - 180; return c < .02 ? 0 : Math.sign(d) * Math.min(Math.abs(d), by); }, lo = [L * .62, c * .92, lean(285, 16)], hi = [L + (.97 - L) * .45, c * .85, lean(95, 12)]; for (let y = 0; y < CH; y++) { const t = 1 - y / (CH - 1), z = t < .6 ? lo : hi, s = t < .6 ? 1 - t / .6 : (t - .6) / .4, q = parseInt((Math.abs(t - .6) <= .5 / (CH - 1) ? h : P.from(L + (z[0] - L) * s, c + (z[1] - c) * s, hu + z[2] * s)).slice(1), 16); for (let x = 0; x < CW; x++) { const i = 4 * ((px - 1 - (Math.floor(k / cols) * CH + y)) * px + (k % cols) * CW + x); color[i] = q >> 16; color[i + 1] = q >> 8 & 255; color[i + 2] = q & 255; } } });
  const ix = new Map(l.map((h, k) => [h, k])); return { px, color, colors: l, smooth: true, at: (h, t = .6) => { let k = ix.get(h); if (k === undefined) k = ix.get(P.nearest(h, l).c); return [(k % cols + .5) * CW / px, (Math.floor(k / cols) * CH + .5 + (1 - clamp(t)) * (CH - 1)) / px]; } };
}
const atlas = doc => doc.low && doc.low.look === 'gradient' ? runs(doc) : PA().atlas(doc);
/* ---------- the mesh ---------- */
const DIR = Array.from({ length: 40 }, (_, i) => { const u = (i + .5) / 40, a = i * 2.399963, r = Math.sqrt(u); return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)]; }), SUN = V.norm([.38, .8, .46]);
/* how much of the open sky a place misses, 0..1. A place inside another part counts as dark */
function sky(list) {
  const B = root.Bake || require('./bake.js'), a = [], b = []; for (const g of list) for (let i = 0; i < g.ix.length; i += 3) { const p = [0, 1, 2].map(j => g.ix[i + j] * 3); for (const j of [0, 1, 2]) a.push(g.P[p[j]], g.P[p[j] + 1], g.P[p[j] + 2]); for (const j of [0, 2, 1]) b.push(g.P[p[j]], g.P[p[j] + 1], g.P[p[j] + 2]); }
  const mn = [0, 1, 2].map(d => Math.min(...list.map(g => g.mn[d]))), mx = [0, 1, 2].map(d => Math.max(...list.map(g => g.mx[d]))), size = V.dist(mn, mx) || 1, far = size * .1, eps = size * 2e-4, out = B.shadows(Float32Array.from(a)), ins = B.shadows(Float32Array.from(b));
  return (p, n) => { const o = V.add(p, V.mul(n, eps)), t = V.norm(V.cross(Math.abs(n[1]) < .9 ? [0, 1, 0] : [1, 0, 0], n)), s = V.cross(n, t); let k = 0, inn = 0; for (let i = 0; i < DIR.length; i++) { const [x, y, z] = DIR[i], d = V.add(V.add(V.mul(t, x), V.mul(s, y)), V.mul(n, z)); if (i % 8 === 3) { const f = out(...o, ...d, 4 * size), q = ins(...o, ...d, 4 * size); if (q < f) inn++; } k += 1 - out(...o, ...d, far) / far; } return inn >= 3 ? .5 : clamp(k / DIR.length * 1.25); };
}
/* list: the pieces of the model, each { P, N, U, ix, q: the facet of each triangle, hex, sk }. Gives them back shaded */
function apply(list, doc, A) {
  const o = doc.low || clean({}); if (same(o) || !list.length) return list; const pal = doc.palette ? doc.palette.colors : A.colors, S = o.shadow ? sky(list) : null, at = (a, i) => [a[3 * i], a[3 * i + 1], a[3 * i + 2]], lo = Math.min(...list.map(g => g.mn[1])), hi = Math.max(...list.map(g => g.mx[1])), RM = new Map(), dark = o.shadow * .8, tint = [.84, 1, .93];
  const res = list.map(g => { let { n, P, N, ix, sk } = g; const F = new Map(); for (let i = 0; i < ix.length; i += 3) { const k = g.q[i / 3], l = F.get(k); l ? l.push(i) : F.set(k, [i]); }
    const faces = [...F.values()].map(l => { let nn = [0, 0, 0]; const vs = [...new Set(l.flatMap(i => [ix[i], ix[i + 1], ix[i + 2]]))]; for (const i of l) nn = V.add(nn, V.cross(V.sub(at(P, ix[i + 1]), at(P, ix[i])), V.sub(at(P, ix[i + 2]), at(P, ix[i])))); const len = V.len(nn); return { l, vs, n: len > 0 ? V.mul(nn, 1 / len) : at(N, ix[l[0]]), c: V.mul(vs.reduce((s, v) => V.add(s, at(P, v)), [0, 0, 0]), 1 / vs.length) }; });
    let from = Array.from({ length: n }, (_, i) => i); if (o.facets) { from = []; const J = new Uint32Array(ix.length); for (const f of faces) { const m = new Map(); for (const v of f.vs) { m.set(v, from.length); from.push(v); } for (const i of f.l) for (let j = 0; j < 3; j++) J[i + j] = m.get(ix[i + j]); f.own = f.vs.map(v => m.get(v)); } ix = J; } else for (const f of faces) f.own = f.vs;
    const m = from.length, P2 = new Float32Array(3 * m), N2 = new Float32Array(3 * m), U = new Float32Array(2 * m), dim = S ? new Float32Array(m) : null, cnt = S ? new Uint16Array(m) : null; from.forEach((v, i) => { for (let d = 0; d < 3; d++) { P2[3 * i + d] = P[3 * v + d]; N2[3 * i + d] = N[3 * v + d]; } }); if (o.facets) for (const f of faces) for (const i of f.own) N2.set(f.n, 3 * i);
    if (S && o.look !== 'steps') for (const f of faces) for (const i of f.own) { dim[i] += S(V.add(V.mul(at(P2, i), .86), V.mul(f.c, .14)), f.n); cnt[i]++; } if (S) for (let i = 0; i < m; i++) dim[i] /= cnt[i] || 1;
    if (o.look === 'steps') { let r = RM.get(g.hex); if (!r) RM.set(g.hex, r = ramp(g.hex, pal)); for (const f of faces) { const s = V.dot(f.n, SUN), k = (s > .7 ? 1 : s > -.12 ? 0 : -1) - (S ? Math.round([f.c, ...f.vs.map(v => V.lerp(f.c, at(P, v), .55))].map(p => S(p, f.n)).sort((a, b) => a - b)[f.vs.length + 1 >> 2] /* mostly free is free */ * o.shadow * 2.6) : 0), u = A.at(r.l[clamp(r.i + k, 0, r.l.length - 1)]); for (const i of f.own) U.set(u, 2 * i); } }
    else { const y0 = o.over === 'model' ? lo : g.mn[1], y1 = o.over === 'model' ? hi : g.mx[1]; for (let i = 0; i < m; i++) U.set(A.at(g.hex, A.smooth ? (P2[3 * i + 1] - y0) / (y1 - y0 || 1) : undefined), 2 * i); }
    let K = null; if (S && o.look !== 'steps') { K = new Float32Array(3 * m); for (let i = 0; i < m; i++) for (let d = 0; d < 3; d++) K[3 * i + d] = 1 - clamp(dim[i]) * dark * tint[d]; }
    return { ...g, n: m, P: P2, N: N2, U, K, ix, sk: sk ? { J: pickN(sk.J, from, 4, Uint16Array), W: pickN(sk.W, from, 4, Float32Array) } : null }; });
  if (o.outline) { const size = V.dist([0, 1, 2].map(d => Math.min(...list.map(g => g.mn[d]))), [0, 1, 2].map(d => Math.max(...list.map(g => g.mx[d])))), w = size * .012 * o.outline, ink = A.colors.reduce((a, b) => PA().lch(b)[0] < PA().lch(a)[0] ? b : a), iu = A.at(ink, 0), some = res.some(g => g.K); for (const g of list) res.push(hull(g, w, iu, some)); }
  return res;
}
const pickN = (a, from, k, T) => { const o = new T(k * from.length); from.forEach((v, i) => { for (let d = 0; d < k; d++) o[k * i + d] = a[k * v + d]; }); return o; };
/* the same piece a little larger and inside out, so only its rim shows. Corners share one direction, or the line would break at sharp edges */
function hull(g, w, u, some) {
  const key = i => [0, 1, 2].map(d => Math.round(g.P[3 * i + d] / (w * .01))).join(), M = new Map(), of = [], first = []; for (let i = 0; i < g.n; i++) { const k = key(i); let j = M.get(k); if (j === undefined) { M.set(k, j = first.length); first.push(i); } of.push(j); } const n = first.length, dir = first.map(() => []), P = new Float32Array(3 * n), N = new Float32Array(3 * n), U = new Float32Array(2 * n), at = i => [g.P[3 * i], g.P[3 * i + 1], g.P[3 * i + 2]], ix = [];
  for (let i = 0; i < g.ix.length; i += 3) { const t = [0, 1, 2].map(j => g.ix[i + j]), c = V.cross(V.sub(at(t[1]), at(t[0])), V.sub(at(t[2]), at(t[0]))), l = V.len(c); const s = t.map(v => of[v]); if (new Set(s).size === 3) ix.push(s[0], s[2], s[1]); if (l > 0) for (const v of s) if (!dir[v].some(d => V.dot(d, c) > .995 * l)) dir[v].push(V.mul(c, 1 / l)); }
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) { let s = dir[i].reduce(V.add, [0, 0, 0]); s = V.len(s) > 1e-6 ? V.norm(s) : [0, 1, 0]; const k = Math.min(1.8, 1 / Math.max(.3, Math.min(1, ...dir[i].map(d => V.dot(d, s))))); for (let d = 0; d < 3; d++) { const x = g.P[3 * first[i] + d] + s[d] * w * k; P[3 * i + d] = x; N[3 * i + d] = -s[d]; mn[d] = Math.min(mn[d], P[3 * i + d]); mx[d] = Math.max(mx[d], P[3 * i + d]); } U.set(u, 2 * i); }
  return { ...g, n, P, N, U, K: some ? new Float32Array(3 * n).fill(1) : null, ix: Uint32Array.from(ix), sk: g.sk ? { J: pickN(g.sk.J, first, 4, Uint16Array), W: pickN(g.sk.W, first, 4, Float32Array) } : null, mn, mx, ink: true };
}
root.Lowpoly = { command, load, describe, atlas, apply, ramp, clean, says, LOOKS }; if (typeof module !== 'undefined' && module.exports) module.exports = root.Lowpoly;
})(typeof globalThis !== 'undefined' ? globalThis : this);
