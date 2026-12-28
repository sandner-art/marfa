/* How evenly a surface runs. Along every row of edges the surface turns a little at each point. On a calm surface that turn changes
   slowly; a dent or a bump makes it swing up and down from one point to the next. The swing is counted, in degrees. A shape with
   few or many faces, large or small, gets a comparable number, and wanted forms such as a nose count little: they span several rows. No DOM. */
(function (root) {
const C = root.Core || require('./core.js'), V = C.V, pt = (P, i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
/* the rows of edges that run straight on through points with four faces, cut where a sharp line crosses */
function rows(p) {
  const E = C.adj(p.F).E, near = new Map(), nx = (v, k) => { let s = near.get(v); if (!s) near.set(v, s = new Set()); s.add(k); }; for (const k of E.keys()) { nx(C.kA(k), k); nx(C.kB(k), k); }
  const sharp = k => (p.C.get(k) || 0) > 0, end = v => [...near.get(v)].some(k => E.get(k).length === 1), over = (k, v) => { /* the edge across the point, sharing no face */ const n = near.get(v); if (n.size !== 4 || end(v)) return null; const f = new Set(E.get(k).map(e => Array.isArray(e) ? e[0] : e)); for (const q of n) if (q !== k && !E.get(q).some(e => f.has(Array.isArray(e) ? e[0] : e))) return q; return null; };
  const side = v => k => [...near.get(v)].some(q => q !== k && sharp(q)), done = new Set(), out = [];
  for (const k0 of E.keys()) { if (done.has(k0)) continue; done.add(k0); const go = (k, v) => { const l = [v]; for (;;) { const q = over(k, v); if (q === null || done.has(q)) return { l, shut: q !== null && q === k0 }; done.add(q); v = C.kA(q) === v ? C.kB(q) : C.kA(q); l.push(v); k = q; } }; const a = go(k0, C.kB(k0)); if (a.shut) { a.l.pop(); out.push({ v: [C.kA(k0), ...a.l], closed: true, cut: null }); } else { const b = go(k0, C.kA(k0)); out.push({ v: [...b.l.reverse(), ...a.l], closed: false }); } }
  for (const r of out) { const n = r.v.length; r.hard = r.v.map((v, i) => { const a = r.v[(i + 1) % n], b = r.v[(i + n - 1) % n], own = new Set([C.ek(v, a), C.ek(v, b)]); return [...near.get(v)].some(q => !own.has(q) && sharp(q)); }); }
  return out;
}
function measure(p) {
  if (p.F.some(f => f.length !== 4) || p.F.length < 24) return null; const L = C.limitVerts(p), N = C.vertNormals(p.P, p.F), worst = new Float64Array(p.P.length / 3); let sum = 0, n = 0;
  for (const r of rows(p)) { const m = r.v.length; if (m < 5) continue; const X = r.v.map(v => pt(L, v)), at = i => r.closed ? (i + m) % m : i < 0 || i >= m ? -1 : i;
    const bend = X.map((x, i) => { const a = at(i - 1), b = at(i + 1); if (a < 0 || b < 0 || r.hard[i]) return null; const u = V.sub(x, X[a]), w = V.sub(X[b], x), lu = V.len(u), lw = V.len(w); if (lu < 1e-9 || lw < 1e-9) return null; const q = V.norm(pt(N, r.v[i])), g = V.sub(V.mul(u, 1 / lu), V.mul(w, 1 / lw)); return { k: 2 * V.dot(g, q) / (lu + lw), l: (lu + lw) / 2 }; });
    const off = bend.map((e, i) => { const a = bend[at(i - 1)], b = bend[at(i + 1)]; return e && a && b ? (e.k - (a.k + b.k) / 2) * Math.min(e.l, a.l, b.l) : null; });
    off.forEach((e, i) => { if (e === null) return; const a = off[at(i - 1)], b = off[at(i + 1)]; let z = 0; for (const q of [a, b]) if (q !== null && q !== undefined && q * e < 0) z = Math.max(z, Math.min(Math.abs(q), Math.abs(e))); z *= 180 / Math.PI; sum += z * z; n++; worst[r.v[i]] = Math.max(worst[r.v[i]], z); }); }
  if (!n) return null; const l = Array.from(worst.keys()).filter(i => worst[i] > 0).sort((a, b) => worst[b] - worst[a]), size = V.len(C.bounds(p.P).size), spots = []; for (const i of l) { const q = pt(L, i); if (spots.every(s => V.dist(s.at, q) > size * .08)) spots.push({ at: q, deg: worst[i], v: i }); if (spots.length === 6) break; }
  return { swing: Math.sqrt(sum / n), points: n, spots, worst };
}
/* the places that stand out from an otherwise calm part: a dent, a kink, a seam that does not flow */
const last = new WeakMap(); function of(p) { let e = last.get(p.P); if (!e || e.F !== p.F || e.C !== p.C) last.set(p.P, e = { F: p.F, C: p.C, m: measure(p) }); return e.m; }
function dents(p) { if (p.face || p.F.length < 100 || root.Solid && root.Solid.strands && root.Solid.strands(p)) return []; const m = of(p); return m ? m.spots.filter(s => s.deg > 20 && s.deg > 6 * m.swing) : []; }
root.Flow = { rows, measure, of, dents }; if (typeof module !== 'undefined' && module.exports) module.exports = root.Flow;
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : globalThis);
