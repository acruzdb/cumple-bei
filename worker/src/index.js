// ============================================================
// Servidor de "El correo de Bei"
//  - /api/login          código de Bei -> sesión
//  - /api/data           cartas ya desbloqueadas (la fecha se comprueba AQUÍ)
//  - /api/photo/:id/:pid foto de una postal (solo si ya se puede abrir)
//  - /admin              panel privado para escribir cartas (contraseña)
//  - /api/admin/*        API del panel
//  - cualquier otra ruta: la web estática (vista previa)
// ============================================================
import { adminPage } from './admin.js';

const TZ = 'Europe/Madrid';
const SPACE = 'bei';
const MAX_PHOTO = 4 * 1024 * 1024;
const THEMES = ['cumple', 'ano-nuevo', 'san-valentin', 'navidad', 'aniversario'];
const SEALS = ['corazon', 'estrella', 'lazo', 'copo', 'anillo'];
const ORIENT = ['horizontal', 'vertical'];
const OCCASIONS = ['ano-nuevo', 'san-valentin', 'aniversario', 'navidad', 'otras'];
const STATUSES = ['draft', 'published'];
const PID = /^[a-z0-9]{4,12}$/;
const MAX_PIECES = 10;
const GIFT_ITEMS = ['gorro-navidad', 'gorro-fiesta', 'gafas', 'corona-flores', 'lazo'];
const PETS = ['planta', 'pato', 'casita', 'bebe'];

/* ---------- utilidades ---------- */
export const todayMadrid = () => new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(new Date());

function daysUntil(dateStr, today) {
  const [y1, m1, d1] = dateStr.split('-').map(Number);
  const [y2, m2, d2] = today.split('-').map(Number);
  return Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y2, m2 - 1, d2)) / 86400000);
}

const enc = new TextEncoder();
async function hmacHex(key, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
  return [...sig].map(b => b.toString(16).padStart(2, '0')).join('');
}
function safeEqual(a, b) {
  a = String(a || ''); b = String(b || '');
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
const bearer = req => (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();

function corsHeaders(req, env) {
  const origin = req.headers.get('Origin');
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const h = { 'Vary': 'Origin' };
  if (origin && allowed.includes(origin)) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
    h['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
    h['Access-Control-Max-Age'] = '86400';
  }
  return h;
}
const SEC = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};
function json(data, status, req, env, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SEC, ...corsHeaders(req, env), ...extra },
  });
}

/* ---------- límite de intentos de código/contraseña ---------- */
async function tooManyAttempts(env, ip) {
  const since = Date.now() - 15 * 60 * 1000;
  await env.DB.prepare('DELETE FROM attempts WHERE ts < ?').bind(since).run();
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM attempts WHERE ip = ? AND ts >= ?').bind(ip, since).first();
  return (row?.n || 0) >= 10;
}
const recordFail = (env, ip) => env.DB.prepare('INSERT INTO attempts (ip, ts) VALUES (?, ?)').bind(ip, Date.now()).run();

/* ---------- autenticación ---------- */
async function beiToken(env) { return hmacHex(String(env.BEI_CODE || ''), 'bei-session-v1'); }
async function isBei(req, url, env) {
  if (!env.BEI_CODE) return false;
  const t = bearer(req) || url.searchParams.get('t') || '';
  return safeEqual(t, await beiToken(env));
}
function isAdmin(req, env) {
  if (!env.ADMIN_PASSWORD) return false;
  return safeEqual(bearer(req), env.ADMIN_PASSWORD);
}


