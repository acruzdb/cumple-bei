// =========================================================
// LÓGICA — no hace falta tocar este archivo para añadir cartas
// o fotos: se escriben desde el panel de administración del servidor
// =========================================================

const MONTHS_ES = [
  "enero","febrero","marzo","abril","mayo","junio",
  "julio","agosto","septiembre","octubre","noviembre","diciembre"
];

const mailboxView = document.getElementById('mailbox-view');
const letterView  = document.getElementById('letter-view');
const slotsGrid   = document.getElementById('slots-grid');
const toastEl     = document.getElementById('toast');
const closeBtn    = document.getElementById('close-btn');

const postcardEl      = document.getElementById('postcard');
const postcardFlipEl  = document.getElementById('postcard-flip');
const postcardPhotoEl = document.getElementById('postcard-photo');
const postcardFallback= document.getElementById('postcard-fallback');
const postcardHintEl  = document.getElementById('postcard-hint');
const postcardStampYearEl = document.getElementById('postcard-stamp-year');

const envelopeEl    = document.getElementById('envelope');
const sealEl        = document.getElementById('seal');

const letterPaperEl    = document.getElementById('letter-paper');
const letterScrollEl   = document.getElementById('letter-scroll');
const letterTitleEl    = document.getElementById('letter-title');
const letterBodyEl     = document.getElementById('letter-body');
const letterPostmarkEl = document.getElementById('letter-postmark');

let toastTimer = null;
let slotOpening = false;
let currentReadKey = null;
const STEP_FADE_MS = 500;

/* ---------------- Construir los casilleros ---------------- */
function buildSlots(){
  const unlockedYears = LETTERS.filter(l => l.unlocked).map(l => l.year);
  const currentYear = unlockedYears.length ? Math.max(...unlockedYears) : null;

  const frag = document.createDocumentFragment();

  LETTERS.forEach((letter) => {
    const btn = document.createElement('button');
    btn.className = 'slot';
    btn.dataset.key = 'y' + letter.year;
    btn.type = 'button';
    if (letter.unlocked) btn.classList.add('is-unlocked');
    if (letter.year === currentYear) btn.classList.add('is-current');

    btn.setAttribute('aria-label',
      letter.unlocked
        ? `Postal y carta del cumpleaños número ${letter.age} (${letter.year})`
        : `Casillero ${letter.year}, todavía sin abrir`
    );

    btn.innerHTML = `
      <span class="slot-cavity" aria-hidden="true"></span>
      <span class="slot-preview" aria-hidden="true"></span>
      <span class="slot-door" aria-hidden="true">
        <span class="slot-plate">
          <span class="plate-age">${letter.age}</span>
          <span class="plate-year">${letter.year}</span>
        </span>
        <span class="slot-led"></span>
        <span class="slot-knob"></span>
        <span class="read-stamp">LEÍDA</span>
      </span>
    `;

    if (letter.unlocked){
      const preview = btn.querySelector('.slot-preview');
      resolvePhoto(letter.year).then(src => {
        if (src) preview.style.setProperty('--slot-photo', `url('${src}')`);
      });
    }

    btn.addEventListener('click', () => onSlotClick(letter, btn));
    frag.appendChild(btn);
  });

  slotsGrid.appendChild(frag);
  observeSlots();
  applyRead();
}

/* Precarga la foto de una carta (año o id) y devuelve su dirección, o null */
const photoCache = {};
function resolvePhoto(key){
  if (!photoCache[key]){
    photoCache[key] = new Promise(resolve => {
      const u = Api.photo(key);
      if (!u){ resolve(null); return; }
      const img = new Image();
      img.onload = () => resolve(u);
      img.onerror = () => resolve(null);
      img.src = u;
    });
  }
  return photoCache[key];
}

