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
const tableView   = document.getElementById('table-view');
const tablePieces = document.getElementById('table-pieces');
const tableTitle  = document.getElementById('table-title');
const tableSub    = document.getElementById('table-sub');
const tableBack   = document.getElementById('table-back');
const slotsGrid   = document.getElementById('slots-grid');
const toastEl     = document.getElementById('toast');
const closeBtn    = document.getElementById('close-btn');

const postcardEl      = document.getElementById('postcard');
const postcardFlipEl  = document.getElementById('postcard-flip');
const postcardPhotoEl = document.getElementById('postcard-photo');
const postcardFallback= document.getElementById('postcard-fallback');
const postcardHintEl  = document.getElementById('postcard-hint');
const postcardStampYearEl = document.getElementById('postcard-stamp-year');
const postcardMsgEl   = document.getElementById('postcard-msg');

const envelopeEl    = document.getElementById('envelope');
const sealEl        = document.getElementById('seal');

const letterPaperEl    = document.getElementById('letter-paper');
const letterScrollEl   = document.getElementById('letter-scroll');
const letterTitleEl    = document.getElementById('letter-title');
const letterBodyEl     = document.getElementById('letter-body');
const letterSignEl     = document.getElementById('letter-sign');
const letterPostmarkEl = document.getElementById('letter-postmark');

let toastTimer = null;
let slotOpening = false;
let current = null;   // { ctx, piece, backTo }
let flowToken = 0;
const STEP_FADE_MS = 500;

/* ---------------- Utilidades ---------------- */
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const SHORT_MONTHS = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const POSTAL_DEFAULT = {
  'cumple': 'Feliz cumpleaños,\npreciosa', 'ano-nuevo': 'Feliz año nuevo,\npreciosa', 'san-valentin': 'Feliz San Valentín,\npreciosa',
  'navidad': 'Feliz Navidad,\npreciosa', 'aniversario': 'Feliz aniversario,\npreciosa'
};
const pieceKey = (ctx, p) => `${ctx.key}:${p.pid}`;

/* Un "contexto" describe una carta del buzón (cumpleaños o fecha especial) */
function ctxOfBirthday(l){
  return {
    key: l.key, kind: 'birthday', title: `${l.age} años`, theme: l.theme || 'cumple', seal: l.seal || 'corazon',
    dateParts: { d: BIRTHDAY_DAY, m: BIRTHDAY_MONTH, y: l.year }, stampText: String(l.year),
    postmark: `28 de ${MONTHS_ES[7]} de ${l.year}`, legacy: l.key, pieces: l.pieces,
  };
}
function ctxOfSpecial(item){
  const [y, m, d] = item.date.split('-').map(Number);
  return {
    key: item.id, kind: 'special', title: item.name, theme: item.theme || 'cumple', seal: item.seal || 'corazon',
    dateParts: { d, m, y }, stampText: `${String(d).padStart(2, '0')}·${String(m).padStart(2, '0')}`,
    postmark: `${d} de ${MONTHS_ES[m - 1]} de ${y}`, legacy: 's-' + item.id, pieces: item.pieces,
  };
}