/* ---------- filas y piezas ---------- */
// Cada cumpleaños / fecha especial tiene una lista de piezas: postales (con foto)
// y cartas (con texto), en el orden en que se ven sobre la mesa.
const parseList = s => { try { const a = JSON.parse(s); return Array.isArray(a) ? a : []; } catch { return []; } };
const parsePieces = s => parseList(s).filter(p => p && PID.test(p.pid || '') && (p.type === 'postal' || p.type === 'carta'));
const isComplete = p => (p.type === 'carta' ? Array.isArray(p.body) && p.body.length > 0 : !!p.photo);
const pubPiece = p => ({
  pid: p.pid, type: p.type, title: p.title || '', text: p.text || '', orientation: p.orientation || 'horizontal',
  body: p.type === 'carta' ? p.body : [], sign: p.type === 'carta' ? String(p.sign || '') : '', style: p.type === 'carta' ? (p.style || DEFAULT_STYLE) : DEFAULT_STYLE, photo: p.type === 'postal' && !!p.photo,
});
const isOpen = (row, today) => row.status === 'published' && row.date <= today;
const photoKey = (id, pid) => `photo:${id}:${pid}`;

/* ---------- migración: del modelo antiguo (una carta + una foto) al de piezas ---------- */
const migrated = new WeakSet();
async function ensureSchema(env) {
  if (migrated.has(env.DB)) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS opens (id TEXT NOT NULL, pid TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (id, pid))').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, created INTEGER NOT NULL)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS pet (space TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS gifts (id TEXT PRIMARY KEY, space TEXT NOT NULL DEFAULT \'bei\', item TEXT NOT NULL, note TEXT NOT NULL DEFAULT \'\', date TEXT NOT NULL, created INTEGER NOT NULL)').run();
  const { results: cols } = await env.DB.prepare('PRAGMA table_info(letters)').all();
  const have = new Set(cols.map(c => c.name));
  if (!have.has('pieces')) await env.DB.prepare('ALTER TABLE letters ADD COLUMN pieces TEXT').run();
  if (!have.has('status')) await env.DB.prepare("ALTER TABLE letters ADD COLUMN status TEXT NOT NULL DEFAULT 'published'").run();
  if (!have.has('occasion')) await env.DB.prepare("ALTER TABLE letters ADD COLUMN occasion TEXT NOT NULL DEFAULT 'otras'").run();
  const { results } = await env.DB.prepare('SELECT * FROM letters WHERE pieces IS NULL').all();
  for (const r of results) {
    const pieces = [];
    if (r.has_photo) {
      const buf = await env.PHOTOS.get('photo:' + r.id, { type: 'arrayBuffer' });
      if (buf) {
        await env.PHOTOS.put(photoKey(r.id, 'postal01'), buf);
        pieces.push({ pid: 'postal01', type: 'postal', title: '', text: '', orientation: r.orientation === 'vertical' ? 'vertical' : 'horizontal', body: [], photo: true });
      }
    }
    const body = parseList(r.body);
    if (body.length) pieces.push({ pid: 'carta01', type: 'carta', title: r.title || '', text: '', orientation: 'horizontal', body, photo: false });
    const occasion = OCCASIONS.includes(r.theme) ? r.theme : 'otras';
    const res = await env.DB.prepare("UPDATE letters SET pieces = ?, status = 'published', occasion = ? WHERE id = ? AND pieces IS NULL")
      .bind(JSON.stringify(pieces), r.kind === 'special' ? occasion : 'otras', r.id).run();
    void res;
    if (r.has_photo) await env.PHOTOS.delete('photo:' + r.id);
  }
  migrated.add(env.DB);
}

const bad = m => { const e = new Error(m); e.status = 400; return e; };