/* ---------------- Animación de aparición al hacer scroll ---------------- */
function observeSlots(){
  const slots = document.querySelectorAll('.slot');
  if (!('IntersectionObserver' in window)){
    slots.forEach(s => s.classList.add('is-visible'));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting){
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
  slots.forEach(s => io.observe(s));
}

/* ---------------- Click en un casillero ---------------- */
function onSlotClick(letter, btn){
  if (!letter.unlocked){
    Sound.play('knock');
    showToast(`Esta carta llegará el 28 de agosto de ${letter.year} 🖋️`);
    btn.animate(
      [{ transform:'translateX(0)' }, { transform:'translateX(-4px)' },
       { transform:'translateX(4px)' }, { transform:'translateX(0)' }],
      { duration: 260, easing: 'ease-in-out' }
    );
    return;
  }
  if (slotOpening) return;
  slotOpening = true;
  if (navigator.vibrate) navigator.vibrate(10);
  Sound.play('door');
  btn.classList.add('is-opening');           // la puerta se abre y la postal asoma
  setTimeout(() => {
    openLetterFlow(letter);
    setTimeout(() => { btn.classList.remove('is-opening'); slotOpening = false; }, 700);
  }, 1150);
}

/* ---------------- Toast ---------------- */
function showToast(msg){
  clearTimeout(toastTimer);
  toastEl.textContent = msg;
  toastEl.classList.add('is-visible');
  toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2600);
}

/* ---------------- Cargar la foto de la postal ---------------- */
function loadPhoto(key){
  postcardEl.classList.remove('photo-missing');
  const u = Api.photo(key);
  postcardPhotoEl.onerror = () => postcardEl.classList.add('photo-missing');
  postcardPhotoEl.alt = `Foto de Bei, ${key}`;
  if (!u){ postcardPhotoEl.removeAttribute('src'); postcardEl.classList.add('photo-missing'); return; }
  postcardPhotoEl.src = u;
}

/* ---------------- Estado de los pasos (postal → sobre → carta) ---------------- */
function setStep(activeEl){
  [postcardEl, envelopeEl, letterPaperEl].forEach(el => {
    el.classList.toggle('is-active', el === activeEl);
  });
}

function resetFlow(){
  postcardFlipEl.classList.remove('is-flipped');
  postcardEl.classList.remove('is-leaving');
  envelopeEl.classList.remove('is-open');
  letterPaperEl.classList.remove('is-active', 'unroll');
  postcardHintEl.textContent = 'Toca la postal para darle la vuelta';
}

/* ---------------- Abrir el flujo completo para un año ---------------- */
function openLetterFlow(letter){
  resetFlow();
  loadPhoto(letter.photoKey || letter.year);
  postcardEl.classList.toggle('is-vertical', letter.orientation === 'vertical');
  postcardStampYearEl.textContent = letter.stampText || letter.year;

  // matasellos con la fecha real, tema de la ocasión y sello propio
  const dp = letter.dateParts || { d: 28, m: 8, y: letter.year };
  document.getElementById('pm-d').textContent = dp.d;
  document.getElementById('pm-m').textContent = MONTHS_ES[dp.m - 1].slice(0, 3).toUpperCase();
  document.getElementById('pm-y').textContent = dp.y;
  letterView.dataset.theme = letter.theme || 'cumple';
  document.querySelectorAll('.seal-half use').forEach(u => u.setAttribute('href', '#wax-' + (letter.seal || 'corazon')));
  currentReadKey = letter.readKey || ('y' + letter.year);

  letterPostmarkEl.textContent = letter.postmark || `28 de ${MONTHS_ES[7]} de ${letter.year}`;
  letterTitleEl.textContent = letter.heading || `${letter.age} años`;
  letterBodyEl.innerHTML = letter.body.map(p => `<p>${p}</p>`).join('');

  setStep(postcardEl);

  mailboxView.classList.remove('is-active');
  document.body.classList.add('in-letter');
  letterView.classList.add('is-active');
  letterView.setAttribute('aria-hidden', 'false');

  sealEl.onclick = breakSeal;
}

/* ---------------- Interacción con la postal ---------------- */
postcardFlipEl.addEventListener('click', () => {
  if (postcardEl.classList.contains('is-leaving')) return;

  if (!postcardFlipEl.classList.contains('is-flipped')){
    Sound.play('flip');
    postcardFlipEl.classList.add('is-flipped');
    postcardHintEl.textContent = 'Tócala de nuevo para ver la carta';
    return;
  }

  // segunda pulsación: transición sutil de la postal al sobre
  postcardEl.classList.add('is-leaving');
  setTimeout(() => {
    setStep(envelopeEl);
  }, STEP_FADE_MS * 0.6);
});

