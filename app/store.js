/* Projects. This device's copy (IndexedDB) is written first and always works; a private copy in the
   page's database follows, so the same projects open on the person's other devices. */
(function (root) {
'use strict';
const CH = 200000, META = ['id', 'name', 'updated', 'thumb', 'parts', 'ver', 'n', 'deleted'];
class Store {
  constructor() { this.mem = new Map(); this.idb = null; this.cloud = null; this.busy = new Map(); this.onlist = () => { }; this.state = 'local'; }
  async open() {
    try { this.idb = await new Promise((ok, no) => { const r = indexedDB.open('marfa', 1); r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'id' }); r.result.createObjectStore('body', { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked')); setTimeout(() => no(new Error('slow')), 3000); }); for (const m of await this.all('meta')) this.mem.set(m.id, m); } catch (e) { this.idb = null; this.bodies = new Map(); }
  }
  tx(s, mode, f) { return new Promise((ok, no) => { const t = this.idb.transaction(s, mode), r = f(t.objectStore(s)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error || new Error('Could not write to this device')); }); }
  all(s) { return this.tx(s, 'readonly', o => o.getAll()); }
  async putMeta(m) { this.mem.set(m.id, m); if (this.idb) await this.tx('meta', 'readwrite', o => o.put(m)); }
  async putBody(id, text) { if (this.idb) await this.tx('body', 'readwrite', o => o.put({ id, text })); else this.bodies.set(id, text); }
  list() { return [...this.mem.values()].filter(m => !m.deleted).sort((a, b) => b.updated - a.updated); }
  static id() { return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  /* m: {id,name,thumb,parts}; text: the model as JSON */
  async save(m, text) { const old = this.mem.get(m.id) || {}, r = { ...old, ...m, updated: Date.now(), dirty: true, local: true, deleted: false }; await this.putBody(m.id, text); await this.putMeta(r); this.later(m.id); return r; }
  async rename(id, name) { const m = this.mem.get(id); if (!m) return; await this.putMeta({ ...m, name, updated: Date.now(), dirty: true }); this.onlist(); this.later(id, 300); }
  async remove(id) { const m = this.mem.get(id); if (!m) return; await this.putMeta({ ...m, deleted: true, thumb: '', updated: Date.now(), dirty: true }); if (this.idb) await this.tx('body', 'readwrite', o => o.delete(id)); this.onlist(); this.later(id, 100); }
  async body(id) { // newest copy of a project's model
    const m = this.mem.get(id); if (m && m.local) { const r = this.idb ? await this.tx('body', 'readonly', o => o.get(id)) : { text: this.bodies.get(id) }; if (r && r.text) return r.text; }
    if (!m || !m.ver || !this.cloud) throw new Error('This project is on another device and has not arrived yet'); const text = await this.pull(m); await this.putBody(id, text); await this.putMeta({ ...this.mem.get(id), local: true }); return text; }
  async copy(id, name) { const m = this.mem.get(id), t = await this.body(id); const n = { id: Store.id(), name, thumb: m.thumb, parts: m.parts }; await this.save(n, t); this.onlist(); return n; }
  /* ---- private copy in the page's database ---- */
  async connect() {
    if (!root.claude?.use) return; let db, user; try { [db, user] = await Promise.all([root.claude.use('db'), root.claude.use('user')]); } catch (e) { return; } const uid = user && await user.id(); if (!db || !uid) return; this.cloud = { m: db.collection('data/users/' + uid), b: db.collection('data/users/' + uid + '/lists/models') }; if (this.onlog) this.onlog(db.collection('data/users/' + uid + '/lists/asklog'));
    this.cloud.m.onSnapshot(s => this.merge(s), () => { this.state = 'local'; this.cloud = null; this.onlist(); });
  }
  async merge(s) {
    if (s.metadata.fromCache || s.metadata.hasPendingWrites) return; this.state = 'synced';
    for (const d of s.docs) { const r = d.data(), l = this.mem.get(d.id); if (!r || typeof r.name !== 'string' || !Number.isFinite(r.updated)) continue; if (l && l.ver === r.ver && l.seen === r.updated) continue;
      if (l && l.dirty) continue; /* settled when that project is next pushed */ if (!l && r.deleted) continue; const same = l && l.ver === r.ver; await this.putMeta({ ...Object.fromEntries(META.map(k => [k, r[k]])), id: d.id, seen: r.updated, dirty: false, local: !!(same && l.local) }); if (!same && this.onnewer && l) this.onnewer(d.id); }
    this.onlist(); for (const m of this.mem.values()) if (m.dirty) this.later(m.id, 1500);
  }
  async pull(m) { const parts = []; for (let i = 0; i < m.n; i++) { const d = await this.cloud.b.doc(`${m.id}~${m.ver}~${i}`).get(); if (!d.exists) throw new Error('This project is still arriving from your other device. Try again in a moment'); parts.push(d.data().t); } return parts.join(''); }
  later(id, ms = 5000) { if (!this.cloud) return; const b = this.busy.get(id) || {}; clearTimeout(b.t); b.t = setTimeout(() => this.push(id), ms); this.busy.set(id, b); }
  async push(id) {
    const b = this.busy.get(id) || {}; if (b.on) { b.again = true; return; } b.on = true; this.busy.set(id, b);
    try {
      let m = this.mem.get(id); if (!m || !m.dirty || !this.cloud) return; const ref = this.cloud.m.doc(id), cur = await ref.get(), r = cur.exists ? cur.data() : null;
      if (r && r.updated !== m.seen && r.ver !== m.ver && !m.deleted && !r.deleted) { // changed on two devices: keep both
        const text = await this.body(id), n = Store.id(); await this.putBody(n, text); await this.putMeta({ id: n, name: m.name + ' (this device)', thumb: m.thumb, parts: m.parts, updated: m.updated, dirty: true, local: true }); await this.putMeta({ ...Object.fromEntries(META.map(k => [k, r[k]])), id, seen: r.updated, dirty: false, local: false }); this.onfork && this.onfork(id, n); this.onlist(); this.later(n, 100); return; }
      const stamp = m.updated, clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
      if (m.deleted) { await ref.set({ name: m.name, updated: m.updated, deleted: true, ver: 'x' }); for (let i = 0; i < (r && r.n || 0); i++) await this.cloud.b.doc(`${id}~${r.ver}~${i}`).delete(); await this.putMeta({ ...this.mem.get(id), dirty: false, seen: m.updated, ver: 'x' }); return; }
      const text = await this.body(id), n = Math.ceil(text.length / CH), ver = stamp.toString(36); if (n > 12) { this.state = 'big'; return; }
      for (let i = 0; i < n; i++) await this.cloud.b.doc(`${id}~${ver}~${i}`).set({ t: text.slice(i * CH, (i + 1) * CH) });
      await ref.set(clean({ name: m.name, updated: stamp, thumb: m.thumb || '', parts: m.parts || 0, ver, n, deleted: false }));
      if (r && r.ver && r.ver !== ver) for (let i = 0; i < (r.n || 0); i++) await this.cloud.b.doc(`${id}~${r.ver}~${i}`).delete();
      const now = this.mem.get(id); await this.putMeta({ ...now, ver, n, seen: stamp, dirty: now.updated !== stamp }); if (now.updated !== stamp) b.again = true; this.state = 'synced';
    } catch (e) { this.state = e && e.code === 'quota_exceeded' ? 'full' : 'local'; b.fail = (b.fail || 0) + 1; if (b.fail < 4) setTimeout(() => this.later(id, 8000 * b.fail), 0); }
    finally { b.on = false; if (b.again) { b.again = false; this.later(id, 3000); } this.onlist(); }
  }
}
root.Store = Store;
})(window);
