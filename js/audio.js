// Procedural Web Audio Synthesizer for Feather Fury
// Generates crisp slingshot, bird, material impact, pig pop, explosion, and win sounds.

(function (global) {
  'use strict';

  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = localStorage.getItem('featherFury_muted') === '1';
      this._lastStretchAt = 0;
      this._lastImpactAt = 0;
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      localStorage.setItem('featherFury_muted', this.muted ? '1' : '0');
      return this.muted;
    }

    _noiseBuffer(ctx, duration) {
      const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buf;
    }

    playStretch(ratio) {
      const now = performance.now();
      if (now - this._lastStretchAt < 90) return;
      this._lastStretchAt = now;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const base = 130 + ratio * 160;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.15, t + 0.05);
      gain.gain.setValueAtTime(0.05, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.065);
    }

    playLaunch(birdType) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;

      // Rubber band twang
      const twang = ctx.createOscillator();
      const twangGain = ctx.createGain();
      twang.type = 'sawtooth';
      twang.frequency.setValueAtTime(190, t);
      twang.frequency.exponentialRampToValueAtTime(85, t + 0.16);
      twangGain.gain.setValueAtTime(0.14, t);
      twangGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      twang.connect(twangGain).connect(ctx.destination);
      twang.start(t);
      twang.stop(t + 0.19);

      // Bird battle chirp
      const chirp = ctx.createOscillator();
      const chirpGain = ctx.createGain();
      chirp.type = 'sine';
      const f0 =
        birdType === 'blue'
          ? 760
          : birdType === 'yellow'
          ? 620
          : birdType === 'white'
          ? 560
          : birdType === 'black'
          ? 320
          : 500;
      chirp.frequency.setValueAtTime(f0, t + 0.04);
      chirp.frequency.exponentialRampToValueAtTime(f0 * 1.55, t + 0.17);
      chirpGain.gain.setValueAtTime(0.001, t);
      chirpGain.gain.linearRampToValueAtTime(0.14, t + 0.05);
      chirpGain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      chirp.connect(chirpGain).connect(ctx.destination);
      chirp.start(t + 0.03);
      chirp.stop(t + 0.25);
    }

    playAbility(birdType) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;

      if (birdType === 'black') {
        this.playExplosion(1.1);
        return;
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      if (birdType === 'yellow') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(340, t);
        osc.frequency.exponentialRampToValueAtTime(1100, t + 0.16);
        gain.gain.setValueAtTime(0.16, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      } else if (birdType === 'blue') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(640, t);
        osc.frequency.setValueAtTime(860, t + 0.04);
        osc.frequency.setValueAtTime(1120, t + 0.08);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      } else if (birdType === 'white') {
        // Egg pop + upward whistle
        osc.type = 'sine';
        osc.frequency.setValueAtTime(420, t);
        osc.frequency.exponentialRampToValueAtTime(980, t + 0.16);
        gain.gain.setValueAtTime(0.16, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      } else {
        // Red shockwave cry
        osc.type = 'square';
        osc.frequency.setValueAtTime(420, t);
        osc.frequency.exponentialRampToValueAtTime(180, t + 0.2);
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      }
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.23);
    }

    playImpact(material, intensity) {
      const now = performance.now();
      if (now - this._lastImpactAt < 32) return;
      this._lastImpactAt = now;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const t = ctx.currentTime;
      const vol = Math.min(0.22, Math.max(0.03, intensity * 0.16));

      if (material === 'rubber') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(160, t);
        osc.frequency.exponentialRampToValueAtTime(460, t + 0.12);
        gain.gain.setValueAtTime(Math.min(0.24, Math.max(0.06, intensity * 0.2)), t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.17);
        return;
      }

      if (material === 'glass') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1600 + Math.random() * 600, t);
        osc.frequency.exponentialRampToValueAtTime(750, t + 0.08);
        gain.gain.setValueAtTime(vol, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.1);
        return;
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = material === 'stone' ? 'sine' : 'triangle';
      const f = material === 'stone' ? 95 : 175;
      osc.frequency.setValueAtTime(f + Math.random() * 35, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    }

    playBreak(material) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;

      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuffer(ctx, 0.18);
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      if (material === 'glass') {
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(2200, t);
        gain.gain.setValueAtTime(0.18, t);
      } else if (material === 'stone' || material === 'boulder') {
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(480, t);
        gain.gain.setValueAtTime(0.24, t);
      } else {
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(950, t);
        gain.gain.setValueAtTime(0.2, t);
      }

      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.18);
    }

    playBonusEgg() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;
      [880, 1174.66, 1567.98].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const st = t + i * 0.055;
        osc.frequency.setValueAtTime(freq, st);
        gain.gain.setValueAtTime(0.14, st);
        gain.gain.exponentialRampToValueAtTime(0.001, st + 0.22);
        osc.connect(gain).connect(ctx.destination);
        osc.start(st);
        osc.stop(st + 0.24);
      });
    }

    playPigPop() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, t);
      osc.frequency.exponentialRampToValueAtTime(880, t + 0.09);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    }

    playExplosion(scale = 1) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;

      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuffer(ctx, 0.5);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520 * scale, t);
      filter.frequency.exponentialRampToValueAtTime(75, t + 0.45);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.36, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);

      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.5);

      // Sub bass punch
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(115, t);
      sub.frequency.exponentialRampToValueAtTime(32, t + 0.32);
      subGain.gain.setValueAtTime(0.32, t);
      subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      sub.connect(subGain).connect(ctx.destination);
      sub.start(t);
      sub.stop(t + 0.35);
    }

    playWin() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const start = t + idx * 0.09;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.14, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
        osc.connect(gain).connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.32);
      });
    }

    playFail() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;
      const notes = [349.23, 311.13, 261.63];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        const start = t + idx * 0.14;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.08, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
        osc.connect(gain).connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.26);
      });
    }
  }

  global.SoundFX = SoundFX;
})(window);
