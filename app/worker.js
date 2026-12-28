/* Runs heavy commands away from the interface. */
importScripts('core.js', 'solid.js', 'boolean.js', 'graft.js', 'game.js', 'joins.js', 'rig.js', 'mech.js', 'decals.js', 'curved.js', 'recess.js', 'print.js', 'lames.js', 'headdata.js', 'face.js', 'fender.js', 'flow.js', 'fit.js', 'crease.js', 'light.js', 'export.js', 'bake.js', 'outline.js');
/* the textures of a scene, a quick version first; or a whole game pack with them */
async function detail(id, b) {
  const G = Game.parts(b.doc); (b.known || []).forEach((r, i) => r && G[i] && Game.learn(G[i].p, G[i].src, r)); const post = (t, more) => { const u = Game.uvs(b.doc); postMessage({ id, ...more, tex: { px: t.px, color: t.color, normal: t.normal, orm: t.orm, mask: t.mask, light: t.light, notes: t.notes, mm: t.mm, us: u.us, pack: u.pack } }, [t.color.buffer, t.normal.buffer, t.orm.buffer, t.mask.buffer, ...(t.light ? [t.light.buffer] : [])]); };
  if (b.uvs) { const u = Game.uvs(b.doc); postMessage({ id, uvs: u.us }); return; }
  if (b.pack) { const z = await Exporter.gamePack(b.doc, ...b.pack, b.px ? Bake.bake(b.doc, { px: b.px }) : null, b.tiled); postMessage({ id, zip: z }, [z.buffer]); return; }
  b.px.forEach((px, i) => post(Bake.bake(b.doc, { px, rays: b.rays || (i < b.px.length - 1 ? 12 : 32) }), { more: i < b.px.length - 1 }));
}
onmessage = e => { const { id, doc, cmd, join, bake, outline } = e.data; if (outline) { try { postMessage({ id, outline: Outline.compare(outline.m, doc, outline.cam) }); } catch (x) { postMessage({ id, error: x.message }); } return; } if (bake) { detail(id, bake).catch(x => postMessage({ id, error: x.message })); return; } if (join) { postMessage({ id, woven: Joins.weave(join.host, join.kids) }); return; } try { const r = Core.apply(doc, cmd); postMessage({ id, part: r.doc.parts.find(p => p.id === r.sel.part), left: r.doc.parts.map(p => p.id), info: r.info }); } catch (x) { postMessage({ id, error: x.message }); } };