/* ---------------- Romper el sello ---------------- */
function breakSeal(){
  if (envelopeEl.classList.contains('is-open')) return;
  if (navigator.vibrate) navigator.vibrate(18);
  Sound.play('crack');
  envelopeEl.classList.add('is-open');       // el sello se parte y la solapa se abre
  setTimeout(() => {
    // medimos la hoja para que el rodillo recorra justo su altura al desenrollarse
    letterPaperEl.style.setProperty('--h', letterPaperEl.querySelector('.scroll-sheet').offsetHeight + 'px');
    Sound.play('paper');
    markRead(currentReadKey);
    letterPaperEl.classList.add('unroll');
    setStep(letterPaperEl);
    letterScrollEl.scrollTop = 0;
    letterScrollEl.focus({ preventScroll: true });
  }, 950);
}

/* ---------------- Volver al buzón ---------------- */
closeBtn.addEventListener('click', () => {
  letterView.classList.remove('is-active');
  document.body.classList.remove('in-letter');
  letterView.setAttribute('aria-hidden', 'true');
  mailboxView.classList.add('is-active');
  setTimeout(() => { applyRead(currentReadKey); }, 450);
});

/* ---------------- Cartas leídas ---------------- */
const READ_KEY = 'bei-read';
function readList(){
  try { return JSON.parse(localStorage.getItem(READ_KEY)) || []; } catch (e) { return []; }
}
function markRead(key){
  const l = readList();
  if (!l.includes(key)){
    l.push(key);
    try { localStorage.setItem(READ_KEY, JSON.stringify(l)); } catch (e) {}
    return true;
  }
  return false;
}
function applyRead(freshKey){
  const l = readList();
  document.querySelectorAll('[data-key]').forEach(el => {
    const read = l.includes(el.dataset.key);
    el.classList.toggle('is-read', read);
    if (read && freshKey && el.dataset.key === freshKey){
      el.classList.add('stamp-new');
      setTimeout(() => el.classList.remove('stamp-new'), 1400);
    }
  });
}

/* ---------------- Fechas especiales ---------------- */
const specialBtn   = document.getElementById('special-btn');
const specialDot   = document.getElementById('special-dot');
const specialWrap  = document.getElementById('special-wrap');
const specialShade = document.getElementById('special-shade');
const specialSheet = document.getElementById('special-sheet');
const specialRow   = document.getElementById('special-row');
const SEEN_KEY = 'bei-special-seen';

function specialDate(item){
  const [y, m, d] = item.date.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function formatDMY(item){
  const [y, m, d] = item.date.split('-');
  return `${d}-${m}-${y}`;
}
function daysUntil(item){
  // los días que faltan los calcula el servidor (hora de Madrid), no el móvil
  return typeof item.days === 'number' ? item.days : 9999;
}
function seenList(){
  try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || []; } catch (e) { return []; }
}
function markSeen(id){
  const l = seenList();
  if (!l.includes(id)){
    l.push(id);
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(l)); } catch (e) {}
  }
}
function isNewSpecial(item){
  return daysUntil(item) <= 0 && item.body && item.body.length && !seenList().includes(item.id);
}
function countdownLabel(n){
  if (n <= 0) return 'Ábrela hoy';
  if (n === 1) return 'Mañana';
  return `${n} días`;
}

function renderSpecial(){
  const newCount = SPECIAL.filter(isNewSpecial).length;
  specialDot.hidden = newCount === 0;
  specialDot.textContent = newCount;
  specialBtn.classList.toggle('is-pulse', newCount > 0);

  specialRow.innerHTML = '';
  SPECIAL.forEach(item => {
    const n = daysUntil(item);
    const isNew = isNewSpecial(item);
    const locked = n > 0;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'sp' + (isNew ? ' is-today' : '') + (locked ? ' is-locked' : '');
    card.dataset.key = 's-' + item.id;
    const [y, m, d] = item.date.split('-');
    card.setAttribute('aria-label', `${item.name}, ${d}-${m}-${y}. ` + (locked ? `Faltan ${n} días` : 'Disponible'));
    card.innerHTML = `
      ${isNew ? '<span class="sp-ribbon">¡NUEVA!</span>' : ''}
      <span class="sp-cav" aria-hidden="true"></span>
      <span class="sp-door" aria-hidden="true">
        <span class="sp-ico">${item.icon}</span>
        <span class="sp-plate"><b>${d}-${m}</b><i>${y}</i></span>
        ${locked ? '<span class="sp-lock">🔒</span>' : ''}
        <span class="sp-name">${item.name}</span>
        <span class="sp-cd">${countdownLabel(n)}</span>
        <span class="read-stamp">LEÍDA</span>
      </span>`;
    card.addEventListener('click', () => onSpecialClick(item));
    specialRow.appendChild(card);
  });
  applyRead();
}

