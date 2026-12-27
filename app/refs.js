/* Reference pictures for a project: drawings, photos or blueprint sheets that Claude sees with every request.
   They are made small first and stay on this device; the project file and the log do not contain them. */
(function (root) {
'use strict';
const MOST = 4, SIDE = 1600;
class Refs {
  constructor() { this.idb = null; this.mem = new Map(); this.id = null; this.list = []; this.onchange = () => { }; }
  async open() { try { this.idb = await new Promise((ok, no) => { const r = indexedDB.open('marfa-refs', 1); r.onupgradeneeded = () => r.result.createObjectStore('refs', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); setTimeout(() => no(new Error('slow')), 3000); }); } catch (e) { this.idb = null; } }
  tx(mode, f) { return new Promise((ok, no) => { const t = this.idb.transaction('refs', mode), r = f(t.objectStore('refs')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }); }
  /* the pictures of another project */
  async show(id) {
    if (id === this.id) return; this.id = id; this.set([]); let l = this.mem.get(id);
    if (!l && this.idb) try { const r = await this.tx('readonly', o => o.get(id)); l = r && r.list; } catch (e) { }
    if (this.id === id && l && l.length && !this.list.length) this.set(l);
  }
  set(l) { this.list.forEach(x => URL.revokeObjectURL(x.url)); this.list = l.map(x => ({ blob: x.blob, name: x.name, url: URL.createObjectURL(x.blob) })); this.onchange(); }
  async keep(l) { const id = this.id; l = l.map(({ blob, name }) => ({ blob, name })); this.set(l); this.mem.set(id, l); if (this.idb) try { await this.tx('readwrite', o => l.length ? o.put({ id, list: l }) : o.delete(id)); } catch (e) { } }
  /* returns what could not be added, in words */
  async add(files) {
    const id = this.id, o = [], bad = []; let over = 0;
    for (const f of files) { if (!/^image\//.test(f.type)) { bad.push(f.name || 'A file'); continue; } if (this.list.length + o.length >= MOST) { over++; continue; } try { o.push({ blob: await small(f), name: String(f.name || 'Picture').slice(0, 60) }); } catch (e) { bad.push(f.name || 'A picture'); } }
    if (this.id !== id) return ''; if (o.length) await this.keep(this.list.concat(o));
    return [bad.length ? `${bad.join(', ')} could not be read as a picture` : '', over ? `${MOST} pictures are the most for one project` : ''].filter(Boolean).join('. ');
  }
  remove(x) { return this.keep(this.list.filter(y => y !== x)); }
  /* pictures of projects that no longer exist */
  async prune(ids) { if (!this.idb) return; try { const have = await this.tx('readonly', o => o.getAllKeys()), gone = have.filter(k => !ids.has(k)); if (gone.length) await this.tx('readwrite', o => { gone.forEach(k => o.delete(k)); }); } catch (e) { } }
}
/* upright, on white, at most SIDE long */
async function small(f) {
  const u = URL.createObjectURL(f); try {
    const i = new Image(); i.src = u; await i.decode(); const w = i.naturalWidth || 1024, h = i.naturalHeight || 1024, k = Math.min(1, SIDE / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('empty')), 'image/jpeg', .9));
  } finally { URL.revokeObjectURL(u); }
}
root.Refs = Refs;
})(window);
