// ============================================================
// AudioManager - every sound in THE NOMAD is synthesized live
// with the Web Audio API. There is not a single audio file.
// ============================================================

const nf = (n) => 440 * Math.pow(2, (n - 69) / 12);     // midi note -> Hz
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// minor-ish scale degrees used by the procedural music
const SCALE = [0, 2, 3, 5, 7, 8, 10];

const MUSIC = {
  title:   { bpm: 64,  root: 45, pad: [0, 3, 7, 10], melody: 0.22, drums: false, bassPat: null },
  explore: { bpm: 58,  root: 43, pad: [0, 7, 10],    melody: 0.12, drums: false, bassPat: null },
  chase:   { bpm: 142, root: 33, pad: [0, 3],        melody: 0.05, drums: true,
             bassPat: [0, 0, 3, 0, 5, 3, 0, -2] },
  storm:   { bpm: 48,  root: 31, pad: [0, 1, 7],     melody: 0.06, drums: false, bassPat: null, drone: true },
  finale:  { bpm: 152, root: 36, pad: [0, 5, 7],     melody: 0.30, drums: true,
             bassPat: [0, 0, 0, 5, 3, 3, 7, 5], lead: true },
  none:    { bpm: 60,  root: 40, pad: [], melody: 0, drums: false, bassPat: null },
};

export class AudioManager {
  constructor() {
    this.ready = false;
    this.muted = false;
    this.vols = { master: 0.85, music: 0.55, sfx: 0.9, amb: 0.65,
                  engine: 1, gun: 1, world: 1 };
    this.musicState = 'none';
    this.ambState = 'clear';
    this.night = false;
    this.step = 0;
    this.nextStepTime = 0;
    this.geigerLevel = 0;
    this._geigerNext = 0;
    this._amb = {};
    this._raiders = [];
    this._duck = 1;
    this._lastEngine = 0;
  }

  // ---------- lifecycle ----------
  init() {
    if (this.ready) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = this.ctx = new AC();
      const g = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };

      // Final safety limiter. It only engages on peaks, so the sliders behave
      // exactly as before - it just stops sustained gunfire square-waving.
      this.limiter = ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -6;
      this.limiter.knee.value = 0;
      this.limiter.ratio.value = 20;
      this.limiter.attack.value = 0.0005;
      this.limiter.release.value = 0.05;
      this.limiter.connect(ctx.destination);

      this.master = g(this.vols.master);
      this.master.connect(this.limiter);
      this.busMusic = g(this.vols.music); this.busMusic.connect(this.master);
      this.busSfx = g(this.vols.sfx);     this.busSfx.connect(this.master);
      this.busAmb = g(this.vols.amb);     this.busAmb.connect(this.master);
      // Per-effect trims, all under the SFX bus so the SFX slider and mute
      // still govern everything above them.
      this.busEngine = g(this.vols.engine); this.busEngine.connect(this.busSfx);
      this.busWorld  = g(this.vols.world);  this.busWorld.connect(this.busSfx);

      // Gunfire gets its own hot bus with a limiter on it. It feeds the SFX bus,
      // so the existing SFX slider and mute still control it, but it can run far
      // louder than the ambience without the master ever clipping.
      this.gunComp = ctx.createDynamicsCompressor();
      this.gunComp.threshold.value = -7;
      this.gunComp.knee.value = 3;
      this.gunComp.ratio.value = 3.5;
      this.gunComp.attack.value = 0.002;
      this.gunComp.release.value = 0.045;
      this.gunVol = g(this.vols.gun); this.gunVol.connect(this.busSfx);
      this.gunComp.connect(this.gunVol);
      this.busGun = g(2.2); this.busGun.connect(this.gunComp);

      // a short, hard slap-back for the gun: the waste answering the shot
      this.gunVerb = ctx.createConvolver();
      this.gunVerb.buffer = this._impulse(1.1, 3.4);
      this.gunVerbIn = g(0.5);
      this.gunVerbIn.connect(this.gunVerb); this.gunVerb.connect(this.gunComp);

      // cheap synthetic reverb: noise impulse through a convolver
      this.verb = ctx.createConvolver();
      this.verb.buffer = this._impulse(1.9, 2.6);
      this.verbIn = g(0.3); this.verbIn.connect(this.verb); this.verb.connect(this.master);

      this.noiseBuf = this._noiseBuffer(2.2);
      this.ready = true;