const STYLE_OPTIONS = {
  font: ['clasica', 'manuscrita', 'caligrafica', 'maquina', 'elegante'],
  paper: ['pergamino', 'papiro', 'papel', 'rayado', 'kraft', 'noche'],
  ink: ['', 'azul', 'sepia', 'granate', 'verde', 'violeta'],
  decor: ['', 'marco', 'esquinas', 'corazones', 'estrellas', 'flores'],
  sticker: ['', '🌹', '🌻', '⭐', '🦋', '🍀', '☕', '💌', '🕊️', '🌙'],
  size: ['s', 'm', 'l'],
};
const DEFAULT_STYLE = { font: 'clasica', paper: 'pergamino', ink: '', decor: '', sticker: '', size: 'm', cap: true };
function cleanStyle(input) {
  const o = { ...DEFAULT_STYLE };
  if (!input || typeof input !== 'object') return o;
  for (const k of Object.keys(STYLE_OPTIONS)) if (STYLE_OPTIONS[k].includes(input[k])) o[k] = input[k];
  o.cap = input.cap !== false;
  return o;
}
function cleanPieces(input, existing) {
  if (!Array.isArray(input) || input.length > MAX_PIECES) throw bad('Las piezas no son válidas (máximo ' + MAX_PIECES + ')');
  const prev = new Map(existing.map(p => [p.pid, p]));
  const seen = new Set();
  const str = (v, max) => String(v ?? '').trim().slice(0, max);
  return input.map(p => {
    if (!p || typeof p !== 'object') throw bad('Pieza no válida');
    if (!PID.test(String(p.pid || '')) || seen.has(p.pid)) throw bad('Identificador de pieza no válido');
    seen.add(p.pid);
    if (p.type !== 'postal' && p.type !== 'carta') throw bad('Tipo de pieza no válido');
    const old = prev.get(p.pid);
    const out = { pid: p.pid, type: p.type, title: '', text: '', orientation: 'horizontal', body: [], sign: '', style: { ...DEFAULT_STYLE }, photo: false };
    if (p.type === 'postal') {
      out.text = String(p.text ?? '').trim().slice(0, 300);
      out.orientation = ORIENT.includes(p.orientation) ? p.orientation : 'horizontal';
      out.photo = !!(old && old.type === 'postal' && old.photo);
    } else {
      out.title = str(p.title, 120);
      out.style = cleanStyle(p.style);
      out.sign = String(p.sign ?? '').replace(/\r/g, '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 3).join('\n').slice(0, 120);
      if (!Array.isArray(p.body) || p.body.length > 500) throw bad('El texto de la carta no es válido');
      out.body = p.body.map(x => String(x).slice(0, 5000)).filter(x => x.trim() !== '');
    }
    return out;
  });
}

function cleanLetter(input, id, kind, existing) {
  if (!input || typeof input !== 'object') throw bad('Datos no válidos');
  const str = (v, max) => String(v ?? '').trim().slice(0, max);
  const out = {
    id, kind, year: null, date: '',
    name: str(input.name, 60), icon: str(input.icon, 8),
    occasion: OCCASIONS.includes(input.occasion) ? input.occasion : 'otras',
    theme: THEMES.includes(input.theme) ? input.theme : 'cumple',
    seal: SEALS.includes(input.seal) ? input.seal : 'corazon',
    status: STATUSES.includes(input.status) ? input.status : 'draft',
    pieces: [],
  };
  if (kind === 'birthday') {
    const year = Number(id.slice(1));
    if (!/^y\d{4}$/.test(id) || year < 2026 || year > 2104) throw bad('Año no válido');
    out.year = year;
    out.date = `${year}-08-28`;
    out.occasion = 'otras';
  } else {
    if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(id)) throw bad('Identificador no válido (solo minúsculas, números y guiones)');
    const d = String(input.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) throw bad('La fecha debe ser AAAA-MM-DD');
    out.date = d;
    if (!out.name) throw bad('Falta el nombre de la carta');
  }
  out.pieces = cleanPieces(input.pieces, existing);
  return out;
}

async function putLetter(env, l) {
  await env.DB.prepare(`
    INSERT INTO letters (id, space, kind, year, date, title, name, icon, theme, seal, orientation, body, has_photo, updated_at, pieces, status, occasion)
    VALUES (?1, ?2, ?3, ?4, ?5, '', ?6, ?7, ?8, ?9, 'horizontal', '[]', ?10, ?11, ?12, ?13, ?14)
    ON CONFLICT(id) DO UPDATE SET
      kind=?3, year=?4, date=?5, name=?6, icon=?7, theme=?8, seal=?9, has_photo=?10, updated_at=?11,
      pieces=?12, status=?13, occasion=?14
  `).bind(l.id, SPACE, l.kind, l.year, l.date, l.name, l.icon, l.theme, l.seal, l.pieces.some(p => p.photo) ? 1 : 0,
    Date.now(), JSON.stringify(l.pieces), l.status, l.occasion).run();
}

