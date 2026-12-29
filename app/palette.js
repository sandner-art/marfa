/* A fixed set of colors for a model or for a whole set of models: a client's own values, one grown from a key color, or the
   set of an old machine. Values that a person gives are kept digit for digit, through to the exported picture. While the palette
   is strict, every color of the model is one of its colors. For light game models it is also the texture: one tiny picture of
   plain fields that all models with this palette share. No DOM. */
(function (root) {
'use strict';
const C = root.Core || require('./core.js'), fail = m => { throw new Error(m); }, GM = () => root.Game || require('./game.js'), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/* ---------- colors in an even space (OKLab), where equal steps look equal ---------- */
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), hex = q => '#' + q.map(x => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, '0')).join('');
const up = x => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }, down = x => 255 * (x <= .0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - .055);
const lab = h => { const [r, g, b] = rgb(h).map(up), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b); return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; };
const raw = ([L, a, b]) => { const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s]; };
const lch = h => { const [L, a, b] = lab(h); return [L, Math.hypot(a, b), (Math.atan2(b, a) * 180 / Math.PI + 360) % 360]; };
/* a color that a screen cannot show gets less colorful, never another hue */
const from = (L, c, h) => { const t = h * Math.PI / 180, at = k => raw([L, k * Math.cos(t), k * Math.sin(t)]), ok = q => q.every(x => x > -1e-4 && x < 1.0001); if (!ok(at(c))) { let a = 0, b = c; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; ok(at(m)) ? a = m : b = m; } c = a; } return hex(at(c).map(x => down(clamp(x, 0, 1)))); };
const apart = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const nearest = (h, l) => l.reduce((b, c) => { const d = c === h ? 0 : apart(h, c); return d < b.d ? { c, d } : b; }, { c: l[0], d: Infinity });
/* ---------- where a palette comes from ---------- */
const s_ = s => s.trim().split(/\s+/).map(x => '#' + x.toLowerCase());
/* The machines made their colors as a video signal or on a screen without colors of its own, so these are common approximations. PICO-8 is a program and has true values */
const SETS = {
  c64: { title: 'Commodore 64', about: true, l: s_('000000 626262 898989 adadad ffffff 9f4e44 cb7e75 6d5412 a1683c c9d487 9ae29b 5cab5e 6abfc6 887ecb 50459b a057a3') },
  nes: { title: 'NES', about: true, l: s_('7c7c7c 0000fc 0000bc 4428bc 940084 a80020 a81000 881400 503000 007800 006800 005800 004058 000000 bcbcbc 0078f8 0058f8 6844fc d800cc e40058 f83800 e45c10 ac7c00 00b800 00a800 00a844 008888 f8f8f8 3cbcfc 6888fc 9878f8 f878f8 f85898 f87858 fca044 f8b800 b8f818 58d854 58f898 00e8d8 787878 fcfcfc a4e4fc b8b8f8 d8b8f8 f8b8f8 f8a4c0 f0d0b0 fce0a8 f8d878 d8f878 b8f8b8 b8f8d8 00fcfc f8d8f8') },
  gameboy: { title: 'Game Boy', about: true, l: s_('0f380f 306230 8bac0f 9bbc0f') },
  spectrum: { title: 'ZX Spectrum', about: true, l: s_('000000 0000d9 d90000 d900d9 00d900 00d9d9 d9d900 d9d9d9 0000ff ff0000 ff00ff 00ff00 00ffff ffff00 ffffff') },
  pico8: { title: 'PICO-8', about: false, l: s_('000000 1d2b53 7e2553 008751 ab5236 5f574f c2c3c7 fff1e8 ff004d ffa300 ffec27 00e436 29adff 83769c ff77a8 ffccaa') } };
