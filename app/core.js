/* Geometry core. No DOM: runs in the page and in Node.
   A part is a control cage: P flat xyz, F faces (vertex loops), C Map(edgeKey -> sharpness).
   Its surface is the Catmull-Clark limit of that cage, which is a bicubic B-spline (NURBS, all
   weights 1) on every regular face. The quads for games and the patches for CAD are both read
   off that one surface. */
(function (root) {
'use strict';
/* FLAT marks a line that only divides a flat side into quads. It stays straight, so quads of very different size beside a hollow corner
   cannot fold over it, and it is no edge: it does not count at the points it ends in, and nobody can pick it as sharp */
const INF = 10, FLAT = .001, LEVEL = 99, B21 = 2097152;
const ek = (a, b) => a < b ? a * B21 + b : b * B21 + a;
const kA = k => Math.floor(k / B21), kB = k => k % B21;
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]), norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
};
const pt = (P, i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
const put = (P, i, v) => { P[3 * i] = v[0]; P[3 * i + 1] = v[1]; P[3 * i + 2] = v[2]; };
const AX = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0], '+z': [0, 0, 1], '-z': [0, 0, -1] };
const fail = m => { throw new Error(m); };
const num = (v, d) => { if (v === undefined || v === null) return d; v = +v; if (!isFinite(v)) fail('Expected a number'); return v; };
const vec = (v, d) => { if (v === undefined || v === null) return d; if (typeof v === 'string' && AX[v]) return AX[v].slice(); if (typeof v === 'number') return [v, v, v]; if (!Array.isArray(v) || v.length < 3 || v.some(x => !isFinite(+x))) fail('Expected [x,y,z]'); return [+v[0], +v[1], +v[2]]; };

/* ---------- subdivision ---------- */
function buildLevel(fo, fv, nV, sharp) {
  const nF = fo.length - 1, nC = fv.length, fe = new Uint32Array(nC), map = new Map();
  const ev0 = [], ev1 = [], ef0 = [], ef1 = [];
  for (let f = 0; f < nF; f++) for (let i = fo[f]; i < fo[f + 1]; i++) {
    const a = fv[i], b = fv[i + 1 < fo[f + 1] ? i + 1 : fo[f]], k = ek(a, b);
    let e = map.get(k);
    if (e === undefined) { e = ev0.length; map.set(k, e); ev0.push(a); ev1.push(b); ef0.push(f); ef1.push(-1); } else ef1[e] = f;
    fe[i] = e;
  }
  const nE = ev0.length, es = new Float32Array(nE);
  const pins = new Map(); sharp.forEach((s, k) => { const e = map.get(k); if (e !== undefined) es[e] = s < .01 ? LEVEL : s; else if (kA(k) === kB(k) && kA(k) < nV) pins.set(kA(k), s); }); // an entry from a point to itself is a sharp corner point
  const lines = [], val = new Uint16Array(nV), nf = new Uint16Array(nV), sc = new Uint8Array(nV), ss = new Float32Array(nV), ca = new Int32Array(nV).fill(-1), cb = new Int32Array(nV).fill(-1), bd = new Uint8Array(nV);
  for (let i = 0; i < nC; i++) nf[fv[i]]++;
  for (let e = 0; e < nE; e++) {
    const a = ev0[e], b = ev1[e], open = ef1[e] < 0, s = open ? INF : es[e];
    val[a]++; val[b]++; if (open) { bd[a] = bd[b] = 1; }
    if (s === LEVEL) { lines.push(e); continue; } if (s > 0) for (const [v, o] of [[a, b], [b, a]]) { if (sc[v] === 0) ca[v] = o; else if (sc[v] === 1) cb[v] = o; sc[v]++; ss[v] += Math.min(s, INF); }
  }
  for (const e of lines) for (const [v, o] of [[ev0[e], ev1[e]], [ev1[e], ev0[e]]]) { if (sc[v] && ss[v] < 1e4) continue; if (!sc[v]) ca[v] = o; else if (sc[v] === 1) cb[v] = o; sc[v]++; ss[v] += 1e5; }
  const kind = new Uint8Array(nV), vw = new Float32Array(nV);
  for (let v = 0; v < nV; v++) {
    if (sc[v] === 2) { kind[v] = bd[v] && nf[v] === 1 ? 2 : 1; vw[v] = Math.min(1, ss[v] / 2); }
    else if (sc[v] > 2) { kind[v] = 2; vw[v] = Math.min(1, ss[v] / sc[v]); }
  }
  for (const v of pins.keys()) if (val[v]) { kind[v] = 2; vw[v] = 1; }
  return { pins, fo, fv, nV, nF, nE, fe, map, ev0: Uint32Array.from(ev0), ev1: Uint32Array.from(ev1), ef0: Int32Array.from(ef0), ef1: Int32Array.from(ef1), es, val, kind, vw, ca, cb, bd };
}
function evalLevel(L, P, out) {
  const { fo, fv, nV, nF, nE, ev0, ev1, ef0, ef1, es, val, kind, vw, ca, cb } = L;
  const S = new Float64Array(3 * nV), oF = nV, oE = nV + nF;
  for (let f = 0; f < nF; f++) {
    let x = 0, y = 0, z = 0; const n = fo[f + 1] - fo[f];
    for (let i = fo[f]; i < fo[f + 1]; i++) { const v = 3 * fv[i]; x += P[v]; y += P[v + 1]; z += P[v + 2]; }
    x /= n; y /= n; z /= n; const o = 3 * (oF + f); out[o] = x; out[o + 1] = y; out[o + 2] = z;
    for (let i = fo[f]; i < fo[f + 1]; i++) { const v = 3 * fv[i]; S[v] += x; S[v + 1] += y; S[v + 2] += z; }
  }
  for (let e = 0; e < nE; e++) {
    const a = 3 * ev0[e], b = 3 * ev1[e], o = 3 * (oE + e), w = ef1[e] < 0 ? 1 : Math.min(1, es[e]);
    const f0 = 3 * (oF + ef0[e]), f1 = 3 * (oF + ef1[e]);
    for (let d = 0; d < 3; d++) {
      const m = (P[a + d] + P[b + d]) / 2;
      out[o + d] = w === 1 ? m : w * m + (1 - w) * (m / 2 + (out[f0 + d] + out[f1 + d]) / 4);
      S[a + d] += P[b + d]; S[b + d] += P[a + d];
    }
  }
  for (let v = 0; v < nV; v++) {
    const n = val[v], k = kind[v], w = vw[v], q = 3 * v;
    for (let d = 0; d < 3; d++) {
      const p = P[q + d];
      const sm = n ? (n - 2) / n * p + S[q + d] / (n * n) : p;
      if (!k) out[q + d] = sm;
      else { const h = k === 2 ? p : .75 * p + .125 * (P[3 * ca[v] + d] + P[3 * cb[v] + d]); out[q + d] = w >= 1 ? h : w * h + (1 - w) * sm; }
    }
  }
  return out;
}
function childFaces(L) {
  const { fo, fv, nV, nF, fe } = L, n = fv.length, nfv = new Uint32Array(4 * n), nfo = new Uint32Array(n + 1), par = new Uint32Array(n);
  let c = 0;
  for (let f = 0; f < nF; f++) for (let i = fo[f]; i < fo[f + 1]; i++, c++) {
    const pv = i > fo[f] ? i - 1 : fo[f + 1] - 1;
    nfv[4 * c] = fv[i]; nfv[4 * c + 1] = nV + nF + fe[i]; nfv[4 * c + 2] = nV + f; nfv[4 * c + 3] = nV + nF + fe[pv]; par[c] = f;
  }
  for (let i = 0; i <= n; i++) nfo[i] = 4 * i;
  return { fo: nfo, fv: nfv, par };
}
function childSharp(L) {
  const m = new Map(), o = L.nV + L.nF; for (const [v, s] of L.pins) m.set(ek(v, v), s);
  for (let e = 0; e < L.nE; e++) if (L.es[e] > 0) { const s = L.es[e] === LEVEL ? FLAT : L.es[e] >= INF ? INF : L.es[e] - 1; if (s > 0) { m.set(ek(L.ev0[e], o + e), s); m.set(ek(L.ev1[e], o + e), s); } }
  return m;
}
/* Refinement tables for a topology. Positions are evaluated separately so drags stay cheap. */
function refine(F, C, nV, L) {
  let fo = new Uint32Array(F.length + 1), n = 0; F.forEach((f, i) => { fo[i] = n; n += f.length; }); fo[F.length] = n;
  let fv = new Uint32Array(n); n = 0; for (const f of F) for (const v of f) fv[n++] = v;
  let sharp = C, parent = Uint32Array.from(F, (_, i) => i);
  const levels = []; let lv = buildLevel(fo, fv, nV, C);
  const base = lv; let chains = null;
  chains = Array.from({ length: base.nE }, (_, e) => [base.ev0[e], base.ev1[e]]);
  let N = nV;
  for (let l = 0; l < L; l++) {
    levels.push(lv);
    const c = childFaces(lv), np = new Uint32Array(c.par.length); for (let i = 0; i < np.length; i++) np[i] = parent[c.par[i]];
    chains = chains.map(ch => { const r = [ch[0]]; for (let i = 1; i < ch.length; i++) r.push(lv.nV + lv.nF + lv.map.get(ek(ch[i - 1], ch[i])), ch[i]); return r; });
    sharp = childSharp(lv); N = lv.nV + lv.nF + lv.nE; parent = np; fo = c.fo; fv = c.fv;
    lv = buildLevel(fo, fv, N, sharp);
  }
  return { F, C, nV, L, levels, last: lv, parent, chains, base, N, counts: levels.map(x => x.nV).concat(N) };
}
function limit(lv, P) {
  const { fv, nV, nF, nE, ev0, ev1, val, kind, vw, ca, cb } = lv, S = new Float64Array(3 * nV), out = new Float32Array(3 * nV);
  for (let f = 0; f < nF; f++) for (let i = 0; i < 4; i++) { const v = 3 * fv[4 * f + i], o = 3 * fv[4 * f + (i + 2 & 3)]; S[v] += P[o]; S[v + 1] += P[o + 1]; S[v + 2] += P[o + 2]; }
  for (let e = 0; e < nE; e++) { const a = 3 * ev0[e], b = 3 * ev1[e]; for (let d = 0; d < 3; d++) { S[a + d] += 4 * P[b + d]; S[b + d] += 4 * P[a + d]; } }
  for (let v = 0; v < nV; v++) {
    const n = val[v], q = 3 * v, k = kind[v], w = vw[v];
    for (let d = 0; d < 3; d++) {
      const p = P[q + d], sm = n ? (n * n * p + S[q + d]) / (n * (n + 5)) : p;
      out[q + d] = !k ? sm : (h => w >= 1 ? h : w * h + (1 - w) * sm)(k === 2 ? p : (4 * p + P[3 * ca[v] + d] + P[3 * cb[v] + d]) / 6);
    }
  }
  return out;
}
const lru = [];
function sameTopo(t, F, C) {
  if (t.F === F && t.C === C) return true;
  if (t.F.length !== F.length || t.C.size !== C.size) return false;
  if (t.F !== F) for (let i = 0; i < F.length; i++) { const a = t.F[i], b = F[i]; if (a === b) continue; if (a.length !== b.length) return false; for (let j = 0; j < a.length; j++) if (a[j] !== b[j]) return false; }
  if (t.C !== C) for (const [k, s] of C) if (t.C.get(k) !== s) return false;
  return true;
}
function tables(part, L) {
  const nV = part.P.length / 3;
  for (let i = lru.length - 1; i >= 0; i--) { const t = lru[i]; if (t.L === L && t.nV === nV && sameTopo(t, part.F, part.C)) { lru.splice(i, 1); lru.push(t); return t; } }
  const t = refine(part.F, part.C, nV, L); lru.push(t); if (lru.length > 24) lru.shift(); return t;
}
function evaluate(part, L) {
  const t = tables(part, L); let P = part.P;
  for (const lv of t.levels) P = evalLevel(lv, P, new Float64Array(3 * (lv.nV + lv.nF + lv.nE)));
  return { t, pos: limit(t.last, P) };
}
function semiDepth(C) { let m = 0; for (const s of C.values()) if (s < INF && s > m) m = s; return m ? Math.min(4, Math.ceil(m) + 1) : 1; }
/* Only a point on a half-sharp crease, or where a sharp one ends, needs all the levels: every other point already has its exact place after the first. So on a large cage
   just the faces round those points are refined further, which takes a moment where the whole cage would take many seconds. */
function limitNear(part, L) {
  const n = part.P.length / 3, hot = new Uint8Array(n), out = evaluate(part, 1).pos.slice(0, 3 * n); const ends = new Uint8Array(n); for (const [k, s] of part.C) { const a = kA(k), b = kB(k); if (a === b) continue; if (s < INF && s >= .01) hot[a] = hot[b] = 1; if (s > 0) for (const v of [a, b]) if (ends[v] < 2) ends[v]++; } for (let v = 0; v < n; v++) if (ends[v] === 1) hot[v] = 1;
  const ix = new Int32Array(n).fill(-1), old = []; let fo = [0], fv = []; const at = v => { if (ix[v] < 0) { ix[v] = old.length; old.push(v); } return ix[v]; };
  for (const f of part.F) if (f.some(v => hot[v])) { for (const v of f) fv.push(at(v)); fo.push(fv.length); }
  let P = old.flatMap(v => pt(part.P, v)), C = new Map(), nV = old.length; for (const [k, s] of part.C) { const a = ix[kA(k)], b = ix[kB(k)]; if (a >= 0 && b >= 0) C.set(ek(a, b), s); }
  let lv = buildLevel(Uint32Array.from(fo), Uint32Array.from(fv), nV, C);
  for (let l = 0; l < L; l++) {
    const Q = evalLevel(lv, P, new Float64Array(3 * (lv.nV + lv.nF + lv.nE))), c = childFaces(lv), cs = childSharp(lv), re = new Int32Array(Q.length / 3).fill(-1); for (let i = 0; i < old.length; i++) re[i] = i;
    let m = old.length; const q = [], R = P.length ? Array.from(Q.subarray(0, 3 * m)) : []; for (let f = 0; f < c.par.length; f++) { const v = c.fv[4 * f]; if (v >= old.length || !hot[old[v]]) continue; for (let i = 0; i < 4; i++) { const w = c.fv[4 * f + i]; if (re[w] < 0) { re[w] = m++; R.push(Q[3 * w], Q[3 * w + 1], Q[3 * w + 2]); } q.push(re[w]); } }
    const C2 = new Map(); for (const [k, s] of cs) { const a = re[kA(k)], b = re[kB(k)]; if (a >= 0 && b >= 0) C2.set(ek(a, b), s); } P = R; lv = buildLevel(Uint32Array.from({ length: q.length / 4 + 1 }, (_, i) => 4 * i), Uint32Array.from(q), m, C2);
  }
  const S = limit(lv, P); old.forEach((v, i) => { if (hot[v]) for (let d = 0; d < 3; d++) out[3 * v + d] = S[3 * i + d]; }); return out;
}
const lvc = new WeakMap();
function limitVerts(part) { // where each cage vertex lands on the surface
  const c = lvc.get(part.P); if (c && c.F === part.F && c.C === part.C) return c.r;
  const L = semiDepth(part.C); let r = L > 1 && part.F.length * 4 ** L > 2e4 ? limitNear(part, L) : evaluate(part, L).pos.subarray(0, part.P.length); lvc.set(part.P, { F: part.F, C: part.C, r }); return r;
}
/* normals with splits along sharp edges; returns render slots */
function slots(t) {
  if (t.slots) return t.slots;
  const lv = t.last, nC = lv.fv.length, up = new Int32Array(nC).fill(-1), sv = new Uint8Array(lv.nV);
  let any = false; for (let e = 0; e < lv.nE; e++) if (lv.es[e] > 0 && lv.es[e] !== LEVEL) { sv[lv.ev0[e]] = sv[lv.ev1[e]] = 1; any = true; }
  const slot = new Uint32Array(nC), vert = []; const vs = new Int32Array(lv.nV).fill(-1);
  const find = x => { while (up[x] >= 0) x = up[x]; return x; };
  if (any) {
    const at = (f, v) => { for (let i = 0; i < 4; i++) if (lv.fv[4 * f + i] === v) return 4 * f + i; };
    for (let e = 0; e < lv.nE; e++) if ((!(lv.es[e] > 0) || lv.es[e] === LEVEL) && lv.ef1[e] >= 0) for (const v of [lv.ev0[e], lv.ev1[e]]) if (sv[v]) { const a = find(at(lv.ef0[e], v)), b = find(at(lv.ef1[e], v)); if (a !== b) up[a] = b; }
  }
  const rs = new Map();
  for (let c = 0; c < nC; c++) { const v = lv.fv[c]; if (!sv[v]) { if (vs[v] < 0) { vs[v] = vert.length; vert.push(v); } slot[c] = vs[v]; } else { const r = find(c); let s = rs.get(r); if (s === undefined) { s = vert.length; vert.push(v); rs.set(r, s); } slot[c] = s; } }
  return t.slots = { slot, vert: Uint32Array.from(vert) };
}
function normals(t, pos) {
  const { slot, vert } = slots(t), fv = t.last.fv, N = new Float32Array(3 * vert.length);
  for (let f = 0; f < fv.length; f += 4) {
    const a = 3 * fv[f], b = 3 * fv[f + 1], c = 3 * fv[f + 2], d = 3 * fv[f + 3];
    const ux = pos[c] - pos[a], uy = pos[c + 1] - pos[a + 1], uz = pos[c + 2] - pos[a + 2], wx = pos[d] - pos[b], wy = pos[d + 1] - pos[b + 1], wz = pos[d + 2] - pos[b + 2];
    const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
    for (let i = 0; i < 4; i++) { const s = 3 * slot[f + i]; N[s] += x; N[s + 1] += y; N[s + 2] += z; }
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return N;
}

/* ---------- topology helpers ---------- */
const ac = new WeakMap();
function adj(F) {
  let a = ac.get(F); if (a) return a;
  const E = new Map(), vf = new Map();
  F.forEach((f, i) => { for (let j = 0; j < f.length; j++) { const v = f[j], w = f[(j + 1) % f.length], k = ek(v, w); const e = E.get(k); e ? e.push(i) : E.set(k, [i]); const l = vf.get(v); l ? l.push(i) : vf.set(v, [i]); } });
  a = { E, vf }; ac.set(F, a); return a;
}
function vertEdges(F) { const a = adj(F); if (!a.ve) { a.ve = new Map(); for (const k of a.E.keys()) for (const v of [kA(k), kB(k)]) { const l = a.ve.get(v); l ? l.push(k) : a.ve.set(v, [k]); } } return a.ve; }
const clone = p => ({ ...p, P: Array.from(p.P), F: p.F.slice(), C: new Map(p.C) });
function newellCage(P, f) { let n = [0, 0, 0]; for (let i = 0; i < f.length; i++) { const a = pt(P, f[i]), b = pt(P, f[(i + 1) % f.length]); n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); } return n; }
const faceN = (P, f) => V.norm(newellCage(P, f));
const mid = (P, vs) => { let c = [0, 0, 0]; for (const v of vs) c = V.add(c, pt(P, v)); return V.mul(c, 1 / (vs.length || 1)); };
function bounds(P) { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { const d = i % 3; if (P[i] < a[d]) a[d] = P[i]; if (P[i] > b[d]) b[d] = P[i]; } return { min: a, max: b, size: V.sub(b, a), center: V.lerp(a, b, .5) }; }
function volume(P, F) { let s = 0; for (const f of F) for (let i = 1; i + 1 < f.length; i++) s += V.dot(pt(P, f[0]), V.cross(pt(P, f[i]), pt(P, f[i + 1]))); return s / 6; }
const isClosed = F => { for (const l of adj(F).E.values()) if (l.length !== 2) return false; return true; };
/* Which face each face came from, so a remembered selection can follow an edit. */
function lineage(p) { return p.from = p.from || p.F.map((_, i) => i); }
function keepFaces(p, ok) { const l = lineage(p); p.from = p.F.map((_, i) => l[i]).filter((_, i) => ok(i)); p.F = p.F.filter((_, i) => ok(i)); }
function compact(p) {
  const m = new Map(), P = []; p.F = p.F.map(f => f.map(v => { let n = m.get(v); if (n === undefined) { n = P.length / 3; m.set(v, n); P.push(p.P[3 * v], p.P[3 * v + 1], p.P[3 * v + 2]); } return n; })); p.P = P;
  const E = adj(p.F).E, C = new Map(); p.C.forEach((s, k) => { const a = m.get(kA(k)), b = m.get(kB(k)); if (a !== undefined && b !== undefined && s > 0 && (kA(k) === kB(k) || E.has(ek(a, b)))) C.set(ek(a, b), s); }); p.C = C; return m;
}
function check(p) {
  if (!p.F.length) fail('That would leave nothing of the part');
  const dir = new Set();
  for (const f of p.F) { if (f.length < 3 || new Set(f).size !== f.length) fail('That would fold a face onto itself'); for (let i = 0; i < f.length; i++) { const k = f[i] * B21 + f[(i + 1) % f.length]; if (dir.has(k)) fail('That would join more than two faces at one edge'); dir.add(k); } }
  for (const x of p.P) if (!isFinite(x)) fail('That produced an invalid position');
}
function mirrorMap(P, tol = 2e-3) {
  const g = new Map(), q = 1 / tol, key = (x, y, z) => x + ',' + y + ',' + z, n = P.length / 3, R = Math.round;
  for (let i = 0; i < n; i++) { const k = key(R(P[3 * i] * q), R(P[3 * i + 1] * q), R(P[3 * i + 2] * q)); const l = g.get(k); l ? l.push(i) : g.set(k, [i]); }
  return i => { const x = -P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2]; let b = -1, bd = tol; const X = R(x * q), Y = R(y * q), Z = R(z * q);
    for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) for (let d = -1; d < 2; d++) { const l = g.get(key(X + a, Y + c, Z + d)); if (l) for (const j of l) { const e = Math.hypot(P[3 * j] - x, P[3 * j + 1] - y, P[3 * j + 2] - z); if (e < bd) { bd = e; b = j; } } } return b; };
}
function symFaces(p, fs, sym) {
  if (!sym) return [...new Set(fs)];
  const M = mirrorMap(p.P), a = adj(p.F), out = new Set(fs);
  for (const f of fs) { const m = p.F[f].map(M); if (m.includes(-1)) continue; const s = new Set(m); for (const g of a.vf.get(m[0]) || []) if (p.F[g].length === m.length && p.F[g].every(v => s.has(v))) out.add(g); }
  return [...out];
}
function symEdges(p, es, sym) { if (!sym) return [...new Set(es)]; const M = mirrorMap(p.P), E = adj(p.F).E, out = new Set(es); for (const k of es) { const a = M(kA(k)), b = M(kB(k)); if (a >= 0 && b >= 0 && a !== b && E.has(ek(a, b))) out.add(ek(a, b)); } return [...out]; }
function islands(F, fs) {
  const set = new Set(fs), E = adj(F).E, out = [];
  while (set.size) { const s = set.values().next().value, isl = [s], q = [s]; set.delete(s); while (q.length) { const f = F[q.pop()]; for (let i = 0; i < f.length; i++) for (const g of E.get(ek(f[i], f[(i + 1) % f.length]))) if (set.has(g)) { set.delete(g); isl.push(g); q.push(g); } } out.push(isl); }
  return out;
}
function border(F, fs) { const s = new Set(fs), E = adj(F).E, out = []; for (const i of fs) { const f = F[i]; for (let j = 0; j < f.length; j++) { const a = f[j], b = f[(j + 1) % f.length]; if (!E.get(ek(a, b)).some(g => g !== i && s.has(g))) out.push([a, b, i]); } } return out; }
function chainLoops(de) { const nx = new Map(); for (const [a, b] of de) { if (nx.has(a)) fail('The selection touches itself at a corner'); nx.set(a, b); } const out = []; while (nx.size) { const s = nx.keys().next().value, l = []; let v = s; while (nx.has(v)) { l.push(v); const n = nx.get(v); nx.delete(v); v = n; } if (v !== s) fail('The border of the selection is not a closed loop'); out.push(l); } return out; }
const vertsOf = (F, fs) => { const s = new Set(); for (const f of fs) for (const v of F[f]) s.add(v); return [...s]; };
function areaN(P, F, fs) { let n = [0, 0, 0]; for (const f of fs) n = V.add(n, newellCage(P, F[f])); return V.norm(n); }

/* Move vertices by T(p) and keep the mirrored side in step. */
function transformVerts(p, vs, T, sym) {
  if (!sym) { for (const v of vs) put(p.P, v, T(pt(p.P, v), v)); return; }
  const M = mirrorMap(p.P), S = new Set(vs), todo = [];
  for (const v of vs) {
    const m = M(v); let q = T(pt(p.P, v), v);
    if (m === v) q[0] = 0; else if (m >= 0 && S.has(m)) { const r = T(pt(p.P, m), m); q = [(q[0] - r[0]) / 2, (q[1] + r[1]) / 2, (q[2] + r[2]) / 2]; } else if (m >= 0) todo.push([m, [-q[0], q[1], q[2]]]);
    todo.push([v, q]);
  }
  for (const [v, q] of todo) put(p.P, v, q);
}
/* How far the surface follows when these cage vertices move together (1 = fully). */
function follow(p, vs) {
  const Q = new Float64Array(p.P.length); for (const v of vs) Q[3 * v] = 1;
  const r = limitVerts({ P: Q, F: p.F, C: p.C }); let s = 0; for (const v of vs) s += r[3 * v]; return Math.max(.25, s / vs.length);
}

/* ---------- part operations ---------- */
function extrudeTopo(p, isl, walls) {
  const F = p.F, bd = border(F, isl), dup = new Map(), cnt = new Map(), C0 = p.C, E = adj(F).E;
  for (const f of isl) for (const v of F[f]) cnt.set(v, (cnt.get(v) || 0) + 1);
  for (const [a, b] of bd) for (const v of [a, b]) if (!dup.has(v)) { dup.set(v, p.P.length / 3); p.P.push(p.P[3 * v], p.P[3 * v + 1], p.P[3 * v + 2]); }
  const nF = F.slice(), C = new Map(C0), d = v => dup.has(v) ? dup.get(v) : v, bk = new Set(bd.map(([a, b]) => ek(a, b)));
  for (const i of isl) { const f = F[i]; nF[i] = f.map(d); for (let j = 0; j < f.length; j++) { const k = ek(f[j], f[(j + 1) % f.length]), s = C0.get(k); if (s && !bk.has(k)) { C.delete(k); C.set(ek(d(f[j]), d(f[(j + 1) % f.length])), s); } } }
  const side = [], bs = new Map();
  for (const [a, b, fi] of bd) {
    side.push(nF.length); nF.push([a, b, d(b), d(a)]);
    const s = C0.get(ek(a, b)) || 0; for (const v of [a, b]) bs.set(v, Math.min(bs.has(v) ? bs.get(v) : INF, s));
    if (s) C.set(ek(d(a), d(b)), s); if (s && !walls) C.delete(ek(d(a), d(b)));
  }
  if (walls && !p.mark) bs.forEach((s, v) => { if (s > 0 && cnt.get(v) === 1) C.set(ek(v, d(v)), s); });
  if (!p.mark) dup.forEach((w, v) => C.delete(ek(v, v))); // a pinned corner lets go, so the wall can follow the new block evenly
  p.F = nF; p.C = C;
  return { dup, bd, side, outer: bd.map(([a, b, i]) => (E.get(ek(a, b)) || []).find(g => g !== i)) };
}
/* Crisp edges run through their cage points while smooth surfaces stay inside theirs, so on a round body the corners of a
   panel would stick out and fold. This moves the given cage points until the surface itself passes through the targets. */
