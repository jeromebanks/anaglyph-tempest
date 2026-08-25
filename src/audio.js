export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.16;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.16;
    return this.muted;
  }

  tone({ f0 = 440, f1 = 440, dur = 0.15, type = 'square', vol = 0.5, delay = 0 }) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(1, f0), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  noise(dur = 0.3, vol = 0.5, cutoff = 1600, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff, t);
    f.frequency.exponentialRampToValueAtTime(120, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
  }

  shoot() {
    this.tone({ f0: 920, f1: 230, dur: 0.09, type: 'square', vol: 0.4 });
  }

  enemyDie() {
    this.noise(0.2, 0.45, 2600);
    this.tone({ f0: 520, f1: 70, dur: 0.2, type: 'sawtooth', vol: 0.45 });
  }

  flip() {
    this.tone({ f0: 200, f1: 330, dur: 0.06, type: 'square', vol: 0.25 });
  }

  spawnThud() {
    this.tone({ f0: 130, f1: 55, dur: 0.16, type: 'triangle', vol: 0.5 });
  }

  tankerSplit() {
    this.noise(0.3, 0.5, 900);
    this.tone({ f0: 320, f1: 90, dur: 0.3, type: 'square', vol: 0.4 });
  }

  playerDie() {
    this.noise(0.8, 0.65, 1600);
    this.tone({ f0: 620, f1: 40, dur: 0.85, type: 'sawtooth', vol: 0.55 });
    this.tone({ f0: 310, f1: 28, dur: 0.9, type: 'square', vol: 0.35, delay: 0.05 });
  }

  zapper() {
    this.noise(0.5, 0.55, 3200);
    this.tone({ f0: 1500, f1: 110, dur: 0.5, type: 'sawtooth', vol: 0.5 });
  }

  levelUp() {
    [523, 659, 784, 1047].forEach((f, i) =>
      this.tone({ f0: f, f1: f, dur: 0.12, type: 'square', vol: 0.32, delay: i * 0.09 })
    );
  }

  warpLaunch() {
    this.tone({ f0: 110, f1: 880, dur: 1.05, type: 'sawtooth', vol: 0.38 });
    this.tone({ f0: 220, f1: 1760, dur: 1.05, type: 'square', vol: 0.14, delay: 0.1 });
  }

  warpWhoosh() {
    this.noise(1.5, 0.5, 2400);
    this.tone({ f0: 1600, f1: 200, dur: 1.4, type: 'sawtooth', vol: 0.18 });
  }

  warpArrive() {
    this.tone({ f0: 880, f1: 220, dur: 0.35, type: 'triangle', vol: 0.4 });
    this.tone({ f0: 130, f1: 60, dur: 0.25, type: 'square', vol: 0.5, delay: 0.28 });
  }

  extraLife() {
    [784, 1047, 1319].forEach((f, i) =>
      this.tone({ f0: f, f1: f, dur: 0.15, type: 'triangle', vol: 0.4, delay: i * 0.1 })
    );
  }
}
