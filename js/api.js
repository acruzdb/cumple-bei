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

  function photoUrl(id) { return url('/api/photo/' + encodeURIComponent(id) + '?t=' + encodeURIComponent(token)); }

  /* vuelca lo que manda el servidor en LETTERS y SPECIAL */
  function apply(data) {
    LETTERS.forEach(l => {
      l.unlocked = false; l.body = []; l.heading = ''; delete l.theme; delete l.seal;
      l.orientation = 'horizontal';
    });
    Object.keys(photos).forEach(k => delete photos[k]);
    (data.letters || []).forEach(d => {
      const l = LETTERS.find(x => x.year === d.year);
      if (!l) return;
      Object.assign(l, {
        unlocked: true, heading: d.heading || '', orientation: d.orientation || 'horizontal',
        theme: d.theme, seal: d.seal, body: d.body || [],
      });
      if (d.photo) photos[d.year] = photoUrl(d.photo);
    });
    SPECIAL.length = 0;
    (data.special || []).forEach(s => {
      SPECIAL.push({
        id: s.id, icon: s.icon || '💌', name: s.name, date: s.date, days: s.days,
        heading: s.heading, theme: s.theme, seal: s.seal, orientation: s.orientation,
        body: s.body || [],
      });
      if (s.photo) photos[s.id] = photoUrl(s.photo);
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
    ls.set(CACHE_KEY, JSON.stringify(data));
    apply(data);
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

  return { boot, login, load, photo: key => photos[key] || null };
})();
