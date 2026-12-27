/* Join, cut and overlap. Both parts are measured as signed distance on a grid, combined (optionally
   with a soft blend), and rebuilt by dual contouring: one point per surface sheet in each grid cell and one
   quad per crossed grid edge. The result is closed and all quads, with sharp edges kept as creases. No DOM. */
(function (root) {
'use strict';
const C = root.Core || require('./core.js'), S3 = root.Solid || require('./solid.js'), { closest } = S3, { V, pt, ek, kA, kB, INF } = C;
const CAP = 5e5;
/* Soft creases (fillets). One finer than the working grid cannot be sampled: it would come out wavy. Such an edge is
   combined as a sharp one and gets its rounding back afterwards, with the same radius. Wider ones are simply part of the surface. */
function harden(p, h) {
  const { t, pos } = C.evaluate(p, 2), E = C.adj(p.F).E, run = (x, y) => { const c = t.chains[t.base.map.get(ek(x, y))]; let l = 0; for (let i = 1; i < c.length; i++) l += V.dist(pt(pos, c[i - 1]), pt(pos, c[i])); return l; }, K = new Map(p.C), fil = new Map(), at = new Map();
  for (const [k, s] of p.C) { if (s >= INF || s < 1 || kA(k) === kB(k) || !E.get(k) || E.get(k).length !== 2) continue; const w = across(p.F, E.get(k), kA(k), kB(k), run); fil.set(k, { s, R: w / 2 ** s }); }
  // neighbours along one crease decide together, so a line never changes its mind halfway
  const up = new Map([...fil.keys()].map(k => [k, k])), root = k => { while (up.get(k) !== k) k = up.get(k); return k; }; for (const k of fil.keys()) for (const v of [kA(k), kB(k)]) { const l = at.get(v); l ? l.push(k) : at.set(v, [k]); } for (const l of at.values()) if (l.length === 2) up.set(root(l[0]), root(l[1]));
  const low = new Map(); for (const [k, f] of fil) { const q = root(k); low.set(q, Math.min(low.has(q) ? low.get(q) : 1e9, f.R)); } for (const k of [...fil.keys()]) if (low.get(root(k)) < 2.2 * h) K.set(k, INF); else fil.delete(k); return { ...p, C: K, fil };
}
function solid(part, L) { // triangles of the finished surface
  const { t, pos } = C.evaluate(part, L), q = t.last.fv, n = q.length / 4, T = new Float64Array(n * 18); let k = 0;
  for (let i = 0; i < n; i++) for (const o of [0, 1, 2, 0, 2, 3]) { const v = 3 * q[4 * i + o]; T[k++] = pos[v]; T[k++] = pos[v + 1]; T[k++] = pos[v + 2]; }
  // patches: regions of faces walled in by creases. creases also come along as polylines
  const F = part.F, sh = e => { const s = part.C.get(e) || 0; return s >= INF ? INF : 0; }, up = F.map((_, i) => i), root = x => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; }, adj = C.adj(F).E; for (const [e, l] of adj) if (l.length === 2 && sh(e) < 1) up[root(l[0])] = root(l[1]);
  T.patch = new Int32Array(n * 2); for (let i = 0; i < n; i++) T.patch[2 * i] = T.patch[2 * i + 1] = root(t.parent[i]); T.lines = [];
  // openings are stopped up with a lid while combining; its faces carry their own label, so it can be taken off again
  const caps = [], capOf = new Map(), nx = new Map(); for (const f of F) for (let i = 0; i < f.length; i++) { const x = f[i], y = f[(i + 1) % f.length]; if (adj.get(ek(x, y)).length === 1) nx.set(x, y); } while (nx.size) { const l = []; let x = nx.keys().next().value; while (nx.has(x)) { const y = nx.get(x); nx.delete(x); l.push([x, y]); capOf.set(ek(x, y), CAP + caps.length); x = y; } caps.push(l); }
  t.chains.forEach((ch, e) => { const a = t.base.ev0[e], b = t.base.ev1[e], k = ek(a, b), l = adj.get(k), s = l.length === 1 ? INF : sh(k), fl = part.fil && part.fil.get(k); if (s < 1) return; const p = ch.map(v => [pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]]); let len = 0; for (let i = 1; i < p.length; i++) len += V.dist(p[i - 1], p[i]); T.lines.push({ a: root(l[0]), b: l.length === 1 ? capOf.get(k) : root(l[1]), s, R: fl ? fl.R : 0, len, p }); });
  if (caps.length) { const X = [], PT = Array.from(T.patch); caps.forEach((lp, c) => { const ring = []; lp.forEach(([x, y]) => { let ch = t.chains[t.base.map.get(ek(x, y))]; if (ch[0] !== x) ch = ch.slice().reverse(); for (let i = 0; i < ch.length - 1; i++) ring.push([pos[3 * ch[i]], pos[3 * ch[i] + 1], pos[3 * ch[i] + 2]]); }); const m = V.mul(ring.reduce(V.add), 1 / ring.length); ring.forEach((q, i) => { const z = ring[(i + 1) % ring.length]; X.push(...z, ...q, ...m); PT.push(CAP + c); }); }); const T2 = new Float64Array(T.length + X.length); T2.set(T); T2.set(X, T.length); T2.patch = Int32Array.from(PT); T2.lines = T.lines; return T2; }
  return T;
}
/* how far the faces beside an edge reach: the rounding of a soft crease is a fraction of this */
function across(F, l, a, b, len, mean) { let m = Infinity, t = 0; for (const f of l) { const q = F[f], n = q.length, i = q.indexOf(a), j = q.indexOf(b), [x, y] = q[(i + 1) % n] === b ? [q[(i + n - 1) % n], q[(j + 1) % n]] : [q[(i + 1) % n], q[(j + n - 1) % n]]; const w = (len(a, x) + len(b, y)) / 2; m = Math.min(m, w); t += w / l.length; } return mean ? t : m; }
function triN(T, o) { return V.norm(V.cross([T[o + 3] - T[o], T[o + 4] - T[o + 1], T[o + 5] - T[o + 2]], [T[o + 6] - T[o], T[o + 7] - T[o + 1], T[o + 8] - T[o + 2]])); }
function field(T, g, band) { // signed distance near the surface; far points only carry a sign
  const [nx, ny, nz] = g.n, N = nx * ny * nz, D = new Float32Array(N).fill(1e9), I = new Int32Array(N).fill(-1), cnt = new Int16Array(N), c = [0, 0, 0], p = [0, 0, 0], h = g.h, O = g.o, B = Math.ceil(band / h);
  for (let o = 0; o < T.length; o += 9) {
    const lo = [0, 0, 0], hi = [0, 0, 0]; for (let d = 0; d < 3; d++) { const a = Math.min(T[o + d], T[o + 3 + d], T[o + 6 + d]), b = Math.max(T[o + d], T[o + 3 + d], T[o + 6 + d]); lo[d] = Math.max(0, Math.ceil((a - O[d]) / h - B)); hi[d] = Math.min(g.n[d] - 1, Math.floor((b - O[d]) / h + B)); }
    for (let k = lo[2]; k <= hi[2]; k++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) { p[0] = O[0] + i * h; p[1] = O[1] + j * h; p[2] = O[2] + k * h; const e = closest(T, o, p, c), q = (k * ny + j) * nx + i; if (e < D[q]) { D[q] = e; I[q] = o; } }
    // crossings of rays along x, tilted by a hair so they never graze an edge
    const y0 = T[o + 1], z0 = T[o + 2], y1 = T[o + 4], z1 = T[o + 5], y2 = T[o + 7], z2 = T[o + 8], det = (y1 - y0) * (z2 - z0) - (y2 - y0) * (z1 - z0); if (Math.abs(det) < 1e-18) continue;
    for (let k = Math.max(0, Math.ceil((Math.min(z0, z1, z2) - O[2]) / h - 1)); k <= Math.min(nz - 1, (Math.max(z0, z1, z2) - O[2]) / h + 1); k++) for (let j = Math.max(0, Math.ceil((Math.min(y0, y1, y2) - O[1]) / h - 1)); j <= Math.min(ny - 1, (Math.max(y0, y1, y2) - O[1]) / h + 1); j++) { const y = O[1] + j * h + 1.37e-6 * g.s, z = O[2] + k * h + 2.71e-6 * g.s, u = ((y - y0) * (z2 - z0) - (y2 - y0) * (z - z0)) / det, w = ((y1 - y0) * (z - z0) - (y - y0) * (z1 - z0)) / det; if (u < 0 || w < 0 || u + w > 1) continue; const x = T[o] + u * (T[o + 3] - T[o]) + w * (T[o + 6] - T[o]), i = Math.max(0, Math.ceil((x - O[0]) / h)); if (i < nx) cnt[(k * ny + j) * nx + i] += det > 0 ? 1 : -1; }
  }
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) { let s = 0; for (let i = 0; i < nx; i++) { const q = (k * ny + j) * nx + i; s += cnt[q]; D[q] = Math.min(Math.sqrt(D[q]), band * 4) * (s !== 0 ? -1 : 1); } } return { D, I, T };
}
const mixes = { // returns value and how much of each side's normal to use
  join: (a, b, r) => { if (r > 0) { const h = Math.max(0, Math.min(1, .5 + (b - a) / (2 * r))); return [b + (a - b) * h - r * h * (1 - h), h, 1 - h]; } return a < b ? [a, 1, 0] : [b, 0, 1]; },
  cut: (a, b, r) => { const m = mixes.join(-a, b, r); return [-m[0], m[1], -m[2]]; },
  overlap: (a, b, r) => { const m = mixes.join(-a, -b, r); return [-m[0], m[1], m[2]]; }
};
/* Folds the distances to all parts into one, with the share each part has in it. A tool and its mirror twin count as one shape. */
function folder(op, blend, twin) {
  const n = twin.length, W = new Float64Array(n), sg = op === 'cut' ? -1 : 1;
  // surfaces that run alongside each other are not a seam: there the soft zone fades out, or it would swell the shape
  const zone = (N, f, j) => { if (!blend) return 0; let r = blend; if (N) { const b = N(j); if (b) { let x = 0, y = 0, z = 0; for (let i = 0; i < f; i++) if (W[i]) { const a = N(i); if (a) { x += a[0] * W[i]; y += a[1] * W[i]; z += a[2] * W[i]; } } const l = Math.hypot(x, y, z) || 1, c = sg * (x * b[0] + y * b[1] + z * b[2]) / l; r *= Math.min(1, Math.max(0, (.97 - c) / .5)); } } return r; };
  return (D, N) => { let v = D[0]; W.fill(0); W[0] = 1; for (let f = 1; f < n; f++) { if (op === 'overlap' && twin[f] >= 0) continue; let u = D[f], j = f; if (op === 'overlap') for (let t = f + 1; t < n; t++) if (twin[t] === f && D[t] < u) { u = D[t]; j = t; } const x = mixes[op](v, u, blend && Math.abs(v - sg * u) < 4 * blend ? zone(N, f, j) : 0); v = x[0]; for (let i = 0; i < f; i++) W[i] *= x[1]; for (let i = f; i < n; i++) W[i] *= x[1]; W[j] += x[2]; } return { v, W }; };
}
function solve3(A, b) { const d = (a, b, c) => V.dot(a, V.cross(b, c)), D = d(A[0], A[1], A[2]); return [d(b, A[1], A[2]), d(A[0], b, A[2]), d(A[0], A[1], b)].map(x => x / D); }
function contour(As, Bs, op, blend, g) {
  const [nx, ny, nz] = g.n, h = g.h, band = Math.max(2.2 * h, blend * 1.5 + h), fs = [field(As, g, band), ...Bs.map(T => field(T, g, band))], N = nx * ny * nz, F = new Float32Array(N), id = (i, j, k) => (k * ny + j) * nx + i, fold = folder(op, blend, g.twin), DD = new Float64Array(fs.length), node = [0, 0, 0], tm = [0, 0, 0];
  const slope = q => f => { const o = fs[f].I[q]; if (o < 0) return null; node[0] = g.o[0] + q % nx * h; node[1] = g.o[1] + (Math.floor(q / nx) % ny) * h; node[2] = g.o[2] + Math.floor(q / (nx * ny)) * h; closest(fs[f].T, o, node, tm); const s = V.sub(node, tm), l = V.len(s); return l < 1e-6 ? triN(fs[f].T, o) : V.mul(s, (fs[f].D[q] < 0 ? -1 : 1) / l); };
  for (let q = 0; q < N; q++) { for (let f = 0; f < fs.length; f++) DD[f] = fs[f].D[q]; const v = fold(DD, blend && slope(q)).v; F[q] = v === 0 ? 1e-7 : v; }
  const xyz = q => [g.o[0] + q % nx * h, g.o[1] + (Math.floor(q / nx) % ny) * h, g.o[2] + Math.floor(q / (nx * ny)) * h], tmp = [0, 0, 0];
  const at = (f, p, q0, q1) => { let b = Infinity, o = -1; for (const q of [q0, q1]) { const t = f.I[q]; if (t < 0) continue; const e = closest(f.T, t, p, tmp); if (e < b - 1e-14) { b = e; o = t; } } if (o < 0) return null; closest(f.T, o, p, tmp); const n = triN(f.T, o), s = V.sub(p, tmp); const sd = V.dot(s, n), l = Math.sqrt(b); return { o, d: Math.abs(sd) < 1e-9 ? 0 : Math.sign(sd) * l, n, g: l < 1e-6 ? n : V.mul(s, Math.sign(sd) / l) }; };
  const cross = new Map(), hit = (a, b) => { const k = a * 3 + (b - a === 1 ? 0 : b - a === nx ? 1 : 2); let r = cross.get(k); if (r) return r; const pa = xyz(a), pb = xyz(b), va = F[a], vb = F[b]; let t = va / (va - vb), n = null, lab = 0, t0 = 0, t1 = 1; const dir = V.sub(pb, pa);
    for (let it = 0; it < 9; it++) { const p = V.lerp(pa, pb, t); const ms = fs.map(f => at(f, p, a, b)); ms.forEach((q, f) => DD[f] = q ? q.d : fs[f].D[a]); const { v, W } = fold(DD, blend && (f => ms[f] && ms[f].g)); let nn = [0, 0, 0], src = 0; ms.forEach((q, f) => { if (q && W[f]) nn = V.add(nn, V.mul(q.n, W[f])); if (Math.abs(W[f]) > Math.abs(W[src])) src = f; }); const tri = ms[src] ? ms[src].o : -1; n = nn; lab = src * 1e6 + (tri < 0 ? 0 : fs[src].T.patch[tri / 9]); if (Math.abs(v) < 1e-7 * g.s) break; if (v < 0 === va < 0) t0 = t; else t1 = t; const s = V.dot(n, dir), x = t - v / s; t = it < 6 && Math.abs(s) > .05 * h && x > t0 && x < t1 ? x : (t0 + t1) / 2; }
    r = { p: V.lerp(pa, pb, t), n: V.norm(n), lab }; cross.set(k, r); return r; };
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], ei = {}; E.forEach(([a, b], i) => ei[a * 8 + b] = ei[b * 8 + a] = i); const FC = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]];
  const P = [], quads = [], labs = [], cellE = new Map(), lim = [], off = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const b = id(i, j, k); let m = 0; for (let c = 0; c < 8; c++) if (F[b + off[c]] < 0) m |= 1 << c; if (!m || m === 255) continue; const uf = Array.from({ length: 12 }, (_, i) => i), fd = x => { while (uf[x] !== x) x = uf[x]; return x; }, on = e => (m >> E[e][0] & 1) !== (m >> E[e][1] & 1);
    for (const f of FC) { const es = f.map((c, q) => ei[c * 8 + f[(q + 1) % 4]]).map((e, q) => [e, q]).filter(([e]) => on(e)); if (es.length === 2) uf[fd(es[0][0])] = fd(es[1][0]); else if (es.length === 4) f.forEach((c, q) => { if (m >> c & 1) uf[fd(ei[c * 8 + f[(q + 1) % 4]])] = fd(ei[c * 8 + f[(q + 3) % 4]]); }); }
    const grp = new Map(); for (let e = 0; e < 12; e++) if (on(e)) { const r = fd(e), l = grp.get(r); l ? l.push(e) : grp.set(r, [e]); }
    grp.forEach(es => { const H = es.map(e => hit(b + off[E[e][0]], b + off[E[e][1]])); let c = [0, 0, 0]; for (const x of H) c = V.add(c, V.mul(x.p, 1 / H.length)); const A = [[.03, 0, 0], [0, .03, 0], [0, 0, .03]], r = [0, 0, 0]; for (const x of H) { const d = V.dot(x.n, V.sub(x.p, c)); for (let a = 0; a < 3; a++) { r[a] += x.n[a] * d; for (let z = 0; z < 3; z++) A[a][z] += x.n[a] * x.n[z]; } } let q = V.add(c, solve3(A, r)); const lo = xyz(b); q = q.map((x, d) => isFinite(x) ? Math.max(lo[d] + h * .02, Math.min(lo[d] + h * .98, x)) : c[d]); const v = P.length / 3; P.push(...q); lim.push(H); for (const e of es) cellE.set(b * 12 + e, v); });
  }
  const dirs = [[1, 0, nx, nx * ny, [3, 2, 1, 0]], [nx, 4, nx * ny, 1, [7, 6, 5, 4]], [nx * ny, 8, 1, nx, [11, 10, 9, 8]]];
  // the four cells round a grid edge, in order; which local edge it is in each of them
  const loc = [[[0, 0, 0], 0], [[0, 1, 0], 1], [[0, 1, 1], 3], [[0, 0, 1], 2]], locY = [[[0, 0, 0], 4], [[0, 0, 1], 6], [[1, 0, 1], 7], [[1, 0, 0], 5]], locZ = [[[0, 0, 0], 8], [[1, 0, 0], 9], [[1, 1, 0], 11], [[0, 1, 0], 10]];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = id(i, j, k), l = [i, j, k]; [loc, locY, locZ].forEach((L, d) => { if (l[d] + 1 >= g.n[d]) return; const b = a + dirs[d][0]; if (F[a] < 0 === F[b] < 0) return; const q = L.map(([o, e]) => cellE.get((a - o[0] - o[1] * nx - o[2] * nx * ny) * 12 + e)); if (q.includes(undefined)) return; quads.push(F[a] < 0 ? q : q.slice().reverse()); labs.push(hit(a, b).lab); }); }
  let M = null; if (g.sym) { const ex = E.map(([a, b]) => ei[(a ^ 1) * 8 + (b ^ 1)]); M = new Int32Array(P.length / 3).fill(-1); cellE.forEach((v, key) => { const e = key % 12, b = (key - e) / 12, i = b % nx, m = cellE.get((b - i + (nx - 2 - i)) * 12 + ex[e]); if (m !== undefined) M[v] = m; }); }
  return { P, F: quads, H: lim, M, labs };
}
/* The exact surfaces, for sliding points onto them: nearest point on any patch of any source part */
function sources(Ts, op, blend, h, twin) {
  const fold = folder(op, blend, twin);
  const B = Ts.map(T => { const m = new Map(), key = (i, j, k) => (i + 512) * 1048576 + (j + 512) * 1024 + k + 512, w = 2 * h; for (let o = 0; o < T.length; o += 9) { const l = [0, 1, 2].map(d => Math.floor(Math.min(T[o + d], T[o + 3 + d], T[o + 6 + d]) / w)), u = [0, 1, 2].map(d => Math.floor(Math.max(T[o + d], T[o + 3 + d], T[o + 6 + d]) / w)); for (let i = l[0]; i <= u[0]; i++) for (let j = l[1]; j <= u[1]; j++) for (let k = l[2]; k <= u[2]; k++) { const q = key(i, j, k), a = m.get(q); a ? a.push(o) : m.set(q, [o]); } } return { m, key, w }; });
  const near = (f, patch, p) => { const T = Ts[f], { m, key, w } = B[f], c = p.map(x => Math.floor(x / w)), tmp = [0, 0, 0]; let b = 1e9, o = -1, q = null; for (let r = 1; r <= 2 && o < 0; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) { const l = m.get(key(c[0] + i, c[1] + j, c[2] + k)); if (l) for (const t of l) { if (patch >= 0 && T.patch[t / 9] !== patch) continue; const e = closest(T, t, p, tmp); if (e < b) { b = e; o = t; q = tmp.slice(); } } } if (o < 0) return null; const n = triN(T, o), s = V.sub(p, q), d = Math.sqrt(b); return { q, n, d: d < 1e-10 ? 0 : (V.dot(s, n) < 0 ? -d : d), g: d > 1e-6 ? V.mul(s, 1 / d) : n }; };
  const line = (l1, l2, p) => { let b = 1e9, r = null; for (const L of Ts[Math.floor(l1 / 1e6)].lines) { const a = l1 % 1e6, c = l2 % 1e6; if (!(L.a === a && L.b === c || L.a === c && L.b === a)) continue; for (let i = 1; i < L.p.length; i++) { const u = V.sub(L.p[i], L.p[i - 1]), t = Math.max(0, Math.min(1, V.dot(V.sub(p, L.p[i - 1]), u) / (V.dot(u, u) || 1))), q = V.lerp(L.p[i - 1], L.p[i], t), e = V.dist(q, p); if (e < b) { b = e; r = { q, u: V.norm(u), d: e, L }; } } } return r; };
  const value = p => { const ms = Ts.map((_, f) => near(f, -1, p)), { v, W } = fold(ms.map(m => m ? m.d : 1e3), blend && (f => ms[f] && V.mul(ms[f].g, ms[f].d < 0 ? -1 : 1))); let g = [0, 0, 0]; ms.forEach((m, f) => { if (m && W[f]) g = V.add(g, V.mul(m.g, m.d < 0 ? -W[f] : W[f])); }); return { v, g }; };
  return { near, line, value, Ts, blend };
}
/* Feature edges are exactly the borders between quads that came from different surfaces. */
function features(m, src, h) {
  const K = new Map(), mid = k => V.lerp(pt(m.P, C.kA(k)), pt(m.P, C.kB(k)), .5), E = C.adj(m.F).E, N = m.F.map(f => C.faceN(m.P, f));
  for (const [k, l] of E) { const a = m.labs[l[0]], b = m.labs[l[1]], same = Math.floor(a / 1e6) === Math.floor(b / 1e6); if (!same) { if (!src.blend) K.set(k, [a, b]); continue; } const q = a !== b || V.dot(N[l[0]], N[l[1]]) < .85 ? src.line(a, b, mid(k)) : null; if (!q || q.d > (a === b ? .6 : 1.8) * h) continue; if (src.blend && Math.abs(src.value(q.q).v) > .02 * h) continue; K.set(k, [a, b]); }
  if (m.M) for (const k of [...K.keys()]) if (!K.has(ek(m.M[C.kA(k)], m.M[C.kB(k)]))) K.delete(k);
  for (const k of [...K.keys()]) { const [a, b] = K.get(k); if (Math.floor(a / 1e6) === Math.floor(b / 1e6)) continue; const p = mid(k), x = src.near(Math.floor(a / 1e6), a % 1e6, p), y = src.near(Math.floor(b / 1e6), b % 1e6, p); if (x && y && Math.abs(V.dot(x.n, y.n)) > .985) K.delete(k); }
  if (m.M) for (const k of [...K.keys()]) if (!K.has(ek(m.M[C.kA(k)], m.M[C.kB(k)]))) K.delete(k); return K;
}
function plan(m, K) { const n = m.P.length / 3, on = Array.from({ length: n }, () => []); for (const [k, l] of K) for (const v of [C.kA(k), C.kB(k)]) { on[v].push(l); } return on; }
function snap(src, p, on, h) { // slide a point onto the surface, or onto the curve or corner where its surfaces meet
  const p0 = p; if (!on.length) { for (let it = 0; it < 3; it++) { const { v, g } = src.value(p), l = V.dot(g, g); if (Math.abs(v) < 1e-6 || l < 1e-6) break; p = V.sub(p, V.mul(g, Math.max(-h, Math.min(h, v / l)))); } return V.dist(p, p0) < 1.5 * h ? p : p0; }
  const labs = new Set(), pairs = new Map(); for (const [a, b] of on) { if (Math.floor(a / 1e6) === Math.floor(b / 1e6)) pairs.set(Math.min(a, b) + ':' + Math.max(a, b), [a, b]); else { labs.add(a); labs.add(b); } }
  for (let it = 0; it < 12; it++) { const A = [[1e-6, 0, 0], [0, 1e-6, 0], [0, 0, 1e-6]], r = [0, 0, 0], add = (n, d) => { for (let i = 0; i < 3; i++) { r[i] += n[i] * d; for (let j = 0; j < 3; j++) A[i][j] += n[i] * n[j]; } };
    for (const l of labs) { const q = src.near(Math.floor(l / 1e6), l % 1e6, p); if (q) add(q.g, V.dot(q.g, V.sub(q.q, p))); }
    for (const [a, b] of pairs.values()) { const q = src.line(a, b, p); if (!q) continue; const u = q.u, x = V.norm(V.cross(u, Math.abs(u[0]) < .7 ? [1, 0, 0] : [0, 1, 0])), y = V.cross(u, x), d = V.sub(q.q, p); add(x, V.dot(x, d)); add(y, V.dot(y, d)); }
    let s = solve3(A, r), l = V.len(s); if (!isFinite(l)) break; if (l > h * .5) s = V.mul(s, h * .5 / l); p = V.add(p, s); if (l < 1e-7) break; }
  return V.dist(p, p0) < 2 * h ? p : p0;
}
function relax(m, K, src, h, rounds) { // even out quads: smooth points glide along the surface, seam points along their seam
  const { P, F } = m, n = P.length / 3, on = plan(m, K), nb = Array.from({ length: n }, () => new Set()), cr = Array.from({ length: n }, () => []); for (const f of F) f.forEach((v, i) => { nb[v].add(f[(i + 1) % 4]); nb[f[(i + 1) % 4]].add(v); }); for (const k of K.keys()) { cr[C.kA(k)].push(C.kB(k)); cr[C.kB(k)].push(C.kA(k)); }
  const kind = i => { const s = new Set(on[i].flat()); return cr[i].length === 2 && s.size <= 2; };
  for (let it = 0; it <= rounds; it++) { const Q = P.slice(), last = it === rounds; for (let v = 0; v < n; v++) { const p = pt(P, v); let q = p; if (it && cr[v].length === 2 && kind(v)) q = V.lerp(p, V.lerp(pt(P, cr[v][0]), pt(P, cr[v][1]), .5), .5); else if (it && !cr[v].length) { let c = [0, 0, 0]; for (const w of nb[v]) c = V.add(c, pt(P, w)); q = V.lerp(p, V.mul(c, 1 / nb[v].size), .5); } else if (it && !last) continue; C.put(Q, v, cr[v].length || last || it % 3 === 0 ? snap(src, q, on[v], h) : q); } for (let i = 0; i < Q.length; i++) P[i] = Q[i]; }
}
/* parts A and tools[] -> new cage. detail = grid cells along the longest side */
function combine(A, tools, o) {
  if (!mixes[o.mode]) throw new Error('mode must be join, cut or overlap'); for (const p of [A, ...tools]) if (!p.lid && !C.isClosed(p.F)) throw new Error(`"${p.name}" is an open sheet. Close it first, booleans need solid parts`);
  const twin = [-1, ...tools.map(t => t.twin === undefined ? -1 : t.twin + 1)], lev = p => p.F.length > 2500 ? 1 : p.F.length > 300 ? 2 : 3, ex = [A, ...tools].map(p => C.bounds(C.limitVerts(p))), h0 = Math.max(...[0, 1, 2].map(d => Math.max(...ex.map(b => b.max[d])) - Math.min(...ex.map(b => b.min[d])))) / Math.max(8, Math.min(72, Math.round(o.detail || 28))), TA = solid(harden(A, h0), lev(A)), TB = tools.map(t => solid(harden(t, h0), lev(t))), bb = T => { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < T.length; i++) { const d = i % 3; a[d] = Math.min(a[d], T[i]); b[d] = Math.max(b[d], T[i]); } return { a, b }; };
  let ba = bb(TA); const bs = TB.map(bb); const touch = bs.some(x => x.a.every((v, d) => v <= ba.b[d] + 1e-6 && x.b[d] >= ba.a[d] - 1e-6)); if (!touch) throw new Error('Those parts do not touch. Move them so they overlap'); if (o.mode === 'join') for (const x of bs) ba = { a: ba.a.map((v, d) => Math.min(v, x.a[d])), b: ba.b.map((v, d) => Math.max(v, x.b[d])) };
  if (o.mode === 'overlap' && !twin.some(t => t >= 0)) for (const x of bs) ba = { a: ba.a.map((v, d) => Math.max(v, x.a[d])), b: ba.b.map((v, d) => Math.min(v, x.b[d])) }; const size = V.sub(ba.b, ba.a), S = Math.max(...size); if (!(S > 1e-5)) throw new Error('Those parts do not overlap'); const blend = Math.max(0, o.blend || 0), thin = Math.min(...[A, ...tools].map(p => p.wall ? p.wall.t : 1e9)), need = Math.ceil(S / thin * 1.7), slim = Math.min(...ex.map(b => Math.min(...b.size))), res = Math.max(8, Math.min(72, Math.round(o.detail || 28)), Math.min(100, need), Math.min(54, Math.ceil(S / slim * 4.5)));
  if (need > 100) throw new Error('That wall is too thin for its size to combine cleanly. Combine first and add the wall after, or make the wall thicker');
  const names = [A, ...tools].map(p => p.name); let crossed = 0, why = null;
  for (const jig of [0, .013, -.021, .034, .055]) { // a slightly different grid settles the rare ambiguous case
    const h = S / res * (1 + jig) * .87 ** crossed, n = [], org = []; let m; for (let d = 0; d < 3; d++) { if (d === 0 && o.sym) { const m = Math.max(Math.abs(ba.a[0]), Math.abs(ba.b[0])) + blend * .3, c = Math.ceil(m / h + 2); n.push(2 * c); org.push(-(c - .5) * h); } else { const c = Math.ceil((size[d] + blend * .6) / h) + 5; n.push(c); org.push((ba.a[d] + ba.b[d]) / 2 - (c - 1) * h / 2 + h * (.137 + jig)); } }
    if (n[0] * n[1] * n[2] > 1.2e6) throw new Error('That is too much detail for this size'); m = contour(TA, TB, o.mode, blend, { n, h, o: org, s: S, sym: o.sym, twin }); if (!m.F.length) throw new Error(o.mode === 'cut' ? 'Nothing would be left of the part' : 'Those parts do not overlap');
    const crumbs = sweep(m, h, twin), seen = who(m, twin, names); // answers to: did every part take part, and is anything left loose?
    if (o.mode === 'join' && seen.loose.length) throw new Error(`${list(seen.loose)} ${seen.loose.length > 1 ? 'do' : 'does'} not touch the rest, so joining would leave loose pieces. Move ${seen.loose.length > 1 ? 'them' : 'it'} until they overlap`);
    if (o.mode === 'cut' && seen.idle.length === tools.filter(t => t.twin === undefined).length) throw new Error(`${list(seen.idle)} ${seen.idle.length > 1 ? 'do' : 'does'} not reach into ${names[0]}, so nothing would be cut. Move ${seen.idle.length > 1 ? 'them' : 'it'} further in`);
    if (crumbs > 6 || groups(m.F).length > 24) throw new Error('The result would fall into many small bits, because something is thinner than the working detail. ' + (res < 44 ? 'Raise Detail' : 'Make the thin part thicker'));
    const p = { P: m.P, F: m.F, C: new Map() }; try { C.check(p); if (!C.isClosed(p.F)) throw new Error('open'); } catch (e) { continue; } if (m.M && m.M.includes(-1)) m.M = null;
    const src = sources([TA, ...TB], o.mode, blend, h, twin); m.P = p.P; if (m.M) symmetrise(p, m.M); m.P = p.P; const K0 = features(m, src, h), hard = K => new Map([...K.keys()].map(k => [k, INF])), raw = p.P.slice(); relax(m, K0, src, h, 7); p.P = m.P; if (m.M) symmetrise(p, m.M); m.P = p.P = guard(p.F, raw, p.P, hard(K0), m.M);
    const sm = simplify({ P: p.P, F: p.F, H: m.H, M: m.M, K: K0, labs: m.labs }, S); p.P = sm.P; p.F = sm.F; C.check(p); const s0 = p.P.slice(); relax(sm, sm.K, src, h, 3); p.P = sm.P; if (sm.M) symmetrise(p, sm.M); const s1 = p.P = guard(p.F, s0, p.P, hard(sm.K), sm.M); fit(p, o, sm.K, src); if (sm.M) symmetrise(p, sm.M); p.P = guard(p.F, s1, p.P, p.C, sm.M);
    if (root.Solid) { const x = root.Solid.inspect(p); if (!x.ok) { crossed++; o = { ...o, calm: true }; why = x; if (crossed > 2) break; continue; } p.labs = sm.labs; p.info = { pieces: x.pieces, volume: x.volume, crumbs, idle: seen.idle, cavity: root.Solid.pieces(p.F).length - x.pieces }; } return p;
  }
  if (crossed) throw new Error(why.volume <= 0 && why.closed ? 'Nothing solid would be left' : 'The result would run through itself in a tight spot. ' + (res < 44 ? 'Raise Detail' : 'Move one part a little') + (blend ? ', or lower Soft seam' : ''));
  throw new Error('These shapes could not be combined cleanly. Move one a little and try again');
}
/* Moves points from a clean state A towards a wanted state B, but holds back wherever that would make the surface
   run through itself. The clean state is always reachable, so tight spots end up a little less exact instead of broken. */
