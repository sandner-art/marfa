/* Reads a picture on this device: the 468 points of the largest face, and how near everything is. A web worker of its own, started
   only when a picture is read. Face points: MediaPipe Face Landmarker. Depth: Depth Anything V2 Small. See LICENSES.txt.
   In: {id, w, h, rgba, face, depth}. Out: {id, step} while it works, then {id, ok: {size, points, depth}} or {id, no}.
   points: [x, y, z, d] in pixels, z from the face model (smaller is nearer), d from the depth picture (larger is nearer).
   tools/read_picture.py does the same without a browser. The models are not in the repository: tools/get-reader.js gets them. */
'use strict';
const here = new URL('./', self.location.href).href, HEAD = ['face_detector.tflite', 'face_landmarks_detector.tflite', 'geometry_pipeline_metadata_landmarks.binarypb', 'face_blendshapes.tflite'];
const MEAN = [.485, .456, .406], STD = [.229, .224, .225];
let face = null, net = null;
self.Core = self.Core || { V: {} }; importScripts('../headfit.js');

/* the face library reports usage figures to Google every minute. Here only the files of this folder can be asked for, so nothing goes out */
const ask = self.fetch.bind(self); self.fetch = (what, o) => String(what && what.url || what).startsWith(here) ? ask(what, o) : Promise.reject(new TypeError('The picture reader sends nothing out'));
const missing = name => new Error(`the picture reader is not installed. In the Marfa folder, run: node tools/get-reader.js (${name} is missing)`);
const get = async name => { const r = await fetch(here + name); if (!r.ok) throw missing(name); return new Uint8Array(await r.arrayBuffer()); }, script = name => { try { importScripts(here + name); } catch (e) { throw e.name === 'NetworkError' ? missing(name) : e; } };

