export interface PlayOptions {
  volume?: number;
  playbackRate?: number;
  loop?: boolean;
}

interface ActiveLoop {
  stop: () => void;
}

class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bufferCache = new Map<string, AudioBuffer | null>();
  private loadingPromises = new Map<string, Promise<AudioBuffer | null>>();
  private activeLoops = new Map<string, ActiveLoop>();
  private muted = false;
  private masterVolume = 0.7;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.masterVolume, this.ctx.currentTime, 0.02);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.02);
    }
  }

  public getVolume(): number {
    return this.masterVolume;
  }

  public async preload(names: string[]): Promise<void> {
    await Promise.all(names.map((name) => this.loadBuffer(name)));
  }

  private async loadBuffer(name: string): Promise<AudioBuffer | null> {
    if (this.bufferCache.has(name)) {
      return this.bufferCache.get(name) ?? null;
    }
    const existing = this.loadingPromises.get(name);
    if (existing) return existing;

    const promise = (async () => {
      const ctx = this.ensureContext();
      if (!ctx) return null;
      try {
        const res = await fetch(`/assets/audio/${encodeURIComponent(name)}.mp3`);
        if (!res.ok) {
          this.bufferCache.set(name, null);
          return null;
        }
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.bufferCache.set(name, decoded);
        return decoded;
      } catch {
        this.bufferCache.set(name, null);
        return null;
      } finally {
        this.loadingPromises.delete(name);
      }
    })();

    this.loadingPromises.set(name, promise);
    return promise;
  }

  public play(name: string, opts: PlayOptions = {}): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;

    const vol = opts.volume ?? 1;
    const rate = opts.playbackRate ?? 1;
    const loop = opts.loop ?? false;

    const cached = this.bufferCache.get(name);
    if (cached) {
      this.playBuffer(ctx, cached, name, vol, rate, loop);
      return;
    }

    if (!this.bufferCache.has(name)) {
      void this.loadBuffer(name);
    }

    this.playSynthFallback(ctx, name, vol, rate, loop);
  }

  public stop(name: string): void {
    const active = this.activeLoops.get(name);
    if (active) {
      active.stop();
      this.activeLoops.delete(name);
    }
  }

  private playBuffer(
    ctx: AudioContext,
    buffer: AudioBuffer,
    name: string,
    volume: number,
    playbackRate: number,
    loop: boolean
  ): void {
    if (!this.masterGain) return;
    if (loop) this.stop(name);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = Math.max(0.25, Math.min(4, playbackRate));
    src.loop = loop;

    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(this.masterGain);
    src.start();

    if (loop) {
      this.activeLoops.set(name, {
        stop: () => {
          try {
            src.stop();
          } catch {
            // already stopped
          }
        }
      });
    }
  }

  private playSynthFallback(
    ctx: AudioContext,
    name: string,
    volume: number,
    rate: number,
    loop: boolean
  ): void {
    const now = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.value = Math.max(0, Math.min(1.5, volume));
    if (!this.masterGain) return;
    out.connect(this.masterGain);

    switch (name) {
      case 'peg-plink-base': {
        const baseFreq = 520 * rate;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(baseFreq, now);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, now + 0.04);
        env.gain.setValueAtTime(0.28, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(env);
        env.connect(out);
        osc.start(now);
        osc.stop(now + 0.17);
        break;
      }

      case 'ball-drop': {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(420 * rate, now);
        osc.frequency.exponentialRampToValueAtTime(220 * rate, now + 0.09);
        env.gain.setValueAtTime(0.24, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.connect(env);
        env.connect(out);
        osc.start(now);
        osc.stop(now + 0.11);
        break;
      }

      case 'reel-spin-whoosh': {
        this.playNoiseSweep(ctx, out, 0.35, 300 * rate, 1800 * rate, 0.18);
        break;
      }

      case 'reel-stop-thud': {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(140 * rate, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
        env.gain.setValueAtTime(0.42, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(env);
        env.connect(out);
        osc.start(now);
        osc.stop(now + 0.15);
        break;
      }

      case 'tumble-shatter': {
        [880, 1174, 1568].forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f * rate, now + idx * 0.025);
          env.gain.setValueAtTime(0.18, now + idx * 0.025);
          env.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.025 + 0.18);
          osc.connect(env);
          env.connect(out);
          osc.start(now + idx * 0.025);
          osc.stop(now + idx * 0.025 + 0.2);
        });
        break;
      }

      case 'lightning-orb-strike': {
        this.playNoiseSweep(ctx, out, 0.25, 2400, 260, 0.3);
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(280 * rate, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.24);
        env.gain.setValueAtTime(0.28, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.connect(env);
        env.connect(out);
        osc.start(now);
        osc.stop(now + 0.27);
        break;
      }

      case 'scatter-tease-riser':
      case 'crash-flight-riser': {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(180 * rate, now);
        osc.frequency.exponentialRampToValueAtTime(720 * rate, now + 0.8);
        env.gain.setValueAtTime(0.08, now);
        env.gain.linearRampToValueAtTime(0.18, now + 0.7);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
        osc.connect(env);
        env.connect(out);
        osc.start(now);
        osc.stop(now + 0.86);
        break;
      }

      case 'rocket-launch': {
        this.playNoiseSweep(ctx, out, 0.55, 160, 900, 0.26);
        break;
      }

      case 'crash-explosion-boom': {
        this.playNoiseSweep(ctx, out, 0.6, 520, 65, 0.45);
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(110, now);
        osc.frequency.exponentialRampToValueAtTime(28, now + 0.5);
        env.gain.setValueAtTime(0.5, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        osc.connect(env);
        env.connect(out);
        osc.start(now);
        osc.stop(now + 0.56);
        break;
      }

      case 'cashout-cha-ching':
      case 'fake-rain-chime': {
        [987.77, 1318.51, 1975.53].forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = 'triangle';
          const t = now + idx * 0.06;
          osc.frequency.setValueAtTime(f * rate, t);
          env.gain.setValueAtTime(0.24, t);
          env.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
          osc.connect(env);
          env.connect(out);
          osc.start(t);
          osc.stop(t + 0.3);
        });
        break;
      }

      case 'win-rollup-tick':
      case 'coin-fountain-loop': {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1400 * rate, now);
        osc.frequency.exponentialRampToValueAtTime(2100 * rate, now + 0.04);
        env.gain.setValueAtTime(0.14, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.connect(env);
        env.connect(out);
        osc.start(now);
        osc.stop(now + 0.065);
        break;
      }

      case 'bucket-hit-jackpot':
      case 'big-win-fanfare': {
        [261.63, 329.63, 392.0, 523.25, 659.25].forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = 'sawtooth';
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 2600;
          const t = now + idx * 0.055;
          osc.frequency.setValueAtTime(f * rate, t);
          env.gain.setValueAtTime(0.16, t);
          env.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
          osc.connect(filter);
          filter.connect(env);
          env.connect(out);
          osc.start(t);
          osc.stop(t + 0.7);
        });
        break;
      }

      case 'fever-siren-loop': {
        if (loop) this.stop(name);
        const osc = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const env = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = 660;
        lfo.frequency.value = 3.5;
        lfoGain.gain.value = 180;
        env.gain.value = 0.09;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        osc.connect(env);
        env.connect(out);
        osc.start(now);
        lfo.start(now);
        if (loop) {
          this.activeLoops.set(name, {
            stop: () => {
              try {
                osc.stop();
                lfo.stop();
              } catch {
                // already stopped
              }
            }
          });
        } else {
          osc.stop(now + 0.6);
          lfo.stop(now + 0.6);
        }
        break;
      }

      case 'casino-floor-loop':
      case 'slot-bonus-loop': {
        if (loop) this.stop(name);
        const osc = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const env = ctx.createGain();
        const bonus = name === 'slot-bonus-loop';
        osc.type = 'sine';
        osc.frequency.value = (bonus ? 220 : 110) * rate;
        osc2.type = 'triangle';
        osc2.frequency.value = (bonus ? 330 : 164.81) * rate;
        env.gain.value = 0.05;
        osc.connect(env);
        osc2.connect(env);
        env.connect(out);
        osc.start(now);
        osc2.start(now);
        if (loop) {
          this.activeLoops.set(name, {
            stop: () => {
              try {
                osc.stop();
                osc2.stop();
              } catch {
                // already stopped
              }
            }
          });
        } else {
          osc.stop(now + 2);
          osc2.stop(now + 2);
        }
        break;
      }

      case 'voice-big-win':
      case 'voice-mega-jackpot':
      case 'voice-fever-mode': {
        const base = name === 'voice-mega-jackpot' ? 180 : name === 'voice-fever-mode' ? 240 : 220;
        const steps = name === 'voice-mega-jackpot' ? 7 : 5;
        for (let idx = 0; idx < steps; idx++) {
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          const formant = ctx.createBiquadFilter();
          formant.type = 'bandpass';
          formant.Q.value = 6;
          formant.frequency.value = 600 + idx * 90;
          const t = now + idx * 0.14;
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(base * (1 + idx * 0.08) * rate, t);
          env.gain.setValueAtTime(0.0001, t);
          env.gain.linearRampToValueAtTime(0.22, t + 0.02);
          env.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
          osc.connect(formant);
          formant.connect(env);
          env.connect(out);
          osc.start(t);
          osc.stop(t + 0.14);
        }
        break;
      }

      case 'bucket-hit-low':
      default: {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(240 * rate, now);
        osc.frequency.exponentialRampToValueAtTime(120 * rate, now + 0.08);
        env.gain.setValueAtTime(0.18, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.connect(env);
        env.connect(out);
        osc.start(now);
        osc.stop(now + 0.1);
        break;
      }
    }
  }

  private playNoiseSweep(
    ctx: AudioContext,
    out: GainNode,
    duration: number,
    startFreq: number,
    endFreq: number,
    peakGain: number
  ): void {
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    const now = ctx.currentTime;
    filter.frequency.setValueAtTime(Math.max(40, startFreq), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);

    const env = ctx.createGain();
    env.gain.setValueAtTime(peakGain, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(out);
    src.start(now);
    src.stop(now + duration);
  }
}

export const sound = new SoundManager();