function seat(p, T, H, most = 12) { // H: edges to treat as fully crisp meanwhile; their fillets come back afterwards
  if (!T.size) return; const C0 = p.C; p.C = new Map(C0); for (const k of H) p.C.set(k, INF);
  const P0 = p.P; let was = Infinity; for (let it = 0; it < most; it++) { const r = limitVerts(p), Q = p.P.slice(); let e = 0; T.forEach((q, v) => { for (let d = 0; d < 3; d++) { const x = q[d] - r[3 * v + d]; Q[3 * v + d] += x; e = Math.max(e, Math.abs(x)); } }); if (!(e > 1e-5)) break; if (e > was * 1.5) { p.P = P0; break; } was = Math.min(was, e); p.P = Q; }
  p.C = C0;
}
/* nearest point on the smooth surface of some faces; g: their surface at depth 3 */
function onFaces(g, fs) {
  const own = new Set(fs), tr = []; for (let i = 0; i < g.t.last.nF; i++) if (own.has(g.t.parent[i])) { const v = [0, 1, 2, 3].map(j => pt(g.pos, g.t.last.fv[4 * i + j])); tr.push([v[0], v[1], v[2]], [v[0], v[2], v[3]]); }
  return q => { let b = Infinity, o = q; for (const [a, c, d] of tr) { const e1 = V.sub(c, a), e2 = V.sub(d, a), w = V.sub(q, a), A = V.dot(e1, e1), B = V.dot(e1, e2), D = V.dot(e2, e2), x = V.dot(w, e1), y = V.dot(w, e2), k = A * D - B * B; let l; if (k > 1e-16) { let s = (D * x - B * y) / k, t = (A * y - B * x) / k; if (s >= 0 && t >= 0 && s + t <= 1) l = [[s, t]]; } if (!l) { const c1 = z => Math.max(0, Math.min(1, z)), s = c1(x / (A || 1)), t = c1(y / (D || 1)), h = V.sub(e2, e1), u = c1(V.dot(V.sub(w, e1), h) / (V.dot(h, h) || 1)); l = [[s, 0], [0, t], [1 - u, u]]; } for (const [s, t] of l) { const z = V.add(a, V.add(V.mul(e1, s), V.mul(e2, t))), f = V.dist(z, q); if (f < b) { b = f; o = z; } } } return o; };
}
const OPS = {
  push(p, c, x) { const fs = symFaces(p, x.faces(), x.sym), a = num(c.amount, .2); const T = new Map(); for (const isl of islands(p.F, fs)) { const w = wraps(p, isl), n = areaN(p.P, p.F, isl); for (const v of vertsOf(p.F, isl)) { const o = T.get(v), m = w ? w.get(v) : n; T.set(v, o ? V.add(o, m) : m); } } const k = c.raw ? 1 : 1 / follow(p, vertsOf(p.F, fs)); T.forEach((n, v) => put(p.P, v, V.add(pt(p.P, v), V.mul(n, a * k)))); return { faces: x.first(fs) }; },
  extrude(p, c, x) {
    const fs = symFaces(p, x.faces(), x.sym), a = num(c.amount, .3), sides = [], p1 = { ...p }, aim = new Map(), H = [];
    for (const isl of islands(p.F, fs)) {
      const n = c.dir ? V.norm(vec(c.dir)) : areaN(p.P, p.F, isl), own0 = bends(p, isl), rim = border(p.F, isl).map(([A, B]) => ek(A, B)), crisp = !p.mark && num(c.sharp, 1) >= 1 && rim.every(k => p1.C.get(k) >= 1);
      const L0 = crisp ? limitVerts({ ...p1, C: new Map([...p1.C, ...rim.map(k => [k, INF]), ...vertsOf(p.F, isl).filter(v => p.C.has(ek(v, v))).map(v => [ek(v, v), INF])]) }) : null, vs0 = vertsOf(p.F, isl), r = extrudeTopo(p, isl, true), vs = vertsOf(p.F, isl);
      const ctr = mid(p.P, vs), t = num(c.taper, 1), tw = num(c.twist, 0) * Math.PI / 180, own = c.dir || t !== 1 || tw ? null : own0, up = v => own ? own.get(v) : n, back = new Map(); r.dup.forEach((w, v) => back.set(w, v)); const T = (o, v) => { let q = V.sub(o, ctr); if (t !== 1) { const h = V.mul(n, V.dot(q, n)); q = V.add(h, V.mul(V.sub(q, h), t)); } if (tw) q = rot(q, n, tw); return V.add(V.add(ctr, q), V.mul(up(v), a)); };
      const P0 = p.P; for (const v of vs) put(p.P, v, T(pt(P0, v), back.has(v) ? back.get(v) : v));
      r.side.forEach((s, i) => { const o = r.outer[i], [A, B] = r.bd[i]; if (o === undefined) return; const sm = V.dot(faceN(p.P, p.F[s]), faceN(p.P, p.F[o])); if (sm > .9 && p.C.get(ek(A, B))) p.C.delete(ek(A, B)); });
      if (c.sharp !== undefined) for (const [A, B] of r.bd) setC(p, ek(r.dup.get(A), r.dup.get(B)), c.sharp);
      // a recess or boss with crisp edges at both ends: keep its rim on the surface it is cut from
      if (crisp) { const to = aim; for (const v of vs0) { const o = pt(L0, v), w = r.dup.get(v); if (w !== undefined) to.set(v, o); to.set(w === undefined ? v : w, T(o, v)); } const w = v => r.dup.get(v); H.push(...r.bd.flatMap(([A, B]) => [ek(A, B), ek(w(A), w(B)), ek(A, w(A))]).filter(k => p.C.get(k) >= 1)); }
      sides.push(...r.side);
    }
    seat(p, aim, H);
    return { faces: x.first(fs), side: sides };
  },
  inset(p, c, x) {
    const fs = symFaces(p, x.faces(), x.sym); const am = num(c.amount, .15), p1 = { ...p }, aim = new Map(), H = [];
    for (const isl of islands(p.F, fs)) {
      const n = areaN(p.P, p.F, isl), tris = c.round && isl.length > 1 ? isl.flatMap(f => { const q = p.F[f].map(v => pt(p.P, v)); return q.slice(2).map((_, i) => [q[0], q[i + 1], q[i + 2]]); }) : null, crisp = !p.mark && !c.round && num(c.sharp, 0) >= 1, L0 = crisp ? limitVerts(p1) : null, on = crisp ? onFaces(evaluate(p1, 3), isl) : null, vs0 = crisp ? vertsOf(p.F, isl) : [], r = extrudeTopo(p, isl, false), off = new Map(), bent = !!bends(p, isl), nf = new Map(isl.map(f => [f, bent ? faceN(p.P, p.F[f]) : n]));
      for (const [a, b, f] of r.bd) { const e = V.norm(V.sub(pt(p.P, b), pt(p.P, a))), inn = V.norm(V.cross(nf.get(f), e)); for (const v of [a, b]) { const o = off.get(v); o ? o.push(inn) : off.set(v, [inn]); } }
      const nb = new Map(); for (const [a, b] of r.bd) { nb.set(a, b); }
      const loop = [...off.keys()], ctr = mid(p.P, loop); let lim = Infinity;
      const mv = new Map(); off.forEach((l, v) => { let m = l[0]; if (l[1]) { const s = V.add(l[0], l[1]), d = 1 + V.dot(l[0], l[1]); m = V.mul(s, 1 / Math.max(.35, d)); } mv.set(v, m); });
      for (const [a, b] of r.bd) { const e = V.sub(pt(p.P, b), pt(p.P, a)), l = V.len(e), sh = V.dot(V.sub(mv.get(a), mv.get(b)), V.mul(e, 1 / l)); if (sh > 1e-6) lim = Math.min(lim, l / sh); }
      if (am > 0) for (const [a, b, f] of r.bd) { const e = V.norm(V.sub(pt(p.P, b), pt(p.P, a))), i = V.cross(nf.get(f), e); lim = Math.min(lim, 2 * V.dot(V.sub(ctr, pt(p.P, a)), i) || Infinity); }
      const k = isFinite(lim) && lim > 0 ? Math.min(am, lim * .92) : am;
      mv.forEach((m, v) => { const q = r.dup.get(v); put(p.P, q, V.add(pt(p.P, v), V.mul(m, k))); });
      if (crisp) { const to = aim; for (const v of vs0) { const w = r.dup.get(v); to.set(v, pt(L0, v)); if (w !== undefined) to.set(w, on(V.add(pt(L0, v), V.mul(mv.get(v), k)))); } }
      if (c.round) { roundLoop(p, r.bd.map(([a]) => r.dup.get(a)), n, r.bd, r.dup); if (isl.length > 1) for (const w of r.dup.values()) { // over a bent patch the circle follows the patch
        const q = pt(p.P, w); let b = null; for (const f of tris) { const h = rayTri(q, n, ...f); if (h !== null && (b === null || Math.abs(h) < Math.abs(b))) b = h; } if (b !== null) put(p.P, w, V.add(q, V.mul(n, b))); } }
      if (c.sharp !== undefined) for (const [A, B] of r.bd) setC(p, ek(r.dup.get(A), r.dup.get(B)), c.sharp);
      if (crisp) { const nx = new Map(r.bd.map(([a, b]) => [a, b])), hard = new Map(), level = v => { const l = p1.F.filter(f => f.includes(v)).map(f => faceN(p1.P, f)); return l.every(m => V.dot(m, l[0]) > .998); }; for (const [k, s] of p.C) if (s >= 1) for (const v of new Set([kA(k), kB(k)])) hard.set(v, (hard.get(v) || 0) + (kA(k) === kB(k) ? 3 : 1)); H.push(...r.bd.map(([a, b]) => ek(r.dup.get(a), r.dup.get(b)))); for (const [a, b] of r.bd) { const c0 = nx.get(b), d = V.sub(pt(p.P, r.dup.get(b)), pt(p.P, r.dup.get(a))), e = V.sub(pt(p.P, r.dup.get(c0)), pt(p.P, r.dup.get(b))); if (V.dot(d, e) < .64 * V.len(d) * V.len(e)) { const w = r.dup.get(b); setC(p, ek(w, w), c.sharp); H.push(ek(w, w)); }
        /* the mitre of a thin rim: without it the long rim faces pull its corners into the opening */
        const w = r.dup.get(b), turned = V.dot(d, e) < .985 * V.len(d) * V.len(e); if (turned && (p.C.get(ek(a, b)) >= 1 && p.C.get(ek(b, c0)) >= 1 && ((hard.get(b) || 0) > 2 || p.C.get(ek(w, w))) || p.C.get(ek(w, w)) && level(b))) { setC(p, ek(b, w), INF); H.push(ek(b, w)); } } } // a panel keeps its corners
    }
    seat(p, aim, H); return { faces: x.first(fs) };
  },
  move(p, c, x) { const vs = x.verts(), by = vec(c.by, [0, 0, 0]), k = c.raw || c.part_all ? 1 : 1 / follow(p, vs), d = V.mul(by, k); transformVerts(p, vs, q => V.add(q, d), x.sym); return x.keep(); },
  scale(p, c, x) { const vs = x.verts(), s = vec(c.by, [1, 1, 1]), o = vec(c.about, mid(p.P, vs)); transformVerts(p, vs, q => [o[0] + (q[0] - o[0]) * s[0], o[1] + (q[1] - o[1]) * s[1], o[2] + (q[2] - o[2]) * s[2]], x.sym); return x.keep(); },
  rotate(p, c, x) { const vs = x.verts(), o = vec(c.about, mid(p.P, vs)), fs = x.maybeFaces(), a = c.axis && c.axis !== 'normal' ? V.norm(vec(c.axis)) : fs.length ? areaN(p.P, p.F, fs) : [0, 1, 0], r = num(c.degrees, 0) * Math.PI / 180; transformVerts(p, vs, q => V.add(o, rot(V.sub(q, o), a, r)), x.sym); return x.keep(); },
  sharpen(p, c, x) { const es = symEdges(p, x.edgesOrBorder(), x.sym), v = num(c.value, INF); p.C = new Map(p.C); for (const k of es) { setC(p, k, v); if (!(v > 0)) { p.C.delete(ek(kA(k), kA(k))); p.C.delete(ek(kB(k), kB(k))); } } return x.keep(); },
  loop(p, c, x) {
    if (c.beside !== undefined) { const a = num(c.beside, .1); if (!(a > 0)) fail('The distance must be above zero. Use "side" to choose the side'); return { edges: loopAlong(p, x.edges(), a, c.side, x.sym) }; }
    let e = x.edges()[0]; if (e === undefined) fail('Pick an edge for the new loop to cross'); const t = Math.min(.95, Math.max(.05, num(c.t, .5)));
    let or = [kA(e), kB(e)]; const M = x.sym ? mirrorMap(p.P) : null, m = M && [M(or[0]), M(or[1])]; const pos = m && [pt(p.P, m[0] < 0 ? 0 : m[0]), pt(p.P, m[1] < 0 ? 0 : m[1])];
    const r1 = loopCut(p, or, t); let out = r1;
    if (m && m[0] >= 0 && m[1] >= 0 && ek(...m) !== e && adj(p.F).E.has(ek(...m)) && V.dist(pt(p.P, m[0]), pos[0]) < 1e-9) loopCut(p, m, t);
    return { edges: out };
  },
  bevel(p, c, x) { const r = bevel(p, symEdges(p, x.edgesOrBorder(), x.sym), num(c.width, .1), num(c.segments, 2), c.sharp === undefined ? undefined : num(c.sharp), c.profile, c.depth === undefined ? undefined : num(c.depth)); return { faces: r.faces, info: { width: r.width, segments: r.segments } }; },
  shape,
  pocket,
  arch,
  hole(p, c, x) {
    const A0 = x.faces(), amt = c.amount; let A = [...new Set(A0)];
    const n = areaN(p.P, p.F, A), B = new Set();
    for (const f of A) { const o = mid(p.P, p.F[f]); let best = -1, bt = Infinity; p.F.forEach((g, i) => { if (A.includes(i)) return; for (let j = 1; j + 1 < g.length; j++) { const h = rayTri(V.add(o, V.mul(n, -1e-4)), V.mul(n, -1), pt(p.P, g[0]), pt(p.P, g[j]), pt(p.P, g[j + 1])); if (h !== null && h > 1e-3 && h < bt) { bt = h; best = i; } } }); if (best < 0) fail('Nothing on the far side to cut through to'); B.add(best); }
    const Bf = [...B]; if (border(p.F, A).length !== border(p.F, Bf).length) fail('The far side has a different layout, so the hole would not be clean quads. Pick matching faces and use Bridge.');
    const size = Math.sqrt(A.reduce((s, f) => s + V.len(newellCage(p.P, p.F[f])) / 2, 0)), a = amt === undefined ? size * .22 : num(amt), sub = { ...x, sym: false, first: q => q };
    const rd = c.round !== false, sh = c.sharp === undefined ? 3 : num(c.sharp);
    OPS.inset(p, { amount: a, round: rd, sharp: sh }, { ...sub, faces: () => A }); OPS.inset(p, { amount: a, round: rd, sharp: sh }, { ...sub, faces: () => Bf });
    return bridgeFaces(p, A, Bf);
  },
  bridge(p, c, x) { const g = Array.isArray(c.faces) && c.faces.length === 2 ? c.faces.map(s => pickFaces(p, s, x)) : null, is = g && !g[0].some(f => g[1].includes(f)) ? g : islands(p.F, x.faces()); if (is.length !== 2) fail(g ? 'Both ends of the bridge pick the same face. Pick two different faces, one above the other; a loop between them can split one face in two' : 'Bridge needs two separate faces or patches'); return bridgeFaces(p, is[0], is[1], c); },
  delete(p, c, x) {
    const es = c.edges ? symEdges(p, x.edges(), x.sym) : null;
    if (es) { dissolve(p, es); compact(p); return {}; }
    const fs = new Set(symFaces(p, x.faces(), x.sym)); keepFaces(p, i => !fs.has(i)); if (!p.F.length) fail('That is the whole part. Use Remove part instead.'); compact(p); return {};
  },
  fill(p, c, x) {
    const E = adj(p.F).E, de = []; p.F.forEach((f, i) => { for (let j = 0; j < f.length; j++) { const a = f[j], b = f[(j + 1) % f.length]; if (E.get(ek(a, b)).length === 1) de.push([b, a]); } });
    let ls = chainLoops(de); if (!ls.length) fail('There is no opening to fill'); if (c.edges) { const es = new Set(x.edges()); ls = ls.filter(l => l.some((v, i) => es.has(ek(v, l[(i + 1) % l.length])))); if (!ls.length) fail('Pick an edge of the opening'); }
    p.F = p.F.slice(); const out = [];
    for (const l of ls) { const s = p.F.length; fillLoop(p, l); for (let i = s; i < p.F.length; i++) out.push(i); if (c.sharp !== undefined) l.forEach((v, i) => setC(p, ek(v, l[(i + 1) % l.length]), c.sharp)); }
    return { faces: out };
  },
  detail(p) { if (p.F.length > 6000) fail('This part already has a very dense cage'); densify(p); return {}; },
  sculpt(p, c, x) { let ps = c.path || (c.at ? [c.at] : fail('sculpt needs at or path')); const lv0 = limitVerts(p), st = sculptStart(p, c, x.sym, lv0), line = strokeOf(p, ps, c); if (line) sculptDab(p, c, line, x.sym, st); else for (const q of ps) sculptDab(p, c, vec(q), x.sym, st); return x.keep(); },
  quads(p) { if (p.F.every(f => f.length === 4)) fail('Every face is already a quad'); densify(p); return {}; }
};
const NOTOPO = new Set(['push', 'move', 'scale', 'rotate', 'sharpen', 'sculpt']);
function setC(p, k, v) { v = Math.max(0, Math.min(INF, num(v, INF))); v > 0 ? p.C.set(k, v) : p.C.delete(k); }
function rot(q, n, a) { const c = Math.cos(a), s = Math.sin(a), d = V.dot(q, n) * (1 - c), x = V.cross(n, q); return [q[0] * c + x[0] * s + n[0] * d, q[1] * c + x[1] * s + n[1] * d, q[2] * c + x[2] * s + n[2] * d]; }
function rayTri(o, d, a, b, c) { const e1 = V.sub(b, a), e2 = V.sub(c, a), h = V.cross(d, e2), k = V.dot(e1, h); if (Math.abs(k) < 1e-12) return null; const s = V.sub(o, a), u = V.dot(s, h) / k; if (u < -1e-9 || u > 1 + 1e-9) return null; const q = V.cross(s, e1), v = V.dot(d, q) / k; if (v < -1e-9 || u + v > 1 + 1e-9) return null; return V.dot(e2, q) / k; }
function roundLoop(p, loop, n, bd) {
  const ls = chainLoops(bd.map(([a, b], i) => [loop[i], loop[bd.findIndex(q => q[0] === b)]])); if (ls.length !== 1) return; const l = ls[0], c = mid(p.P, l), N = l.length;
  let r = 1e9; for (let i = 0; i < N; i++) { const a = pt(p.P, l[i]), b = pt(p.P, l[(i + 1) % N]), e = V.norm(V.sub(b, a)), w = V.sub(c, a); r = Math.min(r, V.len(V.sub(w, V.mul(e, V.dot(w, e))))); }
  const flat = q => { const d = V.sub(q, c); return V.sub(d, V.mul(n, V.dot(d, n))); }, u = V.norm(flat(pt(p.P, l[0]))), w = V.cross(n, u);
  // spread points evenly, with the phase that moves them least; the cage ring sits outside the circle its spline makes
  let ph = 0; l.forEach((v, i) => { const q = flat(pt(p.P, v)); let a = Math.atan2(V.dot(q, w), V.dot(q, u)) - 2 * Math.PI * i / N; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; ph += a / N; });
  const R = Math.min(r * 1.12, r * 6 / (4 + 2 * Math.cos(2 * Math.PI / N)));
  l.forEach((v, i) => { const a = ph + 2 * Math.PI * i / N, h = V.dot(V.sub(pt(p.P, v), c), n); put(p.P, v, V.add(V.add(c, V.mul(n, h)), V.add(V.mul(u, R * Math.cos(a)), V.mul(w, R * Math.sin(a))))); });
}
/* ---------- a closed loop becomes a circle or a rounded rectangle ---------- */
/* The edges as closed loops of points, each edge used once. */
function closedLoops(es) {
  const nb = new Map(); for (const k of es) for (const [a, b] of [[kA(k), kB(k)], [kB(k), kA(k)]]) nb.has(a) ? nb.get(a).push(b) : nb.set(a, [b]);
  for (const l of nb.values()) if (l.length !== 2) fail(l.length < 2 ? 'Those edges do not close into a loop. Pick a full loop, or the faces inside it' : 'Those edges cross each other. Pick one plain loop, or the faces inside it');
  const out = [], seen = new Set(); for (const s of nb.keys()) { if (seen.has(s)) continue; const l = []; let a = s, from = -1; do { l.push(a); seen.add(a); const [x, y] = nb.get(a), n = x === from ? y : x; from = a; a = n; } while (a !== s); out.push(l); }
  return out;
}
/* Adds lines across the loops until each has at least `need` points. */
function refineLoops(p, loops, need) {
  const p1 = { P: p.P.slice(), F: p.F, C: p.C }, n1 = p1.P.length / 3;
  const segs = loops.map(l => l.map((v, i) => [v, l[(i + 1) % l.length]])), parts = loops.map(l => Math.ceil(need / l.length));
  const relink = from => { const E = adj(p.F).E, ve = vertEdges(p.F); for (const L of segs) for (const s of L) for (let i = 0; i + 1 < s.length; i++) if (!E.has(ek(s[i], s[i + 1]))) { const m = ve.get(s[i]).map(k => kA(k) === s[i] ? kB(k) : kA(k)).find(v => v >= from && E.has(ek(v, s[i + 1]))); if (m === undefined) fail('More lines are needed across this loop, and they do not fit here'); s.splice(i + 1, 0, m); } };
  segs.forEach((L, i) => { for (const s of L) while (s.length - 1 < parts[i]) { const left = parts[i] - s.length + 1; let j = 0, b = 0; for (let q = 0; q + 1 < s.length; q++) { const d = V.dist(pt(p.P, s[q]), pt(p.P, s[q + 1])); if (d > b + 1e-9) { b = d; j = q; } } const from = p.P.length / 3; loopCut(p, [s[j], s[j + 1]], 1 / (left + 1)); relink(from); } });
  if (p.P.length / 3 > n1) keepSurface(p1, p);
  return segs.map(L => L.flatMap(s => s.slice(0, -1)));
}
/* Lines added to a curved body would flatten it between them. This moves the cage of p until its surface runs where that of p1 ran. */
function keepSurface(p1, p) {
  const n1 = p1.P.length / 3, g = evaluate(p1, semiDepth(p1.C)), lv = g.t.levels[0], S = g.pos, Ei = new Map(); for (let i = 0; i < lv.nE; i++) Ei.set(ek(lv.ev0[i], lv.ev1[i]), i); const eAt = k => pt(S, lv.nV + lv.nF + Ei.get(k)), bulge = k => V.sub(eAt(k), V.lerp(pt(S, kA(k)), pt(S, kB(k)), .5)), aim = new Map(), vf = adj(p.F).vf, from = lineage(p);
  for (let v = 0; v < n1; v++) if (vf.has(v)) aim.set(v, pt(S, v));
  for (let v = n1; v < p.P.length / 3; v++) { const q = pt(p.P, v); let got = null; for (const f of new Set(vf.get(v).map(i => from[i]))) { const F = p1.F[f]; if (!F || got) continue; F.forEach((a, i) => { const b = F[(i + 1) % F.length], A = pt(p1.P, a), d = V.sub(pt(p1.P, b), A), t = V.dot(V.sub(q, A), d) / (V.dot(d, d) || 1); if (!got && t > 0 && t < 1 && V.dist(q, V.add(A, V.mul(d, t))) < V.len(d) * 1e-6) got = V.add(V.lerp(pt(S, a), pt(S, b), t), V.mul(bulge(ek(a, b)), 4 * t * (1 - t))); }); }
    if (!got) { const F = p1.F[from[vf.get(v)[0]]]; if (!F || F.length !== 4) continue; const c = F.map(a => pt(p1.P, a)), at = (c, x, y) => V.lerp(V.lerp(c[0], c[1], x), V.lerp(c[3], c[2], x), y); let x = .5, y = .5; for (let i = 0; i < 8; i++) { const r = V.sub(q, at(c, x, y)), a = V.sub(at(c, 1, y), at(c, 0, y)), b = V.sub(at(c, x, 1), at(c, x, 0)), A = V.dot(a, a), B = V.dot(a, b), D = V.dot(b, b), k = A * D - B * B || 1, m = V.dot(r, a), n = V.dot(r, b); x += (D * m - B * n) / k; y += (A * n - B * m) / k; } const s = F.map(a => pt(S, a)), u = F.map((a, i) => bulge(ek(a, F[(i + 1) % 4]))); got = V.add(at(s, x, y), V.add(V.mul(V.lerp(u[0], u[2], y), 4 * x * (1 - x)), V.mul(V.lerp(u[3], u[1], x), 4 * y * (1 - y)))); }
    aim.set(v, got); }
  seat(p, aim, []);
}
/* The points whose smooth line is a rounded rectangle: k[j] steps along side j, one point near each corner. Sides stay straight, and the
   corners follow an arc of radius r within about 2% of r, or half a percent where a side has five steps or more. */