function guard(F, A, B, cr, M) {
  if (!root.Solid) return B; const n = A.length / 3, al = new Float32Array(n).fill(1); let P = B, vf = null;
  for (let it = 0; it < 7; it++) { const x = root.Solid.crossings({ P, F, C: cr }, 3000); if (!x.length) return P; vf = vf || C.adj(F).vf; let bad = new Set(x.flatMap(c => c.f.flatMap(f => F[f]))); for (let r = 0; r < 1 + (it > 2); r++) { const g = new Set(bad); for (const v of bad) for (const f of vf.get(v)) for (const w of F[f]) g.add(w); bad = g; } for (const v of bad) al[v] = it > 3 ? 0 : al[v] * .5; if (M) for (let v = 0; v < n; v++) { const a = Math.min(al[v], al[M[v]]); al[v] = al[M[v]] = a; } P = B.map((b, i) => A[i] + (b - A[i]) * al[(i / 3) | 0]); }
  return P;
}
const list = a => a.length < 2 ? a[0] : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
function groups(F) { const E = C.adj(F).E, id = new Int32Array(F.length).fill(-1), out = []; for (let s = 0; s < F.length; s++) if (id[s] < 0) { const l = [s]; id[s] = out.length; for (let i = 0; i < l.length; i++) { const f = F[l[i]]; for (let j = 0; j < 4; j++) for (const g of E.get(ek(f[j], f[(j + 1) % 4])) || []) if (id[g] < 0) { id[g] = out.length; l.push(g); } } out.push(l); } return out; }
/* drops crumbs: loose bits no bigger than a few grid cells, left where surfaces only just miss each other */
function sweep(m, h, twin) {
  const g = groups(m.F); if (g.length < 2) return 0; const vol = g.map(l => Math.abs(C.volume(m.P, l.map(i => m.F[i])))), top = Math.max(...vol), own = l => { const f = Math.floor(l / 1e6); return twin[f] >= 0 ? twin[f] : f; }, main = new Set(g[vol.indexOf(top)].map(f => own(m.labs[f]))), bad = g.filter((l, i) => vol[i] < 3 * h ** 3 && vol[i] < top * .02 || vol[i] < top * .001 && l.every(f => main.has(own(m.labs[f])))); if (!bad.length) return 0; const dead = new Set(bad.flat()), n = m.P.length / 3, ix = new Int32Array(n).fill(-1), P = [], H = []; m.labs = m.labs.filter((_, i) => !dead.has(i)); m.F = m.F.filter((_, i) => !dead.has(i)).map(f => f.map(v => { if (ix[v] < 0) { ix[v] = H.length; H.push(m.H[v]); P.push(m.P[3 * v], m.P[3 * v + 1], m.P[3 * v + 2]); } return ix[v]; }));
  if (m.M) { const M = new Int32Array(H.length); let ok = true; for (let v = 0; v < n; v++) if (ix[v] >= 0) { const k = m.M[v] < 0 ? -1 : ix[m.M[v]]; if (k < 0) ok = false; M[ix[v]] = k; } m.M = ok ? M : null; } m.P = P; m.H = H; return bad.length;
}
function who(m, twin, names) { // which sources left a surface behind, and which pieces belong to one source alone
  const base = f => twin[f] >= 0 ? twin[f] : f, all = new Set(m.labs.map(l => base(Math.floor(l / 1e6)))), loose = new Set(), g = groups(m.F); if (g.length > 1) for (const l of g) { const s = new Set(l.map(i => base(Math.floor(m.labs[i] / 1e6)))); if (s.size === 1 && !s.has(0) && C.volume(m.P, l.map(i => m.F[i])) > 0) loose.add([...s][0]); }
  const idle = []; for (let f = 1; f < twin.length; f++) if (twin[f] < 0 && !all.has(f)) idle.push(names[f]); return { idle, loose: [...loose].map(f => names[f]) };
}
function symmetrise(p, M) { const P = p.P; for (let i = 0; i < M.length; i++) { const m = M[i]; if (m < i) continue; const a = pt(P, i), b = pt(P, m), q = m === i ? [0, a[1], a[2]] : [(a[0] - b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; C.put(P, i, q); if (m !== i) C.put(P, m, [-q[0], q[1], q[2]]); } }
/* Removes whole strips of quads where the shape does not need them, so flat areas end up with few, large
   quads. Taking out a complete strip always leaves an all-quad, closed mesh. */
function simplify(m, S) {
  const tol = S * .0035, maxL = S * .3; let { P, F, H, M, K, labs } = m; const planes = H.map(h => { const o = []; for (const x of h) if (!o.some(q => V.dot(q.n, x.n) > .9995)) o.push(x); return o; });
  for (let pass = 0; pass < 60; pass++) {
    const n = P.length / 3, { E, vf } = C.adj(F), nb = Array.from({ length: n }, () => []), kv = new Uint8Array(n); for (const k of E.keys()) { nb[C.kA(k)].push(C.kB(k)); nb[C.kB(k)].push(C.kA(k)); } for (const k of K.keys()) { kv[C.kA(k)]++; kv[C.kB(k)]++; }
    const of = new Map(), strips = []; for (const k0 of E.keys()) if (!of.has(k0)) { const st = { r: [], f: new Set(), ok: true }, id = strips.length; let [a, b] = [C.kA(k0), C.kB(k0)], f = E.get(k0)[0]; for (;;) { const k = ek(a, b); if (of.has(k)) { if (k !== k0) st.ok = false; break; } of.set(k, id); st.r.push([a, b]); if (st.f.has(f)) st.ok = false; st.f.add(f); const q = F[f], i = q.indexOf(a), c = q[(i + 1) % 4] === b; const d = c ? q[(i + 3) % 4] : q[(i + 1) % 4], e = q[(i + 2) % 4]; a = d; b = e; const l = E.get(ek(a, b)); f = l[0] === f ? l[1] : l[0]; } strips.push(st); }
    const err = (p, v) => { let e = 0; for (const x of planes[v]) e = Math.max(e, Math.abs(V.dot(x.n, V.sub(x.p, p)))); return e; };
    const plan = st => { if (!st.ok || st.r.length < 3) return null; const seen = new Set(); let cost = 0; const to = []; for (const [a, b] of st.r) { if (seen.has(a) || seen.has(b)) return null; seen.add(a); seen.add(b); const ck = K.has(ek(a, b)); if (kv[a] && kv[b] && !ck) return null; const ca = kv[a] > 2 || kv[a] === 1, cb = kv[b] > 2 || kv[b] === 1; if (ca && cb) return null; if (nb[a].some(x => nb[b].includes(x))) return null; if (nb[a].length + nb[b].length - 4 < 3 || nb[a].length + nb[b].length - 4 > 6) return null;
        const pa = pt(P, a), pb = pt(P, b), cand = ca || (kv[a] && !kv[b]) ? [pa] : cb || (kv[b] && !kv[a]) ? [pb] : [V.lerp(pa, pb, .5), pa, pb]; let be = 1e9, bp; for (const c of cand) { const e = Math.max(err(c, a), err(c, b)); if (e < be * .7) { be = e; bp = c; } } if (be > tol) return null; cost = Math.max(cost, be); to.push([a, b, bp]); }
      const mv = new Map(); for (const [a, b, p] of to) { mv.set(a, p); mv.set(b, p); } let len = 0; for (const [a, b] of st.r) for (const v of [a, b]) for (const f of vf.get(v)) if (!st.f.has(f)) { const q = F[f].map(x => mv.get(x) || pt(P, x)), nn = V.cross(V.sub(q[2], q[0]), V.sub(q[3], q[1])), o = V.norm(C.faceN(P, F[f])), l = V.len(nn); if (l < 1e-12 || V.dot(nn, o) / l < .85) return null; for (let i = 0; i < 4; i++) { const u = V.sub(q[(i + 1) % 4], q[i]), w = V.sub(q[(i + 3) % 4], q[i]), L = V.len(u); if (L > maxL) return null; if (V.dot(V.cross(u, w), o) < .25 * L * V.len(w)) return null; len = Math.max(len, L); } } return { cost: cost / tol + len / maxL * .8, to, st }; };
    const plans = strips.map(plan).map((p, i) => p && { ...p, i }).filter(Boolean).sort((a, b) => a.cost - b.cost); const used = new Uint8Array(n), into = new Int32Array(n).fill(-1); let did = 0; const byI = new Map(plans.map(p => [p.i, p]));
    const area = q => { const s = new Set(); for (const [a, b] of q.to) for (const v of [a, b]) for (const f of vf.get(v)) for (const w of F[f]) s.add(w); return s; }, dead = new Set();
    for (const q of plans) { let set = [q]; if (M) { const [a, b] = q.to[0], mi = of.get(ek(M[a], M[b])); if (mi === undefined || !byI.has(mi)) continue; if (mi !== q.i) set.push(byI.get(mi)); } const ar = set.map(area); if (ar.some(s => [...s].some(v => used[v]))) continue; if (ar.length > 1 && [...ar[0]].some(v => ar[1].has(v))) continue; set.forEach((t, z) => { for (const v of ar[z]) used[v] = 1; for (const [a, b, p] of t.to) { into[b] = a; C.put(P, a, p); for (const x of planes[b]) if (!planes[a].some(y => V.dot(y.n, x.n) > .9995 && Math.abs(V.dot(y.n, V.sub(y.p, x.p))) < tol * .1)) planes[a].push(x); } for (const f of t.st.f) dead.add(f); }); did++; }
    if (!did) break; const ix = new Int32Array(n).fill(-1), P2 = [], pl2 = []; let c = 0; for (let v = 0; v < n; v++) if (into[v] < 0) { ix[v] = c++; P2.push(P[3 * v], P[3 * v + 1], P[3 * v + 2]); pl2.push(planes[v]); } const to = v => ix[into[v] < 0 ? v : into[v]];
    if (M) { const M2 = new Int32Array(c); for (let v = 0; v < n; v++) if (into[v] < 0) M2[ix[v]] = to(M[v]); M = M2; } labs = labs.filter((_, i) => !dead.has(i)); F = F.filter((_, i) => !dead.has(i)).map(f => f.map(to)); const K2 = new Map(); for (const [k, l] of K) { const a = to(C.kA(k)), b = to(C.kB(k)); if (a !== b) K2.set(ek(a, b), l); } K = K2; P = P2; planes.length = 0; planes.push(...pl2);
  }
  return { P, F, M, K, labs };
}
function fit(p, o, K, src) { // creases keep the sharpness they had; the seam gets its own; then the smooth surface is pulled back onto the measured points
  const seam = o.sharp === undefined ? 10 : Math.max(0, Math.min(10, o.sharp)), E = C.adj(p.F).E, soft = []; p.C = new Map();
  for (const [k, [a, b]] of K) { if (Math.floor(a / 1e6) !== Math.floor(b / 1e6)) { if (seam > 0) p.C.set(k, seam); continue; } const q = src.line(a, b, V.lerp(pt(p.P, kA(k)), pt(p.P, kB(k)), .5)); if (!q) continue; p.C.set(k, INF); if (q.L.R) soft.push([k, q.L.R, Math.min(q.L.a, q.L.b) + ':' + Math.max(q.L.a, q.L.b)]); }
  const T = Float64Array.from(p.P); for (let it = 0; it < 5; it++) { const r = C.limitVerts(p), Q = new Array(T.length); for (let i = 0; i < T.length; i++) Q[i] = p.P[i] + .8 * (T[i] - r[i]); p.P = Q; } 
  const by = new Map(); // one line, one rounding: the middle value, or the rim would ripple
  for (const [k, R, id] of soft) { const w = across(p.F, E.get(k), kA(k), kB(k), (a, b) => V.dist(pt(p.P, a), pt(p.P, b))), l = by.get(id) || []; l.push([k, Math.log2(w / R)]); by.set(id, l); }
  for (const l of by.values()) { const m = l.map(x => x[1]).sort((a, b) => a - b)[l.length >> 1], s = Math.max(1, Math.min(9, Math.round(8 * m) / 8)); for (const [k] of l) p.C.set(k, s); } return p; }
root.Boolean3 = { combine, solid, across, isLid: l => l % 1e6 >= CAP, isTool: l => l >= 1e6 };
if (typeof module !== 'undefined') module.exports = root.Boolean3;
})(typeof globalThis !== 'undefined' ? globalThis : window);
