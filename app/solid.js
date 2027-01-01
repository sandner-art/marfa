/* Walls and validity. A part may carry shell {t, out}: its cage then stays the surface a person edits, and the
   other side of the wall is worked out from it every time, so the thickness holds. Openings are simply
   missing faces: every open edge gets a rim. inspect() is the last word on whether a part is a valid solid. No DOM. */
(function (root) {
'use strict';
const C = root.Core || require('./core.js'), { V, pt, put, ek, kA, kB, INF } = C, memo = new WeakMap();
/* The finished solid of a part. Where the cage is too coarse to hold the thickness, the wall is built on a finer copy
   of it (the outer surface stays exactly the same). quick: keep the fineness found earlier, for live dragging. */
const known = new WeakMap(), sig = p => (C.solidSet(p) || { size: 0 }).size + ':' + p.shell.t + (p.shell.out ? 'o' : 'i') + [...p.C.values()].reduce((a, b) => a + b, 0).toFixed(1);
function solidOf(part, quick) {
  if (!part.shell || !(part.shell.t > 0)) return part; let s = memo.get(part); if (s && s.src === part.P && (quick || s.sure)) return s;
  const K = known.get(part.F); if (quick) { s = build(part, K ? K.k : part.F.length < 200 ? 1 : 0); s.src = part.P; memo.set(part, s); return s; }
  let best = null, bs = 1e9; for (let k = 0; k <= 3; k++) { if (k && part.F.length * 4 ** k > 1100) break; const c = build(part, k), w = thickness(c, 500), g = folds(c).length, x = g || crossings(c, 8).length, e = Math.max(w.want - w.min, w.max - w.want) / w.want * .5 + Math.abs(w.avg - w.want) / w.want * 3, z = e + (x ? 10 + x : 0); if (z < bs * .8) { bs = z; best = c; best.wall.k = k; } if (z < .07 || g && k) break; }
  if (bs >= 10 || folds(best).length || crossings(best, 1).length) { let e = ease(best); for (let k = 0; !e && k <= 2; k++) if (k !== best.wall.k && part.F.length * 4 ** k <= 420) { const c = build(part, k); c.wall.k = k; e = ease(c); } if (e) best = e; } known.set(part.F, { k: best.wall.k }); best.src = part.P; best.sure = true; memo.set(part, best); return best;
}
/* Where the shape is too narrow for its wall (the edge of a foot, a tight neck) the other side cannot follow. There it is
   smoothed over, never closer than the wall, so the material gets thicker instead of running through itself. */
function ease(s0) {
  const w = s0.wall, n = w.n, s = { ...s0, P: Array.from(s0.P), C: new Map(s0.C), wall: { ...w } }, N = s.P.length / 3, side = s.F.map(f => f.every(v => v >= n)), nb = Array.from({ length: N }, () => new Set()), rim = new Set(), hot = new Set(), sg = w.out ? 1 : -1;
  s.F.forEach((f, i) => f.forEach((v, j) => { const x = f[(j + 1) % f.length]; if (side[i]) { nb[v].add(x); nb[x].add(v); } else if (v >= n) rim.add(v); }));
  const outer = (() => { const { t, pos } = C.evaluate(s, s.F.length > 1200 ? 1 : 2); return soup(pos, t.last.fv, q => s.F[t.parent[q]].every(v => v < n)); })(), ask = index(outer, w.t * 1.5), E = C.adj(s.F).E;
  const bad = lim => { const o = [], S = C.limitVerts(s), fn = s.F.map((f, i) => side[i] ? C.faceN(S, f) : null); for (const [k, l] of E) if (l.length === 2 && fn[l[0]] && fn[l[1]] && V.dot(fn[l[0]], fn[l[1]]) < -.96) o.push(...l); if (!lim || !o.length) for (const c of crossings(s, 200)) o.push(...c.f); return o; };
  const grow = (l, d) => { let a = new Set(l.flatMap(f => s.F[f]).filter(v => v >= n && !rim.has(v))); for (let i = 0; i < d; i++) for (const v of [...a]) for (const x of nb[v]) if (!rim.has(x)) a.add(x); a.forEach(v => hot.add(v)); };
  const push = f => { const S = C.limitVerts(s); for (const v of hot) { const p = pt(S, v), c = ask(p); if (!c) continue; const o = c.q.o, m = V.norm(V.cross(V.sub(pt(outer, o / 3 + 1), pt(outer, o / 3)), V.sub(pt(outer, o / 3 + 2), pt(outer, o / 3)))), d = V.sub(p, c.q), h = V.dot(d, m) * sg * (w.out ? -1 : 1), y = h >= 0 && c.d > 1e-6 ? V.mul(d, 1 / c.d) : V.mul(m, sg * (w.out ? -1 : 1)), need = w.t - (h >= 0 ? c.d : -c.d); if (need > w.t * .03) put(s.P, v, V.add(pt(s.P, v), V.mul(y, need * f))); } };
  grow([...folds(s0).flatMap(c => c.f), ...crossings(s0, 200).flatMap(c => c.f)].filter(f => f < s.F.length), 0); if (!hot.size) return null;
  const start = [...hot], done = () => { s.wall.eased = [...hot].map(v => pt(s.P, v)); if (w.bare) s.wall.bare = { ...w.bare, P: w.bare.P.slice(0, 3 * w.bare.wall.n).concat(s.P.slice(3 * n)), wall: { ...w.bare.wall, eased: s.wall.eased } }; return s; };
  for (let it = 0; it < 4; it++) {
    for (const k of [...s.C.keys()]) if (hot.has(kA(k)) && hot.has(kB(k))) s.C.delete(k);
    const lam = .6 * .85 ** it; for (let z = 0; z < 9; z++) { const Q = []; if (z < 4) for (const v of hot) { const l = [...nb[v]]; Q.push([v, V.lerp(pt(s.P, v), V.mul(l.map(x => pt(s.P, x)).reduce(V.add), 1 / l.length), lam)]); } for (const [v, p] of Q) put(s.P, v, p);
      push(z < 4 ? .7 : 1.1); }
    const l = bad(true); if (!l.length) return done(); grow(l, it % 3 === 2 ? 1 : 0);
  }
  // no room at all: leave the tight pocket solid. A skin is stretched across it, reaching further out until it fits
  s.P = Array.from(s0.P); hot.clear(); start.forEach(v => hot.add(v)); for (let g = 0; g < 9; g++) {
    for (const v of [...hot]) for (const x of nb[v]) if (!rim.has(x)) hot.add(x); if (hot.size > (N - n) * .75) return null; for (const k of [...s.C.keys()]) if (hot.has(kA(k)) && hot.has(kB(k))) s.C.delete(k);
    for (let z = 0; z < 80; z++) for (const v of hot) { const l = nb[v]; let a = 0, b = 0, c = 0; for (const x of l) { a += s.P[3 * x]; b += s.P[3 * x + 1]; c += s.P[3 * x + 2]; } put(s.P, v, [a / l.size, b / l.size, c / l.size]); } if (!bad(true).length) { const P = s.P.slice(); for (let z = 0; z < 6; z++) push(1); if (bad(true).length) s.P = P; return done(); }
  } return null;
}
const depth = cr => { let m = 0; for (const s of cr.values()) if (s < INF && s > m) m = s; return m ? Math.min(4, Math.ceil(m) + 1) : 1; };
function sectors(p, L) { // where each cage point lands, and the normal of every smooth side that meets there. A very dense cage is close to its surface already, so it needs fewer levels
  while (L > 1 && p.F.length * 4 ** L > 4e5) L--;
  const { t, pos } = C.evaluate(p, L), { slot } = C.slots(t), nor = C.normals(t, pos), fv = t.last.fv, n = pos.length / 3, N = Array.from({ length: n }, () => []), seen = new Set();
  for (let i = 0; i < fv.length; i++) if (fv[i] < n && !seen.has(slot[i])) { seen.add(slot[i]); N[fv[i]].push(pt(nor, slot[i])); } return { t, pos, N };
}
function miter(N, t) { // the step that moves away from every side by exactly t
  if (N.length === 1) return V.mul(N[0], -t); const A = [[1e-4, 0, 0], [0, 1e-4, 0], [0, 0, 1e-4]], b = [0, 0, 0]; for (const n of N) for (let i = 0; i < 3; i++) { b[i] -= n[i] * t; for (let j = 0; j < 3; j++) A[i][j] += n[i] * n[j]; }
  const D = V.dot(A[0], V.cross(A[1], A[2])), d = [V.dot(b, V.cross(A[1], A[2])), V.dot(A[0], V.cross(b, A[2])), V.dot(A[0], V.cross(A[1], b))].map(x => x / D), l = V.len(d), m = 3.5 * Math.abs(t); return l > m ? V.mul(d, m / l) : d;
}
/* The cage whose surface passes closest to a set of samples. Coarse cages are solved exactly by least squares
   (the matrix depends only on the layout, so it is kept); dense ones only need their own points matched. */
const lsq = []; function fitter(F, cr, n, L) {
  let k = lsq.findIndex(q => q.F === F && q.L === L && q.cr.size === cr.size && [...cr].every(([e, s]) => q.cr.get(e) === s)); if (k >= 0) { const q = lsq.splice(k, 1)[0]; lsq.push(q); return q; }
  let m = 0; const cols = []; for (let i = 0; i < n; i += 3) { const P = new Array(3 * n).fill(0); for (let d = 0; d < 3 && i + d < n; d++) P[3 * (i + d) + d] = 1; const { pos } = C.evaluate({ P, F, C: cr }, L); m = pos.length / 3; for (let d = 0; d < 3 && i + d < n; d++) { const c = new Float64Array(m); for (let j = 0; j < m; j++) c[j] = pos[3 * j + d]; cols.push(c); } }
  const nz = cols.map(c => { const l = []; c.forEach((x, j) => { if (Math.abs(x) > 1e-7) l.push(j); }); return l; }), q = { F, L, cr: new Map(cr), cols, nz, m }; lsq.push(q); if (lsq.length > 8) lsq.shift(); return q;
}
/* What counts is the distance to the offset surface, not which point of it is reached, so sliding along it is
   nearly free: every sample pulls along its normals, and only faintly sideways. */
function solveFit(q, n, T, N, W, P0) {
  const { cols, nz, m } = q, D = 3 * n, A = Array.from({ length: D }, (_, i) => new Float64Array(i + 1)), tau = .2, M = new Float64Array(6 * m), acc = new Float64Array(6), own = new Float64Array(m);
  for (let j = 0; j < m; j++) { const o = 6 * j; M[o] = M[o + 3] = M[o + 5] = tau * W[j]; for (const v of N[j]) { M[o] += W[j] * v[0] * v[0]; M[o + 1] += W[j] * v[0] * v[1]; M[o + 2] += W[j] * v[0] * v[2]; M[o + 3] += W[j] * v[1] * v[1]; M[o + 4] += W[j] * v[1] * v[2]; M[o + 5] += W[j] * v[2] * v[2]; } }
  const S = [[0, 1, 2], [1, 3, 4], [2, 4, 5]]; for (let i = 0; i < n; i++) { own.fill(0); for (const j of nz[i]) own[j] = cols[i][j]; for (let k = 0; k <= i; k++) { acc.fill(0); const ck = cols[k]; let any = false; for (const j of nz[k]) { const w = own[j] * ck[j]; if (w) { any = true; for (let z = 0; z < 6; z++) acc[z] += w * M[6 * j + z]; } } if (any) for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) if (3 * k + y <= 3 * i + x) A[3 * i + x][3 * k + y] = acc[S[x][y]]; } for (let x = 0; x < 3; x++) A[3 * i + x][3 * i + x] += 1e-5; }
  for (let i = 0; i < D; i++) { const a = A[i]; for (let j = 0; j <= i; j++) { const b = A[j]; let s = a[j]; for (let k = 0; k < j; k++) s -= a[k] * b[k]; a[j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / b[j]; } }
  let X = P0.slice(); const y = new Float64Array(D); for (let it = 0; it < 6; it++) { const cur = new Float64Array(3 * m), B = new Float64Array(D); if (it) for (let i = 0; i < n; i++) for (const j of nz[i]) for (let d = 0; d < 3; d++) cur[3 * j + d] += cols[i][j] * X[3 * i + d]; else cur.set(T.slice(0, 3 * m));
    for (let j = 0; j < m; j++) { const c = pt(cur, j), t = pt(T, j), d = V.sub(t, c); let g = V.mul(c, tau * W[j]); const o = 6 * j; for (let x = 0; x < 3; x++) { let s = tau * W[j] * c[x]; for (let z = 0; z < 3; z++) s += (M[o + S[x][z]] - (x === z ? tau * W[j] : 0)) * t[z]; g[x] = s; } cur[3 * j] = g[0]; cur[3 * j + 1] = g[1]; cur[3 * j + 2] = g[2]; }
    for (let i = 0; i < n; i++) for (let d = 0; d < 3; d++) { let s = 1e-5 * X[3 * i + d]; for (const j of nz[i]) s += cols[i][j] * cur[3 * j + d]; B[3 * i + d] = s; }
    for (let i = 0; i < D; i++) { let s = B[i]; const a = A[i]; for (let k = 0; k < i; k++) s -= a[k] * y[k]; y[i] = s / a[i]; } for (let i = D - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < D; k++) s -= A[k][i] * X[k]; X[i] = s / A[i][i]; } } return X;
}
const tables2 = (p, L) => { const t = C.tables(p, L), m = new Map(); t.chains.forEach((c, e) => m.set(ek(t.base.ev0[e], t.base.ev1[e]), c)); return m; };
/* A hollow part with solid regions: the inside is worked out as if those regions were not there. */
const bares = new WeakMap(); function bareOf(part, S) {
  let r = bares.get(part.P); if (r && r.F0 === part.F && r.n === S.size) return r; const p = { ...part, sets: null, P: Array.from(part.P), F: [], C: new Map(part.C) }, from = [], { E, vf } = C.adj(part.F), de = [];
  const n0 = S.size; S = new Set(S); for (let i = 0; i < 6; i++) { const at = new Map(), pin = []; for (const f of S) part.F[f].forEach((v, j, q) => { if (E.get(ek(v, q[(j + 1) % q.length])).some(x => !S.has(x))) { at.set(v, (at.get(v) || 0) + 1); if (at.get(v) > 1) pin.push(v); } }); if (!pin.length) break; for (const v of pin) for (const f of vf.get(v)) S.add(f); } // where the solid region touches itself at a corner, the faces round it join it
  part.F.forEach((f, i) => { if (!S.has(i)) { p.F.push(f); from.push(i); } });
  part.F.forEach((f, i) => { if (S.has(i)) f.forEach((v, j) => { const w = f[(j + 1) % f.length], g = E.get(ek(v, w)).find(x => !S.has(x)); if (g !== undefined) de.push([v, w, g]); }); }); if (!p.F.length || !de.length) return null;
  for (const l of C.chainLoops(de)) { const s = p.F.length, g = de.find(e => e[0] === l[0])[2]; l.forEach((v, i) => p.C.delete(ek(v, l[(i + 1) % l.length]))); C.fillLoop(p, l); for (let i = s; i < p.F.length; i++) from.push(g); } C.compact(p); r = { p, from, F0: part.F, n: n0 }; bares.set(part.P, r); return r;
}
function build(cage, k) {
  const S = !cage.shell.out && C.solidSet(cage); let b = null; if (S) try { b = bareOf(cage, S); } catch (e) { } if (!b) return buildPlain(cage, k);
  let o = cage, par = cage.F.map((_, i) => i); for (let i = 0; i < k; i++) { const nx = C.clone(o); C.densify(nx); par = nx.F.map((_, j) => par[j >> 2]); o = nx; } const s = buildPlain(b.p, k), w = s.wall, n = o.P.length / 3, nf = o.F.length, ix = new Map();
  // the rim ties the inside to the same opening points on the outside
  const key = q => q.map(x => Math.round(x * 1e6)).join(), at = new Map(), rim = s.F.slice(2 * w.nf); for (const [e, l] of C.adj(o.F).E) if (l.length === 1) for (const v of [kA(e), kB(e)]) at.set(key(pt(o.P, v)), v);
  const to = v => { if (v >= w.n) return v - w.n + n; let r = ix.get(v); if (r === undefined) { r = at.get(key(pt(s.P, v))); if (r === undefined) { let bd = 1e9; for (const x of at.values()) { const d = V.dist(pt(o.P, x), pt(s.P, v)); if (d < bd) { bd = d; r = x; } } } ix.set(v, r); } return r; };
  const F = o.F.concat(s.F.slice(w.nf, 2 * w.nf).map(f => f.map(to)), rim.map(f => f.map(to))), K = new Map(o.C); s.C.forEach((v, e) => { const x = kA(e), y = kB(e); if (x >= w.n && y >= w.n) K.set(ek(to(x), to(y)), v); }); for (const f of s.F.slice(2 * w.nf)) f.forEach((x, i) => { const y = f[(i + 1) % 4], v = s.C.get(ek(x, y)); if (v) K.set(ek(to(x), to(y)), v); });
  const ni = w.nf; return { ...cage, shell: null, P: Array.from(o.P).concat(s.P.slice(3 * w.n)), F, C: K, wall: { ...w, n, nf, k, par, bare: s, own: f => f < nf ? par[f] : b.from[f < nf + ni ? w.par[f - nf] : w.par[w.owner[f - nf - ni][0]]] } };
}
function buildPlain(cage, k) { // k: how many times the cage is refined first
  let part = cage, par = cage.F.map((_, i) => i); for (let i = 0; i < k; i++) { const nx = C.clone(part); C.densify(nx); par = nx.F.map((_, j) => par[j >> 2]); part = nx; }
  const s = buildOn(part), w = s.wall; w.par = par; w.k = k; w.own = f => f < w.nf ? par[f] : f < 2 * w.nf ? par[f - w.nf] : par[w.owner[f - 2 * w.nf][0]]; s.id = cage.id; return s;
}
/* Near an edge tighter than the wall the straight offset of a dense cage overlaps itself. There the points are
   spread out again and settled on the true offset: exactly t from the nearest bit of outer surface. */
function untangle(part, a, T, t) {
  const F = part.F, n = part.P.length / 3, held = new Uint8Array(n), { pos } = a, near = C.evaluate(part, F.length > 600 ? 1 : 2), close = index(soup(near.pos, near.t.last.fv), t * 1.6);
  for (let v = 0; v < n; v++) if (a.N[v].length > 1) { const p = pt(pos, v), d = V.sub(pt(T, v), p), l = V.len(d); if (l < 1.3 * t) continue; const c = close(pt(T, v)); if (!c || c.d > 1.25 * t) put(T, v, V.add(p, V.mul(d, 1.25 * t / l))); } // valleys: no long spikes
  const { E, vf } = C.adj(F), N0 = F.map(f => C.faceN(pos, f)), flipped = f => V.dot(C.faceN(T, F[f]), N0[f]) < .3; let hot = new Set(); for (let v = 0; v < n; v++) { const c = close(pt(T, v)); if (c && c.d < t * .97) hot.add(v); } F.forEach((f, i) => { if (flipped(i)) f.forEach(v => hot.add(v)); }); if (!hot.size || hot.size > n * .8) return held;
  for (let r = 0; r < 2; r++) { const s = new Set(hot); for (const v of hot) for (const f of vf.get(v)) for (const x of F[f]) s.add(x); hot = s; }
  const nb = new Map(), rim = new Set(); for (const [k, l] of E) if (l.length === 1) { rim.add(kA(k)); rim.add(kB(k)); } for (const [k, l] of E) for (const [x, y] of [[kA(k), kB(k)], [kB(k), kA(k)]]) if (hot.has(x)) { if (rim.has(x) && l.length !== 1) continue; if (!nb.has(x)) nb.set(x, []); nb.get(x).push(y); }
  for (const v of [...hot]) { const l = nb.get(v); if (l && l.reduce((a, x) => a + V.dist(pt(pos, v), pt(pos, x)), 0) / l.length > 1.6 * t) hot.delete(v); } // big faces have room: only crowded ones need spreading
  const cz = new Map(); for (const [k, s] of part.C) if (s >= 3 && kA(k) !== kB(k)) for (const [x, y] of [[kA(k), kB(k)], [kB(k), kA(k)]]) { if (!cz.has(x)) cz.set(x, []); cz.get(x).push(y); }
  for (let it = 0; it < 24; it++) { const Q = new Map(); for (const v of hot) { const c = cz.get(v), l = rim.has(v) ? c ? null : nb.get(v) : c ? c.length === 2 ? c : null : nb.get(v); let p = pt(T, v); if (l) p = V.lerp(p, V.mul(l.map(x => pt(T, x)).reduce(V.add), 1 / l.length), .5); for (let z = 0; z < 3; z++) { const c = close(p); if (!c || c.d < 1e-9) break; if (Math.abs(c.d - t) < t * .002) break; p = V.add(c.q, V.mul(V.sub(p, c.q), t / c.d)); } Q.set(v, p); } for (const [v, p] of Q) put(T, v, p); }
  for (const v of hot) held[v] = 1; return held;
}
function buildOn(part) {
  const out = !!part.shell.out, t = part.shell.t * (out ? -1 : 1), n = part.P.length / 3, E = C.adj(part.F).E, soft = [...part.C].some(([, s]) => s > 0 && s < INF), fine = n <= 130, Ls = soft && n <= 60 ? 3 : 2, La = fine ? Math.max(Ls, depth(part.C)) : depth(part.C), a = sectors(part, La), NS = fine ? a.t.counts[Ls] : n, T = new Array(3 * NS), W = new Float64Array(NS).fill(1), cr = new Map(part.C); let h = null; const sharpV = new Uint8Array(NS);
  if (soft) { // a fillet tighter than the wall becomes a sharp inner corner; a wider one keeps a matching inner radius
    h = sectors({ P: part.P, F: part.F, C: new Map([...part.C].map(([k]) => [k, INF])) }, fine ? Ls : 1); const R = v => { if (h.N[v].length < 2) return null; let w = 1; for (let i = 0; i < h.N[v].length; i++) for (let j = 0; j < i; j++) w = Math.min(w, V.dot(h.N[v][i], h.N[v][j])); const d = V.sub(pt(h.pos, v), pt(a.pos, v)), c = Math.sqrt((1 + Math.max(-.9, w)) / 2); if (c > .995) return null; return { r: V.len(d) / (1 / c - 1), shrink: V.dot(d, V.norm(a.N[v].reduce(V.add))) * t > 0 }; };
    for (const [k, s] of part.C) if (s < INF) { const ch = h.t.chains[h.t.base.map.get(k)] || [kA(k), kB(k)], q = ch.map(R).filter(Boolean); if (!q.length) continue; const r = q.reduce((x, y) => x + y.r, 0) / q.length, sh = q[0].shrink, m = Math.abs(t); if (sh && m > r * .8) { cr.set(k, INF); for (const v of ch) sharpV[v] = 1; } else cr.set(k, Math.max(.25, Math.min(9, Math.round(4 * (s + Math.log2(sh ? r / (r - m) : r / (r + m)))) / 4))); }
  }
  for (let v = 0; v < NS; v++) put(T, v, sharpV[v] && h.N[v].length ? V.add(pt(h.pos, v), miter(h.N[v], t)) : V.add(pt(a.pos, v), a.N[v].length ? miter(a.N[v], t) : [0, 0, 0]));
  const q = { P: Array.from(part.P, (x, i) => x + T[i] - a.pos[i]), F: part.F, C: cr };
  const Nf = Array.from({ length: NS }, (_, v) => sharpV[v] && h.N[v].length ? h.N[v] : a.N[v]);
  if (fine) for (const [k, l] of E) if (l.length === 1) { const c = tables2(part, Ls).get(k); c.forEach((v, i) => { const d = V.norm(V.sub(pt(a.pos, c[Math.min(c.length - 1, i + 1)]), pt(a.pos, c[Math.max(0, i - 1)]))), g = Nf[v][0]; if (g) Nf[v] = Nf[v].concat([V.norm(V.cross(d, g))]); W[v] = Math.max(W[v], 3); }); } // the rim must not slide along the wall
  if (fine) { for (let i = 0; i < n; i++) W[i] = 2; if (h) for (const [k] of cr) if (sharpV[kA(k)]) W[kA(k)] = 4; q.P = solveFit(fitter(part.F, cr, n, Ls), n, T, Nf, W, q.P); }
  else { const held = untangle(part, a, T, Math.abs(t)); q.P = Array.from(part.P, (x, i) => x + T[i] - a.pos[i]); for (let it = 0; it < 10; it++) { const r = C.limitVerts(q); let e = 0; q.P = q.P.map((x, i) => { const v = (i / 3) | 0; if (held[v]) return it ? x + (T[i] - r[i]) * .15 : T[i]; const d = T[i] - r[i]; e = Math.max(e, Math.abs(d)); return x + d; }); if (e < 1e-6) break; } }
  const flip = f => f.slice().reverse(), up = f => f.map(v => v + n), F = out ? part.F.map(flip).concat(part.F.map(up)) : part.F.concat(part.F.map(f => flip(up(f)))), K = new Map(part.C), owner = []; cr.forEach((s, k) => K.set(ek(kA(k) + n, kB(k) + n), s));
  const cnt = new Uint16Array(n); for (const f of part.F) for (const v of f) cnt[v]++;
  const top = new Float32Array(n); for (const [k, s] of part.C) if (kA(k) === kB(k)) top[kA(k)] = INF; else if (E.get(k) && E.get(k).length === 2) for (const v of [kA(k), kB(k)]) top[v] = Math.max(top[v], s, 0); // a crease that runs into an opening carries on across the rim
  part.F.forEach((f, fi) => f.forEach((x, i) => { const y = f[(i + 1) % f.length], k = ek(x, y); if (E.get(k).length !== 1) return; F.push(out ? [x, y, y + n, x + n] : [y, x, x + n, y + n]); owner.push([fi, k]); K.set(k, INF); K.set(ek(x + n, y + n), INF); for (const v of [x, y]) { const z = cnt[v] === 1 ? INF : top[v]; if (z > 0) K.set(ek(v, v + n), z); } }));
  return { ...part, shell: null, P: Array.from(part.P).concat(q.P), F, C: K, wall: { n, nf: part.F.length, owner, t: Math.abs(t), out } };
}
/* faces of the finished solid belong to a face of the cage a person edits */
const ownFace = (s, f) => s.wall ? s.wall.own(f) : f;
/* spots where the other side of the wall has turned inside out: the wall is thicker than the shape has room for */
function folds(s) { if (!s.wall || s.wall.eased) return []; if (s.wall.bare) return folds(s.wall.bare).map(c => ({ p: c.p, f: [s.wall.own(s.wall.nf + c.f[0]), s.wall.nf + c.f[0]] })); /* the inside is counted from this part's own faces */ const S = C.limitVerts(s), o = [], { nf } = s.wall; for (let f = 0; f < nf; f++) if (V.dot(C.faceN(S, s.F[f]), C.faceN(S, s.F[f + nf])) > -.15) o.push({ p: C.mid(S, s.F[f]), f: [f, f + nf] }); return o; }
/* real thickness, measured from one side of the wall straight to the other */
function thickness(part, want = 1500) {
  let s = solidOf(part); if (!s.wall) return null; s = s.wall.bare || s; const L = s.F.length > 1500 ? 1 : s.F.length > 400 ? 2 : 3, { t, pos } = C.evaluate(s, L), fv = t.last.fv, mids = [], { nf } = s.wall;
  for (let q = 0; q < t.parent.length; q++) if (t.parent[q] < nf) mids.push(V.mul([0, 1, 2, 3].map(i => pt(pos, fv[4 * q + i])).reduce(V.add), .25));
  const w = s.wall.t * 2.5, ask = index(soup(pos, fv, q => t.parent[q] >= nf && t.parent[q] < 2 * nf), w);
  let lo = 1e9, hi = 0, sum = 0, m = 0; const step = Math.max(1, Math.floor(mids.length / want)); for (let i = 0; i < mids.length; i += step) { const c = ask(mids[i]), b = c ? c.d : w; lo = Math.min(lo, b); hi = Math.max(hi, b); sum += b; m++; } return { min: lo, max: hi, avg: sum / m, want: s.wall.t };
}
/* triangles in a tree of boxes, for asking "what is the nearest point of this surface, within reach w" */
function closest(T, o, p, out) { // closest point on triangle at offset o (Ericson); returns squared distance
  const ax = T[o], ay = T[o + 1], az = T[o + 2], abx = T[o + 3] - ax, aby = T[o + 4] - ay, abz = T[o + 5] - az, acx = T[o + 6] - ax, acy = T[o + 7] - ay, acz = T[o + 8] - az, px = p[0] - ax, py = p[1] - ay, pz = p[2] - az;
  const d1 = abx * px + aby * py + abz * pz, d2 = acx * px + acy * py + acz * pz; let u, w;
  if (d1 <= 0 && d2 <= 0) u = w = 0; else { const bx = px - abx, by = py - aby, bz = pz - abz, d3 = abx * bx + aby * by + abz * bz, d4 = acx * bx + acy * by + acz * bz; if (d3 >= 0 && d4 <= d3) { u = 1; w = 0; } else { const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { u = d1 / (d1 - d3 || 1); w = 0; } else { const cx = px - acx, cy = py - acy, cz = pz - acz, d5 = abx * cx + aby * cy + abz * cz, d6 = acx * cx + acy * cy + acz * cz; if (d6 >= 0 && d5 <= d6) { u = 0; w = 1; } else { const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { u = 0; w = d2 / (d2 - d6 || 1); } else { const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + d5 - d6 || 1); u = 1 - w; } else { const s = 1 / (va + vb + vc || 1); u = vb * s; w = vc * s; } } } } } }
  out[0] = ax + abx * u + acx * w; out[1] = ay + aby * u + acy * w; out[2] = az + abz * u + acz * w; const x = p[0] - out[0], y = p[1] - out[1], z = p[2] - out[2]; return x * x + y * y + z * z;
}
function index(T, w) {
  const n = T.length / 9, id = new Int32Array(n), mid = new Float64Array(3 * n), box = [], kid = []; for (let t = 0; t < n; t++) { id[t] = t; for (let i = 0; i < 3; i++) mid[3 * t + i] = T[9 * t + i] + T[9 * t + 3 + i] + T[9 * t + 6 + i]; }
  const build = (a, b) => { const me = kid.length / 2; kid.push(0, 0); const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], l = lo.slice(), h = hi.slice(); for (let k = a; k < b; k++) for (let i = 0; i < 3; i++) { const t = id[k]; for (let c = 0; c < 9; c += 3) { const x = T[9 * t + c + i]; if (x < lo[i]) lo[i] = x; if (x > hi[i]) hi[i] = x; } const m = mid[3 * t + i]; if (m < l[i]) l[i] = m; if (m > h[i]) h[i] = m; } box.push(...lo, ...hi);
    if (b - a <= 4) { kid[2 * me] = -a - 1; kid[2 * me + 1] = b; return me; } const s = h.map((x, i) => x - l[i]), ax = s[0] >= s[1] && s[0] >= s[2] ? 0 : s[1] >= s[2] ? 1 : 2, half = (l[ax] + h[ax]) / 2; let c = a; for (let k = a; k < b; k++) if (mid[3 * id[k] + ax] < half) { const t = id[k]; id[k] = id[c]; id[c++] = t; } if (c === a || c === b) c = (a + b) >> 1; const x = build(a, c), y = build(c, b); kid[2 * me] = x; kid[2 * me + 1] = y; return me; };
  if (n) build(0, n); const B = Float64Array.from(box), K = Int32Array.from(kid), go = [], at = [], tmp = [0, 0, 0], lim = w * w * (1 + 1e-9);
  const off = (q, x, y, z) => { q *= 6; let e = 0, d = B[q] - x; if (d > 0) e += d * d; else if ((d = x - B[q + 3]) > 0) e += d * d; if ((d = B[q + 1] - y) > 0) e += d * d; else if ((d = y - B[q + 4]) > 0) e += d * d; if ((d = B[q + 2] - z) > 0) e += d * d; else if ((d = z - B[q + 5]) > 0) e += d * d; return e; };
  return (p, far) => { if (!n) return null; const x = p[0], y = p[1], z = p[2]; let b = far ? far * far : lim, r = null, k = 0; go[0] = 0; at[0] = off(0, x, y, z); while (k >= 0) { const q = go[k], e = at[k--]; if (e >= b) continue; if (K[2 * q] < 0) { for (let i = -K[2 * q] - 1; i < K[2 * q + 1]; i++) { const o = 9 * id[i], d = closest(T, o, p, tmp); if (d < b) { b = d; r = r || [0, 0, 0]; r[0] = tmp[0]; r[1] = tmp[1]; r[2] = tmp[2]; r.o = o; } } continue; } const c = K[2 * q], f = K[2 * q + 1], u = off(c, x, y, z), v = off(f, x, y, z); if (u < v) { go[++k] = f; at[k] = v; go[++k] = c; at[k] = u; } else { go[++k] = c; at[k] = u; go[++k] = f; at[k] = v; } } return r && { d: Math.sqrt(b), q: r }; };
}
const soup = (pos, fv, keep) => { const o = []; for (let i = 0; i < fv.length; i += 4) if (!keep || keep(i / 4)) for (const j of [0, 1, 2, 0, 2, 3]) { const v = 3 * fv[i + j]; o.push(pos[v], pos[v + 1], pos[v + 2]); } return Float64Array.from(o); };
/* places where the finished surface runs through itself. level: how fine, -1 for the cage itself */
function crossings(s, max = 40, level, own) { // own: the piece each face belongs to, where separate pieces may lie in each other, such as strands of hair
  const nq0 = s.F.length, L = level !== undefined ? level : nq0 > 1200 ? 1 : nq0 > 250 ? 2 : 3, { t, pos } = L < 0 ? { t: { last: { fv: s.F.flat() }, parent: s.F.map((_, i) => i) }, pos: s.P } : C.evaluate(s, L), fv = t.last.fv, nt = fv.length / 2, T = new Uint32Array(3 * nt); for (let q = 0, k = 0; q < fv.length; q += 4) for (const o of [0, 1, 2, 0, 2, 3]) T[k++] = 3 * fv[q + o];
  let len = 0; for (let i = 0; i < nt; i++) len += Math.hypot(pos[T[3 * i]] - pos[T[3 * i + 1]], pos[T[3 * i] + 1] - pos[T[3 * i + 1] + 1], pos[T[3 * i] + 2] - pos[T[3 * i + 1] + 2]); const b = C.bounds(pos), w = Math.max(len / nt * 1.5, Math.max(...b.size) / 90) || 1, n = b.size.map(x => Math.floor(x / w) + 1), box = new Float32Array(6 * nt), g = new Map();
  for (let i = 0; i < nt; i++) { const c = [0, 0, 0, 0, 0, 0]; for (let d = 0; d < 3; d++) { const x = pos[T[3 * i] + d], y = pos[T[3 * i + 1] + d], z = pos[T[3 * i + 2] + d]; box[6 * i + d] = Math.min(x, y, z); box[6 * i + 3 + d] = Math.max(x, y, z); c[d] = Math.floor((box[6 * i + d] - b.min[d]) / w); c[d + 3] = Math.floor((box[6 * i + 3 + d] - b.min[d]) / w); } for (let x = c[0]; x <= c[3]; x++) for (let y = c[1]; y <= c[4]; y++) for (let z = c[2]; z <= c[5]; z++) { const k = (z * n[1] + y) * n[0] + x, l = g.get(k); l ? l.push(i) : g.set(k, [i]); } }
  const hits = [], seen = new Set(), E = 1e-4; const seg = (a, b, i) => { const p = T[3 * i], q = T[3 * i + 1], r = T[3 * i + 2], dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2], ux = pos[q] - pos[p], uy = pos[q + 1] - pos[p + 1], uz = pos[q + 2] - pos[p + 2], vx = pos[r] - pos[p], vy = pos[r + 1] - pos[p + 1], vz = pos[r + 2] - pos[p + 2], hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx, det = ux * hx + uy * hy + uz * hz, sc = Math.sqrt((dx * dx + dy * dy + dz * dz) * (ux * ux + uy * uy + uz * uz) * (vx * vx + vy * vy + vz * vz)); if (Math.abs(det) < 1e-5 * sc) return null; const f = 1 / det, sx = pos[a] - pos[p], sy = pos[a + 1] - pos[p + 1], sz = pos[a + 2] - pos[p + 2], u = f * (sx * hx + sy * hy + sz * hz); if (u < E || u > 1 - E) return null; const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = f * (dx * qx + dy * qy + dz * qz); if (v < E || u + v > 1 - E) return null; const t = f * (vx * qx + vy * qy + vz * qz); return t > E && t < 1 - E ? [pos[a] + dx * t, pos[a + 1] + dy * t, pos[a + 2] + dz * t] : null; };
  for (const l of g.values()) for (let x = 0; x < l.length; x++) for (let y = 0; y < x; y++) { const i = l[x], j = l[y], a = 6 * i, c = 6 * j; if (box[a] > box[c + 3] || box[c] > box[a + 3] || box[a + 1] > box[c + 4] || box[c + 1] > box[a + 4] || box[a + 2] > box[c + 5] || box[c + 2] > box[a + 5]) continue; const A = [T[3 * i], T[3 * i + 1], T[3 * i + 2]], B = [T[3 * j], T[3 * j + 1], T[3 * j + 2]]; if (A.some(v => B.includes(v))) continue; const k = i > j ? i * nt + j : j * nt + i; if (seen.has(k)) continue; let h = null; for (let e = 0; e < 3 && !h; e++) h = seg(A[e], A[(e + 1) % 3], j) || seg(B[e], B[(e + 1) % 3], i); if (h && !(own && own[t.parent[i >> 1]] !== own[t.parent[j >> 1]])) { seen.add(k); hits.push({ p: h, f: [t.parent[i >> 1], t.parent[j >> 1]] }); if (hits.length >= max) return hits; } }
  return hits;
}
function pieces(F) { const E = C.adj(F).E, id = new Int32Array(F.length).fill(-1), out = []; for (let s = 0; s < F.length; s++) if (id[s] < 0) { const l = [s]; id[s] = out.length; for (let i = 0; i < l.length; i++) { const f = F[l[i]]; for (let j = 0; j < f.length; j++) for (const g of E.get(ek(f[j], f[(j + 1) % f.length]))) if (id[g] < 0) { id[g] = out.length; l.push(g); } } out.push(l); } return out; }
const volumeOf = s => { const { t, pos } = C.evaluate(s, s.F.length > 1500 ? 1 : 2), F = []; for (let i = 0; i < t.last.fv.length; i += 4) F.push(t.last.fv.subarray(i, i + 4)); return C.volume(pos, F); };
/* parts made of many overlapping closed tubes: hair, fur, thread */
const STRANDS = '#strands', strands = p => (p.sets || []).some(s => s.name === STRANDS && s.ids.length);
function inspect(part) {
  const s = solidOf(part), o = { closed: C.isClosed(s.F), quads: s.F.every(f => f.length === 4), cross: [], pieces: 0, volume: 0, wall: part.shell ? thickness(part) : null }; o.cross = folds(s); o.folded = o.cross.length > 0; const pc = pieces(s.F), loose = strands(part) && pc.length > 1; if (!o.folded) { let own; if (loose) { own = new Int32Array(s.F.length); pc.forEach((l, i) => l.forEach(f => own[f] = i)); } o.cross = crossings(s, 40, undefined, own); } if (loose) o.strands = pc.length; o.volume = o.closed ? volumeOf(s) : 0;
  if (s.wall && s.wall.eased) o.eased = s.wall.eased.length; o.pieces = o.closed ? pc.filter(l => pc.length === 1 || C.volume(s.P, l.map(i => s.F[i])) > 0).length : pc.length; o.ok = o.closed && !o.cross.length && o.volume > 0; return o;
}
/* whole documents: every wall made real. For games a wall nobody can see (no opening) is left out. */
const finished = (doc, game) => C.expand({ ...doc, parts: (root.Joins ? root.Joins.flat(doc) : doc).parts.map(p => !p.shell ? p : game && !p.shell.out && C.isClosed(p.F) ? { ...p, shell: null } : { ...solidOf(p), repeat: p.repeat, id: p.id, name: p.name }) });
root.Solid = { strands, STRANDS, index, soup, finished, closest, of: solidOf, inspect, thickness, crossings, folds, pieces, ownFace, volumeOf };
if (typeof module !== 'undefined') module.exports = root.Solid;
})(typeof globalThis !== 'undefined' ? globalThis : window);
