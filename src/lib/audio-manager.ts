export type SfxName =
  | "engine-start"
  | "phach-flip"
  | "collect-ting"
  | "cong-chieng"
  | "firework-pop";

// Vietnamese pentatonic scale (D major pentatonic — Đàn Tranh tuning)
const PENTATONIC_2026 = [
  293.66, // D4
  329.63, // E4
  392.0, // G4
  440.0, // A4
  493.88, // B4
  587.33, // D5
  659.25, // E5
  783.99, // G5
];

const PENTATONIC_2027 = [
  440.0, // A4
  493.88, // B4
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0, // A5
  987.77, // B5
  1174.66, // D6
];

// Gentle meditative arpeggio pattern for 2026 Mirror Lake
const PATTERN_2026 = [0, 2, 3, 5, 4, 3, 2, 1, 0, 3, 5, 7, 5, 4, 2, 3];
// Radiant celebratory chime melody for 2027 New Year
const PATTERN_2027 = [2, 4, 5, 7, 5, 4, 3, 5, 2, 5, 6, 7, 5, 3, 2, 4];

const MASTER_ACTIVE_GAIN = 0.72;
const BGM_2026_GAIN = 0.42;
const BGM_2027_GAIN = 0.5;

class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private schedulerTimer: number | null = null;
  private stepIndex = 0;

  private listeners = new Set<(muted: boolean) => void>();
  private isMuted = false;
  private hasUnlocked = false;
  private currentEra: "2026" | "2027" = "2026";

  private isBrowser(): boolean {
    return typeof window !== "undefined";
  }

  private ensureContext(): AudioContext | null {
    if (!this.isBrowser()) return null;
    if (this.ctx) return this.ctx;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = this.isMuted ? 0.0001 : MASTER_ACTIVE_GAIN;
      master.connect(ctx.destination);

      const bgm = ctx.createGain();
      bgm.gain.value = 0.0001;
      bgm.connect(master);

      const sfx = ctx.createGain();
      sfx.gain.value = 0.85;
      sfx.connect(master);

      // Soft warm D2 / A2 low-pass filtered drone pad underneath the Đàn Tranh
      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = "lowpass";
      droneFilter.frequency.value = 240;
      droneFilter.Q.value = 0.7;

      const droneGain = ctx.createGain();
      droneGain.gain.value = 0.0001;
      droneFilter.connect(droneGain);
      droneGain.connect(bgm);

      const osc1 = ctx.createOscillator();
      osc1.type = "sine";
      osc1.frequency.value = 73.42; // D2
      osc1.connect(droneFilter);
      osc1.start();

      const osc2 = ctx.createOscillator();
      osc2.type = "triangle";
      osc2.frequency.value = 110.0; // A2
      const osc2Gain = ctx.createGain();
      osc2Gain.gain.value = 0.35;
      osc2.connect(osc2Gain);
      osc2Gain.connect(droneFilter);
      osc2.start();

      // Reusable 1.2s white noise buffer for phách clapper & firework crackles
      const sampleRate = ctx.sampleRate;
      const length = Math.floor(sampleRate * 1.2);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        channel[i] = Math.random() * 2 - 1;
      }

      this.ctx = ctx;
      this.masterGain = master;
      this.bgmGain = bgm;
      this.sfxGain = sfx;
      this.droneGain = droneGain;
      this.droneOsc1 = osc1;
      this.droneOsc2 = osc2;
      this.noiseBuffer = buffer;
      return ctx;
    } catch {
      return null;
    }
  }

  private resumeContextSafely(ctx: AudioContext): void {
    try {
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {
          // Silent fallback when browser restricts autoplay
        });
      }
    } catch {
      // Ignore AudioContext resume errors
    }
  }

  private connectWithPan(
    ctx: AudioContext,
    source: AudioNode,
    destination: AudioNode,
    pan: number
  ): void {
    if (typeof ctx.createStereoPanner === "function") {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.7, Math.min(0.7, pan));
      source.connect(panner);
      panner.connect(destination);
    } else {
      source.connect(destination);
    }
  }

  /** Synthesize a single plucked Đàn Tranh note (warm triangle + sine 2nd harmonic + gentle shimmer) */
  private playDanTranhPluck(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    startTime: number,
    duration: number,
    peakGain: number,
    pan: number
  ): void {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(Math.min(4800, freq * 5.5), startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(500, freq * 1.6),
      startTime + duration * 0.85
    );

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    const oscMain = ctx.createOscillator();
    oscMain.type = "triangle";
    oscMain.frequency.setValueAtTime(freq, startTime);

    const oscHarm = ctx.createOscillator();
    oscHarm.type = "sine";
    oscHarm.frequency.setValueAtTime(freq * 2, startTime);
    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.24;

    oscMain.connect(filter);
    oscHarm.connect(harmGain);
    harmGain.connect(filter);
    filter.connect(env);
    this.connectWithPan(ctx, env, dest, pan);

    oscMain.start(startTime);
    oscHarm.start(startTime);
    oscMain.stop(startTime + duration + 0.04);
    oscHarm.stop(startTime + duration + 0.04);
  }

  /** Soft celebratory harmonic chord swell for 2027 era */
  private playWarmChordSwell(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number
  ): void {
    const chord = [293.66, 440.0, 587.33]; // D4 - A4 - D5 open fifth resonance
    for (let i = 0; i < chord.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(chord[i], startTime);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(0.045, startTime + 0.9);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + 3.4);

      osc.connect(env);
      env.connect(dest);
      osc.start(startTime);
      osc.stop(startTime + 3.5);
    }
  }

  private scheduleNextBgmNote(): void {
    if (!this.isBrowser() || !this.hasUnlocked) return;
    const ctx = this.ctx;
    const bgm = this.bgmGain;
    if (!ctx || !bgm) return;

    const is2027 = this.currentEra === "2027";
    const scale = is2027 ? PENTATONIC_2027 : PENTATONIC_2026;
    const pattern = is2027 ? PATTERN_2027 : PATTERN_2026;
    const idx = this.stepIndex % pattern.length;
    const noteFreq = scale[pattern[idx]];
    const now = ctx.currentTime + 0.03;

    if (!this.isMuted && ctx.state === "running") {
      const pan = Math.sin(this.stepIndex * 0.85) * 0.42;
      if (is2027) {
        this.playDanTranhPluck(ctx, bgm, noteFreq, now, 2.3, 0.14, pan);
        // Sparkling octave chime on every 4th beat
        if (idx % 4 === 0) {
          this.playDanTranhPluck(ctx, bgm, noteFreq * 1.5, now + 0.14, 1.8, 0.06, -pan);
        }
        if (idx % 8 === 0) {
          this.playWarmChordSwell(ctx, bgm, now);
        }
      } else {
        // Serene, spacious nocturnal Đàn Tranh pluck
        this.playDanTranhPluck(ctx, bgm, noteFreq, now, 3.1, 0.13, pan);
        if (idx % 4 === 0) {
          // Soft bass accompaniment pluck
          this.playDanTranhPluck(ctx, bgm, noteFreq * 0.5, now + 0.04, 3.6, 0.08, -pan * 0.5);
        }
      }
    }

    this.stepIndex += 1;
    const baseDelay = is2027 ? 620 : 1280;
    const phrasePause = idx === pattern.length - 1 ? (is2027 ? 420 : 950) : 0;
    const jitter = Math.round((Math.sin(this.stepIndex * 1.7) * 0.5 + 0.5) * 140);

    this.schedulerTimer = window.setTimeout(() => {
      this.scheduleNextBgmNote();
    }, baseDelay + phrasePause + jitter);
  }

  private startBgmLoop(): void {
    if (!this.isBrowser()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.bgmGain || !this.droneGain) return;

    const now = ctx.currentTime;
    const targetBgm = this.currentEra === "2027" ? BGM_2027_GAIN : BGM_2026_GAIN;
    this.bgmGain.gain.cancelScheduledValues(now);
    this.bgmGain.gain.setTargetAtTime(targetBgm, now, 0.45);

    this.droneGain.gain.cancelScheduledValues(now);
    this.droneGain.gain.setTargetAtTime(
      this.currentEra === "2027" ? 0.14 : 0.11,
      now,
      0.6
    );

    if (this.schedulerTimer === null) {
      this.scheduleNextBgmNote();
    }
  }

  public unlockAndStart(): void {
    if (!this.isBrowser()) return;

    this.hasUnlocked = true;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.resumeContextSafely(ctx);

    if (this.masterGain) {
      const now = ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(
        this.isMuted ? 0.0001 : MASTER_ACTIVE_GAIN,
        now,
        0.08
      );
    }

    this.playSfx("engine-start");
    this.startBgmLoop();
  }

  public playSfx(name: SfxName): void {
    if (!this.isBrowser() || this.isMuted) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    this.resumeContextSafely(ctx);

    const dest = this.sfxGain;
    const now = ctx.currentTime + 0.01;

    try {
      switch (name) {
        case "engine-start": {
          // Warm resonant temple/lantern welcome chime (layered golden bell partials)
          const notes = [293.66, 440.0, 587.33, 659.25];
          for (let i = 0; i < notes.length; i++) {
            const t = now + i * 0.095;
            this.playDanTranhPluck(ctx, dest, notes[i], t, 2.6, 0.18 - i * 0.02, (i - 1.5) * 0.18);
          }
          break;
        }

        case "phach-flip": {
          // Crisp wooden clapper (phách) click: bandpass noise burst + woody sine body
          if (this.noiseBuffer) {
            const noise = ctx.createBufferSource();
            noise.buffer = this.noiseBuffer;

            const bp = ctx.createBiquadFilter();
            bp.type = "bandpass";
            bp.frequency.value = 1750;
            bp.Q.value = 3.2;

            const nEnv = ctx.createGain();
            nEnv.gain.setValueAtTime(0.0001, now);
            nEnv.gain.linearRampToValueAtTime(0.28, now + 0.004);
            nEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

            noise.connect(bp);
            bp.connect(nEnv);
            nEnv.connect(dest);
            noise.start(now);
            noise.stop(now + 0.06);
          }

          const body = ctx.createOscillator();
          body.type = "sine";
          body.frequency.setValueAtTime(760, now);
          body.frequency.exponentialRampToValueAtTime(410, now + 0.055);

          const bEnv = ctx.createGain();
          bEnv.gain.setValueAtTime(0.0001, now);
          bEnv.gain.linearRampToValueAtTime(0.2, now + 0.003);
          bEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

          body.connect(bEnv);
          bEnv.connect(dest);
          body.start(now);
          body.stop(now + 0.075);
          break;
        }

        case "collect-ting": {
          // Sparkling ascending pentatonic chime when launching a Wish Lantern
          const notes = [440.0, 587.33, 659.25, 880.0];
          for (let i = 0; i < notes.length; i++) {
            const t = now + i * 0.07;
            const osc = ctx.createOscillator();
            osc.type = "sine";
            osc.frequency.setValueAtTime(notes[i], t);

            const env = ctx.createGain();
            env.gain.setValueAtTime(0.0001, t);
            env.gain.linearRampToValueAtTime(0.16, t + 0.01);
            env.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);

            osc.connect(env);
            this.connectWithPan(ctx, env, dest, (i - 1.5) * 0.22);
            osc.start(t);
            osc.stop(t + 1.4);
          }
          break;
        }

        case "cong-chieng": {
          // Deep resonant bronze gong (Cồng Chiêng: 92Hz fundamental + metallic partials, 3.5s bloom)
          const partials: Array<[number, number, number]> = [
            [92, 0.34, 3.6],
            [184, 0.2, 3.1],
            [248, 0.14, 2.7],
            [331, 0.1, 2.3],
            [462, 0.07, 1.9],
          ];
          for (let i = 0; i < partials.length; i++) {
            const [freq, amp, decay] = partials[i];
            const osc = ctx.createOscillator();
            osc.type = i === 0 ? "sine" : "triangle";
            osc.frequency.setValueAtTime(freq, now);
            osc.frequency.exponentialRampToValueAtTime(freq * 0.992, now + decay);

            const env = ctx.createGain();
            env.gain.setValueAtTime(0.0001, now);
            env.gain.linearRampToValueAtTime(amp, now + 0.035 + i * 0.015);
            env.gain.exponentialRampToValueAtTime(0.0001, now + decay);

            osc.connect(env);
            env.connect(dest);
            osc.start(now);
            osc.stop(now + decay + 0.05);
          }
          break;
        }

        case "firework-pop": {
          // Authentic distant firework thump + crackling filtered white-noise scatter
          const thump = ctx.createOscillator();
          thump.type = "sine";
          thump.frequency.setValueAtTime(125, now);
          thump.frequency.exponentialRampToValueAtTime(36, now + 0.22);

          const tEnv = ctx.createGain();
          tEnv.gain.setValueAtTime(0.0001, now);
          tEnv.gain.linearRampToValueAtTime(0.28, now + 0.008);
          tEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

          thump.connect(tEnv);
          tEnv.connect(dest);
          thump.start(now);
          thump.stop(now + 0.28);

          if (this.noiseBuffer) {
            // Main atmospheric burst whoosh
            const burst = ctx.createBufferSource();
            burst.buffer = this.noiseBuffer;

            const lp = ctx.createBiquadFilter();
            lp.type = "bandpass";
            lp.frequency.setValueAtTime(1100, now);
            lp.frequency.exponentialRampToValueAtTime(340, now + 0.55);
            lp.Q.value = 0.8;

            const bEnv = ctx.createGain();
            bEnv.gain.setValueAtTime(0.0001, now);
            bEnv.gain.linearRampToValueAtTime(0.22, now + 0.015);
            bEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);

            burst.connect(lp);
            lp.connect(bEnv);
            this.connectWithPan(ctx, bEnv, dest, (Math.random() - 0.5) * 0.7);
            burst.start(now);
            burst.stop(now + 0.65);

            // Subtle high-frequency glitter crackles
            for (let c = 0; c < 3; c++) {
              const ct = now + 0.12 + c * 0.11 + Math.random() * 0.05;
              const crackle = ctx.createBufferSource();
              crackle.buffer = this.noiseBuffer;

              const hp = ctx.createBiquadFilter();
              hp.type = "highpass";
              hp.frequency.value = 2600 + c * 400;

              const cEnv = ctx.createGain();
              cEnv.gain.setValueAtTime(0.0001, ct);
              cEnv.gain.linearRampToValueAtTime(0.075, ct + 0.006);
              cEnv.gain.exponentialRampToValueAtTime(0.0001, ct + 0.085);

              crackle.connect(hp);
              hp.connect(cEnv);
              this.connectWithPan(ctx, cEnv, dest, (Math.random() - 0.5) * 0.8);
              crackle.start(ct);
              crackle.stop(ct + 0.1);
            }
          }
          break;
        }
      }
    } catch {
      // Silent fallback if Web Audio node scheduling fails
    }
  }

  public crossfadeTo2027(): void {
    this.currentEra = "2027";
    if (!this.isBrowser() || !this.hasUnlocked) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.bgmGain || !this.droneGain) return;
    this.resumeContextSafely(ctx);

    const now = ctx.currentTime;
    this.bgmGain.gain.cancelScheduledValues(now);
    this.bgmGain.gain.setTargetAtTime(BGM_2027_GAIN, now, 0.45);

    this.droneGain.gain.cancelScheduledValues(now);
    this.droneGain.gain.setTargetAtTime(0.14, now, 0.45);

    // Gently shift drone harmonic brighter for 2027 celebration
    if (this.droneOsc1 && this.droneOsc2) {
      this.droneOsc1.frequency.setTargetAtTime(73.42, now, 0.5);
      this.droneOsc2.frequency.setTargetAtTime(146.83, now, 0.5); // D3 octave glow
    }

    if (this.schedulerTimer === null) {
      this.scheduleNextBgmNote();
    }
  }

  public revertTo2026(): void {
    this.currentEra = "2026";
    if (!this.isBrowser() || !this.hasUnlocked) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.bgmGain || !this.droneGain) return;
    this.resumeContextSafely(ctx);

    const now = ctx.currentTime;
    this.bgmGain.gain.cancelScheduledValues(now);
    this.bgmGain.gain.setTargetAtTime(BGM_2026_GAIN, now, 0.45);

    this.droneGain.gain.cancelScheduledValues(now);
    this.droneGain.gain.setTargetAtTime(0.11, now, 0.45);

    if (this.droneOsc1 && this.droneOsc2) {
      this.droneOsc1.frequency.setTargetAtTime(73.42, now, 0.5);
      this.droneOsc2.frequency.setTargetAtTime(110.0, now, 0.5);
    }

    if (this.schedulerTimer === null) {
      this.scheduleNextBgmNote();
    }
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;

    if (this.isBrowser() && this.ctx && this.masterGain) {
      try {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(
          this.isMuted ? 0.0001 : MASTER_ACTIVE_GAIN,
          now,
          0.06
        );
      } catch {
        // Silent fallback
      }
    }

    for (const listener of this.listeners) {
      try {
        listener(this.isMuted);
      } catch {
        // Isolate subscriber errors
      }
    }

    return this.isMuted;
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  public subscribe(listener: (muted: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const audioManager = new AudioManager();