const roundFit = new Map();
/* Where the cage points near a corner lie so that the line comes closest to the arc: x, y along the two sides, u, v how far the corner point sits inside. */
function fitCorner(w, h, r, kw, kh) {
  const key = [w, h, r].map(z => (z / (w + h)).toFixed(4)).join() + (kw > 4) + (kh > 4) + (kw === 4) + (kh === 4), got = roundFit.get(key); if (got) return got;
  const first = (L, k) => k > 4 ? .68 * r : Math.min(1.84 * r, L * .36), z = [first(w, kw) / r, first(h, kh) / r]; z.push((1.757 - (z[0] + z[1]) / 2) / 4, 0); z[3] = z[2];
  const run = (L, k, near, foot) => k > 4 ? [near, 1.2 * r, Math.max(1.2 * r, L / 2)] : k === 4 ? [near, L / 2, L - near] : [near, L - near, L - foot], off = z => { const [x, y, u, v] = z.map(q => q * r), X = run(w, kw, x, u), Y = run(h, kh, y, v), P = [...X.slice().reverse().map((q, i) => [q, kw === 3 && i === 0 ? v : 0]), [u, v], ...Y.map((q, i) => [kh === 3 && i === 2 ? u : 0, q])]; let m = 0; for (let i = 0; i + 3 < P.length; i++) for (let t = 0; t < 1; t += .125) { const s = 1 - t, b = [s * s * s, 3 * t * t * t - 6 * t * t + 4, 3 * t + 3 * t * t - 3 * t * t * t + 1, t * t * t], q = [0, 1].map(d => b.reduce((a, c, j) => a + c * P[i + j][d], 0) / 6), e = q[0] < r && q[1] < r ? Math.abs(Math.hypot(r - q[0], r - q[1]) - r) : Math.min(Math.abs(q[0]), Math.abs(q[1])); m = Math.max(m, e / r); } return m; };
  let e = off(z), step = .15; const hi = [w, h].map((L, i) => Math.max(.3, ([kw, kh][i] > 4 ? 1.1 : L / r * .44))); while (step > .004) { let better = false; for (const d of [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1], [1, 1, 0, 0], [0, 0, 1, 1], [1, 0, -.25, 0], [0, 1, 0, -.25], [1, 1, -.25, -.25], [1, -1, 0, 0], [0, 0, 1, -1]]) for (const s of [step, -step]) { const q = z.map((a, i) => a + d[i] * s); if (q[0] < .3 || q[1] < .3 || q[0] > hi[0] || q[1] > hi[1]) continue; const f = off(q); if (f < e - 1e-6) { e = f; z.splice(0, 4, ...q); better = true; } } if (!better) step /= 2; }
  if (roundFit.size > 200) roundFit.clear(); const res = z.map(q => q * r); roundFit.set(key, res); return res;
}
function rectPoints(w, h, r, k) {
  const c = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => [x * w / 2, y * h / 2]), dir = [[-1, 0], [0, -1], [1, 0], [0, 1]], out = [], L = [w, h, w, h], fit = r > 0 && k[0] === k[2] && k[1] === k[3] && k[0] > 2 && k[1] > 2 ? fitCorner(w, h, r, k[0], k[1]) : null, near = fit ? [fit[0], fit[1], fit[0], fit[1]] : k.map((n, j) => n < 3 ? L[j] / 2 : n < 5 ? Math.min(1.84 * r, L[j] * .36) : .68 * r);
  for (let j = 0; j < 4; j++) { const n = k[j], d = dir[j], a = r > 0 ? (1.757 * r - (near[j] + near[(j + 3) % 4]) / 2) / 4 : 0, at = t => [c[j][0] + d[0] * t, c[j][1] + d[1] * t]; out.push([c[j][0] - Math.sign(c[j][0]) * (fit ? fit[2] : a), c[j][1] - Math.sign(c[j][1]) * (fit ? fit[3] : a)]);
    for (let i = 1; i < n; i++) { const e = !(r > 0) || n < 3 ? 0 : n < 5 ? 1 : 2, q = [0, near[j], 1.2 * r]; out.push(at(e && i <= e ? q[i] : e && i >= n - e ? L[j] - q[n - i] : (e ? q[e] : 0) + (L[j] - 2 * (e ? q[e] : 0)) * (i - e) / (n - 2 * e))); } }
  return out;
}
function shape(p, c, x) {
  p.from = undefined;
  const NAMES = { circle: 'circle', round: 'circle', rectangle: 'rectangle', rect: 'rectangle', square: 'square' }, to = NAMES[String(c.to === undefined ? 'circle' : c.to).toLowerCase()] || fail('"to" is circle, rectangle or square'), circ = to === 'circle';
  const size = c.size === undefined ? null : (Array.isArray(c.size) ? c.size : [c.size]).map(v => num(v)); if (size && !size.every(v => v > 0)) fail('The size must be above zero');
  const Cr = p.mark || p.C; let picked = c.edges === undefined && c.faces !== undefined ? symFaces(p, x.faces(), x.sym) : null, es = picked ? border(p.F, picked).map(([a, b]) => ek(a, b)) : x.edges(); if (!picked && es.length === 1) es = loopEdges(p, es[0]); if (!picked) es = symEdges(p, es, x.sym);
  let loops = closedLoops(es); const pickedF = picked; if (picked) picked = new Set(vertsOf(p.F, picked));
  { const E = adj(p.F).E, l = es.map(k => { const q = E.get(k); return q.length < 2 ? null : [V.dot(faceN(p.P, p.F[q[0]]), faceN(p.P, p.F[q[1]])), Cr.get(k) || 0]; }).filter(Boolean); if (l.some(([d, s]) => d < .9 && s >= 1) && l.some(([d]) => d > .98)) fail('Part of this loop is the outer edge of the body. Leave a row of faces around it: inset the faces first, or pick a smaller patch'); }
  const want = c.round === undefined ? null : c.round === true ? null : c.round === false ? 0 : Math.max(0, num(c.round)), round = !circ && want !== 0, n0 = loops.map(l => l.length), old = p.P.length / 3;
  loops = refineLoops(p, loops, circ ? 8 : round ? 12 : 4); const inner0 = picked && new Set(picked); if (picked) { const nx = vertEdges(p.F); /* points that the new lines added inside the patch */ const L = new Set(loops.flat()), lv = [...picked].filter(v => !L.has(v)), q = lv.slice(), seen = new Set(lv); if (lv.length) while (q.length) for (const k of nx.get(q.pop())) for (const v of [kA(k), kB(k)]) if (!L.has(v) && !seen.has(v)) { seen.add(v); q.push(v); } if (seen.size < p.P.length / 6) seen.forEach(v => inner0.add(v)); }
  const P0 = p.P.slice(), S0 = limitVerts({ ...p, P: P0 }), M = x.sym ? mirrorMap(P0) : null, done = new Set(), out = [], info = [];
  const jobs = []; for (const l of loops) { const key = l.slice().sort((a, b) => a - b).join(); if (done.has(key)) continue; done.add(key); let twin = null, self = false; if (M) { const m = l.map(M); if (m.every(v => v >= 0)) { const k2 = m.slice().sort((a, b) => a - b).join(); if (k2 === key) self = true; else if (loops.some(q => q.length === l.length && q.slice().sort((a, b) => a - b).join() === k2)) { done.add(k2); twin = m; } } } jobs.push({ l, twin, self }); }
  for (const j of jobs) {
    const l = j.l, N = l.length, at = l.map(v => pt(S0, v)); let n = [0, 0, 0]; at.forEach((a, i) => { n = V.add(n, V.cross(a, at[(i + 1) % N])); }); const A = V.len(n) / 2; if (!(A > 1e-9)) fail('This loop has no area to turn into another shape'); n = V.norm(n); if (j.self) n = V.norm([Math.abs(n[0]) > .7 ? n[0] : 0, n[1], n[2]]);
    const per = at.map((a, i) => V.dist(a, at[(i + 1) % N])), tot = per.reduce((a, b) => a + b); let o = [0, 0, 0]; at.forEach((a, i) => { o = V.add(o, V.mul(V.lerp(a, at[(i + 1) % N], .5), per[i] / tot)); }); if (j.self) o[0] = 0;
    const H = at.map(a => V.dot(V.sub(a, o), n)), wide = Math.sqrt(A), bent = Math.max(...H.map(Math.abs)) > wide * .015 && c.flat !== true;
    // the width runs along x where the loop lets it, otherwise along z; the height is the other way
    const ax = [[1, 0, 0], [0, 0, 1], [0, 1, 0]].map(a => V.sub(a, V.mul(n, V.dot(a, n)))); let u = V.norm(V.len(ax[0]) > .5 ? ax[0] : ax[1]), w = V.cross(n, u); const upv = V.dot(w, Math.abs(n[1]) > .7 ? [0, 0, -1] : [0, 1, 0]); if (upv < 0) w = V.mul(w, -1);
    const flat = (a, U, W) => [V.dot(V.sub(a, o), U), V.dot(V.sub(a, o), W)], box = t => { const U = V.add(V.mul(u, Math.cos(t)), V.mul(w, Math.sin(t))), W = V.add(V.mul(w, Math.cos(t)), V.mul(u, -Math.sin(t))), q = at.map(a => flat(a, U, W)), X = q.map(z => z[0]), Y = q.map(z => z[1]); return { U, W, q, w: Math.max(...X) - Math.min(...X), h: Math.max(...Y) - Math.min(...Y) }; };
    let tilt = 0; if (c.turn !== undefined) tilt = num(c.turn) * Math.PI / 180; else if (!circ && !j.self) { let b = box(0).w * box(0).h * .9; for (let a = -44; a <= 45; a++) { const z = box(a * Math.PI / 180), s = z.w * z.h; if (s < b * .9999) { b = s; tilt = a * Math.PI / 180; } } }
    const B = box(tilt), q0 = B.q, ccw = q0.reduce((s, a, i) => { const b = q0[(i + 1) % N]; return s + a[0] * b[1] - a[1] * b[0]; }, 0) > 0; let W, Ht, R;
    if (circ) { W = Ht = size ? size[0] : 2 * Math.sqrt(A / Math.PI); R = W / 2; } else { if (size) { W = size[0]; Ht = size.length > 1 ? size[1] : to === 'square' ? W : W * B.h / B.w; } else { const g = A / (B.w * B.h), f = g > .93 ? 1 : Math.sqrt(g); W = B.w * f; Ht = B.h * f; if (to === 'square') W = Ht = Math.sqrt(W * Ht); } R = Math.min(want === null ? Math.min(W, Ht) * .2 : want, Math.min(W, Ht) / 2); }
    const shares = f => size && !circ ? [Math.max(f, Math.min(1, B.w / W)), Math.max(f, Math.min(1, B.h / Ht))] : [f, f]; /* a size that is too large only on one side is cut back only there */
    const plan = f => { // where each point goes, in the plane of the loop
      if (circ) { let ph = 0, s = ccw ? 1 : -1, a0 = Math.atan2(q0[0][1], q0[0][0]); q0.forEach((q, i) => { let a = Math.atan2(q[1], q[0]) - a0 - s * 2 * Math.PI * i / N; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; ph += a / N; }); return { T: q0.map((_, i) => { const a = a0 + ph + s * 2 * Math.PI * i / N; const z = R * f * 6 / (4 + 2 * Math.cos(2 * Math.PI / N)); return [z * Math.cos(a), z * Math.sin(a)]; }), corner: [] }; }
      const ord = ccw ? q0.map((_, i) => i) : q0.map((_, i) => (N - i) % N), Q = ord.map(i => q0[i]), im = j.self ? ord.map(i => ord.indexOf(l.indexOf(M(l[i])))) : null; let best = null; const [fx, fy] = shares(f), w1 = W * fx, h1 = Ht * fy, r1 = Math.min(R, Math.min(w1, h1) / 2), ideal = N * w1 / (2 * (w1 + h1));
      const half = N % 2 ? (N - 1) / 2 : N / 2; for (let a = 1; a < half; a++) { const k = [a, half - a, a, N - 2 * half + half - a], X = rectPoints(w1, h1, r1, k), I = [0, a, half, half + a], lack = round ? k.filter(z => z < 3).length : 0; for (let s = 0; s < N; s++) { let e = 0; for (let i = 0; i < N; i++) { const z = Q[(i + s) % N]; e += (X[i][0] - z[0]) ** 2 + (X[i][1] - z[1]) ** 2; } e = e / N / (w1 * h1) + lack * .2 + ((a - ideal) / N) ** 2 * .3; if (best && e >= best.e - 1e-9) continue; if (im) { const cs = new Set(I.map(i => (i + s) % N)); if ([...cs].some(i => !cs.has(im[i]))) continue; } best = { e, s, X, I }; } } if (!best) fail('The points of this loop do not divide into four sides. Add a loop across it first');
      const T = []; best.X.forEach((z, i) => { T[ord[(i + best.s) % N]] = z; }); return { T, corner: best.I.map(i => ord[(i + best.s) % N]) }; };
    // where the surface is curved the new line stays on it
    let sit = null; if (bent) { const E = adj(p.F).E, on = p.F.map((_, i) => i).filter(i => V.dot(faceN(P0, p.F[i]), n) * 1 > .2 || V.dot(faceN(P0, p.F[i]), n) < -.2), g = evaluate({ ...p, P: P0 }, 2), own = new Set(on), tr = []; const loopOn = l.every((v, i) => { const q = E.get(ek(v, l[(i + 1) % N])); return q.every(f => own.has(f)); }); if (loopOn) { for (let i = 0; i < g.t.last.nF; i++) if (own.has(g.t.parent[i])) { const v = [0, 1, 2, 3].map(z => pt(g.pos, g.t.last.fv[4 * i + z])); tr.push([v[0], v[1], v[2]], [v[0], v[2], v[3]]); } sit = (q, h) => { let b = h, e = Infinity; for (const t of tr) { const z = rayTri(q, n, ...t); if (z !== null && Math.abs(z - h) < e) { e = Math.abs(z - h); b = z; } } return e < wide * .5 ? b : h; }; } }
    const near = q => { let e = Infinity, b = 0; q0.forEach((z, i) => { const d = Math.hypot(z[0] - q[0], z[1] - q[1]); if (d < e) { e = d; b = i; } }); return H[b]; }, lift = q => { const f = V.add(o, V.add(V.mul(B.U, q[0]), V.mul(B.W, q[1]))); if (!bent) return f; const h = sit ? sit(f, near(q)) : near(q); return V.add(f, V.mul(n, h)); };
    // points inside the loop move along: a picked patch, or a level side closed by the loop
    const own = new Set(l), ve = vertEdges(p.F), vf = adj(p.F).vf, inside = new Set(); if (picked) { for (const v of inner0) if (!own.has(v) && loops.length === (j.twin ? 2 : 1)) inside.add(v); }
    if (!inside.size && !bent) { const E = adj(p.F).E, level = f => p.F[f].every(v => Math.abs(V.dot(V.sub(pt(S0, v), o), n)) < wide * .01); for (const f0 of E.get(ek(l[0], l[1 % N]))) { if (!level(f0)) continue; const s = new Set([f0]), q = [f0]; let ok = true; while (q.length && ok) { const f = q.pop(), F = p.F[f]; for (let i = 0; i < F.length; i++) { const k = ek(F[i], F[(i + 1) % F.length]); if (own.has(kA(k)) && own.has(kB(k)) && l.some((v, i) => ek(v, l[(i + 1) % N]) === k)) continue; for (const g of E.get(k)) if (!s.has(g)) { if (!level(g)) { ok = false; break; } s.add(g); q.push(g); } } } if (ok && s.size < p.F.length / 2 + 1) { const l1 = Math.abs([...s].reduce((a, f) => a + V.len(newellCage(S0, p.F[f])) / 2, 0) - A); if (l1 < A * .02) for (const f of s) for (const v of p.F[f]) if (!own.has(v)) inside.add(v); } } }
    // lines that run into the loop would leave a corner in it: they end before it, and corners at their other end stay corners
    const pl0 = plan(1), firm = new Set(!round && !circ ? pl0.corner.map(i => l[i]) : []), C = new Map(p.C), real = p.mark || p.C, cnt = v => ve.get(v).filter(k => (real.get(k) || 0) >= 1).length + ((real.get(ek(v, v)) || 0) >= 1 ? 9 : 0);
    if (!p.mark) { const lines = new Set(l.map((v, i) => ek(v, l[(i + 1) % N]))), cut = [], ends = new Map(); for (const v of l) { C.delete(ek(v, v)); if (!circ && !round) continue; for (const k of ve.get(v)) if (!lines.has(k) && (C.get(k) || 0) > 0) { const e = kA(k) === v ? kB(k) : kA(k); cut.push(k); if (!own.has(e)) ends.set(e, cnt(e)); } } for (const k of cut) C.delete(k); ends.forEach((m, e) => { if (m < 3 || m > 8) return; const left = ve.get(e).filter(k => (C.get(k) || 0) >= 1).length; if (left === 2) C.set(ek(e, e), Math.min(...ve.get(e).map(k => C.get(k) || 0).filter(s => s >= 1))); }); for (const v of firm) { const s = ve.get(v).map(k => C.get(k) || 0).filter(s => s >= 1), z = c.sharp === undefined ? s.length ? Math.min(...s) : 0 : num(c.sharp); if (z >= 1 && s.length < 3) C.set(ek(v, v), Math.min(INF, z)); } }
    const C1 = p.C; if (c.sharp !== undefined) l.forEach((v, i) => { const k = ek(v, l[(i + 1) % N]), s = Math.max(0, Math.min(INF, num(c.sharp))); s > 0 ? C.set(k, s) : C.delete(k); });
    const pull = (Q, from, set) => { for (let it = 0; it < 300; it++) { let e = 0; for (const v of set) { const nb = ve.get(v), d = [0, 0, 0]; for (const k of nb) { const a = kA(k) === v ? kB(k) : kA(k); for (let i = 0; i < 3; i++) d[i] += Q[3 * a + i] - from[3 * a + i]; } for (let i = 0; i < 3; i++) { const z = from[3 * v + i] + d[i] / nb.length; e = Math.max(e, Math.abs(z - Q[3 * v + i])); Q[3 * v + i] = z; } } if (e < 1e-6) break; } };
    const near2 = new Set([...l, ...inside].flatMap(v => vf.get(v))), was = p.P, fits = Q => { for (const f of near2) { const F = p.F[f], a = faceN(P0, F), b = faceN(Q, F); if (V.dot(a, b) < .05) return false; for (let i = 0; i < F.length; i++) { const z = pt(Q, F[i]), e = V.sub(pt(Q, F[(i + 1) % F.length]), z), g = V.sub(pt(Q, F[(i + F.length - 1) % F.length]), z); if (V.dot(V.cross(e, g), b) < -.02 * V.len(e) * V.len(g) || V.len(e) < wide * 1e-4) return false; } } return true; };
    const place = (f, most) => { const pl = plan(f), P = was.slice(), aim = new Map(); pl.T.forEach((q, i) => { const a = pl.T[(i + N - 1) % N], b = pl.T[(i + 1) % N]; aim.set(l[i], lift(firm.has(l[i]) ? q : [0, 1].map(z => (a[z] + 4 * q[z] + b[z]) / 6))); }); if (j.self) for (const v of l) { const m = M(v), a = aim.get(v), b = aim.get(m), z = [(a[0] - b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; if (m === v) z[0] = 0; aim.set(v, z); aim.set(m, [-z[0], z[1], z[2]]); } p.C = C; aim.forEach((q, v) => { for (let i = 0; i < 3; i++) P[3 * v + i] += q[i] - S0[3 * v + i]; }); pull(P, was, inside); p.P = P; for (let it = 0; it < (inside.size ? 3 : 1); it++) { seat(p, aim, [], most); if (inside.size) { p.P = p.P.slice(); pull(p.P, was, inside); } } if (bent && sit && inside.size) { const S = limitVerts(p), T = new Map(aim); for (const v of inside) { const a = pt(S, v), h = V.dot(V.sub(a, o), n), f0 = V.sub(a, V.mul(n, h)); T.set(v, V.add(f0, V.mul(n, sit(f0, h)))); } seat(p, T, [], most); } return fits(p.P); };
    /* passing through every point exactly can bend the lines too much where the loop is not a firm edge: then come close instead */ const put1 = k => place(k, 12) || place(k, 2) || place(k, 0); let f = 1; if (!put1(1)) { const least = size ? .03 : .3; let k = .96; while (k > least && !put1(k)) k *= .96; if (k <= least) { p.P = was; p.C = C1; fail('There is no room for that shape between the lines around it. Inset the faces first, or make it smaller'); } if (size && !p.mark) { p.P = was; p.C = C1; const e = new Error(`That is too large for the space around the loop. It fits up to about ${circ ? 'size ' + +(W * k).toFixed(3) : 'size [' + shares(k).map((z, i) => +(z * (i ? Ht : W)).toFixed(3)).join(', ') + ']'}`); e.fits = circ ? [W * k] : shares(k).map((z, i) => z * (i ? Ht : W)); throw e; } f = k; }
    if (j.twin) { const P = p.P.slice(), tw = new Map(l.map((v, i) => [v, j.twin[i]])); for (const v of inside) tw.set(v, M(v)); tw.forEach((m, v) => { if (m >= 0) { P[3 * m] = -P[3 * v]; P[3 * m + 1] = P[3 * v + 1]; P[3 * m + 2] = P[3 * v + 2]; } }); const C2 = new Map(p.C), mm = v => tw.has(v) ? tw.get(v) : M(v), mine = new Set(l.flatMap(v => [ek(v, v), ...ve.get(v)])); for (const v of l) for (const k of ve.get(v)) { const e = kA(k) === v ? kB(k) : kA(k); mine.add(ek(e, e)); } for (const k of mine) { const a = mm(kA(k)), b = mm(kB(k)); if (a < 0 || b < 0) continue; const s = p.C.get(k); s ? C2.set(ek(a, b), s) : C2.delete(ek(a, b)); } p.P = P; p.C = C2; out.push(...j.twin.map((v, i) => ek(v, j.twin[(i + 1) % N]))); }
    out.push(...l.map((v, i) => ek(v, l[(i + 1) % N]))); info.push({ to, size: circ ? [W * f] : [W * f, Ht * f], round: circ ? null : Math.min(R, Math.min(W * f, Ht * f) / 2), points: N, turn: circ ? 0 : tilt * 180 / Math.PI });
  }
  const added = loops.some((l, i) => l.length > n0[i]), i0 = info[0], res = { edges: out, info: { ...i0, added } }; if (picked) { const s = new Set(pickedF), l = lineage(p); res.faces = p.F.map((_, i) => i).filter(i => s.has(l[i])); } return res;
}
/* Joins two patches with the same number of border edges by a tube. arc: how far it stands out (0 = straight),
   width: how thick it is at its ends, belly: thickness in the middle compared with the ends. */
function bridgeFaces(p, A, B, c = {}) {
  const N = [areaN(p.P, p.F, A), areaN(p.P, p.F, B)], ctr = X => mid(p.P, vertsOf(p.F, X)); let cA = ctr(A), cB = ctr(B), d = V.sub(cB, cA), D = V.len(d), u = V.norm(d); const f0 = V.dot(N[0], u), f1 = -V.dot(N[1], u);
  const kind = f0 < -.3 && f1 < -.3 ? 'tunnel' : f0 > .7 && f1 > .7 ? 'gap' : 'handle', arc = c.arc === undefined ? kind === 'handle' ? D * .6 : kind === 'gap' ? D * .25 : 0 : Math.max(0, num(c.arc)); let m = Math.max(1, Math.min(24, Math.round(num(c.segments, kind === 'tunnel' ? 1 : kind === 'gap' ? 3 : 6))));
  if (c.width !== undefined) { const w = num(c.width); if (!(w > 0)) fail('The width must be above zero'); if (kind === 'handle' && (A.length > 1 || B.length > 1)) m = Math.min(m, Math.max(3, Math.round((D + arc * 1.8) / w))); /* rings that start on a ridge need room */ for (const X of [A, B]) { const n = areaN(p.P, p.F, X), o = ctr(X); let r = 1e9; for (const [a, b] of border(p.F, X)) { const e = V.norm(V.sub(pt(p.P, b), pt(p.P, a))), q = V.sub(o, pt(p.P, a)); r = Math.min(r, V.dot(q, V.cross(n, e))); } const a = Math.max(r * .06, r - w / 2 / 1.12); if (r > 0) OPS.inset(p, { amount: a, round: true }, { sym: false, faces: () => X, first: q => q }); } cA = ctr(A); cB = ctr(B); d = V.sub(cB, cA); D = V.len(d); }
  if (A.some(f => vertsOf(p.F, B).some(v => p.F[f].includes(v)))) fail('Those faces share a corner, so they need a "width" smaller than the faces');
  const la = chainLoops(border(p.F, A)), lb = chainLoops(border(p.F, B)); if (la.length !== 1 || lb.length !== 1) fail('Each side must be one patch without a gap in it'); if (la[0].length !== lb[0].length) fail(`Both sides need the same number of border edges. One has ${la[0].length}, the other ${lb[0].length}`);
  const a = la[0], b = lb[0], n = a.length, h = arc / .75, G = arc > 1e-6 ? [cA, V.add(cA, V.mul(N[0], h)), V.add(cB, V.mul(N[1], h)), cB] : [cA, V.lerp(cA, cB, 1 / 3), V.lerp(cA, cB, 2 / 3), cB];
  const at = t => { const s = 1 - t; return V.add(V.add(V.mul(G[0], s * s * s), V.mul(G[1], 3 * s * s * t)), V.add(V.mul(G[2], 3 * s * t * t), V.mul(G[3], t * t * t))); }, tan = t => { const s = 1 - t; return V.norm(V.add(V.add(V.mul(V.sub(G[1], G[0]), s * s), V.mul(V.sub(G[2], G[1]), 2 * s * t)), V.mul(V.sub(G[3], G[2]), t * t))); };
  // carry one frame along the curve without needless twist, then let the ends' own shapes blend into each other
  const fr = []; { const K = m * 8; let t = tan(0), x = V.norm(V.cross(Math.abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0], t)); for (let i = 0; i <= K; i++) { const t2 = tan(i / K), ax = V.cross(t, t2), l = V.len(ax); if (l > 1e-7) x = rot(x, V.mul(ax, 1 / l), Math.atan2(l, V.dot(t, t2))); t = t2; x = V.norm(V.sub(x, V.mul(t, V.dot(x, t)))); if (i % 8 === 0) fr.push({ t, x, y: V.cross(t, x) }); } }
  const loc = (q, o, f) => { const v = V.sub(q, o); return [V.dot(v, f.x), V.dot(v, f.y), V.dot(v, f.t)]; }, LA = a.map(v => loc(pt(p.P, v), cA, fr[0])), LB = b.map(v => loc(pt(p.P, v), cB, fr[m])); let best = 0, bd = Infinity;
  for (let k = 0; k < n; k++) { let e = 0; for (let i = 0; i < n; i++) e += V.dist(LA[i], LB[(k - i + n) % n]) ** 2; if (e < bd - 1e-9) { bd = e; best = k; } }
  const mb = a.map((_, i) => (best - i + n) % n); let cs = 0, sn = 0; mb.forEach((j, i) => { const [x, y] = LA[i], [z, w] = LB[j]; cs += x * z + y * w; sn += x * w - y * z; }); const ph = Math.atan2(sn, cs), turn = (q, w) => [q[0] * Math.cos(w) - q[1] * Math.sin(w), q[0] * Math.sin(w) + q[1] * Math.cos(w), q[2]], belly = num(c.belly, 1);
  const R = [a]; for (let s = 1; s < m; s++) { const t = s / m, f = fr[s], o = at(t), e = Math.min(1, Math.min(t, 1 - t) * 4), g = 1 + (belly - 1) * e * e * (3 - 2 * e), flat = 1 - e; R.push(a.map((_, i) => { const q = turn(V.lerp(LA[i], turn(LB[mb[i]], -ph), t), ph * t); p.P.push(...V.add(o, V.add(V.add(V.mul(f.x, q[0] * g), V.mul(f.y, q[1] * g)), V.mul(f.t, q[2] * flat)))); return p.P.length / 3 - 1; })); } R.push(mb.map(j => b[j]));
  const kill = new Set([...A, ...B]), nf = []; for (let s = 0; s < m; s++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; nf.push([R[s][i], R[s][j], R[s + 1][j], R[s + 1][i]]); }
  if (c.sharp !== undefined) for (const l of [a, b]) l.forEach((v, i) => setC(p, ek(v, l[(i + 1) % n]), c.sharp));
  if (kind === 'tunnel') { const E = adj(p.F).E, gone = k => E.get(k).every(f => kill.has(f)); if (a.some((v, i) => { const k = ek(v, b[mb[i]]); return m === 1 && E.has(k) && !gone(k); })) fail('That would leave no material around the opening. Set a width smaller than the faces'); }
  keepFaces(p, i => !kill.has(i)); const s = p.F.length, solid = p.shell && !p.shell.out && kind !== 'tunnel' && !c.hollow; p.F = p.F.concat(nf); compact(p); const out = nf.map((_, i) => s + i); p.newArea = [kind === 'tunnel' ? 'tunnel' : kind === 'gap' ? 'bridge' : 'handle', out]; if (solid) p.addSolid = out; return { faces: out, info: { kind, arc, width: c.width, segments: m, dist: D } };
}
/* Closes a loop of points with quads. */
function fillLoop(p, l) { if (l.length === 4 || l.length % 2) p.F.push(l); else if (l.length % 4 === 0) gridCap(p, l); else { const ctr = p.P.length / 3; p.P.push(...mid(p.P, l)); for (let i = 0; i < l.length; i += 2) p.F.push([ctr, l[i], l[i + 1], l[(i + 2) % l.length]]); } }
function edgeRing(F, or) { // oriented edges crossed by a loop through `or`. It may pass a face twice, once each way
  const E = adj(F).E, used = new Set(), walk = (a, b, skip) => { const es = []; let hit = false; for (;;) { const k = ek(a, b), f = (E.get(k) || []).find(g => g !== skip); if (f === undefined) return { es, hit, open: true }; const q = F[f]; if (q.length !== 4) return { es, hit, open: true }; hit = true; let i = q.indexOf(a), c, d; if (q[(i + 1) % 4] === b) { c = q[(i + 2) % 4]; d = q[(i + 3) % 4]; } else { d = q[(i + 1) % 4]; c = q[(i + 2) % 4]; } a = d; b = c; const n = ek(a, b); if (n === ek(...or)) return { es, hit, open: false }; if (used.has(n)) return { es, hit, open: true }; used.add(n); es.push([a, b]); skip = f; } };
  const w = walk(or[0], or[1], -1); if (!w.open) return { es: [or, ...w.es], hit: true, closed: true };
  const z = walk(or[0], or[1], (E.get(ek(...or)) || []).find(g => g !== -1)); return { es: [...z.es.reverse(), or, ...w.es], hit: w.hit || z.hit, closed: false };
}
function loopCut(p, or, t, from) {
  const r = edgeRing(p.F, or), mv = new Map(), C = new Map(p.C), nF = p.F.slice(); if (!r.hit) fail('A loop cannot run here');
  lineage(p);
  for (const [a, b] of r.es) { const k = ek(a, b); if (mv.has(k)) continue; const m = p.P.length / 3, A = pt(p.P, a), B = pt(p.P, b); p.P.push(...V.lerp(A, B, typeof t === 'function' ? t(V.dist(A, B), a, b) : t)); mv.set(k, m); if (from) from.set(m, a); const s = C.get(k); if (s) { C.delete(k); C.set(ek(a, m), s); C.set(ek(m, b), s); } }
  const E = adj(p.F).E, out = [], fs = new Set(); for (const k of mv.keys()) for (const f of E.get(k)) fs.add(f); const more = (f, q) => { p.from[nF.length] = p.from[f]; nF.push(q); };
  for (const f of fs) { const q = p.F[f], M = q.map((v, i) => mv.get(ek(v, q[(i + 1) % q.length])));
    if (q.length === 4 && M.every(m => m !== undefined)) { const u = V.dist(pt(p.P, q[0]), pt(p.P, M[0])) / (V.dist(pt(p.P, q[0]), pt(p.P, q[1])) || 1), v = V.dist(pt(p.P, q[1]), pt(p.P, M[1])) / (V.dist(pt(p.P, q[1]), pt(p.P, q[2])) || 1), c = p.P.length / 3; p.P.push(...V.lerp(V.lerp(pt(p.P, M[3]), pt(p.P, M[1]), u), V.lerp(pt(p.P, M[0]), pt(p.P, M[2]), v), .5)); nF[f] = [q[0], M[0], c, M[3]]; more(f, [M[0], q[1], M[1], c]); more(f, [c, M[1], q[2], M[2]]); more(f, [M[3], c, M[2], q[3]]); for (const m of M) out.push(ek(m, c)); continue; }
    const i = q.length === 4 ? M[0] !== undefined && M[2] !== undefined ? 0 : M[1] !== undefined && M[3] !== undefined ? 1 : -1 : -1;
    if (i < 0) { nF[f] = q.flatMap((v, j) => M[j] === undefined ? [v] : [v, M[j]]); continue; }
    const a = q[i], b = q[i + 1], c = q[i + 2], d = q[(i + 3) % 4], m = M[i], n = M[i + 2]; nF[f] = [a, m, n, d]; more(f, [m, b, c, n]); out.push(ek(m, n)); if (M[i + 1] !== undefined || M[(i + 3) % 4] !== undefined) for (const g of [f, nF.length - 1]) nF[g] = nF[g].flatMap((v, j, l) => { const x = mv.get(ek(v, l[(j + 1) % l.length])); return x === undefined ? [v] : [v, x]; });
  }
  p.F = nF; p.C = C; return out;
}
/* ---------- loops that run along an edge, and bevel ---------- */
/* The faces on either side of an edge: dir points from the edge into that face, sliding along its neighbours. */
function sidesOf(p, k) {
  const a = kA(k), b = kB(k), A = pt(p.P, a), B = pt(p.P, b), e = V.norm(V.sub(B, A));
  return (adj(p.F).E.get(k) || []).map(f => { const q = p.F[f], i = q.findIndex((v, j) => ek(v, q[(j + 1) % q.length]) === k), n = q.length, u = q[i], w = q[(i + 1) % n], x = q[(i + 2) % n], y = q[(i + n - 1) % n]; let d = V.add(V.sub(pt(p.P, x), pt(p.P, w)), V.sub(pt(p.P, y), pt(p.P, u))); d = V.sub(d, V.mul(e, V.dot(d, e))); return { f, u, w, x, y, quad: n === 4, dir: V.norm(d), room: V.len(d) / 2 }; });
}
function loopAlong(p, es, amount, side, sym) {
  const M = sym ? mirrorMap(p.P) : null, flip = d => [-d[0], d[1], d[2]], jobs = [], seen = new Set(), out = [], made = new Map();
  const want = side === undefined || side === 'both' ? null : V.norm(vec(side)), put_ = (k, d) => { jobs.push([k, d]); };
  for (const k of es) { put_(k, want); if (M) { const a = M(kA(k)), b = M(kB(k)); if (a >= 0 && b >= 0 && a !== b) put_(ek(a, b), want && flip(want)); } }
  const near = s => made.get(s.x) === s.w && made.get(s.y) === s.u;
  for (const [k, d] of jobs) {
    const key = k + ':' + d; if (seen.has(key)) continue; seen.add(key); if (!adj(p.F).E.has(k)) continue;
    const self = M && M(kA(k)) >= 0 && ek(M(kA(k)), M(kB(k))) === k; let S = sidesOf(p, k); if (d) { if (!self && S.some(near)) continue; S = [S.reduce((x, y) => V.dot(y.dir, d) > V.dot(x.dir, d) + 1e-9 ? y : x)]; }
    for (const s0 of S) { const s = sidesOf(p, k).find(q => q.u === s0.u && q.w === s0.w); if (!s || near(s)) continue; if (!s.quad) { if (d) fail('The face beside that edge is not a quad, so a loop cannot run there'); continue; }
      out.push(...loopCut(p, [s.w, s.x], len => Math.min(.92, Math.max(.02, amount / len)), made)); }
  }
  if (!out.length) fail('A loop cannot run beside that edge'); return out;
}
/* Replaces edges by a strip of `s` faces across. Always quads: strips end at an opening, in a corner of three edges,
   or taper to a point; where three or more bevelled edges meet, a corner patch fills the gap.
   The profile is the cross-section: which points the strip passes and which of its lines are crisp. */
const PROFILES = { round: 'round', fillet: 'round', soft: 'soft', smooth: 'soft', chamfer: 'chamfer', flat: 'chamfer', bevel: 'chamfer', hollow: 'hollow', cove: 'hollow', concave: 'hollow', step: 'step', rebate: 'step', groove: 'groove', panel: 'groove', channel: 'groove', facets: 'facets', faceted: 'facets', facet: 'facets', machined: 'machined', eased: 'machined', milled: 'machined' };
function bevel(p, es, width, s, sharp, prof, depth) {
  if (prof !== undefined) prof = PROFILES[String(prof).toLowerCase()] || fail('Unknown profile "' + prof + '". Use round, soft, chamfer, machined, facets, hollow, step or groove'); else prof = 'round';
  const hard = !['round', 'soft', 'machined'].includes(prof) || prof !== 'soft' && sharp === undefined && [...p.C.values()].some(x => x > 0 && x < .01); /* beside sides with cuts in them a rounding keeps firm borders, or their uneven quads would slide over each other */ if (prof === 'soft') { sharp = sharp === undefined ? 0 : sharp; s = 2; } else if (prof === 'chamfer') s = 1; else if (prof === 'step') s = 2; else if (prof === 'groove') { s = 4; width /= 2; } else if (prof === 'hollow') s = Math.max(4, s || 4); if (prof === 'machined') s = 6; if (prof === 'facets') s = Math.max(2, Math.min(6, s || 2)); if (hard && sharp === undefined) sharp = INF; const CR = { chamfer: null, step: [0, 1, 2], groove: [0, 1, 3, 4] }[prof], alias = new Map();
  const E = adj(p.F).E, F0 = p.F; es = [...new Set(es)].filter(k => E.get(k).length === 2); if (!es.length) fail('An open edge cannot be bevelled. Pick an edge between two faces');
  if (!(width > 0)) fail('The bevel width must be above zero'); s = Math.max(1, Math.min(8, Math.round(s)));
  const fan = v => { // faces and edges around v in turn: edge i, face i, edge i+1, ...
    const by = new Map(); let st; for (const f of adj(F0).vf.get(v)) { const q = F0[f], i = q.indexOf(v), o = { f, next: q[(i + 1) % q.length], prev: q[(i + q.length - 1) % q.length] }; by.set(o.next, o); st = st || o; }
    const pv = new Set([...by.values()].map(o => o.prev)); let open = false; for (const o of by.values()) if (!pv.has(o.next)) { st = o; open = true; } const l = []; for (let o = st; o && !(l.length && o === st); o = by.get(o.prev)) l.push(o); if (l.length !== by.size) fail('Two separate surfaces touch at a point here, so it cannot be bevelled');
    return { l, open, spokes: l.map(o => o.next).concat(open ? [l[l.length - 1].prev] : []) };
  };
  const plan = () => { const vs = new Map(), on = new Set(es); for (const k of es) for (const v of [kA(k), kB(k)]) if (!vs.has(v)) { const n = fan(v), sel = n.spokes.map((x, i) => on.has(ek(v, x)) ? i : -1).filter(i => i >= 0); let how = sel.length > 2 || (sel.length === 2) ? 'pass' : n.open ? 'pass' : n.l.length === 3 && F0[n.l[(sel[0] + 1) % 3].f].length === 4 ? 'corner' : 'taper'; if (n.open && sel.length > 1) fail('Two bevelled edges meet at an opening. Bevel them one at a time'); vs.set(v, { ...n, sel, how }); } return vs; };
  let vs = plan(); const lone = es.filter(k => vs.get(kA(k)).how === 'taper' && vs.get(kB(k)).how === 'taper');
  if (lone.length) { es = [...new Set(es.concat(lone.flatMap(k => loopEdges(p, k))))].filter(k => E.get(k).length === 2); vs = plan(); if (es.some(k => vs.get(kA(k)).how === 'taper' && vs.get(kB(k)).how === 'taper')) fail('A bevel has no room to end here. Pick a longer run of edges, or the full loop'); }
  if (s % 2 && [...vs.values()].some(n => n.how !== 'pass' || n.sel.length > 2)) s++; // only an even number of strips can end or meet in clean quads
  const P0 = p.P.slice(), C0 = p.C, at = v => pt(P0, v), C = new Map(C0), cr = k => { const s = C0.get(k) || 0; return s > .01 ? s : 0; };
  // one new point per sector between bevelled edges
  const sect = [], of = new Map(); // of: "v:f" -> sector
  vs.forEach((n, v) => {
    const N = n.l.length, k = n.sel.length; if (n.how === 'taper') return; const S = [];
    if (n.how === 'corner') { const i = n.sel[0], a = n.l[i], b = n.l[(i + 2) % 3]; S.push({ v, fs: [a.f], free: [a.prev], e: [a.next] }, { v, fs: [b.f], free: [b.next], e: [a.next] }); n.cap = n.l[(i + 1) % 3]; }
    else { const cut = new Set(n.sel); let cur = null; const start = n.open ? 0 : n.sel[0]; for (let j = 0; j < N; j++) { const i = (start + j) % N, o = n.l[i]; if (!cur || cut.has(i)) { cur = { v, fs: [], free: [], e: cut.has(i) ? [o.next] : [] }; S.push(cur); if (n.open && !cut.has(i)) cur.free.push(o.next); } else cur.free.push(o.next); cur.fs.push(o.f); if (n.open ? cut.has(i + 1) : cut.has((i + 1) % N)) cur.e.push(o.prev); else if (n.open && j === N - 1) cur.free.push(o.prev); } }
    n.S = S; for (const c of S) { sect.push(c); for (const f of c.fs) of.set(v + ':' + f, c); }
  });
  let lim = Infinity;
  for (const c of sect) { const o = at(c.v), ds = [...new Set(c.e)].map(x => V.sub(at(x), o)), u = ds.map(V.norm); let d; const fN = c.fs.map(f => faceN(P0, F0[f])), level = u.length > 1 && c.free.length && !c.free.some(x => cr(ek(c.v, x)) && V.dot(...E.get(ek(c.v, x)).slice(0, 2).map(f => faceN(P0, F0[f])).concat([[0, 0, 0]]).slice(0, 2)) < .99985) && fN.every(x => V.dot(x, fN[0]) > .9995); /* on a flat side the new corner lies equally far from both edges, wherever the lines between its quads run */
    if (c.free.length && !level) { d = V.norm(c.free.map(x => V.norm(V.sub(at(x), o))).reduce(V.add)); const sn = u.reduce((a, x) => a + V.len(V.cross(d, x)), 0) / u.length; c.d = V.mul(d, 1 / Math.max(.3, sn)); for (const x of c.free) { const L = V.len(V.sub(at(x), o)); lim = Math.min(lim, L * (vs.has(x) && vs.get(x).how !== 'taper' ? .46 : .9) / V.len(c.d)); } }
    else { const n = V.norm(c.fs.map(f => faceN(P0, F0[f])).reduce(V.add)), sn = u.length > 1 ? V.len(V.cross(u[0], u[1])) : 0; if (sn > .25) { const a = V.add(u[0], u[1]), i = V.cross(n, u[0]); c.d = V.mul(a, 1 / sn); if (V.dot(c.d, i) < 0 && c.e.length > 1 && V.dot(V.cross(u[0], u[1]), n) < 0) c.d = V.mul(c.d, -1); } else c.d = V.cross(n, u.length > 1 ? V.norm(V.sub(u[0], u[1])) : u[0]); for (const f of c.fs) { const q = F0[f], m = mid(P0, q); lim = Math.min(lim, V.len(V.sub(m, o)) * .9 / V.len(c.d)); } for (const x of ds) lim = Math.min(lim, V.len(x) * .46 / Math.max(.2, V.dot(c.d, V.norm(x)))); }
  }
  const w = Math.min(width, lim), add = q => { p.P.push(...q); return p.P.length / 3 - 1; };
  for (const c of sect) c.id = add(V.add(at(c.v), V.mul(c.d, w)));
  const F = F0.slice(), low = F0.length; vs.forEach((n, v) => { if (!n.S) return; for (const c of n.S) for (const f of c.fs) F[f] = F[f].map(x => x === v ? c.id : x); }); for (const [k, x] of C0) if (x < .01 && E.has(k)) { const f = E.get(k)[0], q = F0[f], i = q.findIndex((a, j) => ek(a, q[(j + 1) % q.length]) === k), n = ek(F[f][i], F[f][(i + 1) % q.length]); if (n !== k) C.delete(k); C.set(n, x); }
  // the points across a strip, on an arc that leaves both sides smoothly
  const across = (A, B, K, dn) => { const L = pt(p.P, A), R = pt(p.P, B), r = [A];
    if (prof === 'chamfer') { if (s > 1) r.push(add(V.lerp(L, R, .5))); r.push(B); return r; } if (prof === 'step') { r.push(add(V.sub(V.add(L, R), K)), B); return r; }
    if (prof === 'groove') { const z = V.mul(dn, -(depth === undefined ? w * 1.4 : depth)); r.push(add(V.add(L, z)), add(V.add(V.lerp(L, R, .5), z)), add(V.add(R, z)), B); return r; }
    if (prof === 'hollow') { const c = V.lerp(L, R, .5), up = V.norm(V.sub(K, c)), flat = V.norm(V.sub(R, L)), hw = V.dist(L, R) / 2, hk = V.dist(K, c), rad = Math.hypot(hw, hk), a0 = Math.atan2(hw, hk); for (let i = 1; i < s; i++) { const a = -a0 + 2 * a0 * i / s; r.push(add(V.add(K, V.add(V.mul(flat, Math.sin(a) * rad), V.mul(up, -Math.cos(a) * rad))))); } r.push(B); return r; }
    if (prof === 'machined') { /* a flat cut whose two lines are rounded a little, as on a milled or cast edge */ const a = V.lerp(L, K, .24), b = V.lerp(R, K, .24), t = Math.min(.4, .24 * V.dist(L, K) / (V.dist(a, b) || 1)); r.push(add(a), add(V.lerp(a, b, t)), add(V.lerp(a, b, .5)), add(V.lerp(b, a, t)), add(b), B); return r; }
    if (prof === 'facets') { const a = V.norm(V.sub(L, K)), b = V.norm(V.sub(R, K)), h = Math.sqrt(Math.max(0, (1 - V.dot(a, b)) / 2)); for (let i = 1; i < s; i++) { const t = i / s, x = (1 - t) ** 2, y = 2 * t * (1 - t) * h, z = t * t; r.push(add(V.mul(V.add(V.add(V.mul(L, x), V.mul(K, y)), V.mul(R, z)), 1 / (x + y + z)))); } r.push(B); return r; }
    if (s === 2) r.push(add(K)); else if (s > 2) { const a = V.norm(V.sub(L, K)), b = V.norm(V.sub(R, K)), h = Math.sqrt(Math.max(0, (1 - V.dot(a, b)) / 2)), q = []; for (let i = 0; i <= s; i++) { const t = i / s, x = (1 - t) ** 2, y = 2 * t * (1 - t) * h, z = t * t; q.push(V.mul(V.add(V.add(V.mul(L, x), V.mul(K, y)), V.mul(R, z)), 1 / (x + y + z))); } const c = q.slice(); for (let it = 0; it < 30; it++) for (let i = 1; i < s; i++) c[i] = V.mul(V.sub(V.mul(q[i], 6), V.add(c[i - 1], c[i + 1])), .25); for (let i = 1; i < s; i++) r.push(add(c[i])); } r.push(B); return r; };
  const notch = new Map(), ends = new Map(), key = (v, x) => v + '>' + x; // path across the strip at v, from the side of the face holding v -> x
  vs.forEach((n, v) => {
    if (n.how === 'taper') return; const S = n.S, k = n.sel.length, cross = n.open ? 0 : Math.max(0, ...S.flatMap(c => c.free).map(x => cr(ek(v, x)))), bend = k > 2 || k === 2 && V.dot(V.norm(V.sub(at(n.spokes[n.sel[0]]), at(v))), V.norm(V.sub(at(n.spokes[n.sel[1]]), at(v)))) > -.4, dn = V.norm(n.l.map(o => faceN(P0, F0[o.f])).reduce(V.add)),
      curve = k === 2 && n.sel.every(i => cr(ek(v, n.spokes[i]))) && n.spokes.filter(x => cr(ek(v, x))).length === 2, /* a sharp line that only passes here is a smooth curve on the surface, however much its cage bends */ mark = r => { const z = Math.max(cross, hard && bend && !curve && sharp > 0 ? sharp : 0); if (z) for (let i = 1; i < r.length; i++) if (prof !== 'groove' || i === 1 || i === r.length - 1) C.set(ek(r[i - 1], r[i]), z); return r; };
    const face = (x, dir) => n.l.find(o => o[dir] === x).f, sid = f => of.get(v + ':' + f);
    if (k <= 2) { const x = n.spokes[n.sel[0]], r = mark(across(sid(face(x, 'next')).id, sid(face(x, 'prev')).id, at(v), dn)); ends.set(key(v, x), r); if (k === 2) ends.set(key(v, n.spokes[n.sel[1]]), r.slice().reverse()); if (k === 2 && sid(face(n.spokes[n.sel[1]], 'next')).id !== r[s]) fail('This corner cannot be bevelled');
      if (n.how === 'corner') { const f = n.cap.f; if (!notch.has(f)) notch.set(f, new Map()); notch.get(f).set(v, r.slice().reverse()); } }
    else { /* where a rim turns above an inside corner, the long rows of the strips would drag the small corner along and fold it */ const turns = n.sel.map(i => { const k = ek(v, n.spokes[i]), [f, g] = E.get(k), q = F0[f], j = q.indexOf(v), a = q[(j + 1) % q.length] === n.spokes[i] ? 1 : -1; return Math.sign(V.dot(V.cross(faceN(P0, q), faceN(P0, F0[g])), V.sub(at(n.spokes[i]), at(v))) * a); }), saddle = s > 2, h = s / 2, Q = n.sel.map(i => { const x = n.spokes[i], u = V.norm(V.sub(at(x), at(v))), A = sid(face(x, 'next')).id, B = sid(face(x, 'prev')).id, pr = (V.dot(V.sub(pt(p.P, A), at(v)), u) + V.dot(V.sub(pt(p.P, B), at(v)), u)) / 2, r = across(A, B, V.add(at(v), V.mul(u, pr)), dn); if (hard) mark(r); else if (saddle) for (let i = 1; i < r.length; i++) C.set(ek(r[i - 1], r[i]), INF); ends.set(key(v, x), r); return r; });
      const Mi = Q.map(r => pt(p.P, r[h])), avg = V.mul(Mi.reduce(V.add), 1 / Mi.length); let ball = null; if (s > 2 && prof === 'round' || prof === 'facets') ball = sphere(Q.flat().map(i => pt(p.P, i)), w); if (prof === 'hollow') ball = { o: at(v), r: Q.flat().reduce((a, i) => a + V.dist(pt(p.P, i), at(v)), 0) / Q.flat().length }; const fix = q => ball ? V.add(ball.o, V.mul(V.norm(V.sub(q, ball.o)), ball.r)) : q, ctr = prof === 'chamfer' || prof === 'machined' || prof === 'step' || prof === 'groove' ? avg : s === 2 && !ball ? at(v) : fix(V.lerp(at(v), avg, .8)), cid = add(ctr);
      const spoke = Mi.map((m, i) => { const r = [Q[i][h]]; for (let j = 1; j < h; j++) r.push(add(fix(V.lerp(m, ctr, j / h)))); r.push(cid); return r; });
      Q.forEach((r, i) => { const j = (i + 1) % Q.length, r2 = Q[j]; // sector i lies between strip i and strip j; r starts in it, r2 ends in it
        const G = Array.from({ length: h + 1 }, () => []); for (let a = 0; a <= h; a++) { G[a][0] = r[a]; G[0][a] = r2[s - a]; } for (let a = 0; a <= h; a++) { G[h][a] = spoke[i][a]; G[a][h] = spoke[j][a]; } const g = (a, b) => pt(p.P, G[a][b]);
        for (let a = 1; a < h; a++) for (let b = 1; b < h; b++) { const x = a / h, y = b / h; let q = V.add(V.lerp(g(0, b), g(h, b), x), V.lerp(g(a, 0), g(a, h), y)); q = V.sub(q, V.lerp(V.lerp(g(0, 0), g(0, h), y), V.lerp(g(h, 0), g(h, h), y), x)); G[a][b] = add(fix(q)); }
        n.patch = n.patch || []; for (let a = 0; a < h; a++) for (let b = 0; b < h; b++) n.patch.push([G[a][b], G[a][b + 1], G[a + 1][b + 1], G[a + 1][b]]); });
      if (prof === 'step' || prof === 'groove') { const own = new Set(n.S.map(c => c.id)), seen = [], to = x => alias.has(x) ? alias.get(x) : x; for (const x of new Set(n.patch.flat())) if (!own.has(x)) { const y = seen.find(y => V.dist(pt(p.P, x), pt(p.P, y)) < (prof === 'step' ? .3 : .04) * w); if (y === undefined) seen.push(x); else alias.set(x, y); } n.patch = n.patch.map(q => q.map(to)).filter(q => new Set(q).size === 4); } }
  });
  for (const c of sect) if (!c.free.length && c.e.length > 1 && c.fs.length === 1 && c.e.every(x => (sharp === undefined ? cr(ek(c.v, x)) : sharp) > 0)) { const l = adj(F0).vf.get(c.v), hard = new Set(l.flatMap(f => { const q = F0[f], i = q.indexOf(c.v); return [q[(i + 1) % q.length], q[(i + q.length - 1) % q.length]]; }).filter(x => cr(ek(c.v, x)) > 0)); if (hard.size > 2) C.set(ek(c.id, c.id), INF); } // the flat face keeps its corners
  const strip = [];
  for (const k of es) { const [f] = E.get(k), q = F0[f], i = q.findIndex((v, j) => ek(v, q[(j + 1) % q.length]) === k), a = q[i], b = q[(i + 1) % q.length], A = ends.get(key(a, b)), B0 = ends.get(key(b, a)), B = B0 && B0.slice().reverse(), c = sharp === undefined ? cr(k) : sharp; C.delete(k);
    if (A && B) for (let j = 0; j < s; j++) strip.push([B[j], A[j], A[j + 1], B[j + 1]]); else for (let j = 0; j < s; j += 2) strip.push(A ? [b, A[j], A[j + 1], A[j + 2]] : [B[j], a, B[j + 2], B[j + 1]]);
    if (c > 0) for (const j of CR || (prof === 'facets' ? Array.from({ length: s + 1 }, (_, i) => i) : [0, s])) if (A || B || !(j % 2)) C.set(ek(A ? A[j] : a, B ? B[j] : b), c); }
  vs.forEach((n, v) => { if (n.S) for (const c of n.S) for (const x of c.free) { const z = cr(ek(v, x)), y = vs.get(x), to = y && y.S ? (y.S.find(q => q.free.includes(v)) || {}).id : x; if (z) { C.delete(ek(v, x)); if (to !== undefined) C.set(ek(c.id, to), z); } } });
  if (alias.size) { const to = x => alias.has(x) ? alias.get(x) : x; for (let i = 0; i < strip.length; i++) strip[i] = strip[i].map(to); for (const [k, z] of [...C]) { const a = kA(k), b = kB(k); if (alias.has(a) || alias.has(b)) { C.delete(k); if (to(a) !== to(b)) C.set(ek(to(a), to(b)), z); } } }
  if (prof === 'facets') vs.forEach(n => { if (n.patch) for (const q of n.patch) q.forEach((v, i) => { const k = ek(v, q[(i + 1) % 4]); if (!C.has(k)) C.set(k, sharp); }); });
  lineage(p); const nw = []; for (const q of strip) { nw.push(F.length); F.push(q); } vs.forEach(n => { if (n.patch) for (const q of n.patch) { nw.push(F.length); F.push(q); } });
  notch.forEach((cut, f) => { // a flat face with a bite out of its corners is divided into quads again
    const at2 = z => of.has(z + ':' + f) ? of.get(z + ':' + f).id : z, q0 = F0[f]; let N = [];
    if (cut.size === 1 && q0.length === 4) { const [v, T] = [...cut][0], i = q0.indexOf(v), a = at2(q0[(i + 1) % 4]), x = at2(q0[(i + 2) % 4]), b = at2(q0[(i + 3) % 4]), h = s / 2; for (let j = 0; j + 2 <= h; j += 2) N.push([b, T[j], T[j + 1], T[j + 2]]); for (let j = s; j - 2 >= h; j -= 2) N.push([a, T[j - 2], T[j - 1], T[j]]); if (h % 2) N.push([x, b, T[h - 1], T[h]], [x, T[h], T[h + 1], a]); else N.push([a, x, b, T[h]]); }
    else { const ring = q0.flatMap(z => cut.get(z) || [at2(z)]), mids = new Set([...cut.values()].map(T => ring.indexOf(T[s / 2]))), twin = ring.map(v => { const a = pt(p.P, v); return ring.findIndex(w => { const b = pt(p.P, w); return Math.hypot(a[0] + b[0], a[1] - b[1], a[2] - b[2]) < 1e-3; }); }), prefer = c => c.filter(i => mids.has(i)).length * .1 + (c.every(i => c.includes(twin[i])) ? .5 : 0), n = faceN(P0, q0), o = mid(p.P, ring), e = V.norm(V.sub(pt(p.P, ring[0]), o)), u = V.norm(V.sub(e, V.mul(n, V.dot(e, n)))), t = V.cross(n, u), g = bestGrid(ring.map(v => { const d = V.sub(pt(p.P, v), o); return [V.dot(d, u), V.dot(d, t)]; }), prefer); if (!g) fail('The face at the end of this bevel cannot be divided into quads. Bevel fewer edges at once'); const w = { P: p.P, F: [], C }; gridCap(w, ring.map((_, i) => ring[(i + g.s) % ring.length]), g.a); N = w.F; }
    F[f] = N[0]; for (const q of N.slice(1)) { p.from[F.length] = p.from[f]; F.push(q); }
  });
  p.F = F; p.C = C; compact(p); return { faces: nw, width: w, segments: s };
}
function sphere(q, w) { // least squares ball through points; null when they are nearly flat
  const o = V.mul(q.reduce(V.add), 1 / q.length), A = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0]); for (const x of q) { const d = V.mul(V.sub(x, o), 1 / w), r = [d[0], d[1], d[2], 1], b = V.dot(d, d); for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) A[i][j] += r[i] * r[j]; A[i][4] += r[i] * b; } }
  for (let i = 0; i < 4; i++) { let m = i; for (let j = i; j < 4; j++) if (Math.abs(A[j][i]) > Math.abs(A[m][i])) m = j; if (Math.abs(A[m][i]) < 1e-6) return null; [A[i], A[m]] = [A[m], A[i]]; for (let j = 0; j < 4; j++) if (j !== i) { const k = A[j][i] / A[i][i]; for (let l = i; l < 5; l++) A[j][l] -= k * A[i][l]; } }
  const z = A.map((r, i) => r[4] / r[i]), c = [z[0] / 2, z[1] / 2, z[2] / 2], r = Math.sqrt(Math.max(0, z[3] + V.dot(c, c))); return r > 0 && r < 12 ? { o: V.add(o, V.mul(c, w)), r: r * w } : null;
}
function dissolve(p, es) {
  const uf = p.F.map((_, i) => i), find = i => { while (uf[i] !== i) i = uf[i]; return i; }, fs = p.F.slice(); const E = adj(p.F).E, touched = new Set();
  for (const k of es) { const l = E.get(k); if (!l || l.length < 2) continue; const a = find(l[0]), b = find(l[1]); touched.add(kA(k)); touched.add(kB(k)); if (a === b) continue;
    const A = fs[a], B = fs[b]; let i = A.findIndex((v, i) => ek(v, A[(i + 1) % A.length]) === k); const u = A[i], w = A[(i + 1) % A.length]; const j = B.indexOf(u); // A: u->w, B: w->u
    const ra = [...A.slice(i + 1), ...A.slice(0, i + 1)], rb = [...B.slice(j), ...B.slice(0, j)]; fs[a] = [...ra, ...rb.slice(1, -1)]; uf[b] = a; fs[b] = null; }
  lineage(p); p.from = p.from.filter((_, i) => fs[i]); let F = fs.filter(Boolean).map(f => { let c = true; while (c && f.length > 2) { c = false; for (let i = 0; i < f.length; i++) if (f[i] === f[(i + 2) % f.length]) { const j = (i + 1) % f.length; f = f.filter((_, q) => q !== j && q !== (j + 1) % f.length); c = true; break; } } return f; });
  const cnt = new Map(); for (const f of F) for (const v of f) cnt.set(v, (cnt.get(v) || 0) + 1);
  const ve = new Map(); for (const f of F) f.forEach((v, i) => { const s = ve.get(v) || ve.set(v, new Set()).get(v); s.add(f[(i + 1) % f.length]); s.add(f[(i + f.length - 1) % f.length]); });
  const drop = new Set([...touched].filter(v => ve.has(v) && ve.get(v).size === 2)); const C = new Map(p.C);
  drop.forEach(v => { C.delete(ek(v, v)); const [a, b] = [...ve.get(v)], s = Math.min(C.get(ek(a, v)) || 0, C.get(ek(v, b)) || 0); if (s) C.set(ek(a, b), s); });
  p.F = F.map(f => f.filter(v => !drop.has(v))); p.C = C;
}
function densify(p) { const lv = buildLevelOf(p), c = childFaces(lv), F = [], l = lineage(p); p.from = Array.from(c.par, f => l[f]); for (let i = 0; i < c.fv.length; i += 4) F.push(Array.from(c.fv.subarray(i, i + 4))); const P = Array.from(evalLevel(lv, p.P, new Float64Array(3 * (lv.nV + lv.nF + lv.nE)))); p.C = childSharp(lv); p.F = F; p.P = P; return p; }
const buildLevelOf = p => tables(p, 0).last;