const adminRow = r => ({
  id: r.id, kind: r.kind, year: r.year, date: r.date, name: r.name, icon: r.icon, occasion: r.occasion || 'otras',
  theme: r.theme, seal: r.seal, status: r.status || 'published', updated: r.updated_at,
  pieces: parsePieces(r.pieces).map(p => ({ ...pubPiece(p), complete: isComplete(p) })),
});

/* ---------- manejador principal ---------- */
export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(notifyNew(env).catch(e => console.error('notify', e && e.message)));
  },
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;

    if (!path.startsWith('/api/') && path !== '/admin') {
      if (env.ASSETS) return env.ASSETS.fetch(req);
      return new Response('Not found', { status: 404 });
    }

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...corsHeaders(req, env), ...SEC } });

    if (path === '/admin') {
      return new Response(adminPage(), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...SEC } });
    }

    try {
      return await route(req, env, url);
    } catch (e) {
      const status = e.status || 500;
      if (status === 500) console.error('error', e && e.message);
      return json({ error: status === 500 ? 'Error del servidor' : e.message }, status, req, env);
    }
  },
};


/* ---------- avisos al móvil (Web Push sin texto: gratis y sin claves que copiar) ---------- */
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uText = str => b64u(enc.encode(str));

/* El par de claves se crea la primera vez y se guarda en la base privada */
async function vapidKeys(env) {
  const row = await env.DB.prepare("SELECT v FROM meta WHERE k = 'vapid'").first();
  if (row) return JSON.parse(row.v);
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = b64u(await crypto.subtle.exportKey('raw', kp.publicKey));
  const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  const v = { pub, jwk };
  await env.DB.prepare("INSERT INTO meta (k, v) VALUES ('vapid', ?) ON CONFLICT(k) DO NOTHING").bind(JSON.stringify(v)).run();
  const again = await env.DB.prepare("SELECT v FROM meta WHERE k = 'vapid'").first();
  return JSON.parse(again.v);
}

async function sendPush(env, endpoint) {
  const keys = await vapidKeys(env);
  const key = await crypto.subtle.importKey('jwk', keys.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64uText(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64uText(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:aviso@cumple-bei.invalid' }));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head + '.' + body));
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `vapid t=${head}.${body}.${b64u(sig)}, k=${keys.pub}`, TTL: '86400', Urgency: 'normal', 'Content-Length': '0' },
  });
  return res.status;
}

/* Manda el aviso a todos los móviles apuntados; los que ya no existen se borran */
export async function pushAll(env) {
  const { results } = await env.DB.prepare('SELECT endpoint FROM push_subs').all();
  let sent = 0;
  for (const r of results) {
    try {
      const st = await sendPush(env, r.endpoint);
      if (st === 404 || st === 410) await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(r.endpoint).run();
      else if (st >= 200 && st < 300) sent++;
    } catch (e) { console.error('push', e && e.message); }
  }
  return { subs: results.length, sent };
}

