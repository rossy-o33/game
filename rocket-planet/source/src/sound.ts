// Tiny WebAudio synth for cartoon sound effects. No audio files needed.

class SoundBox {
  enabled = true;
  private ctx: AudioContext | null = null;
  private lastPlay: Record<string, number> = {};
  // Continuous flight bed: wind noise + engine hum, driven every frame.
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx?.state === "suspended") void this.ctx.resume();
  }

  private tone(freqA: number, freqB: number, dur: number, type: OscillatorType, gain = 0.12, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqA, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqB), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /**
   * Drive the continuous flight sound: wind rises with speed, the engine
   * hum follows thrust, and fast spinning warbles the pitch. Call every
   * frame while flying; call stopFlight() when the flight ends.
   */
  setFlight(levels: { speed: number; thrust: number; spin: number; active: boolean }) {
    if (!this.enabled) return;
    this.ensure();
    if (!this.ctx) return;
    if (!this.windGain) {
      const len = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        // Slightly brown noise: softer, more like rushing air.
        last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04;
        data[i] = last * 3.2;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = "bandpass";
      this.windFilter.frequency.value = 500;
      this.windFilter.Q.value = 0.7;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      src.connect(this.windFilter).connect(this.windGain).connect(this.ctx.destination);
      src.start();

      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = "sawtooth";
      this.engineOsc.frequency.value = 55;
      const engineFilter = this.ctx.createBiquadFilter();
      engineFilter.type = "lowpass";
      engineFilter.frequency.value = 320;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(engineFilter).connect(this.engineGain).connect(this.ctx.destination);
      this.engineOsc.start();
    }
    const t = this.ctx.currentTime;
    const wind = levels.active ? Math.min(0.16, Math.max(0, (levels.speed - 18) / 900)) : 0;
    const engine = levels.active ? Math.min(0.075, levels.thrust * 0.06) : 0;
    this.windGain.gain.setTargetAtTime(wind, t, 0.12);
    this.windFilter?.frequency.setTargetAtTime(380 + levels.speed * 5.5, t, 0.15);
    this.engineGain?.gain.setTargetAtTime(engine, t, 0.1);
    const warble = levels.spin > 1.2 ? Math.sin(t * levels.spin * 2.4) * levels.spin * 4 : 0;
    this.engineOsc?.frequency.setTargetAtTime(
      52 + levels.thrust * 64 + levels.speed * 0.22 + warble, t, 0.08,
    );
  }

  stopFlight() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.windGain?.gain.setTargetAtTime(0, t, 0.15);
    this.engineGain?.gain.setTargetAtTime(0, t, 0.12);
  }

  private noise(dur: number, gain = 0.2, lowpass = 900, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(lowpass, t0);
    filter.frequency.exponentialRampToValueAtTime(60, t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter).connect(g).connect(this.ctx.destination);
    src.start(t0);
  }

  play(name: string) {
    if (!this.enabled) return;
    this.ensure();
    if (!this.ctx) return;
    const now = performance.now();
    if (now - (this.lastPlay[name] ?? 0) < 90) return;
    this.lastPlay[name] = now;
    switch (name) {
      case "click": this.tone(700, 500, 0.06, "triangle", 0.06); break;
      case "place": this.tone(520, 760, 0.07, "triangle", 0.08); break;
      case "erase": this.tone(420, 240, 0.08, "triangle", 0.06); break;
      case "beep": this.tone(880, 880, 0.11, "square", 0.055); break;
      case "milestone":
        this.tone(784, 784, 0.14, "triangle", 0.1);
        this.tone(1047, 1047, 0.22, "triangle", 0.11, 0.11);
        this.noise(0.5, 0.05, 2600);
        break;
      case "whoosh": this.noise(0.9, 0.14, 1800); break;
      case "launch":
        this.noise(2.0, 0.3, 1500);
        this.noise(1.1, 0.18, 420, 0.05);
        this.tone(70, 340, 1.4, "sawtooth", 0.055);
        this.tone(140, 38, 0.7, "sine", 0.22);
        break;
      case "boom":
        this.noise(0.85, 0.36, 700);
        this.noise(0.4, 0.16, 2400);
        this.tone(150, 34, 0.7, "sine", 0.32);
        break;
      case "pop": this.tone(900, 180, 0.12, "square", 0.1); break;
      case "splat": this.noise(0.25, 0.18, 500); this.tone(300, 90, 0.2, "sine", 0.14); break;
      case "clank": this.tone(1400, 900, 0.09, "square", 0.05); this.noise(0.08, 0.06, 3000); break;
      case "thud": this.tone(110, 45, 0.3, "sine", 0.28); this.noise(0.2, 0.12, 300); break;
      case "squeak": this.tone(1200, 1900, 0.11, "sine", 0.1); break;
      case "meow":
        this.tone(620, 980, 0.16, "sawtooth", 0.045);
        this.tone(980, 520, 0.22, "sawtooth", 0.045, 0.15);
        break;
      case "alarm":
        this.tone(880, 880, 0.12, "square", 0.05);
        this.tone(880, 880, 0.12, "square", 0.05, 0.16);
        break;
      case "fanfare":
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.34, "triangle", 0.13, i * 0.14));
        break;
      default: break;
    }
  }
}

export const sound = new SoundBox();
