/* El compañero: se elige la primera vez, crece con los años juntos y se mima una vez al día */
(function(){
  const KEY='cb_mascota_v1';
  const START=new Date(2026,7,9);               // 9 de agosto de 2026: desde cuándo estáis juntos
  const PETS={
    planta:{n:'La plantita',d:'Crece de brote a flor',art:'una plantita',st:['Brote','Creciendo','Con capullo','En flor']},
    pato:{n:'El patito',d:'Del huevo al pato adulto',art:'un patito',st:['Huevo','Rompiendo el cascarón','Patito','Pato adulto']},
    casita:{n:'Nuestra casita',d:'Se construye para los dos',art:'una casita',st:['Tienda','Cabaña','Casita con jardín','Hogar']},
    bebe:{n:'El bebé',d:'Toda una vida, de bebé a abuelo',art:'un bebé',st:['Bebé','Joven','Adulto','Anciano']}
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
    const PREV={planta:4,pato:3,casita:3,bebe:1};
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
  const FRASES=['Hoy me alegra que estés aquí.','Contigo todo es más bonito.','Eres mi parte favorita del día.','Gracias por cuidarme.','Hoy toca sonreír un poquito más.','Estoy creciendo gracias a ti.','Un día más juntos, un día mejor.','Me haces muy feliz.','Quédate un ratito conmigo.','Tienes algo bonito esperándote en el buzón.','Cada carta es un abrazo guardado.','Hoy es un buen día para quererse.','Te mando un abrazo enorme.','Nada me gusta más que verte llegar.'];
  const DAY=86400000;
  const ymd=d=>d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();
  const ayer=()=>ymd(new Date(Date.now()-DAY));
  function streak(v){ return (v.mimo===today()||v.mimo===ayer())?(v.racha||0):0; }
  function daysTogether(){ return Math.max(0,Math.floor((new Date()-START)/DAY)); }
  function nextStage(y){
    const need=[1,3,6][stage(y)-1]; if(need==null) return null;
    const from=new Date(START.getFullYear()+(stage(y)===1?0:[0,1,3][stage(y)-1]),START.getMonth(),START.getDate());
    const to=new Date(START.getFullYear()+need,START.getMonth(),START.getDate());
    const total=to-from, pct=Math.max(0,Math.min(100,Math.round((new Date()-from)/total*100)));
    const left=Math.max(0,Math.ceil((to-new Date())/DAY));
    return {pct,left,to};
  }
  function leftText(n){ if(n>=60){ const m=Math.round(n/30.44); return m+' meses'; } return n+(n===1?' día':' días'); }
  function panel(){
    const v=load(); if(!v) return;
    const y=years(), P=PETS[v.pet], done=v.mimo===today(), nx=nextStage(y), st=stage(y);
    const bar=nx?('<div class="pet-next"><b>Siguiente etapa: '+esc(P.st[st].toLowerCase())+'</b><div class="pet-bar"><i style="width:'+nx.pct+'%"></i></div><span>Dentro de '+leftText(nx.left)+'</span></div>')
      :'<div class="pet-next"><b>Etapa final</b><div class="pet-bar"><i style="width:100%"></i></div><span>'+(y>=9?'Ya brilla por vuestros '+(y+1)+' años juntos':'Ya ha crecido del todo')+'</span></div>';
    open('<p class="pet-top">Tu compañero</p><h2>'+esc(P.n)+'</h2>'+
      '<div class="pet-big" id="pet-stage" data-pet="'+v.pet+'">'+art(v.pet,y)+'<div class="pet-say" id="pet-say"></div></div>'+
      '<div class="pet-stats"><div><b>'+daysTogether()+'</b><small>días juntos</small></div><div><b id="pet-rc">'+streak(v)+'</b><small>mimos seguidos</small></div><div><b>'+st+'/4</b><small>etapa · '+esc(P.st[st-1].toLowerCase())+'</small></div></div>'+bar+
      '<button class="pet-cta pet-cta-h" id="pet-mimo" type="button"'+(done?' disabled':'')+'>'+(done?'Mimo de hoy ✓':'💛 Dar un mimo')+'</button>'+
      '<div class="pet-row"><button class="pet-sec" id="pet-change" type="button">🔄 Cambiar</button><button class="pet-sec" id="pet-close" type="button">Cerrar</button></div>');
    $('pet-close').onclick=close;
    $('pet-change').onclick=()=>{ draft={name:v.name,pet:v.pet}; stepPick(); const n=$('pet-next'); n.onclick=()=>{ const w=load()||{}; w.pet=draft.pet; save(w); close(); apply(); }; };
    const stg=$('pet-stage'); stg.onclick=()=>{ stg.classList.remove('boing'); void stg.offsetWidth; stg.classList.add('boing'); };
    const say=$('pet-say'); if(done){ say.textContent=FRASES[(v.fi||0)%FRASES.length]; say.classList.add('on'); }
    const m=$('pet-mimo'); if(m) m.onclick=()=>{
      const w=load()||v; w.racha=(w.mimo===ayer()?(w.racha||0):0)+1; w.mimo=today(); w.fi=Math.floor(Math.random()*FRASES.length); save(w);
      for(let i=0;i<7;i++){ const h=document.createElement('i'); h.className='pet-heart'; h.textContent='💛'; h.style.left=(20+Math.random()*60)+'%'; h.style.animationDelay=(i*90)+'ms'; stg.appendChild(h); }
      stg.classList.remove('boing'); void stg.offsetWidth; stg.classList.add('boing');
      say.textContent=FRASES[w.fi]; say.classList.add('on'); $('pet-rc').textContent=w.racha; m.disabled=true; m.textContent='Mimo de hoy ✓';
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
