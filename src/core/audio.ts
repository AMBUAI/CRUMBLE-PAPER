/**
 * Lightweight procedural sound effects built entirely with the Web Audio API.
 * No external audio assets are required (the brief forbids paid / external
 * dependencies), and every call is a no-op when sound is disabled.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.5;

  enabled = true;

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor =
      typeof window !== 'undefined'
        ? window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? this.volume : 0;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  /** Browsers require a user gesture before audio can start. */
  resume(): void {
    const ctx = this.ensure();
    if (ctx && ctx.state === 'suspended') void ctx.resume();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.master) this.master.gain.value = enabled ? this.volume : 0;
  }

  private getNoise(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const len = Math.floor(ctx.sampleRate * 0.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
    return buf;
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    peak: number,
    delay = 0,
    slideTo?: number,
  ): void {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.02, dur * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private noise(dur: number, peak: number, filterFreq: number, delay = 0): void {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoise(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.9;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peak, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  /** Airy whoosh as the ball leaves the hand. */
  playThrow(): void {
    this.noise(0.18, 0.28, 1400);
    this.tone(320, 0.12, 'triangle', 0.08, 0, 220);
  }

  /** Cheerful two-note chime for a successful basket. */
  playBasket(): void {
    this.tone(660, 0.16, 'triangle', 0.24);
    this.tone(990, 0.28, 'triangle', 0.22, 0.1);
    this.tone(1320, 0.32, 'sine', 0.12, 0.18);
    this.noise(0.08, 0.1, 2600);
  }

  /** Soft paper thud for a miss / landing. */
  playMiss(): void {
    this.tone(140, 0.16, 'sine', 0.16, 0, 90);
    this.noise(0.12, 0.16, 500);
  }

  /** Light click for UI buttons. */
  playUi(): void {
    this.tone(520, 0.06, 'square', 0.08);
  }

  /** Rising swoosh as the camera moves to a new bench. */
  playSeat(): void {
    this.tone(300, 0.35, 'sine', 0.14, 0, 620);
    this.noise(0.3, 0.1, 1200);
  }

  /** Bright fanfare for completing a set. */
  playSetComplete(): void {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => this.tone(n, 0.26, 'triangle', 0.2, i * 0.09));
  }
}
