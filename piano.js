/* Background piano, made in the browser with the Web Audio API: no audio files.
   Each note is a few sine partials with a soft attack and a long decay, through a
   gentle low-pass filter and a small generated reverb. Several presets ("ideas") share
   one engine; the site plays the one named in PIANO_CHOICE.
   Browsers block sound until the visitor interacts, so it only starts from a click. */
const PIANO_CHOICE = 'bubblegum';

const PIANO_PRESETS = {
  bubblegum: {
    name: 'Bubblegum', blurb: 'Bouncy oom-pah chords and a hoppy little tune. Sunny and silly.',
    bpm: 112, style: 'bounce', swing: 0, partials: [[1, 1], [2, 0.4], [3, 0.18], [4, 0.08]], tone: 4200, wet: 0.2,
    chords: [{ bass: 48, notes: [60, 64, 67] }, { bass: 45, notes: [57, 60, 64] }, { bass: 41, notes: [57, 60, 65] }, { bass: 43, notes: [59, 62, 67] }],
    pool: [72, 74, 76, 79, 81, 84],
  },
  hopscotch: {
    name: 'Hopscotch', blurb: 'Skipping, swung arpeggios that jump around like a playground game.',
    bpm: 100, style: 'hop', swing: 0.18, partials: [[1, 1], [2, 0.35], [3, 0.14], [5, 0.04]], tone: 4600, wet: 0.24,
    chords: [{ bass: 41, notes: [65, 69, 72, 77] }, { bass: 38, notes: [62, 65, 69, 74] }, { bass: 46, notes: [62, 65, 70, 74] }, { bass: 48, notes: [64, 67, 72, 76] }],
    pool: [77, 79, 81, 84, 86],
  },
  musicbox: {
    level: 1.4, name: 'Toy box', blurb: 'A bright, twinkly wind-up toy piano, a bit faster and sparklier.',
    bpm: 104, style: 'box', swing: 0, partials: [[1, 1], [2.76, 0.3], [5.4, 0.12]], tone: 6000, wet: 0.26,
    chords: [{ bass: 53, notes: [77, 81, 84, 89] }, { bass: 48, notes: [76, 79, 84, 88] }, { bass: 50, notes: [74, 77, 81, 86] }, { bass: 46, notes: [74, 77, 82, 86] }],
    pool: [],
  },
  carousel: {
    name: 'Carousel', blurb: 'A music-box waltz going round and round, like a merry-go-round.',
    bpm: 138, beats: 3, style: 'waltz', swing: 0, partials: [[1, 1], [2.76, 0.3], [5.4, 0.12]], tone: 6000, wet: 0.28,
    chords: [{ bass: 60, notes: [76, 79, 84] }, { bass: 55, notes: [74, 79, 83] }, { bass: 57, notes: [76, 81, 84] }, { bass: 53, notes: [77, 81, 84] }, { bass: 60, notes: [76, 79, 84] }, { bass: 55, notes: [74, 77, 83] }],
    pool: [84, 86, 88, 91, 93, 96],
  },
  snowglobe: {
    level: 1.8, name: 'Snow globe', blurb: 'A music box playing a little tune, with sparkles falling around it.',
    bpm: 92, style: 'globe', swing: 0, partials: [[1, 1], [2.76, 0.26], [5.4, 0.1], [8.9, 0.03]], tone: 6500, wet: 0.36,
    chords: [{ bass: 57, notes: [72, 76, 81] }, { bass: 53, notes: [72, 77, 81] }, { bass: 48, notes: [72, 76, 79] }, { bass: 55, notes: [71, 74, 79] }],
    pool: [84, 86, 88, 91, 93],
  },
  skip: {
    name: 'Skip', blurb: 'Old-timey ragtime stride: thumping bass, cheeky swung melody.',
    bpm: 96, style: 'stride', swing: 0.2, partials: [[1, 1], [2, 0.38], [3, 0.16], [4, 0.07]], tone: 3600, wet: 0.2,
    chords: [{ bass: 36, notes: [60, 64, 67] }, { bass: 33, notes: [61, 64, 67] }, { bass: 38, notes: [60, 65, 69] }, { bass: 31, notes: [59, 65, 67] }],
    pool: [72, 74, 76, 77, 79, 81],
  },
};

