/* OVERCLOCK SURVIVOR — procedural WebAudio (no assets) */
(function () {
  'use strict';
  const NS = (window.NS = window.NS || {});

  class GameAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.sfxGain = null;
      this.bgmGain = null;
      this.muted = false;
      this.bossMode = false;
      this.bgmTimer = null;
      this.nextTime = 0;
      this.step = 0;
      this._noise = null;
      this._started = false;
      try {
        this.muted = localStorage.getItem('ns_muted') === '1';
      } catch (e) { /* ignore */ }
    }

    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch (e) {
        this.ctx = null;
        return;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.6;
      this.master.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.9;
      this.sfxGain.connect(this.master);

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 4;
      comp.connect(this.master);
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.55;
      this.bgmGain.connect(comp);
    }

    resume() {
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(function () {});
    }

    setMuted(m) {
      this.muted = !!m;
      try { localStorage.setItem('ns_muted', this.muted ? '1' : '0'); } catch (e) {}
      if (this.master && this.ctx) {
        const t = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(t);
        this.master.gain.linearRampToValueAtTime(this.muted ? 0 : 0.6, t + 0.08);
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    now() { return this.ctx ? this.ctx.currentTime : 0; }

    tone(freq, dur, type, gain, when, slideTo, dest) {
      if (!this.ctx) return;
      const t = when == null ? this.now() : when;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(Math.max(20, freq), t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(dest || this.sfxGain);
      o.start(t);
      o.stop(t + dur + 0.02);
    }

    noise(dur, gain, when, hp, dest) {
      if (!this.ctx) return;
      const t = when == null ? this.now() : when;
      if (!this._noise) {
        const len = Math.floor(this.ctx.sampleRate * 0.5);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this._noise = buf;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = this._noise;
      const f = this.ctx.createBiquadFilter();
      f.type = hp ? 'highpass' : 'lowpass';
      f.frequency.value = hp || 1800;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(dest || this.sfxGain);
      src.start(t);
      src.stop(t + dur + 0.02);
    }

    /* ── SFX ── */
    shoot() { if (!this.ctx) return; this.tone(880, 0.06, 'square', 0.035, null, 320); }
    shootHeavy() { if (!this.ctx) return; this.tone(300, 0.10, 'sawtooth', 0.05, null, 120); }
    hit() { if (!this.ctx) return; this.tone(520 + Math.random() * 120, 0.04, 'triangle', 0.03, null, 300); }
    explode() { if (!this.ctx) return; this.noise(0.22, 0.16, null, 400); this.tone(120, 0.20, 'sawtooth', 0.05, null, 40); }
    bigExplode() {
      if (!this.ctx) return;
      this.noise(0.55, 0.28, null, 220);
      this.tone(90, 0.55, 'sawtooth', 0.10, null, 30);
      this.tone(180, 0.35, 'square', 0.05, null, 50);
    }
    pickup() { if (!this.ctx) return; this.tone(1180 + Math.random() * 200, 0.05, 'sine', 0.028, null, 1600); }
    hurt() {
      if (!this.ctx) return;
      this.tone(220, 0.20, 'square', 0.09, null, 70);
      this.noise(0.16, 0.10, null, 300);
    }
    dash() {
      if (!this.ctx) return;
      this.noise(0.18, 0.10, null, 900);
      this.tone(420, 0.16, 'sine', 0.05, null, 1100);
    }
    levelup() {
      if (!this.ctx) return;
      const t = this.now();
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => this.tone(n, 0.16, 'square', 0.055, t + i * 0.075));
    }
    bossWarn() {
      if (!this.ctx) return;
      const t = this.now();
      this.tone(110, 0.9, 'sawtooth', 0.09, t, 90);
      this.tone(55, 0.9, 'square', 0.06, t, 44);
      this.noise(0.7, 0.10, t, 200);
    }
    bossDown() {
      if (!this.ctx) return;
      const t = this.now();
      [880, 660, 440, 330].forEach((n, i) => this.tone(n, 0.22, 'square', 0.06, t + i * 0.11));
      this.noise(0.8, 0.2, t + 0.2, 200);
    }
    gameover() {
      if (!this.ctx) return;
      const t = this.now();
      [392, 330, 262, 196].forEach((n, i) => this.tone(n, 0.34, 'sawtooth', 0.07, t + i * 0.16));
      this.noise(0.6, 0.12, t, 300);
    }
    victory() {
      if (!this.ctx) return;
      const t = this.now();
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((n, i) =>
        this.tone(n, 0.30, 'square', 0.06, t + i * 0.12));
    }
    uiClick() { if (!this.ctx) return; this.tone(660, 0.05, 'square', 0.04, null, 990); }

    /* ── BGM ── */
    startBGM() {
      this.init();
      if (!this.ctx || this.bgmTimer) return;
      this.nextTime = this.ctx.currentTime + 0.12;
      this.step = 0;
      const self = this;
      this.bgmTimer = setInterval(function () { self.schedule(); }, 25);
    }

    stopBGM() {
      if (this.bgmTimer) { clearInterval(this.bgmTimer); this.bgmTimer = null; }
    }

    schedule() {
      if (!this.ctx) return;
      const bpm = this.bossMode ? 152 : 134;
      const spb = 60 / bpm / 4;
      const horizon = this.ctx.currentTime + 0.22;
      let guard = 0;
      while (this.nextTime < horizon && guard++ < 64) {
        this.playStep(this.step, this.nextTime, spb);
        this.nextTime += spb;
        this.step = (this.step + 1) % 32;
      }
    }

    playStep(s, t, spb) {
      const g = this.bgmGain;
      if (!g) return;
      const bassNotes = [55, 55, 43.65, 43.65, 65.41, 65.41, 49, 49, 55, 55, 43.65, 43.65, 58.27, 58.27, 49, 49];
      const arp = [220, 261.63, 329.63, 440, 392, 329.63, 261.63, 329.63];
      if (s % 4 === 0) {
        const n = bassNotes[Math.floor(s / 4) % bassNotes.length];
        this.tone(n, spb * 3.2, 'sawtooth', 0.10, t, n * 0.98, g);
      }
      if (s % 2 === 1) {
        const n = arp[(s + Math.floor(s / 8)) % arp.length] * (this.bossMode ? 1.5 : 1);
        this.tone(n, spb * 1.1, 'square', 0.028, t, n, g);
      }
      if (s % 4 === 0 || s % 4 === 2) {
        this.noise(0.045, 0.035, t, 6000, g);
      }
      if (s % 8 === 0) {
        this.tone(120, 0.14, 'sine', 0.10, t, 42, g);
      }
      if (this.bossMode && s % 8 === 4) {
        this.tone(165, 0.10, 'sawtooth', 0.04, t, 110, g);
      }
    }
  }

  NS.GameAudio = GameAudio;
})();