/* ---------------- Construir los casilleros ---------------- */
function piecesBadges(pieces){
  return pieces.map(p => `<i class="pp pp-${p.type}"></i>`).join('');
}
function buildSlots(){
  slotsGrid.innerHTML = '';
  const unlockedYears = LETTERS.filter(l => l.unlocked).map(l => l.year);
  const currentYear = unlockedYears.length ? Math.max(...unlockedYears) : null;

  const frag = document.createDocumentFragment();

  LETTERS.forEach((letter) => {
    const btn = document.createElement('button');
    btn.className = 'slot';
    btn.dataset.key = letter.key;
    btn.type = 'button';
    if (letter.unlocked){
      btn.classList.add('is-unlocked');
      btn.dataset.keys = letter.pieces.map(p => pieceKey(letter, p)).join(',');
      btn.dataset.legacy = letter.key;
    }
    if (letter.year === currentYear) btn.classList.add('is-current');

    const n = letter.pieces.length;
    btn.setAttribute('aria-label',
      letter.unlocked
        ? `Cumpleaños número ${letter.age} (${letter.year}): ${n === 1 ? 'una pieza' : n + ' piezas'}`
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
        ${letter.unlocked ? `<span class="plate-pieces">${piecesBadges(letter.pieces)}</span>` : ''}
        <span class="slot-led"></span>
        <span class="slot-knob"></span>
        <span class="read-stamp">LEÍDA</span>
      </span>
    `;

    if (letter.unlocked){
      const preview = btn.querySelector('.slot-preview');
      const firstPostal = letter.pieces.find(p => p.type === 'postal' && p.photo);
      if (firstPostal) resolvePhoto(letter.key, firstPostal.pid).then(src => {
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

/* Precarga la foto de una postal y devuelve su dirección, o null */
const photoCache = {};
function resolvePhoto(key, pid){
  const id = key + '/' + pid;
  if (!photoCache[id]){
    photoCache[id] = new Promise(resolve => {
      const u = Api.photo(key, pid);
      if (!u){ resolve(null); return; }
      const img = new Image();
      img.onload = () => resolve(u);
      img.onerror = () => resolve(null);
      img.src = u;
    });
  }
  return photoCache[id];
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
    openCollection(ctxOfBirthday(letter));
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

/* ---------------- Vistas: buzón · mesa · carta ---------------- */
function goTo(name){
  mailboxView.classList.toggle('is-active', name === 'mailbox');
  tableView.classList.toggle('is-active', name === 'table');
  tableView.setAttribute('aria-hidden', String(name !== 'table'));
  letterView.classList.toggle('is-active', name === 'letter');
  letterView.setAttribute('aria-hidden', String(name !== 'letter'));
  document.body.classList.toggle('in-letter', name === 'letter');
  document.body.classList.toggle('in-table', name === 'table');
}

/* Una carta con una sola pieza se abre directa; con varias, se extienden sobre la mesa */
function openCollection(ctx){
  const pieces = ctx.pieces || [];
  if (!pieces.length) return;
  if (pieces.length === 1){ showPiece(ctx, pieces[0], 'mailbox'); return; }
  showTable(ctx);
}

function showTable(ctx){
  tableView.dataset.theme = ctx.theme;
  tableTitle.textContent = ctx.title;
  tableSub.textContent = ctx.postmark;
  tablePieces.innerHTML = '';
  ctx.pieces.forEach((p, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = pieceKey(ctx, p);
    b.dataset.legacy = ctx.legacy;
    const tilt = [-4, 3, -2, 4, -3, 2, -5, 3, -2, 4][i % 10];
    b.style.setProperty('--tilt', tilt + 'deg');
    b.style.setProperty('--i', i);
    if (p.type === 'postal'){
      b.className = 'tp tp-postal' + (p.orientation === 'vertical' ? ' is-vertical' : '');
      b.setAttribute('aria-label', 'Postal');
      b.innerHTML = '<span class="tp-photo"></span><span class="tp-label">Postal</span><span class="read-stamp">LEÍDA</span>';
      resolvePhoto(ctx.key, p.pid).then(src => { if (src) b.querySelector('.tp-photo').style.backgroundImage = `url('${src}')`; });
    } else {
      b.className = 'tp tp-carta';
      b.setAttribute('aria-label', 'Carta');
      b.innerHTML = '<span class="tp-env"><i class="tp-flap"></i><i class="tp-seal"></i></span><span class="tp-label">Carta</span><span class="read-stamp">LEÍDA</span>';
    }
    b.addEventListener('click', () => { Sound.play('flip'); showPiece(ctx, p, 'table'); });
    tablePieces.appendChild(b);
  });
  applyRead();
  tableView.scrollTop = 0;
  goTo('table');
  tableBack.onclick = () => { goTo('mailbox'); };
}

/* ---------------- Estado de los pasos (postal → sobre → carta) ---------------- */
function printLetterNode(node){
  const root = document.createElement('div'); root.id = 'print-root'; root.appendChild(node);
  document.body.appendChild(root); document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); root.remove(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 60);
}
document.getElementById('pdf-btn').addEventListener('click', () => {
  if (!current || current.piece.type !== 'carta') return;
  const c = letterScrollEl.cloneNode(true);
  c.className = 'cs'; c.removeAttribute('id'); c.removeAttribute('style');
  const cs = getComputedStyle(letterScrollEl);
  c.style.setProperty('--parchment', cs.backgroundColor);
  if (!c.dataset.ink && c.dataset.paper !== 'noche') {
    [['.letter-title', '.letter-title'], ['.letter-body', '.letter-body'], ['.letter-sign', '.letter-sign'], ['.letter-postmark', '.letter-postmark']].forEach(([s]) => {
      const o = letterScrollEl.querySelector(s), n = c.querySelector(s);
      if (o && n) n.style.color = getComputedStyle(o).color;
    });
  }
  c.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
  printLetterNode(c);
});
function setStep(activeEl){
  [postcardEl, envelopeEl, letterPaperEl].forEach(el => {
    el.classList.toggle('is-active', el === activeEl);
  });
  document.getElementById('letter-view').classList.toggle('has-letter', activeEl === letterPaperEl);
}

function resetFlow(){
  // Se reinicia todo sin transiciones: si no, la postal que quedaba "activa" reaparecía un instante al abrir la carta
  const steps = [postcardEl, envelopeEl, letterPaperEl];
  steps.forEach(el => el.style.transition = 'none');
  postcardFlipEl.classList.remove('is-flipped');
  postcardEl.classList.remove('is-leaving');
  envelopeEl.classList.remove('is-open');
  letterPaperEl.classList.remove('unroll');
  steps.forEach(el => el.classList.remove('is-active'));
  void postcardEl.offsetWidth;                 // fija el estado "apagado" antes de volver a activar transiciones
  steps.forEach(el => el.style.transition = '');
}

/* ---------------- Mostrar una pieza (postal o carta) ---------------- */
function showPiece(ctx, piece, backTo){
  flowToken++;
  resetFlow();
  current = { ctx, piece, backTo };
  letterView.dataset.theme = ctx.theme;
  document.querySelectorAll('.seal-half use').forEach(u => u.setAttribute('href', '#wax-' + ctx.seal));
  const dp = ctx.dateParts;
  document.getElementById('pm-d').textContent = dp.d;
  document.getElementById('pm-m').textContent = MONTHS_ES[dp.m - 1].slice(0, 3).toUpperCase();
  document.getElementById('pm-y').textContent = dp.y;
  closeBtn.innerHTML = `<span aria-hidden="true">←</span> ${backTo === 'table' ? 'Volver a la mesa' : 'Volver al buzón'}`;

  if (piece.type === 'postal'){
    postcardEl.classList.remove('photo-missing');
    const u = Api.photo(ctx.key, piece.pid);
    postcardPhotoEl.onerror = () => postcardEl.classList.add('photo-missing');
    postcardPhotoEl.alt = 'Postal para Bei';
    if (u) postcardPhotoEl.src = u; else { postcardPhotoEl.removeAttribute('src'); postcardEl.classList.add('photo-missing'); }
    postcardEl.classList.toggle('is-vertical', piece.orientation === 'vertical');
    postcardStampYearEl.textContent = ctx.stampText;
    postcardMsgEl.innerHTML = esc(piece.text || POSTAL_DEFAULT[ctx.theme] || POSTAL_DEFAULT.cumple).replace(/\n/g, '<br>');
    postcardHintEl.textContent = 'Toca la postal para darle la vuelta';
    setStep(postcardEl);
  } else {
    letterPostmarkEl.textContent = ctx.postmark;
    const lt = piece.title || (ctx.kind === 'birthday' ? ctx.title : '');
    letterTitleEl.textContent = lt;
    letterTitleEl.hidden = !lt;
    letterBodyEl.innerHTML = piece.body.map(p => `<p>${p}</p>`).join('');
    letterSignEl.innerHTML = esc(piece.sign || 'A.').replace(/\n/g, '<br>');
    const st = piece.style || {};
    const set = (k, v) => v ? letterScrollEl.setAttribute('data-' + k, v) : letterScrollEl.removeAttribute('data-' + k);
    set('font', st.font); set('paper', st.paper || 'pergamino'); set('ink', st.ink); set('decor', st.decor);
    set('sticker', st.sticker); set('size', st.size); set('cap', st.cap === false ? 'off' : '');
    letterPaperEl.setAttribute('data-paper', st.paper || 'pergamino');
    setStep(envelopeEl);
    sealEl.onclick = breakSeal;
  }
  goTo('letter');
}

/* ---------------- Interacción con la postal ---------------- */
postcardFlipEl.addEventListener('click', () => {
  if (!current || current.piece.type !== 'postal') return;
  if (postcardEl.classList.contains('is-leaving')) return;

  if (!postcardFlipEl.classList.contains('is-flipped')){
    Sound.play('flip');
    postcardFlipEl.classList.add('is-flipped');
    markRead(pieceKey(current.ctx, current.piece));
    Api.opened(current.ctx.key, current.piece.pid);
    postcardHintEl.textContent = current.backTo === 'table' ? 'Tócala de nuevo para volver a la mesa' : 'Tócala de nuevo para volver al buzón';
    return;
  }
  postcardEl.classList.add('is-leaving');
  setTimeout(closeFlow, STEP_FADE_MS * 0.6);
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
    markRead(pieceKey(current.ctx, current.piece));
    Api.opened(current.ctx.key, current.piece.pid);
    letterPaperEl.classList.add('unroll');
    setStep(letterPaperEl);
    letterScrollEl.scrollTop = 0;
    letterScrollEl.focus({ preventScroll: true });
  }, 950);
}

/* ---------------- Volver (a la mesa o al buzón) ---------------- */
function closeFlow(){
  if (!current) return;
  const { ctx, piece, backTo } = current;
  const fresh = pieceKey(ctx, piece);
  if (backTo === 'table'){ goTo('table'); } else { goTo('mailbox'); }
  const tok = ++flowToken;
  setTimeout(() => { applyRead(fresh); if (tok === flowToken) resetFlow(); }, 450);
  if (backTo !== 'table') current = null;
}
closeBtn.addEventListener('click', closeFlow);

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
/* Una pieza está leída si se marcó ella o la carta entera (marca de la versión anterior) */
function elRead(el, list){
  if (el.dataset.legacy && list.includes(el.dataset.legacy)) return true;
  const keys = (el.dataset.keys || el.dataset.key || '').split(',').filter(Boolean);
  return keys.length > 0 && keys.every(k => list.includes(k));
}
function applyRead(freshKey){
  const l = readList();
  document.querySelectorAll('[data-key]').forEach(el => {
    const read = elRead(el, l);
    const was = el.classList.contains('is-read');
    el.classList.toggle('is-read', read);
    if (read && !was && freshKey && ((el.dataset.keys || el.dataset.key).split(',').includes(freshKey))){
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
const spNext       = document.getElementById('sp-next');
const spCal        = document.getElementById('sp-cal');
const spSeg        = document.getElementById('sp-seg');
const SEEN_KEY = 'bei-special-seen';
const OCC = {
  'ano-nuevo':    { label: 'Año Nuevo',      icon: '🎆' },
  'san-valentin': { label: 'San Valentín',   icon: '💘' },
  'aniversario':  { label: 'Aniversarios',   icon: '💍' },
  'navidad':      { label: 'Navidad',        icon: '🎄' },
  'otras':        { label: 'Otras fechas',   icon: '✨' }
};
let spMode = 'folders';
const spOpenFolders = new Set();
let spFoldersInit = false;
let calMonth = null;     // { y, m }

function formatDMY(item){
  const [y, m, d] = item.date.split('-');
  return `${d}-${m}-${y}`;
}
function prettyDate(item){
  const [y, m, d] = item.date.split('-').map(Number);
  return `${d} ${SHORT_MONTHS[m - 1]} ${y}`;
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
  return daysUntil(item) <= 0 && item.ready && !seenList().includes(item.id);
}
function countdownLabel(n){
  if (n <= 0) return 'Ábrela hoy';
  if (n === 1) return 'Mañana';
  return `en ${n} días`;
}

function specialStatus(item){
  const n = daysUntil(item);
  if (n > 0) return { cls: 'is-wait', text: `🔒 ${countdownLabel(n)}` };
  if (!item.ready) return { cls: 'is-wait', text: 'Se está escribiendo' };
  if (isNewSpecial(item)) return { cls: 'is-new', text: '¡Nueva!' };
  return { cls: 'is-open', text: 'Abierta' };
}

function specialRowEl(item){
  const st = specialStatus(item);
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'sp-item ' + st.cls;
  b.dataset.key = 's-' + item.id;
  b.dataset.legacy = 's-' + item.id;
  if (item.ready) b.dataset.keys = item.pieces.map(p => pieceKey(ctxOfSpecial(item), p)).join(',');
  const [y, m, d] = item.date.split('-').map(Number);
  b.setAttribute('aria-label', `${item.name}, ${d}-${m}-${y}. ${st.text}`);
  b.innerHTML = `
    <span class="sp-item-date"><b>${d}</b><i>${SHORT_MONTHS[m - 1]}</i></span>
    <span class="sp-item-main"><span class="sp-item-name">${esc(item.name)}</span><span class="sp-item-year">${y}</span></span>
    <span class="sp-chip">${st.text}</span>`;
  b.addEventListener('click', () => onSpecialClick(item));
  return b;
}

function renderNext(){
  const locked = SPECIAL.filter(i => daysUntil(i) > 0).sort((a, b) => a.days - b.days)[0];
  const fresh = SPECIAL.find(isNewSpecial);
  const it = fresh || locked;
  spNext.hidden = !it;
  if (!it) return;
  const n = daysUntil(it);
  spNext.className = 'sp-next' + (fresh ? ' is-fresh' : '');
  spNext.innerHTML = `
    <span class="sp-next-ico">${esc(it.icon)}</span>
    <span class="sp-next-txt"><small>${fresh ? 'Tienes una carta nueva' : 'La próxima en llegar'}</small><b>${esc(it.name)}</b><em>${prettyDate(it)}</em></span>
    <span class="sp-next-cd">${fresh ? 'Ábrela' : (n === 1 ? 'Mañana' : `${n}<small>días</small>`)}</span>`;
  spNext.onclick = () => onSpecialClick(it);
}

function renderFolders(){
  specialRow.innerHTML = '';
  if (!SPECIAL.length){
    specialRow.innerHTML = '<p class="sp-empty">Aquí irán llegando cartas en días señalados 💌</p>';
    return;
  }
  const next = SPECIAL.filter(i => daysUntil(i) > 0).sort((a, b) => a.days - b.days)[0];
  if (!spFoldersInit){
    spFoldersInit = true;
    SPECIAL.filter(isNewSpecial).forEach(i => spOpenFolders.add(i.occasion));
    if (next) spOpenFolders.add(next.occasion);
    if (!spOpenFolders.size) spOpenFolders.add(SPECIAL[0].occasion);
  }
  // primero las carpetas con cartas nuevas y luego las que antes recibirán una
  const rank = oc => {
    const its = SPECIAL.filter(i => i.occasion === oc);
    if (its.some(isNewSpecial)) return -1;
    const waits = its.map(daysUntil).filter(n => n > 0);
    return waits.length ? Math.min(...waits) : 99999;
  };
  Object.keys(OCC).sort((a, b) => rank(a) - rank(b)).forEach(oc => {
    const items = SPECIAL.filter(i => i.occasion === oc).sort((a, b) => a.date.localeCompare(b.date));
    if (!items.length) return;
    const open = spOpenFolders.has(oc);
    const nNew = items.filter(isNewSpecial).length;
    const folder = document.createElement('section');
    folder.className = 'sp-folder' + (open ? ' is-open' : '');
    const head = document.createElement('button');
    head.type = 'button'; head.className = 'sp-folder-head';
    head.setAttribute('aria-expanded', String(open));
    head.innerHTML = `
      <span class="sp-folder-ico">${OCC[oc].icon}</span>
      <span class="sp-folder-name">${OCC[oc].label}<small>${items.length === 1 ? '1 carta' : items.length + ' cartas'}${nNew ? ` · ${nNew} ${nNew === 1 ? 'nueva' : 'nuevas'}` : ''}</small></span>
      ${nNew ? '<span class="sp-folder-dot"></span>' : ''}
      <span class="sp-folder-chev" aria-hidden="true">›</span>`;
    head.addEventListener('click', () => {
      if (spOpenFolders.has(oc)) spOpenFolders.delete(oc); else spOpenFolders.add(oc);
      renderFolders();
    });
    const list = document.createElement('div');
    list.className = 'sp-folder-list';
    items.forEach(i => list.appendChild(specialRowEl(i)));
    folder.append(head, list);
    specialRow.appendChild(folder);
  });
}

/* ---- Calendario ---- */
function todayParts(){
  const t = Api.today() || new Date().toISOString().slice(0, 10);
  const [y, m, d] = t.split('-').map(Number);
  return { y, m, d };
}
function renderCalendar(){
  const t = todayParts();
  if (!calMonth) calMonth = { y: t.y, m: t.m };
  const { y, m } = calMonth;
  const first = new Date(y, m - 1, 1);
  const offset = (first.getDay() + 6) % 7;           // lunes = 0
  const days = new Date(y, m, 0).getDate();
  const monthKey = `${y}-${String(m).padStart(2, '0')}`;
  const inMonth = SPECIAL.filter(i => i.date.startsWith(monthKey));
  const byDay = {};
  inMonth.forEach(i => { (byDay[Number(i.date.slice(8))] = byDay[Number(i.date.slice(8))] || []).push(i); });
  const bdayHere = m === BIRTHDAY_MONTH;

  const stamps = SPECIAL.map(i => i.date.slice(0, 7)).concat([`${t.y}-${String(t.m).padStart(2, '0')}`]).sort();
  const minKey = stamps[0], maxKey = stamps[stamps.length - 1];
  const prevOk = monthKey > minKey, nextOk = monthKey < maxKey;

  let cells = '';
  for (let i = 0; i < offset; i++) cells += '<span class="cal-d is-void"></span>';
  for (let d = 1; d <= days; d++){
    const its = byDay[d] || [];
    const isToday = t.y === y && t.m === m && t.d === d;
    const isBday = bdayHere && d === BIRTHDAY_DAY;
    let cls = 'cal-d' + (isToday ? ' is-today' : '') + (its.length ? ' has-item' : '') + (isBday ? ' is-bday' : '');
    const first = its[0];
    if (first){ const st = specialStatus(first); cls += ' ' + st.cls; }
    const inner = `<b>${d}</b>${its.length ? `<i>${esc(its[0].icon)}</i>` : (isBday ? '<i>🎂</i>' : '')}`;
    cells += (its.length || isBday)
      ? `<button type="button" class="${cls}" data-day="${d}" aria-label="${d} de ${MONTHS_ES[m - 1]}${its.length ? ': ' + esc(its.map(x => x.name).join(', ')) : ': tu cumpleaños'}">${inner}</button>`
      : `<span class="${cls}">${inner}</span>`;
  }
  spCal.innerHTML = `
    <div class="cal-head">
      <button type="button" class="cal-nav" data-nav="-1" aria-label="Mes anterior" ${prevOk ? '' : 'disabled'}>‹</button>
      <span class="cal-title">${MONTHS_ES[m - 1]} ${y}</span>
      <button type="button" class="cal-nav" data-nav="1" aria-label="Mes siguiente" ${nextOk ? '' : 'disabled'}>›</button>
    </div>
    <div class="cal-week"><span>L</span><span>M</span><span>X</span><span>J</span><span>V</span><span>S</span><span>D</span></div>
    <div class="cal-grid">${cells}</div>
    <div class="cal-list" id="cal-list"></div>`;
  const list = spCal.querySelector('#cal-list');
  if (!inMonth.length) list.innerHTML = '<p class="sp-empty">Este mes no llega ninguna carta especial.</p>';
  inMonth.sort((a, b) => a.date.localeCompare(b.date)).forEach(i => list.appendChild(specialRowEl(i)));
  spCal.querySelectorAll('.cal-nav').forEach(b => b.addEventListener('click', () => {
    let nm = m + Number(b.dataset.nav), ny = y;
    if (nm < 1){ nm = 12; ny--; } else if (nm > 12){ nm = 1; ny++; }
    calMonth = { y: ny, m: nm }; renderCalendar(); applyRead();
  }));
  spCal.querySelectorAll('.cal-d[data-day]').forEach(b => b.addEventListener('click', () => {
    const its = byDay[Number(b.dataset.day)] || [];
    if (!its.length){ showToast('¡Tu cumpleaños! 🎂'); return; }
    if (its.length === 1) onSpecialClick(its[0]);
  }));
}

function setSpMode(mode){
  spMode = mode;
  spSeg.querySelectorAll('button').forEach(b => {
    const on = b.dataset.mode === mode;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-selected', String(on));
  });
  specialRow.hidden = mode !== 'folders';
  spCal.hidden = mode !== 'calendar';
  if (mode === 'calendar'){
    const next = SPECIAL.filter(i => daysUntil(i) > 0).sort((a, b) => a.days - b.days)[0];
    if (!calMonth && next) calMonth = { y: Number(next.date.slice(0, 4)), m: Number(next.date.slice(5, 7)) };
    renderCalendar();
  }
  applyRead();
}
spSeg.addEventListener('click', e => {
  const b = e.target.closest('button[data-mode]');
  if (b) setSpMode(b.dataset.mode);
});

function renderSpecial(){
  const newCount = SPECIAL.filter(isNewSpecial).length;
  specialDot.hidden = newCount === 0;
  specialDot.textContent = newCount;
  specialBtn.classList.toggle('is-pulse', newCount > 0);
  renderNext();
  renderFolders();
  if (spMode === 'calendar') renderCalendar();
  applyRead();
}

const spNotify = document.getElementById('sp-notify');
async function renderNotify(){
  const st = await Api.pushState();
  if (st === 'no'){ spNotify.hidden = true; return; }
  spNotify.hidden = false;
  spNotify.dataset.state = st;
  spNotify.innerHTML = st === 'on'
    ? '<span>🔔</span><span><b>Avisos activados</b><small>Te avisaré cuando llegue algo nuevo · toca para quitarlos</small></span>'
    : st === 'denied'
    ? '<span>🔕</span><span><b>Avisos bloqueados</b><small>Actívalos en los ajustes del navegador para esta web</small></span>'
    : '<span>🔔</span><span><b>Avísame cuando llegue algo nuevo</b><small>Una notificación en el móvil, aunque no tengas la web abierta</small></span>';
}
spNotify.addEventListener('click', async () => {
  const st = spNotify.dataset.state;
  if (st === 'denied'){ showToast('Tienes los avisos bloqueados: actívalos en los ajustes del navegador 🔕'); return; }
  try {
    if (st === 'on'){ await Api.pushOff(); showToast('Avisos desactivados'); }
    else { await Api.pushOn(); showToast('¡Listo! Te avisaré cuando llegue algo nuevo 🔔'); }
  } catch (e){ showToast(e.message || 'No se pudo cambiar el aviso'); }
  renderNotify();
});

function openSpecial(){
  renderSpecial();
  renderNotify();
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
  if (!item.ready){
    showToast('Esta carta todavía se está escribiendo 🖋️');
    return;
  }
  markSeen(item.id);
  closeSpecial();
  setTimeout(() => {
    openCollection(ctxOfSpecial(item));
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
    const postal = firstUnlocked && firstUnlocked.pieces.find(p => p.type === 'postal' && p.photo);
    return postal ? resolvePhoto(firstUnlocked.key, postal.pid) : null;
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

let petStarted=false;
function startApp(){
  buildSlots();
  renderSpecial();
  if (!petStarted && window.Mascota){ petStarted=true; Mascota.init(); }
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

/* ---------------- Rincón de recuerdos: una medalla por cada carta que ya se puede abrir ---------------- */
window.showMemories = function(){
  const items = [];
  LETTERS.filter(l => l.unlocked && (l.pieces || []).length).forEach(l => items.push({ label: String(l.year), sub: `${l.age} años`, ctx: () => ctxOfBirthday(l) }));
  SPECIAL.filter(s => s.unlocked && (s.pieces || []).length).forEach(s => items.push({ label: s.icon || '💌', sub: s.name, ctx: () => ctxOfSpecial(s) }));
  const e = Mascota.esc;
  const shelf = items.length
    ? '<div class="mem-shelf">' + items.map((it, i) => `<button class="mem-medal" data-i="${i}" type="button"><b>${e(it.label)}</b><small>${e(it.sub)}</small></button>`).join('') + '</div>'
    : '<p class="pet-txt">Aquí irán apareciendo las cartas que vayas recibiendo.</p>';
  Mascota.open('<p class="pet-top">Tu estantería</p><h2>Rincón de recuerdos</h2><p class="pet-l">Toca una medalla para volver a abrir su carta</p>' + shelf +
    '<div class="pet-row"><button class="pet-sec" id="mem-back" type="button">← Volver</button></div>');
  document.getElementById('mem-back').onclick = () => Mascota.panel();
  document.querySelectorAll('.mem-medal').forEach(b => b.onclick = () => {
    const it = items[Number(b.dataset.i)];
    Mascota.close();
    setTimeout(() => openCollection(it.ctx()), 250);
  });
};
