// ============================================================
// Servidor de "El correo de Bei"
//  - /api/login          código de Bei -> sesión
//  - /api/data           cartas ya desbloqueadas (la fecha se comprueba AQUÍ)
//  - /api/photo/:id      foto de la postal (solo si la carta ya se puede abrir)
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

/* ---------- filas ---------- */
const parseBody = s => { try { const a = JSON.parse(s); return Array.isArray(a) ? a : []; } catch { return []; } };

function isOpen(row, today) {
  if (row.date > today) return false;
  if (row.kind === 'birthday') return parseBody(row.body).length > 0;
  return true;
}

function cleanLetter(input, id, kindHint) {
  const err = m => { const e = new Error(m); e.status = 400; throw e; };
  if (!input || typeof input !== 'object') err('Datos no válidos');
  const kind = kindHint;
  const str = (v, max) => String(v ?? '').trim().slice(0, max);
  const out = {
    id, kind,
    year: null,
    date: '',
    title: str(input.title, 120),
    name: str(input.name, 60),
    icon: str(input.icon, 8),
    theme: THEMES.includes(input.theme) ? input.theme : 'cumple',
    seal: SEALS.includes(input.seal) ? input.seal : 'corazon',
    orientation: ORIENT.includes(input.orientation) ? input.orientation : 'horizontal',
    body: [],
  };
  if (kind === 'birthday') {
    const year = Number(id.slice(1));
    if (!/^y\d{4}$/.test(id) || year < 2026 || year > 2104) err('Año no válido');
    out.year = year;
    out.date = `${year}-08-28`;
  } else {
    if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(id)) err('Identificador no válido (solo minúsculas, números y guiones)');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(input.date || ''))) err('La fecha debe ser AAAA-MM-DD');
    out.date = input.date;
    if (!out.name) err('Falta el nombre del cajón');
  }
  if (!Array.isArray(input.body) || input.body.length > 500) err('El texto no es válido');
  out.body = input.body.map(p => String(p).slice(0, 5000));
  return out;
}

async function putLetter(env, l) {
  await env.DB.prepare(`
    INSERT INTO letters (id, space, kind, year, date, title, name, icon, theme, seal, orientation, body, has_photo, updated_at)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 0, ?13)
    ON CONFLICT(id) DO UPDATE SET
      kind=?3, year=?4, date=?5, title=?6, name=?7, icon=?8, theme=?9, seal=?10,
      orientation=?11, body=?12, updated_at=?13
  `).bind(l.id, SPACE, l.kind, l.year, l.date, l.title, l.name, l.icon, l.theme, l.seal, l.orientation, JSON.stringify(l.body), Date.now()).run();
}

const adminRow = r => ({
  id: r.id, kind: r.kind, year: r.year, date: r.date, title: r.title, name: r.name, icon: r.icon,
  theme: r.theme, seal: r.seal, orientation: r.orientation, body: parseBody(r.body), hasPhoto: !!r.has_photo,
});

