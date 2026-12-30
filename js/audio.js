(function (global) {
  'use strict';

  const GeodeApp = (global.GeodeApp = global.GeodeApp || {});

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.volume = 0.7;
    }

    ensureContext() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setEnabled(val) {
      this.enabled = Boolean(val);
    }

    setVolume(val01) {
      this.volume = Math.max(0, Math.min(1, val01));
    }

    playTone(freq, duration, type = 'sine', gainPeak = 0.15, slideTo = null) {
      const ctx = this.ensureContext();
      if (!ctx || this.volume <= 0.01) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      }

      const peak = gainPeak * this.volume;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playStep(stepCount = 1) {
      // Ascending crystalline tick as boundary grows
      const base = 520 + Math.min(stepCount, 18) * 28;
      this.playTone(base, 0.06, 'triangle', 0.08, base * 1.06);
    }

    playCapture(areaCount = 5, chute = 'A') {
      const root = chute === 'A' ? 440 : 392;
      const chord = [root, root * 1.25, root * 1.5, root * 2];
      chord.forEach((freq, idx) => {
        setTimeout(() => {
          this.playTone(freq, 0.28 + Math.min(areaCount * 0.01, 0.25), 'sine', 0.11);
        }, idx * 42);
      });
    }

    playChuteSwitch(chute = 'A') {
      if (chute === 'A') {
        this.playTone(580, 0.11, 'sine', 0.1, 760);
      } else {
        this.playTone(520, 0.11, 'sine', 0.1, 680);
      }
    }

    playPulse() {
      this.playTone(210, 0.24, 'sine', 0.07, 135);
    }

    playShatter() {
      this.playTone(260, 0.22, 'sawtooth', 0.14, 72);
      setTimeout(() => this.playTone(150, 0.28, 'square', 0.1, 55), 40);
    }

    playClick() {
      this.playTone(680, 0.05, 'triangle', 0.07, 820);
    }

    playVictory() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => {
        setTimeout(() => this.playTone(f, 0.36, 'triangle', 0.13), i * 95);
      });
    }

    playGameOver() {
      const notes = [349.23, 311.13, 261.63, 196.0];
      notes.forEach((f, i) => {
        setTimeout(() => this.playTone(f, 0.32, 'sawtooth', 0.1), i * 110);
      });
    }
  }

  GeodeApp.audio = new SoundEngine();
})(window);
