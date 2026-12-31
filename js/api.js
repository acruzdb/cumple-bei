// =========================================================
// Conexión con el servidor de cartas
// =========================================================
const Api = (function () {
  const TOKEN_KEY = 'bei-token';
  const CACHE_KEY = 'bei-cache';
  const photos = {};
  let token = '';

  const ls = {
    get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} },
  };
  token = ls.get(TOKEN_KEY);

  const url = p => (typeof API_BASE === 'string' ? API_BASE : '') + p;

  function photoUrl(id, pid) { return url('/api/photo/' + encodeURIComponent(id) + '/' + encodeURIComponent(pid) + '?t=' + encodeURIComponent(token)); }

  let today = '';
  let gifts = [];

  /* Tras "Reiniciar pruebas" en el panel, el servidor manda una marca nueva: este móvil borra lo que guardó
     (compañero, cartas leídas, avisos vistos) para no volver a subirlo ni mostrarlo. */
  const RESET_KEY = 'bei-reset';
  const LOCAL_KEYS = ['cb_mascota_v1', 'bei-read', 'bei-special-seen'];
  function syncReset(mark) {
    mark = String(mark || '');
    if (!mark || ls.get(RESET_KEY) === mark) return;
    LOCAL_KEYS.forEach(k => ls.del(k));
    ls.set(RESET_KEY, mark);
  }

  /* vuelca lo que manda el servidor en LETTERS y SPECIAL */
  function apply(data) {
    if (!data || data.v !== 2) throw new Error('formato antiguo');
    today = data.today || '';
    gifts = Array.isArray(data.gifts) ? data.gifts : [];
    LETTERS.forEach(l => {
      l.key = 'y' + l.year; l.unlocked = false; l.pieces = []; delete l.theme; delete l.seal;
    });
    Object.keys(photos).forEach(k => delete photos[k]);
    (data.birthdays || []).forEach(d => {
      const l = LETTERS.find(x => x.year === d.year);
      if (!l) return;
      Object.assign(l, { unlocked: true, theme: d.theme, seal: d.seal, pieces: d.pieces || [] });
      l.pieces.forEach(p => { if (p.photo) photos[l.key + '/' + p.pid] = photoUrl(l.key, p.pid); });
    });
    SPECIAL.length = 0;
    (data.special || []).forEach(s => {
      SPECIAL.push({
        id: s.id, key: s.id, icon: s.icon || '💌', name: s.name, date: s.date, days: s.days, occasion: s.occasion || 'otras',
        unlocked: !!s.unlocked, ready: !!s.ready, theme: s.theme, seal: s.seal, pieces: s.pieces || [],
      });
      (s.pieces || []).forEach(p => { if (p.photo) photos[s.id + '/' + p.pid] = photoUrl(s.id, p.pid); });
    });
  }

  async function load() {
    let res;
    try {
      res = await fetch(url('/api/data'), { headers: { Authorization: 'Bearer ' + token } });
    } catch (e) {
      // sin conexión: se usa lo último que se vio, si lo hay
      const cached = ls.get(CACHE_KEY);
      if (cached) { try { apply(JSON.parse(cached)); return { ok: true, offline: true }; } catch (e2) {} }
      return { error: 'offline' };
    }
    if (res.status === 401) { token = ''; ls.del(TOKEN_KEY); return { needsCode: true }; }
    if (!res.ok) return { error: 'server' };
    const data = await res.json();
    syncReset(data.reset);
    try { apply(data); } catch (e) { return { error: 'server' }; }
    ls.set(CACHE_KEY, JSON.stringify(data));
    return { ok: true };
  }

  async function boot() {
    if (!token) return { needsCode: true };
    return load();
  }

  async function login(code) {
    let res;
    try {
      res = await fetch(url('/api/login'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }),
      });
    } catch (e) { return { error: 'No hay conexión. Inténtalo de nuevo.' }; }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return { error: j.error || 'No he podido entrar.' };
    token = j.token; ls.set(TOKEN_KEY, token);
    return load();
  }

  const authHeaders = () => ({ Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' });
  /* anota en el servidor que se ha abierto una pieza (fire-and-forget; si no hay red no pasa nada) */
  function opened(id, pid) {
    try { fetch(url('/api/opened'), { method: 'POST', headers: authHeaders(), body: JSON.stringify({ id, pid }) }).catch(() => {}); } catch (e) {}
  }
  async function getPet() {
    try {
      const r = await fetch(url('/api/pet'), { headers: authHeaders() });
      if (!r.ok) return undefined;
      return (await r.json()).pet || null;
    } catch (e) { return undefined; }
  }
  function putPet(pet) {
    try { fetch(url('/api/pet'), { method: 'PUT', headers: authHeaders(), body: JSON.stringify(pet) }).catch(() => {}); } catch (e) {}
  }

  /* ---- avisos al móvil ---- */
  const b64ToBytes = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); s += '='.repeat((4 - s.length % 4) % 4); return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
  const pushOk = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  async function pushState() {
    if (!pushOk()) return 'no';
    if (Notification.permission === 'denied') return 'denied';
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && await reg.pushManager.getSubscription();
      return sub && Notification.permission === 'granted' ? 'on' : 'off';
    } catch (e) { return 'off'; }
  }
  async function pushOn() {
    if (!pushOk()) throw new Error('Este navegador no permite avisos');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Sin permiso para avisar');
    const reg = await navigator.serviceWorker.ready;
    const k = await fetch(url('/api/push/key'), { headers: authHeaders() });
    if (!k.ok) throw new Error('No se pudo preparar el aviso');
    const key = (await k.json()).key;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
    const r = await fetch(url('/api/push/subscribe'), { method: 'POST', headers: authHeaders(), body: JSON.stringify({ endpoint: sub.endpoint }) });
    if (!r.ok) throw new Error('No se pudo guardar el aviso');
  }
  async function pushOff() {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && await reg.pushManager.getSubscription();
      if (sub) {
        await fetch(url('/api/push/subscribe'), { method: 'DELETE', headers: authHeaders(), body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
        await sub.unsubscribe();
      }
    } catch (e) {}
  }

  return { pushState, pushOn, pushOff, boot, login, load, opened, getPet, putPet, gifts: () => gifts, photo: (key, pid) => photos[key + '/' + pid] || null, today: () => today };
})();
