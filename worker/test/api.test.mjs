import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { makeEnv } from './shim.mjs';

const call = (env, path, opt = {}) => worker.fetch(new Request('https://x.test' + path, opt), env);
const admin = { Authorization: 'Bearer admin-pass-123' };
const jpeg = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4]);

async function login(env, code = 'mi-codigo-secreto') {
  const r = await call(env, '/api/login', { method: 'POST', body: JSON.stringify({ code }) });
  return r;
}
const put = (env, id, data) => call(env, '/api/admin/letters/' + id, { method: 'PUT', headers: { ...admin, 'Content-Type': 'application/json' }, body: JSON.stringify(data) });

test('login: código correcto, incorrecto y límite de intentos', async () => {
  const env = makeEnv();
  const ok = await login(env);
  assert.equal(ok.status, 200);
  assert.ok((await ok.json()).token.length === 64);
  assert.equal((await login(env, ' MI-CODIGO-secreto ')).status, 200, 'ignora mayúsculas y espacios');
  for (let i = 0; i < 10; i++) assert.equal((await login(env, 'mal')).status, 401);
  assert.equal((await login(env, 'mal')).status, 429, 'bloquea tras 10 fallos');
  assert.equal((await login(env)).status, 429, 'también bloquea el código bueno mientras dure');
});

test('sin sesión no se ve nada', async () => {
  const env = makeEnv();
  assert.equal((await call(env, '/api/data')).status, 401);
  assert.equal((await call(env, '/api/data', { headers: { Authorization: 'Bearer cualquiera' } })).status, 401);
  assert.equal((await call(env, '/api/photo/y2026?t=x')).status, 401);
  assert.equal((await call(env, '/api/admin/letters')).status, 401);
  assert.equal((await call(env, '/api/admin/letters', { headers: { Authorization: 'Bearer mal' } })).status, 401);
});

test('cumpleaños: se entrega solo si ya llegó la fecha y tiene texto', async () => {
  const env = makeEnv();
  assert.equal((await put(env, 'y2020', { body: ['x'] })).status, 400, 'año fuera de rango');
  assert.equal((await put(env, 'y2026', { body: ['Hola', 'Segundo párrafo'], title: '', orientation: 'vertical' })).status, 200);
  assert.equal((await put(env, 'y2099', { body: ['Futuro secreto'] })).status, 200);
  assert.equal((await put(env, 'y2027', { body: [] })).status, 200);
  const { token } = await (await login(env)).json();
  const r = await call(env, '/api/data', { headers: { Authorization: 'Bearer ' + token } });
  const d = await r.json();
  assert.deepEqual(d.letters.map(l => l.year), [2026], 'solo 2026 (2099 es futuro, 2027 sin texto)');
  assert.deepEqual(d.letters[0].body, ['Hola', 'Segundo párrafo']);
  assert.equal(d.letters[0].orientation, 'vertical');
  assert.ok(!JSON.stringify(d).includes('Futuro secreto'), 'el texto futuro no viaja al navegador');
});

test('fechas especiales: bloqueadas no envían texto ni foto; desbloqueadas sí', async () => {
  const env = makeEnv();
  const r1 = await put(env, 'ano-nuevo', { name: 'Año Nuevo', icon: '🎆', date: '2999-01-01', theme: 'ano-nuevo', seal: 'estrella', title: 'Feliz año', body: ['Secreto de año nuevo'] });
  assert.equal(r1.status, 200);
  assert.equal((await put(env, 'hoy', { name: 'Hoy', icon: '💌', date: '2000-01-01', body: ['Ya abierta'] })).status, 200);
  await call(env, '/api/admin/photo/ano-nuevo', { method: 'PUT', headers: admin, body: jpeg });
  await call(env, '/api/admin/photo/hoy', { method: 'PUT', headers: admin, body: jpeg });
  const { token } = await (await login(env)).json();
  const h = { Authorization: 'Bearer ' + token };
  const d = await (await call(env, '/api/data', { headers: h })).json();
  const futuro = d.special.find(s => s.id === 'ano-nuevo'), hoy = d.special.find(s => s.id === 'hoy');
  assert.equal(futuro.unlocked, false);
  assert.deepEqual(futuro.body, []);
  assert.equal(futuro.photo, null);
  assert.ok(futuro.days > 0);
  assert.ok(!JSON.stringify(d).includes('Secreto de año nuevo'));
  assert.equal(hoy.unlocked, true);
  assert.deepEqual(hoy.body, ['Ya abierta']);
  assert.equal(hoy.photo, 'hoy');
  assert.equal((await call(env, '/api/photo/ano-nuevo', { headers: h })).status, 404, 'foto futura no se entrega');
  const p = await call(env, '/api/photo/hoy?t=' + token);
  assert.equal(p.status, 200);
  assert.equal(p.headers.get('Content-Type'), 'image/jpeg');
  assert.deepEqual(new Uint8Array(await p.arrayBuffer()), jpeg);
});

