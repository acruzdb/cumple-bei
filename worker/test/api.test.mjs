import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { makeEnv } from './shim.mjs';

const call = (env, path, opt = {}) => worker.fetch(new Request('https://x.test' + path, opt), env);
const admin = { Authorization: 'Bearer admin-pass-123' };
const jpeg = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4]);

async function login(env, code = 'mi-codigo-secreto') {
  return call(env, '/api/login', { method: 'POST', body: JSON.stringify({ code }) });
}
const put = (env, id, data) => call(env, '/api/admin/letters/' + id, { method: 'PUT', headers: { ...admin, 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
const putPhoto = (env, id, pid, body = jpeg) => call(env, `/api/admin/photo/${id}/${pid}`, { method: 'PUT', headers: admin, body });
const carta = (pid, body, title = '') => ({ pid, type: 'carta', title, body });
const postal = (pid, extra = {}) => ({ pid, type: 'postal', text: '', orientation: 'horizontal', ...extra });
const data = async (env) => {
  const { token } = await (await login(env)).json();
  return { token, d: await (await call(env, '/api/data', { headers: { Authorization: 'Bearer ' + token } })).json() };
};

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
  assert.equal((await call(env, '/api/photo/y2026/abcd1234?t=x')).status, 401);
  assert.equal((await call(env, '/api/admin/letters')).status, 401);
  assert.equal((await call(env, '/api/admin/letters', { headers: { Authorization: 'Bearer mal' } })).status, 401);
});

test('cumpleaños: varias piezas, borradores y fecha', async () => {
  const env = makeEnv();
  assert.equal((await put(env, 'y2020', { pieces: [] })).status, 400, 'año fuera de rango');
  const pieces = [postal('aaaa1111'), postal('bbbb2222', { orientation: 'vertical', text: 'Para ti' }), postal('cccc3333'), carta('dddd4444', ['Hola', 'Segundo párrafo'])];
  assert.equal((await put(env, 'y2026', { status: 'published', pieces })).status, 200);
  for (const p of ['aaaa1111', 'bbbb2222']) assert.equal((await putPhoto(env, 'y2026', p)).status, 200);
  assert.equal((await put(env, 'y2099', { status: 'published', pieces: [carta('eeee5555', ['Futuro secreto'])] })).status, 200);
  assert.equal((await put(env, 'y2027', { status: 'draft', pieces: [carta('ffff6666', ['Borrador secreto'])] })).status, 200);
  assert.equal((await put(env, 'y2028', { status: 'published', pieces: [carta('gggg7777', [])] })).status, 200);
  const { token, d } = await data(env);
  assert.equal(d.v, 2);
  assert.deepEqual(d.birthdays.map(b => b.year), [2026], '2099 es futuro, 2027 borrador, 2028 vacío');
  const b = d.birthdays[0];
  assert.deepEqual(b.pieces.map(p => p.pid), ['aaaa1111', 'bbbb2222', 'dddd4444'], 'la postal sin foto no se entrega; el orden se respeta');
  assert.equal(b.pieces[1].orientation, 'vertical');
  assert.equal(b.pieces[1].text, 'Para ti');
  assert.deepEqual(b.pieces[2].body, ['Hola', 'Segundo párrafo']);
  const all = JSON.stringify(d);
  assert.ok(!all.includes('Futuro secreto') && !all.includes('Borrador secreto'), 'lo futuro y los borradores no viajan');
  const ph = await call(env, '/api/photo/y2026/bbbb2222?t=' + token);
  assert.equal(ph.status, 200);
  assert.deepEqual(new Uint8Array(await ph.arrayBuffer()), jpeg);
  assert.equal((await call(env, '/api/photo/y2026/cccc3333?t=' + token)).status, 404, 'sin foto');
  assert.equal((await call(env, '/api/photo/y2026?t=' + token)).status, 200, 'sin pid: primera foto');
  assert.equal((await call(env, '/api/photo/y2099/aaaa1111?t=' + token)).status, 404);
});

test('al editar se conservan las fotos y al quitar piezas se borran', async () => {
  const env = makeEnv();
  await put(env, 'y2026', { status: 'published', pieces: [postal('aaaa1111'), postal('bbbb2222')] });
  await putPhoto(env, 'y2026', 'aaaa1111'); await putPhoto(env, 'y2026', 'bbbb2222');
  assert.equal(env._store.size, 2);
  // reordenar y cambiar texto: la foto sigue
  await put(env, 'y2026', { status: 'published', pieces: [postal('bbbb2222', { text: 'x' }), postal('aaaa1111')] });
  let list = await (await call(env, '/api/admin/letters', { headers: admin })).json();
  assert.deepEqual(list.letters[0].pieces.map(p => [p.pid, p.photo]), [['bbbb2222', true], ['aaaa1111', true]]);
  // quitar una pieza borra su foto
  await put(env, 'y2026', { status: 'published', pieces: [postal('bbbb2222')] });
  assert.equal(env._store.size, 1);
  // el cliente no puede inventarse que hay foto
  await put(env, 'y2026', { status: 'published', pieces: [{ ...postal('nuev0001'), photo: true }] });
  list = await (await call(env, '/api/admin/letters', { headers: admin })).json();
  assert.equal(list.letters[0].pieces[0].photo, false);
  assert.equal(env._store.size, 0);
  await put(env, 'y2026', { status: 'draft', pieces: [postal('aaaa1111')] });
  await putPhoto(env, 'y2026', 'aaaa1111');
  assert.equal((await call(env, '/api/admin/letters/y2026', { method: 'DELETE', headers: admin })).status, 200);
  assert.equal(env._store.size, 0, 'al borrar la carta se borran sus fotos');
});

test('fechas especiales: bloqueadas no envían nada; desbloqueadas sí; borradores no existen', async () => {
  const env = makeEnv();
  const base = { icon: '🎆', theme: 'ano-nuevo', seal: 'estrella', occasion: 'ano-nuevo', status: 'published' };
  assert.equal((await put(env, 'ano-nuevo', { ...base, name: 'Año Nuevo', date: '2999-01-01', pieces: [postal('pppp0001'), carta('cccc0001', ['Secreto de año nuevo'], 'Feliz año')] })).status, 200);
  await putPhoto(env, 'ano-nuevo', 'pppp0001');
  assert.equal((await put(env, 'hoy', { ...base, name: 'Hoy', icon: '💌', date: '2000-01-01', pieces: [carta('cccc0002', ['Ya abierta'])] })).status, 200);
  assert.equal((await put(env, 'vacia', { ...base, name: 'Vacía', date: '2000-01-02', pieces: [] })).status, 200);
  assert.equal((await put(env, 'borrador', { ...base, status: 'draft', name: 'Borrador', date: '2000-01-03', pieces: [carta('cccc0003', ['Texto en borrador'])] })).status, 200);
  const { token, d } = await data(env);
  const futuro = d.special.find(s => s.id === 'ano-nuevo'), hoy = d.special.find(s => s.id === 'hoy'), vacia = d.special.find(s => s.id === 'vacia');
  assert.equal(futuro.unlocked, false);
  assert.deepEqual(futuro.pieces, []);
  assert.ok(futuro.days > 0);
  assert.equal(futuro.occasion, 'ano-nuevo');
  assert.ok(!JSON.stringify(d).includes('Secreto de año nuevo'));
  assert.equal(hoy.unlocked, true); assert.equal(hoy.ready, true);
  assert.deepEqual(hoy.pieces[0].body, ['Ya abierta']);
  assert.equal(vacia.unlocked, true); assert.equal(vacia.ready, false, 'llegó la fecha pero aún no hay nada escrito');
  assert.equal(d.special.find(s => s.id === 'borrador'), undefined);
  assert.ok(!JSON.stringify(d).includes('Texto en borrador'));
  assert.equal((await call(env, '/api/photo/ano-nuevo/pppp0001?t=' + token)).status, 404, 'foto futura no se entrega');
});

test('validación de datos y CORS', async () => {
  const env = makeEnv();
  assert.equal((await put(env, 'Malo_ID', { pieces: [] })).status, 404, 'id con mayúsculas ni siquiera enruta');
  assert.equal((await put(env, 'especial', { name: 'X', date: '01-01-2027', pieces: [] })).status, 400);
  assert.equal((await put(env, 'especial', { name: 'X', date: '2027-13-45', pieces: [] })).status, 400, 'fecha imposible');
  assert.equal((await put(env, 'especial', { name: '', date: '2027-01-01', pieces: [] })).status, 400);
  assert.equal((await put(env, 'especial', { name: 'X', date: '2027-01-01', pieces: 'texto' })).status, 400);
  assert.equal((await put(env, 'especial', { name: 'X', date: '2027-01-01', pieces: [{ pid: 'ab', type: 'carta', body: [] }] })).status, 400, 'pid corto');
  assert.equal((await put(env, 'especial', { name: 'X', date: '2027-01-01', pieces: [{ pid: 'abcd1234', type: 'raro' }] })).status, 400);
  assert.equal((await put(env, 'especial', { name: 'X', date: '2027-01-01', pieces: [carta('abcd1234', []), carta('abcd1234', [])] })).status, 400, 'pid repetido');
  const many = Array.from({ length: 11 }, (_, i) => carta('abcd' + String(i).padStart(4, '0'), ['x']));
  assert.equal((await put(env, 'especial', { name: 'X', date: '2027-01-01', pieces: many })).status, 400, 'demasiadas piezas');
  assert.equal((await putPhoto(env, 'nope', 'abcd1234')).status, 404);
  await put(env, 'y2026', { pieces: [carta('abcd1234', ['a']), postal('post0001')] });
  assert.equal((await putPhoto(env, 'y2026', 'abcd1234')).status, 404, 'solo las postales llevan foto');
  assert.equal((await putPhoto(env, 'y2026', 'post0001', new Uint8Array([1, 2, 3]))).status, 415);
  assert.equal((await putPhoto(env, 'y2026', 'post0001', new Uint8Array(5 * 1024 * 1024).fill(0xFF))).status, 413);
  const pre = await call(env, '/api/data', { method: 'OPTIONS', headers: { Origin: 'https://acruzdb.github.io' } });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('Access-Control-Allow-Origin'), 'https://acruzdb.github.io');
  const badO = await call(env, '/api/data', { method: 'OPTIONS', headers: { Origin: 'https://malo.example' } });
  assert.equal(badO.headers.get('Access-Control-Allow-Origin'), null);
});