      this._buildAmbience();
      this.setAmbience('clear', 0.1);
      this._musicTimer = setInterval(() => this._musicTick(), 60);
    } catch (e) { console.warn('[audio] init failed, running silent:', e); }
  }

  resume() { try { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); } catch (e) {} }

  _noiseBuffer(sec) {
    const sr = this.ctx.sampleRate, b = this.ctx.createBuffer(1, sr * sec, sr), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  _impulse(sec, decay) {
    const sr = this.ctx.sampleRate, b = this.ctx.createBuffer(2, sr * sec, sr);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < d.length; i++)
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, decay);
    }
    return b;
  }

  setVolume(bus, v) {
    this.vols[bus] = v;
    if (!this.ready) return;
    const node = { master: this.master, music: this.busMusic, sfx: this.busSfx,
      amb: this.busAmb, engine: this.busEngine, gun: this.gunVol, world: this.busWorld }[bus];
    if (node) node.gain.value = this.muted && bus === 'master' ? 0 : v;
    if (bus === 'music') this._duckApply();
  }
  setMuted(m) {
    this.muted = m;
    if (this.ready) this.master.gain.value = m ? 0 : this.vols.master;
    return m;
  }
  toggleMute() { return this.setMuted(!this.muted); }

  _bus(name) {
    return name === 'music' ? this.busMusic : name === 'amb' ? this.busAmb
      : name === 'gun' ? this.busGun
      : (this.busWorld || this.busSfx);     // every other one-shot effect
  }
  _out(bus, pan, verb) {
    const ctx = this.ctx;
    let node = this._bus(bus);
    const vIn = bus === 'gun' ? this.gunVerbIn : this.verbIn;
    if (pan !== undefined && pan !== 0 && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      p.connect(node);
      if (verb) p.connect(vIn);
      return p;
    }
    if (verb) { const s = ctx.createGain(); s.connect(node); s.connect(vIn); return s; }
    return node;
  }

  // ---------- primitives ----------
  tone(o = {}) {
    if (!this.ready || this.muted) return;
    try {
      const ctx = this.ctx, t = o.t || ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.f, t);
      if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f2), t + (o.dur || 0.2));
      if (o.detune) osc.detune.value = o.detune;
      const g = ctx.createGain();
      const peak = (o.peak === undefined ? 0.25 : o.peak), a = o.a === undefined ? 0.006 : o.a;
      const dur = o.dur || 0.2;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let chain = g;
      if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; g.connect(f); chain = f; }
      osc.connect(g);
      chain.connect(this._out(o.bus || 'sfx', o.pan, o.verb));
      osc.start(t); osc.stop(t + dur + 0.05);
      return osc;
    } catch (e) {}
  }

  noise(o = {}) {
    if (!this.ready || this.muted) return;
    try {
      const ctx = this.ctx, t = o.t || ctx.currentTime, dur = o.dur || 0.2;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf; src.loop = true;
      if (o.rate) src.playbackRate.value = o.rate;
      const f = ctx.createBiquadFilter();
      f.type = o.type || 'bandpass';
      f.frequency.setValueAtTime(o.f || 900, t);
      if (o.f2) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t + dur);
      f.Q.value = o.Q === undefined ? 1 : o.Q;
      const g = ctx.createGain();
      const peak = o.peak === undefined ? 0.25 : o.peak;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + (o.a === undefined ? 0.006 : o.a));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g);
      g.connect(this._out(o.bus || 'sfx', o.pan, o.verb));
      src.start(t); src.stop(t + dur + 0.05);
    } catch (e) {}
  }

  chord(root, offsets, o = {}) {
    offsets.forEach((n, i) => this.tone({
      f: nf(root + n), type: o.type || 'triangle', dur: o.dur || 1.4,
      peak: (o.peak || 0.14) / (i * 0.4 + 1), a: 0.05, bus: o.bus || 'sfx',
      verb: true, t: (o.t || (this.ready ? this.ctx.currentTime : 0)) + i * (o.spread || 0.04),
    }));
  }

  // ============================================================
  // SFX library
  // ============================================================
  sfx(name, p = {}) {
    if (!this.ready) return;
    if (this.muted) return;
    const ct = this.ctx.currentTime;
    switch (name) {
      // ---- UI ----
      case 'hover':      this.tone({ f: 1500, dur: 0.045, peak: 0.05, type: 'square' }); break;
      case 'click':      this.tone({ f: 760, f2: 420, dur: 0.1, peak: 0.16, type: 'square' });
                         this.noise({ f: 2400, dur: 0.05, peak: 0.07 }); break;
      case 'menu_open':  this.noise({ f: 300, f2: 2600, dur: 0.33, peak: 0.1, type: 'bandpass', Q: 0.8 }); break;
      case 'menu_close': this.noise({ f: 2600, f2: 300, dur: 0.3, peak: 0.1, type: 'bandpass', Q: 0.8 }); break;
      case 'map':        this.noise({ f: 1800, dur: 0.26, peak: 0.1, type: 'highpass', rate: 0.7 }); break;
      case 'objective':  this.tone({ f: nf(76), dur: 0.14, peak: 0.12, type: 'sine', verb: true });
                         this.tone({ f: nf(83), dur: 0.26, peak: 0.12, type: 'sine', verb: true, t: ct + 0.12 }); break;
      case 'save':       this.tone({ f: 1200, dur: 0.05, peak: 0.07, type: 'square' }); break;
      case 'blip':       this.tone({ f: p.f || 520, dur: 0.028, peak: 0.045, type: 'square' }); break;
      case 'choice':     // the "consequence" hit
        this.tone({ f: 70, f2: 38, dur: 1.5, peak: 0.42, type: 'sine', verb: true });
        this.tone({ f: 140, f2: 76, dur: 0.9, peak: 0.12, type: 'triangle' });
        this.noise({ f: 180, f2: 60, dur: 1.2, peak: 0.16, type: 'lowpass' }); break;
      case 'meter_up':   this.tone({ f: nf(72), dur: 0.1, peak: 0.1, type: 'triangle' });
                         this.tone({ f: nf(79), dur: 0.2, peak: 0.1, type: 'triangle', t: ct + 0.08 }); break;
      case 'meter_down': this.tone({ f: nf(60), f2: nf(53), dur: 0.4, peak: 0.12, type: 'triangle' }); break;

      // ---- vehicle events ----
      case 'boost':
        this.noise({ f: 200, f2: 5200, dur: 0.6, peak: 0.26, type: 'bandpass', Q: 0.7 });
        this.tone({ f: 420, f2: 1750, dur: 0.55, peak: 0.1, type: 'sawtooth', lp: 2600 }); break;
      case 'misfire':
        this.tone({ f: 180, f2: 60, dur: 0.14, peak: 0.3, type: 'square' });
        this.noise({ f: 1400, dur: 0.22, peak: 0.2, type: 'bandpass', Q: 3, rate: 1.4 });
        this.noise({ f: 700, dur: 0.1, peak: 0.14, t: ct + 0.16 }); break;
      case 'stall':
        for (let i = 0; i < 5; i++)
          this.tone({ f: 150 - i * 18, f2: 60, dur: 0.16, peak: 0.22, type: 'square', t: ct + i * 0.12 });
        this.noise({ f: 400, f2: 90, dur: 0.8, peak: 0.12, type: 'lowpass', t: ct + 0.1 }); break;
      case 'starter':
        this.noise({ f: 900, dur: 0.5, peak: 0.1, type: 'bandpass', Q: 6, rate: 1.1 });
        for (let i = 0; i < 6; i++)
          this.tone({ f: 90 + (i % 2) * 40, dur: 0.07, peak: 0.1, type: 'square', t: ct + i * 0.08 }); break;
      case 'catch':
        this.tone({ f: 70, f2: 150, dur: 0.4, peak: 0.3, type: 'sawtooth', lp: 900 });
        this.noise({ f: 300, dur: 0.3, peak: 0.12, type: 'lowpass' }); break;
      case 'thud':
        this.tone({ f: 90, f2: 42, dur: 0.3, peak: 0.3 * (p.s || 1), type: 'sine' });
        this.noise({ f: 1800, dur: 0.1, peak: 0.16 * (p.s || 1), type: 'bandpass', Q: 2 });
        this.noise({ f: 520, dur: 0.22, peak: 0.1 * (p.s || 1), type: 'lowpass' }); break;
      // ---- mounted gun ----
      case 'gunshot': {
        const v = 0.92 + Math.random() * 0.16;            // never twice the same
        const B = 'gun';
        // 1. the crack: a near-instant wideband transient. This is the part the
        //    ear reads as "sharp", so it gets the fastest attack we can ask for.
        this.noise({ f: 7400, dur: 0.03, peak: 0.95, type: 'highpass', a: 0.0005, bus: B });
        // 2. the punch: mid body with a hard downward sweep
        this.noise({ f: 3000 * v, f2: 420, dur: 0.085, peak: 0.85, type: 'bandpass', Q: 0.9,
          a: 0.001, bus: B });
        // 3. the thump you feel: the muzzle blast pushing air
        this.tone({ f: 165 * v, f2: 44, dur: 0.13, peak: 0.8, type: 'square', lp: 1100,
          a: 0.001, bus: B });
        this.tone({ f: 72, f2: 30, dur: 0.17, peak: 0.55, type: 'sine', a: 0.002, bus: B });
        // 4. the waste answering: a short slap-back off the rocks
        this.noise({ f: 1500, f2: 260, dur: 0.5, peak: 0.3, type: 'lowpass',
          a: 0.02, verb: true, bus: B });
        break;
      }
      case 'bullet_hit':
        this.tone({ f: 420 + Math.random() * 300, f2: 120, dur: 0.07, peak: 0.2,
          type: 'square', bus: 'gun' });
        this.noise({ f: 4200, dur: 0.07, peak: 0.24, type: 'bandpass', Q: 4, a: 0.001, bus: 'gun' });
        this.noise({ f: 900, f2: 300, dur: 0.22, peak: 0.12, type: 'lowpass',
          verb: true, bus: 'gun' }); break;

      case 'ram':
        this.tone({ f: 110, f2: 40, dur: 0.45, peak: 0.42, type: 'square', lp: 700 });
        this.noise({ f: 3200, dur: 0.33, peak: 0.3, type: 'highpass', Q: 1 });
        this.noise({ f: 900, f2: 200, dur: 0.5, peak: 0.2, type: 'bandpass', Q: 1.5 }); break;
      case 'land':  this.tone({ f: 120, f2: 55, dur: 0.22, peak: 0.2, type: 'sine' });
                    this.noise({ f: 400, dur: 0.16, peak: 0.1, type: 'lowpass' }); break;
      case 'scrape':this.noise({ f: 2600, dur: 0.2, peak: 0.12, type: 'bandpass', Q: 8, rate: 1.6 }); break;
      case 'alarm_hull':
        this.tone({ f: 880, dur: 0.14, peak: 0.13, type: 'square' });
        this.tone({ f: 660, dur: 0.14, peak: 0.1, type: 'square', t: ct + 0.17 }); break;
      case 'alarm_fuel':
        this.tone({ f: 420, dur: 0.1, peak: 0.12, type: 'triangle' });
        this.tone({ f: 420, dur: 0.1, peak: 0.12, type: 'triangle', t: ct + 0.14 }); break;

      // ---- gameplay ----
      case 'loot_tick': this.tone({ f: 420 + (p.k || 0) * 420, dur: 0.045, peak: 0.08, type: 'square' }); break;
      case 'loot_ok':
        [0, 4, 7, 12].forEach((n, i) => this.tone({
          f: nf(72 + n), dur: 0.3, peak: 0.16, type: 'triangle', verb: true, t: ct + i * 0.07 })); break;
      case 'loot_empty': this.tone({ f: 150, f2: 90, dur: 0.26, peak: 0.18, type: 'square', lp: 500 });
                         this.noise({ f: 300, dur: 0.18, peak: 0.1, type: 'lowpass' }); break;
      case 'pickup': {
        const pitches = { fuel: 68, water: 75, scrap: 63, food: 71 };
        const n = pitches[p.kind] || 70;
        this.tone({ f: nf(n), dur: 0.12, peak: 0.14, type: 'triangle' });
        this.tone({ f: nf(n + 7), dur: 0.2, peak: 0.12, type: 'triangle', t: ct + 0.08, verb: true }); break;
      }
      case 'craft_hit':
        this.noise({ f: 1600, dur: 0.12, peak: 0.22, type: 'bandpass', Q: 3 });
        this.tone({ f: 2400, f2: 1800, dur: 0.3, peak: 0.1, type: 'triangle', verb: true }); break;
      case 'craft_ok':
        [0, 7, 12, 16, 19].forEach((n, i) => this.tone({
          f: nf(64 + n), dur: 0.45, peak: 0.16, type: 'triangle', verb: true, t: ct + i * 0.09 })); break;
      case 'part_break':
        this.tone({ f: 600, f2: 120, dur: 0.18, peak: 0.3, type: 'square' });
        this.noise({ f: 4200, dur: 0.4, peak: 0.2, type: 'highpass', Q: 1, rate: 1.7 }); break;
      case 'deliver':
        this.chord(52, [0, 7, 12, 16], { dur: 2.2, peak: 0.2 });
        this.noise({ f: 520, dur: 2.0, peak: 0.1, type: 'bandpass', Q: 0.6, a: 0.5, rate: 0.5 }); break;
      case 'newday':
        this.tone({ f: nf(36), dur: 2.4, peak: 0.26, type: 'sawtooth', lp: 320, a: 0.5, verb: true });
        this.tone({ f: nf(43), dur: 2.0, peak: 0.12, type: 'triangle', a: 0.6, verb: true }); break;

      // ---- enemies ----
      case 'warhorn':
        this.tone({ f: 150, f2: 190, dur: 1.5, peak: 0.3, type: 'sawtooth', lp: 900, a: 0.12, verb: true });
        this.tone({ f: 75, dur: 1.6, peak: 0.2, type: 'square', lp: 400, a: 0.15 }); break;
      case 'explosion':
        this.noise({ f: 900, f2: 60, dur: 1.3, peak: 0.42, type: 'lowpass', Q: 0.4, verb: true });
        this.tone({ f: 90, f2: 28, dur: 1.1, peak: 0.4, type: 'sine' });
        for (let i = 0; i < 9; i++)
          this.noise({ f: 2600 + Math.random() * 2600, dur: 0.07, peak: 0.1,
            type: 'bandpass', Q: 5, t: ct + 0.22 + Math.random() * 0.7 }); break;

      // ---- environment ----
      case 'radio_warn':
        this.noise({ f: 2200, dur: 0.45, peak: 0.2, type: 'bandpass', Q: 0.6, rate: 1.3 });
        this.tone({ f: 1250, dur: 0.1, peak: 0.12, type: 'square', t: ct + 0.5 });
        this.tone({ f: 1250, dur: 0.1, peak: 0.12, type: 'square', t: ct + 0.68 }); break;
      case 'geiger':
        this.noise({ f: 5200, dur: 0.02, peak: 0.16, type: 'highpass', Q: 1 }); break;
      case 'howl':
        this.tone({ f: 260, f2: 170, dur: 2.4, peak: 0.1, type: 'sawtooth', lp: 700, a: 0.8, verb: true }); break;
      case 'cricket':
        this.noise({ f: 6400, dur: 0.03, peak: 0.05, type: 'bandpass', Q: 22 });
        this.noise({ f: 6400, dur: 0.03, peak: 0.05, type: 'bandpass', Q: 22, t: ct + 0.06 }); break;

      // ---- story ----
      case 'meridian':   // glitchy bit-crushed AI voice
        for (let i = 0; i < 7; i++) {
          const f = [520, 740, 300, 980, 420][i % 5];
          this.tone({ f, dur: 0.06, peak: 0.09, type: 'square', t: ct + i * 0.055 });
        }
        this.noise({ f: 3200, dur: 0.3, peak: 0.07, type: 'bandpass', Q: 0.8 }); break;
      case 'static':
        this.noise({ f: 2600, dur: p.dur || 0.5, peak: 0.1, type: 'bandpass', Q: 0.5, rate: 1.4 }); break;

      // ---- ending stings ----
      case 'sting_free':  this.chord(52, [0, 4, 7, 11, 16], { dur: 4.5, peak: 0.24, spread: 0.12 }); break;
      case 'sting_wall':  this.chord(48, [0, 3, 7, 10], { dur: 4.5, peak: 0.22, spread: 0.18 });
                          this.tone({ f: nf(36), dur: 5, peak: 0.16, type: 'sawtooth', lp: 260, a: 1 }); break;
      case 'sting_tribe':
        [0, 4, 7, 12, 16, 19].forEach((n, i) => this.tone({
          f: nf(52 + n), dur: 3.6, peak: 0.2, type: 'triangle', verb: true, a: 0.06, t: ct + i * 0.13 }));
        this.tone({ f: nf(28), dur: 5, peak: 0.2, type: 'sine', a: 0.8 }); break;
      case 'sting_dust':
        this.noise({ f: 300, dur: 6, peak: 0.16, type: 'lowpass', Q: 0.4, a: 1.2 });
        for (let i = 0; i < 7; i++) {
          this.tone({ f: 58, f2: 40, dur: 0.22, peak: 0.3 - i * 0.035, type: 'sine', t: ct + i * 0.95 });
          this.tone({ f: 52, f2: 36, dur: 0.2, peak: 0.22 - i * 0.03, type: 'sine', t: ct + i * 0.95 + 0.26 });
        } break;
      default: break;
    }
  }

  // speaker-tinted typewriter blip
  blip(pitch) { this.sfx('blip', { f: pitch || 520 }); }

  // ============================================================
  // Engine loops
  // ============================================================
  // ============================================================
  // Engine: a real four-layer motor instead of two bare oscillators.
  //   order  - the firing order drone, the pitch you track as "revs"
  //   beat   - a second saw detuned against it, which is what makes an engine
  //            sound mechanical rather than like a synth pad
  //   sub    - the block you feel in the chest
  // There is deliberately NO noise layer: a sustained filtered-noise source
  // behind the engine is heard as blowing sand, and it was the last thing in
  // the game still making that sound. The engine is purely tonal now.
  // ============================================================
  startEngine() {
    if (!this.ready || this.eng) return;
    try {
      const ctx = this.ctx;
      const order = ctx.createOscillator(); order.type = 'sawtooth'; order.frequency.value = 54;
      const beat = ctx.createOscillator(); beat.type = 'sawtooth'; beat.frequency.value = 54;
      beat.detune.value = -22;
      const sq = ctx.createOscillator(); sq.type = 'square'; sq.frequency.value = 27;
      const sub = ctx.createOscillator(); sub.type = 'sine'; sub.frequency.value = 40;

      // exhaust body: a resonant peak that sweeps with revs
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 3.2;
      const res = ctx.createBiquadFilter(); res.type = 'peaking';
      res.frequency.value = 180; res.Q.value = 1.4; res.gain.value = 9;

      const g = ctx.createGain(); g.gain.value = 0.0001;
      const subG = ctx.createGain(); subG.gain.value = 0.1;

      order.connect(lp); beat.connect(lp); sq.connect(lp);
      lp.connect(res); res.connect(g); g.connect(this.busEngine);
      sub.connect(subG); subG.connect(this.busEngine);

      order.start(); beat.start(); sq.start(); sub.start();
      this.eng = { order, beat, sq, sub, lp, res, g, subG, last: 0, lastT: 0 };
      g.gain.linearRampToValueAtTime(0.11, ctx.currentTime + 0.6);
    } catch (e) {}
  }

  stopEngine() {
    if (!this.eng) return;
    try {
      const t = this.ctx.currentTime;
      const e = this.eng; this.eng = null;
      e.g.gain.cancelScheduledValues(t);
      e.g.gain.linearRampToValueAtTime(0.0001, t + 0.25);
      e.subG.gain.linearRampToValueAtTime(0.0001, t + 0.25);
      setTimeout(() => {
        try { e.order.stop(); e.beat.stop(); e.sq.stop(); e.sub.stop(); } catch (x) {}
      }, 400);
    } catch (e) {}
  }

  updateEngine(speed01, boosting, throttle) {
    if (!this.eng) return;
    try {
      const E = this.eng;
      const t = this.ctx.currentTime, s = clamp(speed01, 0, 1);

      // acceleration from the speed trace, so braking and lifting off are heard
      const dt = Math.max(0.001, t - (E.lastT || t));
      const accel = clamp((s - E.last) / dt, -4, 4);
      E.last = s; E.lastT = t;
      const braking = accel < -0.35;

      // revs: a gear-like sawtooth so hard acceleration climbs and "shifts"
      const gear = Math.min(3, Math.floor(s * 3.4));
      const within = clamp(s * 3.4 - gear, 0, 1);
      const rev = 0.22 + within * 0.78;
      const f = 46 + rev * 135 + s * 36 + (boosting ? 62 : 0);

      E.order.frequency.setTargetAtTime(f, t, 0.06);
      E.beat.frequency.setTargetAtTime(f * 1.004, t, 0.06);   // slow beating = mechanical
      E.sq.frequency.setTargetAtTime(f * 0.5, t, 0.06);
      E.sub.frequency.setTargetAtTime(34 + s * 26, t, 0.12);
      E.res.frequency.setTargetAtTime(140 + rev * 220, t, 0.09);

      // load: open the exhaust under throttle, close it on the overrun
      const load = throttle ? 1 : braking ? 0.18 : 0.45;
      E.lp.frequency.setTargetAtTime(
        340 + s * 2200 + load * 1500 + (boosting ? 1600 : 0), t, braking ? 0.06 : 0.1);
      // sits deliberately below the guns: the engine is a bed, not the event
      E.g.gain.setTargetAtTime(
        0.045 + s * 0.07 + (throttle ? 0.028 : 0) + (boosting ? 0.025 : 0), t, 0.1);
      E.subG.gain.setTargetAtTime(0.04 + s * 0.038, t, 0.2);

      // throttle is carried by the exhaust filter and level above, not by noise
    } catch (e) {}
  }

  // Tyre-slip spray. REMOVED: `slip` is lateral velocity in m/s, and the hover
  // chassis crosses the 9 m/s threshold through any normal corner, so this
  // re-fired a 3kHz noise burst every 110ms for as long as you were driving -
  // a recurring sand hiss under everything. Kept as a no-op so the call site
  // in the physics readout does not need to change.
  skid() {}

  // Raider engines: one detuned loop per buggy, stereo-placed by bearing.
  setRaiders(list) {
    if (!this.ready) return;
    try {
      while (this._raiders.length < list.length) {
        const ctx = this.ctx;
        const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 70;
        const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 71; o2.detune.value = 40;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 4;
        const g = ctx.createGain(); g.gain.value = 0.0001;
        const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
        o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(pan);
        pan.connect(this.busEngine || this.busSfx);
        o1.start(); o2.start();
        this._raiders.push({ o1, o2, lp, g, pan });
      }
      const t = this.ctx.currentTime;
      this._raiders.forEach((r, i) => {
        const d = list[i];
        const vol = d ? clamp(1 - d.dist / 260, 0, 1) * 0.14 : 0;
        r.g.gain.setTargetAtTime(Math.max(0.0001, vol), t, 0.2);
        if (d) {
          if (r.pan.pan) r.pan.pan.setTargetAtTime(clamp(d.pan, -1, 1), t, 0.15);
          r.o1.frequency.setTargetAtTime(66 + (1 - clamp(d.dist / 260, 0, 1)) * 80, t, 0.2);
        }
      });
    } catch (e) {}
  }

  // ============================================================
  // Ambience beds (crossfaded)
  // ============================================================
  // Ambience beds were removed: the wind/sandstorm/acid/heat/night/fire loops
  // sat on top of everything and buried the engine and the guns. Nothing is
  // built or started, so `_amb` stays empty and every `_fade` below is a safe
  // no-op. setAmbience / setNight / setFireNear keep their signatures so no
  // caller had to change.
  _buildAmbience() {
    this._amb = {};
    this._levels = { wind: 0, sandstorm: 0, acid: 0, heat: 0, night: 0, fire: 0 };
  }

  _fade(key, to, time) {
    const n = this._amb[key]; if (!n) return;
    try {
      const t = this.ctx.currentTime;
      n.gain.cancelScheduledValues(t);
      n.gain.setValueAtTime(Math.max(0.0001, n.gain.value), t);
      n.gain.linearRampToValueAtTime(Math.max(0.0001, to), t + (time === undefined ? 1.6 : time));
    } catch (e) {}
  }

  // weather: 'clear' | 'sandstorm' | 'acidrain' | 'heatwave'
  setAmbience(weather, time) {
    if (!this.ready) return;
    this.ambState = weather;
    const L = this._levels;
    const c = this._combatMul === undefined ? 1 : this._combatMul;
    this._fade('wind', (weather === 'sandstorm' ? L.wind * 0.4 : L.wind) * c, time);
    this._fade('sandstorm', (weather === 'sandstorm' ? L.sandstorm : 0) * c, time);
    this._fade('acid', (weather === 'acidrain' ? L.acid : 0) * c, time);
    this._fade('heat', (weather === 'heatwave' ? L.heat : 0) * c, time);
  }
  setNight(on) {
    if (this.night === on || !this.ready) return;
    this.night = on;
    this._fade('night', on ? this._levels.night : 0, 3);
  }
  setFireNear(on) {
    if (!this.ready || this._fireOn === on) return;
    this._fireOn = on;
    this._fade('fire', on ? this._levels.fire : 0, 1.2);
  }
  setGeiger(level) { this.geigerLevel = clamp(level, 0, 1); }

  // ============================================================
  // Procedural music
  // ============================================================
  setMusic(state, immediate) {
    if (!MUSIC[state] || this.musicState === state) return;
    this.musicState = state;
    this.step = 0;
    if (!this.ready) return;
    try {
      const t = this.ctx.currentTime, g = this.busMusic.gain, target = this.vols.music * this._duck;
      g.cancelScheduledValues(t);
      if (immediate) { g.setValueAtTime(target, t); return; }
      g.setValueAtTime(Math.max(0.0001, g.value), t);
      g.linearRampToValueAtTime(0.0001, t + 1.0);
      g.linearRampToValueAtTime(Math.max(0.0001, target), t + 2.0);
    } catch (e) {}
  }
  // Combat duck: the wind and weather beds step back so gunfire reads clearly,
  // then come back up. Levels are untouched - only what is faded to.
  setCombat(on) {
    // Ambience was removed, so there is no longer a bed to pull back. Kept as a
    // no-op so updateGun and the chase logic do not need to know that.
    this._combat = on;
  }

  duck(on) { this._duck = on ? 0.3 : 1; this._duckApply(); }
  _duckApply() {
    if (!this.ready) return;
    try {
      const t = this.ctx.currentTime;
      this.busMusic.gain.cancelScheduledValues(t);
      this.busMusic.gain.setTargetAtTime(Math.max(0.0001, this.vols.music * this._duck), t, 0.4);
    } catch (e) {}
  }

  _musicTick() {
    if (!this.ready || this.muted) return;
    try {
      const ctx = this.ctx, now = ctx.currentTime;

      // geiger scheduler rides along on the music clock
      if (this.geigerLevel > 0.02 && now > this._geigerNext) {
        this.sfx('geiger');
        this._geigerNext = now + 0.06 + (1 - this.geigerLevel) * 1.1 * Math.random();
      }
      // night life
      if (this.night && Math.random() < 0.012) this.sfx('cricket');
      if (this.night && Math.random() < 0.0012) this.sfx('howl');

      const M = MUSIC[this.musicState];
      if (!M || this.musicState === 'none') return;
      const spb = 60 / M.bpm / 4;                       // 16th note
      if (this.nextStepTime < now) this.nextStepTime = now + 0.06;
      while (this.nextStepTime < now + 0.25) {
        this._scheduleStep(M, this.step, this.nextStepTime);
        this.step = (this.step + 1) % 32;
        this.nextStepTime += spb;
      }
    } catch (e) {}
  }

  _scheduleStep(M, step, t) {
    const root = M.root;
    // pad / drone every 2 bars
    if (step === 0 && M.pad.length) {
      M.pad.forEach((n, i) => this.tone({
        f: nf(root + 12 + n), type: 'triangle', dur: 32 * (60 / M.bpm / 4) * 0.98,
        peak: 0.05, a: 1.2, bus: 'music', verb: true, t: t + i * 0.05,
      }));
      if (M.drone) this.tone({ f: nf(root), type: 'sawtooth', dur: 8, peak: 0.08, a: 2, lp: 180, bus: 'music', t });
    }
    // bass ostinato
    if (M.bassPat && step % 2 === 0) {
      const n = M.bassPat[(step / 2) % M.bassPat.length];
      this.tone({ f: nf(root + n), type: 'square', dur: 0.2, peak: 0.1, lp: 420, bus: 'music', t });
    }
    // drums
    if (M.drums) {
      if (step % 8 === 0 || step % 8 === 6)
        this.tone({ f: 130, f2: 42, dur: 0.22, peak: 0.3, type: 'sine', bus: 'music', t });
      if (step % 8 === 4)
        this.noise({ f: 2200, dur: 0.14, peak: 0.16, type: 'bandpass', Q: 1.2, bus: 'music', t });
      if (step % 2 === 1 && Math.random() < 0.4)
        this.noise({ f: 7000, dur: 0.04, peak: 0.04, type: 'highpass', bus: 'music', t });
    }
    // sparse melody
    if (M.melody && Math.random() < M.melody && step % 2 === 0) {
      const n = SCALE[Math.floor(Math.random() * SCALE.length)] + (Math.random() < 0.3 ? 12 : 0);
      this.tone({ f: nf(root + 24 + n), type: M.lead ? 'sawtooth' : 'triangle',
        dur: M.lead ? 0.5 : 1.1, peak: M.lead ? 0.08 : 0.06, a: 0.02, lp: M.lead ? 2200 : 1400,
        bus: 'music', verb: true, t });
    }
  }

  // Play a representative sample for a settings slider, so the player can
  // actually hear what they are adjusting.
  preview(bus) {
    if (!this.ready) return;
    if (bus === 'gun') { this.sfx('gunshot'); setTimeout(() => this.sfx('bullet_hit'), 150); return; }
    if (bus === 'engine') {
      const had = !!this.eng;
      if (!had) this.startEngine();
      let k = 0;
      const rev = setInterval(() => {
        this.updateEngine(k < 5 ? 0.15 + k * 0.17 : Math.max(0.05, 1.3 - k * 0.17), false, k < 5);
        if (++k > 10) { clearInterval(rev); if (!had) this.stopEngine(); }
      }, 90);
      return;
    }
    if (bus === 'music') { this.sfx('objective'); return; }
    if (bus === 'world') { this.sfx('loot_ok'); return; }
    this.sfx('click');
  }

  // list used by the Showcase sound board
  static soundBoard() {
    return ['click', 'menu_open', 'objective', 'choice', 'meter_up', 'meter_down',
      'boost', 'misfire', 'stall', 'starter', 'catch', 'thud', 'ram', 'land', 'scrape',
      'gunshot', 'bullet_hit',
      'alarm_hull', 'alarm_fuel', 'loot_tick', 'loot_ok', 'loot_empty', 'craft_hit',
      'craft_ok', 'part_break', 'deliver', 'newday', 'warhorn', 'explosion',
      'radio_warn', 'geiger', 'howl', 'cricket', 'meridian', 'static',
      'sting_free', 'sting_wall', 'sting_tribe', 'sting_dust'];
  }
}

export const audio = new AudioManager();