/* ---------- sculpting: brushes move cage points, distances are measured on the surface ---------- */
function vertNormals(P, F) { const N = new Float64Array(P.length); for (const f of F) { const n = newellCage(P, f); for (const v of f) { N[3 * v] += n[0]; N[3 * v + 1] += n[1]; N[3 * v + 2] += n[2]; } } for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N; }
function sculptStart(p, c, sym, lim) {
  const st = { surf: Float64Array.from(lim) };
  if ((c.brush || 'draw') === 'smooth') { st.nb = new Map(); for (const [v, l] of vertEdges(p.F)) st.nb.set(v, l.map(k => kA(k) === v ? kB(k) : kA(k))); }
  return st;
}
function weights(S, at, r) { const w = []; let bi = -1, bd = Infinity; for (let i = 0; i < S.length; i += 3) { const d = Math.hypot(S[i] - at[0], S[i + 1] - at[1], S[i + 2] - at[2]); if (d < bd) { bd = d; bi = i / 3; } if (d < r) { const t = 1 - d * d / (r * r); w.push([i / 3, t * t]); } } if (!w.length && bi >= 0) w.push([bi, .8]); return w; }
/* points of a path that lie further apart than the brush is wide are one line on the surface, pressed once and equally deep all along; a stroke by hand comes as many close points, each a dab */
function strokeOf(p, ps, c) {
  if (!c.path || c.dabs || ps.length < 2 || c.brush === 'grab') return null; const r = num(c.radius, .4), P = ps.map(q => vec(q)), n = P.length, gap = P.slice(1).map((q, i) => V.dist(P[i], q)).sort((a, b) => a - b); if (gap[(n - 1) >> 1] < .5 * r) return null; const D = root.Decals, o = [], step = Math.max(r / 4, gap.reduce((a, b) => a + b, 0) / 240);
  for (let i = 0; i + 1 < n; i++) { const b = P[i], d = P[i + 1], a = i ? P[i - 1] : V.sub(V.mul(b, 2), d), e = i + 2 < n ? P[i + 2] : V.sub(V.mul(d, 2), b), A = V.dist(a, b) || 1e-9, B = V.dist(b, d) || 1e-9, E = V.dist(d, e) || 1e-9, t0 = V.mul(V.add(V.mul(V.sub(b, a), B / A), V.mul(V.sub(d, b), A / B)), B / (A + B)), t1 = V.mul(V.add(V.mul(V.sub(d, b), E / B), V.mul(V.sub(e, d), B / E)), B / (B + E)), k = Math.max(1, Math.round(B / step)); for (let j = 0; j < k + (i + 2 === n ? 1 : 0); j++) { const t = j / k, u = t * t, v = u * t; o.push([0, 1, 2].map(z => (2 * v - 3 * u + 1) * b[z] + (v - 2 * u + t) * t0[z] + (3 * u - 2 * v) * d[z] + (v - u) * t1[z])); } }
  const was = { ...p, P: p.P.slice() }; return D ? o.map(q => { const s = D.touch(was, q).p; return V.dist(s, q) < 2 * r ? s : q; }) : o;
}
function sculptDab(p, c, at, sym, st) {
  const r = num(c.radius, .4), a = num(c.amount, .05), B = c.brush || 'draw', P = p.P, S = st.surf;
  if (!['draw', 'inflate', 'smooth', 'flatten', 'pinch', 'grab'].includes(B)) fail('Unknown brush ' + B);
  const N = B === 'draw' || B === 'inflate' || B === 'flatten' ? vertNormals(P, p.F) : null, D = new Map();
  const one = (at, flip) => {
    const w = weights(S, at, r); let n = [0, 0, 0], ctr = [0, 0, 0], sw = 0; const dl = c.delta && vec(c.delta);
    for (const [v, k] of w) { if (N) n = V.add(n, [N[3 * v] * k, N[3 * v + 1] * k, N[3 * v + 2] * k]); ctr = V.add(ctr, V.mul(pt(P, v), k)); sw += k; } n = V.norm(n); ctr = V.mul(ctr, 1 / sw);
    for (const [v, k] of w) {
      let d; const q = pt(P, v);
      if (B === 'draw') d = V.mul(n, a * k); else if (B === 'inflate') d = V.mul([N[3 * v], N[3 * v + 1], N[3 * v + 2]], a * k);
      else if (B === 'smooth') { const l = st.nb.get(v); d = l ? V.mul(V.sub(mid(P, l), q), Math.min(1, Math.abs(a) * 10) * k * .5) : [0, 0, 0]; }
      else if (B === 'flatten') d = V.mul(n, -V.dot(V.sub(q, ctr), n) * Math.min(1, Math.abs(a) * 10) * k);
      else if (B === 'pinch') d = V.mul(V.sub(at, q), a * 3 * k);
      else d = V.mul(flip ? [-dl[0], dl[1], dl[2]] : dl || fail('grab needs delta'), k);
      const o = D.get(v); if (!o || o[1] < k - 1e-9) D.set(v, [d, k]); else if (Math.abs(o[1] - k) < 1e-9) D.set(v, [V.mul(V.add(o[0], d), .5), k]);
    }
  };
  for (const q of Array.isArray(at[0]) ? at : [at]) { one(q, false); if (sym) one([-q[0], q[1], q[2]], true); }
  D.forEach(([d], v) => { for (let i = 0; i < 3; i++) { if (sym && !i && Math.abs(P[3 * v]) < 1e-5) continue; P[3 * v + i] += d[i]; S[3 * v + i] += d[i]; } });
}

/* ---------- primitives, all quads ---------- */
function gridCap(p, ring, A) { // fill a loop with an A x B quad grid (A + B is half the loop; ring[0] is a corner)
  const n = ring.length, a = A || n / 4, b = n / 2 - a, W = a + 1, id = (i, j) => g[j * W + i], g = new Array(W * (b + 1));
  for (let i = 0; i < a; i++) { g[i] = ring[i]; g[b * W + a - i] = ring[a + b + i]; } for (let i = 0; i < b; i++) { g[i * W + a] = ring[a + i]; g[(b - i) * W] = ring[2 * a + b + i]; }
  const q = (i, j) => pt(p.P, id(i, j)), inner = [];
  for (let j = 1; j < b; j++) for (let i = 1; i < a; i++) { const u = i / a, v = j / b, x = V.add(V.lerp(q(i, 0), q(i, b), v), V.lerp(q(0, j), q(a, j), u)), y = V.lerp(V.lerp(q(0, 0), q(a, 0), u), V.lerp(q(0, b), q(a, b), u), v); g[j * W + i] = p.P.length / 3; inner.push([i, j]); p.P.push(...V.sub(x, y)); }
  for (let it = 0; it < 8; it++) { const even = n > 16 ? [] : null; /* large ones move all at once, so both sides stay the same */ for (const [i, j] of inner) { const x = V.lerp(q(i, j), V.mul(V.add(V.add(q(i - 1, j), q(i + 1, j)), V.add(q(i, j - 1), q(i, j + 1))), .25), .5); even ? even.push([id(i, j), x]) : put(p.P, id(i, j), x); } if (even) for (const [v, x] of even) put(p.P, v, x); }
  for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) p.F.push([id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)]);
}
function bestGrid(ring, bonus) { // tries every grid layout of a flat outline and keeps the one with the squarest quads
  const N = ring.length; let best = null;
  for (let a = 1; a < N / 2; a++) for (let s = 0; s < N / 2; s++) {
    const p = { P: [], F: [] }; ring.forEach((_, i) => { const q = ring[(i + s) % N]; p.P.push(q[0], q[1], 0); }); gridCap(p, ring.map((_, i) => i), a); let m = 1, sum = 0, c = 0;
    for (const f of p.F) for (let i = 0; i < 4; i++) { const o = pt(p.P, f[i]), u = V.sub(pt(p.P, f[(i + 1) % 4]), o), v = V.sub(pt(p.P, f[(i + 3) % 4]), o), j = (u[0] * v[1] - u[1] * v[0]) / (V.len(u) * V.len(v) || 1); m = Math.min(m, j); sum += j; c++; }
    const sc = m + .35 * sum / c + (bonus && m > .05 ? bonus([s, s + a, s + N / 2, s + N / 2 + a].map(i => i % N)) : 0); if (!best || sc > best.sc) best = { sc, q: m, a, s };
  } return best;
}
const blank = () => ({ P: [], F: [], C: new Map() });
function orient(p) { if (isClosed(p.F) && volume(p.P, p.F) < 0) p.F = p.F.map(f => f.slice().reverse()); return p; }
function interpolate(p, n) { // move the cage so the surface passes through the given points
  const T = Float64Array.from(p.P); for (let it = 0; it < n; it++) { const r = limitVerts(p), Q = new Array(T.length); for (let i = 0; i < T.length; i++) Q[i] = p.P[i] + T[i] - r[i]; p.P = Q; } return p;
}
/* Rows of very different length next to each other make the cage overshoot and even run through itself. So long rows
   beside short ones are split, along a smooth curve through the given points. hard(i): a crease, which separates its sides. */
function evenRows(q, dim, hard) { // q: rows of numbers, of which the first dim measure length. Returns rows with .old = index of a given one
  const n = q.length, D = (a, b) => Math.hypot(...a.slice(0, dim).map((x, i) => x - b[i])), at = (i, u) => { const b = q[i], c = q[i + 1], a = i > 0 && !hard(i) ? q[i - 1] : b.map((x, k) => 2 * x - c[k]), d = i + 2 < n && !hard(i + 1) ? q[i + 2] : c.map((x, k) => 2 * x - b[k]), t1 = Math.sqrt(D(a, b)) || 1e-3, t2 = t1 + (Math.sqrt(D(b, c)) || 1e-3), t3 = t2 + (Math.sqrt(D(c, d)) || 1e-3), t = t1 + (t2 - t1) * u, mx = (x, y, s, e) => x.map((v, k) => v + (y[k] - v) * (t - s) / (e - s)), A = mx(a, b, 0, t1), B = mx(b, c, t1, t2), E = mx(c, d, t2, t3); return mx(mx(A, B, 0, t2), mx(B, E, t1, t3), t1, t2); };
  const l = [], len = []; for (let i = 0; i < n; i++) { l.push({ i, u: 0, r: q[i] }); if (i < n - 1) len.push(D(q[i], q[i + 1])); }
  for (let g = 0; g < 14; g++) { let w = -1, ex = 2.3, pos = 0; for (let k = 0; k < l.length - 1; k++) { const L = D(l[k].r, l[k + 1].r), side = (j, x) => j < 0 || j >= l.length - 1 || l[x].u === 0 && hard(l[x].i) ? Infinity : D(l[j].r, l[j + 1].r), a = side(k - 1, k), b = side(k + 1, k + 1), m = Math.min(a, b); if (!(L > 1e-6) || !(m > 1e-6) || !isFinite(m)) continue; if (L / m > ex) { ex = L / m; w = k; pos = Math.min(.5, 1.8 * m / L); if (b < a) pos = 1 - pos; } } if (w < 0) break; const a = l[w], u1 = l[w + 1].u || 1, u = a.u + (u1 - a.u) * pos; l.splice(w + 1, 0, { i: a.i, u, r: at(a.i, u) }); }
  return l.map(x => Object.assign(x.r.slice(), { old: x.u === 0 ? x.i : -1 }));
}
function rings(p, rs, closedU, caps, shU) { // rs: array of rings, each N points; skins them and caps the ends
  const N = rs[0].length, id = rs.map(r => r.map(q => { p.P.push(...q); return p.P.length / 3 - 1; })), m = rs.length;
  for (let i = 0; i < (closedU ? m : m - 1); i++) for (let j = 0; j < N; j++) { const a = id[i], b = id[(i + 1) % m], k = (j + 1) % N; p.F.push([a[j], a[k], b[k], b[j]]); }
  const cr = (i, s) => { if (s) for (let j = 0; j < N; j++) setC(p, ek(id[i][j], id[i][(j + 1) % N]), s); };
  (shU || []).forEach((s, i) => cr(i, s));
  if (!closedU && caps) { if (caps[0]) { const l = id[0], z = l.length % 8 ? 0 : l.length * 7 / 8; /* corners between the axes, the same left and right */ gridCap(p, l.map((_, i) => l[(z - i + l.length) % l.length])); cr(0, caps[2]); } if (caps[1]) { gridCap(p, id[m - 1]); cr(m - 1, caps[2]); } }
  return id;
}
/* A ring of N points, starting on a diagonal so that end caps sit square to the axes. With 8, 16, 24... points the lines
   run exactly along the axes and the ring mirrors onto itself; "align":"faces" centres faces on the axes instead. */
const circ = (N, f, faces) => Array.from({ length: N }, (_, j) => f(2 * Math.PI * ((j + (faces && N % 8 === 0 ? .5 : 0)) / N + .125)));
const kN = N => 6 / (4 + 2 * Math.cos(2 * Math.PI / N));
const n4 = (n, d) => Math.max(4, Math.min(48, Math.round(num(n, d) / 4) * 4));
const SHAPES = {
  box(c) { const s = vec(c.size, [1, 1, 1]), sg = vec(c.segs, [1, 1, 1]).map(x => Math.max(1, Math.min(24, Math.round(x)))), p = blank(), id = new Map(), v = (i, j, k) => { const q = i + ',' + j + ',' + k; if (!id.has(q)) { id.set(q, p.P.length / 3); p.P.push((i / sg[0] - .5) * s[0], (j / sg[1] - .5) * s[1], (k / sg[2] - .5) * s[2]); } return id.get(q); };
    const [X, Y, Z] = sg; for (let i = 0; i < X; i++) for (let j = 0; j < Y; j++) { p.F.push([v(i, j, Z), v(i + 1, j, Z), v(i + 1, j + 1, Z), v(i, j + 1, Z)], [v(i, j, 0), v(i, j + 1, 0), v(i + 1, j + 1, 0), v(i + 1, j, 0)]); }
    for (let i = 0; i < X; i++) for (let k = 0; k < Z; k++) p.F.push([v(i, Y, k), v(i, Y, k + 1), v(i + 1, Y, k + 1), v(i + 1, Y, k)], [v(i, 0, k), v(i + 1, 0, k), v(i + 1, 0, k + 1), v(i, 0, k + 1)]);
    for (let j = 0; j < Y; j++) for (let k = 0; k < Z; k++) p.F.push([v(X, j, k), v(X, j + 1, k), v(X, j + 1, k + 1), v(X, j, k + 1)], [v(0, j, k), v(0, j, k + 1), v(0, j + 1, k + 1), v(0, j + 1, k)]);
    creaseBy(p, num(c.sharp, 3)); return p; },
  sphere(c) { const s = vec(c.size, [1, 1, 1]), n = Math.max(2, Math.min(12, Math.round(num(Array.isArray(c.segs) ? c.segs[0] : c.segs, 2)))), p = SHAPES.box({ size: [2, 2, 2], segs: [n, n, n], sharp: 0 }); for (let i = 0; i < p.P.length / 3; i++) { const q = pt(p.P, i).map(x => Math.tan(x * Math.PI / 4)); const u = V.norm(q); put(p.P, i, [u[0] / 2, u[1] / 2, u[2] / 2]); } interpolate(p, 14); for (let i = 0; i < p.P.length; i++) p.P[i] *= s[i % 3]; return p; },
  cylinder(c) { const s = vec(c.size, [1, 1, 1]), N = n4(Array.isArray(c.segs) ? c.segs[0] : c.segs, 8), k = kN(N), t = num(c.top, 1), h = Math.max(1, Math.round(num(c.rows, 1))), p = blank(); rings(p, Array.from({ length: h + 1 }, (_, i) => { const f = i / h, r = (1 + (t - 1) * f) * k / 2; return circ(N, a => [Math.sin(a) * r * s[0], (f - .5) * s[1], Math.cos(a) * r * s[2]], c.align === 'faces'); }), false, [1, 1, num(c.sharp, 3)]); return orient(p); },
  tube_ring(c) { const s = vec(c.size, [1, .4, 1]), N = n4(Array.isArray(c.segs) ? c.segs[0] : c.segs, 8), k = kN(N) / 2, w = Math.min(.95, Math.max(.05, num(c.wall, .25))), sh = num(c.sharp, 3), p = blank(), R = (r, y) => circ(N, a => [Math.sin(a) * r * k * s[0], y * s[1], Math.cos(a) * r * k * s[2]], c.align === 'faces'); rings(p, [R(1, -.5), R(1, .5), R(1 - w, .5), R(1 - w, -.5)], true, null, [sh, sh, sh, sh]); return orient(p); },
  torus(c) { const s = vec(c.size, [1, .3, 1]), N = n4(Array.isArray(c.segs) ? c.segs[0] : c.segs, 12), M = n4(c.rows, 8), p = blank(), r = s[1] / 2, R = .5 - r / Math.max(s[0], s[2]); rings(p, Array.from({ length: N }, (_, i) => { const a = 2 * Math.PI * i / N; return circ(M, b => [Math.sin(a) * (R * s[0] + r * Math.cos(b)), r * Math.sin(b), Math.cos(a) * (R * s[2] + r * Math.cos(b))]); }), true); orient(p); return interpolate(p, 14); },
  sheet(c) { const s = vec(c.size, [1, 0, 1]), sg = Array.isArray(c.segs) ? c.segs : [num(c.segs, 4), num(c.segs, 4)], X = Math.max(1, Math.round(sg[0])), Z = Math.max(1, Math.round(sg[sg.length - 1])), p = blank(); for (let j = 0; j <= Z; j++) for (let i = 0; i <= X; i++) p.P.push((i / X - .5) * s[0], 0, (j / Z - .5) * s[2]); for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) { const a = j * (X + 1) + i; p.F.push([a, a + X + 1, a + X + 2, a + 1]); } return p; },
  /* swept tube through points; radius is one number or one per point */
  sweep(c) {
    let pts = (c.points || fail('sweep needs points')).map(q => vec(q)); if (pts.length < 2) fail('sweep needs at least two points'); const N = n4(c.segs, 8), rows = pts.map((q, i) => [...q, Array.isArray(c.radius) ? num(c.radius[Math.min(i, c.radius.length - 1)], .1) : num(c.radius, .1)]), ev = c.closed ? rows : evenRows(rows, 3, () => false), rad = i => Math.max(1e-3, ev[i][3]); pts = ev.map(q => q.slice(0, 3)); const p = blank(), cl = !!c.closed;
    const m = pts.length, tan = i => V.norm(V.sub(pts[cl ? (i + 1) % m : Math.min(m - 1, i + 1)], pts[cl ? (i + m - 1) % m : Math.max(0, i - 1)])); let t = tan(0), u = V.norm(V.cross(Math.abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0], t)), rs = [], asp = num(c.flat, 1);
    for (let i = 0; i < m; i++) { const t2 = tan(i), ax = V.cross(t, t2), l = V.len(ax); if (l > 1e-6) u = rot(u, V.mul(ax, 1 / l), Math.atan2(l, V.dot(t, t2))); t = t2; u = V.norm(V.sub(u, V.mul(t, V.dot(u, t)))); const w = V.cross(t, u), r = rad(i); rs.push(circ(N, a => V.add(pts[i], V.add(V.mul(u, r * Math.cos(a)), V.mul(w, r * asp * Math.sin(a)))))); }
    const e = num(c.sharp, 2); rings(p, rs, cl, cl ? null : [1, 1, 0]); orient(p); if (e && !cl) capSharp(p, N, m, INF); interpolate(p, 12); if (e && !cl) capSharp(p, N, m, e); return p;
  },
  /* sections [{at,w,h,square}] skinned along the axis they run on */
  loft(c) {
    let S = c.sections || fail('loft needs sections'); S = S.map(s => s && s.size !== undefined && s.w === undefined && s.h === undefined && !s.outline ? { ...s, w: [].concat(s.size)[0], h: [].concat(s.size)[1] } : s); if (S.length < 2) fail('loft needs at least two sections'); if (S.some(s => s.outline)) return outlined(c, S); { const S0 = S; S = evenRows(S0.map(s => { const w = num(s.w, 1); return [...vec(s.at), w / 2, num(s.h, s.w === undefined ? 1 : s.w) / 2, Math.max(0, Math.min(1, num(s.square, 0)))]; }), 5, i => S0[i].sharp >= 1).map(q => ({ at: q.slice(0, 3), w: Math.max(2e-3, q[3] * 2), h: Math.max(2e-3, q[4] * 2), square: Math.max(0, Math.min(1, q[5])), sharp: q.old < 0 ? 0 : S0[q.old].sharp })); } const at = S.map(s => vec(s.at)), N = n4(c.segs, 8), d = V.sub(at[at.length - 1], at[0]), ax = d.map(Math.abs).indexOf(Math.max(...d.map(Math.abs))), U = ax === 0 ? [0, 0, 1] : [1, 0, 0], W = ax === 1 ? [0, 0, 1] : [0, 1, 0], p = blank();
    // a squared section has points on its corners, and lines along the body that keep them: the squarer, the tighter
    const boxy = S.some(s => s.square > .5), ring = f => boxy ? Array.from({ length: N }, (_, j) => f(Math.PI * (.25 + 2 * j / N))) : circ(N, f), keep = q => q <= .5 ? 0 : q > .985 ? INF : Math.min(6, -Math.log2(1 - q)), corners = hard => { if (boxy) for (let i = 1; i < S.length; i++) { const s = keep((S[i - 1].square + S[i].square) / 2); if (s) for (let j = 0; j < N; j += N / 4) setC(p, ek((i - 1) * N + j, i * N + j), hard ? INF : s); } };
    rings(p, S.map((s, i) => { const w = num(s.w, 1) / 2, h = num(s.h, s.w === undefined ? 1 : s.w) / 2, q = Math.max(0, Math.min(1, num(s.square, 0))); return ring(a => { let x = Math.cos(a), y = Math.sin(a); const m = Math.max(Math.abs(x), Math.abs(y)); x = x * (1 - q) + x / m * q; y = y * (1 - q) + y / m * q; return V.add(at[i], V.add(V.mul(U, x * w), V.mul(W, y * h))); }); }), false, [1, 1, 0]); orient(p); const e = num(c.sharp, 2); if (e) capSharp(p, N, S.length, INF); S.forEach((q, i) => { if (q.sharp) for (let j = 0; j < N; j++) setC(p, ek(i * N + j, i * N + (j + 1) % N), INF); }); corners(true); interpolate(p, 12); corners(false); if (e) capSharp(p, N, S.length, e); S.forEach((s, i) => { if (s.sharp) for (let j = 0; j < N; j++) setC(p, ek(i * N + j, i * N + (j + 1) % N), s.sharp); }); return p;
  },
  /* profile [[radius,y,sharp?],...] spun around Y */
  lathe(c) {
    let pr = (c.profile || fail('lathe needs a profile')).map(q => [Math.max(0, num(q[0])), num(q[1]), num(q[2], 0)]); if (pr.length < 2) fail('lathe needs at least two points'); const N = n4(c.segs, 8), p = blank(), eps = 1e-3; let y0 = null, y1 = null;
    if (pr[0][0] < eps) { y0 = pr[0][1]; pr.shift(); } if (pr.length && pr[pr.length - 1][0] < eps) { y1 = pr[pr.length - 1][1]; pr.pop(); } if (!pr.length) fail('The profile never leaves the axis'); if (pr.length < 2) { const q = pr[0]; pr = [[q[0], y0 === null ? q[1] - .01 : V.lerp([y0, 0, 0], [q[1], 0, 0], .7)[0], 0], [q[0], y1 === null ? q[1] + .01 : V.lerp([q[1], 0, 0], [y1, 0, 0], .3)[0], 0]]; }
    let band = (c.profile || []).map(q => q[3]); const b0 = y0 === null ? undefined : band.shift(), b1 = y1 === null ? undefined : (band.pop(), band[band.length - 1]); if (band.length !== pr.length) band = pr.map(() => undefined); // the material of the section that starts at each point
    { const hs = pr.map(q => q[2]); pr = evenRows(pr.map(q => q.slice(0, 2)), 2, i => hs[i] >= 1).map(q => [q[0], q[1], q.old < 0 ? 0 : hs[q.old], q.old]); let at; band = pr.map(q => q[3] < 0 ? at : at = band[q[3]]); } pr.forEach(q => q[0] = Math.max(q[0], .01)); const cap = c.open ? null : [1, 1, 0], id = rings(p, pr.map(q => circ(N, a => [Math.sin(a) * q[0], q[1], Math.cos(a) * q[0]], c.align === 'faces')), false, cap);
    { const n = N * (pr.length - 1), k = (p.F.length - n) / 2; p.band = p.F.map((_, i) => i < n ? band[Math.floor(i / N)] : i < n + k ? b0 : b1); if (y0 === null) p.band.fill(undefined, n, n + k); if (y1 === null) p.band.fill(undefined, n + k); }
    if (cap) { const k = N / 4, inner = (k - 1) ** 2, base = N * pr.length; for (const [y, o] of [[y0, base], [y1, base + inner]]) if (y !== null) for (let i = 0; i < inner; i++) { const q = p.P.slice(3 * (o + i), 3 * (o + i) + 3), R = Math.hypot(q[0], q[2]), rr = o === base ? pr[0][0] : pr[pr.length - 1][0], f = 1 - (R / rr) ** 2; p.P[3 * (o + i) + 1] += (y - q[1]) * f; } }
    orient(p); const rim = num(c.sharp, 2), crease = hard => pr.forEach((q, i) => { const s = q[2] || (!c.open && ((i === 0 && y0 === null) || (i === pr.length - 1 && y1 === null)) ? rim : 0); if (s) for (let j = 0; j < N; j++) setC(p, ek(id[i][j], id[i][(j + 1) % N]), hard ? INF : s); }); crease(true); interpolate(p, 12); crease(false); return p;
  },
  /* closed outline [[x,y],...] given thickness along z */
  slab(c) {
    if (c.smooth && c.holes && c.holes.length === 1) { const p = frameOf(c); if (p) return p; } let o = (c.outline || fail('slab needs an outline')).map(q => [num(q[0]), num(q[1])]); if (V.dist([...o[0], 0], [...o[o.length - 1], 0]) < 1e-4) o.pop(); if (o.length < 3) fail('slab needs at least three points'); let A = 0; o.forEach((q, i) => { const r = o[(i + 1) % o.length]; A += q[0] * r[1] - r[0] * q[1]; }); if (A < 0) o.reverse(); if (Math.abs(A) < 1e-5) fail('The outline has no area');
    if (c.smooth) { const q = o; o = smoothLine(q); c = { ...c, segs: c.segs === undefined ? 24 : c.segs, smooth: false, outline: o }; } /* the points joined by one smooth line, without corners */
    const n = o.length, L = [0], turn = i => { const a = o[(i + n - 1) % n], b = o[i], d = o[(i + 1) % n]; return Math.abs(Math.atan2((b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0]), (b[0] - a[0]) * (d[0] - b[0]) + (b[1] - a[1]) * (d[1] - b[1]))); };
    for (let i = 0; i < n; i++) L.push(L[i] + Math.hypot(o[(i + 1) % n][0] - o[i][0], o[(i + 1) % n][1] - o[i][1])); const tot = L[n], at = s => { s = ((s % tot) + tot) % tot; let i = 0; while (i < n - 1 && L[i + 1] < s) i++; const t = (s - L[i]) / (L[i + 1] - L[i] || 1), a = o[i], b = o[(i + 1) % n]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
    // hard corners first, then share the remaining points between them by length
    let cor = []; for (let i = 0; i < n; i++) if (turn(i) > .7) { const q = cor[cor.length - 1]; if (q !== undefined && L[i] - L[q] < tot * .025) { if (turn(i) > turn(q)) cor[cor.length - 1] = i; } else cor.push(i); } if (cor.length > 1 && L[cor[0]] + tot - L[cor[cor.length - 1]] < tot * .025) cor.pop();
    let N = Math.max(4, Math.min(48, 2 * Math.round(num(c.segs, n <= 4 && cor.length === 4 ? 4 : Math.max(12, cor.length + 4)) / 2))); N = Math.max(N, cor.length + cor.length % 2); const S = [], hard = new Set();
    if (cor.length < 2) { const s0 = cor.length ? L[cor[0]] : 0; for (let i = 0; i < N; i++) S.push(s0 + tot * i / N); if (cor.length) hard.add(0); }
    else { const len = cor.map((k, i) => (i + 1 < cor.length ? L[cor[i + 1]] : L[cor[0]] + tot) - L[k]), cnt = len.map(() => 1); for (let r = N - cor.length; r > 0; r--) { let b = 0; len.forEach((l, i) => { if (l / cnt[i] > len[b] / cnt[b]) b = i; }); cnt[b]++; } cor.forEach((k, i) => { hard.add(S.length); for (let q = 0; q < cnt[i]; q++) S.push(L[k] + len[i] * q / cnt[i]); }); }
    const ring = S.map(at), d = num(c.depth, .3) / 2, p = blank(), sh = num(c.sharp, 3), best = c.holes ? null : flatCap(ring); if (c.holes || !best && N >= 44 || !best && o.length > straightOut([o]).length) { const z = num(c.depth, .3) / 2, lean = straightOut([o]).map(i => o[i]); try { return outlined({ edge: 3, sharp: c.sharp, segs: c.segs, holes: c.holes, sections: [{ at: [0, 0, -z], outline: lean }, { at: [0, 0, z], scale: 1 }] }, [{ at: [0, 0, -z], outline: lean }, { at: [0, 0, z], scale: 1 }]); } catch (e) { if (c.holes) throw e; } } if (!best && N < 44) return SHAPES.slab({ ...c, segs: N + 2 }); if (!best) fail('That outline is too twisted for clean quads. Try a simpler outline, or build it from two parts.');
    rings(p, [ring.map(q => [q[0], q[1], -d]), ring.map(q => [q[0], q[1], d])], false, null); putCap(p, best, N, N, false); putCap(p, best, 0, N, true);
    for (let i = 0; i < N; i++) if (hard.has(i)) setC(p, ek(i, N + i), INF); orient(p); for (let i = 0; i < N; i++) for (const r of [0, N]) setC(p, ek(r + i, r + (i + 1) % N), INF); interpolate(p, 12); for (let i = 0; i < N; i++) for (const r of [0, N]) setC(p, ek(r + i, r + (i + 1) % N), sh); hard.forEach(i => setC(p, ek(i, N + i), Math.max(sh, 2)));
    if (c.plate) { const m = (p.F.length - N) / 2; p.F = p.F.slice(N, N + m); p.C = new Map(); hard.forEach(i => setC(p, ek(N + i, N + i), INF)); compact(p); } return p;
  }
};
/* a flat outline with hollows, divided into quads that all turn the right way and use only its own corners. Best division of every
   piece between two corners, from small to large. null when there is none */
function bestQuads(ring) {
  const N = ring.length, cost = new Map(), via = new Map(), g = (i, j) => i * N + j, q = (...v) => { let m = 1; for (let i = 0; i < 4; i++) { const a = ring[v[(i + 3) % 4]], b = ring[v[i]], c = ring[v[(i + 1) % 4]], x = b[0] - a[0], y = b[1] - a[1], z = c[0] - b[0], w = c[1] - b[1]; m = Math.min(m, (x * w - y * z) / (Math.hypot(x, y) * Math.hypot(z, w) || 1)); } return m; };
  for (let i = 0; i + 1 < N; i++) cost.set(g(i, i + 1), 0);
  for (let d = 3; d < N; d += 2) for (let i = 0; i + d < N; i++) { const j = i + d; let best = Infinity, b = null; for (let k = i + 1; k < j; k += 2) { const a = cost.get(g(i, k)); if (a === undefined || a >= best) continue; for (let l = k + 1; l < j; l += 2) { const s = a + cost.get(g(k, l)) + cost.get(g(l, j)); if (!(s < best)) continue; const e = q(i, k, l, j); if (e < .03) continue; const t = s + 1 / e; if (t < best) { best = t; b = [k, l]; } } } cost.set(g(i, j), best); via.set(g(i, j), b); }
  if (!isFinite(cost.get(g(0, N - 1)))) return null; const F = [], go = (i, j) => { if (j === i + 1) return; const [k, l] = via.get(g(i, j)); F.push([i, k, l, j]); go(i, k); go(k, l); go(l, j); }; go(0, N - 1); F.cost = cost.get(g(0, N - 1)); return F;
}
/* A flat piece with holes, divided into quads that use only the given corners: every hole is tied to the outside by a slit, which makes
   one outline of it. R: rings of [x, y], the first is the outside. Returns quads of indices through all rings, or null */
function fillFlat(R, most = 60) {
  const area = o => o.reduce((s, q, i) => { const r = o[(i + 1) % o.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0), Q = [], id = []; let n = 0; for (const [k, r] of R.entries()) { const l = r.map((_, i) => n + i); Q.push(...r); n += r.length; id.push(area(r) > 0 === !k ? l : l.reverse()); } if (n % 2) return null;
  const seg = id.flatMap(l => l.map((a, i) => [a, l[(i + 1) % l.length]])), sd = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), hits = (a, b, c, d) => { const p = Q[a], q = Q[b], r = Q[c], s = Q[d]; if (a === c || a === d || b === c || b === d) return false; return sd(p, q, r) > 0 !== sd(p, q, s) > 0 && sd(r, s, p) > 0 !== sd(r, s, q) > 0; };
  const inAngle = (l, i, q) => { const a = Q[l[(i + l.length - 1) % l.length]], b = Q[l[i]], c = Q[l[(i + 1) % l.length]], x = sd(a, b, q) > 1e-9, y = sd(b, c, q) > 1e-9; return sd(a, b, c) > 0 ? x && y : x || y; };
  let best = null, left = Math.min(most, Math.max(2, Math.round(60 * (24 / (n + 2 * R.length - 2)) ** 4))); const solve = (ring, holes, slits) => { if (left <= 0) return; if (!holes.length) { left--; const F = bestQuads(ring.map(i => Q[i])); if (F && (!best || F.cost < best.cost)) { const G = F.map(f => f.map(i => ring[i])); if (G.every(f => new Set(f).size === 4)) best = Object.assign(G, { cost: F.cost }); } return; }
    const c = []; holes.forEach((h, k) => ring.forEach((v, i) => h.forEach((w, j) => c.push({ k, i, j, d: Math.hypot(Q[v][0] - Q[w][0], Q[v][1] - Q[w][1]) })))); c.sort((a, b) => a.d - b.d); let used = 0; const most = holes.length > 1 ? 2 : 10; for (const { k, i, j } of c) { if (used >= most) break; const h = holes[k], v = ring[i], w = h[j]; if (!inAngle(ring, i, Q[w]) || !inAngle(h, j, Q[v]) || [...seg, ...slits].some(([a, b]) => hits(v, w, a, b))) continue; used++; solve([...ring.slice(0, i + 1), ...h.slice(j), ...h.slice(0, j + 1), ...ring.slice(i)], holes.filter((_, m) => m !== k), [...slits, [v, w]]); } };
  solve(id[0], id.slice(1), []); return best;
}
/* a hole may get a collar: a coarser ring around it with one long edge for three of its own */
function fillCollar(fixed, holes, best) {
  const nf = fixed.reduce((s, r) => s + r.length, 0), nh = holes.reduce((s, r) => s + r.length, 0); if (!nh) return best; const sin = q => { let m = 1; for (let i = 0; i < 4; i++) { const a = q[(i + 3) % 4], b = q[i], c = q[(i + 1) % 4], x = b[0] - a[0], y = b[1] - a[1], z = c[0] - b[0], w = c[1] - b[1]; m = Math.min(m, (x * w - y * z) / (Math.hypot(x, y) * Math.hypot(z, w) || 1)); } return m; }, mean = (F, c) => c / F.length + .03 * F.length;
  const cr = (A, B) => { const s = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); return A.some((a, i) => { const b = A[(i + 1) % A.length]; return B.some((c, j) => { const d = B[(j + 1) % B.length]; return s(a, b, c) > 0 !== s(a, b, d) > 0 && s(c, d, a) > 0 !== s(c, d, b) > 0; }); }); }, inp = (o, q) => { let z = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) if (o[i][1] > q[1] !== o[j][1] > q[1] && q[0] < (o[j][0] - o[i][0]) * (q[1] - o[i][1]) / (o[j][1] - o[i][1]) + o[i][0]) z = !z; return z; };
  const m = Math.min(...holes.map(h => h.length)), out = holes.map(h => h.map((b, i) => { const n = h.length, a = h[(i + n - 1) % n], c = h[(i + 1) % n], u = V.norm([b[0] - a[0], b[1] - a[1], 0]), v = V.norm([c[0] - b[0], c[1] - b[1], 0]), x = [u[1] + v[1], -u[0] - v[0]], k = 1 + u[0] * v[0] + u[1] * v[1]; return k < .3 ? V.norm([...x, 0]).slice(0, 2).map(z => z * 1.6) : x.map(z => z / k); })), wide = holes.map(h => Math.min(...[0, 1].map(k => Math.max(...h.map(q => q[k])) - Math.min(...h.map(q => q[k])))));
  if (holes.every(h => h.length === m)) for (let t = 0; 3 * t <= m && m - 2 * t >= 4; t++) for (let s = 0; s < (t ? 3 * t === m ? 3 : m : 1); s++) for (const off of [.4, .18]) {
    const gaps = []; { let left = m, k = t; const every = t ? (m - 2 * t) / t : 0; let c = 0; while (left > 0) { if (k > 0 && c >= gaps.filter(g => g === 3).length * every - 1e-9) { gaps.push(3); left -= 3; k--; } else { gaps.push(1); left--; } c++; } if (left < 0) continue; }
    const extra = [], T = [], rings = [], idx = []; let ok = true, cost = 0; holes.forEach((h, hi) => { const base = nf + holes.slice(0, hi).reduce((a, r) => a + r.length, 0), keep = []; let v = s; for (const g of gaps) { keep.push(v % m); v += g; } const at = keep.map(i => [h[i][0] + out[hi][i][0] * off * wide[hi], h[i][1] + out[hi][i][1] * off * wide[hi]]), id = at.map(q => { extra.push(q); return nf + nh + extra.length - 1; }), P = i => i < nf ? null : i < nf + nh ? h[i - base] : extra[i - nf - nh]; rings.push(at); idx.push(id); const q4 = q => { const e = sin(q.map(P)); if (e < .08) ok = false; cost += 1 / Math.max(e, .01); T.push(q); };
      gaps.forEach((g, j) => { const a = id[j], b = id[(j + 1) % id.length], i = keep[j], o = k => base + (i + k) % m; if (g === 1) { q4([a, b, o(1), o(0)]); return; } const A = P(a), B = P(b), mk = (k, t) => { const w = h[(i + k) % m], z = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]; extra.push([w[0] + (z[0] - w[0]) * .45, w[1] + (z[1] - w[1]) * .45]); return nf + nh + extra.length - 1; }, c0 = mk(1, .33), c1 = mk(2, .67); q4([a, b, c1, c0]); q4([c0, c1, o(2), o(1)]); q4([a, c0, o(1), o(0)]); q4([c1, b, o(3), o(2)]); }); });
    if (!ok || rings.some((r, i) => !r.every(q => inp(fixed[0], q)) || fixed.some((f, k) => cr(r, f) || k && (inp(f, r[0]) || inp(r, f[0]))) || rings.slice(0, i).some(z => cr(r, z) || inp(z, r[0]) || inp(r, z[0])))) continue;
    if ((nf + rings.reduce((a, r) => a + r.length, 0)) % 2) continue; const G = fillFlat([...fixed, ...rings], 8); if (!G) continue; const map = [...Array.from({ length: nf }, (_, i) => i), ...idx.flat()], F = [...T, ...G.map(f => f.map(i => map[i]))], c = cost + G.cost, sc = mean(F, c); if (!best || sc < best.sc) best = { F, extra, cost: c, sc }; }
  return best;
}
/* The same for every outline, with a few points in between where needed: triangles, joined in pairs to quads; two that are left over are
   joined by a line of new points through the quads between them; then the new points move to where the quads are squarest.
   fixed: rings that are there, the first is the outside; holes: more rings of [x, y]. Returns { F, extra, cost, sc } */