test('migración: lo guardado con el modelo antiguo no se pierde', async () => {
  const env = makeEnv({}, { legacy: true });
  const ins = env._db.prepare("INSERT INTO letters (id, kind, year, date, title, orientation, body, has_photo, updated_at, theme, name, icon) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)");
  ins.run('y2026', 'birthday', 2026, '2026-08-28', '', 'vertical', JSON.stringify(['Uno', 'Dos']), 1, 1, 'cumple', '', '');
  ins.run('ano-nuevo', 'special', null, '2999-01-01', 'Feliz año', 'horizontal', JSON.stringify(['Secreto']), 0, 1, 'ano-nuevo', 'Año Nuevo', '🎆');
  env._store.set('photo:y2026', jpeg.buffer.slice(0));
  const { token, d } = await data(env);
  assert.equal(d.birthdays.length, 1);
  const b = d.birthdays[0];
  assert.deepEqual(b.pieces.map(p => p.type), ['postal', 'carta']);
  assert.equal(b.pieces[0].orientation, 'vertical');
  assert.deepEqual(b.pieces[1].body, ['Uno', 'Dos']);
  const ph = await call(env, `/api/photo/y2026/${b.pieces[0].pid}?t=${token}`);
  assert.deepEqual(new Uint8Array(await ph.arrayBuffer()), jpeg);
  assert.equal(env._store.has('photo:y2026'), false, 'la clave antigua se retira');
  const sp = d.special[0];
  assert.equal(sp.occasion, 'ano-nuevo');
  const list = await (await call(env, '/api/admin/letters', { headers: admin })).json();
  assert.equal(list.letters.find(l => l.id === 'ano-nuevo').pieces[0].title, 'Feliz año');
  assert.equal(list.letters.every(l => l.status === 'published'), true);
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

test('aperturas: se anotan una vez, avisan por ntfy y el panel las lista', async () => {
  const avisos = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, o) => { avisos.push([String(u), o && o.body]); return new Response('ok'); };
  try {
    const env = makeEnv({ NTFY_TOPIC: 'mi-tema' });
    await put(env, 'y2026', { status: 'published', pieces: [carta('cart0001', ['Hola'])] });
    await put(env, 'ano-nuevo', { name: 'Fin de año', date: '2999-12-31', status: 'published', pieces: [carta('cart0002', ['Futuro'])] });
    const { token } = await data(env);
    const h = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
    const open = b => call(env, '/api/opened', { method: 'POST', headers: h, body: JSON.stringify(b) });
    assert.equal((await call(env, '/api/opened', { method: 'POST', body: '{}' })).status, 401);
    const r1 = await (await open({ id: 'y2026', pid: 'cart0001' })).json();
    assert.equal(r1.fresh, true);
    assert.equal((await (await open({ id: 'y2026', pid: 'cart0001' })).json()).fresh, false, 'la segunda vez no avisa');
    assert.equal(avisos.length, 1);
    assert.match(avisos[0][0], /ntfy\.sh\/mi-tema/);
    assert.equal((await open({ id: 'ano-nuevo', pid: 'cart0002' })).status, 404, 'no se puede abrir lo que aún no toca');
    assert.equal((await open({ id: 'y2026', pid: 'noexiste' })).status, 404);
    const list = await (await call(env, '/api/admin/opens', { headers: admin })).json();
    assert.equal(list.opens.length, 1);
    assert.equal(list.opens[0].id, 'y2026');
    assert.equal((await call(env, '/api/admin/opens')).status, 401);
  } finally { globalThis.fetch = realFetch; }
});

test('compañero: se guarda y se limpia en el servidor', async () => {
  const env = makeEnv();
  const { token } = await data(env);
  const h = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  assert.equal((await (await call(env, '/api/pet', { headers: h })).json()).pet, null);
  assert.equal((await call(env, '/api/pet')).status, 401);
  assert.equal((await call(env, '/api/pet', { method: 'PUT', headers: h, body: JSON.stringify({ pet: 'dragon' }) })).status, 400);
  const ok = await call(env, '/api/pet', { method: 'PUT', headers: h, body: JSON.stringify({ pet: 'pato', name: 'Bei', racha: 4, best: 9, mimos: 30, wear: 'gafas', mimo: '2026-12-24', hack: 'x' }) });
  assert.equal(ok.status, 200);
  const got = (await (await call(env, '/api/pet', { headers: h })).json()).pet;
  assert.equal(got.pet, 'pato'); assert.equal(got.best, 9); assert.equal(got.wear, 'gafas'); assert.equal(got.hack, undefined);
  await call(env, '/api/pet', { method: 'PUT', headers: h, body: JSON.stringify({ pet: 'pato', wear: 'inventado' }) });
  assert.equal((await (await call(env, '/api/pet', { headers: h })).json()).pet.wear, '');
});

test('regalos: solo llegan cuando toca y se gestionan desde el panel', async () => {
  const env = makeEnv();
  const gift = (id, b) => call(env, '/api/admin/gifts/' + id, { method: 'PUT', headers: { ...admin, 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  assert.equal((await gift('g1', { item: 'sombrero-raro' })).status, 400);
  assert.equal((await gift('g1', { item: 'gorro-navidad', note: 'Para Navidad', date: '2000-01-01' })).status, 200);
  assert.equal((await gift('g2', { item: 'gafas', note: 'Futuro', date: '2999-01-01' })).status, 200);
  assert.equal((await gift('g3', { item: 'lazo', date: 'ayer' })).status, 400);
  const { d } = await data(env);
  assert.deepEqual(d.gifts.map(g => g.id), ['g1'], 'el regalo futuro no llega');
  assert.equal(d.gifts[0].note, 'Para Navidad');
  const list = await (await call(env, '/api/admin/gifts', { headers: admin })).json();
  assert.equal(list.gifts.length, 2);
  assert.equal((await call(env, '/api/admin/gifts/g2', { method: 'DELETE', headers: admin })).status, 200);
  assert.equal((await (await call(env, '/api/admin/gifts', { headers: admin })).json()).gifts.length, 1);
  assert.equal((await call(env, '/api/admin/gifts')).status, 401);
});

test('reiniciar pruebas: borra compañero y aperturas, deja cartas y regalos', async () => {
  const env = makeEnv();
  await put(env, 'y2026', { status: 'published', pieces: [carta('cart0001', ['Hola'])] });
  await call(env, '/api/admin/gifts/g1', { method: 'PUT', headers: { ...admin, 'Content-Type': 'application/json' }, body: JSON.stringify({ item: 'lazo', date: '2000-01-01' }) });
  const { token } = await data(env);
  const h = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  await call(env, '/api/pet', { method: 'PUT', headers: h, body: JSON.stringify({ pet: 'pato' }) });
  await call(env, '/api/opened', { method: 'POST', headers: h, body: JSON.stringify({ id: 'y2026', pid: 'cart0001' }) });
  assert.equal((await call(env, '/api/admin/reset-test', { method: 'POST' })).status, 401);
  assert.equal((await call(env, '/api/admin/reset-test', { method: 'POST', headers: admin })).status, 200);
  assert.equal((await (await call(env, '/api/pet', { headers: h })).json()).pet, null);
  assert.equal((await (await call(env, '/api/admin/opens', { headers: admin })).json()).opens.length, 0);
  assert.equal((await (await call(env, '/api/admin/gifts', { headers: admin })).json()).gifts.length, 1);
  assert.equal((await data(env)).d.birthdays.length, 1);
});

test('reiniciar pruebas: manda una marca nueva para que los móviles limpien lo suyo', async () => {
  const env = makeEnv();
  await put(env, 'y2026', { status: 'published', pieces: [carta('cart0001', ['Hola'])] });
  assert.equal((await data(env)).d.reset, '');
  await call(env, '/api/admin/reset-test', { method: 'POST', headers: admin });
  const a = (await data(env)).d.reset;
  assert.ok(a && typeof a === 'string');
  assert.equal((await data(env)).d.reset, a);
  await call(env, '/api/admin/reset-test', { method: 'POST', headers: admin });
  assert.notEqual((await data(env)).d.reset, a);
});

test('firma de la carta: se guarda, se limpia y llega a Bei', async () => {
  const env = makeEnv();
  const c = { ...carta('cart0001', ['Hola']), sign: '  Con todo mi amor,  \n\n Ana  ' };
  assert.equal((await put(env, 'y2026', { status: 'published', pieces: [c] })).status, 200);
  const { d } = await data(env);
  assert.equal(d.birthdays[0].pieces[0].sign, 'Con todo mi amor,\nAna');
  const sinFirma = await put(env, 'y2027', { status: 'published', pieces: [carta('cart0002', ['x'])] });
  assert.equal(sinFirma.status, 200);
  const list = await (await call(env, '/api/admin/letters', { headers: admin })).json();
  assert.equal(list.letters.find(l => l.id === 'y2027').pieces[0].sign, '');
});

test('reiniciar pruebas no toca los borradores', async () => {
  const env = makeEnv();
  const c = carta('cart0001', ['Borrador del 31']);
  assert.equal((await put(env, 'fin-de-ano', { kind: 'special', name: 'Fin de año', date: '2026-12-31', status: 'draft', pieces: [{ ...c, sign: 'Yo' }] })).status, 200);
  assert.equal((await call(env, '/api/admin/reset-test', { method: 'POST', headers: admin })).status, 200);
  const list = await (await call(env, '/api/admin/letters', { headers: admin })).json();
  const l = list.letters.find(x => x.id === 'fin-de-ano');
  assert.equal(l.status, 'draft');
  assert.equal(l.pieces[0].body[0], 'Borrador del 31');
  assert.equal(l.pieces[0].sign, 'Yo');
});

test('aspecto de la carta: valores válidos, el resto se descarta', async () => {
  const env = makeEnv();
  const c = { ...carta('cart0001', ['Hola']), style: { font: 'maquina', paper: 'noche', ink: 'rojo-fuego', decor: 'flores', sticker: '🦋', size: 'x', cap: false } };
  assert.equal((await put(env, 'y2026', { status: 'published', pieces: [c] })).status, 200);
  const st = (await data(env)).d.birthdays[0].pieces[0].style;
  assert.deepEqual(st, { font: 'maquina', paper: 'noche', ink: '', decor: 'flores', sticker: '🦋', size: 'm', cap: false });
  assert.equal((await put(env, 'y2027', { status: 'published', pieces: [carta('cart0002', ['x'])] })).status, 200);
  const l = (await (await call(env, '/api/admin/letters', { headers: admin })).json()).letters.find(x => x.id === 'y2027');
  assert.equal(l.pieces[0].style.paper, 'pergamino');
});

test('avisos al móvil: claves, apuntarse, solo avisa de lo nuevo y de día', async () => {
  const env = makeEnv();
  assert.equal((await call(env, '/api/push/key')).status, 401);
  const { token } = await (await login(env)).json();
  const auth = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  const key = (await (await call(env, '/api/push/key', { headers: auth })).json()).key;
  assert.ok(key.length >= 86, 'clave pública P-256');
  assert.equal((await (await call(env, '/api/push/key', { headers: auth })).json()).key, key, 'siempre la misma');
  assert.equal((await call(env, '/api/push/subscribe', { method: 'POST', headers: auth, body: JSON.stringify({ endpoint: 'http://mal' }) })).status, 400);
  assert.equal((await call(env, '/api/push/subscribe', { method: 'POST', body: JSON.stringify({ endpoint: 'https://push.test/abc123456' }) })).status, 401);

  // una carta que ya estaba desbloqueada antes de apuntarse NO cuenta como nueva
  await put(env, 'vieja', { name: 'Vieja', date: '2020-01-01', status: 'published', pieces: [carta('aaaa1111', ['Hola'])] });
  assert.equal((await call(env, '/api/push/subscribe', { method: 'POST', headers: auth, body: JSON.stringify({ endpoint: 'https://push.test/abc123456' }) })).status, 200);

  const llamadas = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, o) => { llamadas.push({ u: String(u), h: o.headers }); return new Response(null, { status: 201 }); };
  try {
    const { notifyNew } = await import('../src/index.js');
    const dia = new Date('2026-06-10T10:00:00Z'), noche = new Date('2026-06-10T01:00:00Z');
    assert.equal((await notifyNew(env, dia)).skipped, 'nada nuevo');
    await put(env, 'nueva', { name: 'Nueva', date: '2020-02-02', status: 'published', pieces: [carta('bbbb2222', ['Hola otra vez'])] });
    assert.equal((await notifyNew(env, noche)).skipped, 'de noche', 'no avisa de madrugada');
    const r = await notifyNew(env, dia);
    assert.equal(r.fresh, 1); assert.equal(r.sent, 1);
    assert.equal(llamadas.length, 1);
    assert.match(llamadas[0].h.Authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/);
    assert.equal((await notifyNew(env, dia)).skipped, 'nada nuevo', 'solo una vez');
    const t = await call(env, '/api/admin/push-test', { method: 'POST', headers: admin });
    assert.deepEqual(await t.json(), { subs: 1, sent: 1 });
    globalThis.fetch = async () => new Response(null, { status: 410 });
    assert.deepEqual(await (await call(env, '/api/admin/push-test', { method: 'POST', headers: admin })).json(), { subs: 1, sent: 0 });
    assert.deepEqual(await (await call(env, '/api/admin/push-test', { method: 'POST', headers: admin })).json(), { subs: 0, sent: 0 }, 'borra los móviles que ya no existen');
  } finally { globalThis.fetch = realFetch; }
});
