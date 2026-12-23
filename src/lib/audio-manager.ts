import { Howl, Howler } from "howler";

export type SfxName =
  | "engine-start"
  | "phach-flip"
  | "collect-ting"
  | "cong-chieng"
  | "firework-pop";

type BgmName = "bgm-2026" | "bgm-2027";
type AudioSlot = BgmName | SfxName;

const AUDIO_SRC: Record<AudioSlot, string> = {
  "bgm-2026": "/audio/bgm-2026.mp3",
  "bgm-2027": "/audio/bgm-2027.mp3",
  "engine-start": "/audio/engine-start.mp3",
  "phach-flip": "/audio/phach-flip.mp3",
  "collect-ting": "/audio/collect-ting.mp3",
  "cong-chieng": "/audio/cong-chieng.mp3",
  "firework-pop": "/audio/firework-pop.mp3",
};

const SFX_VOLUME: Record<SfxName, number> = {
  "engine-start": 0.55,
  "phach-flip": 0.45,
  "collect-ting": 0.55,
  "cong-chieng": 0.65,
  "firework-pop": 0.45,
};

const BGM_2026_VOLUME = 0.34;
const BGM_2027_VOLUME = 0.42;

class AudioManager {
  private howls = new Map<AudioSlot, Howl>();
  private failedSlots = new Set<AudioSlot>();
  private listeners = new Set<(muted: boolean) => void>();
  private isMuted = false;
  private hasUnlocked = false;
  private currentEra: "2026" | "2027" = "2026";

  private isBrowser(): boolean {
    return typeof window !== "undefined";
  }

  private getOrCreateHowl(slot: AudioSlot): Howl | null {
    if (!this.isBrowser()) return null;
    if (this.failedSlots.has(slot)) return null;

    const existing = this.howls.get(slot);
    if (existing) return existing;

    const isBgm = slot === "bgm-2026" || slot === "bgm-2027";

    try {
      const howl = new Howl({
        src: [AUDIO_SRC[slot]],
        loop: isBgm,
        preload: true,
        volume: isBgm ? 0 : SFX_VOLUME[slot as SfxName],
        onloaderror: () => {
          this.failedSlots.add(slot);
          this.howls.delete(slot);
        },
        onplayerror: () => {
          // Graceful silent fallback when autoplay is blocked or audio fails
          if (this.failedSlots.has(slot)) return;
          try {
            howl.once("unlock", () => {
              if (!this.isMuted && !this.failedSlots.has(slot)) {
                try {
                  if (isBgm && ((slot === "bgm-2026" && this.currentEra === "2026") || (slot === "bgm-2027" && this.currentEra === "2027"))) {
                    howl.play();
                  }
                } catch {
                  this.failedSlots.add(slot);
                }
              }
            });
          } catch {
            this.failedSlots.add(slot);
          }
        },
      });

      this.howls.set(slot, howl);
      return howl;
    } catch {
      this.failedSlots.add(slot);
      return null;
    }
  }

  private resumeContextSafely(): void {
    if (!this.isBrowser()) return;
    try {
      if (Howler.ctx && Howler.ctx.state === "suspended") {
        void Howler.ctx.resume().catch(() => {
          // Silent fallback if AudioContext cannot resume
        });
      }
    } catch {
      // Ignore AudioContext errors in restricted environments
    }
  }

  public unlockAndStart(): void {
    if (!this.isBrowser()) return;

    this.hasUnlocked = true;
    this.resumeContextSafely();

    try {
      Howler.mute(this.isMuted);
    } catch {
      // Silent fallback
    }

    this.playSfx("engine-start");

    const targetBgm: BgmName =
      this.currentEra === "2027" ? "bgm-2027" : "bgm-2026";
    const targetVol =
      this.currentEra === "2027" ? BGM_2027_VOLUME : BGM_2026_VOLUME;

    const bgm = this.getOrCreateHowl(targetBgm);
    if (!bgm || this.failedSlots.has(targetBgm)) return;

    try {
      if (!bgm.playing()) {
        bgm.volume(0);
        bgm.play();
        bgm.fade(0, targetVol, 1200);
      }
    } catch {
      this.failedSlots.add(targetBgm);
    }
  }

  public playSfx(name: SfxName): void {
    if (!this.isBrowser() || this.isMuted) return;
    if (this.failedSlots.has(name)) return;

    this.resumeContextSafely();
    const sfx = this.getOrCreateHowl(name);
    if (!sfx) return;

    try {
      sfx.volume(SFX_VOLUME[name]);
      sfx.play();
    } catch {
      this.failedSlots.add(name);
    }
  }

  public crossfadeTo2027(): void {
    this.currentEra = "2027";
    if (!this.isBrowser()) return;

    const bgm2026 = this.howls.get("bgm-2026");
    if (bgm2026 && !this.failedSlots.has("bgm-2026")) {
      try {
        if (bgm2026.playing()) {
          const currentVol = bgm2026.volume();
          bgm2026.fade(currentVol, 0, 1100);
          window.setTimeout(() => {
            try {
              if (this.currentEra === "2027" && bgm2026.playing()) {
                bgm2026.pause();
              }
            } catch {
              // Silent fallback
            }
          }, 1150);
        }
      } catch {
        // Silent fallback
      }
    }

    if (!this.hasUnlocked) return;

    const bgm2027 = this.getOrCreateHowl("bgm-2027");
    if (!bgm2027 || this.failedSlots.has("bgm-2027")) return;

    try {
      if (!bgm2027.playing()) {
        bgm2027.volume(0);
        bgm2027.play();
      }
      bgm2027.fade(bgm2027.volume(), BGM_2027_VOLUME, 1400);
    } catch {
      this.failedSlots.add("bgm-2027");
    }
  }

  public revertTo2026(): void {
    this.currentEra = "2026";
    if (!this.isBrowser()) return;

    const bgm2027 = this.howls.get("bgm-2027");
    if (bgm2027 && !this.failedSlots.has("bgm-2027")) {
      try {
        if (bgm2027.playing()) {
          const currentVol = bgm2027.volume();
          bgm2027.fade(currentVol, 0, 900);
          window.setTimeout(() => {
            try {
              if (this.currentEra === "2026" && bgm2027.playing()) {
                bgm2027.pause();
              }
            } catch {
              // Silent fallback
            }
          }, 950);
        }
      } catch {
        // Silent fallback
      }
    }

    if (!this.hasUnlocked) return;

    const bgm2026 = this.getOrCreateHowl("bgm-2026");
    if (!bgm2026 || this.failedSlots.has("bgm-2026")) return;

    try {
      if (!bgm2026.playing()) {
        bgm2026.volume(0);
        bgm2026.play();
      }
      bgm2026.fade(bgm2026.volume(), BGM_2026_VOLUME, 1000);
    } catch {
      this.failedSlots.add("bgm-2026");
    }
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;

    if (this.isBrowser()) {
      try {
        Howler.mute(this.isMuted);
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
