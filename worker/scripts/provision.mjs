// Prepara en Cloudflare lo que necesita el servidor (una sola vez; es idempotente):
//  - subdominio workers.dev (si la cuenta aún no tiene)
//  - base de datos D1 "cumple-bei"
//  - almacén KV "cumple-bei-photos"
// y escribe sus identificadores en wrangler.toml (solo en el entorno de despliegue).
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';

const { CLOUDFLARE_API_TOKEN: TOKEN, CLOUDFLARE_ACCOUNT_ID: ACCOUNT } = process.env;
if (!TOKEN || !ACCOUNT) { console.error('Faltan CLOUDFLARE_API_TOKEN o CLOUDFLARE_ACCOUNT_ID'); process.exit(1); }

// se ejecuta fuera de la carpeta con wrangler.toml para que no mezcle nombres
const wr = (...args) => execFileSync('npx', ['--yes', 'wrangler@4', ...args], { cwd: tmpdir(), encoding: 'utf8', env: process.env });
const parseJson = out => { const i = out.search(/[\[{]/); return JSON.parse(out.slice(i)); };

async function cf(path, init = {}) {
  const r = await fetch('https://api.cloudflare.com/client/v4' + path, {
    ...init, headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  return r.json().catch(() => ({}));
}

// 1. subdominio workers.dev
const sub = await cf(`/accounts/${ACCOUNT}/workers/subdomain`);
if (!sub?.result?.subdomain) {
  const name = 'bei-' + randomBytes(3).toString('hex');
  const made = await cf(`/accounts/${ACCOUNT}/workers/subdomain`, { method: 'PUT', body: JSON.stringify({ subdomain: name }) });
  console.log(made.success ? `Subdominio workers.dev creado: ${name}` : 'No se pudo crear el subdominio: ' + JSON.stringify(made.errors));
} else console.log('Subdominio workers.dev ya existe');

// 2. D1
const listD1 = () => parseJson(wr('d1', 'list', '--json'));
let db = listD1().find(d => d.name === 'cumple-bei');
if (!db) { console.log('Creando base de datos D1…'); wr('d1', 'create', 'cumple-bei'); db = listD1().find(d => d.name === 'cumple-bei'); }
if (!db) throw new Error('No encuentro la base de datos D1 tras crearla');

// 3. KV
const listKV = () => parseJson(wr('kv', 'namespace', 'list'));
let kv = listKV().find(k => String(k.title).endsWith('cumple-bei-photos'));
if (!kv) { console.log('Creando almacén KV…'); wr('kv', 'namespace', 'create', 'cumple-bei-photos'); kv = listKV().find(k => String(k.title).endsWith('cumple-bei-photos')); }
if (!kv) throw new Error('No encuentro el almacén KV tras crearlo');

// 4. wrangler.toml
let toml = readFileSync('wrangler.toml', 'utf8');
const d1Id = db.uuid || db.id;
if (!d1Id || !kv.id) throw new Error('Faltan identificadores de D1 o KV');
const before = toml;
toml = toml.replace('database_id = "__D1_ID__"', `database_id = "${d1Id}"`).replace('id = "__KV_ID__"', `id = "${kv.id}"`);
if (toml === before || toml.includes('__D1_ID__') || toml.includes('__KV_ID__')) throw new Error('No pude rellenar wrangler.toml');
writeFileSync('wrangler.toml', toml);
console.log('Recursos listos.');