function openSpecial(){
  renderSpecial();
  specialSheet.style.transform = '';
  specialWrap.classList.add('is-open');
  specialWrap.setAttribute('aria-hidden', 'false');
}
function closeSpecial(){
  specialWrap.classList.remove('is-open');
  specialWrap.setAttribute('aria-hidden', 'true');
  specialSheet.style.transform = '';
}

function onSpecialClick(item){
  const n = daysUntil(item);
  if (n > 0){
    Sound.play('knock');
    showToast(`Esta carta llegará el ${formatDMY(item)} · ${n === 1 ? 'falta 1 día' : `faltan ${n} días`} 🖋️`);
    return;
  }
  if (!item.body || !item.body.length){
    showToast('Esta carta todavía se está escribiendo 🖋️');
    return;
  }
  markSeen(item.id);
  closeSpecial();
  const [y, m, d] = item.date.split('-').map(Number);
  setTimeout(() => {
    openLetterFlow({
      year: y,
      photoKey: item.id,
      stampText: `${String(d).padStart(2, '0')}·${String(m).padStart(2, '0')}`,
      postmark: `${d} de ${MONTHS_ES[m - 1]} de ${y}`,
      heading: item.heading,
      orientation: item.orientation,
      dateParts: { d, m, y },
      theme: item.theme,
      seal: item.seal,
      readKey: 's-' + item.id,
      body: item.body
    });
    renderSpecial();
  }, 350);
}

specialBtn.addEventListener('click', openSpecial);
specialShade.addEventListener('click', closeSpecial);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSpecial(); });

// arrastrar el panel hacia abajo para cerrarlo
(function(){
  let startY = null, dy = 0;
  specialSheet.addEventListener('touchstart', e => {
    if (specialSheet.scrollTop > 0) return;
    startY = e.touches[0].clientY; dy = 0;
    specialSheet.style.transition = 'none';
  }, { passive: true });
  specialSheet.addEventListener('touchmove', e => {
    if (startY === null) return;
    dy = Math.max(0, e.touches[0].clientY - startY);
    specialSheet.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  specialSheet.addEventListener('touchend', () => {
    if (startY === null) return;
    specialSheet.style.transition = '';
    if (dy > 90) closeSpecial(); else specialSheet.style.transform = '';
    startY = null;
  });
})();

/* ---------------- Botón de sonido ---------------- */
const soundBtn = document.getElementById('sound-btn');
const soundIco = document.getElementById('sound-ico');
function paintSound(){
  soundIco.textContent = Sound.enabled ? '🔊' : '🔇';
  soundBtn.setAttribute('aria-pressed', String(Sound.enabled));
  soundBtn.setAttribute('aria-label', Sound.enabled ? 'Silenciar sonidos' : 'Activar sonidos');
}
soundBtn.addEventListener('click', () => { Sound.set(!Sound.enabled); paintSound(); });
paintSound();

/* ---------------- Instalar como app ---------------- */
let deferredInstall = null;
const installHint  = document.getElementById('install-hint');
const installText  = document.getElementById('install-text');
const installGo    = document.getElementById('install-go');
const installClose = document.getElementById('install-close');
const INSTALL_KEY  = 'bei-install-dismissed';
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredInstall = e;
});
window.addEventListener('appinstalled', () => { installHint.hidden = true; });

function maybeShowInstallHint(){
  let dismissed = false;
  try { dismissed = localStorage.getItem(INSTALL_KEY) === '1'; } catch (e) {}
  if (isStandalone || dismissed) return;
  if (deferredInstall){
    installText.textContent = 'Instala la web para abrirla como una app.';
    installGo.hidden = false;
  } else if (isIOS){
    installText.innerHTML = 'Para tenerla en tu pantalla de inicio, toca <b>Compartir</b> <span aria-hidden="true">⬆︎</span> y luego «Añadir a pantalla de inicio».';
    installGo.hidden = true;
  } else {
    return;
  }
  installHint.hidden = false;
  requestAnimationFrame(() => installHint.classList.add('is-visible'));
}
installClose.addEventListener('click', () => {
  installHint.classList.remove('is-visible');
  setTimeout(() => { installHint.hidden = true; }, 500);
  try { localStorage.setItem(INSTALL_KEY, '1'); } catch (e) {}
});
installGo.addEventListener('click', async () => {
  if (!deferredInstall) return;
  deferredInstall.prompt();
  try { await deferredInstall.userChoice; } catch (e) {}
  deferredInstall = null;
  installHint.classList.remove('is-visible');
  setTimeout(() => { installHint.hidden = true; }, 500);
});
setTimeout(maybeShowInstallHint, 9000);

