// Simula D1 (con SQLite) y KV (con un Map) para probar el Worker sin Cloudflare.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const LEGACY = `CREATE TABLE letters (id TEXT PRIMARY KEY, space TEXT NOT NULL DEFAULT 'bei', kind TEXT NOT NULL, year INTEGER, date TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '', name TEXT NOT NULL DEFAULT '', icon TEXT NOT NULL DEFAULT '', theme TEXT NOT NULL DEFAULT 'cumple',
  seal TEXT NOT NULL DEFAULT 'corazon', orientation TEXT NOT NULL DEFAULT 'horizontal', body TEXT NOT NULL DEFAULT '[]',
  has_photo INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL);
  CREATE TABLE attempts (ip TEXT NOT NULL, ts INTEGER NOT NULL);`;

export function makeEnv(extra = {}, { legacy = false } = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec(legacy ? LEGACY : readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const D1 = {
    prepare(sql) {
      let args = [];
      const st = {
        bind(...a) { args = a; return st; },
        async all() { return { results: db.prepare(sql).all(...args) }; },
        async first() { return db.prepare(sql).get(...args) ?? null; },
        async run() { const r = db.prepare(sql).run(...args); return { success: true, meta: { changes: Number(r.changes) } }; },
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
    DB: D1, PHOTOS: KV, _store: store, _db: db,
    BEI_CODE: 'mi-codigo-secreto', ADMIN_PASSWORD: 'admin-pass-123',
    ALLOWED_ORIGINS: 'https://acruzdb.github.io',
    ...extra,
  };
}