function fillSide(fixed, holes) {
  const R = [...fixed, ...holes], mean = (F, c) => c / F.length + .03 * F.length; let best = null; { const F = fillFlat(R); if (F) best = { F, extra: [], cost: F.cost, sc: mean(F, F.cost) }; if (best && best.cost / F.length < 1.7) return best; best = fillCollar(fixed, holes, best); if (best && best.sc < 3.2) return best; }
  const area = o => o.reduce((s, q, i) => { const r = o[(i + 1) % o.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0), P = [], id = []; for (const [k, r] of R.entries()) { const l = r.map((_, i) => P.length + i); P.push(...r.map(q => q.slice())); id.push(area(r) > 0 === !k ? l : l.reverse()); } const n0 = P.length; if (n0 % 2) return best;
  const sd = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]), hits = (a, b, c, d) => a !== c && a !== d && b !== c && b !== d && sd(a, b, c) > 0 !== sd(a, b, d) > 0 && sd(c, d, a) > 0 !== sd(c, d, b) > 0, rim = new Set(), seg = []; for (const l of id) l.forEach((a, i) => { const b = l[(i + 1) % l.length]; seg.push([a, b]); rim.add(ek(a, b)); });
  let ring = id[0]; const rest = id.slice(1); while (rest.length) { let b = null; rest.forEach((h, k) => ring.forEach((v, i) => h.forEach((w, j) => { const d = Math.hypot(P[v][0] - P[w][0], P[v][1] - P[w][1]); if (b && d >= b.d) return; const ok = (l, i, q) => { const a = l[(i + l.length - 1) % l.length], b = l[i], c = l[(i + 1) % l.length], x = sd(a, b, q) > 1e-12, y = sd(b, c, q) > 1e-12; return sd(a, b, c) > 0 ? x && y : x || y; }; if (!ok(ring, i, w) || !ok(h, j, v) || seg.some(([x, y]) => hits(v, w, x, y))) return; b = { d, k, i, j }; }))); if (!b) return best; const h = rest.splice(b.k, 1)[0]; seg.push([ring[b.i], h[b.j]]); ring = [...ring.slice(0, b.i + 1), ...h.slice(b.j), ...h.slice(0, b.j + 1), ...ring.slice(b.i)]; }
  const T = [], l = ring.slice(), eps = 1e-10 * Math.abs(area(R[0])); while (l.length > 3) { let b = -1, bs = -1; for (let i = 0; i < l.length; i++) { const a = l[(i + l.length - 1) % l.length], v = l[i], c = l[(i + 1) % l.length], A = sd(a, v, c); if (A <= eps || l.some(w => w !== a && w !== v && w !== c && sd(a, v, w) >= -eps && sd(v, c, w) >= -eps && sd(c, a, w) >= -eps)) continue; const L = [[a, v], [v, c], [c, a]].reduce((s, [x, y]) => s + (P[x][0] - P[y][0]) ** 2 + (P[x][1] - P[y][1]) ** 2, 0), q = A / L; if (q > bs) { bs = q; b = i; } } if (b < 0) return best; T.push([l[(b + l.length - 1) % l.length], l[b], l[(b + 1) % l.length]]); l.splice(b, 1); } T.push(l);
  if (T.some(t => sd(...t) <= 0)) return best; const edges = F => { const E = new Map(); F.forEach((f, i) => f.forEach((a, j) => { const k = ek(a, f[(j + 1) % f.length]); E.has(k) ? E.get(k).push(i) : E.set(k, [i]); })); return E; };
  for (let g = 0; g < 200; g++) { let done = true; for (const [k, [x, y]] of edges(T)) { if (y === undefined || rim.has(k)) continue; const a = kA(k), b = kB(k), t = T[x], i = t.findIndex(v => v !== a && v !== b), c = t[i], p = t[(i + 1) % 3], q = t[(i + 2) % 3], d = T[y].find(v => v !== a && v !== b), cos = (o, u, v) => { const x1 = P[u][0] - P[o][0], y1 = P[u][1] - P[o][1], x2 = P[v][0] - P[o][0], y2 = P[v][1] - P[o][1]; return Math.atan2(Math.abs(x1 * y2 - y1 * x2), x1 * x2 + y1 * y2); }; if (cos(c, a, b) + cos(d, a, b) > Math.PI + 1e-6 && sd(c, p, d) > eps && sd(c, d, q) > eps) { T[x] = [c, p, d]; T[y] = [c, d, q]; done = false; break; } } if (done) break; }
  const sin = f => { let m = 1; for (let i = 0; i < f.length; i++) { const a = P[f[(i + f.length - 1) % f.length]], b = P[f[i]], c = P[f[(i + 1) % f.length]], x = b[0] - a[0], y = b[1] - a[1], z = c[0] - b[0], w = c[1] - b[1]; m = Math.min(m, (x * w - y * z) / (Math.hypot(x, y) * Math.hypot(z, w) || 1)); } return m; };
  let F = T; { const c = []; for (const [k, [x, y]] of edges(T)) { if (y === undefined) continue; const t = T[x], i = t.findIndex(v => v !== kA(k) && v !== kB(k)), d = T[y].find(v => v !== kA(k) && v !== kB(k)), q = [t[i], t[(i + 1) % 3], d, t[(i + 2) % 3]]; c.push({ x, y, q, s: sin(q) }); } c.sort((a, b) => b.s - a.s); const used = new Set(), N = []; for (const { x, y, q, s } of c) if (s > .12 && !used.has(x) && !used.has(y)) { used.add(x); used.add(y); N.push(q); } F = [...N, ...T.filter((_, i) => !used.has(i))]; }
  const point = q => { P.push(q); return P.length - 1; }, half = (a, b) => [(P[a][0] + P[b][0]) / 2, (P[a][1] + P[b][1]) / 2];
  for (let g = 0; g < 60; g++) { const odd = F.flatMap((f, i) => f.length === 3 ? [i] : []); if (!odd.length) break; const E = edges(F), nb = F.map(f => f.map((a, j) => [ek(a, f[(j + 1) % f.length]), j])), find = s => { const from = new Map([[s, null]]), go = [s]; let end = -1; for (const f of go) { for (const [k] of nb[f]) for (const h of E.get(k)) if (!from.has(h) && !(f === s && F[h].length === 3)) { from.set(h, { f, k }); go.push(h); if (F[h].length === 3) { end = h; break; } } if (end >= 0) break; } if (end < 0) return null; const way = []; for (let f = end; from.get(f); f = from.get(f).f) way.unshift({ f, k: from.get(f).k }); return { s, end, way }; }, W = odd.map(find).filter(Boolean).sort((a, b) => a.way.length - b.way.length)[0]; if (!W) return best; /* never straight from one to the next: that would leave a point with two lines only */
    const { s, end, way } = W; const mids = way.map(w => point(half(kA(w.k), kB(w.k)))), chain = [s, ...way.map(w => w.f)], add = [], put3 = (f, k, m) => { const j = f.findIndex((a, i) => ek(a, f[(i + 1) % 3]) === k); return [f[j], m, f[(j + 1) % 3], f[(j + 2) % 3]]; }; add.push(put3(F[s], way[0].k, mids[0]), put3(F[end], way[way.length - 1].k, mids[mids.length - 1]));
    for (let i = 1; i < chain.length - 1; i++) { const f = F[chain[i]], at = k => f.findIndex((a, j) => ek(a, f[(j + 1) % 4]) === k), i1 = at(way[i - 1].k), i2 = at(way[i].k), m1 = mids[i - 1], m2 = mids[i], v = j => f[j % 4]; if ((i2 - i1 + 4) % 4 === 2) add.push([m1, v(i1 + 1), v(i1 + 2), m2], [m2, v(i2 + 1), v(i2 + 2), m1]); else { const [a, ma, mb] = (i2 - i1 + 4) % 4 === 1 ? [i1, m1, m2] : [i2, m2, m1], c = point([0, 1].map(k => (P[f[0]][k] + P[f[1]][k] + P[f[2]][k] + P[f[3]][k]) / 4)); add.push([ma, v(a + 1), mb, c], [mb, v(a + 2), v(a + 3), c], [c, v(a + 3), v(a), ma]); } }
    const dead = new Set(chain); F = F.filter((_, i) => !dead.has(i)).concat(add); }
  if (F.some(f => f.length !== 4)) return best; const at = Array.from({ length: P.length }, () => []); F.forEach(f => f.forEach(v => at[v].push(f))); const slim = f => { let a = Infinity, b = 0; for (let i = 0; i < 4; i++) { const p = P[f[i]], q = P[f[(i + 1) % 4]], d = Math.hypot(p[0] - q[0], p[1] - q[1]); a = Math.min(a, d); b = Math.max(b, d); } return a / b; }, worth = v => { let s = 0; for (const f of at[v]) { const e = Math.min(sin(f), 2 * slim(f)); /* two points may not run into one */ s += e > .02 ? 1 / e : 1e3 + 1e4 * (.02 - e); } return s; }; let step = .25 * Math.sqrt(Math.abs(area(R[0])) / F.length); for (let r = 0; r < 28; r++) { for (let v = n0; v < P.length; v++) { let w = worth(v); const o = P[v]; let b = o; const nx = new Set(at[v].flatMap(f => { const i = f.indexOf(v); return [f[(i + 1) % 4], f[(i + 3) % 4]]; })), c = [0, 1].map(k => [...nx].reduce((s, u) => s + P[u][k], 0) / nx.size); for (const q of [c, ...Array.from({ length: 24 }, (_, i) => { const d = step * [1, .3, .08][i >> 3]; return [o[0] + d * Math.cos(i * .7854 + r), o[1] + d * Math.sin(i * .7854 + r)]; })]) { P[v] = q; const z = worth(v); if (z < w - 1e-9) { w = z; b = q; } } P[v] = b; } step *= .86; }
  let cost = 0; for (const f of F) { const e = sin(f); if (e < .02 || slim(f) < .006) return best; cost += 1 / e; } const sc = mean(F, cost); return !best || sc < best.sc ? { F, extra: P.slice(n0), cost, sc } : best;
}
/* a row of equal holes close together: the bars between them are quads from point to point, so only one ring is left to be filled around */
function fillRow(fixed, holes) {
  if (holes.length < 2) return fillSide(fixed, holes); const nf = fixed.reduce((s, r) => s + r.length, 0), m = holes[0].length, mid = h => [0, 1].map(k => h.reduce((s, q) => s + q[k], 0) / h.length), a = mid(holes[0]), b = mid(holes[1]), S = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(...S), sg = Math.sign(holes[0].reduce((s, q, i) => { const r = holes[0][(i + 1) % m]; return s + q[0] * r[1] - r[0] * q[1]; }, 0)), side = holes[0].map((q, i) => { const r = holes[0][(i + 1) % m], x = r[0] - q[0], y = r[1] - q[1], d = (y * S[0] - x * S[1]) * sg / (Math.hypot(x, y) * L || 1); return d > .2 ? 1 : d < -.2 ? -1 : 0; });
  const run = v => { const l = side.map((s, i) => s === v ? i : -1).filter(i => i >= 0), at = l.find(i => side[(i + m - 1) % m] !== v); return at === undefined || !l.every((_, k) => side[(at + k) % m] === v) ? null : { at, n: l.length }; }, f = run(1), g = run(-1), joined = () => {
    if (!f || !g || f.n !== g.n || holes.some(h => h.length !== m)) return null; const id = (h, i) => nf + h * m + (i % m + m) % m, P = [...fixed.flat(), ...holes.flat()], Q = [], N = holes.length; let cost = 0;
    for (let h = 0; h + 1 < N; h++) for (let k = 0; k < f.n; k++) { const q = [id(h, f.at + k), id(h, f.at + k + 1), id(h + 1, g.at + g.n - k - 1), id(h + 1, g.at + g.n - k)]; let e = 1; for (let i = 0; i < 4; i++) { const x = P[q[(i + 3) % 4]], y = P[q[i]], z = P[q[(i + 1) % 4]], c = ((y[0] - x[0]) * (z[1] - y[1]) - (y[1] - x[1]) * (z[0] - y[0])) * -sg / (Math.hypot(y[0] - x[0], y[1] - x[1]) * Math.hypot(z[0] - y[0], z[1] - y[1]) || 1); e = Math.min(e, c); } if (e < .1) return null; cost += 1 / e; Q.push(q); }
    const left = (m - f.n - g.n), l1 = (g.at - f.at - f.n + 2 * m) % m, l2 = left - l1, ring = []; /* the front of the last hole, then back along one side of all holes, the back of the first, and forth along the other side */ for (let k = 0; k <= f.n; k++) ring.push(id(N - 1, f.at + k)); for (let h = N - 1; h >= 0; h--) for (let k = h === N - 1 ? 1 : 0; k <= l1; k++) ring.push(id(h, f.at + f.n + k)); for (let k = 1; k <= g.n; k++) ring.push(id(0, g.at + k)); for (let h = 0; h < N; h++) for (let k = h ? 0 : 1; k <= l2 - (h === N - 1 ? 1 : 0); k++) ring.push(id(h, g.at + g.n + k));
    const r = fillSide(fixed, [ring.map(i => P[i])]); if (!r) return null; const all = nf + N * m, F = [...r.F.map(q => q.map(i => i < nf ? i : i < nf + ring.length ? ring[i - nf] : i - nf - ring.length + all)), ...Q]; cost += r.cost; return { F, extra: r.extra, cost, sc: cost / F.length + .03 * F.length }; };
  return joined() || fillSide(fixed, holes);
}
/* one smooth line through points, eight steps between two of them */
function smoothLine(q) { const m = q.length; return q.flatMap((b, i) => { const a = q[(i + m - 1) % m], d = q[(i + 1) % m], e = q[(i + 2) % m], l = (x, y) => Math.max(1e-9, Math.hypot(y[0] - x[0], y[1] - x[1])), A = l(a, b), B = l(b, d), D = l(d, e), t0 = [0, 1].map(k => ((b[k] - a[k]) * B / A + (d[k] - b[k]) * A / B) * B / (A + B)), t1 = [0, 1].map(k => ((d[k] - b[k]) * D / B + (e[k] - d[k]) * B / D) * B / (B + D)); return Array.from({ length: 8 }, (_, j) => { const t = j / 8, u = t * t, v = u * t; return [0, 1].map(k => (2 * v - 3 * u + 1) * b[k] + (v - 2 * u + t) * t0[k] + (3 * u - 2 * v) * d[k] + (v - u) * t1[k]); }); }); }
/* a frame: a smooth outline with one smooth opening is a single row of quads round the opening; null when the two lines do not run side by side */
function frameOf(c) {
  const clean = l => { const o = l.map(q => [num(q[0]), num(q[1])]); if (o.length > 3 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < 1e-4) o.pop(); return areaOf(o) < 0 ? o.reverse() : o; }; if (!Array.isArray(c.outline) || c.outline.length < 3 || !Array.isArray(c.holes[0]) || c.holes[0].length < 3) return null; const A = smoothLine(clean(c.outline)), B = smoothLine(clean(c.holes[0])), N = Math.max(12, Math.min(64, 2 * Math.round(num(c.segs, 24) / 2)));
  const walk = o => { const n = o.length, L = [0]; for (let i = 0; i < n; i++) L.push(L[i] + Math.hypot(o[(i + 1) % n][0] - o[i][0], o[(i + 1) % n][1] - o[i][1])); return { all: L[n], at: s => { s = (s % L[n] + L[n]) % L[n]; let i = 0; while (i < n - 1 && L[i + 1] <= s) i++; const t = (s - L[i]) / (L[i + 1] - L[i] || 1), a = o[i], b = o[(i + 1) % n]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; } }; }, a = walk(A), b = walk(B), d2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2, K = 8 * N, bs = Array.from({ length: K }, (_, i) => b.at(b.all * i / K)), as = Array.from({ length: K }, (_, i) => a.at(a.all * i / K));
  let sh = 0, sb = Infinity; for (let s = 0; s < K; s++) { let e = 0; for (let i = 0; i < K; i += 4) e += d2(as[i], bs[(i + s) % K]); if (e < sb) { sb = e; sh = s; } } /* every point of the opening is halfway between the one that keeps step and the nearest one */
  const O = Array.from({ length: N }, (_, i) => as[8 * i]), f = O.map((q, i) => { const g = 8 * i + sh; let k = 0, kb = Infinity; for (let j = -N; j <= N; j++) { const e = d2(q, bs[((g + j) % K + K) % K]); if (e < kb) { kb = e; k = j; } } return g + k / 2; }); for (let r = 0; r < 4; r++) { const h = f.slice(); for (let i = 0; i < N; i++) f[i] = (h[(i + N - 1) % N] - (i ? 0 : K) + 2 * h[i] + h[(i + 1) % N] + (i === N - 1 ? K : 0)) / 4; } const I = f.map(s => b.at(b.all * s / K));
  const sd = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); for (let i = 0; i < N; i++) { const j = (i + 1) % N, q = [O[i], O[j], I[j], I[i]]; for (let k = 0; k < 4; k++) { const x = q[(k + 3) % 4], y = q[k], z = q[(k + 1) % 4]; if (sd(x, y, z) < .15 * Math.sqrt(d2(x, y) * d2(y, z))) return null; } }
  const z = num(c.depth, .3) / 2, p = blank(), s = num(c.sharp, 3), row = (o, h) => o.forEach(q => p.P.push(q[0], q[1], h)), id = (r, i) => (r % 4) * N + i % N; row(O, -z); row(O, z); row(I, z); row(I, -z); for (let r = 0; r < 4; r++) for (let i = 0; i < N; i++) p.F.push([id(r, i), id(r, i + 1), id(r + 1, i + 1), id(r + 1, i)]); const cr = v => { for (let r = 0; r < 4; r++) for (let i = 0; i < N; i++) setC(p, ek(id(r, i), id(r, i + 1)), v); }; cr(INF); interpolate(p, 12); cr(s); return p;
}
const straightOut = O => { const n = O[0].length, keep = []; for (let i = 0; i < n; i++) if (O.some(o => { const a = o[(i + n - 1) % n], b = o[i], d = o[(i + 1) % n], x = b[0] - a[0], y = b[1] - a[1], z = d[0] - b[0], w = d[1] - b[1]; return Math.abs(Math.atan2(x * w - y * z, x * z + y * w)) > .012; })) keep.push(i); return keep; }; /* corners that are not just points on a straight line */

/* closes a ring of points, first of a cage, with the squarest grid or, for a hollow outline, with quads between its corners */
function flatCap(ring) { const g = bestGrid(ring); if (g && g.q > .05) return { g }; const F = ring.length % 2 ? null : bestQuads(ring); if (F) return { F }; if (g && g.q >= -.02) return { g };
  /* stars and other deep notches need points inside; they are kept as shares of three points of the ring, so the same cap fits every section */
  const r = ring.length % 2 || ring.length > 64 ? null : fillSide([ring.map(q => [q[0], q[1]])], []); if (!r || !r.F.length) return null; let b = null; const o = ring[0], ar = (i, j) => (ring[i][0] - o[0]) * (ring[j][1] - o[1]) - (ring[i][1] - o[1]) * (ring[j][0] - o[0]); for (let i = 1; i < ring.length; i++) for (let j = i + 1; j < ring.length; j++) { const a = Math.abs(ar(i, j)); if (!b || a > b.a) b = { a, i, j }; } const w = ar(b.i, b.j), cw = areaOf(ring) < 0;
  return { F: cw ? r.F.map(f => f.slice().reverse()) : r.F, on: [b.i, b.j], extra: r.extra.map(q => { const x = q[0] - o[0], y = q[1] - o[1], A = [ring[b.i][0] - o[0], ring[b.i][1] - o[1]], B = [ring[b.j][0] - o[0], ring[b.j][1] - o[1]]; return [(x * B[1] - y * B[0]) / w, (A[0] * y - A[1] * x) / w]; }) }; }
function putCap(p, c, base, N, back) { if (c.F) { const n0 = p.P.length / 3; if (c.extra) { const o = pt(p.P, base), a = V.sub(pt(p.P, base + c.on[0]), o), b = V.sub(pt(p.P, base + c.on[1]), o); for (const [s, t] of c.extra) p.P.push(...V.add(o, V.add(V.mul(a, s), V.mul(b, t)))); } for (const f of c.F) p.F.push((back ? f.slice().reverse() : f).map(i => i < N ? base + i : n0 + i - N)); return; } const id = Array.from({ length: N }, (_, i) => base + (i + c.g.s) % N); back ? gridCap(p, [id[0], ...id.slice(1).reverse()], N / 2 - c.g.a) : gridCap(p, id, c.g.a); }
/* a loft through drawn outlines: every section has the same corners in the same order, so an angled chest, a hood or a hull keeps its lines */
function outlined(c, S) {
  let last = null; const at = S.map(s => vec(s.at)), O = S.map((s, i) => { let o = s.outline; if (!o) { if (!last) fail('The first section needs an outline too'); const k = Array.isArray(s.scale) ? s.scale.map(x => num(x, 1)) : [num(s.scale, 1), num(s.scale, 1)]; o = last.map(q => [q[0] * k[0], q[1] * k[1]]); } else { o = o.map(q => [num(q[0]), num(q[1])]); if (o.length > 3 && V.dist([...o[0], 0], [...o[o.length - 1], 0]) < 1e-6) o.pop(); if (last && o.length !== last.length) fail(`Section ${i + 1} has ${o.length} outline points and the one before ${last.length}. Every section needs the same corners in the same order`); } return last = o; }), n = O[0].length; if (n < 3) fail('An outline needs at least three points');
  const area = o => o.reduce((s, q, i) => { const r = o[(i + 1) % n]; return s + q[0] * r[1] - r[0] * q[1]; }, 0), A = O.map(area); if (A.some(a => Math.abs(a) < 1e-6)) fail('An outline has no area. For a pointed end use a small section'); if (A.some(a => a * A[0] < 0)) fail('The outlines run in different directions. Give all corners in the same order, counterclockwise'); if (A[0] < 0) O.forEach((o, i) => { O[i] = o.slice().reverse(); }); if (c.lean || c.holes) { const k = straightOut(O); if (k.length > 2 && k.length < n) return outlined({ ...c, lean: false, lines: c.lines || O }, S.map((s, i) => ({ ...s, scale: undefined, outline: k.map(j => O[i][j]) }))); } if (c.holes) return pierced(c, S, O, at);
  const len = Array.from({ length: n }, (_, i) => O.reduce((s, o) => s + Math.hypot(o[(i + 1) % n][0] - o[i][0], o[(i + 1) % n][1] - o[i][1]), 0) / O.length), cnt = len.map(() => 1), want = Math.max(8, n + n % 2, Math.min(48, 2 * Math.round(num(c.segs, 0) / 2))); for (let r = want - n; r > 0; r--) { let b = 0; len.forEach((l, i) => { if (l / cnt[i] > len[b] / cnt[b]) b = i; }); cnt[b]++; }
  const line = [], R = O.map((o, k) => { const r = []; o.forEach((q, i) => { const z = o[(i + 1) % n]; for (let j = 0; j < cnt[i]; j++) { if (!k) line.push(j ? 0 : 1); r.push([q[0] + (z[0] - q[0]) * j / cnt[i], q[1] + (z[1] - q[1]) * j / cnt[i]]); } }); return r; }), N = R[0].length, m = S.length, turn = i => Math.max(...O.map(o => { const a = o[(i + n - 1) % n], b = o[i], d = o[(i + 1) % n], x = [b[0] - a[0], b[1] - a[1]], y = [d[0] - b[0], d[1] - b[1]]; return Math.abs(Math.atan2(x[0] * y[1] - x[1] * y[0], x[0] * y[0] + x[1] * y[1])); })); { let i = 0; line.forEach((v, j) => { if (v) { line[j] = turn(i) > .2 || c.lean !== undefined && turn(i) > .05 && Math.max(len[i] / len[(i + n - 1) % n], len[(i + n - 1) % n] / len[i]) > 2.5; i++; } }); }
  const d = V.sub(at[m - 1], at[0]), ax = d.map(Math.abs).indexOf(Math.max(...d.map(Math.abs))), U = ax === 0 ? [0, 0, 1] : [1, 0, 0], W = ax === 1 ? [0, 0, 1] : [0, 1, 0], p = blank(), g0 = flatCap(R[0]), g1 = flatCap(R[m - 1]); if (!g0 || !g1) { if (c.lean === undefined && straightOut(O).length < n) return outlined({ ...c, segs: undefined, lean: true }, S); if (N < 60) return outlined({ ...c, segs: N + 2 }, S); fail('An end of the loft is too twisted for clean quads. Give the first and last section a simpler outline'); }
  rings(p, R.map((r, i) => r.map(q => V.add(at[i], V.add(V.mul(U, q[0]), V.mul(W, q[1]))))), false, null); const walls = p.F.length; putCap(p, g1, (m - 1) * N, N, false); putCap(p, g0, 0, N, true); orient(p); if (c.lean !== undefined) levelOut(p, walls);
  const firm = v => c.lean !== undefined && v >= 3 ? INF : v, edge = firm(num(c.edge, 3)), end = firm(num(c.sharp, 3)), set = hard => { for (let j = 0; j < N; j++) { if (line[j] && edge) for (let i = 1; i < m; i++) setC(p, ek((i - 1) * N + j, i * N + j), hard ? INF : edge); S.forEach((s, i) => { const v = s.sharp !== undefined ? num(s.sharp) : i === 0 || i === m - 1 ? end : c.facets === true ? edge : 0; if (v) setC(p, ek(i * N + j, i * N + (j + 1) % N), hard ? INF : v); }); } }; set(true); smoothThrough(p, N, m, edge ? line : []); set(false); return p;
}
/* The surface goes through the rings of points. Where points lie close together beside wide gaps, as at the thin back edge of a wing, exact
   steps would make the line curl over itself, so such a group of points moves as one. */
