import { clamp } from './math';

export interface EngineAudioParams {
  rpm: number;
  throttle: number;
  /** m/s */
  speed: number;
  /** Kecepatan ke samping (m/s); besar = ban menjerit. */
  lateralSpeed: number;
  horn: boolean;
  /** Mesin hidup (ada pengemudi dan bensin). */
  engineOn: boolean;
}

/** Suara mesin, angin, ban, dan klakson dengan WebAudio. Dibuat saat gestur pengguna pertama (`unlock`). */
export class EngineAudio {
  private ctx: AudioContext | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private squealGain: GainNode | null = null;
  private hornGain: GainNode | null = null;
  private readonly sources: AudioScheduledSourceNode[] = [];

  constructor(private readonly cylinders: number) {}

  get ready(): boolean {
    return this.ctx !== null;
  }

  unlock(): void {
    if (!this.ctx) this.build();
    void this.ctx?.resume();
  }

  private build(): void {
    if (typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);

    this.osc1 = ctx.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc2 = ctx.createOscillator();
    this.osc2.type = 'square';
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 600;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const sub = ctx.createGain();
    sub.gain.value = 0.5;
    this.osc1.connect(this.filter);
    this.osc2.connect(sub);
    sub.connect(this.filter);
    this.filter.connect(this.engineGain);
    this.engineGain.connect(master);

    // derau putih untuk angin dan ban
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 500;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(master);

    const noise2 = ctx.createBufferSource();
    noise2.buffer = buf;
    noise2.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    this.squealGain = ctx.createGain();
    this.squealGain.gain.value = 0;
    noise2.connect(hp);
    hp.connect(this.squealGain);
    this.squealGain.connect(master);

    const h1 = ctx.createOscillator();
    h1.type = 'square';
    h1.frequency.value = 400;
    const h2 = ctx.createOscillator();
    h2.type = 'square';
    h2.frequency.value = 500;
    this.hornGain = ctx.createGain();
    this.hornGain.gain.value = 0;
    h1.connect(this.hornGain);
    h2.connect(this.hornGain);
    this.hornGain.connect(master);

    for (const s of [this.osc1, this.osc2, noise, noise2, h1, h2]) {
      s.start();
      this.sources.push(s);
    }
  }

  update(p: EngineAudioParams): void {
    const ctx = this.ctx;
    if (!ctx || !this.osc1 || !this.osc2 || !this.filter || !this.engineGain) return;
    const t = ctx.currentTime;
    const f = Math.max(18, (p.rpm / 60) * (this.cylinders / 2));
    this.osc1.frequency.setTargetAtTime(f, t, 0.05);
    this.osc2.frequency.setTargetAtTime(f / 2, t, 0.05);
    this.filter.frequency.setTargetAtTime(300 + p.rpm * 0.3 + p.throttle * 900, t, 0.08);
    this.engineGain.gain.setTargetAtTime(p.engineOn ? 0.07 + 0.12 * clamp(p.throttle, 0, 1) : 0, t, 0.1);

    const sp = clamp(Math.abs(p.speed) / 60, 0, 1);
    this.windGain?.gain.setTargetAtTime(sp * sp * 0.25, t, 0.15);
    this.windFilter?.frequency.setTargetAtTime(400 + Math.abs(p.speed) * 18, t, 0.15);
    const squeal = clamp((Math.abs(p.lateralSpeed) - 2.5) / 6, 0, 1) * clamp(Math.abs(p.speed) / 10, 0, 1);
    this.squealGain?.gain.setTargetAtTime(squeal * 0.18, t, 0.05);
    this.hornGain?.gain.setTargetAtTime(p.horn ? 0.12 : 0, t, 0.02);
  }

  dispose(): void {
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        // sudah berhenti
      }
    }
    this.sources.length = 0;
    void this.ctx?.close();
    this.ctx = null;
  }
}