/* ---------- manejador principal ---------- */
export default {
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

  /* --- Bei: cartas desbloqueadas --- */
  if (path === '/api/data' && req.method === 'GET') {
    if (!(await isBei(req, url, env))) return json({ error: 'No autorizado' }, 401, req, env);
    const { results } = await env.DB.prepare('SELECT * FROM letters WHERE space = ? ORDER BY date').bind(SPACE).all();
    const letters = [], special = [];
    for (const r of results) {
      const open = isOpen(r, today);
      if (r.kind === 'birthday') {
        if (!open) continue;
        letters.push({
          year: r.year, heading: r.title || '', orientation: r.orientation, theme: r.theme, seal: r.seal,
          body: parseBody(r.body), photo: r.has_photo ? r.id : null,
        });
      } else {
        const item = {
          id: r.id, icon: r.icon, name: r.name, date: r.date, days: daysUntil(r.date, today),
          unlocked: open, heading: open ? r.title : '', theme: r.theme, seal: r.seal, orientation: r.orientation,
          body: open ? parseBody(r.body) : [], photo: open && r.has_photo ? r.id : null,
        };
        special.push(item);
      }
    }
    return json({ today, letters, special }, 200, req, env);
  }

  /* --- Bei: foto de la postal --- */
  const mPhoto = path.match(/^\/api\/photo\/([a-z0-9-]+)$/);
  if (mPhoto && req.method === 'GET') {
    if (!(await isBei(req, url, env))) return json({ error: 'No autorizado' }, 401, req, env);
    const row = await env.DB.prepare('SELECT * FROM letters WHERE id = ? AND space = ?').bind(mPhoto[1], SPACE).first();
    if (!row || !row.has_photo || !isOpen(row, today)) return json({ error: 'No encontrada' }, 404, req, env);
    const obj = await env.PHOTOS.get('photo:' + row.id, { type: 'arrayBuffer' });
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

    if (path === '/api/admin/letters' && req.method === 'GET') {
      const { results } = await env.DB.prepare('SELECT * FROM letters WHERE space = ? ORDER BY date').bind(SPACE).all();
      return json({ today, letters: results.map(adminRow) }, 200, req, env);
    }

    const mLetter = path.match(/^\/api\/admin\/letters\/([a-z0-9-]+)$/);
    if (mLetter && req.method === 'PUT') {
      const id = mLetter[1];
      const input = await req.json().catch(() => null);
      const kind = /^y\d{4}$/.test(id) ? 'birthday' : 'special';
      const l = cleanLetter(input, id, kind);
      await putLetter(env, l);
      return json({ ok: true, id }, 200, req, env);
    }
    if (mLetter && req.method === 'DELETE') {
      await env.PHOTOS.delete('photo:' + mLetter[1]);
      await env.DB.prepare('DELETE FROM letters WHERE id = ? AND space = ?').bind(mLetter[1], SPACE).run();
      return json({ ok: true }, 200, req, env);
    }

    const mAdminPhoto = path.match(/^\/api\/admin\/photo\/([a-z0-9-]+)$/);
    if (mAdminPhoto) {
      const id = mAdminPhoto[1];
      const row = await env.DB.prepare('SELECT id FROM letters WHERE id = ? AND space = ?').bind(id, SPACE).first();
      if (!row) return json({ error: 'Primero guarda la carta' }, 404, req, env);
      if (req.method === 'PUT') {
        const buf = await req.arrayBuffer();
        if (!buf.byteLength) return json({ error: 'Foto vacía' }, 400, req, env);
        if (buf.byteLength > MAX_PHOTO) return json({ error: 'La foto pesa demasiado (máx. 4 MB)' }, 413, req, env);
        const head = new Uint8Array(buf.slice(0, 3));
        if (!(head[0] === 0xFF && head[1] === 0xD8 && head[2] === 0xFF)) return json({ error: 'La foto debe ser JPEG' }, 415, req, env);
        await env.PHOTOS.put('photo:' + id, buf);
        await env.DB.prepare('UPDATE letters SET has_photo = 1, updated_at = ? WHERE id = ?').bind(Date.now(), id).run();
        return json({ ok: true }, 200, req, env);
      }
      if (req.method === 'DELETE') {
        await env.PHOTOS.delete('photo:' + id);
        await env.DB.prepare('UPDATE letters SET has_photo = 0, updated_at = ? WHERE id = ?').bind(Date.now(), id).run();
        return json({ ok: true }, 200, req, env);
      }
      if (req.method === 'GET') {
        const obj = await env.PHOTOS.get('photo:' + id, { type: 'arrayBuffer' });
        if (!obj) return json({ error: 'Sin foto' }, 404, req, env);
        return new Response(obj, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', ...SEC } });
      }
    }
  }

  return json({ error: 'No encontrado' }, 404, req, env);
}
