// =========================================================
// SONIDOS SUAVES — generados en el momento (no hay archivos).
// Empiezan apagados; se activan con el botón del altavoz.
// =========================================================
const Sound = (() => {
  const KEY = 'bei-sound';
  let ctx = null, noiseBuf = null;
  let enabled = false;
  try { enabled = localStorage.getItem(KEY) === '1'; } catch (e) {}

  function ensure(){
    if (!ctx){
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const len = ctx.sampleRate * 2;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function noise(t, dur, { type = 'lowpass', freq = 1000, q = 0.8, gain = 0.3, attack = 0.005, from = 0 } = {}){
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start(t, from, dur + 0.05);
    return { f, g };
  }
  function tone(t, f0, f1, dur, gain = 0.25, wave = 'sine'){
    const o = ctx.createOscillator(); o.type = wave;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }

  const sounds = {
    // golpecito de madera + latón
    door(t){ tone(t, 190, 85, .16, .32); noise(t, .09, { freq: 900, gain: .22 }); tone(t + .05, 2300, 1500, .25, .04, 'triangle'); },
    // puerta cerrada: golpe seco
    knock(t){ tone(t, 150, 70, .12, .26); noise(t, .06, { freq: 600, gain: .16 }); },
    // la postal gira
    flip(t){ noise(t, .5, { type: 'bandpass', freq: 1800, q: .7, gain: .1, attack: .12 }); },
    // la cera se parte
    crack(t){ noise(t, .05, { type: 'highpass', freq: 2500, gain: .35 }); noise(t + .045, .04, { type: 'highpass', freq: 3200, gain: .3 }); tone(t, 120, 60, .18, .2); noise(t + .1, .25, { freq: 700, gain: .08, attack: .02 }); },
    // el pergamino se desenrolla
    paper(t){
      const r = noise(t, 1.9, { type: 'bandpass', freq: 3200, q: .6, gain: .1, attack: .25 });
      const lfo = ctx.createOscillator(); lfo.frequency.value = 9;
      const lg = ctx.createGain(); lg.gain.value = 900;
      lfo.connect(lg); lg.connect(r.f.frequency); lfo.start(t); lfo.stop(t + 2);
    },
    // aviso agradable (al activar el sonido)
    chime(t){ tone(t, 880, 880, .5, .1); tone(t + .12, 1320, 1320, .6, .08); }
  };

  return {
    get enabled(){ return enabled; },
    set(on){
      enabled = !!on;
      try { localStorage.setItem(KEY, enabled ? '1' : '0'); } catch (e) {}
      if (enabled){ const c = ensure(); if (c) sounds.chime(c.currentTime + .02); }
    },
    play(name){
      if (!enabled) return;
      const c = ensure();
      if (!c || !sounds[name]) return;
      sounds[name](c.currentTime + .01);
    }
  };
})();
