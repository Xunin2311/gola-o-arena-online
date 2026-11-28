/** Efeitos sonoros sintetizados com WebAudio (sem arquivos externos). */
export class AudioFx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private crowd: GainNode | null = null;
  muted = false;
  private lastBounce = 0;

  /** Precisa ser chamado a partir de um gesto do usuário (clique/toque). */
  init() {
    if (!this.ctx) {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      this.master.connect(this.ctx.destination);

      const len = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      // ambiente de torcida
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const lp = this.ctx.createBiquadFilter();
      lp.type = "bandpass";
      lp.frequency.value = 520;
      lp.Q.value = 0.5;
      this.crowd = this.ctx.createGain();
      this.crowd.gain.value = 0.03;
      src.connect(lp).connect(this.crowd).connect(this.master);
      src.start();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.03);
    }
  }

  setIntensity(x: number) {
    if (!this.crowd || !this.ctx) return;
    this.crowd.gain.setTargetAtTime(0.022 + 0.07 * x, this.ctx.currentTime, 0.5);
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    endFreq?: number,
    delay = 0
  ) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private burst(
    dur: number,
    vol: number,
    freq: number,
    type: BiquadFilterType,
    attack = 0.004,
    delay = 0,
    q = 0.8
  ) {
    if (!this.ctx || !this.master || !this.noise) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  kick(power: number) {
    this.burst(0.09, 0.35 + 0.3 * power, 1100, "lowpass");
    this.tone(150, 0.13, "sine", 0.4 + 0.4 * power, 55);
  }

  pass() {
    this.burst(0.06, 0.22, 1300, "lowpass");
    this.tone(170, 0.09, "sine", 0.3, 80);
  }

  bounce(v: number) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastBounce < 0.07) return;
    this.lastBounce = now;
    const vol = Math.min(1, v / 900);
    this.tone(190, 0.08, "sine", 0.28 * vol + 0.04, 90);
    this.burst(0.04, 0.12 * vol, 700, "lowpass");
  }

  post() {
    this.tone(1250, 0.4, "triangle", 0.3, 880);
    this.tone(1870, 0.25, "sine", 0.12, 1400);
    this.burst(0.03, 0.3, 3500, "highpass");
  }

  tackle() {
    this.burst(0.12, 0.4, 420, "lowpass");
    this.tone(95, 0.14, "sine", 0.45, 50);
  }

  slide() {
    this.burst(0.28, 0.22, 1800, "bandpass", 0.03);
  }

  save() {
    this.burst(0.08, 0.4, 1600, "lowpass");
    this.tone(210, 0.12, "sine", 0.4, 120);
  }

  block() {
    this.burst(0.06, 0.3, 900, "lowpass");
    this.tone(130, 0.1, "sine", 0.35, 70);
  }

  whistle(n = 1) {
    for (let i = 0; i < n; i++) {
      const d = i * 0.5;
      const dur = i === n - 1 ? 0.7 : 0.28;
      this.tone(2750, dur, "sine", 0.16, 2850, d);
      this.tone(2790, dur, "triangle", 0.07, 2900, d);
      this.burst(dur, 0.04, 3200, "bandpass", 0.01, d, 3);
    }
  }

  goal() {
    this.burst(2.6, 0.5, 750, "bandpass", 0.35, 0, 0.5);
    this.burst(2.2, 0.25, 1800, "bandpass", 0.4, 0.1, 0.7);
    this.tone(233, 0.9, "sawtooth", 0.09, 233, 0.05);
    this.tone(311, 0.9, "sawtooth", 0.07, 311, 0.05);
    this.tone(392, 0.9, "sawtooth", 0.06, 392, 0.05);
  }
}

export const audio = new AudioFx();
