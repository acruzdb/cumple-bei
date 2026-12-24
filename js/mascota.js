/* El compañero: se elige la primera vez, crece con los años juntos y se mima una vez al día */
(function(){
  const KEY='cb_mascota_v1';
  const START=new Date(2026,7,9);               // 9 de agosto de 2026: desde cuándo estáis juntos
  const PETS={
    planta:{n:'La plantita',d:'Crece de brote a flor',art:'una plantita',st:['Brote','Creciendo','Con capullo','En flor']},
    pato:{n:'El patito',d:'Un patito mimoso',art:'un patito',st:['Recién llegado','Crecidito','Con su bufanda','Enamorado']},
    casita:{n:'Nuestra casita',d:'Se construye para los dos',art:'una casita',st:['Tienda','Cabaña','Casita con jardín','Hogar']},
    bebe:{n:'El bebé',d:'Crece como un bebé de verdad',art:'un bebé',st:['Recién nacido','Sentadito','Primeros pasos','Ya es un peque']}
  };
  const $=id=>document.getElementById(id);
  const svg=(p,s)=>(window.MASCOTAS_SVG&&MASCOTAS_SVG[p]&&MASCOTAS_SVG[p][s])||'';
  const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function load(){ try{ return JSON.parse(localStorage.getItem(KEY))||null; }catch(e){ return null; } }
  function save(v){ try{ localStorage.setItem(KEY,JSON.stringify(v)); }catch(e){} }
  function years(now){ now=now||new Date(); let y=now.getFullYear()-START.getFullYear();
    if(now<new Date(now.getFullYear(),START.getMonth(),START.getDate())) y--; return Math.max(0,y); }
  function stage(y){ return y>=6?4:y>=3?3:y>=1?2:1; }
  function today(){ const d=new Date(); return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate(); }
  function decade(y){ const n=y+1; return n>=50?'#ffc83a':n>=25?'#dfe8f2':n>=10?'#ffe08a':''; }
  function art(p,y){
    let s=svg(p,stage(y)); const c=y>=6?decade(y):'';
    if(c) s=s.replace(/<svg([^>]*)>/,'<svg$1><defs><radialGradient id="aura"><stop offset="0" stop-color="'+c+'" stop-opacity=".9"/><stop offset=".6" stop-color="'+c+'" stop-opacity=".3"/><stop offset="1" stop-color="'+c+'" stop-opacity="0"/></radialGradient></defs><circle cx="60" cy="62" r="58" fill="url(#aura)"/>');
    return s;
  }
  function stageText(p,y){
    const st=PETS[p].st[stage(y)-1];
    if(y===0) return st+' · primer año';
    return st+' · '+(y===1?'1 año':y+' años')+' juntos';
  }
  const wrap=()=>$('pet-wrap');
  function open(html){ const w=wrap(); w.innerHTML='<div class="pet-card">'+html+'</div>'; w.classList.add('is-open'); w.setAttribute('aria-hidden','false'); }
  function close(){ const w=wrap(); w.classList.remove('is-open'); w.setAttribute('aria-hidden','true'); }

  /* ---- bienvenida: nombre → elegir → qué es ---- */
  let draft={name:'',pet:'pato'};
  function stepName(){
    open('<h2>¡Hola!</h2><p class="pet-l">Antes de entrar, ¿cómo te llamas?</p>'+
      '<input id="pet-name" class="pet-input" type="text" maxlength="24" autocomplete="off" placeholder="Tu nombre" value="'+esc(draft.name)+'">'+
      '<button class="pet-cta" id="pet-next" type="button">Seguir</button>');
    const i=$('pet-name'); setTimeout(()=>i.focus(),50);
    const go=()=>{ draft.name=i.value.trim()||'Bei'; stepPick(); };
    $('pet-next').onclick=go; i.onkeydown=e=>{ if(e.key==='Enter') go(); };
  }
  function stepPick(){
    const cards=Object.keys(PETS).map(k=>'<button class="pet-opt'+(k===draft.pet?' on':'')+'" data-p="'+k+'" type="button"><span class="pet-opt-art">'+svg(k,2)+'</span><span><b>'+PETS[k].n+'</b><small>'+PETS[k].d+'</small></span></button>').join('');
    open('<h2>Elige a tu compañero</h2><p class="pet-l">Vivirá contigo en el buzón</p>'+cards+'<button class="pet-cta" id="pet-next" type="button">Seguir</button>');
    wrap().querySelectorAll('.pet-opt').forEach(b=>b.onclick=()=>{ draft.pet=b.dataset.p; wrap().querySelectorAll('.pet-opt').forEach(x=>x.classList.toggle('on',x===b)); });
    $('pet-next').onclick=stepExplain;
  }
  function stepExplain(){
    const p=draft.pet,P=PETS[p];
    open('<div class="pet-big">'+art(p,years())+'</div><h2>'+P.n+'</h2>'+
      '<div class="pet-q"><b>¿Qué es?</b>Un compañero que vive en tu buzón y te recibe cada vez que entras. Puedes cambiarlo cuando quieras sin perder lo que ha crecido.</div>'+
      '<div class="pet-q"><b>¿Para qué sirve?</b>Es un detalle para acompañar las cartas: te da la bienvenida y guarda el recuerdo de cada año juntos.</div>'+
      '<div class="pet-q"><b>¿Cómo y por qué crece?</b>Crece con el tiempo que lleváis juntos, y le puedes dar un mimo al día. Nunca se pone triste: si faltas un día, solo se echa una siesta.</div>'+
      '<button class="pet-cta" id="pet-ok" type="button">Quiero '+(p==='casita'?'a ':'a ')+esc(P.n.replace(/^(El|La) /,'').toLowerCase())+'</button><button class="pet-back" id="pet-back" type="button">Volver</button>');
    $('pet-back').onclick=stepPick;
    $('pet-ok').onclick=()=>{ save({name:draft.name,pet:p,mimo:'',racha:0}); close(); apply(true); };
  }

  /* ---- el compañero en el buzón ---- */
  function apply(){
    const v=load(); const btn=$('pet-btn'); if(!btn) return;
    if(!v){ btn.hidden=true; return; }
    $('owner-name').textContent=v.name||'Bei';
    btn.hidden=false; btn.dataset.pet=v.pet; btn.innerHTML=art(v.pet,years());
  }
  function panel(){
    const v=load(); if(!v) return;
    const y=years(), done=v.mimo===today();
    open('<div class="pet-big" id="pet-stage" data-pet="'+v.pet+'">'+art(v.pet,y)+'</div><h2>'+esc(PETS[v.pet].n)+'</h2><p class="pet-l">'+esc(stageText(v.pet,y))+'</p>'+
      '<p class="pet-txt">'+(done?'Hoy ya le has dado su mimo. Vuelve mañana.':'Hola, '+esc(v.name||'Bei')+'. ¿Le das un mimo?')+'</p>'+
      '<button class="pet-cta" id="pet-mimo" type="button"'+(done?' disabled':'')+'>'+(done?'Mimo de hoy ✓':'Dar un mimo 💛')+'</button>'+
      '<button class="pet-back" id="pet-change" type="button">Cambiar de compañero</button><button class="pet-back" id="pet-close" type="button">Cerrar</button>');
    $('pet-close').onclick=close;
    $('pet-change').onclick=()=>{ draft={name:v.name,pet:v.pet}; stepPick(); const n=$('pet-next'); n.onclick=()=>{ const p=draft.pet; const w=load()||{}; w.pet=p; save(w); close(); apply(); }; };
    const st=$('pet-stage'); st.onclick=()=>{ st.classList.remove('boing'); void st.offsetWidth; st.classList.add('boing'); };
    const m=$('pet-mimo'); if(m) m.onclick=()=>{
      v.mimo=today(); save(v);
      const s=$('pet-stage'); for(let i=0;i<7;i++){ const h=document.createElement('i'); h.className='pet-heart'; h.textContent='💛'; h.style.left=(20+Math.random()*60)+'%'; h.style.animationDelay=(i*90)+'ms'; s.appendChild(h); }
      s.classList.add('boing'); m.disabled=true; m.textContent='Mimo de hoy ✓';
    };
  }
  function init(){
    document.addEventListener('animationend',e=>{ if(e.animationName==='pethop'){ const t=e.target.closest('.hop,.boing'); if(t) t.classList.remove('hop','boing'); } });
    const b=$('pet-btn'); if(b) b.onclick=()=>{ b.classList.remove('hop'); void b.offsetWidth; b.classList.add('hop'); setTimeout(panel,320); };
    wrap().addEventListener('click',e=>{ if(e.target===wrap() && load()) close(); });
    if(!load()){ draft={name:'Bei',pet:'pato'}; stepPick(); } else apply();
  }
  window.Mascota={init,apply,years,stage};
})();