function smoothThrough(p, N, m, line) {
  const T = p.P.slice(), loose = new Set(), id = (i, j) => i * N + (j + N) % N; interpolate(p, 12);
  for (let turn = 0; turn < 4; turn++) {
    const n0 = loose.size; for (let i = 0; i < m; i++) for (let j = 0; j < N; j++) { const a = id(i, j), b = id(i, j + 1), g = V.sub(pt(T, b), pt(T, a)), e = V.sub(pt(p.P, b), pt(p.P, a)); if (V.dot(e, g) < .3 * V.len(g) * Math.max(V.len(g), V.len(e))) for (const k of [j, (j + 1) % N]) if (!line[k]) loose.add(k); } if (loose.size === n0) break; const groups = []; for (let j = 0; j < N; j++) if (loose.has(j) && !loose.has((j + N - 1) % N)) { const g = []; for (let k = j; loose.has(k % N) && g.length < N; k++) g.push(k % N); groups.push(g); }
    const P0 = p.P; p.P = T.slice(); for (let it = 0; it < 14; it++) { const r = limitVerts(p), Q = p.P.slice(), D = Array.from({ length: T.length / 3 }, (_, v) => V.sub(pt(T, v), pt(r, v))); for (let i = 0; i < m; i++) for (const g of groups) { const d = V.mul(g.reduce((x, j) => V.add(x, D[id(i, j)]), [0, 0, 0]), 1 / g.length); for (const j of g) D[id(i, j)] = d; } D.forEach((d, v) => put(Q, v, V.add(pt(p.P, v), d))); p.P = Q; } if (p.P.some(x => !isFinite(x))) { p.P = P0; break; }
  }
}
/* a loft with holes that run through all of it: {"holes":[[[x,y],...],...]} in the plane of the outlines */
function pierced(c, S, O, at) {
  const m = S.length, d = V.sub(at[m - 1], at[0]), ax = d.map(Math.abs).indexOf(Math.max(...d.map(Math.abs))), U = ax === 0 ? [0, 0, 1] : [1, 0, 0], W = ax === 1 ? [0, 0, 1] : [0, 1, 0], edge = num(c.edge, 3), end = num(c.sharp, 3), area = o => o.reduce((s, q, i) => { const r = o[(i + 1) % o.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0);
  const H = [].concat(c.holes).map(h => { let o = h.map(q => [num(q[0]), num(q[1])]); if (V.dist([...o[0], 0], [...o[o.length - 1], 0]) < 1e-6) o.pop(); if (o.length < 3 || Math.abs(area(o)) < 1e-6) fail('A hole needs an outline of three points or more'); return area(o) < 0 ? o.reverse() : o; }), grow = O.map((o, i) => { const s = S[i].scale; return i && s !== undefined ? Array.isArray(s) ? s.map(x => num(x, 1)) : [num(s, 1), num(s, 1)] : null; }), firm = v => v >= 3 ? INF : v, run = grow.reduce((l, g, i) => { l.push(g ? [l[i - 1][0] * g[0], l[i - 1][1] * g[1]] : [1, 1]); return l; }, []);
  const inside = (o, q) => { let r = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) if (o[i][1] > q[1] !== o[j][1] > q[1] && q[0] < (o[j][0] - o[i][0]) * (q[1] - o[i][1]) / (o[j][1] - o[i][1]) + o[i][0]) r = !r; return r; }; O.forEach((o, i) => H.forEach(h => { if (h.some(q => !inside(o, [q[0] * run[i][0], q[1] * run[i][1]]))) fail('A hole reaches over the edge of the outline. Keep it inside, or draw it as part of the outline'); }));
  const parts = [[O], ...H.map(h => [run.map(s => h.map(q => [q[0] * s[0], q[1] * s[1]]))])].map(([o]) => o), share = spread;
  const base = parts.map(o => o[0].length), pick = add => { const l = parts.map((o, i) => share(o, base[i] + add[i])), n = l.reduce((s, x) => s + x.line.length, 0); if (n % 2) return null; const fill = i => { const f = fillSide([l[0].R[i]], l.slice(1).map(x => x.R[i])); return f; }, a = fill(0); if (!a) return null; const same = O.every((o, i) => i === 0 || run[i][0] === run[i][1] && S[i].outline === undefined), b = same ? { ...a, extra: a.extra.map(q => [q[0] * run[m - 1][0], q[1] * run[m - 1][1]]) } : fill(m - 1); return b && { l, a, b, cost: a.sc + b.sc }; };
  let best = null; const tries = []; for (let o = 0; o <= 10; o++) for (let h = 0; h <= 8; h++) tries.push([o, h]); tries.sort((a, b) => a[0] + a[1] - b[0] - b[1]); for (const [o, h] of tries) { const r = pick([o, ...H.map(() => h)]); if (r && (!best || r.cost < best.cost * .8)) best = r; if (best && o + h >= best.sum + 4) break; if (r && best === r) best.sum = o + h; } if (!best) fail('This outline with its holes cannot be divided into clean quads. Make the holes simpler or build it from two parts');
  const p = blank(), off = [], NN = best.l.reduce((s, x) => s + x.line.length, 0); let q = 0; for (const x of best.l) { off.push(q); q += x.line.length; } for (let i = 0; i < m; i++) for (const x of best.l) for (const v of x.R[i]) p.P.push(...V.add(at[i], V.add(V.mul(U, v[0]), V.mul(W, v[1]))));
  best.l.forEach((x, k) => { const N = x.line.length; for (let i = 0; i < m - 1; i++) for (let j = 0; j < N; j++) { const a = i * NN + off[k] + j, b = i * NN + off[k] + (j + 1) % N, f = [a, b, b + NN, a + NN]; p.F.push(k ? f.reverse() : f); } }); for (const [s, i, base] of [[best.a, 0, 0], [best.b, m - 1, (m - 1) * NN]]) { const e = p.P.length / 3; for (const v of s.extra) p.P.push(...V.add(at[i], V.add(V.mul(U, v[0]), V.mul(W, v[1])))); for (const f of s.F) { const g = f.map(v => v < NN ? v + base : e + v - NN); p.F.push(i ? g : g.reverse()); } } orient(p);
  const set = hard => best.l.forEach((x, k) => { const N = x.line.length; for (let j = 0; j < N; j++) { if (x.line[j] && edge) for (let i = 1; i < m; i++) setC(p, ek((i - 1) * NN + off[k] + j, i * NN + off[k] + j), hard ? INF : firm(edge)); S.forEach((s, i) => { const v = s.sharp !== undefined ? num(s.sharp) : i === 0 || i === m - 1 ? end : c.facets === true ? edge : 0; if (v) setC(p, ek(i * NN + off[k] + j, i * NN + off[k] + (j + 1) % N), hard ? INF : firm(v)); }); } }); levelOut(p, p.F.length - best.a.F.length - best.b.F.length); set(true); interpolate(p, 12); set(false); return p;
}
const levelOut = (p, from) => { const n = new Map(); for (let i = from; i < p.F.length; i++) p.F[i].forEach((v, j, f) => { const k = ek(v, f[(j + 1) % f.length]); n.set(k, (n.get(k) || 0) + 1); }); n.forEach((c, k) => { if (c > 1 && !p.C.has(k)) p.C.set(k, FLAT); }); };
/* N points on outlines that belong together, with line[j] true where an edge runs from one to the next */
function spread(o, N) { const n = o[0].length, len = o[0].map((_, i) => o.reduce((s, r) => s + Math.hypot(r[(i + 1) % n][0] - r[i][0], r[(i + 1) % n][1] - r[i][1]), 0)), cnt = len.map(() => 1); for (let r = N - n; r > 0; r--) { let b = 0; len.forEach((l, i) => { if (l / cnt[i] > len[b] / cnt[b]) b = i; }); cnt[b]++; } const line = [], R = o.map((r, k) => r.flatMap((q, i) => Array.from({ length: cnt[i] }, (_, j) => { if (!k) line.push(!j && (turnAt(r, i) > (n > 7 ? .72 : .3) || turnAt(r, i) > .05 && Math.max(len[i] / len[(i + n - 1) % n], len[(i + n - 1) % n] / len[i]) > 2.5)); const z = r[(i + 1) % n]; return [q[0] + (z[0] - q[0]) * j / cnt[i], q[1] + (z[1] - q[1]) * j / cnt[i]]; }))); return { R, line }; }
/* ---------- pockets: a drawn outline sunk into a flat side, raised from it or cut through, without rebuilding the part ----------
   The quads of the side around it are laid anew between the edges that are there and the outline; everything else stays as it is. */
function pocket(p, c, x) {
  if (c.curved === true) return (root.Curved || fail('Pockets in curved surfaces are not loaded')).pocket(p, c, x); /* a trial, in a file of its own */
  const s0 = { P: p.P.slice(), F: p.F, C: new Map(p.C), from: p.from }, back = () => { p.P = s0.P.slice(); p.F = s0.F; p.C = new Map(s0.C); p.from = s0.from; }; let e0; try { return pocketAt(p, c, x, true); } catch (e) { if (!e.fit) throw e; e0 = e; back(); }
  /* it fits, but the quads around it do not work out, mostly close to an edge with no points nearby: lines beside it give them, as long as they do not change the shape */
  if (e0.slow && e0.frame && Array.isArray(c.at) && !c.row && p.F.length < 300) { const { ctr, r, u, n, box, wide } = e0.frame, put = (k, v) => V.add(ctr, V.mul(k ? u : r, v)), vol = () => { const { t, pos } = evaluate(p, 2), f = t.last.fv; let s = 0, a = 0; for (let i = 0; i < f.length; i += 4) for (const [j, k] of [[1, 2], [2, 3]]) { const A = pt(pos, f[i]), B = pt(pos, f[i + j]), D = pt(pos, f[i + k]), w = V.cross(V.sub(B, A), V.sub(D, A)); s += V.dot(A, w) / 6; a += V.len(w) / 2; } return [s, a]; }, v0 = vol();
    const line = (k, v) => { const d = k ? u : r, o = k ? r : u, m0 = box[1 - k].reduce((a, b) => a + b, 0) / 2, q = V.add(put(k, v), V.mul(o, m0)), cut = (q, d, n) => { let b = null; for (const f of p.F) { if (f.length !== 4 || V.dot(faceN(p.P, f), n) < .9995 || Math.abs(V.dot(V.sub(pt(p.P, f[0]), q), n)) > 1e-3 * V.len(bounds(p.P).size)) continue; f.forEach((a, i) => { const w = f[(i + 1) % 4], h = [a, w].map(z => V.dot(V.sub(pt(p.P, z), q), d)); if (h[0] * h[1] >= 0) return; const t = h[0] / (h[0] - h[1]); if (t < 1e-3 || t > 1 - 1e-3) return; const z = V.dist(q, V.lerp(pt(p.P, a), pt(p.P, w), t)); if (!b || z < b.z) b = { z, e: [a, w], t }; }); } if (!b) return false; const g = edgeRing(p.F, b.e); if (g.es.length > 60 || new Set(g.es.map(e => ek(...e))).size < g.es.length) return false; const out = loopCut(p, b.e, b.t), E = adj(p.F).E; for (const e of out) { const l = E.get(e) || []; if (l.length === 2 && !p.C.has(e) && V.dot(faceN(p.P, p.F[l[0]]), faceN(p.P, p.F[l[1]])) > .99999) p.C.set(e, FLAT); } return true; };
      if (!cut(q, d, n)) return false; if (x.sym && Math.abs(n[0]) < .1 && Math.abs(q[0]) > 1e-6) cut([-q[0], q[1], q[2]], [-d[0], d[1], d[2]], [-n[0], n[1], n[2]]); return true; };
    let best = null; for (const ks of [[1], [0], [0, 1]]) for (const g of [.25, .1]) { if (best && ks.length > 1) break; back(); if (!ks.map(k => [box[k][0] - g * wide, box[k][1] + g * wide].map(v => line(k, v)).some(Boolean)).some(Boolean)) continue; const v = vol(); if (Math.abs(v[0] / v0[0] - 1) > 2e-4 || Math.abs(v[1] / v0[1] - 1) > 2e-4) continue; try { const r = pocketAt(p, c, x, true); if (!best || p.F.length < best.F.length) best = { r, P: p.P, F: p.F, C: p.C, from: p.from, area: p.newArea }; } catch (e) { if (!e.fit) throw e; } }
    if (best) { p.P = best.P; p.F = best.F; p.C = best.C; p.from = best.from; p.newArea = best.area; return best.r; } }
  back(); return pocketAt(p, c, x, false, e0);
}
/* Wheel arches. "at": the centre of a wheel or a list of them, with "radius" and "depth"; or "wheels": the wheel parts, with "gap" around them */
function arch(p, c, x) {
  const G = root.Graft || fail('Joining is not loaded'), doc = x.doc, wheels = [], ax = c.axis === undefined ? null : { x: 0, z: 2 }[c.axis]; if (ax === undefined) fail('axis is the direction of the axle: x or z'); if (p.shell) fail('Cut the arches first and make the body hollow afterwards'); if (p.F.some(f => f.length !== 4)) fail('The body needs an all-quad cage for this');
  const X = ax === null ? 0 : ax, Z = 2 - X, b = bounds(limitVerts(p)), sym = !!x.sym && X === 0 && c.mirror !== false; let axle = b.center[X]; if (sym) axle = 0; if (Math.abs(axle) > 1e-6) fail(`The middle of the body has to lie at ${'xyz'[X]} = 0`);
  const put1 = (q, r, d) => { if (!(r > 0)) fail('An arch needs a "radius" above zero'); if (!(d > 0)) fail('An arch needs a "depth" above zero'); const s = q[X] < 0 ? -1 : 1; if (sym) { if (wheels.some(w => Math.abs(w.c[Z] - q[Z]) < .2 * r && Math.abs(w.c[1] - q[1]) < .2 * r)) return; q = [Math.abs(q[X]), q[1], q[2]]; } if (r > .45 * b.size[Z]) fail('The radius is too large for this body'); wheels.push({ c: q, r, d, s: sym ? 1 : s }); };
  if (c.wheels !== undefined) { if (!doc) fail('Name the wheels by "at" here'); for (const n of [].concat(c.wheels)) { const w = findPart(doc, n), at = [null, ...copies(w)], q = bounds(limitVerts(w)); for (const M of at) { const u = M ? bounds(limitVerts({ P: w.P.flatMap ? Array.from({ length: w.P.length / 3 }, (_, i) => applyM(M, pt(w.P, i))).flat() : w.P, F: w.F, C: w.C })) : q, r = Math.max(u.size[1], u.size[Z]) / 2, g = num(c.gap, .1 * r), side = Math.abs(u.center[X]) > 1e-6 ? Math.sign(u.center[X]) : 1, out = Math.max(...[-1, 1].map(s => side * b.center[X] + b.size[X] / 2)); put1(u.center, num(c.radius, r + g), num(c.depth, Math.max(.4 * r, out - (Math.abs(u.center[X]) - u.size[X] / 2) + g))); } } }
  else { const l = Array.isArray(c.at) && Array.isArray(c.at[0]) ? c.at : c.at ? [c.at] : fail('An arch needs "at", the centre of the wheel, or "wheels", the wheel parts'); const r = num(c.radius, 0); for (const q of l) put1(vec(q), r, num(c.depth, .6 * r)); } if (!wheels.length || wheels.length > 12) fail('One to twelve wheels at a time');
  const o = { axis: X, flare: num(c.flare, 0), lip: .12, edge: Math.max(0, Math.min(INF, num(c.sharp, 1.5))), sym }; if (o.flare < 0 || o.flare > .5 * wheels[0].r) fail('flare is how far the rim stands out, from 0 to half the radius'); let g = null, why = null; for (const [s, soft] of sym ? [[true, true], [true, false], [false, true]] : [[false, true], [false, false]]) try { g = G.arches(p, s ? wheels : sym ? wheels.flatMap(w => [w, { ...w, c: [-w.c[0], w.c[1], w.c[2]], s: -1 }]) : wheels, { ...o, sym: s, soft }); if (g) break; } catch (e) { why = e; if (e.plain) break; }
  if (!g) fail(why.plain ? why.message : `The arch does not fit cleanly here: ${why.message}. Move it, make it smaller, or cut it with a cylinder: combine with "mode":"cut"`); p.P = g.P; p.F = g.F; p.C = g.C; p.from = g.from; p.newArea = [String(c.name || 'wheel wells').slice(0, 40), g.well]; return { faces: g.well, info: { arches: wheels.length * (sym ? 2 : 1), ...(g.less.length ? { note: `The well is ${+Math.min(...g.less).toFixed(3)} deep: the body is not wide enough for more` } : {}) } };
}
function pocketAt(p, c, x, exact, known) { /* known: the exact try has failed with this already */
  const D = root.Decals || fail('Decals are not loaded'), at0 = Array.isArray(c.at) && c.at.length === 3 && c.at.every(v => typeof v === 'number') ? c.at : null, fs = at0 ? null : x.faces(), at = at0 || mid(p.P, vertsOf(p.F, fs)), up = num(c.height, 0), wall_ = p.shell && c.through === true ? p.shell.t : 0, thru = c.through === true && !wall_, deep = wall_ ? .5 * wall_ : up > 0 ? -up : num(c.depth, 0); /* through a wall of constant thickness: the skin is opened there and the wall follows */ if (!thru && !deep) fail('A pocket needs "depth", "height" (raised) or "through":true'); if (p.F.some(f => f.length !== 4)) fail('Only a part of quads can get a pocket');
  let O = c.outline; if (!O) { const [w, h] = Array.isArray(c.size) ? c.size.map(v => num(v)) : [num(c.size), num(c.size)]; if (!(w > 0 && h > 0)) fail('A pocket needs "size":[width, height] or an "outline"'); const m = Math.min(w, h) / 2, r = c.round === true ? m : Math.max(0, Math.min(m, num(c.round, 0))), k = Math.max(0, Math.min(.45, num(c.cut, 0))) * 2 * m; /* cut is a share of the short side, as with a plate */ O = []; for (const [sx, sy, a0] of [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]]) { const X = sx * w / 2, Y = sy * h / 2; if (r > 0) { const n = 3; for (let i = 0; i <= n; i++) { const a = (a0 + 90 * i / n) * Math.PI / 180; O.push([X - sx * r + r * Math.cos(a), Y - sy * r + r * Math.sin(a)]); } } else if (k > 0) { const q = [[X - sx * k, Y], [X, Y - sy * k]]; O.push(...(sx === sy ? q.reverse() : q)); } else O.push([X, Y]); } O = O.filter((q, i) => { const z = O[(i + 1) % O.length]; return Math.hypot(q[0] - z[0], q[1] - z[1]) > 1e-6; }); }
  O = O.map(q => [num(q[0]), num(q[1])]); const area = o => o.reduce((s, q, i) => { const r = o[(i + 1) % o.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0); if (O.length < 3 || Math.abs(area(O)) < 1e-9) fail('The outline of a pocket needs three points or more'); if (area(O) < 0) O.reverse(); { const k = straightOut([O]); if (k.length > 2) O = k.map(i => O[i]); }
  if (wall_ && !(c.round && !c.outline)) { const w = Math.min(...[0, 1].map(k => Math.max(...O.map(q => q[k])) - Math.min(...O.map(q => q[k])))); O = O.flatMap((q, i) => { if (turnAt(O, i) < .3) return [q]; return [O[(i + O.length - 1) % O.length], O[(i + 1) % O.length]].map(z => { const d = Math.hypot(z[0] - q[0], z[1] - q[1]), t = Math.min(.1 * w, .35 * d) / d; return [q[0] + (z[0] - q[0]) * t, q[1] + (z[1] - q[1]) * t]; }); }); } /* the corners of an opening are two points close together: a lone one would be rounded away */
  const M = (c.mirror === undefined ? x.sym : !!c.mirror) && Math.abs(at[0]) > 1e-4 * V.len(bounds(p.P).size) ? mirrorMap(p.P) : null, even = M && Array.from({ length: p.P.length / 3 }, (_, i) => M(i) >= 0).every(Boolean); if (c.mirror === true && !M) fail('This place lies in the middle, so there is no other side to mirror to');
  /* the other half may have different lines by now; what counts is that the same flat side is there. A hole straight through is there already */
  const other = [-at[0], at[1], at[2]], S0 = V.len(bounds(p.P).size), na = faceN(p.P, p.F[fs ? fs[0] : D.nearest({ ...p }, at)]), nb = M && (f => ({ n: faceN(p.P, p.F[f]), q: mid(p.P, p.F[f]) }))(D.nearest({ ...p }, other)), twice = M && !(thru && Math.abs(na[0]) > .95), alike = twice && Math.hypot(nb.n[0] + na[0], nb.n[1] - na[1], nb.n[2] - na[2]) < .03 && Math.abs(V.dot(V.sub(other, nb.q), nb.n) - V.dot(V.sub(at, mid(p.P, p.F[fs ? fs[0] : D.nearest({ ...p }, at)])), na)) < 2e-3 * S0; if (c.mirror === true && twice && !alike) fail('The other side of this part has a different surface there, so the pocket cannot be mirrored. Make it on each side');
  const jobs = [{ at, s: 1 }]; if (alike) jobs.push({ at: other, s: -1 }); const faces = [], rims = [], o0 = O; let row = c.row && [num((c.row.step || [])[0], 0), num((c.row.step || [])[1], 0)], note = null;
  const make = J => onePocket(p, J.at, J.s < 0 ? O.map(q => [-q[0], q[1]]).reverse() : O, { M: even ? M : null, whole: !!c.faces && !Array.isArray(c.faces) && c.faces !== 'last', deep, thru, turn: num(c.turn, 0) * J.s, taper: num(c.taper, 1), sharp: num(c.sharp, INF), row: c.row && { count: Math.max(1, Math.min(24, Math.round(num(c.row.count, 1)))), step: [row[0] * J.s, row[1]] } }, D, J.s > 0 && fs ? fs[0] : null);
  /* a pocket that sticks out over the edge, or lies too close to it, is moved a little, then made smaller, at most three costly tries */
  const fitted = J => { let e0; try { if (known) throw known; return make(J); } catch (e) { if (!e.fit || exact) throw e; e0 = e; } const n = c.row ? Math.max(1, Math.min(24, Math.round(num(c.row.count, 1)))) - 1 : 0, box = l => [0, 1].map(k => [Math.min(...l.map(q => q[k])), Math.max(...l.map(q => q[k]))]), S = box(e0.fit), wide = Math.min(...box(o0).map(b => b[1] - b[0])), step0 = row; let slow = e0.slow ? 1 : 0; { const B = e0.frame.box, over = Math.max(...[0, 1].flatMap(k => [S[k][0] - B[k][0], B[k][1] - S[k][1]])); if (over > .15 * wide) throw new Error(`The pocket hangs ${+over.toFixed(3)} over the edge of the flat side: seen from outside, the side reaches from ${S.map(z => +z[0].toFixed(3)).join(', ')} to ${S.map(z => +z[1].toFixed(3)).join(', ')} around this point (right, up). Move it in or make it smaller. To cut across the edge, use combine with mode cut`); } /* far over the edge is another wish than close to it */
    for (const s of [1, .85, .7]) { const B = box([...o0, ...(n ? o0.map(q => [q[0] + n * step0[0], q[1] + n * step0[1]]) : [])]), mid_ = B.map(b => (b[0] + b[1]) / 2), half = B.map(b => (b[1] - b[0]) / 2 * s), g = .15 * wide, go = [0, 1].map(k => { const lo = S[k][0] + g + half[k], hi = S[k][1] - g - half[k]; return lo > hi ? null : Math.max(lo, Math.min(hi, mid_[k])) - mid_[k]; }); if (go.includes(null)) continue; const c0 = S.map((b, k) => (b[0] + b[1]) / 2 - mid_[k] - go[k]), far = Math.hypot(...c0) || 1, reach = Math.max(...half, wide);
      for (const t of [0, .25, .5, .9]) { const k = Math.min(1, t * reach / far), mv_ = [go[0] + c0[0] * k, go[1] + c0[1] * k]; if (Math.hypot(...mv_) > .3 * wide + g || /* further would be another place, or beside a pocket that is there already */ s === 1 && Math.hypot(...mv_) < 1e-9 || t && k * far < 1e-6) continue; O = o0.map(q => [(q[0] - mid_[0]) * s + mid_[0] + mv_[0], (q[1] - mid_[1]) * s + mid_[1] + mv_[1]]); if (n) row = step0.map(v => v * s);
        try { const r = make(J); const f = v => +v.toFixed(3); note = `The pocket ${c.name ? `"${c.name}" ` : ''}on "${p.name}" did not fit there as asked, so it was ${[Math.hypot(...mv_) > 1e-4 * V.len(bounds(p.P).size) ? `moved by ${f(mv_[0])} to the right and ${f(mv_[1])} up` : '', s < 1 ? `made ${Math.round(s * 100)}% as large` : ''].filter(Boolean).join(' and ')}`; return r; } catch (e) { if (!e.fit) throw e; if (e.slow && ++slow > 3) { O = o0; row = step0; throw e0; } } } }
    O = o0; row = step0; throw e0; };
  const F00 = p.F, L00 = lineage(p).slice(), n00 = p.P.length / 3;
  /* two equal halves stay equal: the new faces of the first side are laid over the other one, point for point */
  const twin = r => { if (!even || thru) return null; const now = new Set(p.F), old = new Set(F00), key = f => f.slice().sort((a, b) => a - b).join(), at_ = new Map(F00.map((f, i) => [key(f), i])), gone = F00.flatMap((f, i) => now.has(f) ? [] : [i]), pair = new Map(gone.map(i => [i, at_.get(key(F00[i].map(v => M(v))))])); if ([...pair.values()].some(j => j === undefined || pair.has(j))) return null; const nv = new Map(), at = v => { if (v < n00) return M(v); if (!nv.has(v)) { nv.set(v, p.P.length / 3); const q = pt(p.P, v); p.P.push(-q[0], q[1], q[2]); } return nv.get(v); }, fresh = p.F.flatMap((f, i) => old.has(f) ? [] : [i]), id = new Map([...pair].map(([i, j]) => [L00[i], L00[j]])), drop = new Set([...pair.values()].map(j => F00[j])), l = lineage(p), G = new Map(fresh.map(i => [p.F[i], p.F[i].map(at).reverse()])), ids = fresh.map(i => id.has(l[i]) ? id.get(l[i]) : l[i]), C = new Map(p.C); for (const [f] of G) f.forEach((v, i) => { const w = f[(i + 1) % f.length], k = ek(at(v), at(w)), c = p.C.get(ek(v, w)); c === undefined ? C.delete(k) : C.set(k, c); }); const keep = p.F.map((f, i) => i).filter(i => !drop.has(p.F[i])); p.from = [...keep.map(i => l[i]), ...ids]; p.F = [...keep.map(i => p.F[i]), ...G.values()]; p.C = C; return { faces: r.faces.map(f => G.get(f)), rims: r.rims.map(([a, b]) => [at(b), at(a)]) }; };
  const p00 = { P: p.P.slice(), F: p.F, C: new Map(p.C) }, calm = r => { /* the surface around the cut must be where it was: on a body that only looks flat in its cage, new quads would let it bulge */
    const L = p00.F.length > 1500 ? 1 : 2, was = new Set(p00.F), now = new Set(p.F), cut = new Set(r.faces), quads = (q, ok) => { const { t, pos } = evaluate(q, L), f = t.last.fv, o = []; for (let i = 0; i < f.length; i += 4) if (ok(q.F[t.parent[i >> 2]])) o.push([0, 1, 2, 3].map(j => pt(pos, f[i + j]))); return o; };
    const near_ = new Set(p00.F.filter(f => !now.has(f)).flat()), A = quads(p00, f => f.some(v => near_.has(v))), nn = p.F.filter(f => !was.has(f) && !cut.has(f)); if (!A.length || !nn.length) return; const ref = p00.F.find(f => !now.has(f)), n = faceN(p00.P, ref), q0 = pt(p00.P, ref[0]), a = V.norm(Math.abs(n[1]) < .9 ? V.cross([0, 1, 0], n) : V.cross([1, 0, 0], n)), b = V.cross(n, a), fl = q => { const e = V.sub(q, q0); return [V.dot(e, a), V.dot(e, b), V.dot(e, n)]; }, T = A.flatMap(q => { const [x, y, z, w] = q.map(fl); return [[x, y, z], [x, z, w]]; }).map(t => ({ t, b: [0, 1].map(k => [Math.min(...t.map(q => q[k])), Math.max(...t.map(q => q[k]))]) })), fresh = new Set(nn); let off = 0;
    for (const q of quads(p, f => fresh.has(f))) { const [x, y, h] = fl(mid(q.flat(), [0, 1, 2, 3])); let d = Infinity; for (const { t: [A, B, D], b } of T) { if (x < b[0][0] || x > b[0][1] || y < b[1][0] || y > b[1][1]) continue; const w = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]); if (Math.abs(w) < 1e-14) continue; const s = ((x - A[0]) * (D[1] - A[1]) - (y - A[1]) * (D[0] - A[0])) / w, u = ((B[0] - A[0]) * (y - A[1]) - (B[1] - A[1]) * (x - A[0])) / w; if (s < -1e-9 || u < -1e-9 || s + u > 1 + 1e-9) continue; d = Math.min(d, Math.abs(h - A[2] - s * (B[2] - A[2]) - u * (D[2] - A[2]))); } if (d < Infinity) off = Math.max(off, d); }
    if (off > 1.5e-3 * S0 && off <= 4e-3 * S0) note = `${note ? note + '. ' : ''}The surface under the pocket ${c.name ? `"${c.name}" ` : ''}on "${p.name}" is slightly curved and was pressed flat around it, by up to ${+off.toFixed(3)}`; if (off > 4e-3 * S0) fail(`The surface is curved there: a pocket would press it flat and push it ${+off.toFixed(3)} out of place around the cut. Build the part with flat sides (a loft with "facets":true and "edge":10), put a thin plate with the pocket on it, or use a decal such as "vent" or "hatch" on the curved surface`); };
  let r1 = null; for (const J of jobs) { let r; if (J.s > 0) { r = r1 = fitted(J); if (!thru) calm(r); } else if (r = twin(r1)); else { const P0 = p.P.slice(), F0 = p.F, C0 = p.C, f0 = p.from; try { r = make(J); } catch (e) { if (even || c.mirror === true) throw e; p.P = P0; p.F = F0; p.C = C0; p.from = f0; note = `${note ? note + '. ' : ''}The pocket ${c.name ? `"${c.name}" ` : ''}on "${p.name}" is only on one side: on the mirrored side it ran into something else (${String(e.message).split(/[.:] /)[0].toLowerCase()})`; continue; } } faces.push(r.faces); rims.push(...r.rims); }
  if (wall_) { const gone = new Set(faces.flat()); keepFaces(p, i => !gone.has(p.F[i])); const m = compact(p); return { faces: [], edges: rims.map(([a, b]) => ek(m.get(a), m.get(b))), ...(note ? { info: { note } } : {}) }; } const tag = new Set(faces.flat()), F = p.F, ids = []; F.forEach((f, i) => { if (tag.has(f)) ids.push(i); }); const R = new Map(rims.map((k, i) => [i, k])), old = p.F.map(f => f.slice()), m = compact(p); p.newArea = [String(c.name || (up > 0 ? 'raised' : thru ? 'opening' : 'pocket')).slice(0, 40), ids]; return { faces: ids, edges: rims.map(([a, b]) => ek(m.get(a), m.get(b))), ...(note ? { info: { note } } : {}) };
}
const areaOf = o => o.reduce((s, q, i) => { const r = o[(i + 1) % o.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0);
function onePocket(p, at, O, o, D, f0) {
  if (f0 === null) f0 = D.nearest({ ...p }, at); const size = V.len(bounds(p.P).size), E = adj(p.F).E, plane = f => { const n = faceN(p.P, p.F[f]); return { n, q: mid(p.P, p.F[f]) }; };
  const side = f => { const { n, q } = plane(f), S = new Set([f]), l = [f]; for (const g of l) p.F[g].forEach((v, i, a) => { for (const h of E.get(ek(v, a[(i + 1) % a.length])) || []) if (!S.has(h) && V.dot(faceN(p.P, p.F[h]), n) > .9995 && p.F[h].every(w => Math.abs(V.dot(V.sub(pt(p.P, w), q), n)) < 1e-3 * size)) { S.add(h); l.push(h); } }); return { n, q, S }; };
  const A = side(f0); if (o.whole) { const b = bounds([...A.S].flatMap(f => p.F[f].flatMap(v => pt(p.P, v)))); at = V.lerp(b.min, b.max, .5); } const n = A.n, U0 = D.upOf(n), R0 = V.cross(U0, n), a = o.turn * Math.PI / 180, r = V.add(V.mul(R0, Math.cos(a)), V.mul(U0, Math.sin(a))), u = V.cross(n, r), ctr = V.sub(at, V.mul(n, V.dot(V.sub(at, A.q), n))), flat = q => { const e = V.sub(q, ctr); return [V.dot(e, r), V.dot(e, u)]; }, lift = (q, h) => V.add(ctr, V.add(V.mul(r, q[0]), V.add(V.mul(u, q[1]), V.mul(n, h))));
  const H = Array.from({ length: o.row ? o.row.count : 1 }, (_, i) => O.map(q => [q[0] + i * (o.row ? o.row.step[0] : 0), q[1] + i * (o.row ? o.row.step[1] : 0)])), wide = Math.min(...[0, 1].map(k => Math.max(...O.map(q => q[k])) - Math.min(...O.map(q => q[k]))));
  const inside = (o, q) => { let z = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) if (o[i][1] > q[1] !== o[j][1] > q[1] && q[0] < (o[j][0] - o[i][0]) * (q[1] - o[i][1]) / (o[j][1] - o[i][1]) + o[i][0]) z = !z; return z; }, near = (q, a, b) => { const d = [b[0] - a[0], b[1] - a[1]], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1] || 1))); return Math.hypot(q[0] - a[0] - t * d[0], q[1] - a[1] - t * d[1]); }, gap = (A, B) => { let m = Infinity; for (const [P, Q] of [[A, B], [B, A]]) for (const q of P) for (let i = 0; i < Q.length; i++) m = Math.min(m, near(q, Q[i], Q[(i + 1) % Q.length])); return m; }, cross = (A, B) => { const s = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); return A.some((a, i) => { const b = A[(i + 1) % A.length]; return B.some((c, j) => { const d = B[(j + 1) % B.length]; return s(a, b, c) > 0 !== s(a, b, d) > 0 && s(c, d, a) > 0 !== s(c, d, b) > 0; }); }); };
  H.forEach((h, i) => H.slice(0, i).forEach(g => { if (cross(h, g) || inside(g, h[0]) || gap(h, g) < .02 * wide) fail('The pockets of this row run into each other. Use a longer step'); }));
  /* a flat side of the cage can still be a curved surface: a pocket there would press it flat */
  if (o.flat !== false) { const L = p.F.length > 1500 ? 1 : p.F.length > 300 ? 2 : 3, { t, pos } = evaluate(p, L), fv = t.last.fv; let far = 0; for (let i = 0; i < fv.length; i += 4) { if (!A.S.has(t.parent[i >> 2])) continue; const c = mid(pos, [fv[i], fv[i + 1], fv[i + 2], fv[i + 3]]); if (H.some(h => inside(h, flat(c)))) far = Math.max(far, Math.abs(V.dot(V.sub(c, A.q), n))); } if (far > Math.max(.5 * Math.min(Math.abs(o.deep) || Infinity, wide), 2e-3 * size)) fail(`The surface is curved there: it lies up to ${+far.toFixed(3)} away from a flat side, and a pocket would press it flat. For cuts, build the part with flat sides (a loft with "facets":true and "edge":10), put a thin plate with the pocket on it, or use a decal such as "vent" or "hatch" on the curved surface`); }
  /* the part of a side that is laid anew: as little of it as gives good quads */
  let rim0 = null; const unfit = (fit, slow, m) => { throw Object.assign(new Error(m), { fit, slow, frame: { ctr, r, u, n, wide, box: [0, 1].map(k => [Math.min(...H.flatMap(h => h.map(q => q[k]))), Math.max(...H.flatMap(h => h.map(q => q[k])))]) } }); }, choose = (S, flat, holes, rings) => { const Q = new Map([...S].map(f => [f, p.F[f].map(v => flat(pt(p.P, v)))])), loops = T => { const nx = new Map(); for (const [a, b] of border(p.F, [...T])) { if (nx.has(a)) return null; nx.set(a, b); } const l = []; while (nx.size) { const s = nx.keys().next().value, o = [s]; let v = nx.get(s); nx.delete(s); while (v !== s) { o.push(v); const w = nx.get(v); if (w === undefined) return null; nx.delete(v); v = w; } l.push(o); } return l.map(o => ({ o, q: o.map(v => flat(pt(p.P, v))) })).sort((a, b) => Math.abs(areaOf(b.q)) - Math.abs(areaOf(a.q))); };
    const good = L => L && holes.every(h => h.every(q => inside(L[0].q, q) && !L.slice(1).some(l => inside(l.q, q))) && L.every((l, i) => !cross(h, l.q) && !(i && inside(h, l.q[0])) && gap(h, l.q) > Math.min(.004 * size, .1 * wide))), whole = loops(S); if (!good(whole)) { const b = whole ? whole[0].q : [...Q.values()].flat(), w = [0, 1].map(k => [Math.min(...b.map(q => q[k])), Math.max(...b.map(q => q[k]))]); const c0 = [0, 1].map(k => holes[0].reduce((s, q) => s + q[k], 0) / holes[0].length), on = !whole || inside(whole[0].q, c0) && !whole.slice(1).some(l => inside(l.q, c0)) && ![0, 1].every(k => Math.max(...holes[0].map(q => q[k])) - Math.min(...holes[0].map(q => q[k])) > .95 * (w[k][1] - w[k][0])); /* only a place that is on the side can be moved a little; not one where a pocket is already */ unfit(on ? b : null, false, `The pocket does not fit on the flat side there: seen from outside, the side reaches from ${w.map(z => +z[0].toFixed(3)).join(', ')} to ${w.map(z => +z[1].toFixed(3)).join(', ')} around this point (right, up), and edges or other pockets lie in between (a pocket made earlier at this place is still there). Make it smaller or move it. Across an edge or on a round side use combine with mode cut`); }
    rim0 = rim0 || whole[0].q; let T = new Set([...Q].filter(([, q]) => holes.some(h => { const e = .12 * wide, b = [0, 1].map(k => [Math.min(...h.map(z => z[k])) - e, Math.max(...h.map(z => z[k])) + e]), box = [[b[0][0], b[1][0]], [b[0][1], b[1][0]], [b[0][1], b[1][1]], [b[0][0], b[1][1]]]; return cross(q, box) || q.some(z => inside(box, z)) || inside(q, box[0]) || cross(q, h) || inside(q, h[0]); })).map(([f]) => f)), best = null, idle = 0;
    for (let g = 0; g < 7 && idle < 2; g++) { const L = loops(T), n = L ? L.reduce((s, l) => s + l.o.length, 0) : 1e9; if (n > 90 && T.size < S.size && best) break; if (good(L) && n <= 140) { const r = fillRow(L.map(l => l.q), rings); if (r && (!best || r.sc < .85 * best.sc)) { best = { ...r, L, T: new Set(T) }; idle = 0; } else if (best) idle++; if (best && best.cost / best.F.length < 1.7) break; } if (T.size === S.size) break; const more = new Set(T); for (const f of T) p.F[f].forEach((v, i, a) => { for (const h of E.get(ek(v, a[(i + 1) % a.length])) || []) if (S.has(h)) more.add(h); }); if (more.size === T.size) break; T = more; } return best; };
  let B = null, thick = Infinity; for (const h of H) for (const q of [...h, [h.reduce((s, z) => s + z[0], 0) / h.length, h.reduce((s, z) => s + z[1], 0) / h.length]]) p.F.forEach((g, i) => { if (A.S.has(i)) return; const s = lift(q, -1e-5 * size); for (let j = 1; j + 1 < g.length; j++) { const t = rayTri(s, V.mul(n, -1), pt(p.P, g[0]), pt(p.P, g[j]), pt(p.P, g[j + 1])); if (t !== null && t > 1e-5 * size && t < thick && [...A.S].some(f => inside(p.F[f].map(v => flat(pt(p.P, v))), q))) { thick = t; if (o.thru) B = i; } } });
  if (!o.thru && o.deep > thick * .98) fail(`The part is only ${+thick.toFixed(3)} thick there. Use a smaller "depth" or "through":true`); if (o.thru) { if (B === null) fail('There is nothing on the far side to cut through to'); B = side(B); if (V.dot(B.n, n) > -.95) fail('The far side is not parallel to this one. Use combine with mode cut'); }
  const far = q => { const s = lift(q, 0); return V.sub(s, V.mul(n, V.dot(V.sub(s, B.q), B.n) / V.dot(n, B.n))); }, r2 = V.mul(r, -1), flat2 = q => { const e = V.sub(q, ctr), k = V.sub(e, V.mul(B.n, V.dot(e, B.n))); return [V.dot(k, r2), V.dot(k, u)]; };
  const low = h => { const m = [0, 1].map(k => h.reduce((s, q) => s + q[k], 0) / h.length); return h.map(q => [m[0] + (q[0] - m[0]) * o.taper, m[1] + (q[1] - m[1]) * o.taper]); }, solid_ = (R, line) => { const N = R.length, out = R.map(q => q.slice()); for (let it = 0; it < 40; it++) for (let j = 0; j < N; j++) if (!line[j]) for (let k = 0; k < 2; k++) out[j][k] = (6 * R[j][k] - out[(j + N - 1) % N][k] - out[(j + 1) % N][k]) / 4; return out; };
  /* a hole through two equal halves gets the same faces on both */
  const same = a => { if (!o.M || Math.abs(n[0]) < .9999 || o.taper !== 1) return null; const at_ = new Map(p.F.map((f, i) => [f.slice().sort((x, y) => x - y).join(), i])), T = [...a.T].map(f => at_.get(p.F[f].map(v => o.M(v)).sort((x, y) => x - y).join())); if (T.some(f => f === undefined || !B.S.has(f))) return null; return { ...a, same: true, T: new Set(T), L: a.L.map(l => ({ o: l.o.map(v => o.M(v)) })), extra: a.extra.map(q => [-q[0], q[1]]) }; };
  let best = null, idle = 0; const n0 = O.length; for (let m = Math.max(4, n0 + n0 % 2); m <= Math.max(12, n0 + 8) && idle < 1; m += 2) { const X = H.map(h => { const s = spread([h, o.thru ? h : low(h)], m); return { line: s.line, top: solid_(s.R[0], s.line), bot: solid_(s.R[1], s.line) }; }); const a = choose(A.S, flat, H, X.map(z => z.top)); if (!a) continue; const b = o.thru ? same(a) || choose(B.S, flat2, H.map(h => h.map(q => flat2(far(q)))), X.map(z => z.bot.map(q => flat2(far(q))).reverse())) : null; if (b && !b.same) { const nf = b.L.reduce((s, l) => s + l.o.length, 0); b.F = b.F.map(f => f.map(i => { const j = i - nf; if (j < 0 || j >= X.length * m) return i; const k = Math.floor(j / m); return nf + k * m + m - 1 - (j - k * m); })); } if (o.thru && !b) continue; const cost = a.sc + (b ? b.sc : 0) + .04 * m; if (!best || cost < .95 * best.cost) best = { X, a, b, cost, m }; else idle++; } if (!best) unfit(rim0, true, 'The side around this pocket cannot be divided into clean quads. Move it a little or change its size');
  const add = q => { p.P.push(...q); return p.P.length / 3 - 1; }, l = lineage(p), gone = new Set([...best.a.T, ...(best.b ? best.b.T : [])]), F = [], from = [], C = new Map(p.C), out = [], rims = [], put_ = (f, s) => { F.push(f); from.push(s); return f; }; p.F.forEach((f, i) => { if (!gone.has(i)) { F.push(f); from.push(l[i]); } });
  const tops = best.X.map(z => z.top.map(q => add(lift(q, 0)))), bots = best.X.map(z => z.bot.map(q => add(o.thru ? far(q) : lift(q, -o.deep)))), lay = (w, rings, back) => { const id = [...w.L.flatMap(k => k.o), ...rings.flat(), ...w.extra.map(q => add(back(q)))], src = [...w.T], cs = src.map(f => mid(p.P, p.F[f])), cnt = new Map(); for (const f of w.F) { const g = f.map(i => id[i]), c = mid(p.P, g); let b = 0; cs.forEach((q, i) => { if (V.dist(q, c) < V.dist(cs[b], c)) b = i; }); put_(g, l[src[b]]); g.forEach((v, i) => { const k = ek(v, g[(i + 1) % 4]); cnt.set(k, (cnt.get(k) || 0) + 1); }); } cnt.forEach((x, k) => { if (x > 1) C.set(k, FLAT); }); };
  const s0 = l[f0], edge = o.sharp >= 3 ? INF : o.sharp, crease = (a, b) => { if (edge > 0) C.set(ek(a, b), edge); }; p.C = C; lay(best.a, tops, q => lift(q, 0)); if (best.b) lay(best.b, bots, q => { const w = lift([-q[0], q[1]], 0), k = V.dot(V.sub(w, B.q), B.n) / V.dot(n, B.n); return V.sub(w, V.mul(n, k)); });
  best.X.forEach((z, h) => { const T = tops[h], W = bots[h], N = T.length; for (let j = 0; j < N; j++) { const k = (j + 1) % N; out.push(put_([T[j], T[k], W[k], W[j]], s0)); crease(T[j], T[k]); crease(W[j], W[k]); if (z.line[j]) crease(T[j], W[j]); rims.push([T[j], T[k]]); } if (!o.thru) { const w = { P: p.P, F: [], C: new Map() }, cap = flatCap(z.bot) || fail('The outline of this pocket is too twisted for clean quads'); putCap(w, cap, W[0], N, false); const cnt = new Map(); for (const f of w.F) { out.push(put_(f, s0)); f.forEach((v, i) => { const k = ek(v, f[(i + 1) % 4]); cnt.set(k, (cnt.get(k) || 0) + 1); }); } cnt.forEach((x, k) => { if (x > 1 && !C.has(k)) C.set(k, FLAT); }); } });
  /* rows laid anew keep the direction of the side */ F.forEach((f, i) => { if (i >= p.F.length - gone.size && !out.includes(f)) { const q = i < p.F.length - gone.size + best.a.F.length ? n : B.n; if (V.dot(faceN(p.P, f), q) < 0) f.reverse(); } }); p.F = F; p.from = from; return { faces: out, rims };
}
const turnAt = (o, i) => { const n = o.length, a = o[(i + n - 1) % n], b = o[i], d = o[(i + 1) % n], x = b[0] - a[0], y = b[1] - a[1], z = d[0] - b[0], w = d[1] - b[1]; return Math.abs(Math.atan2(x * w - y * z, x * z + y * w)); };
function capSharp(p, N, m, e) { for (const r of [0, (m - 1) * N]) for (let j = 0; j < N; j++) setC(p, ek(r + j, r + (j + 1) % N), e); }
function creaseBy(p, s) { if (!(s > 0)) return; for (const [k, l] of adj(p.F).E) if (l.length === 2 && V.dot(faceN(p.P, p.F[l[0]]), faceN(p.P, p.F[l[1]])) < .7) setC(p, k, s); }

