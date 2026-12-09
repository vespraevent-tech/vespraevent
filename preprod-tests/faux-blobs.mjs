/* faux Netlify Blobs en mémoire (tests locaux uniquement) — journalise chaque écriture */
export const magasins = globalThis.__fauxMagasins ||= new Map();
export const journal = globalThis.__fauxJournal ||= [];     /* {store, op, key} pour set/setJSON/delete/deleteAll */
let n = 0;
class FauxStore {
  constructor(nom) { this.name = nom; if (!magasins.has(nom)) magasins.set(nom, new Map()); this.m = magasins.get(nom); }
  async get(k, o = {}) { const e = this.m.get(k); if (!e) return null; return o.type === 'json' ? JSON.parse(e.v) : e.v; }
  async getWithMetadata(k, o = {}) { const e = this.m.get(k); if (!e) return null; return { data: o.type === 'json' ? JSON.parse(e.v) : e.v, etag: e.etag, metadata: e.meta }; }
  async getMetadata(k) { const e = this.m.get(k); return e ? { etag: e.etag, metadata: e.meta } : null; }
  async set(k, v, o = {}) {
    journal.push({ store: this.name, op: 'set', key: k });
    const e = this.m.get(k);
    if (o.onlyIfNew && e) return { modified: false };
    if (o.onlyIfMatch && (!e || e.etag !== o.onlyIfMatch)) return { modified: false };
    const etag = 'e' + (++n); this.m.set(k, { v: typeof v === 'string' ? v : (v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? (v instanceof ArrayBuffer ? Buffer.from(new Uint8Array(v)) : Buffer.from(v.buffer, v.byteOffset, v.byteLength)).toString('latin1') : String(v)), etag, meta: o.metadata || {} }); return { modified: true, etag };
  }
  async setJSON(k, v, o) { return this.set(k, JSON.stringify(v), o); }
  async delete(k) { journal.push({ store: this.name, op: 'delete', key: k }); this.m.delete(k); }
  async deleteAll() { journal.push({ store: this.name, op: 'deleteAll', key: '*' }); this.m.clear(); }
  async getListIterator() { throw new Error('non utilisé'); }
  async list(o = {}) { const p = o.prefix || ''; return { blobs: [...this.m.entries()].filter(([k]) => k.startsWith(p)).map(([key, e]) => ({ key, etag: e.etag })).sort((a, b) => a.key < b.key ? -1 : 1), directories: [] }; }
}
export function getStore(entree) { return new FauxStore(typeof entree === 'string' ? entree : entree.name); }