const LIKE = { commodore: 'c64', commodore64: 'c64', nintendo: 'nes', famicom: 'nes', dmg: 'gameboy', gb: 'gameboy', zx: 'spectrum', zxspectrum: 'spectrum', pico: 'pico8' };
const HARMONY = { single: [0], opposite: [0, 180], split: [0, 150, 210], triad: [0, 120, 240], neighbours: [0, 30, -30], square: [0, 90, 180, 270] }, ALIKE = { mono: 'single', monochrome: 'single', complementary: 'opposite', complement: 'opposite', 'split complementary': 'split', triadic: 'triad', analogous: 'neighbours', neighbors: 'neighbours', analog: 'neighbours', tetrad: 'square', tetradic: 'square' };
/* a row from shadow to light with the key color itself in it. Shadows lean to blue and violet, lights to yellow, as in daylight */
function row(key, n, shift) {
  const [L, c, h] = lch(key), k = clamp(Math.round((L - .2) / .75 * (n - 1)), 0, n - 1), lean = (to, by) => { let d = ((to - h + 540) % 360) - 180; return h + Math.sign(d) * Math.min(Math.abs(d), by); };
  return Array.from({ length: n }, (_, i) => { if (i === k) return key; const lo = i < k, t = lo ? (k - i) / Math.max(1, k + (L > .35 ? 0 : 1)) : (i - k) / (n - k), z = lo ? L + (Math.min(L * .8, .24) - L) * t : L + (.97 - L) * t; return from(z, c * (lo ? 1 - .25 * t : 1 - .6 * t), c < .02 ? h : lean(lo ? 285 : 95, shift * t)); });
}
function grow(c) {
  const keys = [].concat(c.from).map(C.color), n = c.steps === undefined ? 5 : Math.round(+c.steps); if (!(n >= 2 && n <= 9)) fail('"steps" is how many colors a row has from shadow to light, 2 to 9'); if (keys.length > 6) fail('At most six key colors'); let h = c.harmony === undefined ? keys.length > 1 ? 'single' : 'opposite' : String(c.harmony).toLowerCase(); h = ALIKE[h] || h; if (!HARMONY[h]) fail(`Unknown harmony "${c.harmony}". There is ${Object.keys(HARMONY).join(', ')}`); const shift = c.shift === undefined ? 24 : clamp(+c.shift || 0, 0, 60);
  const l = []; for (const k of keys) { const [L, ch, hu] = lch(k); for (const a of HARMONY[h]) l.push(...row(a ? from(L, ch, hu + a) : k, n, shift)); } if (c.neutrals !== false) { const [, , hu] = lch(keys[0]); for (let i = 0; i < n; i++) { const t = i / (n - 1); l.push(from(.18 + .78 * t, .012, hu)); } } return { colors: l, note: `${keys.length > 1 ? 'the key colors' : 'the key color'} ${keys.join(', ')} unchanged in it, harmony "${h}", ${n} steps from shadow to light` };
}
const own = v => { const l = Array.isArray(v) ? v.map(x => x && typeof x === 'object' && !Array.isArray(x) ? [x.name, x.color || x.hex] : [null, x]) : Object.entries(v || {}); return l.map(([n, x]) => { if (Array.isArray(x)) { if (x.length !== 3 || !x.every(q => Number.isInteger(q) && q >= 0 && q <= 255)) fail('A color as numbers is [red, green, blue], whole numbers from 0 to 255'); x = hex(x); } const q = String(x).trim(), h = /^#?[0-9a-f]{6}$/i.test(q) ? (q[0] === '#' ? q : '#' + q).toLowerCase() : /^#?[0-9a-f]{3}$/i.test(q) ? '#' + q.replace('#', '').split('').map(d => d + d).join('').toLowerCase() : fail(`"${q}" is not a color value. Write #rrggbb or [red, green, blue]`); return { name: n ? String(n).slice(0, 40) : null, hex: h }; }); };
/* ---------- the command ---------- */
const listed = p => p.colors, has = (p, h) => p.colors.includes(h), pick = (p, x) => { const i = Object.entries(p.names || {}).find(([, n]) => n.toLowerCase() === String(x).toLowerCase()); return i ? i[0] : C.color(x); };
function snapMap(doc, p, given) { const m = new Map(), far = []; for (const { color, parts } of GM().colorsOf(doc)) { const g = given && given[color]; if (g) { if (g !== color) m.set(color, g); continue; } if (has(p, color)) continue; const n = nearest(color, p.colors); m.set(color, n.c); if (n.d > .12) far.push(`${color} of ${parts.slice(0, 2).join(', ')} became ${n.c}`); } return { m, far }; }
const paint = (doc, m) => m.size ? GM().recolor(doc, { colors: Object.fromEntries(m) }).doc : doc;
function command(doc, c) {
  if (c.off) { if (!doc.palette) fail('This model has no palette'); const d = { ...doc }; delete d.palette; return { doc: d, sel: {}, info: { note: 'The palette is off. The colors stay as they are' } }; }
  let p = doc.palette, note = []; const src = ['colors', 'from', 'set'].filter(k => c[k] !== undefined && c[k] !== null); if (src.length > 1) fail('A palette comes from one of "colors", "from" or "set"');
  if (src.length) { let l, names = {}, title = c.name ? String(c.name).slice(0, 40) : null, kind = src[0];
    if (kind === 'colors') { const o = own(c.colors); l = o.map(x => x.hex); for (const x of o) if (x.name) names[x.hex] = x.name; title = title || 'Own colors'; note.push('your values are kept exactly'); }
    else if (kind === 'from') { const g = grow(c); l = g.colors; title = title || 'Grown from ' + [].concat(c.from).join(' and '); note.push(g.note); }
    else { let k = String(c.set).toLowerCase().replace(/[^a-z0-9]/g, ''); k = LIKE[k] || k; const s = SETS[k]; if (!s) fail(`Unknown set "${c.set}". There is ${Object.keys(SETS).join(', ')}. Any other goes in as "colors"`); l = s.l; title = title || s.title; if (s.about) note.push('an approximation, because that machine had no color values of its own'); }
    l = [...new Set(l)]; if (l.length < 2) fail('A palette needs at least two colors'); if (l.length > 256) fail('A palette has at most 256 colors'); p = { name: title, kind, colors: l, ...(Object.keys(names).length ? { names } : {}), strict: true };
  } if (!p) fail('A palette needs "colors": your own values, "from": one or two key colors, or "set": ' + Object.keys(SETS).join(', '));
  if (c.strict !== undefined) p = { ...p, strict: !!c.strict }; if (c.name && !src.length) p = { ...p, name: String(c.name).slice(0, 40) };
  let d = { ...doc, palette: p }, given = null; if (c.map) { given = {}; const used = GM().colorsOf(doc).map(x => x.color); for (const [a, b] of Object.entries(c.map)) { const f = C.color(a), t = pick(p, b); if (!used.includes(f)) fail(`Nothing has the color ${a}. Colors in use: ${used.slice(0, 16).join(', ')}`); if (!has(p, t)) fail(`${b} is not in the palette "${p.name}"`); given[f] = t; } }
  if (p.strict || c.snap || given) { const s = p.strict || c.snap ? snapMap(d, p, given) : { m: new Map(Object.entries(given)), far: [] }; d = paint(d, s.m); note.push(s.m.size ? `${s.m.size} color${s.m.size > 1 ? 's' : ''} of the model moved to the palette: ${[...s.m].slice(0, 8).map(([a, b]) => a + ' to ' + b).join(', ')}` : 'every color of the model is in it already'); if (s.far.length) note.push(`Clearly different now: ${s.far.slice(0, 4).join('; ')}. Choose another with "map":{"${[...s.m][0][0]}":"..."}`); }
  return { doc: d, sel: {}, info: { note: `Palette "${p.name}", ${p.colors.length} colors: ${note.join('. ')}`, palette: p.colors } };
}
/* after any other command: new colors go to the nearest one of a strict palette */
function after(r) { const p = r.doc.palette; if (!p || !p.strict) return r; const { m } = snapMap(r.doc, p); if (!m.size) return r; const t = `Strict palette "${p.name}": ${[...m].slice(0, 6).map(([a, b]) => a + ' became ' + b).join(', ')}`; return { ...r, doc: paint(r.doc, m), info: { ...r.info, note: r.info && r.info.note ? r.info.note + '. ' + t : t } }; }
const load = p => { if (!p || !Array.isArray(p.colors)) return null; const l = [...new Set(p.colors.filter(x => /^#[0-9a-f]{6}$/.test(x)))].slice(0, 256); if (l.length < 2) return null; const names = {}; for (const k in p.names || {}) if (l.includes(k)) names[k] = String(p.names[k]).slice(0, 40); return { name: String(p.name || 'Palette').slice(0, 40), kind: ['colors', 'from', 'set'].includes(p.kind) ? p.kind : 'colors', colors: l, ...(Object.keys(names).length ? { names } : {}), strict: p.strict !== false }; };
const describe = doc => { const p = doc.palette; return p ? [`PALETTE "${p.name}"${p.strict ? ', strict: only these colors, others move to the nearest' : ', not strict'}: ${p.colors.slice(0, 64).map(h => h + (p.names && p.names[h] ? ` (${p.names[h]})` : '')).join(' ')}${p.colors.length > 64 ? ' and more' : ''}`] : []; };
/* ---------- the shared texture ---------- */
const CELL = 8;
/* one field for each color, in the order of the palette from the top left (the PNG writer takes rows from below), so all models with this palette use the very same picture */
function atlas(doc) {
  const p = doc.palette, l = p ? p.colors : [...new Set(GM().colorsOf(doc).map(x => x.color))].sort(), side = Math.max(2, 2 ** Math.ceil(Math.log2(Math.ceil(Math.sqrt(l.length))))), px = side * CELL, color = new Uint8Array(4 * px * px); for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) { const k = Math.floor(y / CELL) * side + Math.floor(x / CELL), i = 4 * ((px - 1 - y) * px + x), q = rgb(l[Math.min(k, l.length - 1)]); color[i] = q[0]; color[i + 1] = q[1]; color[i + 2] = q[2]; color[i + 3] = 255; }
  const at = new Map(l.map((h, k) => [h, [(k % side + .5) / side, (Math.floor(k / side) + .5) / side]])); return { px, color, colors: l, at: h => at.get(h) || at.get(nearest(h, l).c) };
}
/* palette files other programs read: one value a line, and GIMP's list */
const files = p => [['palette.hex', p.colors.map(h => h.slice(1)).join('\n') + '\n'], ['palette.gpl', `GIMP Palette\nName: ${p.name.replace(/[\r\n]/g, ' ')}\nColumns: 8\n#\n${p.colors.map(h => rgb(h).map(x => String(x).padStart(3)).join(' ') + '\t' + (p.names && p.names[h] || h)).join('\n')}\n`]];
root.Palette = { command, after, load, describe, atlas, files, SETS, HARMONY, lab, lch, from, apart, nearest, row, grow }; if (typeof module !== 'undefined' && module.exports) module.exports = root.Palette;
})(typeof globalThis !== 'undefined' ? globalThis : this);