test('fotos: validación y borrado', async () => {
  const env = makeEnv();
  await put(env, 'y2026', { body: ['a'] });
  assert.equal((await call(env, '/api/admin/photo/y2026', { method: 'PUT', headers: admin, body: new Uint8Array([1, 2, 3]) })).status, 415);
  assert.equal((await call(env, '/api/admin/photo/y2026', { method: 'PUT', headers: admin, body: new Uint8Array(5 * 1024 * 1024).fill(0xFF) })).status, 413);
  assert.equal((await call(env, '/api/admin/photo/nope', { method: 'PUT', headers: admin, body: jpeg })).status, 404);
  assert.equal((await call(env, '/api/admin/photo/y2026', { method: 'PUT', headers: admin, body: jpeg })).status, 200);
  let list = await (await call(env, '/api/admin/letters', { headers: admin })).json();
  assert.equal(list.letters[0].hasPhoto, true);
  assert.equal((await call(env, '/api/admin/photo/y2026', { method: 'DELETE', headers: admin })).status, 200);
  list = await (await call(env, '/api/admin/letters', { headers: admin })).json();
  assert.equal(list.letters[0].hasPhoto, false);
  assert.equal(env._store.size, 0);
  await call(env, '/api/admin/photo/y2026', { method: 'PUT', headers: admin, body: jpeg });
  assert.equal((await call(env, '/api/admin/letters/y2026', { method: 'DELETE', headers: admin })).status, 200);
  assert.equal(env._store.size, 0, 'al borrar la carta se borra su foto');
});

test('validación de datos y CORS', async () => {
  const env = makeEnv();
  assert.equal((await put(env, 'Malo_ID', { body: [] })).status, 404, 'id con mayúsculas ni siquiera enruta');
  assert.equal((await put(env, 'especial', { name: 'X', date: '01-01-2027', body: [] })).status, 400);
  assert.equal((await put(env, 'especial', { name: '', date: '2027-01-01', body: [] })).status, 400);
  assert.equal((await put(env, 'especial', { name: 'X', date: '2027-01-01', body: 'texto' })).status, 400);
  const pre = await call(env, '/api/data', { method: 'OPTIONS', headers: { Origin: 'https://acruzdb.github.io' } });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('Access-Control-Allow-Origin'), 'https://acruzdb.github.io');
  const bad = await call(env, '/api/data', { method: 'OPTIONS', headers: { Origin: 'https://malo.example' } });
  assert.equal(bad.headers.get('Access-Control-Allow-Origin'), null);
});

test('el panel /admin se sirve y la web estática pasa al ASSETS', async () => {
  const env = makeEnv({ ASSETS: { fetch: async () => new Response('estatico') } });
  const a = await call(env, '/admin');
  assert.equal(a.status, 200);
  assert.match(await a.text(), /Panel de Bei/);
  assert.equal(await (await call(env, '/index.html')).text(), 'estatico');
});

test('un cambio de código invalida las sesiones antiguas', async () => {
  const env = makeEnv();
  const { token } = await (await login(env)).json();
  assert.equal((await call(env, '/api/data', { headers: { Authorization: 'Bearer ' + token } })).status, 200);
  env.BEI_CODE = 'otro-codigo';
  assert.equal((await call(env, '/api/data', { headers: { Authorization: 'Bearer ' + token } })).status, 401);
});
