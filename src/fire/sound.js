// Crépitement de bois synthétisé : souffle grave + craquements aléatoires. Rien n'est téléchargé.
export function createSound() {
  let ctx, master, breath, noise, timer, on = false, level = .4;
  const init = () => {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0; const comp = ctx.createDynamicsCompressor(); master.connect(comp).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate); const d = noise.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { b = (b + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3.2; }
    const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 45;
    breath = ctx.createGain(); breath.gain.value = .2; src.connect(lp).connect(hp).connect(breath).connect(master); src.start();
  };
  const crack = (big) => {
    const n = Math.floor(ctx.sampleRate * (big ? .09 : .012 + Math.random() * .02)), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0), k = big ? 7 : 5;
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-k * i / n);
    const s = ctx.createBufferSource(); s.buffer = buf; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = big ? 500 + Math.random() * 700 : 1600 + Math.random() * 4600; f.Q.value = big ? .8 : 1.6;
    const g = ctx.createGain(); g.gain.value = (big ? .55 : .10 + .5 * Math.random() ** 3); const p = ctx.createStereoPanner(); p.pan.value = Math.random() * 1.2 - .7;
    s.connect(f).connect(g).connect(p).connect(master); s.start();
  };
  const tick = () => {
    if (!on) return;
    crack(Math.random() < .05 * level); if (Math.random() < .25) for (let i = 0; i < 3 + Math.random() * 5; i++) setTimeout(() => on && crack(false), Math.random() * 160);
    timer = setTimeout(tick, (40 + 520 * Math.random() ** 2) / (.35 + level));
  };
  return {
    toggle(v = !on) { if (v && !ctx) init(); on = v; clearTimeout(timer); if (!ctx) return on; ctx.resume(); master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(on ? .5 : 0, ctx.currentTime, .25); if (on) tick(); else setTimeout(() => !on && ctx.suspend(), 1200); return on; },
    set(fire, flick) { level = .15 + .85 * fire; if (on) breath.gain.setTargetAtTime((.05 + .45 * fire) * (1 + .5 * flick), ctx.currentTime, .12); },
    pause(p) { if (ctx && on) p ? ctx.suspend() : ctx.resume(); },
  };
}