/* the face model wants its parts in one uncompressed container, each part starting at a multiple of four bytes */
const table = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = b => { let c = -1; for (let i = 0; i < b.length; i++) c = table[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function container(files) {
  const parts = [], list = []; let at = 0; const put = b => { parts.push(b); at += b.length; };
  for (const { name, data } of files) {
    const n = new TextEncoder().encode(name), sum = crc(data), pad = (4 - (at + 30 + n.length) % 4) % 4, offset = at, h = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [14, sum, 4], [18, data.length, 4], [22, data.length, 4], [26, n.length, 2], [28, pad, 2]].forEach(([o, v, s]) => s === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true));
    put(new Uint8Array(h.buffer)); put(n); put(new Uint8Array(pad)); put(data); list.push({ n, sum, size: data.length, offset });
  }
  const start = at;
  for (const f of list) {
    const h = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [16, f.sum, 4], [20, f.size, 4], [24, f.size, 4], [28, f.n.length, 2], [42, f.offset, 4]].forEach(([o, v, s]) => s === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true));
    put(new Uint8Array(h.buffer)); put(f.n);
  }
  const e = new DataView(new ArrayBuffer(22)), size = at - start; e.setUint32(0, 0x06054b50, true); e.setUint16(8, list.length, true); e.setUint16(10, list.length, true); e.setUint32(12, size, true); e.setUint32(16, start, true); put(new Uint8Array(e.buffer));
  const o = new Uint8Array(at); let i = 0; for (const b of parts) { o.set(b, i); i += b.length; } return o;
}
async function faceNet() {
  if (face) return face; script('vision_bundle.js');
  const data = container(await Promise.all(HEAD.map(async name => ({ name, data: await get(name) }))));
  return face = await Vision.FaceLandmarker.createFromOptions({ wasmLoaderPath: here + 'vision_wasm_internal.js', wasmBinaryPath: here + 'vision_wasm_internal.wasm' },
    { baseOptions: { modelAssetBuffer: data, delegate: 'CPU' }, canvas: typeof OffscreenCanvas === 'undefined' ? undefined : new OffscreenCanvas(1, 1), runningMode: 'IMAGE', numFaces: 4, minFaceDetectionConfidence: .2, minFacePresenceConfidence: .2 });
}
async function depthNet() {
  if (net) return net; script('ort.wasm.min.js'); ort.env.wasm.wasmPaths = { mjs: here + 'ort-wasm-simd-threaded.js', wasm: here + 'ort-wasm-simd-threaded.wasm' }; ort.env.wasm.numThreads = 1;
  return net = await ort.InferenceSession.create(await get('depth_small_q.onnx'), { executionProviders: ['wasm'] });
}
/* a piece of the picture, averaged down to w by h, as the depth model wants it */
function tensor(p, [x0, y0, x1, y1], w, h) {
  const o = new Float32Array(3 * w * h), kx = (x1 - x0) / w, ky = (y1 - y0) / h;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let a = x0 + i * kx, b = a + kx, c = y0 + j * ky, d = c + ky; if (kx < 1) { a = Math.floor((a + b) / 2); b = a + 1; } if (ky < 1) { c = Math.floor((c + d) / 2); d = c + 1; }
    const s = [0, 0, 0]; let t = 0;
    for (let y = Math.floor(c); y < d && y < p.h; y++) { const v = Math.min(d, y + 1) - Math.max(c, y); for (let x = Math.floor(a); x < b && x < p.w; x++) { const g = v * (Math.min(b, x + 1) - Math.max(a, x)), q = 4 * (y * p.w + x); t += g; for (let e = 0; e < 3; e++) s[e] += g * p.rgba[q + e]; } }
    for (let e = 0; e < 3; e++) o[e * w * h + j * w + i] = (s[e] / (t || 1) / 255 - MEAN[e]) / STD[e];
  }
  return o;
}
async function run(x, w, h) { const n = await depthNet(), r = await n.run({ [n.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, h, w]) }), t = r[n.outputNames[0]], d = t.dims; return { w: d[d.length - 1], h: d[d.length - 2], v: t.data }; }
const depth = (p, box, w, h) => run(tensor(p, box, w, h), w, h);
/* a square of the picture between its points, not in steps; beyond its edge the edge goes on */
function square(p, [x0, y0, s], n) {
  const o = new Float32Array(3 * n * n), k = s / n, m = Math.max(1, Math.round(k)); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const t = [0, 0, 0]; for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) { const x = Math.max(0, Math.min(p.w - 1.001, x0 + (i + (a + .5) / m) * k - .5)), y = Math.max(0, Math.min(p.h - 1.001, y0 + (j + (b + .5) / m) * k - .5)), u = Math.floor(x), v = Math.floor(y), f = x - u, g = y - v, q = 4 * (v * p.w + u); for (let e = 0; e < 3; e++) t[e] += (p.rgba[q + e] * (1 - f) + p.rgba[q + 4 + e] * f) * (1 - g) + (p.rgba[q + 4 * p.w + e] * (1 - f) + p.rgba[q + 4 * p.w + 4 + e] * f) * g; } for (let e = 0; e < 3; e++) o[e * n * n + j * n + i] = (t[e] / m / m / 255 - MEAN[e]) / STD[e]; } return o;
}
function sample(d, u, v) { u = Math.max(0, Math.min(d.w - 1.001, u * d.w - .5)); v = Math.max(0, Math.min(d.h - 1.001, v * d.h - .5)); const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, g = (x, y) => d.v[y * d.w + x]; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; }