function createPiano(presetKey) {
  const P = PIANO_PRESETS[presetKey];
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx, master, timer, nextBar = 0, bar = 0, playing = false, lastMel = null;
  const BEAT = 60 / P.bpm;
  const hz = (m) => 440 * 2 ** ((m - 69) / 12);
  const rnd = (a) => a[Math.floor(Math.random() * a.length)];

  const setup = () => {
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0;
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = P.tone; tone.Q.value = 0.4;
    const len = ctx.sampleRate * 3.4, buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6; }
    const rv = ctx.createConvolver(); rv.buffer = buf;
    const wet = ctx.createGain(); wet.gain.value = P.wet;
    const dry = ctx.createGain(); dry.gain.value = 0.75;
    master.connect(tone); tone.connect(dry); tone.connect(rv); rv.connect(wet);
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -24; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    const out = ctx.createGain(); out.gain.value = 1.1 * (P.level || 1);
    dry.connect(comp); wet.connect(comp); comp.connect(out); out.connect(ctx.destination);
  };

  const note = (midi, t, vel = 0.5, len = 4) => {
    const f = hz(midi), out = ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(vel, t + 0.012);
    out.gain.exponentialRampToValueAtTime(vel * 0.35, t + Math.min(0.6, len * 0.4));
    out.gain.exponentialRampToValueAtTime(0.0001, t + len);
    out.connect(master);
    P.partials.forEach(([k, a]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * k * (1 + (Math.random() - 0.5) * 0.0015);
      g.gain.value = a; o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.1);
    });
  };

  const styles = {
    waltz(t, c) {
      note(c.bass, t, 0.16, 1.6);
      [1, 2].forEach((b) => c.notes.forEach((m, i) => note(m, t + BEAT * b + i * 0.015, 0.07, 1)));
      if (Math.random() < 0.8) note(rnd(P.pool), t + BEAT * rnd([0, 1, 2]), 0.11, 1.4);
    },
    globe(t, c) {
      note(c.bass, t, 0.14, 3);
      c.notes.forEach((m, i) => note(m, t + i * 0.04, 0.07, 3));
      let m = lastMel ?? rnd(P.pool);
      for (let e = 0; e < 8; e++) {
        if (e === 0 || Math.random() < 0.6) {
          const i = Math.max(0, Math.min(P.pool.length - 1, P.pool.indexOf(m) + rnd([-1, 1, -1, 1, 2, -2])));
          m = P.pool[i]; note(m, t + e * BEAT * 0.5, 0.1, 1.6);
        }
      }
      if (Math.random() < 0.5) note(rnd(P.pool) + 12, t + BEAT * 3.75, 0.04, 2);
      lastMel = m;
    },
    bounce(t, c) {
      [0, 2].forEach((b) => note(c.bass - (b ? 5 : 0) + (b ? 12 : 0) - 12 + 12, t + BEAT * b, 0.34, 0.9));
      [1, 3].forEach((b) => c.notes.forEach((m) => note(m, t + BEAT * b, 0.14, 0.45)));
      let m = lastMel ?? rnd(P.pool);
      for (let e = 0; e < 8; e++) {
        if (Math.random() < 0.55) {
          const i = Math.max(0, Math.min(P.pool.length - 1, P.pool.indexOf(m) + rnd([-2, -1, 1, 2, 3])));
          m = P.pool[i]; note(m, t + e * BEAT * 0.5, 0.17, 0.6);
        }
      }
      lastMel = m;
    },
    hop(t, c) {
      note(c.bass, t, 0.3, 1.2); note(c.bass + 7, t + BEAT * 2, 0.22, 1);
      const order = [0, 2, 1, 3, 2, 0, 3, 1];
      order.forEach((n, e) => note(c.notes[n], t + e * BEAT * 0.5 + (e % 2 ? P.swing * BEAT : 0), 0.14, 0.4));
      if (Math.random() < 0.6) note(rnd(P.pool), t + BEAT * 3.5 + P.swing * BEAT, 0.16, 0.8);
    },
    stride(t, c) {
      [0, 2].forEach((b) => note(c.bass, t + BEAT * b, 0.34, 0.8));
      [1, 3].forEach((b) => c.notes.forEach((m) => note(m, t + BEAT * b, 0.13, 0.4)));
      let m = lastMel ?? rnd(P.pool);
      for (let e = 0; e < 8; e++) {
        if (e % 2 === 0 || Math.random() < 0.5) {
          const i = Math.max(0, Math.min(P.pool.length - 1, P.pool.indexOf(m) + rnd([-1, 1, 1, -1, 2])));
          m = P.pool[i]; note(m, t + e * BEAT * 0.5 + (e % 2 ? P.swing * BEAT : 0), 0.16, 0.5);
        }
      }
      lastMel = m;
    },
    arp(t, c) {
      note(c.bass, t, 0.32, 6);
      c.notes.forEach((m, i) => note(m, t + i * BEAT * 0.5 + Math.random() * 0.03, 0.16 + Math.random() * 0.05, 5));
      if (Math.random() < 0.75) note(rnd(P.pool), t + BEAT * (2 + Math.floor(Math.random() * 2)), 0.13, 4.5);
    },
    box(t, c) {
      note(c.bass, t, 0.12, 3);
      const seq = [0, 1, 2, 3, 2, 1, 2, 3];
      seq.forEach((n, i) => note(c.notes[n], t + i * BEAT * 0.5, 0.09 + (i === 0 ? 0.04 : 0), 2.2));
    },
    block(t, c) {
      note(c.bass, t, 0.3, 5);
      c.notes.forEach((m) => note(m, t + Math.random() * 0.04, 0.1, 4));
      c.notes.forEach((m) => note(m, t + BEAT * 2.5 + Math.random() * 0.04, 0.07, 3));
      let m = lastMel ?? rnd(P.pool);
      [1, 2, 3].forEach((b) => {
        if (Math.random() < 0.6) {
          const i = Math.max(0, Math.min(P.pool.length - 1, P.pool.indexOf(m) + rnd([-1, 1, 1, -2, 2])));
          m = P.pool[i]; note(m, t + BEAT * b + (b === 3 ? BEAT * 0.5 : 0), 0.12, 3);
        }
      });
      lastMel = m;
    },
    sparse(t, c) {
      if (bar % 2 === 0) note(c.bass, t, 0.22, 8);
      note(rnd(c.notes), t + BEAT * 0.2, 0.12, 7);
      if (Math.random() < 0.6) note(rnd(P.pool), t + BEAT * (2 + Math.random()), 0.09, 7);
    },
  };

  const loop = () => {
    while (nextBar < ctx.currentTime + 1.5) { styles[P.style](nextBar, P.chords[bar % P.chords.length]); bar++; nextBar += BEAT * (P.beats || 4); }
  };

  return {
    supported: !!AC,
    get playing() { return playing; },
    async start() {
      if (!ctx) setup();
      await ctx.resume();
      nextBar = ctx.currentTime + 0.1;
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(1, ctx.currentTime, 0.5);
      loop(); timer = setInterval(loop, 400); playing = true;
    },
    stop() {
      if (!ctx) return;
      clearInterval(timer); playing = false;
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.35);
      setTimeout(() => { if (!playing) ctx.suspend(); }, 2000);
    },
  };
}

