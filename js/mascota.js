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
  const API=()=>(typeof Api!=='undefined'?Api:null);   // Api es un const de otro script: no cuelga de window
  const $=id=>document.getElementById(id);
  const svg=(p,s)=>(window.MASCOTAS_SVG&&MASCOTAS_SVG[p]&&MASCOTAS_SVG[p][s])||'';
  const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function load(){ try{ return JSON.parse(localStorage.getItem(KEY))||null; }catch(e){ return null; } }
  function save(v){ v.u=Date.now(); try{ localStorage.setItem(KEY,JSON.stringify(v)); }catch(e){} if(API()&&API().putPet) API().putPet(v); }

  /* ---- armario: accesorios (se dibujan encima del compañero) ---- */
  const ITEMS={
    'gorro-navidad':['Gorro de Navidad','🎅'],'gorro-fiesta':['Gorro de fiesta','🥳'],
    'gafas':['Gafas de sol','🕶️'],'corona-flores':['Corona de flores','🌸'],'lazo':['Lazo','🎀']
  };
  /* mimos seguidos (mejor racha) que desbloquean cada accesorio */
  const REWARDS=[[7,'lazo'],[21,'gafas'],[50,'corona-flores'],[100,'gorro-fiesta']];
  /* dónde está la cabeza en cada dibujo (viewBox 120): cx, top = coronilla, hw = medio ancho, ey = altura de los ojos, ex = separación de ojos */
  const ANCHOR={
    planta:{1:{cx:59,top:58,hw:10},2:{cx:60,top:25,hw:9},3:{cx:60,top:11,hw:8},4:{cx:60,top:28,hw:20}},
    pato:{1:{cx:60,top:44,hw:21},2:{cx:60,top:46,hw:16,ey:58,ex:6.5},3:{cx:60,top:44,hw:19,ey:59,ex:8},4:{cx:60,top:32,hw:23,ey:50,ex:9}},
    casita:{1:{cx:56,top:46,hw:13},2:{cx:46,top:32,hw:15},3:{cx:45,top:26,hw:15},4:{cx:48,top:8,hw:8}},
    bebe:{1:{cx:60,top:33,hw:27,ey:58,ex:10},2:{cx:60,top:25,hw:19,ey:42,ex:8},3:{cx:60,top:17,hw:15,ey:34,ex:6.5},4:{cx:60,top:21,hw:17,ey:38,ex:8.5}}
  };
  function fits(pet,st,item){
    const a=(ANCHOR[pet]||{})[st]; if(!a) return false;
    if(item==='gorro-navidad'||item==='gorro-fiesta') return true;
    if(item==='lazo') return pet!=='casita'&&!(pet==='pato'&&st===1);
    return a.ey!=null && !(pet==='pato'&&st===1);          // gafas y corona: solo quien tiene cara
  }
  function accSvg(item,a){
    const {cx,top,hw}=a, w=hw*1.05, h=hw*1.35, f=n=>Math.round(n*10)/10;
    if(item==='gorro-navidad') return '<g class="acc">'+
      '<path d="M'+f(cx-w)+' '+f(top+3)+' Q'+f(cx-w*.3)+' '+f(top-h*1.05)+' '+f(cx+w*.8)+' '+f(top-h*.55)+' Q'+f(cx+w*.95)+' '+f(top-h*.1)+' '+f(cx+w)+' '+f(top+3)+' Z" fill="#d83a3a" stroke="#a52424" stroke-width=".8"/>'+
      '<path d="M'+f(cx-w*.6)+' '+f(top-h*.5)+' Q'+f(cx-w*.2)+' '+f(top-h*.85)+' '+f(cx+w*.3)+' '+f(top-h*.75)+'" fill="none" stroke="#ff8b8b" stroke-width="1.4" stroke-linecap="round" opacity=".7"/>'+
      '<rect x="'+f(cx-w-1)+'" y="'+f(top-1.5)+'" width="'+f(2*w+2)+'" height="'+f(hw*.34)+'" rx="'+f(hw*.17)+'" fill="#fffaf0" stroke="#e6d9c2" stroke-width=".6"/>'+
      '<circle cx="'+f(cx+w*.8)+'" cy="'+f(top-h*.55)+'" r="'+f(hw*.2)+'" fill="#fffaf0" stroke="#e6d9c2" stroke-width=".6"/></g>';
    if(item==='gorro-fiesta') return '<g class="acc" transform="rotate(10 '+cx+' '+top+')">'+
      '<path d="M'+f(cx-w*.65)+' '+f(top+4)+' L'+f(cx)+' '+f(top-h*1.25)+' L'+f(cx+w*.65)+' '+f(top+4)+' Z" fill="#8e5bd6" stroke="#6b3fb0" stroke-width=".8"/>'+
      '<path d="M'+f(cx-w*.38)+' '+f(top-h*.25)+' L'+f(cx+w*.38)+' '+f(top-h*.25)+'" stroke="#ffd23f" stroke-width="'+f(hw*.16)+'"/>'+
      '<path d="M'+f(cx-w*.18)+' '+f(top-h*.7)+' L'+f(cx+w*.18)+' '+f(top-h*.7)+'" stroke="#ff7ab6" stroke-width="'+f(hw*.13)+'"/>'+
      '<circle cx="'+f(cx-w*.2)+'" cy="'+f(top-h*.05)+'" r="'+f(hw*.07)+'" fill="#fff"/><circle cx="'+f(cx+w*.25)+'" cy="'+f(top+h*.02)+'" r="'+f(hw*.07)+'" fill="#ffd23f"/>'+
      '<circle cx="'+f(cx)+'" cy="'+f(top-h*1.25)+'" r="'+f(hw*.17)+'" fill="#ffd23f" stroke="#d9a800" stroke-width=".6"/></g>';
    if(item==='gafas'){
      const r=Math.max(4,a.ex*.78), y=a.ey, x1=cx-a.ex, x2=cx+a.ex;
      return '<g class="acc"><path d="M'+f(x1-r)+' '+f(y)+' L'+f(x1-r-a.ex*.9)+' '+f(y-2)+' M'+f(x2+r)+' '+f(y)+' L'+f(x2+r+a.ex*.9)+' '+f(y-2)+'" stroke="#1d1d2b" stroke-width="1.3" stroke-linecap="round" fill="none"/>'+
        '<path d="M'+f(x1+r*.7)+' '+f(y-1)+' Q'+f(cx)+' '+f(y-3)+' '+f(x2-r*.7)+' '+f(y-1)+'" stroke="#1d1d2b" stroke-width="1.3" fill="none"/>'+
        '<rect x="'+f(x1-r)+'" y="'+f(y-r*.8)+'" width="'+f(2*r)+'" height="'+f(r*1.7)+'" rx="'+f(r*.6)+'" fill="#1d1d2b" stroke="#000" stroke-width=".5"/>'+
        '<rect x="'+f(x2-r)+'" y="'+f(y-r*.8)+'" width="'+f(2*r)+'" height="'+f(r*1.7)+'" rx="'+f(r*.6)+'" fill="#1d1d2b" stroke="#000" stroke-width=".5"/>'+
        '<path d="M'+f(x1-r*.5)+' '+f(y-r*.4)+' l'+f(r*.55)+' '+f(-r*.05)+' M'+f(x2-r*.5)+' '+f(y-r*.4)+' l'+f(r*.55)+' '+f(-r*.05)+'" stroke="#8fb3ff" stroke-width="1" stroke-linecap="round" opacity=".8"/></g>';
    }
    if(item==='corona-flores'){
      let s='<g class="acc"><path d="M'+f(cx-hw*.95)+' '+f(top+hw*.3)+' Q'+f(cx)+' '+f(top-hw*.25)+' '+f(cx+hw*.95)+' '+f(top+hw*.3)+'" stroke="#3f9a4a" stroke-width="1.6" fill="none" stroke-linecap="round"/>';
      const cols=['#ff7ab6','#ffffff','#ffd23f','#ffffff','#ff7ab6'];
      for(let i=-2;i<=2;i++){
        const x=cx+i*hw*.45, y=top+hw*.1+Math.abs(i)*Math.abs(i)*hw*.06+(i===0?-1:0), r=hw*.17;
        for(let k=0;k<5;k++){ const t=k*72*Math.PI/180; s+='<circle cx="'+f(x+Math.cos(t)*r)+'" cy="'+f(y+Math.sin(t)*r)+'" r="'+f(r*.78)+'" fill="'+cols[i+2]+'" stroke="#00000022" stroke-width=".3"/>'; }
        s+='<circle cx="'+f(x)+'" cy="'+f(y)+'" r="'+f(r*.55)+'" fill="'+(cols[i+2]==='#ffd23f'?'#ff8a3d':'#ffd23f')+'"/>';
      }
      return s+'</g>';
    }
    if(item==='lazo'){
      const x=cx+hw*.55, y=top+hw*.2, r=hw*.34;
      return '<g class="acc"><path d="M'+f(x)+' '+f(y)+' L'+f(x-r*1.5)+' '+f(y-r*.85)+' L'+f(x-r*1.4)+' '+f(y+r*.85)+' Z M'+f(x)+' '+f(y)+' L'+f(x+r*1.5)+' '+f(y-r*.85)+' L'+f(x+r*1.4)+' '+f(y+r*.85)+' Z" fill="#ff5c8a" stroke="#c93a66" stroke-width=".7" stroke-linejoin="round"/>'+
        '<circle cx="'+f(x)+'" cy="'+f(y)+'" r="'+f(r*.45)+'" fill="#ff86a8" stroke="#c93a66" stroke-width=".6"/></g>';
    }
    return '';
  }
  function wearSvg(pet,st,item){ return item&&ITEMS[item]&&fits(pet,st,item)?accSvg(item,ANCHOR[pet][st]):''; }
  function years(now){ now=now||new Date(); let y=now.getFullYear()-START.getFullYear();
    if(now<new Date(now.getFullYear(),START.getMonth(),START.getDate())) y--; return Math.max(0,y); }
  function stage(y){ return y>=6?4:y>=3?3:y>=1?2:1; }
  function today(){ const d=new Date(); return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate(); }
  function decade(y){ const n=y+1; return n>=50?'#ffc83a':n>=25?'#dfe8f2':n>=10?'#ffe08a':''; }
  function art(p,y,wear){
    let s=svg(p,stage(y)); const c=y>=6?decade(y):'';
    if(c) s=s.replace(/<svg([^>]*)>/,'<svg$1><defs><radialGradient id="aura"><stop offset="0" stop-color="'+c+'" stop-opacity=".9"/><stop offset=".6" stop-color="'+c+'" stop-opacity=".3"/><stop offset="1" stop-color="'+c+'" stop-opacity="0"/></radialGradient></defs><circle cx="60" cy="62" r="58" fill="url(#aura)"/>');
    const acc=wearSvg(p,stage(y),wear); if(acc) s=s.replace(/<\/svg>\s*$/,acc+'</svg>');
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
    $('pet-ok').onclick=()=>{ save({name:draft.name,pet:p,mimo:'',racha:0,best:0,mimos:0,wear:'',seen:[]}); close(); apply(true); if(pendingGifts(load()).length) showGift(); };
  }

  /* ---- el compañero en el buzón ---- */
  function apply(){
    const v=load(); const btn=$('pet-btn'); if(!btn) return;
    if(!v){ btn.hidden=true; return; }
    $('owner-name').textContent=v.name||'Bei';
    btn.hidden=false; btn.dataset.pet=v.pet; btn.innerHTML=art(v.pet,years(),v.wear);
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
  const MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  function fechaLarga(d){ return d.getDate()+' de '+MESES[d.getMonth()]+' de '+d.getFullYear(); }
  // diferencia de calendario entre dos fechas: años, meses y días completos
  function diff(a,b){
    let y=b.getFullYear()-a.getFullYear(), m=b.getMonth()-a.getMonth(), d=b.getDate()-a.getDate();
    if(d<0){ m--; d+=new Date(b.getFullYear(),b.getMonth(),0).getDate(); }
    if(m<0){ y--; m+=12; }
    return {y:Math.max(0,y),m:Math.max(0,m),d:Math.max(0,d)};
  }
  function partes(x){
    const o=[]; if(x.y) o.push(x.y+(x.y===1?' año':' años')); if(x.m) o.push(x.m+(x.m===1?' mes':' meses')); if(x.d||!o.length) o.push(x.d+(x.d===1?' día':' días'));
    return o.length>1?o.slice(0,-1).join(', ')+' y '+o[o.length-1]:o[0];
  }
  function hoy0(){ const n=new Date(); return new Date(n.getFullYear(),n.getMonth(),n.getDate()); }
  function leftText(n){ if(n>=60){ const m=Math.round(n/30.44); return m+' meses'; } return n+(n===1?' día':' días'); }

  /* ---- qué tiene desbloqueado: regalos recibidos + mimos seguidos ---- */
  const giftList=()=>((API()&&API().gifts&&API().gifts())||[]).filter(g=>ITEMS[g.item]);
  function unlocked(v){
    const set={}, best=Math.max(v.best||0,v.racha||0);
    REWARDS.forEach(r=>{ if(best>=r[0]) set[r[1]]='racha'; });
    giftList().forEach(g=>{ set[g.item]='regalo'; });
    return set;
  }
  function reward(item){ const r=REWARDS.find(x=>x[1]===item); return r?r[0]:0; }
  function nextReward(v){
    const best=Math.max(v.best||0,v.racha||0), un=unlocked(v);
    return REWARDS.find(r=>best<r[0]&&!un[r[1]])||null;
  }
  /* regalos aún sin ver: se enseñan una vez, al entrar */
  function pendingGifts(v){ const seen=v.seen||[]; return giftList().filter(g=>seen.indexOf(g.id)<0); }
  function showGift(){
    const v=load(); if(!v) return;
    const g=pendingGifts(v)[0]; if(!g) return;
    const I=ITEMS[g.item];
    open('<p class="pet-top">Un regalo para ti</p><div class="pet-gift-ico">'+I[1]+'</div><h2>'+esc(I[0])+'</h2>'+
      (g.note?'<p class="pet-gift-note">«'+esc(g.note)+'»</p>':'<p class="pet-l">Alguien ha pensado en ti y en tu compañero.</p>')+
      '<button class="pet-cta pet-cta-h" id="gift-wear" type="button">Ponérselo</button>'+
      '<div class="pet-row"><button class="pet-sec" id="gift-later" type="button">Luego</button></div>');
    const done=wear=>{ const w=load()||v; w.seen=(w.seen||[]).concat(g.id).slice(-60); if(wear) w.wear=g.item; save(w); apply(); if(pendingGifts(w).length) showGift(); else if(wear) panel(); else close(); };
    $('gift-wear').onclick=()=>done(true);
    $('gift-later').onclick=()=>done(false);
  }

  /* ---- armario ---- */
  function wardrobe(){
    const v=load(); if(!v) return;
    const y=years(), st=stage(y), un=unlocked(v), nx=nextReward(v), keys=Object.keys(ITEMS);
    const cell=k=>{
      const ok=!!un[k], can=ok&&fits(v.pet,st,k), on=v.wear===k;
      const prev=ok?art(v.pet,y,k):'<div class="pet-lock">🔒</div>';
      const sub=ok?(can?(on?'Puesto':(un[k]==='regalo'?'Regalo':'Tuyo')):'No le queda a esta etapa'):(reward(k)?reward(k)+' mimos seguidos':'Sorpresa');
      return '<button class="acc-cell'+(on?' on':'')+(ok?'':' lock')+'" data-k="'+k+'" type="button"'+(can?'':' disabled')+'><span class="acc-prev">'+prev+'</span><b>'+esc(ITEMS[k][0])+'</b><small>'+sub+'</small></button>';
    };
    const best=Math.max(v.best||0,v.racha||0);
    open('<p class="pet-top">Tu compañero</p><h2>Armario</h2>'+
      '<p class="pet-l">'+(nx?'Tu mejor racha: '+best+' · el próximo se desbloquea a los '+nx[0]+' mimos seguidos':'Tienes todos los accesorios de mimos')+'</p>'+
      '<div class="acc-grid">'+keys.map(cell).join('')+'</div>'+
      '<div class="pet-row">'+(v.wear?'<button class="pet-sec" id="acc-off" type="button">Quitar</button>':'')+'<button class="pet-sec" id="acc-back" type="button">← Volver</button></div>');
    $('acc-back').onclick=panel;
    const off=$('acc-off'); if(off) off.onclick=()=>{ const w=load()||v; w.wear=''; save(w); apply(); wardrobe(); };
    document.querySelectorAll('.acc-cell').forEach(b=>b.onclick=()=>{ const w=load()||v; w.wear=b.dataset.k; save(w); apply(); panel(); });
  }
  function panel(){
    const v=load(); if(!v) return;
    const y=years(), P=PETS[v.pet], done=v.mimo===today(), nx=nextStage(y), st=stage(y);
    const bar=nx?('<div class="pet-next"><b>Siguiente etapa: '+esc(P.st[st].toLowerCase())+'</b><div class="pet-bar"><i style="width:'+nx.pct+'%"></i></div><span>Faltan '+partes(diff(hoy0(),nx.to))+' · el '+fechaLarga(nx.to)+'</span></div>')
      :'<div class="pet-next"><b>Etapa final</b><div class="pet-bar"><i style="width:100%"></i></div><span>'+(y>=9?'Ya brilla por vuestros '+(y+1)+' años juntos':'Ya ha crecido del todo')+'</span></div>';
    open('<p class="pet-top">Tu compañero</p><h2>'+esc(P.n)+'</h2>'+
      '<div class="pet-big" id="pet-stage" data-pet="'+v.pet+'">'+art(v.pet,y,v.wear)+'<div class="pet-say" id="pet-say"></div></div>'+
      '<div class="pet-stats"><div><b>'+daysTogether()+'</b><small>días juntos</small></div><div><b id="pet-rc">'+streak(v)+'</b><small>mimos seguidos</small></div><div><b>'+st+'/4</b><small>etapa · '+esc(P.st[st-1].toLowerCase())+'</small></div></div>'+
      '<p class="pet-since">💛 Juntos desde el <b>'+fechaLarga(START)+'</b><br>'+partes(diff(START,hoy0()))+' a vuestro lado</p>'+bar+
      '<button class="pet-cta pet-cta-h" id="pet-mimo" type="button"'+(done?' disabled':'')+'>'+(done?'Mimo de hoy ✓':'💛 Dar un mimo')+'</button>'+
      '<div class="pet-row"><button class="pet-sec" id="pet-mem" type="button">🏅 Recuerdos</button><button class="pet-sec" id="pet-acc" type="button">👒 Armario</button><button class="pet-sec" id="pet-change" type="button">🔄 Cambiar</button><button class="pet-sec" id="pet-close" type="button">Cerrar</button></div>');
    $('pet-acc').onclick=wardrobe;
    $('pet-close').onclick=close;
    $('pet-mem').onclick=()=>{ if(window.showMemories) window.showMemories(); };
    $('pet-change').onclick=()=>{ draft={name:v.name,pet:v.pet}; stepPick(); const n=$('pet-next'); n.onclick=()=>{ const w=load()||{}; w.pet=draft.pet; save(w); close(); apply(); }; };
    const stg=$('pet-stage'); stg.onclick=()=>{ stg.classList.remove('boing'); void stg.offsetWidth; stg.classList.add('boing'); };
    const say=$('pet-say'); if(done){ say.textContent=FRASES[(v.fi||0)%FRASES.length]; say.classList.add('on'); }
    const m=$('pet-mimo'); if(m) m.onclick=()=>{
      const w=load()||v; const antes=unlocked(w); w.racha=(w.mimo===ayer()?(w.racha||0):0)+1; w.best=Math.max(w.best||0,w.racha); w.mimos=(w.mimos||0)+1; w.mimo=today(); w.fi=Math.floor(Math.random()*FRASES.length); save(w);
      for(let i=0;i<7;i++){ const h=document.createElement('i'); h.className='pet-heart'; h.textContent='💛'; h.style.left=(20+Math.random()*60)+'%'; h.style.animationDelay=(i*90)+'ms'; stg.appendChild(h); }
      stg.classList.remove('boing'); void stg.offsetWidth; stg.classList.add('boing');
      say.textContent=FRASES[w.fi]; say.classList.add('on');
      const nuevo=Object.keys(unlocked(w)).filter(k=>!antes[k])[0];
      if(nuevo){ const t=document.createElement('p'); t.className='pet-unlock'; t.textContent='🎁 ¡Nuevo accesorio: '+ITEMS[nuevo][0].toLowerCase()+'! Míralo en el armario'; m.after(t); }
      $('pet-rc').textContent=w.racha; m.disabled=true; m.textContent='Mimo de hoy ✓';
    };
  }
  /* junto al servidor: gana lo más reciente y nada de lo ganado se pierde */
  async function sync(){
    const sv=await (API()&&API().getPet?API().getPet():undefined);
    if(sv===undefined) return;                       // sin conexión: se sigue con lo local
    const lo=load();
    if(!sv){ if(lo&&API()) API().putPet(lo); return; }
    if(!lo){ try{ localStorage.setItem(KEY,JSON.stringify(sv)); }catch(e){} return; }
    const nw=(sv.u||0)>(lo.u||0)?sv:lo, od=nw===sv?lo:sv;
    const mix=Object.assign({},od,nw);
    mix.best=Math.max(sv.best||0,lo.best||0); mix.mimos=Math.max(sv.mimos||0,lo.mimos||0);
    mix.seen=Array.from(new Set((sv.seen||[]).concat(lo.seen||[]))).slice(-60);
    try{ localStorage.setItem(KEY,JSON.stringify(mix)); }catch(e){}
    if(JSON.stringify(mix)!==JSON.stringify(sv)&&API()) API().putPet(mix);
  }
  async function init(){
    document.addEventListener('animationend',e=>{ if(e.animationName==='pethop'){ const t=e.target.closest('.hop,.boing'); if(t) t.classList.remove('hop','boing'); } });
    const b=$('pet-btn'); if(b) b.onclick=()=>{ b.classList.remove('hop'); void b.offsetWidth; b.classList.add('hop'); setTimeout(panel,320); };
    wrap().addEventListener('click',e=>{ if(e.target===wrap() && load()) close(); });
    if(load()) apply();
    await sync();
    if(!load()){ draft={name:'Bei',pet:'pato'}; stepPick(); return; }
    apply();
    if(pendingGifts(load()).length) showGift();
  }
  window.Mascota={init,apply,years,stage,open,close,panel,esc,art,wearSvg,fits};
})();