/* Todo lo que Bei ya puede ver: cartas publicadas y completas cuya fecha ha llegado, y regalos */
async function reachedKeys(env, today) {
  const keys = [];
  const { results } = await env.DB.prepare("SELECT id, pieces FROM letters WHERE space = ? AND status = 'published' AND date <= ?").bind(SPACE, today).all();
  for (const r of results) if (parsePieces(r.pieces).filter(isComplete).length) keys.push(r.id);
  const { results: g } = await env.DB.prepare('SELECT id FROM gifts WHERE space = ? AND date <= ?').bind(SPACE, today).all();
  for (const r of g) keys.push('g:' + r.id);
  return keys;
}
const readPushed = async env => {
  const row = await env.DB.prepare("SELECT v FROM meta WHERE k = 'pushed'").first();
  try { return row ? JSON.parse(row.v) : null; } catch { return null; }
};
const savePushed = (env, list) => env.DB.prepare("INSERT INTO meta (k, v) VALUES ('pushed', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(list)).run();

/* Se ejecuta cada hora: si hay algo nuevo visible para Bei y es de día, se avisa una sola vez */
export async function notifyNew(env, now = new Date()) {
  await ensureSchema(env);
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }).format(now));
  if (hour < 9 || hour >= 23) return { skipped: 'de noche' };
  const sub = await env.DB.prepare('SELECT COUNT(*) AS n FROM push_subs').first();
  if (!sub || !sub.n) return { skipped: 'sin móviles' };
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(now);
  const reached = await reachedKeys(env, today);
  const before = await readPushed(env);
  if (before === null) { await savePushed(env, reached); return { skipped: 'primera vez' }; }
  const fresh = reached.filter(k => !before.includes(k));
  if (!fresh.length) return { skipped: 'nada nuevo' };
  const out = await pushAll(env);
  await savePushed(env, [...new Set([...before, ...reached])]);
  return { fresh: fresh.length, ...out };
}

const getRow = (env, id) => env.DB.prepare('SELECT * FROM letters WHERE id = ? AND space = ?').bind(id, SPACE).first();