if ('serviceWorker' in navigator && location.protocol !== 'file:'){
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

/* ---------------- Pantalla de carga ---------------- */
function runLoader(settled){
  const loader = document.getElementById('loader');
  const env    = document.getElementById('loader-env');
  const route  = document.getElementById('loader-route');
  if (!loader) return;
  loader.classList.add('is-play');

  // la carta recorre la curva hasta el buzón
  if (env && route && env.animate){
    const len = route.getTotalLength(), N = 40, frames = [];
    for (let i = 0; i <= N; i++){
      const t = i / N, p = route.getPointAtLength(len * t);
      const q = route.getPointAtLength(Math.min(len, len * t + 2));
      const a = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI * .5;
      frames.push({ transform: `translate(${p.x}px, ${p.y}px) rotate(${a}deg) scale(${t > .93 ? 1 - (t - .93) * 9 : 1})`, opacity: 1, offset: t });
    }
    env.animate(frames, { duration: 2300, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' });
  } else if (env){ env.style.display = 'none'; }

  const minWait = new Promise(r => setTimeout(r, 3300));
  const fonts   = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  const photo   = settled.then(() => {
    const firstUnlocked = LETTERS.find(l => l.unlocked);
    return firstUnlocked ? resolvePhoto(firstUnlocked.year) : null;
  });
  const maxWait = new Promise(r => setTimeout(r, 7000));

  Promise.race([Promise.all([fonts, photo]), maxWait]).then(() => minWait).then(() => {
    loader.classList.add('is-ready');
    setTimeout(() => {
      loader.classList.add('is-done');
      setTimeout(() => loader.remove(), 800);
    }, 350);
  });
}

/* ---------------- Código de acceso ---------------- */
const gateEl   = document.getElementById('gate');
const gateForm = document.getElementById('gate-form');
const gateCode = document.getElementById('gate-code');
const gateErr  = document.getElementById('gate-err');
const gateBtn  = document.getElementById('gate-btn');
const gateText = document.getElementById('gate-text');
let gateMode = 'code';

function showGate(mode){
  gateMode = mode;
  gateErr.textContent = '';
  gateCode.hidden = mode !== 'code';
  gateText.textContent = mode === 'code'
    ? 'Escribe tu código para abrir el buzón.'
    : 'No he podido conectar con el buzón. Revisa la conexión e inténtalo de nuevo.';
  gateBtn.textContent = mode === 'code' ? 'Abrir' : 'Reintentar';
  gateEl.hidden = false;
  requestAnimationFrame(() => gateEl.classList.add('is-visible'));
  if (mode === 'code') setTimeout(() => gateCode.focus({ preventScroll: true }), 4200);
}
function hideGate(){
  gateEl.classList.remove('is-visible');
  setTimeout(() => { gateEl.hidden = true; }, 500);
}

function startApp(){
  buildSlots();
  renderSpecial();
}
function handleBoot(r){
  if (r.ok){ hideGate(); startApp(); }
  else if (r.needsCode) showGate('code');
  else showGate('retry');
}

gateForm.addEventListener('submit', async e => {
  e.preventDefault();
  gateBtn.disabled = true; gateErr.textContent = '';
  let r;
  if (gateMode === 'code'){
    const code = gateCode.value.trim();
    if (!code){ gateBtn.disabled = false; return; }
    r = await Api.login(code);
  } else {
    r = await Api.boot();
  }
  gateBtn.disabled = false;
  if (r.ok){ gateCode.value = ''; handleBoot(r); return; }
  if (r.needsCode){ showGate('code'); return; }
  gateErr.textContent = r.error && r.error !== 'offline' && r.error !== 'server' ? r.error : 'No he podido conectar. Inténtalo de nuevo.';
  gateEl.classList.remove('shake'); void gateEl.offsetWidth; gateEl.classList.add('shake');
});

/* ---------------- Init ---------------- */
const booted = Api.boot();
runLoader(booted);
booted.then(handleBoot);