/* ---------- selectors: how text (a person's script or a model) points at geometry ---------- */
function faceInfo(p) { const S = limitVerts(p); return p.F.map((f, i) => ({ id: i, c: mid(S, f), n: faceN(p.P, f), a: V.len(newellCage(p.P, f)) / 2 })); }
function within(q, w) { const a = vec(w.min, [-1e9, -1e9, -1e9]), b = vec(w.max, [1e9, 1e9, 1e9]); return q.every((x, i) => x >= a[i] - 1e-6 && x <= b[i] + 1e-6); }
function pickFaces(p, s, ctx) {
  if (s === undefined || s === null || s === 'last') { if (ctx.lastFaces && ctx.lastFaces.length) return ctx.lastFaces; fail('No faces chosen'); }
  if (s === 'all') return p.F.map((_, i) => i);
  if (typeof s === 'number') s = [s];
  if (Array.isArray(s) && s.some(x => typeof x !== 'number' && !/^\d+$/.test(x))) return [...new Set(s.flatMap(x => pickFaces(p, x, ctx)))];
  if (Array.isArray(s)) { const o = s.map(x => +x); if (o.some(i => !Number.isInteger(i) || !p.F[i])) fail('No such face number (the part has ' + p.F.length + ' faces, 0 to ' + (p.F.length - 1) + ')'); return o; }
  if (typeof s === 'string') { const q = findSet(p, s); if (q) return setFaces(p, q); if (s[0] === '@') fail('No saved selection called "' + s.slice(1) + '"' + known(p)); s = { dir: s }; }
  if (s.set !== undefined) return setFaces(p, findSet(p, s.set) || fail('No saved selection called "' + s.set + '"' + known(p)));
  if (s.touching !== undefined) { const R = root.Relations || fail('Contacts are not loaded'), o = findPart(ctx.doc || fail('No other parts here'), s.touching), ids = R.contactFaces(p, o); if (!ids.length) fail(p.name + ' does not touch ' + o.name); return ids; }
  if (s.patch !== undefined) { /* one connected piece of surface round a point, as wide and high as asked, seen straight on */
    const at = vec(s.patch), I = faceInfo(p), z = Array.isArray(s.size) ? s.size.map(v => num(v)) : [num(s.size, 0) || 2 * num(s.radius, 0), 0]; if (!(z[0] > 0)) fail('A patch needs "size": [width, height] or "radius"'); const [w, h] = [z[0] / 2, (z[1] > 0 ? z[1] : z[0]) / 2], D = root.Decals, f0 = D ? D.touch({ ...p, on: null }, at).face : I.reduce((b, f) => V.dist(f.c, at) < V.dist(b.c, at) ? f : b).id, n = I[f0].n, u = Math.abs(n[1]) > .85 ? V.norm(V.sub([0, 0, -Math.sign(n[1])], V.mul(n, -n[2] * Math.sign(n[1])))) : V.norm(V.sub([0, 1, 0], V.mul(n, n[1]))), r = V.cross(u, n), E = adj(p.F).E, o = new Set([f0]), l = [f0], round = s.square !== true; const inP = f => { const e = V.sub(f.c, at), x = Math.abs(V.dot(e, r)) / w, y = Math.abs(V.dot(e, u)) / h; return V.dot(f.n, n) > .1 && (round ? Math.hypot(x, y) : Math.max(x, y)) <= 1.0001; };
    for (let i = 0; i < l.length; i++) p.F[l[i]].forEach((v, j, f) => { for (const g of E.get(ek(v, f[(j + 1) % f.length]))) if (!o.has(g) && inP(I[g])) { o.add(g); l.push(g); } }); return l; }
  let I = faceInfo(p); if (s.last && ctx.lastFaces) { const q = new Set(ctx.lastFaces); I = I.filter(f => q.has(f.id)); }
  if (s.dir) { const d = V.norm(vec(s.dir)); I = I.filter(f => V.dot(f.n, d) > num(s.cone, .7)); if (s.tip) { const m = Math.max(...I.map(f => V.dot(f.c, d))), z = V.len(bounds(p.P).size); I = I.filter(f => V.dot(f.c, d) > m - z * .03); } }
  if (s.within) I = I.filter(f => within(f.c, s.within));
  if (s.near) { const q = vec(s.near); I.sort((a, b) => V.dist(a.c, q) - V.dist(b.c, q)); const N = num(s.count, 1); if (N === 1 && I[1]) { // a point right on a line between two faces means both of them
      const D = V.dist(I[0].c, q), e = V.len(bounds(p.P).size) * .004, z = I.filter(f => Math.abs(V.dist(f.c, q) - D) < e), v = p.F[I[0].id]; I = D > e && z.length === 2 && p.F[z[1].id].filter(x => v.includes(x)).length === 2 && V.dot(z[0].n, z[1].n) > .5 ? z : I.slice(0, 1); } else I = I.slice(0, N); }
  if (!I.length) fail('No faces match ' + JSON.stringify(s)); return I.map(f => f.id);
}
function loopEdges(p, k) { const Cr = p.mark || p.C, E = adj(p.F).E, ve = vertEdges(p.F), out = new Set([k]), open = E.get(k).length === 1; for (let v of [kA(k), kB(k)]) { let e = k; for (;;) { const l = ve.get(v); let n; if (open) n = l.find(x => x !== e && E.get(x).length === 1); else { const h = l.filter(x => x !== e && (Cr.get(x) || 0) >= 1); if ((Cr.get(e) || 0) >= 1 && h.length === 1) n = h[0]; else if (l.length === 4 && l.every(x => E.get(x).length === 2)) { const fs = E.get(e); n = l.find(x => x !== e && !E.get(x).some(f => fs.includes(f))); } } if (n === undefined || out.has(n)) break; out.add(n); v = kA(n) === v ? kB(n) : kA(n); e = n; } } return [...out]; }
const dividesFlat = (p, l) => !!l && l.length === 2 && V.dot(faceN(p.P, p.F[l[0]]), faceN(p.P, p.F[l[1]])) > .99985;
function pickEdges(p, s, ctx) {
  const E = adj(p.F).E; if (s === undefined || s === null || s === 'last') { if (ctx.lastEdges && ctx.lastEdges.length) return ctx.lastEdges; fail('No edges chosen'); }
  if (s === 'all') return [...E.keys()]; if (s === 'sharp') { const l = [...p.C.keys()].filter(k => kA(k) !== kB(k) && p.C.get(k) > .01), bent = l.filter(k => !dividesFlat(p, E.get(k))), at = new Map(), on = new Set(bent); for (const k of l) for (const v of [kA(k), kB(k)]) at.has(v) ? at.get(v).push(k) : at.set(v, [k]); for (const k of bent) for (const v of [kA(k), kB(k)]) { const q = at.get(v), o = q.length === 2 && q.find(x => x !== k); /* the level end of a curved line belongs to it */ if (o && !on.has(o)) { on.add(o); bent.push(o); } } return bent.length ? bent : l; } /* lines that only divide a flat side are no sharp edges */ if (s === 'open') return [...E].filter(([, l]) => l.length === 1).map(([k]) => k);
  if (Array.isArray(s)) { if (s.length === 2 && !Array.isArray(s[0])) s = [s]; return s.map(q => { const k = Array.isArray(q) ? ek(q[0], q[1]) : q; if (!E.has(k)) fail('No such edge ' + JSON.stringify(q)); return k; }); }
  { const n = typeof s === 'string' ? s : s.set, q = n !== undefined && findSet(p, n); if (q) return setEdges(p, q); if (n !== undefined && (s.set || n[0] === '@')) fail('No saved selection called "' + n + '"' + known(p)); }
  if (typeof s === 'string') s = AX[s] && s.length === 2 ? { around: s } : { along: s }; const S = limitVerts(p); let K = [...E.keys()]; const c = k => V.lerp(pt(S, kA(k)), pt(S, kB(k)), .5);
  if (s.around !== undefined) K = border(p.F, pickFaces(p, s.around, ctx)).map(([a, b]) => ek(a, b));
  if (s.along) { const d = V.norm(vec(s.along)); K = K.filter(k => Math.abs(V.dot(V.norm(V.sub(pt(p.P, kA(k)), pt(p.P, kB(k)))), d)) > .85); }
  if (s.within) K = K.filter(k => within(c(k), s.within)); if (s.near) { const q = vec(s.near); K.sort((a, b) => V.dist(c(a), q) - V.dist(c(b), q)); K = K.slice(0, num(s.count, 1)); }
  if (s.loop) K = [...new Set(K.flatMap(k => loopEdges(p, k)))]; if (!K.length) fail('No edges match ' + JSON.stringify(s)); return K;
}
const named = p => (p.sets || []).filter(s => s.name[0] !== '#'), known = p => named(p).length ? '. Saved on ' + p.name + ': ' + named(p).map(s => s.name).join(', ') : '. ' + p.name + ' has none';
function pickVerts(p, s) { { const q = typeof s === 'string' ? findSet(p, s) : s && s.set !== undefined ? findSet(p, s.set) : null; if (q) return setVerts(p, q); } const n = p.P.length / 3; if (s === 'all') return Array.from({ length: n }, (_, i) => i); if (typeof s === 'number') s = [s]; if (Array.isArray(s)) { if (s.some(i => !(i >= 0 && i < n))) fail('No such point'); return s.map(Number); } const S = limitVerts(p); let I = Array.from({ length: n }, (_, i) => i); if (s.within) I = I.filter(i => within(pt(S, i), s.within)); if (s.near) { const q = vec(s.near); I.sort((a, b) => V.dist(pt(S, a), q) - V.dist(pt(S, b), q)); I = I.slice(0, num(s.count, 1)); } if (!I.length) fail('No points match'); return I; }

/* ---------- remembered selections ---------- */
/* Saved ones live in part.sets with a name, recent ones in part.recent. Both hold {kind, ids} and follow edits. */
const findSet = (p, n) => { n = String(n).replace(/^@/, '').toLowerCase(); return (p.sets || []).find(s => s.name.toLowerCase() === n); };
const setFaces = (p, s) => s.kind === 'faces' ? s.ids : fail('"' + s.name + '" holds ' + (s.kind === 'verts' ? 'points' : 'edges') + ', not faces'), setEdges = (p, s) => s.kind === 'edges' ? s.ids : s.kind === 'faces' ? border(p.F, s.ids).map(([a, b]) => ek(a, b)) : fail('"' + s.name + '" holds points, not edges');
const setVerts = (p, s) => s.kind === 'verts' ? s.ids : s.kind === 'faces' ? vertsOf(p.F, s.ids) : [...new Set(s.ids.flatMap(k => [kA(k), kB(k)]))];
function carry(p0, p, redo) {
  const old = [...(p0.sets || []).map(s => [s, 0]), ...(p0.recent || []).map(s => [s, 1])]; if (!old.length) { delete p.from; return; }
  const from = p.from, res = new Map(), n0 = p0.F.length, line = old.filter(([s]) => s.kind !== 'faces'); delete p.from;
  for (const [s] of old) if (s.kind === 'faces') { const q = new Set(s.ids), ids = []; for (let i = 0; i < p.F.length; i++) { const f = from ? from[i] : i; if (f !== undefined && f < n0 && q.has(f)) ids.push(i); } res.set(s, ids); }
  // edges and points ride through the same edit as marks in place of sharpness, which every edit already carries along
  for (let g = 0; g < line.length; g += 18) { const b = line.slice(g, g + 18), C = new Map(); b.forEach(([s], j) => { for (const i of s.ids) { const k = s.kind === 'edges' ? i : ek(i, i); C.set(k, (C.get(k) || 0) | 1 << j); } }); C.forEach((m, k) => C.set(k, 4 + m / 2 ** 19)); let q; try { q = redo({ ...clone(p0), C, mark: p0.C }); } catch (e) { continue; }
    const got = b.map(() => []); q.C.forEach((v, k) => { const m = Math.round((v - Math.floor(v)) * 2 ** 19); if (m) b.forEach(([s], j) => { if (m & 1 << j && (kA(k) === kB(k)) === (s.kind === 'verts')) got[j].push(s.kind === 'verts' ? kA(k) : k); }); }); b.forEach(([s], j) => res.set(s, got[j])); }
  keepSets(p, old, res); growSolid(p, from, n0);
}
/* Parts of a hollow part that are meant to be solid, such as a cup's handle, are kept as a hidden selection. */
const SOLID = '#solid', solidSet = p => { const s = (p.sets || []).find(s => s.name === SOLID); return s && s.ids.length ? new Set(s.ids) : null; };
function addSolid(p, ids) { const s = solidSet(p) || new Set(); ids.forEach(i => s.add(i)); p.sets = (p.sets || []).filter(q => q.name !== SOLID).concat([{ name: SOLID, kind: 'faces', ids: [...s] }]); }
function growSolid(p, from, n0) { // new faces belong to the solid region when they mostly touch it
  const S = solidSet(p); if (!S) return; const fresh = new Set(); for (let i = 0; i < p.F.length; i++) { const f = from ? from[i] : i; if (f === undefined || f >= n0) fresh.add(i); } if (!fresh.size) return; const E = adj(p.F).E;
  for (const isl of islands(p.F, [...fresh])) { let a = 0, b = 0; for (const [x, y, f] of border(p.F, isl)) for (const g of E.get(ek(x, y))) if (g !== f) S.has(g) ? a++ : b++; if (a > b) addSolid(p, isl); }
}
/* What a cut or a joined part left behind gets a name, so a person or a model can point at it later. */
function autoArea(p, name, ids) { if (!ids.length) return; let n = name, i = 2; while (findSet(p, n)) n = name + ' ' + i++; p.sets = (p.sets || []).concat([{ name: n, kind: 'faces', ids, auto: true }]); }
/* Seams: how two shapes meet. Where the tool passes through as a clean tube the two are woven together and keep their own
   quads (graft.js); any other meeting is rebuilt on a grid, which knows crisp and soft seams. */
const SEAM = { crisp: 'crisp', sharp: 'crisp', none: 'crisp', soft: 'soft', smooth: 'soft', fillet: 'soft', round: 'soft', blend: 'soft', chamfer: 'chamfer', bevel: 'chamfer', groove: 'groove', panel: 'groove', gap: 'groove', bead: 'bead', weld: 'bead', step: 'step', collar: 'step' };
function seamOf(c, tools) {
  const w = num(c.blend, 0), seam = c.seam === undefined ? (w > 0 ? 'soft' : 'crisp') : SEAM[String(c.seam).toLowerCase()] || fail('Unknown seam "' + c.seam + '". Use crisp, soft, chamfer, groove, bead or step');
  return { seam, width: seam === 'crisp' ? 0 : w > 0 ? w : Math.min(...tools.map(t => bounds(limitVerts(t)).size.sort((a, b) => a - b)[1])) * .12 };
}
/* The grid cannot hold a part that is thinner than its cells, and could then leave out its end or all of it. So the result has to reach as far
   as the parts did. Otherwise a finer grid gets one try, and after that the real reason is told. */
const SLOW = 4e4; /* a join that takes longer than this is refused, because the page waits for it */
function whole(a, tools, o, grid, why) {
  if (o.mode !== 'join') return grid(); const box = p => bounds(limitVerts(p)), parts = [a, ...tools], B = parts.map(box), tool = Math.max(...B.slice(1).flatMap(b => b.size)), names = [...new Set(tools.map(t => t.name))].join('", "');
  const short = g => { const r = bounds(limitVerts({ P: g.P, F: g.F, C: g.C })); let m = 0; for (let d = 0; d < 3; d++) { m = Math.max(m, Math.max(...B.map(b => b.max[d])) - r.max[d], r.min[d] - Math.min(...B.map(b => b.min[d]))); } return m > .015 * tool ? m : 0; };
  /* a part about as thin as one cell of the finest grid can come out in lumps: its own surface, where it is clear of the rest, has to be there again */
  const S = Math.max(...[0, 1, 2].map(d => Math.max(...B.map(b => b.max[d])) - Math.min(...B.map(b => b.min[d])))), far = (A, p) => { try { return A.near(p).d; } catch (e) { return 1e9; } }, ragged = g => { const G = root.Graft && root.Graft._, D = root.Solid; if (!G || !D) return 0; const near = B.slice(1).map(b => Math.min(...b.size)).filter(t => t * 72 <= 1.5 * S && t > 1e-9); if (!near.length) return 0; const R = D.index(root.Boolean3.solid({ P: g.P, F: g.F, C: g.C }, 1), .5 * S / 72), th = Math.min(...near), W = (o.width || 0) * .5; let w = 0;
    parts.forEach((t, i) => { const own = i ? Math.min(...B[i].size) : th; if (own * 72 > 1.5 * S || own < 1e-9) return; const others = i ? [G.surface(a)] : tools.map(x => G.surface(x)), q = evaluate(t, 1).pos, n = q.length / 3, st = i ? Math.max(1, Math.floor(n / 500)) : Math.max(1, Math.floor(n / 4000)); let all = 0, off = 0; for (let v = 0; v < n; v += st) { const p = pt(q, v); const ds = others.map(A => A.inside(p) ? 0 : far(A, p)), m = Math.min(...ds); if (m < W + .15 * own) continue; all++; const r = R(p); if (!r || r.d > .3 * own) off++; } if (all > 5) w = Math.max(w, off / all * (i ? 1 : 6)); /* the body is large, so a torn edge on it is a small share */ }); return w; };
  const say = what => fail(`"${names}" is too thin to be joined here${what}. ${why ? 'A clean seam was not possible either: ' + why + '. ' : ''}${o.seam === 'soft' && o.width > .4 * Math.min(...B.slice(1).flatMap(b => b.size)) ? 'Make' : 'Try a soft seam with a larger blend, make'} it thicker, move its end further in, or keep it as a part of its own`);
  const inside = () => { const G = root.Graft, S = G && G._ ? G._.surface(a) : null; return !!S && tools.some(t => { const L = limitVerts(t); for (let i = 0; i < L.length / 3; i++) if (S.inside(pt(L, i))) return true; return false; }); };
  let g = null, lost = 0, rag = 0, err = null; const t0 = Date.now(); for (const d of [0, 72]) { if (d && (num(o.detail, 28) >= d || Date.now() - t0 > SLOW / 2)) break; try { g = grid(d); lost = short(g); if (!lost) { rag = ragged(g); if (rag < .15) return g; } err = null; } catch (e) { err = e; if (!/not touch the rest|small bits/.test(e.message) || !inside()) throw e; } }
  if (err) say(', because the grid that rebuilds the shape would lose it'); if (!lost) say(', because it would come out ragged'); say(`: ${+lost.toFixed(2)} of its length would be lost`);
}
function unite(a, tools, o) {
  const G = root.Graft, grid = (seam, detail) => root.Boolean3.combine(a, tools, { ...o, detail: detail || o.detail, blend: seam === 'crisp' ? 0 : o.width }); let g = null, why = null; if (G && !o.rebuild) try { g = G.graft(a, tools, o); } catch (e) { why = e.message; }
  if (g) return g; if (o.woven) fail(why || 'They do not meet cleanly'); g = whole(a, tools, o, d => grid(o.seam === 'soft' ? 'soft' : 'crisp', d), why); g.info = { ...g.info, faces: g.F.length, rebuilt: why || true, plain: o.seam !== 'soft' && o.seam !== 'crisp' }; return g;
}
function nameAreas(p, labs, tools, mode) { const by = new Map(); labs.forEach((l, i) => { const t = tools[Math.floor(l / 1e6) - 1], k = t && (t.of || t.id); if (t) by.has(k) ? by.get(k)[1].push(i) : by.set(k, [t.of ? t.name.replace(/ \d+$/, '') : t.name, [i]]); }); for (const [n, ids] of by.values()) autoArea(p, mode === 'cut' ? n + ' cut' : n, ids); }
function keepSets(p, old, res) { const l = w => old.filter(([s, r]) => r === w && res.has(s) && res.get(s).length).map(([s]) => ({ ...s, ids: res.get(s) })); p.sets = l(0); p.recent = l(1); }
function carryByPlace(p0, p) { // after a boolean the mesh is new, so match by position on the old surface
  const old = [...(p0.sets || []).map(s => [s, 0]), ...(p0.recent || []).map(s => [s, 1])].filter(([s]) => s.kind !== 'verts'); delete p.from; p.sets = []; p.recent = []; if (!old.length) return;
  let L = 0; while (L < 4 && p0.F.length * 4 ** L < 1200) L++; const { t, pos } = evaluate(p0, L), q = t.last.fv, n = q.length / 4, X = [], S = limitVerts(p); for (let i = 0; i < n; i++) { const f = Array.from(q.subarray(4 * i, 4 * i + 4)); X.push([mid(pos, f), faceN(pos, f), t.parent[i], V.dist(pt(pos, f[0]), pt(pos, f[2]))]); }
  const of = p.F.map(f => { const c = mid(S, f), m = faceN(S, f); let b = null, bd = 1e9; for (const x of X) { const d = V.dist(c, x[0]); if (d < bd && V.dot(m, x[1]) > .6) { bd = d; b = x; } } return b && bd < b[3] * .75 && Math.abs(V.dot(V.sub(c, b[0]), b[1])) < b[3] * .2 ? b[2] : -1; }), res = new Map();
  for (const [s] of old) if (s.kind === 'faces') { const w = new Set(s.ids); res.set(s, of.map((f, i) => w.has(f) ? i : -1).filter(i => i >= 0)); } else { const seg = s.ids.flatMap(k => { const ch = t.chains[t.base.map.get(k)] || []; return ch.slice(1).map((v, i) => [pt(pos, ch[i]), pt(pos, v)]); }), ids = []; for (const k of adj(p.F).E.keys()) { const a = pt(S, kA(k)), b = pt(S, kB(k)), l = V.dist(a, b), d = V.norm(V.sub(b, a)), c = V.lerp(a, b, .5); if (seg.some(([x, y]) => { const e = V.sub(y, x), m = V.len(e) || 1e-9, u = V.mul(e, 1 / m), h = Math.max(0, Math.min(m, V.dot(V.sub(c, x), u))); return Math.abs(V.dot(u, d)) > .9 && V.dist(c, V.add(x, V.mul(u, h))) < l * .2; })) ids.push(k); } res.set(s, ids); }
  keepSets(p, old, res); growSolid(p, of.map(f => f < 0 ? undefined : f), 1e9);
}

/* weaving knows which face every face came from, so materials keep their exact borders */
function exact(a, p, labs) { p.sets = (p.sets || []).filter(s => !s.mat).concat((a.sets || []).filter(s => s.mat && s.kind === 'faces').map(s => { const w = new Set(s.ids); return { ...s, ids: labs.map((l, i) => w.has(l) ? i : -1).filter(i => i >= 0) }; }).filter(s => s.ids.length)); }
/* faces that run all the way round (a hole, a tube) have no single direction: each corner then moves away from its own faces */
/* a patch that bends round the shape, such as a third of a cylinder: one common direction would shear its ends */
function bends(p, isl) { if (isl.length < 2) return null; const n = areaN(p.P, p.F, isl); let a = 0, w = 0; for (const f of isl) { const v = newellCage(p.P, p.F[f]), l = V.len(v); a += l; if (V.dot(v, n) < .8 * l) w += l; } return w > a * .3 ? wraps(p, isl, true) : null; }
function wraps(p, isl, any) { let s = [0, 0, 0], a = 0; const N = new Map(); for (const f of isl) { const q = p.F[f], n = faceN(p.P, q), w = V.len(V.cross(V.sub(pt(p.P, q[2]), pt(p.P, q[0])), V.sub(pt(p.P, q[q.length - 1]), pt(p.P, q[1])))) / 2; s = V.add(s, V.mul(n, w)); a += w; for (const v of q) { const l = N.get(v) || []; if (!l.some(m => V.dot(m, n) > .999)) l.push(n); N.set(v, l); } } if (!any && (isl.length < 3 || V.len(s) > a * .15)) return null; const r = new Map(); for (const [v, l] of N) { const m = V.norm(l.reduce((x, y) => V.add(x, y))), d = l.reduce((x, n) => x + V.dot(m, n), 0) / l.length; r.set(v, V.mul(m, 1 / Math.max(.5, d))); } return r; }

/* ---------- live copies ---------- */
/* part.repeat = {row:{count, step}, circle:{count, axis, center, angle}, mirror:{axis, at}}. The copies are not parts:
   they are worked out from the original each time, so one edit changes all of them. */
const AXI = a => ({ x: 0, y: 1, z: 2 })[typeof a === 'string' ? a.replace(/^[+-]/, '') : a];
const applyM = (M, p) => [0, 1, 2].map(i => M.m[3 * i] * p[0] + M.m[3 * i + 1] * p[1] + M.m[3 * i + 2] * p[2] + M.t[i]), linM = (M, p) => [0, 1, 2].map(i => M.m[3 * i] * p[0] + M.m[3 * i + 1] * p[1] + M.m[3 * i + 2] * p[2]);
const backM = (M, p) => { const q = V.sub(p, M.t); return [0, 1, 2].map(i => M.m[i] * q[0] + M.m[3 + i] * q[1] + M.m[6 + i] * q[2]); }, backLin = (M, q) => [0, 1, 2].map(i => M.m[i] * q[0] + M.m[3 + i] * q[1] + M.m[6 + i] * q[2]);
const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1], mulM = (A, B) => { const m = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m.push(A.m[3 * i] * B.m[j] + A.m[3 * i + 1] * B.m[3 + j] + A.m[3 * i + 2] * B.m[6 + j]); return { m, t: applyM(A, B.t), flip: A.flip !== B.flip }; };
const cpm = new WeakMap(); function copies(p) { // every copy but the original, as {m, t, flip}
  const q = p.repeat; if (!q) return []; let l = cpm.get(q); if (l) return l; l = [{ m: I3, t: [0, 0, 0], flip: false }];
  const row = () => { if (q.row) l = l.flatMap(M => Array.from({ length: q.row.count }, (_, i) => mulM({ m: I3, t: V.mul(q.row.step, i), flip: false }, M))); }; if (!q.rings) row(); /* a row turned round, or rings set in a row: the holes of a front and a rear wheel */
  if (q.circle) { const c = q.circle, u = [0, 0, 0]; u[AXI(c.axis)] = 1; const full = Math.abs(c.angle) > 359.9; l = l.flatMap(M => Array.from({ length: c.count }, (_, i) => { const a = c.angle * Math.PI / 180 * i / (full ? c.count : Math.max(1, c.count - 1)), R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(e => rot(e, u, a)), m = [0, 1, 2].flatMap(i => R.map(x => x[i])), T = { m, t: [0, 0, 0], flip: false }; T.t = V.sub(c.center, linM(T, c.center)); return mulM(T, M); })); }
  if (q.rings) row();
  if (q.mirror) { const a = AXI(q.mirror.axis), m = I3.slice(), t = [0, 0, 0]; m[4 * a] = -1; t[a] = 2 * q.mirror.at; l = l.concat(l.map(M => mulM({ m, t, flip: true }, M))); }
  l = l.slice(1); cpm.set(q, l); return l;
}
const cpd = new WeakMap(); function copyOf(p, M, i) { const h = cpd.get(M); if (h && h.p === p.P && h.f === p.F) return { ...p, id: p.id + '~' + i, name: p.name + ' ' + (i + 1), of: p.id, copy: i, P: h.P, F: h.F, repeat: null }; const P = new Array(p.P.length); for (let v = 0; v < P.length / 3; v++) put(P, v, applyM(M, pt(p.P, v))); const F = M.flip ? p.F.map(f => f.slice().reverse()) : p.F; cpd.set(M, { p: p.P, f: p.F, P, F }); /* the same arrays again, so that what is known about a copy stays known */ return { ...p, id: p.id + '~' + i, name: p.name + ' ' + (i + 1), of: p.id, copy: i, P, F, repeat: null }; }
const expand = doc => doc.parts.some(p => p.repeat) ? { ...doc, parts: doc.parts.flatMap(p => p.repeat ? [{ ...p, repeat: null }, ...copies(p).map((M, i) => copyOf(p, M, i + 1))] : [p]) } : doc;
function setRepeat(p, c) {
  const q = { ...(p.repeat || {}) }, has = k => c[k] !== undefined, axis = (a, d) => { a = a === undefined ? d : a; if (AXI(a) === undefined) fail('The axis is x, y or z'); return 'xyz'[AXI(a)]; }, n = (v, d) => { const k = Math.round(num(v, d)); if (k > 100) fail('At most 100 copies'); return k; };
  if (c.off) return null;
  if (has('row')) { const w = c.row; if (!w || n(w.count, 3) < 2) delete q.row; else { const step = vec(w.step, null) || fail('row needs "step": the distance between copies'); if (V.len(step) < 1e-5) fail('The step between copies cannot be zero'); q.row = { count: n(w.count, 3), step }; } }
  if (has('circle')) { const w = c.circle; if (!w || n(w.count, 6) < 2) delete q.circle; else q.circle = { count: n(w.count, 6), axis: axis(w.axis, 'y'), center: vec(w.center, [0, 0, 0]), angle: num(w.angle, 360) }; }
  if (has('mirror')) { const w = c.mirror; if (!w) delete q.mirror; else q.mirror = { axis: axis(typeof w === 'object' ? w.axis : w === true ? 'x' : w, 'x'), at: num(typeof w === 'object' ? w.at : 0, 0) }; }
  /* a step across the axis that is wider than the ring itself means the same ring again further on; the rows of a smaller step are turned round */
  if (!q.row || !q.circle) delete q.rings; else if (!p.P) { if (c.rings) q.rings = true; } else if (has('row') || has('circle') || c.first !== undefined) { delete q.rings; if (c.first !== undefined && !['row', 'circle'].includes(c.first)) fail('"first" is row or circle'); const k = AXI(q.circle.axis), flat = v => { const w = v.slice(); w[k] = 0; return V.len(w); }, b = bounds(p.P), wide = flat(q.row.step) > 2 * flat(V.sub(b.center, q.circle.center)); if (c.first ? c.first === 'circle' : wide) q.rings = true; }
  if (!q.row && !q.circle && !q.mirror) return null; if ((q.row ? q.row.count : 1) * (q.circle ? q.circle.count : 1) * (q.mirror ? 2 : 1) > 200) fail('That is more than 200 copies in all'); return q;
}

