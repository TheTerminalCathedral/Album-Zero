// Procedural Web Audio API synthesizer — zero external audio assets.
// Restrained terminal & arcade feedback with persistent mute toggle.

const MUTE_KEY = "tc_archive_probe_muted_v1";

export class SynthAudio {
  constructor() {
    this.ctx = null;
    this.muted = this._loadMute();
  }

  _loadMute() {
    try {
      return localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      return false;
    }
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? "1" : "0");
    } catch {
      // Ignore storage errors in restricted contexts
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  _ensureCtx() {
    if (this.muted) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone(freq, duration, type = "square", gainPeak = 0.06, endFreq = null, delay = 0) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playMove() {
    this._tone(160, 0.035, "triangle", 0.028, 120);
  }

  playDrillHit(depth = 1) {
    const base = depth >= 30 ? 110 : depth >= 15 ? 145 : 185;
    this._tone(base, 0.055, "sawtooth", 0.045, base * 0.65);
  }

  playBlockBreak() {
    this._tone(140, 0.08, "square", 0.05, 65);
  }

  playFragment(value = 10) {
    const base = value >= 60 ? 660 : value >= 25 ? 520 : 420;
    this._tone(base, 0.08, "triangle", 0.06, base * 1.15);
    this._tone(base * 1.5, 0.11, "sine", 0.055, base * 1.5, 0.055);
  }

  playRelay() {
    this._tone(320, 0.09, "sine", 0.055, 640);
    this._tone(640, 0.12, "triangle", 0.045, 880, 0.07);
  }

  playHazard() {
    this._tone(240, 0.14, "sawtooth", 0.075, 72);
    this._tone(190, 0.12, "square", 0.05, 58, 0.05);
  }

  playBlocked() {
    this._tone(95, 0.07, "square", 0.045, 78);
  }

  playBank() {
    this._tone(392, 0.08, "triangle", 0.05);
    this._tone(523, 0.11, "triangle", 0.055, null, 0.07);
  }

  playRecall() {
    this._tone(260, 0.22, "sine", 0.06, 780);
    this._tone(520, 0.18, "triangle", 0.04, 1040, 0.06);
  }

  playExtract() {
    this._tone(340, 0.28, "sawtooth", 0.06, 85);
    this._tone(210, 0.25, "square", 0.045, 55, 0.12);
  }

  playScan() {
    this._tone(740, 0.24, "sine", 0.05, 420);
    this._tone(1110, 0.18, "sine", 0.03, 740, 0.04);
  }

  playUpgrade() {
    this._tone(330, 0.08, "triangle", 0.055);
    this._tone(440, 0.08, "triangle", 0.055, null, 0.07);
    this._tone(660, 0.14, "triangle", 0.06, null, 0.14);
  }

  playGateway() {
    this._tone(220, 0.35, "sine", 0.06);
    this._tone(330, 0.35, "triangle", 0.045, null, 0.08);
    this._tone(440, 0.4, "sine", 0.05, null, 0.16);
    // Crisp "ACCESS IMPOSSIBLE" low denial tone
    this._tone(155, 0.25, "square", 0.055, 140, 0.55);
  }

  playRegistrarAlert(level = 1) {
    const base = level >= 3 ? 195 : level === 2 ? 235 : 280;
    this._tone(base, 0.14, "triangle", 0.05);
    this._tone(base * 0.85, 0.18, "sine", 0.045, null, 0.12);
    if (level >= 3) {
      this._tone(130, 0.22, "sawtooth", 0.035, 95, 0.04);
    }
  }

  playTermination() {
    this._tone(280, 0.16, "square", 0.055, 110);
    this._tone(110, 0.32, "sawtooth", 0.05, 42, 0.14);
  }

  // Stage 3M: ~2.0s synthesized glitchy program crash for the Human Error ending.
  // 0.0–0.4s: three irregular error beeps
  // 0.4–1.3s: distorted downward tone with brief digital noise bursts
  // 1.3–2.0s: low ugly electronic BRRRP + small click + abrupt silence
  playHumanErrorCrash() {
    let ctx;
    try {
      ctx = this._ensureCtx();
    } catch {
      return false;
    }
    if (!ctx) return false;

    try {
      const t0 = ctx.currentTime + 0.01;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.14, t0);
      master.gain.setValueAtTime(0.14, t0 + 1.92);
      master.gain.linearRampToValueAtTime(0.0001, t0 + 1.96);
      master.connect(ctx.destination);

      const safeDisconnect = (node) => {
        try {
          node.disconnect();
        } catch {
          // Ignore already disconnected nodes
        }
      };

      // Phase 1 (0.00–0.40s): three short, irregular error beeps
      const beeps = [
        { start: 0.0, dur: 0.072, freq: 580, type: "square", peak: 0.45 },
        { start: 0.115, dur: 0.058, freq: 430, type: "square", peak: 0.42 },
        { start: 0.235, dur: 0.095, freq: 515, type: "sawtooth", peak: 0.48 },
      ];
      for (const b of beeps) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = b.type;
        osc.frequency.setValueAtTime(b.freq, t0 + b.start);
        g.gain.setValueAtTime(0.0001, t0 + b.start);
        g.gain.linearRampToValueAtTime(b.peak, t0 + b.start + 0.006);
        g.gain.setValueAtTime(b.peak, t0 + b.start + b.dur - 0.01);
        g.gain.linearRampToValueAtTime(0.0001, t0 + b.start + b.dur);
        osc.connect(g);
        g.connect(master);
        osc.onended = () => {
          safeDisconnect(osc);
          safeDisconnect(g);
        };
        osc.start(t0 + b.start);
        osc.stop(t0 + b.start + b.dur + 0.01);
      }

      // Phase 2 (0.40–1.30s): digitally distorted downward tone + brief noise bursts
      const shaper = ctx.createWaveShaper();
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const x = (i * 2) / 256 - 1;
        // Stepped quantization + hard clip for crunchy digital collapse
        const q = Math.round(x * 5) / 5;
        curve[i] = Math.max(-0.85, Math.min(0.85, q * 1.4));
      }
      shaper.curve = curve;
      shaper.oversample = "none";

      const collapseGain = ctx.createGain();
      collapseGain.gain.setValueAtTime(0.0001, t0 + 0.4);
      collapseGain.gain.linearRampToValueAtTime(0.42, t0 + 0.43);
      collapseGain.gain.setValueAtTime(0.4, t0 + 1.24);
      collapseGain.gain.linearRampToValueAtTime(0.0001, t0 + 1.3);
      shaper.connect(collapseGain);
      collapseGain.connect(master);

      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      oscA.type = "sawtooth";
      oscB.type = "square";

      const steps = [
        [0.4, 380, 392],
        [0.54, 310, 295],
        [0.68, 255, 268],
        [0.84, 185, 174],
        [1.0, 130, 141],
        [1.15, 88, 76],
      ];
      for (const [at, fA, fB] of steps) {
        oscA.frequency.setValueAtTime(fA, t0 + at);
        oscB.frequency.setValueAtTime(fB, t0 + at);
      }
      oscA.frequency.exponentialRampToValueAtTime(64, t0 + 1.29);
      oscB.frequency.exponentialRampToValueAtTime(58, t0 + 1.29);

      oscA.connect(shaper);
      oscB.connect(shaper);
      oscA.onended = () => {
        safeDisconnect(oscA);
        safeDisconnect(oscB);
        safeDisconnect(shaper);
        safeDisconnect(collapseGain);
      };
      oscA.start(t0 + 0.4);
      oscB.start(t0 + 0.4);
      oscA.stop(t0 + 1.31);
      oscB.stop(t0 + 1.31);

      // Brief white-noise digital glitch bursts during Phase 2
      const sampleRate = ctx.sampleRate || 44100;
      const bursts = [
        { start: 0.52, dur: 0.055, freq: 1450 },
        { start: 0.81, dur: 0.065, freq: 980 },
        { start: 1.08, dur: 0.05, freq: 1720 },
      ];
      for (const nb of bursts) {
        const len = Math.max(1, Math.floor(sampleRate * nb.dur));
        const buf = ctx.createBuffer(1, len, sampleRate);
        const data = buf.getChannelData(0);
        // Deterministic pseudo-random bit-stepped noise
        let seed = Math.floor(nb.freq * 13);
        for (let i = 0; i < len; i++) {
          if (i % 4 === 0) {
            seed = (seed * 1664525 + 1013904223) >>> 0;
          }
          data[i] = ((seed & 0xffff) / 32768 - 1) * 0.7;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(nb.freq, t0 + nb.start);
        filter.Q.setValueAtTime(2.4, t0 + nb.start);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.36, t0 + nb.start);
        ng.gain.exponentialRampToValueAtTime(0.0001, t0 + nb.start + nb.dur);
        src.connect(filter);
        filter.connect(ng);
        ng.connect(master);
        src.onended = () => {
          safeDisconnect(src);
          safeDisconnect(filter);
          safeDisconnect(ng);
        };
        src.start(t0 + nb.start);
      }

      // Phase 3 (1.30–1.95s): low ugly electronic BRRRP + small click + abrupt silence
      const brrrpOsc = ctx.createOscillator();
      const brrrpLfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      const brrrpFilter = ctx.createBiquadFilter();
      const brrrpGain = ctx.createGain();

      brrrpOsc.type = "sawtooth";
      brrrpOsc.frequency.setValueAtTime(62, t0 + 1.3);
      brrrpOsc.frequency.linearRampToValueAtTime(49, t0 + 1.84);

      brrrpLfo.type = "square";
      brrrpLfo.frequency.setValueAtTime(25, t0 + 1.3);
      lfoDepth.gain.setValueAtTime(0.24, t0 + 1.3);

      brrrpFilter.type = "lowpass";
      brrrpFilter.frequency.setValueAtTime(360, t0 + 1.3);

      brrrpGain.gain.setValueAtTime(0.0001, t0 + 1.3);
      brrrpGain.gain.linearRampToValueAtTime(0.55, t0 + 1.32);
      brrrpGain.gain.setValueAtTime(0.52, t0 + 1.82);
      brrrpGain.gain.linearRampToValueAtTime(0.0001, t0 + 1.85);

      brrrpLfo.connect(lfoDepth);
      lfoDepth.connect(brrrpGain.gain);
      brrrpOsc.connect(brrrpFilter);
      brrrpFilter.connect(brrrpGain);
      brrrpGain.connect(master);

      brrrpOsc.onended = () => {
        safeDisconnect(brrrpOsc);
        safeDisconnect(brrrpLfo);
        safeDisconnect(lfoDepth);
        safeDisconnect(brrrpFilter);
        safeDisconnect(brrrpGain);
      };
      brrrpOsc.start(t0 + 1.3);
      brrrpLfo.start(t0 + 1.3);
      brrrpOsc.stop(t0 + 1.86);
      brrrpLfo.stop(t0 + 1.86);

      // Final small click at 1.88s followed by abrupt silence
      const clickOsc = ctx.createOscillator();
      const clickGain = ctx.createGain();
      clickOsc.type = "square";
      clickOsc.frequency.setValueAtTime(1150, t0 + 1.88);
      clickOsc.frequency.exponentialRampToValueAtTime(180, t0 + 1.896);
      clickGain.gain.setValueAtTime(0.45, t0 + 1.88);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.898);
      clickOsc.connect(clickGain);
      clickGain.connect(master);
      clickOsc.onended = () => {
        safeDisconnect(clickOsc);
        safeDisconnect(clickGain);
        safeDisconnect(master);
      };
      clickOsc.start(t0 + 1.88);
      clickOsc.stop(t0 + 1.91);

      return true;
    } catch {
      return false;
    }
  }
}