async function route(req, env, url) {
  const path = url.pathname;
  const ip = req.headers.get('CF-Connecting-IP') || 'local';
  const today = todayMadrid();

  /* --- Bei: iniciar sesión con el código --- */
  if (path === '/api/login' && req.method === 'POST') {
    if (await tooManyAttempts(env, ip)) return json({ error: 'Demasiados intentos. Espera un rato.' }, 429, req, env);
    let code = '';
    try { code = String((await req.json()).code ?? '').trim(); } catch { /* vacío */ }
    const norm = s => String(s).replace(/\s+/g, '').toLowerCase();
    if (!env.BEI_CODE || !code || !safeEqual(norm(code), norm(env.BEI_CODE))) {
      await recordFail(env, ip);
      return json({ error: 'Código incorrecto' }, 401, req, env);
    }
    return json({ token: await beiToken(env) }, 200, req, env);
  }


  /* --- Bei: apuntar su móvil para recibir avisos --- */
  if (path === '/api/push/key' && req.method === 'GET') {
    if (!(await isBei(req, url, env))) return json({ error: 'No autorizado' }, 401, req, env);
    await ensureSchema(env);
    return json({ key: (await vapidKeys(env)).pub }, 200, req, env);
  }
  if (path === '/api/push/subscribe' && (req.method === 'POST' || req.method === 'DELETE')) {
    if (!(await isBei(req, url, env))) return json({ error: 'No autorizado' }, 401, req, env);
    await ensureSchema(env);
    let endpoint = '';
    try { endpoint = String((await req.json()).endpoint || ''); } catch { /* vacío */ }
    if (!/^https:\/\/[^\s]{10,1000}$/.test(endpoint)) return json({ error: 'Móvil no válido' }, 400, req, env);
    if (req.method === 'DELETE') {
      await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(endpoint).run();
      return json({ ok: true }, 200, req, env);
    }
    // lo que ya existe no cuenta como "nuevo": solo se avisará de lo que llegue a partir de ahora
    if ((await readPushed(env)) === null) await savePushed(env, await reachedKeys(env, today));
    await env.DB.prepare('INSERT INTO push_subs (endpoint, created) VALUES (?, ?) ON CONFLICT(endpoint) DO NOTHING').bind(endpoint, Date.now()).run();
    return json({ ok: true }, 200, req, env);
  }
  if (path === '/api/admin/push-test' && req.method === 'POST') {
    if (!isAdmin(req, env)) return json({ error: 'No autorizado' }, 401, req, env);
    await ensureSchema(env);
    return json(await pushAll(env), 200, req, env);
  }

  /* --- Bei: lo que ya se puede ver (la fecha se comprueba AQUÍ) --- */
  if (path === '/api/data' && req.method === 'GET') {
    if (!(await isBei(req, url, env))) return json({ error: 'No autorizado' }, 401, req, env);
    await ensureSchema(env);
    const { results } = await env.DB.prepare('SELECT * FROM letters WHERE space = ? ORDER BY date').bind(SPACE).all();
    const birthdays = [], special = [];
    for (const r of results) {
      if (r.status !== 'published') continue; // los borradores no existen para Bei
      const reached = r.date <= today;
      const pieces = reached ? parsePieces(r.pieces).filter(isComplete).map(pubPiece) : [];
      if (r.kind === 'birthday') {
        if (!pieces.length) continue;
        birthdays.push({ key: r.id, year: r.year, theme: r.theme, seal: r.seal, pieces });
      } else {
        special.push({
          id: r.id, icon: r.icon, name: r.name, date: r.date, days: daysUntil(r.date, today), occasion: r.occasion || 'otras',
          unlocked: reached, ready: pieces.length > 0, theme: r.theme, seal: r.seal, pieces,
        });
      }
    }
    const { results: giftRows } = await env.DB.prepare('SELECT id, item, note, date FROM gifts WHERE space = ? AND date <= ? ORDER BY date').bind(SPACE, today).all();
    const resetRow = await env.DB.prepare("SELECT v FROM meta WHERE k = 'reset'").first();
    return json({ v: 2, today, birthdays, special, gifts: giftRows, reset: resetRow ? resetRow.v : '' }, 200, req, env);
  }

  /* --- Bei: ha abierto una carta (se anota y, si hay aviso configurado, se avisa) --- */
  if (path === '/api/opened' && req.method === 'POST') {
    if (!(await isBei(req, url, env))) return json({ error: 'No autorizado' }, 401, req, env);
    await ensureSchema(env);
    const b = await req.json().catch(() => ({}));
    const id = String(b.id || ''), pid = String(b.pid || '');
    const row = /^[a-z0-9-]{1,40}$/.test(id) && PID.test(pid) ? await getRow(env, id) : null;
    if (!row || !isOpen(row, today) || !parsePieces(row.pieces).some(p => p.pid === pid)) return json({ error: 'No encontrada' }, 404, req, env);
    const r = await env.DB.prepare('INSERT OR IGNORE INTO opens (id, pid, ts) VALUES (?, ?, ?)').bind(id, pid, Date.now()).run();
    const fresh = (r.meta && r.meta.changes) > 0 || r.changes > 0;
    if (fresh && env.NTFY_TOPIC) {
      const label = row.kind === 'birthday' ? `el cumpleaños de ${row.year}` : `«${row.name}»`;
      try {
        await fetch('https://ntfy.sh/' + encodeURIComponent(env.NTFY_TOPIC), {
          method: 'POST', body: `Bei ha abierto ${label} 💌`, signal: AbortSignal.timeout(3000),
        });
      } catch { /* el aviso es opcional */ }
    }
    return json({ ok: true, fresh }, 200, req, env);
  }

  /* --- Bei: su compañero (se guarda aquí para no perderlo si cambia de móvil) --- */
  if (path === '/api/pet' && (req.method === 'GET' || req.method === 'PUT')) {
    if (!(await isBei(req, url, env))) return json({ error: 'No autorizado' }, 401, req, env);
    await ensureSchema(env);
    if (req.method === 'GET') {
      const row = await env.DB.prepare('SELECT data FROM pet WHERE space = ?').bind(SPACE).first();
      return json({ pet: row ? JSON.parse(row.data) : null }, 200, req, env);
    }
    const b = await req.json().catch(() => null);
    if (!b || !PETS.includes(b.pet)) throw bad('Compañero no válido');
    const num = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
    const clean = {
      pet: b.pet, name: String(b.name || 'Bei').slice(0, 24), mimo: String(b.mimo || '').slice(0, 12),
      racha: num(b.racha, 100000), best: num(b.best, 100000), mimos: num(b.mimos, 1000000), fi: num(b.fi, 1000),
      wear: GIFT_ITEMS.includes(b.wear) ? b.wear : '', u: num(b.u, 1e15),
      seen: (Array.isArray(b.seen) ? b.seen : []).map(x => String(x).slice(0, 40)).filter(x => /^[a-z0-9-]+$/.test(x)).slice(-60),
    };
    await env.DB.prepare('INSERT INTO pet (space, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(space) DO UPDATE SET data = ?2, updated_at = ?3')
      .bind(SPACE, JSON.stringify(clean), Date.now()).run();
    return json({ ok: true }, 200, req, env);
  }

  /* --- Bei: foto de una postal --- */
  const mPhoto = path.match(/^\/api\/photo\/([a-z0-9-]+)(?:\/([a-z0-9]+))?$/);
  if (mPhoto && req.method === 'GET') {
    if (!(await isBei(req, url, env))) return json({ error: 'No autorizado' }, 401, req, env);
    await ensureSchema(env);
    const row = await getRow(env, mPhoto[1]);
    if (!row || !isOpen(row, today)) return json({ error: 'No encontrada' }, 404, req, env);
    const pieces = parsePieces(row.pieces);
    const piece = mPhoto[2] ? pieces.find(p => p.pid === mPhoto[2]) : pieces.find(p => p.type === 'postal' && p.photo);
    if (!piece || piece.type !== 'postal' || !piece.photo) return json({ error: 'No encontrada' }, 404, req, env);
    const obj = await env.PHOTOS.get(photoKey(row.id, piece.pid), { type: 'arrayBuffer' });
    if (!obj) return json({ error: 'No encontrada' }, 404, req, env);
    return new Response(obj, {
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=600', ...SEC, ...corsHeaders(req, env) },
    });
  }

  /* --- Panel de administración --- */
  if (path.startsWith('/api/admin/')) {
    if (await tooManyAttempts(env, ip)) return json({ error: 'Demasiados intentos. Espera un rato.' }, 429, req, env);
    if (!isAdmin(req, env)) {
      await recordFail(env, ip);
      return json({ error: 'Contraseña incorrecta' }, 401, req, env);
    }
    await ensureSchema(env);

    if (path === '/api/admin/letters' && req.method === 'GET') {
      const { results } = await env.DB.prepare('SELECT * FROM letters WHERE space = ? ORDER BY date').bind(SPACE).all();
      return json({ today, letters: results.map(adminRow) }, 200, req, env);
    }

    /* Antes de dársela a Bei: borra lo que se ha generado probando (su compañero guardado y las aperturas) */
    if (path === '/api/admin/reset-test' && req.method === 'POST') {
      await env.DB.prepare('DELETE FROM pet WHERE space = ?').bind(SPACE).run();
      await env.DB.prepare('DELETE FROM opens').run();
      /* marca de reinicio: las webs de Bei la comparan con la suya y limpian lo que guardaron en el móvil */
      const mark = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      await env.DB.prepare("INSERT INTO meta (k, v) VALUES ('reset', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(mark).run();
      return json({ ok: true }, 200, req, env);
    }
    if (path === '/api/admin/opens' && req.method === 'GET') {
      const { results } = await env.DB.prepare('SELECT id, pid, ts FROM opens ORDER BY ts DESC').all();
      return json({ opens: results }, 200, req, env);
    }
    if (path === '/api/admin/gifts' && req.method === 'GET') {
      const { results } = await env.DB.prepare('SELECT id, item, note, date, created FROM gifts WHERE space = ? ORDER BY date DESC').bind(SPACE).all();
      return json({ today, gifts: results }, 200, req, env);
    }
    const mGift = path.match(/^\/api\/admin\/gifts\/([a-z0-9-]{1,40})$/);
    if (mGift && req.method === 'PUT') {
      const b = await req.json().catch(() => null);
      if (!b || !GIFT_ITEMS.includes(b.item)) throw bad('Accesorio no válido');
      const d = String(b.date || today);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) throw bad('La fecha debe ser AAAA-MM-DD');
      await env.DB.prepare('INSERT INTO gifts (id, space, item, note, date, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT(id) DO UPDATE SET item = ?3, note = ?4, date = ?5')
        .bind(mGift[1], SPACE, b.item, String(b.note || '').slice(0, 140), d, Date.now()).run();
      return json({ ok: true }, 200, req, env);
    }
    if (mGift && req.method === 'DELETE') {
      await env.DB.prepare('DELETE FROM gifts WHERE id = ? AND space = ?').bind(mGift[1], SPACE).run();
      return json({ ok: true }, 200, req, env);
    }

    const mLetter = path.match(/^\/api\/admin\/letters\/([a-z0-9-]+)$/);
    if (mLetter && req.method === 'PUT') {
      const id = mLetter[1];
      const input = await req.json().catch(() => null);
      const kind = /^y\d{4}$/.test(id) ? 'birthday' : 'special';
      const old = await getRow(env, id);
      const oldPieces = old ? parsePieces(old.pieces) : [];
      const l = cleanLetter(input, id, kind, oldPieces);
      await putLetter(env, l);
      // fotos de piezas que ya no existen (o que dejaron de ser postales)
      const keep = new Set(l.pieces.filter(p => p.photo).map(p => p.pid));
      for (const p of oldPieces) if (p.photo && !keep.has(p.pid)) await env.PHOTOS.delete(photoKey(id, p.pid));
      return json({ ok: true, id }, 200, req, env);
    }
    if (mLetter && req.method === 'DELETE') {
      const row = await getRow(env, mLetter[1]);
      if (row) for (const p of parsePieces(row.pieces)) if (p.photo) await env.PHOTOS.delete(photoKey(row.id, p.pid));
      await env.DB.prepare('DELETE FROM letters WHERE id = ? AND space = ?').bind(mLetter[1], SPACE).run();
      return json({ ok: true }, 200, req, env);
    }

    const mAdminPhoto = path.match(/^\/api\/admin\/photo\/([a-z0-9-]+)\/([a-z0-9]+)$/);
    if (mAdminPhoto) {
      const [, id, pid] = mAdminPhoto;
      const row = await getRow(env, id);
      if (!row) return json({ error: 'Primero guarda la carta' }, 404, req, env);
      const pieces = parsePieces(row.pieces);
      const piece = pieces.find(p => p.pid === pid && p.type === 'postal');
      if (!piece) return json({ error: 'Primero guarda la postal' }, 404, req, env);
      const save = async () => {
        await env.DB.prepare('UPDATE letters SET pieces = ?, has_photo = ?, updated_at = ? WHERE id = ?')
          .bind(JSON.stringify(pieces), pieces.some(p => p.photo) ? 1 : 0, Date.now(), id).run();
      };
      if (req.method === 'PUT') {
        const buf = await req.arrayBuffer();
        if (!buf.byteLength) return json({ error: 'Foto vacía' }, 400, req, env);
        if (buf.byteLength > MAX_PHOTO) return json({ error: 'La foto pesa demasiado (máx. 4 MB)' }, 413, req, env);
        const head = new Uint8Array(buf.slice(0, 3));
        if (!(head[0] === 0xFF && head[1] === 0xD8 && head[2] === 0xFF)) return json({ error: 'La foto debe ser JPEG' }, 415, req, env);
        await env.PHOTOS.put(photoKey(id, pid), buf);
        piece.photo = true;
        await save();
        return json({ ok: true }, 200, req, env);
      }
      if (req.method === 'DELETE') {
        await env.PHOTOS.delete(photoKey(id, pid));
        piece.photo = false;
        await save();
        return json({ ok: true }, 200, req, env);
      }
      if (req.method === 'GET') {
        const obj = await env.PHOTOS.get(photoKey(id, pid), { type: 'arrayBuffer' });
        if (!obj) return json({ error: 'Sin foto' }, 404, req, env);
        return new Response(obj, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', ...SEC } });
      }
    }
  }

  return json({ error: 'No encontrado' }, 404, req, env);
}
