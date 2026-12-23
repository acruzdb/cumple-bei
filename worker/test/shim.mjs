// Simula D1 (con SQLite) y KV (con un Map) para probar el Worker sin Cloudflare.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function makeEnv(extra = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const D1 = {
    prepare(sql) {
      let args = [];
      const st = {
        bind(...a) { args = a; return st; },
        async all() { return { results: db.prepare(sql).all(...args) }; },
        async first() { return db.prepare(sql).get(...args) ?? null; },
        async run() { db.prepare(sql).run(...args); return { success: true }; },
      };
      return st;
    },
  };
  const store = new Map();
  const KV = {
    async get(k) { return store.has(k) ? store.get(k).slice(0) : null; },
    async put(k, v) { store.set(k, v instanceof ArrayBuffer ? v : new TextEncoder().encode(v).buffer); },
    async delete(k) { store.delete(k); },
  };
  return {
    DB: D1, PHOTOS: KV, _store: store,
    BEI_CODE: 'mi-codigo-secreto', ADMIN_PASSWORD: 'admin-pass-123',
    ALLOWED_ORIGINS: 'https://acruzdb.github.io',
    ...extra,
  };
}