self.onmessage = async ({ data: p }) => {
  const say = step => self.postMessage({ id: p.id, step });
  try {
    p.rgba = new Uint8ClampedArray(p.rgba); const out = { size: [p.w, p.h] }; let P = null, I = null;
    if (p.face !== false) {
      say('face'); const r = (await faceNet()).detect(new ImageData(p.rgba, p.w, p.h));
      const all = r.faceLandmarks.map(l => l.slice(0, 468).map(q => [q.x * p.w, q.y * p.h, q.z * p.w])), box = l => [0, 1].flatMap(e => [Math.min(...l.map(q => q[e])), Math.max(...l.map(q => q[e]))]), area = l => { const b = box(l); return (b[1] - b[0]) * (b[3] - b[2]); };
      P = all.sort((a, b) => area(b) - area(a))[0] || null; if (P) { const i = r.faceLandmarks.findIndex(l => Math.abs(l[1].x * p.w - P[1][0]) < 1e-6 && Math.abs(l[1].y * p.h - P[1][1]) < 1e-6), l = r.faceLandmarks[i]; if (l && l.length >= 478) { I = l.slice(468, 478).map(q => [q.x * p.w, q.y * p.h]); if (Math.hypot(I[0][0] - P[33][0], I[0][1] - P[33][1]) > Math.hypot(I[5][0] - P[33][0], I[5][1] - P[33][1])) I = [...I.slice(5), ...I.slice(0, 5)]; } }
      if (P && p.depth !== false) {
        say('depth'); const b = box(P), cx = (b[0] + b[1]) / 2, cy = (b[2] + b[3]) / 2, s = Math.max(b[1] - b[0], b[3] - b[2]) * .75, B = [Math.max(0, cx - s), Math.max(0, cy - s), Math.min(p.w, cx + s), Math.min(p.h, cy + s)].map(Math.trunc), d = await depth(p, B, 266, 266);
        P = P.map(q => [...q, sample(d, (q[0] - B[0]) / (B[2] - B[0]), (q[1] - B[1]) / (B[3] - B[1]))]);
      }
      if (P) out.points = P.map(q => q.map(x => Math.round(x * 100) / 100));
    }
    if (p.depth !== false) { /* the head alone once more and larger, so that its surface can be read. near: larger is nearer */
      say('surface'); const e = P ? HeadFit.boxOf(P) : [(p.w - Math.min(p.w, p.h)) / 2, (p.h - Math.min(p.w, p.h)) / 2, Math.min(p.w, p.h), Math.min(p.w, p.h)], n = 384, q = square(p, e, 518), d = await run(q, 518, 518), near = new Float32Array(n * n), rgb = new Uint8ClampedArray(3 * n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { near[j * n + i] = sample(d, (i + .5) / n, (j + .5) / n); for (let c = 0; c < 3; c++) rgb[3 * (j * n + i) + c] = 255 * (q[c * 518 * 518 + Math.min(517, Math.floor((j + .5) * 518 / n)) * 518 + Math.min(517, Math.floor((i + .5) * 518 / n))] * STD[c] + MEAN[c]); }
      out.head = { box: e, n, near, rgb }; if (P) out.head.eyes = [[0, 33, 133], [5, 263, 362]].map(([o, a, b]) => { const A = P[a], B = P[b], bw = Math.hypot(A[0] - B[0], A[1] - B[1]) * 1.9, w = 192, h = 154, box = [(A[0] + B[0]) / 2 - bw / 2, (A[1] + B[1]) / 2 - .06 * bw - bw * h / w / 2, bw, bw * h / w], q = I && I.slice(o, o + 5), rgb = new Uint8ClampedArray(3 * w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const m = Math.max(1, Math.round(bw / w)), t = [0, 0, 0]; for (let d = 0; d < m; d++) for (let c = 0; c < m; c++) { const x = Math.max(0, Math.min(p.w - 1.001, box[0] + (i + (c + .5) / m) * bw / w - .5)), y = Math.max(0, Math.min(p.h - 1.001, box[1] + (j + (d + .5) / m) * bw / w - .5)), u = Math.floor(x), v = Math.floor(y), f = x - u, g = y - v, z = 4 * (v * p.w + u); for (let k = 0; k < 3; k++) t[k] += (p.rgba[z + k] * (1 - f) + p.rgba[z + 4 + k] * f) * (1 - g) + (p.rgba[z + 4 * p.w + k] * (1 - f) + p.rgba[z + 4 * p.w + 4 + k] * f) * g; } for (let k = 0; k < 3; k++) rgb[3 * (j * w + i) + k] = t[k] / m / m; } return { box, w, h, rgb, iris: q && q.length === 5 ? [q[0][0], q[0][1], [1, 2, 3, 4].reduce((s, i) => s + Math.hypot(q[i][0] - q[0][0], q[i][1] - q[0][1]), 0) / 4] : null }; });
    }
    if (p.depth !== false) {
      say('depth'); const k = 392 / Math.max(p.w, p.h), w = Math.max(1, Math.round(p.w * k / 14)) * 14, h = Math.max(1, Math.round(p.h * k / 14)) * 14, d = await depth(p, [0, 0, p.w, p.h], w, h), q = 112 / Math.max(w, h), W = Math.round(w * q), H = Math.round(h * q), v = []; let lo = Infinity, hi = -Infinity;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let s = 0; for (const a of [.25, .75]) for (const b of [.25, .75]) s += sample(d, (i + a) / W, (j + b) / H) / 4; v.push(s); lo = Math.min(lo, s); hi = Math.max(hi, s); }
      out.depth = { w: W, h: H, values: v.map(x => Math.round((x - lo) / (hi - lo || 1) * 999)) };
    }
    self.postMessage({ id: p.id, ok: out });
  } catch (e) { self.postMessage({ id: p.id, no: String(e && e.message || e) }); }
};
