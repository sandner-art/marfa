/* The record of what was asked, what Claude answered, what ran and what failed. Kept on this device, with a private
   copy in the page's database. One entry per request; format 1 is meant to be read by people and by test scripts. */
(function (root) {
'use strict';
const KEEP = 80, CUT = 60000, cut = s => typeof s === 'string' && s.length > CUT ? s.slice(0, CUT) + ' …cut' : s;
class AskLog {
  constructor() { this.mem = []; this.idb = null; this.cloud = null; }
  async open() { try { this.idb = await new Promise((ok, no) => { const r = indexedDB.open('marfa-log', 1); r.onupgradeneeded = () => r.result.createObjectStore('log', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); setTimeout(() => no(new Error('slow')), 3000); }); this.mem = (await this.tx('readonly', o => o.getAll())).sort((a, b) => b.at - a.at); } catch (e) { this.idb = null; } }
  tx(mode, f) { return new Promise((ok, no) => { const t = this.idb.transaction('log', mode), r = f(t.objectStore('log')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }); }
  async connect(col) { this.cloud = col; try { const s = await col.get(), have = new Set(this.mem.map(e => e.id)), there = new Set(); for (const d of s.docs) { there.add(d.id); const t = d.data().t; if (have.has(d.id) || typeof t !== 'string') continue; try { const e = JSON.parse(t); if (e && e.v === 1 && Array.isArray(e.rounds)) this.mem.push(e); } catch (x) { } } this.mem.sort((a, b) => b.at - a.at); for (const e of this.mem.slice(0, KEEP)) if (!there.has(e.id)) this.up(e); } catch (e) { } }
  up(e) { if (!this.cloud) return; let t = JSON.stringify(e); if (t.length > 190000) t = JSON.stringify({ ...e, start: undefined, rounds: e.rounds.map(r => ({ ...r, scene: undefined, answer: r.answer && r.answer.slice(0, 20000), ran: r.ran.length > 60 ? r.ran.slice(0, 60) : r.ran })) }); if (t.length < 240000) Promise.resolve(this.cloud.doc(e.id).set({ t, at: e.at })).catch(() => { }); }
  async put(e) { e = JSON.parse(JSON.stringify(e)); for (const r of e.rounds) { r.scene = cut(r.scene); r.answer = cut(r.answer); } this.mem = [e, ...this.mem.filter(x => x.id !== e.id)]; const old = this.mem.splice(KEEP); try { if (this.idb) await this.tx('readwrite', o => { old.forEach(x => o.delete(x.id)); return o.put(e); }); } catch (x) { } this.up(e); if (this.cloud) for (const x of old) Promise.resolve(this.cloud.doc(x.id).delete()).catch(() => { }); }
  async clear() { const l = this.mem; this.mem = []; try { if (this.idb) await this.tx('readwrite', o => o.clear()); } catch (e) { } if (this.cloud) for (const x of l) Promise.resolve(this.cloud.doc(x.id).delete()).catch(() => { }); }
}
root.AskLog = AskLog;
})(window);