/* ---------- document ---------- */
const newDoc = () => ({ parts: [], sym: true, active: null, next: 1, unit: 100 });
const COLORS = { aluminium: '#c9ccd1', cadmium: '#e0402a', concrete: '#a8a49c', black: '#2b2c2f', white: '#f1efe9', blue: '#2f6fb3', yellow: '#e8b321', green: '#4f7d4b' };
const color = c => { if (!c) return COLORS.aluminium; if (COLORS[c]) return COLORS[c]; if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase(); fail('Color must be #rrggbb or one of ' + Object.keys(COLORS).join(', ')); };
/* wall: {thickness, side:'in'|'out', open: faces to leave out, bake} */
const SH = () => root.Solid || fail('Walls are not loaded');
function setWall(p, c, sym, ctx) {
  if (c.open !== undefined && c.open !== null) { const s = new Set(symFaces(p, pickFaces(p, c.open, ctx || {}), sym)); if (s.size >= p.F.length) fail('That would open every face'); keepFaces(p, i => !s.has(i)); compact(p); }
  if (c.thickness !== undefined) { const t = num(c.thickness, 0); if (t < 0) fail('Thickness must be above zero. Use side "out" to grow outward'); if (!t && p.shell) { const b = border(p.F, p.F.map((_, i) => i)).map(([a, b]) => [b, a]); if (b.length) { p.F = p.F.slice(); for (const l of chainLoops(b)) { lineage(p); const s = p.F.length; fillLoop(p, l); for (let i = s; i < p.F.length; i++) p.from.push(0); l.forEach((v, i) => { const k = ek(v, l[(i + 1) % l.length]); if (!p.C.has(k)) setC(p, k, INF); }); } orient(p); } } /* solid again: its openings are closed */ p.shell = t > 0 ? { t, out: c.side ? c.side === 'out' : !!(p.shell && p.shell.out) } : null; } else if (c.side && p.shell) p.shell = { ...p.shell, out: c.side === 'out' };
  if (c.bake && p.shell) { const s = SH().of(p); p.P = s.P; p.F = s.F; p.C = s.C; p.shell = null; } check(p); return p;
}
/* long thin tubes and rings: four sides and rows closer together, for the same round shape in even faces instead of slivers */
function slim(sh, c) {
  if (sh === 'torus' && c.segs === undefined && c.rows === undefined) { const s = vec(c.size, [1, .3, 1]), k = Math.min(s[0], s[2]) / (s[1] || 1); return k > 14 ? { rows: 4, segs: k > 40 ? 32 : 24 } : {}; }
  if (sh !== 'sweep' || c.segs !== undefined || !Array.isArray(c.points) || c.points.length < 2 || c.flat !== undefined && +c.flat < .6) return {};
  const P = c.points.map(q => vec(q)), n = P.length, R = P.map((_, i) => Array.isArray(c.radius) ? num(c.radius[Math.min(i, c.radius.length - 1)], .1) : num(c.radius, .1)), m = c.closed ? n : n - 1, len = Array.from({ length: m }, (_, i) => V.dist(P[i], P[(i + 1) % n])), all = len.reduce((a, b) => a + b, 0), r = R.reduce((a, b) => a + b, 0) / n; if (!(r > 0) || all / r < 30) return {};
  const at = i => c.closed ? P[(i + n) % n] : i < 0 ? V.sub(V.mul(P[0], 2), P[1]) : i >= n ? V.sub(V.mul(P[n - 1], 2), P[n - 2]) : P[i], step = Math.max(9 * r, all / 60), o = [], w = []; for (let i = 0; i < m; i++) { const [a, b, d, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)], k = Math.max(1, Math.round(len[i] / step)), A = Math.max(1e-9, V.dist(a, b)), B = Math.max(1e-9, len[i]), D = Math.max(1e-9, V.dist(d, e)), t0 = V.mul(V.add(V.mul(V.sub(b, a), B / A), V.mul(V.sub(d, b), A / B)), B / (A + B)), t1 = V.mul(V.add(V.mul(V.sub(d, b), D / B), V.mul(V.sub(e, d), B / D)), B / (B + D)); for (let j = 0; j < k; j++) { const t = j / k, u = t * t, v = u * t; o.push(j ? [0, 1, 2].map(z => (2 * v - 3 * u + 1) * b[z] + (v - 2 * u + t) * t0[z] + (3 * u - 2 * v) * d[z] + (v - u) * t1[z]) : b); w.push(R[i] + (R[(i + 1) % n] - R[i]) * t); } } if (!c.closed) { o.push(P[n - 1]); w.push(R[n - 1]); } return { points: o, radius: w, segs: 4 };
}
const GM = () => root.Game || fail('Materials are not loaded');
const PARTOPS = new Set(['material', 'uv', 'repeat', 'duplicate', 'mirror', 'remove', 'color', 'rename', 'place', 'shell']);
function findPart(doc, r) { if (r === undefined || r === null) r = doc.active; const p = doc.parts.find(p => p.id === r) || doc.parts.find(p => p.name === r) || doc.parts.find(p => p.name.toLowerCase() === String(r).toLowerCase()), j = !p && doc.design && doc.design.jobs.find(j => j.name.toLowerCase() === String(r).toLowerCase() && j.parts.length); if (j && j.parts.length === 1) return doc.parts.find(p => p.id === j.parts[0]); if (j) fail(`"${j.name}" is a job done by several parts: ${j.parts.map(i => doc.parts.find(p => p.id === i).name).join(', ')}. Name one of them, or list them in "parts"`); if (!p) fail(doc.parts.length ? 'No part called "' + r + '". Parts: ' + doc.parts.map(p => p.name).join(', ') : 'There are no parts yet. Add one first.'); return p; }
function uname(doc, n) { n = String(n).slice(0, 40); let m = n, i = 2; while (doc.parts.some(p => p.name === m)) m = n + ' ' + i++; return m; }
/* Runs one command. Returns a new document; the old one is untouched, so undo keeps references. */
function apply(doc, c) { // fixed dimensions hold through every command
  if (c && c.op === 'style') return (root.Style || fail('Styles are not loaded')).command(doc, c);
  if (c && c.op === 'move' && c.part !== undefined && c.by !== undefined && !Object.keys(c).some(k => !/^(op|part|by|why|name)$/.test(k)) && !(doc.last && doc.last.id === findPart(doc, c.part).id)) c = { op: 'place', part: c.part, move: c.by }; /* no faces named and none in hand: the whole part is meant */
  if (root.Body && (c.op === 'place' || c.op === 'remove' || c.op === 'duplicate')) c = root.Body.together(doc, c); const r = applyOne(doc, c); if (root.Prints && r.doc.parts.some(p => p.sets && p.sets.some(s => s.print && s.print.spots))) r.doc = { ...r.doc, parts: r.doc.parts.map(p => { const o = doc.parts.find(q => q.id === p.id) || (c.op === 'mirror' || c.op === 'duplicate') && doc.parts.find(q => q.F.length === p.F.length && q.P.length === p.P.length && p.name.startsWith(q.name)); return o ? root.Prints.follow(o, p) : p; }) }; // sprayed places go with their part
  const h = hold(doc, r, c); return h.doc.palette && root.Palette ? root.Palette.after(h) : h;
}
function hold(doc, r, c) { // parts that live on another part follow it first; what sizes or recipes then change, they follow again
  const live = r.doc.parts.some(p => p.on || p.trims), then = (on, F) => { if (!on) return; const q = F().after(doc, r, c); r = live && q.doc !== r.doc ? JO().after(r.doc, q, c) : q; }; if (root.Fender && r.doc.parts.some(p => p.fan)) r = root.Fender.after(doc, r, c); if (root.Panels && r.doc.parts.some(p => p.skin || p.sit)) r = root.Panels.after(doc, r, c); if (root.Face && r.doc.parts.some(p => p.face)) r = root.Face.after(doc, r); if (root.Body && r.doc.parts.some(p => p.figure)) r = root.Body.after(doc, r); if (live) r = JO().after(doc, r, c); then(r.doc.dims && r.doc.dims.length, DI); then(r.doc.recipes && r.doc.recipes.length, RC); if (r.doc.design || c.job !== undefined && root.Design) r = DE().after(doc, r, c); return r.doc.rig && root.Rig ? root.Rig.after(doc, r, c.alone === true) : r;
}
const RG = () => root.Rig || fail('Bones are not loaded');
const ME = () => root.Mech || fail('Mechanisms are not loaded');
const JO = () => root.Joins || fail('Living joins are not loaded');
const DE = () => root.Design || fail('Design by function is not loaded');
const RC = () => root.Recipes || fail('Recipes are not loaded');
const DI = () => root.Dims || fail('Dimensions are not loaded');
function applyOne(doc, c) {
  if (!c || typeof c !== 'object' || !c.op) fail('A command needs an "op"');
  const d = { ...doc, parts: doc.parts.slice() }, set = p => { d.parts[d.parts.findIndex(q => q.id === p.id)] = p; d.active = p.id; };
  if (c.op === 'new') { return { doc: { ...newDoc(), sym: doc.sym, unit: doc.unit || 100 }, sel: {} }; }
  if (c.op === 'symmetry') { d.sym = c.on !== false; return { doc: d, sel: {} }; }
  if (c.op === 'unit') { const v = num(c.mm); if (!(v > 0)) fail('unit needs "mm", the real length of one unit'); d.unit = v; return { doc: d, sel: {} }; }
  if (c.op === 'budget') { const n = c.triangles === null || c.off ? 0 : num(c.triangles); if (!(n >= 0)) fail('budget needs "triangles"'); d.budget = Math.round(n) || null; return { doc: d, sel: {} }; }
  if (c.op === 'rig') return RG().command(doc, c);
  if (c.op === 'clip') return RG().clip(doc, c); if (c.op === 'hold') return RG().hold(doc, c);
  if (c.op === 'mechanism') return ME().command(doc, c);
  if (c.op === 'joint') return ME().joint(doc, c);
  if (c.op === 'recipe') return RC().command(doc, c);
  if (c.op === 'design') return DE().command(doc, c);
  if (c.op === 'swap') return DE().swap(doc, c);
  if (c.op === 'dimension') return DI().command(doc, c);
  if (c.op === 'attach') return JO().attach(doc, c);
  if (c.op === 'handle') return JO().handle(doc, c);
  if (c.op === 'trim') return JO().trim(doc, c);
  if (c.op === 'decal') return (root.Decals || fail('Decals are not loaded')).command(doc, c);
  if (c.op === 'lines') return (root.Lines || fail('Lines are not loaded')).command(doc, c);
  if (c.op === 'line') return (root.Crease || fail('Lines are not loaded')).command(doc, c);
  if (c.op === 'pins') return (root.Pins || fail('Marks in pictures are not loaded')).command(doc, c);
  if (c.op === 'tuck') return (root.Tuck || fail('Tucking is not loaded')).command(doc, c);
  if (c.op === 'trace') return (root.Trace || fail('Pulling onto a picture is not loaded')).command(doc, c);
  if (c.op === 'lighten') return (root.Light || fail('Lightening is not loaded')).command(doc, c);
  if (c.op === 'fit') return (root.Fit || fail('Fitting is not loaded')).command(doc, c);
  if (c.op === 'fender' || c.op === 'add' && c.shape === 'fender') return (root.Fender || fail('Fenders are not loaded')).command(doc, c);
  if (c.op === 'lames' || c.op === 'add' && c.shape === 'lames') return (root.Lames || fail('Layered plates are not loaded')).command(doc, c);
  if (c.op === 'body' || c.op === 'add' && ['body', 'person', 'human', 'figure'].includes(c.shape)) { const h = root.Body || fail('The ready-made body is not loaded'); return c.op === 'body' ? h.command(doc, c) : h.add(doc, c); }
  if (c.op === 'face' || c.op === 'add' && c.shape === 'head') { const h = root.Face || fail('The ready-made head is not loaded'); return c.op === 'face' ? h.command(doc, c) : h.add(doc, c); }
  if (c.op === 'print') return (root.Prints || fail('Prints are not loaded')).command(doc, c);
  if (c.op === 'airbrush') return (root.Prints || fail('Prints are not loaded')).airbrush(doc, c);
  if (c.op === 'panels') return (root.Panels || fail('Panels are not loaded')).command(doc, c);
  if (c.op === 'recess') return (root.Recess || fail('Recesses are not loaded')).command(doc, c);
  if (c.op === 'lowpoly') return (root.Lowpoly || fail('Low-poly shading is not loaded')).command(doc, c);
  if (c.op === 'palette') return (root.Palette || fail('Palettes are not loaded')).command(doc, c);
  if (c.op === 'recolor') return GM().recolor(doc, c);
  if (c.op === 'weather') return GM().weather(doc, c);
  if (c.op === 'look') return GM().lookCmd(doc, c);
  if (c.op === 'shading') return GM().shadingCmd(doc, c);
  if (c.op === 'select') { const p = findPart(doc, c.part); d.active = p.id; const ctx = lastOf(doc, p); return { doc: d, sel: { part: p.id, faces: c.faces !== undefined ? pickFaces(p, c.faces, ctx) : [], edges: c.edges !== undefined ? pickEdges(p, c.edges, ctx) : [] } }; }
  if (c.op === 'add') {
    const sh = ({ pipe: 'tube_ring', ring: 'tube_ring', plane: 'sheet', tube: 'sweep', cone: 'cylinder' })[c.shape] || c.shape; const laid = sh === 'plate' || sh === 'hair' || sh === 'stitches', drawn = sh === 'lines'; if (!laid && !drawn && !Object.prototype.hasOwnProperty.call(SHAPES, sh)) fail('Unknown shape "' + c.shape + '". Use box, sphere, cylinder, cone, pipe, torus, sheet, sweep, loft, lathe, slab, plate, lines, head, hair or stitches.');
    const g = sh === 'plate' ? (root.Decals || fail('Decals are not loaded')).plate(doc, c.on === undefined ? fail('A plate needs "on": the part it lies on, and "at": where') : c) : laid ? (root.Decals || fail('Decals are not loaded'))[sh](doc, c) : drawn ? (root.Lines || fail('Lines are not loaded')).shape(c) : SHAPES[sh]({ ...c, ...slim(sh, c), ...(c.shape === 'cone' && c.top === undefined ? { top: .15 } : {}), open: c.open === true }), ax = sh === 'loft' || sh === 'sweep' ? null : c.axis; /* their own points say which way they run */ let P = g.P;
    if (ax === 'x' || ax === 'z') for (let i = 0; i < P.length / 3; i++) { const [x, y, z] = pt(P, i); put(P, i, ax === 'x' ? [y, -x, z] : [x, -z, y]); }
    const r = laid ? null : vec(c.rotate, null); if (r) for (let i = 0; i < P.length / 3; i++) put(P, i, eul(pt(P, i), r));
    const o = laid ? [0, 0, 0] : vec(c.at, [0, 0, 0]); for (let i = 0; i < P.length; i++) P[i] += o[i % 3];
    const p = { id: 'p' + d.next, name: uname(doc, c.name || c.shape), color: g.tone && g.tone.base || color(c.color), P: Array.from(P), F: g.F, C: g.C }; check(p); if (g.band && g.band.some(Boolean)) { const by = new Map(), B = g.tone ? g.tone.bands : c.bands || {}, m = GM(); if (g.tone) p.mat = m.material({ finish: c.finish || 'plastic', rough: c.rough === undefined ? .5 : c.rough }); g.band.forEach((b, i) => { if (b) by.has(b) ? by.get(b).push(i) : by.set(b, [i]); }); for (const [b, ids] of by) { const q = B[b] || fail(`The profile uses "${b}". Describe it in "bands", for example {"${b}":{"finish":"metal","color":"#c9a24a"}}`), t = m.material({ finish: q.finish, rough: q.rough, metal: q.metal, detail: m.detail(q) }); const had = new Set(p.sets || []); m.setMat(p, ids, { ...t, color: q.color === undefined ? p.color : color(q.color) }); p.sets = p.sets.map(s => s.mat && !had.has(s) && !s.band ? { ...s, band: String(b).slice(0, 40) } : s); } } if (sh === 'hair' || sh === 'stitches') p.sets = (p.sets || []).concat([{ name: '#strands', kind: 'faces', ids: p.F.map((_, i) => i) }]); if (sh === 'slab' && c.plate && c.thickness === undefined) p.shell = { t: num(c.depth, .3), out: false }; if (c.thickness !== undefined || c.open !== undefined && typeof c.open !== 'boolean') setWall(p, { thickness: c.thickness, side: c.side, open: typeof c.open === 'boolean' ? undefined : c.open }, false); if (!laid && !p.mat && typeof c.finish === 'string' && root.Game) { const m = GM(), age = Object.fromEntries(['relief', 'wear', 'dirt', 'rust', 'scratches', 'patina', 'stains', 'fade', 'coat', 'clear', 'light'].filter(k => c[k] !== undefined).map(k => [k, c[k]])); p.mat = m.material({ finish: c.finish, rough: c.rough, metal: c.metal, detail: m.detail(age) }); } if (drawn) for (const a of g.areas) { if (a.look.color !== undefined || a.look.finish) { const m = GM(); m.setMat(p, a.ids, { ...m.material({ finish: a.look.finish || 'plastic', rough: a.look.rough }), color: a.look.color === undefined ? p.color : color(a.look.color) }); } p.sets = (p.sets || []).concat([{ name: a.name, kind: 'faces', ids: a.ids }]); } if (drawn && !r && !(ax === 'x' || ax === 'z')) p.drawn = root.Lines.remember(c, o); d.next++; d.parts.push(p); d.active = p.id; d.last = null; return { doc: d, sel: { part: p.id }, ...(drawn ? { info: { note: `Proportions of "${p.name}": ${root.Lines.proportions(c)}` } } : {}) };
  }
  if (c.op === 'combine') {
    const B = root.Boolean3 || fail('Booleans are not loaded'), a = findPart(doc, c.part), names = c.with === undefined ? fail('combine needs "with": the other part') : [].concat(c.with), tools = names.map(n => findPart(doc, n)); if (!tools.length || tools.some(t => t.id === a.id)) fail('Pick two different parts'); const used = new Set(tools.map(t => t.id)); tools.splice(0, tools.length, ...expand({ parts: tools }).parts);
    const even = q => { const M = mirrorMap(q.P); for (let i = 0; i < q.P.length / 3; i++) if (M(i) < 0) return false; return true; }, sa = (c.mirror === undefined ? doc.sym : !!c.mirror) && even(a), all = tools.map(t => SH().of(t)), sa_ = all.slice(); let sym = sa; const amid = t => { const b = bounds(t.P); return Math.abs(b.min[0] + b.max[0]) < .1 * b.size[0]; }; if (sa && c.mirror === undefined && sa_.some(t => amid(t) && !even(t))) sym = false; if (sym) for (const t of sa_) if (!even(t)) { const m = clone(t); for (let i = 0; i < m.P.length; i += 3) m.P[i] = -m.P[i]; m.F = m.F.map(f => f.slice().reverse()); m.twin = sa_.indexOf(t); all.push(m); }
    const opt = { mode: c.mode || 'join', ...seamOf(c, tools), detail: num(c.detail, 28), sharp: num(c.sharp, 10), sym, rebuild: c.rebuild === true, woven: !!c.woven, quick: c.woven === 'quick' }; let live = null, why = null;
    if (a.shell) { // work on the outside only and let the wall follow, so it stays live and even
      for (const soft of c.woven ? [false] : [false, true]) if (!live) try { const lid = t => ({ ...t, lid: true }), T = opt.mode === 'cut' ? all : tools.map(t => t.shell ? lid(t) : t).concat(all.slice(tools.length)), g = unite(lid(a), T, { ...opt, soft, ...(opt.mode === 'cut' ? { seam: 'crisp', width: 0 } : {}) }), p = { ...a, P: g.P, F: [], C: g.C }; g.F.forEach((f, i) => { const l = g.labs[i]; if (!B.isLid(l) && !(opt.mode === 'cut' && B.isTool(l))) p.F.push(f); }); if (!p.F.length) fail('Nothing would be left of the part'); compact(p); const E = adj(p.F).E; for (const k of [...p.C.keys()]) if (E.get(k).length === 1) p.C.delete(k); check(p); carryByPlace(a, p); p.labs = g.F.map((_, i) => g.labs[i]).filter(l => !B.isLid(l) && !(opt.mode === 'cut' && B.isTool(l))); if (c.woven) addSolid(p, p.labs.map((l, i) => l >= 1e6 && !(tools[Math.floor(l / 1e6) - 1] || {}).shell ? i : -1).filter(i => i >= 0)); if (typeof c.calm === 'function') p.P = c.calm(p, p.labs); const x = SH().inspect(typeof c.skin === 'function' ? c.skin(p) : p); if (!x.ok) fail(x.folded ? 'The wall is too thick for the new shape. Make it thinner' : 'The wall would run through itself in a tight spot. Make it thinner, or raise Detail'); if (c.woven) exact(a, p, p.labs); live = { labs: p.labs, P: p.P, F: p.F, C: p.C, shell: a.shell, sets: p.sets, recent: p.recent, info: { ...g.info, pieces: x.pieces, volume: x.volume, cavity: 0, live: true } }; } catch (e) { if (/come out ragged/.test(e.message)) throw e; why = why || e; }
    }
    if (why && !live && c.woven) throw why; if (why && !live && Math.max(...bounds(a.P).size) / a.shell.t > 30) throw why;
    const g = live || unite(SH().of(a), all, opt), p = { ...a, shell: g.shell || null, P: g.P, F: g.F, C: g.C }; if (live) { p.sets = live.sets; p.recent = live.recent; } else { carryByPlace(a, p); p.sets = p.sets.filter(s => s.name !== SOLID); if (c.woven && !a.shell) exact(a, p, g.labs); } if (g.labs && g.labs.length === p.F.length) { nameAreas(p, g.labs, tools, opt.mode); if (opt.mode === 'join' && root.Game && c.looks !== false) for (const t of tools) { if (t.color === a.color && JSON.stringify(t.mat || null) === JSON.stringify(a.mat || null)) continue; const k = tools.indexOf(t) + 1, own = []; g.labs.forEach((l, i) => { const q = all[Math.floor(l / 1e6) - 1]; if (q === all[k - 1] || q && q.twin === k - 1) own.push(i); }); if (own.length && own.length < p.F.length) root.Game.setMat(p, own, { ...(t.mat || { finish: 'plain' }), color: t.color }); } } set(p); if (!c.keep) { d.parts = d.parts.filter(q => !used.has(q.id)); } d.last = null; return { doc: d, sel: { part: p.id }, info: g.info ? { ...g.info, ...(c.woven ? { labs: g.labs } : {}), uneven: sa && !!g.info.woven && !even(p) } : g.info };
  }
  if (c.parts === 'all') c = { ...c, parts: doc.parts.map(p => p.id) };
  if (c.parts && ['place', 'remove', 'color', 'material', 'duplicate', 'mirror', 'uv'].includes(c.op)) { // several whole parts as one
    const ps = [...new Set([].concat(c.parts).map(r => findPart(doc, r).id))].map(id => doc.parts.find(p => p.id === id)); if (!ps.length) fail('No parts given'); let about = c.about; if (c.op === 'place' && !about) { const bs = ps.map(p => bounds(limitVerts(p))); about = [0, 1, 2].map(i => (Math.min(...bs.map(b => b.min[i])) + Math.max(...bs.map(b => b.max[i]))) / 2); } if (c.at !== undefined) fail('With several parts use "move", not "at"');
    let w = doc; const ids = []; for (const p of ps) { const r = applyOne(w, { ...c, parts: undefined, part: p.id, about, name: undefined }); w = r.doc; if (r.sel.part) ids.push(r.sel.part); } return { doc: w, sel: { part: ids[0], parts: ids } };
  }
  if (c.op === 'bridge' && c.to) { // between two parts: they become one part first
    const a = findPart(doc, c.part), b = findPart(doc, c.to.part); if (a.id === b.id) return applyOne(doc, { ...c, to: undefined, faces: [...pickFaces(a, c.faces, lastOf(doc, a)), ...pickFaces(a, c.to.faces, {})] });
    const fa = pickFaces(a, c.faces, lastOf(doc, a)), fb = pickFaces(b, c.to.faces, lastOf(doc, b)), n = a.P.length / 3, m = a.F.length, all = [...a.F.map((_, i) => i)], more = [...b.F.map((_, i) => m + i)];
    const p = { ...a, P: Array.from(a.P).concat(Array.from(b.P)), F: a.F.concat(b.F.map(f => f.map(v => v + n))), C: new Map(a.C), sets: (a.sets || []).slice(), recent: a.recent, shell: a.shell || b.shell }; b.C.forEach((s, k) => p.C.set(ek(kA(k) + n, kB(k) + n), s));
    for (const s of b.sets || []) { const q = s.kind === 'faces' ? s.ids.map(i => i + m) : s.kind === 'verts' ? s.ids.map(i => i + n) : s.ids.map(k => ek(kA(k) + n, kB(k) + n)); if (s.name === SOLID) addSolid(p, q); else p.sets.push({ ...s, name: s.name[0] === '#' ? s.name + '_' + b.id : findSet(a, s.name) ? b.name + ' ' + s.name : s.name, ids: q }); }
    if (a.shell && !b.shell) addSolid(p, more); if (b.shell && !a.shell) addSolid(p, all);
    d.parts = d.parts.filter(q => q.id !== b.id); d.parts[d.parts.findIndex(q => q.id === a.id)] = p; d.last = null; return applyOne(d, { ...c, to: undefined, part: a.id, faces: [...fa, ...fb.map(i => i + m)] });
  }
  if (c.op === 'save_selection' || c.op === 'forget_selection') {
    const n = String(c.name || '').replace(/^@/, '').trim().replace(/^#+/, '').slice(0, 40); if (!n) fail('Give the selection a name'); if (c.op === 'save_selection' && /^([+-]?[xyz]|all|last|sharp|open)$/i.test(n)) fail('"' + n + '" already has a meaning. Pick another name'); const same = s => s.name.toLowerCase() === n.toLowerCase();
    if (c.parts || c.op === 'forget_selection' && (doc.groups || []).some(same) && !c.part) { d.groups = (doc.groups || []).filter(s => !same(s)); if (c.op === 'save_selection') d.groups.push({ name: n, parts: [...new Set([].concat(c.parts).map(r => findPart(doc, r).id))] }); return { doc: d, sel: c.parts ? { part: d.groups[d.groups.length - 1].parts[0], parts: d.groups[d.groups.length - 1].parts, whole: true } : {} }; }
    const p0 = findPart(doc, c.part), p = { ...p0, sets: (p0.sets || []).filter(s => !same(s)) }, x = lastOf(doc, p0); let sel = {};
    if (c.op === 'save_selection') { const e = c.edges !== undefined, v = c.verts !== undefined, ids = v ? pickVerts(p0, c.verts) : e ? pickEdges(p0, c.edges, x) : pickFaces(p0, c.faces, x), kind = v ? 'verts' : e ? 'edges' : 'faces'; p.sets.push({ name: n, kind, ids: ids.slice() }); sel = { [kind]: ids }; } else if (p.sets.length === (p0.sets || []).length) fail('No saved selection called "' + n + '"' + known(p0));
    set(p); return { doc: d, sel: { part: p.id, ...sel } };
  }
  if (c.op === 'uv' && c.part === undefined && !c.parts && c.share !== undefined) { if (c.share === false) d.share = false; else delete d.share; return { doc: d, sel: {} }; }
  const p0 = findPart(doc, c.part);
  if (PARTOPS.has(c.op)) {
    const p = c.op === 'material' || c.op === 'color' || c.op === 'rename' ? { ...p0 } : clone(p0); /* a look leaves the shape as it is, so what was worked out for the shape stays known */
    if (c.op === 'remove') { d.parts = d.parts.filter(q => q.id !== p.id); d.active = d.parts.length ? d.parts[d.parts.length - 1].id : null; return { doc: d, sel: {} }; }
    if (c.op === 'shell') { setWall(p, c, doc.sym, lastOf(doc, p0)); if (c.bake) carryByPlace(p0, p); else if (p.F !== p0.F && c.open !== undefined) carry(p0, p, q => setWall(q, { open: c.open }, doc.sym, lastOf(doc, p0))); set(p); d.last = null; return { doc: d, sel: { part: p.id } }; }
    if (c.op === 'repeat') {
      if (c.row === undefined && c.circle === undefined && c.mirror === undefined && !c.off && !c.bake) fail('repeat needs "row", "circle", "mirror", "off" or "bake"');
      if (!c.bake) { p.repeat = setRepeat(p, c); set(p); return { doc: d, sel: { part: p.id } }; }
      const all = copies(p); if (!all.length) fail(p.name + ' has no copies'); p.repeat = null; set(p); const ids = [p.id]; for (let i = 0; i < all.length; i++) { const q = copyOf(p, all[i], i + 1); delete q.of; delete q.copy; q.id = 'p' + d.next++; q.name = uname(d, p.name); d.parts.push(q); ids.push(q.id); } d.active = p.id; return { doc: d, sel: { part: p.id, parts: ids, whole: true } };
    }
    if (c.op === 'material') { let kin = null, gone = 0; const G = GM(), fs = c.faces === undefined || c.faces === 'all' ? null : symFaces(p, pickFaces(p, c.faces, lastOf(doc, p0)), doc.sym), col = c.color === undefined ? undefined : color(c.color); if (c.finish === undefined && col === undefined && c.rough === undefined && c.metal === undefined && !G.says(c)) fail('material needs "finish", "color", "rough", "metal", "relief", "wear", "dirt", "coat", "clear" or "light"'); const CLEAN = ['glass', 'crystal', 'liquid', 'tissue', 'skin', 'glow'], AGED = ['wear', 'dirt', 'rust', 'stains', 'fade', 'scratches', 'patina', 'rim', 'inset'], same = o => c.finish === undefined || c.finish === o.finish, /* a finish given again changes only what is named with it; another finish keeps the age of the part, but not the old relief */ kept = o => same(o) ? o.detail : CLEAN.includes(c.finish) || !o.detail ? null : Object.fromEntries(Object.entries(o.detail).filter(([k]) => AGED.includes(k))); const one = (o, fc) => G.material({ finish: c.finish === undefined ? o.finish : c.finish, rough: c.rough === undefined && same(o) ? o.rough : c.rough, metal: c.metal === undefined && same(o) ? o.metal : c.metal, detail: G.detail(c, kept(o)) }, fc); if (!fs && c.finish === undefined && col === undefined && c.rough === undefined && c.metal === undefined) { p.mat = one(p.mat || {}); p.sets = (p.sets || []).map(s => s.mat ? { ...s, mat: one(s.mat, s.mat.color) } : s); } else if (!fs) { const pa = (p.sets || []).filter(s => s.mat && !s.band), at = new Set(pa.flatMap(s => s.ids)); if (at.size && at.size < p.F.length) gone = at.size; const l = c.faces === undefined ? (p.sets || []).filter(s => s.mat && s.band) : []; G.setMat(p, null, one(p.mat || {}, col)); if (l.length) { p.sets = p.sets.concat(l); kin = l.map(s => s.band); } } else { const l = [...G.matSets(p), null], by = new Map(); for (const f of fs) { const s = l.find(s => !s || s.ids.includes(f)), k = s ? s.name : ''; by.has(k) ? by.get(k)[1].push(f) : by.set(k, [s, [f]]); } for (const [s, ids] of by.values()) G.setMat(p, ids, one(s ? s.mat : p.mat || {}, col || (s ? s.mat.color : p.color))); } set(p); return { doc: d, sel: { part: p.id, faces: fs || undefined, whole: !fs }, ...(gone && !kin ? { info: { note: `This paint covers the whole of "${p.name}", also ${gone > 1 ? gone + " faces that had their own. Paint those again after it if they" : "a face that had its own. Paint it again after it if it"} should stay different` } } : {}), ...(kin ? { info: { note: `The bands ${kin.map(b => `"${b}"`).join(', ')} of its profile keep their own look. "faces":"all" covers them too` } } : {}) }; }
    if (c.op === 'uv') { if (c.sharp !== undefined || c.share !== undefined) { if (c.sharp !== undefined) { const v = num(c.sharp); if (!(v >= .25 && v <= 4)) fail('sharp is from 0.25 to 4, 1 is normal'); if (v === 1) delete p.sharp; else p.sharp = v; } if (c.share !== undefined) { if (c.share === false) p.unshared = true; else delete p.unshared; } set(p); if (c.seams === undefined && !c.remove && !c.clear) return { doc: d, sel: { part: p.id, whole: true } }; } const G = GM(), how = c.clear ? 'clear' : c.remove ? 'remove' : 'add', E = how === 'clear' ? [] : symEdges(p, pickEdges(p, c.remove || c.seams, lastOf(doc, p0)), doc.sym); G.setSeams(p, E, how); set(p); return { doc: d, sel: { part: p.id, edges: E } }; }
    if (c.op === 'color') { p.color = color(c.color); set(p); return { doc: d, sel: { part: p.id } }; }
    if (c.op === 'rename') { p.name = uname({ parts: doc.parts.filter(q => q.id !== p.id) }, c.name || fail('rename needs a name')); set(p); return { doc: d, sel: { part: p.id } }; }
    if (c.op === 'place') { const b = bounds(limitVerts(p0)), o = vec(c.about, b.center), s = vec(c.scale, [1, 1, 1]), r = vec(c.rotate, null), m = vec(c.move, [0, 0, 0]), to = vec(c.at, null); for (let i = 0; i < p.P.length / 3; i++) { let q = V.sub(pt(p.P, i), o); q = [q[0] * s[0], q[1] * s[1], q[2] * s[2]]; if (r) q = eul(q, r); put(p.P, i, V.add(V.add(q, to || o), m)); } if (s[0] * s[1] * s[2] < 0) p.F = p.F.map(f => f.slice().reverse()); if (p.drawn) { if (r || s.some(x => x !== 1)) delete p.drawn; else p.drawn = { ...p.drawn, at: V.add(V.sub(V.add(p.drawn.at, to || o), o), m) }; } check(p); set(r && root.Prints ? root.Prints.turned(p, a => eul(a, r)) : p); return { doc: d, sel: { part: p.id } }; }
    p.id = 'p' + d.next++; const sfx = c.op === 'mirror' ? ' mirrored' : ' copy'; p.name = uname(doc, c.name || p0.name + sfx);
    if (c.op === 'mirror') { const a = { x: 0, y: 1, z: 2 }[c.axis || 'x']; if (a === undefined) fail('mirror axis is x, y or z'); for (let i = a; i < p.P.length; i += 3) p.P[i] = -p.P[i]; p.F = p.F.map(f => f.slice().reverse()); if (p.repeat) { const q = p.repeat = { ...p.repeat }, f = v => v.map((x, i) => i === a ? -x : x); if (q.row) q.row = { ...q.row, step: f(q.row.step) }; if (q.circle) q.circle = { ...q.circle, center: f(q.circle.center), angle: AXI(q.circle.axis) === a ? q.circle.angle : -q.circle.angle }; if (q.mirror && AXI(q.mirror.axis) === a) q.mirror = { ...q.mirror, at: -q.mirror.at }; } }
    const m = vec(c.move, [0, 0, 0]); for (let i = 0; i < p.P.length; i++) p.P[i] += m[i % 3]; if (p.drawn) { if (c.op === 'mirror' && ((c.axis || 'x') !== 'x' || p.drawn.at[0])) delete p.drawn; else p.drawn = { ...p.drawn, at: V.add(p.drawn.at, m) }; } d.parts.push(p); d.active = p.id; return { doc: d, sel: { part: p.id } };
  }
  if (!Object.prototype.hasOwnProperty.call(OPS, c.op)) fail('Unknown op "' + c.op + '"');
  const ctx = lastOf(doc, p0), sel0 = {}; let r; const redo = (p, c) => { const W = c.verts !== undefined || c.edges !== undefined || c.faces !== undefined; if (NOTOPO.has(c.op)) { p.F = p0.F; if (c.op !== 'sharpen') p.C = p0.C; }
  const fc = () => pickFaces(p0, c.faces, ctx), ed = () => pickEdges(p0, c.edges, ctx);
  const x = { doc, sym: doc.sym, faces: () => sel0.faces = fc(), edges: () => sel0.edges = ed(), maybeFaces: () => c.faces !== undefined || (!W && ctx.lastFaces) ? sel0.faces = fc() : [],
    verts() { if (c.verts !== undefined) return pickVerts(p0, c.verts); if (c.edges !== undefined) { const s = new Set(); for (const k of this.edges()) { s.add(kA(k)); s.add(kB(k)); } return [...s]; } return vertsOf(p0.F, this.faces()); },
    edgesOrBorder() { return c.edges !== undefined || c.faces === undefined ? this.edges() : border(p0.F, this.faces()).map(([a, b]) => ek(a, b)); }, first: f => sel0.faces || f, keep: () => ({ faces: sel0.faces, edges: sel0.edges, verts: Array.isArray(c.verts) ? c.verts : undefined }) };
  r = OPS[c.op](p, c, x) || {}; return p; }, p = redo(clone(p0), c), done = r; r = done; if (!NOTOPO.has(c.op)) check(p); else for (const v of p.P) if (!isFinite(v)) fail('That produced an invalid position');
  const add = p.addSolid, area = p.newArea; delete p.addSolid; delete p.newArea; const fr = p.from; if (!NOTOPO.has(c.op)) { carry(p0, p, q => redo(q, { ...c, sharp: undefined })); if ((c.op === 'inset' || c.op === 'extrude') && root.Game && sel0.faces) root.Game.grow(p, fr, p0.F.length, sel0.faces); } r = done; if (add) addSolid(p, add); if (area && (c.op === 'bridge' || c.op === 'pocket' || c.op === 'arch')) autoArea(p, ...area);
  set(p); d.last = { id: p.id, faces: r.faces || [], edges: r.edges || [] }; return { doc: d, sel: { part: p.id, faces: r.faces || [], edges: r.edges || [], verts: r.verts || [] }, info: r.info };
}
const lastOf = (doc, p) => doc.last && doc.last.id === p.id ? { lastFaces: doc.last.faces, lastEdges: doc.last.edges, doc } : { doc };
const eul = (q, r) => { const k = Math.PI / 180; q = rot(q, [1, 0, 0], r[0] * k); q = rot(q, [0, 1, 0], r[1] * k); return rot(q, [0, 0, 1], r[2] * k); };
function run(doc, cmds) { const out = []; for (let i = 0; i < cmds.length; i++) { try { const r = apply(doc, cmds[i]); doc = r.doc; out.push({ ok: true, sel: r.sel, info: r.info }); } catch (e) { out.push({ ok: false, error: e.message, index: i, cmd: cmds[i] }); } } return { doc, results: out, errors: out.filter(r => !r.ok) }; }
const save = d => ({ format: 'marfa-1', ...(d.share === false ? { share: false } : {}), ...(d.budget ? { budget: d.budget } : {}), ...(d.shade ? { shade: d.shade } : {}), ...(d.palette ? { palette: d.palette } : {}), ...(d.low ? { low: d.low } : {}), unit: d.unit || 100, ...(d.dims && d.dims.length ? { dims: d.dims } : {}), ...(d.recipes && d.recipes.length ? { recipes: d.recipes } : {}), ...(d.looks && d.looks.length ? { looks: d.looks, look: d.look || null } : {}), ...(d.rig ? { rig: d.rig } : {}), ...(d.style && root.Style ? { style: root.Style.save(d) } : {}), ...(d.design ? { design: d.design } : {}), sym: d.sym, active: d.active, next: d.next, parts: d.parts.map(p => ({ id: p.id, name: p.name, color: p.color, P: p.P.map(x => +x.toFixed(6)), F: p.F, C: [...p.C].map(([k, s]) => [kA(k), kB(k), s]), ...(p.shell ? { shell: p.shell } : {}), ...(p.repeat ? { repeat: p.repeat } : {}), ...(p.mat ? { mat: p.mat } : {}), ...(p.sharp ? { sharp: p.sharp } : {}), ...(p.unshared ? { unshared: true } : {}), ...(p.face ? { face: p.face } : {}), ...(p.figure ? { figure: p.figure } : {}), ...(p.fan ? { fan: p.fan } : {}), ...(p.drawn ? { drawn: p.drawn } : {}), ...(p.skin ? { skin: p.skin } : {}), ...(p.sit ? { sit: p.sit } : {}), ...(p.trims && p.trims.length ? { trims: p.trims } : {}), ...(p.on && root.Joins ? { on: root.Joins.save(p.on) } : {}), ...(p.sets && p.sets.length ? { sets: p.sets.map(s => ({ ...s, ids: s.kind === 'edges' ? s.ids.map(k => [kA(k), kB(k)]) : s.ids })) } : {}) })), ...(d.groups && d.groups.length ? { groups: d.groups } : {}) });
function load(j) {
  if (!j || j.format !== 'marfa-1' || !Array.isArray(j.parts)) fail('This is not a model saved from this app'); const d = newDoc(); d.sym = !!j.sym; if (+j.unit > 0) d.unit = +j.unit; if (+j.budget > 0) d.budget = +j.budget; if (j.share === false) d.share = false; if (j.palette && root.Palette) { const p = root.Palette.load(j.palette); if (p) d.palette = p; } if (j.low && root.Lowpoly) { const o = root.Lowpoly.load(j.low); if (o) d.low = o; } { const s = j.shade && GM().shadingOf(j.shade); if (s) d.shade = s; }
  d.parts = j.parts.map((p, i) => { const q = { id: 'p' + (i + 1), name: String(p.name).slice(0, 60), color: color(p.color), P: p.P.map(Number), F: p.F.map(f => f.map(Number)), C: new Map((p.C || []).map(([a, b, s]) => [ek(a, b), +s])) }; if (p.shell && +p.shell.t > 0) q.shell = { t: +p.shell.t, out: !!p.shell.out }; const n = q.P.length / 3; if (q.F.some(f => f.some(v => !Number.isInteger(v) || v < 0 || v >= n))) fail('The file is damaged'); check(q); if (p.repeat) q.repeat = setRepeat({}, p.repeat); const mt = (m, c) => { const o = { finish: String(m.finish || 'plain') }; if (isFinite(m.rough) && m.rough !== null) o.rough = +m.rough; if (isFinite(m.metal) && m.metal !== null) o.metal = +m.metal; const dt = m.detail && GM().loadDetail(m.detail); if (dt) o.detail = dt; if (c && /^#[0-9a-f]{6}$/i.test(m.color)) o.color = m.color; return o; }; if (p.mat) q.mat = mt(p.mat); if (+p.sharp >= .25 && +p.sharp <= 4) q.sharp = +p.sharp; if (p.unshared) q.unshared = true; if (Array.isArray(p.sets)) { const E = adj(q.F).E; q.sets = p.sets.map(s => ({ name: String(s.name).slice(0, 40), kind: ['edges', 'verts'].includes(s.kind) ? s.kind : 'faces', ...(s.auto ? { auto: true } : {}), ...(s.mat && s.band ? { band: String(s.band).slice(0, 40) } : {}), ...(s.mat ? { mat: mt(s.mat, true) } : {}), ...(s.decal && root.Decals && root.Decals.load(s.decal) ? { decal: root.Decals.load(s.decal) } : {}), ...(s.recess && root.Recess && root.Recess.load(s.recess) ? { recess: root.Recess.load(s.recess) } : {}), ...(s.print && root.Prints && root.Prints.load(s.print) ? { print: root.Prints.load(s.print) } : {}), ids: s.kind === 'edges' ? s.ids.map(([a, b]) => ek(a, b)).filter(k => E.has(k)) : s.ids.map(Number).filter(i => s.kind === 'verts' ? i >= 0 && i < n : q.F[i]) })).filter(s => s.ids.length); } return q; });
  if (root.Joins) j.parts.forEach((p, i) => { const t = root.Joins.loadTrims(p.trims); if (t) d.parts[i].trims = t; });
  if (root.Joins) j.parts.forEach((p, i) => { if (!p.on) return; const k = j.parts.findIndex(q => q.id === p.on.part), o = k < 0 || k === i || j.parts[k].on ? null : root.Joins.load(p.on, 'p' + (k + 1), d.parts[i]); if (o) d.parts[i].on = o; });
  if (root.Lines) j.parts.forEach((p, i) => { const f = p.drawn && root.Lines.load(p.drawn); if (f) d.parts[i].drawn = f; });
  if (root.Fender) j.parts.forEach((p, i) => { const f = p.fan && root.Fender.load(p.fan, x => { const k = j.parts.findIndex(q => q.id === x); return k < 0 ? null : 'p' + (k + 1); }); if (f) d.parts[i].fan = f; });
  if (root.Panels) j.parts.forEach((p, i) => { const f = p.skin && root.Panels.load(p.skin, x => { const k = j.parts.findIndex(q => q.id === x); return k < 0 ? null : 'p' + (k + 1); }); if (f) d.parts[i].skin = f; const s = p.sit && root.Panels.seat(p.sit, x => { const k = j.parts.findIndex(q => q.id === x); return k < 0 ? null : 'p' + (k + 1); }); if (s) d.parts[i].sit = s; });
  if (root.Body) j.parts.forEach((p, i) => { const f = p.figure && root.Body.load(p.figure, x => { const k = j.parts.findIndex(q => q.id === x); return k < 0 ? null : 'p' + (k + 1); }); if (f) d.parts[i].figure = f; });
  if (root.Face) j.parts.forEach((p, i) => { const f = p.face && root.Face.load(p.face, x => { const k = j.parts.findIndex(q => q.id === x); return k < 0 ? null : 'p' + (k + 1); }); if (f) d.parts[i].face = f; });
  if (Array.isArray(j.groups)) d.groups = j.groups.map(g => ({ name: String(g.name).slice(0, 40), parts: g.parts.map(i => j.parts.findIndex(p => p.id === i)).filter(i => i >= 0).map(i => 'p' + (i + 1)) })).filter(g => g.parts.length);
  if (Array.isArray(j.recipes) && root.Recipes) { const id = i => { const k = j.parts.findIndex(p => p.id === i); return k < 0 ? null : 'p' + (k + 1); }; d.recipes = j.recipes.filter(r => root.Recipes.KIND[r.kind] && r.roles).map((r, i) => { const roles = {}; for (const n in r.roles) { const l = r.roles[n].map(x => ({ ...x, part: id(x.part) })).filter(x => x.part); if (l.length) roles[n] = l; } return { id: i + 1, kind: r.kind, roles, v: { ...r.v }, ...(r.built ? { built: r.built.map(id).filter(Boolean) } : {}) }; }).filter(r => r.roles[root.Recipes.KIND[r.kind].main]); }
  if (Array.isArray(j.dims)) { const id = i => { const k = j.parts.findIndex(p => p.id === i); return k < 0 ? null : 'p' + (k + 1); }, ref = q => ({ part: id(q.part), side: /^([+-][xyz]|center)$/.test(q.side) ? q.side : 'center', ...(q.area ? { area: String(q.area) } : {}) }); d.dims = j.dims.filter(m => ['size', 'round', 'gap'].includes(m.kind) && [0, 1, 2].includes(m.axis) && isFinite(m.v)).map((m, i) => ({ id: i + 1, kind: m.kind, axis: m.axis, v: +m.v, ...(m.anchor ? { anchor: String(m.anchor) } : {}), ...(m.kind === 'gap' ? { from: ref(m.from), to: ref(m.to) } : { part: id(m.part), ...(m.area ? { area: String(m.area) } : {}) }) })).filter(m => m.kind === 'gap' ? m.from.part && m.to.part : m.part); }
  if (j.rig && root.Rig) { const g = root.Rig.load(j.rig, new Map(j.parts.map((p, i) => [p.id, 'p' + (i + 1)]))); if (g) d.rig = g; }
  if (Array.isArray(j.looks)) { const id = new Map(j.parts.map((p, i) => [p.id, 'p' + (i + 1)])), hx = x => /^#[0-9a-f]{6}$/i.test(x), fin = m => m && { ...m, finish: String(m.finish || 'plain'), ...(m.color && !hx(m.color) ? { color: '#9aa3ad' } : {}) }; d.looks = j.looks.filter(l => l && l.at).slice(0, 20).map(l => ({ name: String(l.name).slice(0, 40), ...(l.shade === undefined ? {} : { shade: GM().shadingOf(l.shade) }), at: Object.fromEntries(Object.entries(l.at).filter(([k, v]) => id.has(k) && v && hx(v.color)).map(([k, v]) => { const n = d.parts[+id.get(k).slice(1) - 1].F.length; return [id.get(k), { n: +v.n || 0, color: v.color, ...(v.mat ? { mat: fin(v.mat) } : {}), sets: (v.sets || []).map(s => ({ name: String(s.name), mat: fin(s.mat), ids: (s.ids || []).map(Number).filter(i => i >= 0 && i < n) })), prints: (v.prints || []).filter(s => s && Array.isArray(s.colors) && s.colors.length && s.colors.every(hx)).map(s => ({ name: String(s.name), colors: s.colors.slice(0, 6) })), ink: (v.ink || []).map(s => ({ name: String(s.name), ...(hx(s.color) ? { color: s.color } : {}), ...(hx(s.color2) ? { color2: s.color2 } : {}), ...(isFinite(s.wear) && s.wear !== null ? { wear: +s.wear } : {}) })), ...(Array.isArray(v.trims) ? { trims: v.trims.map(t => ({ name: String(t.name), mat: fin(t.mat) })) } : {}) }]; })) })); if (d.looks.some(l => l.name === j.look)) d.look = j.look; }
  if (j.design && root.Design) { const g = root.Design.load(j.design, new Map(j.parts.map((p, i) => [p.id, 'p' + (i + 1)]))); if (g) d.design = g; }
  if (j.style && root.Style) { const g = root.Style.load(j.style, d, new Map(j.parts.map((p, i) => [p.id, 'p' + (i + 1)]))); if (g) d.style = g; }
  d.next = d.parts.length + 1; const a = j.parts.findIndex(p => p.id === j.active); d.active = d.parts.length ? d.parts[Math.max(0, a)].id : null; return d;
}

/* ---------- quality report ---------- */
function report(doc, L) {
  if (root.Joins) doc = root.Joins.flat(doc);
  const r = { quads: 0, tris: 0, verts: 0, nonQuadCage: 0, poles: 0, maxPole: 0, open: 0, parts: doc.parts.length, patches: 0, flipped: 0 };
  for (const p0 of doc.parts) { const p = root.Solid ? root.Solid.of(p0) : p0, dn = Math.max(0, L - (p.wall ? p.wall.k : 0)), a = adj(p.F), n = p.F.reduce((s, f) => s + (dn ? f.length * 4 ** (dn - 1) : 1), 0); r.quads += n; r.patches += p.F.length; r.nonQuadCage += p.F.filter(f => f.length !== 4).length; let op = 0; const bv = new Set(); for (const [k, l] of a.E) if (l.length === 1) { op++; bv.add(kA(k)); bv.add(kB(k)); } const x = p0.repeat ? copies(p0).length : 0; if (x) { r.quads += n * x; r.patches += p.F.length * x; r.parts += x; } r.open += op; for (const [v, l] of a.vf) if (!bv.has(v) && l.length !== 4) { r.poles++; r.maxPole = Math.max(r.maxPole, l.length); } }
  r.tris = r.quads * 2; return r;
}

root.Core = { INF, interpolate, vertNormals, vec, eul, uname, gridCap, fillRow, flatCap, putCap, lineage,  edgeRing, loopCut, color, hold, transformVerts, loopCut, ek, kA, kB, V, pt, put, tables, evaluate, limit, limitVerts, slots, normals, adj, vertEdges, border, islands, vertsOf, areaN, faceN, mid, bounds, volume, isClosed, clone, densify, symFaces, symEdges, mirrorMap, follow, sidesOf, wraps, copies, copyOf, expand, applyM, linM, backM, backLin, findSet, named, lastOf, carryByPlace, solidSet, fillLoop, chainLoops, closedLoops, compact, faceInfo, loopEdges, edgeRing, pickFaces, pickEdges, sculptStart, sculptDab, apply, run, newDoc, save, load, report, COLORS, findPart, rot, check, SHAPES };
if (typeof module !== 'undefined') module.exports = root.Core;
})(typeof globalThis !== 'undefined' ? globalThis : window);
