// Comprobación tras el despliegue: usa el servidor real como lo haría Bei.
// No imprime textos de cartas, solo resultados.
const [,, API] = process.argv;
const { BEI_CODE, ADMIN_PASSWORD } = process.env;
const wait = ms => new Promise(r => setTimeout(r, ms));
async function req(path, opt) {
  for (let i = 0; i < 20; i++) { try { return await fetch(API + path, opt); } catch (e) { await wait(15000); } }
  throw new Error('El servidor no responde');
}
let fails = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? '✓' : '✗'} ${name} ${extra}`); if (!ok) fails++; };

let admin = await req('/admin');
for (let i = 0; i < 8 && admin.status !== 200; i++) { await wait(10000); admin = await req('/admin'); }
check('panel /admin', admin.status === 200, `(estado ${admin.status})`);
check('sin sesión no hay datos', (await req('/api/data')).status === 401);
check('foto sin sesión protegida', (await req('/api/photo/y2026')).status === 401);
check('panel sin contraseña protegido', (await req('/api/admin/letters')).status === 401);
const home = await req('/');
check('la web se sirve', home.status === 200 && (await home.text()).includes('El correo de Bei'));
const priv = await req('/assets/photos/2026.jpeg');
check('la foto ya no está en la web pública', priv.status === 404 || !(priv.headers.get('content-type') || '').startsWith('image/'));

const login = await req('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: BEI_CODE }) });
check('login con el código de Bei', login.status === 200);
if (login.status === 200) {
  const { token } = await login.json();
  const data = await (await req('/api/data', { headers: { Authorization: 'Bearer ' + token } })).json();
  const y26 = (data.birthdays || []).find(l => l.year === 2026);
  const cart = y26 && y26.pieces.find(p => p.type === 'carta');
  const post = y26 && y26.pieces.find(p => p.type === 'postal' && p.photo);
  check('carta 2026 disponible', !!cart && cart.body.length > 0, cart ? `(${cart.body.length} párrafos)` : '');
  check('postal 2026 con foto asignada', !!post);
  if (post) {
    const ph = await req('/api/photo/y2026/' + post.pid + '?t=' + token);
    check('foto se descarga', ph.status === 200 && ph.headers.get('content-type') === 'image/jpeg', `(${Math.round((await ph.arrayBuffer()).byteLength / 1024)} KB)`);
  }
  check('el servidor dice la fecha de hoy', /^\d{4}-\d{2}-\d{2}$/.test(data.today || ''), `(${data.today})`);
}
const adm = await req('/api/admin/letters', { headers: { Authorization: 'Bearer ' + ADMIN_PASSWORD } });
check('contraseña del panel correcta', adm.status === 200);
// GitHub Pages (la web de Bei) debe poder hablar con el servidor
const pre = await req('/api/data', { method: 'OPTIONS', headers: { Origin: 'https://acruzdb.github.io', 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' } });
check('CORS permite GitHub Pages', pre.headers.get('access-control-allow-origin') === 'https://acruzdb.github.io');
const evil = await req('/api/data', { method: 'OPTIONS', headers: { Origin: 'https://otra-web.example' } });
check('CORS no permite otras webs', !evil.headers.get('access-control-allow-origin'));
if (process.env.CHECK_PAGES) {
  let ok = false, txt = '';
  for (let i = 0; i < 12 && !ok; i++) {
    try { txt = await (await fetch('https://acruzdb.github.io/cumple-bei/js/config.js?x=' + Date.now())).text(); ok = txt.includes(API); } catch (e) {}
    if (!ok) await wait(15000);
  }
  check('GitHub Pages ya apunta al servidor', ok);
  const phot = await fetch('https://acruzdb.github.io/cumple-bei/assets/photos/2026.jpeg');
  check('GitHub Pages ya no sirve la foto', phot.status === 404);
}
process.exit(fails ? 1 : 0);