/* the site's music switch, top-left, with a ladder menu to pick the tune */
(() => {
  const btn = document.getElementById('music');
  const pick = document.getElementById('music-pick');
  const menu = document.getElementById('music-menu');
  if (!btn) return;
  const players = {};
  let key = PIANO_CHOICE;
  const player = (k) => (players[k] ||= createPiano(k));
  if (!player(key).supported) { btn.closest('.music-wrap').hidden = true; return; }

  const playing = () => player(key).playing;
  const render = () => {
    const on = playing();
    btn.setAttribute('aria-pressed', String(on));
    btn.querySelector('.music__label').textContent = on ? PIANO_PRESETS[key].name : 'Music off';
    btn.setAttribute('aria-label', on ? `Mute the ${PIANO_PRESETS[key].name} tune` : 'Play the background music');
    menu.querySelectorAll('[role="menuitemradio"]').forEach((it) => it.setAttribute('aria-checked', String(it.dataset.key === key)));
  };

  // the menu: one rung per tune
  Object.entries(PIANO_PRESETS).forEach(([k, p], i) => {
    const li = document.createElement('li');
    li.setAttribute('role', 'none');
    li.style.setProperty('--i', i);
    li.innerHTML = `<button type="button" role="menuitemradio" aria-checked="false" data-key="${k}"><span class="music-menu__name">${p.name}</span><span class="music-menu__blurb">${p.blurb}</span></button>`;
    menu.append(li);
  });
  const items = () => [...menu.querySelectorAll('[role="menuitemradio"]')];

  const open = (focusFirst) => {
    menu.hidden = false;
    requestAnimationFrame(() => menu.classList.add('is-open'));
    pick.setAttribute('aria-expanded', 'true');
    if (focusFirst) (items().find((it) => it.dataset.key === key) || items()[0]).focus();
  };
  const close = (refocus) => {
    menu.classList.remove('is-open');
    pick.setAttribute('aria-expanded', 'false');
    setTimeout(() => { if (!menu.classList.contains('is-open')) menu.hidden = true; }, 260);
    if (refocus) pick.focus();
  };

  const choose = async (k) => {
    if (k !== key && playing()) player(key).stop();
    key = k;
    if (!playing()) await player(key).start();
    render();
  };

  btn.addEventListener('click', async () => { playing() ? player(key).stop() : await player(key).start(); render(); });
  pick.addEventListener('click', () => (pick.getAttribute('aria-expanded') === 'true' ? close() : open(false)));
  pick.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); open(true); } });
  menu.addEventListener('click', async (e) => { const it = e.target.closest('[data-key]'); if (!it) return; close(true); await choose(it.dataset.key); });
  menu.addEventListener('keydown', (e) => {
    const list = items(), i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length].focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); close(true); }
    else if (e.key === 'Tab') close(false);
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.music-wrap') && pick.getAttribute('aria-expanded') === 'true') close(false); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing()) { player(key).stop(); render(); } });
  render();
})();
