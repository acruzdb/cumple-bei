// Panel de administración (se sirve desde /admin; no está en la web pública).
// OJO: dentro del HTML no se usan comillas invertidas ni ${...}, porque
// todo va dentro de una plantilla de JavaScript.
export function adminPage() {
  return `<!doctype html>
<html lang="es"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#fff4e6">
<title>Panel · El correo de Bei</title>
<style>
:root{--bg:#fff4e6;--card:#fffdf8;--ink:#3a2412;--mut:#8a6a4c;--or:#e2711d;--or2:#c85a0d;--line:#ecd6bb;--ok:#2f7d4f;--bad:#b3261e}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.45 -apple-system,system-ui,Segoe UI,Roboto,sans-serif;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)}
header{display:flex;align-items:center;gap:10px;padding:16px 18px 8px}
header h1{font-size:20px;margin:0;flex:1}
main{padding:6px 16px 90px;max-width:720px;margin:0 auto}
.btn{appearance:none;border:0;border-radius:12px;padding:12px 16px;font:inherit;font-weight:600;background:var(--or);color:#fff;cursor:pointer}
.btn.sec{background:#fff;color:var(--or2);border:1.5px solid var(--line)}
.btn.bad{background:#fff;color:var(--bad);border:1.5px solid #f0c7c3}
.btn:disabled{opacity:.5}
.row{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0 14px}
.card{background:var(--card);border:1.5px solid var(--line);border-radius:16px;padding:12px 14px;margin:10px 0;display:flex;gap:12px;align-items:center;cursor:pointer}
.card .ico{width:46px;height:46px;border-radius:12px;background:#ffe9cf;display:grid;place-items:center;font-weight:700;color:var(--or2);font-size:15px;flex:none}
.card .t{font-weight:650}
.card .s{font-size:13px;color:var(--mut)}
.chip{display:inline-block;font-size:12px;border-radius:99px;padding:2px 9px;background:#f3e4cf;color:var(--mut);margin-right:6px}
.chip.ok{background:#dff1e6;color:var(--ok)}
.chip.off{background:#fde7d3;color:var(--or2)}
label{display:block;font-size:13px;font-weight:650;color:var(--mut);margin:14px 0 5px}
input,select,textarea{width:100%;font:inherit;color:var(--ink);background:#fff;border:1.5px solid var(--line);border-radius:12px;padding:11px 12px}
textarea{min-height:260px;resize:vertical;line-height:1.5}
.hint{font-size:12.5px;color:var(--mut);margin-top:4px}
.sheet{position:fixed;inset:0;background:var(--bg);overflow:auto;padding:12px 16px calc(40px + env(safe-area-inset-bottom));display:none;z-index:5}
.sheet.on{display:block}
.sheet .in{max-width:720px;margin:0 auto}
.two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}
.two>div{min-width:0}
input[type=date]{-webkit-appearance:none;appearance:none;display:block;min-width:0;max-width:100%;min-height:49px;text-align:left}
input[type=date]::-webkit-date-and-time-value{text-align:left}
.pic{display:flex;gap:12px;align-items:center;margin-top:6px}
.pic img{width:110px;height:76px;object-fit:cover;border-radius:10px;border:1.5px solid var(--line);background:#fff}
#msg{position:fixed;left:50%;bottom:calc(20px + env(safe-area-inset-bottom));transform:translateX(-50%);background:#3a2412;color:#fff;padding:11px 16px;border-radius:12px;opacity:0;transition:.25s;pointer-events:none;max-width:90%;z-index:9}
#msg.on{opacity:1}
#login{max-width:380px;margin:12vh auto;padding:0 20px;text-align:center}
#login h1{font-size:24px}
</style></head><body>

<section id="login" hidden>
  <h1>💌 Panel de Bei</h1>
  <p class="hint">Entra con tu contraseña de administrador.</p>
  <input id="pw" type="password" autocomplete="current-password" placeholder="Contraseña">
  <div class="row"><button class="btn" id="go" style="width:100%">Entrar</button></div>
</section>

<div id="app" hidden>
  <header><h1>💌 Cartas de Bei</h1><button class="btn sec" id="out">Salir</button></header>
  <main>
    <div class="row">
      <button class="btn" id="newB">+ Carta de cumpleaños</button>
      <button class="btn sec" id="newS">+ Fecha especial</button>
    </div>
    <div id="list"></div>
  </main>
</div>

<div class="sheet" id="sheet"><div class="in">
  <h2 id="shT" style="margin:6px 0 0"></h2>
  <div id="fB">
    <label for="year">Cumpleaños</label>
    <select id="year"></select>
  </div>
  <div id="fS">
    <div class="two">
      <div><label for="name">Nombre del cajón</label><input id="name" maxlength="60" placeholder="Año Nuevo"></div>
      <div><label for="icon">Icono</label><input id="icon" maxlength="8" placeholder="🎆"></div>
    </div>
    <div class="two">
      <div><label for="date">Fecha en que se abre</label><input id="date" type="date"></div>
      <div><label for="sid">Identificador</label><input id="sid" maxlength="40" placeholder="ano-nuevo-2027"></div>
    </div>
    <div class="two">
      <div><label for="theme">Papel y colores</label>
        <select id="theme"><option value="cumple">Cumpleaños</option><option value="ano-nuevo">Año Nuevo</option><option value="san-valentin">San Valentín</option><option value="navidad">Navidad</option><option value="aniversario">Aniversario</option></select></div>
      <div><label for="seal">Sello de cera</label>
        <select id="seal"><option value="corazon">Corazón</option><option value="estrella">Estrella</option><option value="lazo">Lazo</option><option value="copo">Copo</option><option value="anillo">Anillo</option></select></div>
    </div>
  </div>
  <label for="title">Título de la carta</label>
  <input id="title" maxlength="120" placeholder="Vacío = la edad (en cumpleaños)">
  <label for="body">Texto</label>
  <textarea id="body" placeholder="Escribe aquí la carta. Cada línea es un párrafo."></textarea>
  <div class="hint">Cada línea es un párrafo. Las líneas vacías se ignoran.</div>
  <label>Foto de la postal</label>
  <div class="pic"><img id="pv" alt="" hidden><div>
    <input id="file" type="file" accept="image/*" style="display:none">
    <button class="btn sec" id="pick" type="button">Elegir foto</button>
    <button class="btn bad" id="rmPic" type="button" hidden>Quitar</button>
    <div class="hint" id="picInfo"></div></div></div>
  <label for="ori">Orientación de la postal</label>
  <select id="ori"><option value="horizontal">Horizontal</option><option value="vertical">Vertical</option></select>
  <div class="row" style="margin-top:22px">
    <button class="btn" id="save">Guardar</button>
    <button class="btn sec" id="cancel">Cancelar</button>
    <button class="btn bad" id="del">Eliminar</button>
  </div>
</div></div>
<div id="msg"></div>

<script>
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var pw = localStorage.getItem('adm-pw') || '';
  var letters = [], today = '', cur = null, newPhoto = null, removePhoto = false;

  function toast(t){ var m=$('msg'); m.textContent=t; m.classList.add('on'); clearTimeout(toast.t); toast.t=setTimeout(function(){m.classList.remove('on');},2600); }
  function api(path, opt){
    opt = opt || {};
    opt.headers = Object.assign({'Authorization':'Bearer '+pw}, opt.headers||{});
    return fetch(path, opt).then(function(r){
      if (r.status === 401){ localStorage.removeItem('adm-pw'); pw=''; show(false); throw new Error('Contraseña incorrecta'); }
      return r.json().catch(function(){return {};}).then(function(j){ if(!r.ok) throw new Error(j.error||'Error'); return j; });
    });
  }
  function show(on){ $('login').hidden = on; $('app').hidden = !on; }

  function daysTo(d){ var a=d.split('-'), b=today.split('-'); return Math.round((Date.UTC(+a[0],a[1]-1,+a[2])-Date.UTC(+b[0],b[1]-1,+b[2]))/86400000); }

  function load(){
    return api('/api/admin/letters').then(function(r){
      letters = r.letters; today = r.today; show(true); render();
    });
  }
  function render(){
    var l = $('list'); l.innerHTML = '';
    if (!letters.length){ l.innerHTML = '<p class="hint">Todavía no hay cartas. Crea la primera con los botones de arriba.</p>'; return; }
    letters.forEach(function(x){
      var n = daysTo(x.date), c = document.createElement('div'); c.className='card';
      var ico = x.kind==='birthday' ? String(x.year-2004) : (x.icon||'💌');
      var name = x.kind==='birthday' ? ('Cumpleaños '+x.year) : x.name;
      var st = !x.body.length ? '<span class="chip off">Sin texto</span>' : '<span class="chip ok">Escrita</span>';
      st += n<=0 ? '<span class="chip ok">Ya se puede abrir</span>' : '<span class="chip">Se abre en '+n+(n===1?' día':' días')+'</span>';
      st += x.hasPhoto ? '<span class="chip ok">Con foto</span>' : '<span class="chip off">Sin foto</span>';
      c.innerHTML = '<div class="ico"></div><div><div class="t"></div><div class="s"></div><div style="margin-top:4px">'+st+'</div></div>';
      c.querySelector('.ico').textContent = ico;
      c.querySelector('.t').textContent = name;
      c.querySelector('.s').textContent = x.date.split('-').reverse().join('-');
      c.onclick = function(){ edit(x); };
      l.appendChild(c);
    });
  }

  function fillYears(sel){
    var s = $('year'); s.innerHTML='';
    for (var y=2026; y<=2104; y++){
      var o=document.createElement('option'); o.value=y;
      var taken = letters.some(function(x){return x.id==='y'+y && (!cur || cur.id!=='y'+y);});
      o.textContent = y+' · cumple nº '+(y-2004)+(taken?' (ya existe)':''); s.appendChild(o);
    }
    s.value = sel;
  }

  function slug(s){ return s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40); }

  function edit(x, kind){
    cur = x || null; newPhoto = null; removePhoto = false;
    var k = x ? x.kind : kind;
    $('shT').textContent = x ? 'Editar carta' : (k==='birthday' ? 'Nueva carta de cumpleaños' : 'Nueva fecha especial');
    $('fB').hidden = k!=='birthday'; $('fS').hidden = k!=='special';
    $('sheet').dataset.kind = k;
    if (k==='birthday'){
      var y = x ? x.year : (function(){ for (var i=2026;i<=2104;i++){ if(!letters.some(function(l){return l.id==='y'+i;})) return i; } return 2026; })();
      fillYears(y); $('year').disabled = !!x;
    } else {
      $('name').value = x?x.name:''; $('icon').value = x?x.icon:'💌';
      $('date').value = x?x.date:''; $('sid').value = x?x.id:''; $('sid').disabled = !!x;
      $('theme').value = x?x.theme:'cumple'; $('seal').value = x?x.seal:'corazon';
    }
    $('title').value = x?x.title:''; $('body').value = x?x.body.join('\\n'):'';
    $('ori').value = x?x.orientation:'horizontal';
    $('del').hidden = !x;
    setPic(x && x.hasPhoto ? 'server' : null);
    $('sheet').classList.add('on'); $('sheet').scrollTop = 0;
  }

  function setPic(mode, url){
    var img=$('pv');
    if (mode==='server'){
      fetch('/api/admin/photo/'+cur.id,{headers:{'Authorization':'Bearer '+pw}}).then(function(r){return r.ok?r.blob():null;}).then(function(b){ if(b){ img.src=URL.createObjectURL(b); img.hidden=false; } });
      $('rmPic').hidden=false; $('picInfo').textContent='Foto guardada en el servidor.';
    } else if (mode==='new'){
      img.src=url; img.hidden=false; $('rmPic').hidden=false;
    } else { img.hidden=true; img.removeAttribute('src'); $('rmPic').hidden=true; $('picInfo').textContent='Sin foto todavía.'; }
  }

  function resize(file){
    return createImageBitmap(file, {imageOrientation:'from-image'}).then(function(bm){
      var max=1600, s=Math.min(1, max/Math.max(bm.width,bm.height));
      var w=Math.round(bm.width*s), h=Math.round(bm.height*s);
      var c=document.createElement('canvas'); c.width=w; c.height=h;
      c.getContext('2d').drawImage(bm,0,0,w,h);
      return new Promise(function(res){ c.toBlob(function(b){ res({blob:b,w:w,h:h}); }, 'image/jpeg', 0.86); });
    });
  }

  $('pick').onclick = function(){ $('file').click(); };
  $('file').onchange = function(){
    var f=$('file').files[0]; if(!f) return;
    resize(f).then(function(r){
      newPhoto=r.blob; removePhoto=false;
      $('ori').value = r.h>r.w ? 'vertical':'horizontal';
      setPic('new', URL.createObjectURL(r.blob));
      $('picInfo').textContent = r.w+'×'+r.h+' · '+Math.round(r.blob.size/1024)+' KB (reducida)';
    }).catch(function(){ toast('No he podido leer esa foto'); });
    $('file').value='';
  };
  $('rmPic').onclick = function(){ newPhoto=null; removePhoto=true; setPic(null); };

  $('name').addEventListener('input', function(){ if(!cur && !$('sid').dataset.touched) $('sid').value = slug($('name').value); });
  $('sid').addEventListener('input', function(){ $('sid').dataset.touched='1'; });

  $('save').onclick = function(){
    var k = $('sheet').dataset.kind, id, data;
    var body = $('body').value.split('\\n').map(function(s){return s.replace(/\\s+$/,'');}).filter(function(s){return s.trim().length;});
    if (k==='birthday'){ id='y'+$('year').value; data={}; }
    else {
      id = cur ? cur.id : $('sid').value.trim();
      if(!$('name').value.trim()) return toast('Pon un nombre al cajón');
      if(!$('date').value) return toast('Elige la fecha');
      if(!id) return toast('Falta el identificador');
      data={name:$('name').value,icon:$('icon').value,date:$('date').value,theme:$('theme').value,seal:$('seal').value};
    }
    data.title=$('title').value; data.body=body; data.orientation=$('ori').value;
    $('save').disabled=true;
    api('/api/admin/letters/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
    .then(function(){
      if (newPhoto) return api('/api/admin/photo/'+id,{method:'PUT',headers:{'Content-Type':'image/jpeg'},body:newPhoto});
      if (removePhoto && cur && cur.hasPhoto) return api('/api/admin/photo/'+id,{method:'DELETE'});
    })
    .then(function(){ toast('Guardado ✓'); $('sheet').classList.remove('on'); return load(); })
    .catch(function(e){ toast(e.message); })
    .then(function(){ $('save').disabled=false; });
  };
  $('del').onclick = function(){
    if(!cur || !confirm('¿Eliminar esta carta y su foto? No se puede deshacer.')) return;
    api('/api/admin/letters/'+cur.id,{method:'DELETE'}).then(function(){ toast('Eliminada'); $('sheet').classList.remove('on'); return load(); }).catch(function(e){toast(e.message);});
  };
  $('cancel').onclick = function(){ $('sheet').classList.remove('on'); };
  $('newB').onclick = function(){ edit(null,'birthday'); };
  $('newS').onclick = function(){ $('sid').dataset.touched=''; edit(null,'special'); };
  $('out').onclick = function(){ localStorage.removeItem('adm-pw'); pw=''; show(false); $('login').hidden=false; };
  $('go').onclick = function(){
    pw = $('pw').value; if(!pw) return;
    localStorage.setItem('adm-pw', pw);
    load().catch(function(e){ toast(e.message); $('login').hidden=false; });
  };
  $('pw').addEventListener('keydown', function(e){ if(e.key==='Enter') $('go').click(); });

  if (pw) load().catch(function(){ $('login').hidden=false; }); else $('login').hidden=false;
})();
</script></body></html>`;
}
