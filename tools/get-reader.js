/* Gets the picture reader: node tools/get-reader.js [--python]
   Marfa works without it. It is needed only for "Fit to a picture" and "Measure".
   About 85 MB is downloaded from the publishers, at fixed versions, and 60 MB is kept in app/read. A file is used only when its
   SHA-256 is the one written here. Running this again gets only what is missing.
   --python also puts the two models in tools/models, for tools/read_picture.py. */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), { createHash } = require('crypto');
const READ = path.join(__dirname, '../app/read'), MODELS = path.join(__dirname, 'models'), python = process.argv.includes('--python');

/* from: the download and its checksum. files: [name inside it, name in app/read, checksum of the finished file, change].
   The only change ever made is to leave out the last line of a script that names its source map, which is not kept here. */
const noMap = b => Buffer.from(b.toString('utf8').replace(/^\/\/# sourceMappingURL=.*\n?/m, ''));
const SOURCES = [
  { what: 'MediaPipe Tasks Vision 1.5.0', kind: 'tgz', from: 'https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-1.5.0.tgz', sum: 'a7c5ae711487d0d68b30d8d725d8fd468f89b3573a80d37d22879cab57db1350', files: [
    ['package/vision_bundle.js', 'vision_bundle.js', 'cf4fd35631be5810031af13ba97f6af9015c40b6772488320c5db4b67a0160ba', noMap],
    ['package/wasm/vision_wasm_internal.js', 'vision_wasm_internal.js', '67b4ad679449712b3711f2979a580f893980e05e6ccec74c89149094387ed8b4'],
    ['package/wasm/vision_wasm_internal.wasm', 'vision_wasm_internal.wasm', '19a52123f13011bc106556d5c40f5deda922e01220ebb9acca9b2c7292bd0122'],
    ['package/LICENSE', 'licenses/mediapipe-LICENSE.txt', '8707eef0533987efc5b155d64761eeb6e20793f50b9bd1a68dad1cf4719d0ed8'],
    ['package/NOTICE', 'licenses/mediapipe-NOTICE.txt', '44210917e6f97ec62d50fdf5910325779fa61b3007cbeaf688476ebeffd043db']] },
  { what: 'MediaPipe Face Landmarker', kind: 'zip', from: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task', sum: '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff', model: 'face_landmarker.task', files: [
    ['face_detector.tflite', 'face_detector.tflite', 'b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f'],
    ['face_landmarks_detector.tflite', 'face_landmarks_detector.tflite', 'c7d54204ce0448474c7f3fa9af494787c0965cbdd6f20fc72867e43046bd43d5'],
    ['face_blendshapes.tflite', 'face_blendshapes.tflite', '4f36dded049db18d76048567439b2a7f58f1daabc00d78bfe8f3ad396a2d2082'],
    ['geometry_pipeline_metadata_landmarks.binarypb', 'geometry_pipeline_metadata_landmarks.binarypb', 'bdbcda96dfcb7da883da124aaa2c55dee49770d934f0fcc71747f8c21bdc75b4']] },
  { what: 'ONNX Runtime Web 1.31.1', kind: 'tgz', from: 'https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.31.1.tgz', sum: 'bdccdb9fbb9ab537247c0c734e9b1d2b1b338b4f2a09faa58f0dc1cfa27c312c', files: [
    ['package/dist/ort.wasm.min.js', 'ort.wasm.min.js', '63a7b31b3c58e6f838a90ce0b48c5bcac4d19782f0b469a79880b6814f28c17a', noMap],
    ['package/dist/ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.js', '30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3'],
    ['package/dist/ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.wasm', '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d']] },
  { what: 'ONNX Runtime license', kind: 'file', from: 'https://raw.githubusercontent.com/microsoft/onnxruntime/v1.31.1/LICENSE', sum: '2f07c72751aed99790b8a4869cf2311df85a860b22ded05fa22803587a48922c', files: [['', 'licenses/onnxruntime-LICENSE.txt', '2f07c72751aed99790b8a4869cf2311df85a860b22ded05fa22803587a48922c']] },
  { what: 'ONNX Runtime notices', kind: 'file', from: 'https://raw.githubusercontent.com/microsoft/onnxruntime/v1.31.1/ThirdPartyNotices.txt', sum: '143764b952fdb1a7c69ce653bfba74a7744d6a8a573bfb73e235fba356c83de3', files: [['', 'licenses/onnxruntime-ThirdPartyNotices.txt', '143764b952fdb1a7c69ce653bfba74a7744d6a8a573bfb73e235fba356c83de3']] },
  { what: 'Depth Anything V2 Small', kind: 'file', from: 'https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model_quantized.onnx', sum: 'fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d', model: 'depth_small_q.onnx', files: [
    ['', 'depth_small_q.onnx', 'fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d']] },
];

const sha = b => createHash('sha256').update(b).digest('hex'), good = (file, sum) => fs.existsSync(file) && sha(fs.readFileSync(file)) === sum;
function put(file, data) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.part', data); fs.renameSync(file + '.part', file); }

/* the files in an archive, by name; only the plain forms that these downloads use */
function untar(b) {
  const out = new Map(), word = (at, n) => b.toString('utf8', at, at + n).split('\0')[0];
  for (let at = 0; at + 512 <= b.length && b[at];) { const size = parseInt(word(at + 124, 12), 8), lead = word(at + 345, 155); out.set((lead ? lead + '/' : '') + word(at, 100), b.subarray(at + 512, at + 512 + size)); at += 512 + Math.ceil(size / 512) * 512; }
  return out;
}
function unzip(b) {
  const out = new Map(), end = b.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1')); let at = b.readUInt32LE(end + 16);
  for (let n = b.readUInt16LE(end + 10); n--;) {
    const packed = b.readUInt16LE(at + 10), size = b.readUInt32LE(at + 20), name = b.readUInt16LE(at + 28), head = b.readUInt32LE(at + 42), from = head + 30 + b.readUInt16LE(head + 26) + b.readUInt16LE(head + 28), data = b.subarray(from, from + size);
    out.set(b.toString('utf8', at + 46, at + 46 + name), packed ? zlib.inflateRawSync(data) : data); at += 46 + name + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32);
  }
  return out;
}

(async () => {
  for (const s of SOURCES) {
    const want = s.files.map(([inside, name, sum, change]) => ({ inside, sum, change, file: path.join(READ, name) })).filter(f => !good(f.file, f.sum)), model = python && s.model && path.join(MODELS, s.model), copy = model && !good(model, s.sum);
    if (!want.length && !copy) { console.log(`ready    ${s.what}`); continue; }
    console.log(`getting  ${s.what}`); const r = await fetch(s.from); if (!r.ok) throw new Error(`${s.from} answered ${r.status}`);
    const b = Buffer.from(await r.arrayBuffer()); if (sha(b) !== s.sum) throw new Error(`${s.from} is not the file that was expected, so nothing of it was kept`);
    const all = s.kind === 'tgz' ? untar(zlib.gunzipSync(b)) : s.kind === 'zip' ? unzip(b) : new Map([['', b]]);
    for (const f of want) { let d = all.get(f.inside); if (!d) throw new Error(`${f.inside} is not in ${s.from}`); if (f.change) d = f.change(d); if (sha(d) !== f.sum) throw new Error(`${f.inside} is not the file that was expected`); put(f.file, d); }
    if (copy) put(model, b);
  }
  console.log('The picture reader is in place.');
})().catch(e => { console.error(`The picture reader could not be fetched: ${e.message}${e.cause ? ` (${e.cause.message || e.cause.code})` : ''}`); process.exit(1); });
