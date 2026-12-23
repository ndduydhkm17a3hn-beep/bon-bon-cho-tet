"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Fireworks } from "fireworks-js";
import confetti from "canvas-confetti";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  Check,
  Lock,
  Plus,
  Share2,
  Sparkles,
  Wand2,
} from "lucide-react";
import type { CardFrame, RecapData } from "@/types/recap";
import {
  ROAD_COLLECTIBLES,
  type CollectibleId,
} from "@/data/cultural-collectibles";
import { audioManager } from "@/lib/audio-manager";
import { cn } from "@/lib/utils";

export interface FireworksFinaleProps {
  data: RecapData;
  slug: string;
  isTestMode: boolean;
  collectedIds: CollectibleId[];
  manifestText: string;
  onExitTestMode: () => void;
  onOpenLuckyDraw: () => void;
}

interface FrameOption {
  id: CardFrame;
  label: string;
  swatchBg: string;
  swatchBorder: string;
}

const FRAME_OPTIONS: readonly FrameOption[] = [
  {
    id: "nang-som",
    label: "Nắng Sớm",
    swatchBg: "#FFF4DA",
    swatchBorder: "#E63946",
  },
  {
    id: "son-mai",
    label: "Sơn Mài",
    swatchBg: "#5C0C12",
    swatchBorder: "#FFD166",
  },
  {
    id: "gom-men-lam",
    label: "Gốm Men Lam",
    swatchBg: "#F9FAFB",
    swatchBorder: "#1D4E89",
  },
  {
    id: "tho-cam",
    label: "Thổ Cẩm",
    swatchBg: "#C1121F",
    swatchBorder: "#1B998B",
  },
] as const;

const FINALE_CONFETTI_COLORS = [
  "#FF4D5A",
  "#FFD166",
  "#FF8C42",
  "#2EC4B6",
  "#FFFBF0",
];

export function FireworksFinale({
  data,
  slug,
  isTestMode,
  collectedIds,
  manifestText,
  onExitTestMode,
  onOpenLuckyDraw,
}: FireworksFinaleProps) {
  const prefersReducedMotion = useReducedMotion();
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const [activeFrame, setActiveFrame] = useState<CardFrame>(data.cardFrame);
  const [showLaunchedManifest, setShowLaunchedManifest] = useState(
    () => manifestText.trim().length > 0
  );
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [lockedHintPulse, setLockedHintPulse] = useState(false);

  const shareTimerRef = useRef<number | null>(null);
  const lockedPulseTimerRef = useRef<number | null>(null);

  // Sync activeFrame when owner's default frame updates (e.g. live preview)
  useEffect(() => {
    setActiveFrame(data.cardFrame);
  }, [data.cardFrame]);

  const collectedRoadCount = ROAD_COLLECTIBLES.filter((item) =>
    collectedIds.includes(item.id)
  ).length;
  const allFramesUnlocked = collectedRoadCount === ROAD_COLLECTIBLES.length;

  // Fireworks-js lifecycle — strict cleanup with fw.stop(true)
  useEffect(() => {
    const el = canvasHostRef.current;
    if (!el) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reducedMotion) return;

    const isMobile = window.innerWidth < 768;

    const fw = new Fireworks(el, {
      autoresize: true,
      opacity: 0.55,
      acceleration: 1.03,
      friction: 0.97,
      gravity: 1.45,
      particles: isMobile ? 42 : 76,
      traceLength: 3,
      traceSpeed: 9,
      explosion: isMobile ? 4 : 6,
      intensity: isMobile ? 16 : 30,
      flickering: 42,
      lineStyle: "round",
      hue: { min: 0, max: 360 },
      delay: { min: isMobile ? 36 : 22, max: isMobile ? 68 : 48 },
      rocketsPoint: { min: 18, max: 82 },
      lineWidth: {
        explosion: { min: 1, max: 3 },
        trace: { min: 1, max: 2 },
      },
      brightness: { min: 55, max: 88 },
      decay: { min: 0.015, max: 0.03 },
      mouse: { click: false, move: false, max: 1 },
    });

    fw.start();

    return () => {
      fw.stop(true);
    };
  }, []);

  // On mount: gong SFX, 2027 music crossfade, 3 celebratory confetti bursts, manifest float timer
  useEffect(() => {
    audioManager.playSfx("cong-chieng");
    audioManager.crossfadeTo2027();

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const timers: number[] = [];

    if (!reducedMotion) {
      confetti({
        particleCount: 70,
        spread: 80,
        origin: { x: 0.5, y: 0.38 },
        colors: FINALE_CONFETTI_COLORS,
        disableForReducedMotion: true,
      });

      timers.push(
        window.setTimeout(() => {
          confetti({
            particleCount: 50,
            angle: 60,
            spread: 60,
            origin: { x: 0.12, y: 0.65 },
            colors: FINALE_CONFETTI_COLORS,
            disableForReducedMotion: true,
          });
        }, 380)
      );

      timers.push(
        window.setTimeout(() => {
          confetti({
            particleCount: 50,
            angle: 120,
            spread: 60,
            origin: { x: 0.88, y: 0.65 },
            colors: FINALE_CONFETTI_COLORS,
            disableForReducedMotion: true,
          });
        }, 760)
      );
    }

    if (manifestText.trim().length > 0) {
      timers.push(
        window.setTimeout(() => {
          setShowLaunchedManifest(false);
        }, 4200)
      );
    }

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [manifestText]);

  // Cleanup ephemeral UI timers on unmount
  useEffect(() => {
    return () => {
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
      if (lockedPulseTimerRef.current !== null) {
        window.clearTimeout(lockedPulseTimerRef.current);
      }
    };
  }, []);

  const showShareToast = (message: string) => {
    setShareToast(message);
    if (shareTimerRef.current !== null) {
      window.clearTimeout(shareTimerRef.current);
    }
    shareTimerRef.current = window.setTimeout(() => {
      setShareToast(null);
    }, 3200);
  };

  const handleSkyClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest("[data-finale-interactive], button, a, input")) {
      return;
    }

    audioManager.playSfx("firework-pop");

    if (typeof window !== "undefined") {
      const x = Math.min(0.95, Math.max(0.05, e.clientX / window.innerWidth));
      const y = Math.min(0.95, Math.max(0.05, e.clientY / window.innerHeight));
      confetti({
        particleCount: 28,
        spread: 65,
        startVelocity: 26,
        origin: { x, y },
        colors: FINALE_CONFETTI_COLORS,
        disableForReducedMotion: true,
      });
    }
  };

  const handleSelectFrame = (frameId: CardFrame) => {
    const unlocked = allFramesUnlocked || frameId === data.cardFrame;
    if (!unlocked) {
      setLockedHintPulse(true);
      if (lockedPulseTimerRef.current !== null) {
        window.clearTimeout(lockedPulseTimerRef.current);
      }
      lockedPulseTimerRef.current = window.setTimeout(() => {
        setLockedHintPulse(false);
      }, 900);
      return;
    }

    if (frameId !== activeFrame) {
      setActiveFrame(frameId);
      audioManager.playSfx("phach-flip");
    }
  };

  const handleShare = async () => {
    const shareUrl =
      typeof window !== "undefined"
        ? slug === "home"
          ? window.location.origin
          : `${window.location.origin}/r/${slug}`
        : "/";
    const shareTitle = `Chúc Mừng Năm Mới Đinh Mùi 2027 — Thiệp từ ${data.ownerName}`;
    const shareText = `Cùng ngắm pháo hoa Giao thừa Đinh Mùi 2027 và mở thiệp chúc Tết từ ${data.ownerName} nhé!`;

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        showShareToast("Đã mở hộp thoại chia sẻ thiệp Tết!");
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
      }
    }

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        showShareToast("Đã sao chép link thiệp chúc Tết!");
        return;
      } catch {
        // fall through to manual notice
      }
    }

    showShareToast(`Link thiệp: ${shareUrl}`);
  };

  const isDarkFrame = activeFrame === "son-mai";
  const isCeramicFrame = activeFrame === "gom-men-lam";
  const wishIsSealed = data.lockWishUntilNYE && isTestMode;
  const trimmedManifest = manifestText.trim();

  return (
    <div
      onClick={handleSkyClick}
      className="relative min-h-screen w-full overflow-x-hidden flex flex-col items-center justify-between px-4 py-6 sm:py-10 cursor-crosshair"
    >
      {/* Fullscreen Fireworks Canvas Host */}
      <div
        ref={canvasHostRef}
        className="fixed inset-0 pointer-events-none z-10"
        aria-hidden="true"
      />

      {/* Launched Manifest Sky Floating Lantern Animation */}
      <AnimatePresence>
        {showLaunchedManifest && trimmedManifest.length > 0 && (
          <motion.div
            key="launched-manifest"
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 120, scale: 0.85 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : {
                    opacity: [0, 1, 1, 0],
                    y: [120, 0, -180, -320],
                    scale: [0.85, 1.04, 1, 0.92],
                  }
            }
            exit={{ opacity: 0 }}
            transition={{ duration: 3.9, ease: "easeOut" }}
            className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30 pointer-events-none max-w-sm w-[90vw]"
          >
            <div className="rounded-full border-2 border-[#FFD166] bg-[#2B1657]/92 px-5 py-3 text-center text-sm sm:text-base font-semibold text-[#FFFBF0] shadow-[0_0_28px_rgba(255,209,102,0.55)] backdrop-blur-md">
              <span className="mr-1.5" aria-hidden="true">
                🏮
              </span>
              <span>{trimmedManifest}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Floating Test Mode Banner */}
      <div className="relative z-30 w-full max-w-2xl flex justify-center min-h-[44px]">
        {isTestMode && (
          <motion.div
            data-finale-interactive="true"
            initial={prefersReducedMotion ? false : { y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 320, damping: 24 }}
            className="inline-flex flex-wrap items-center justify-center gap-3 rounded-full border-2 border-[#FFD166] bg-[#1A1446]/92 px-4 py-2 text-xs sm:text-sm font-semibold text-[#FFFBF0] shadow-festive-gold backdrop-blur-md cursor-default"
          >
            <span className="inline-flex items-center gap-1.5 text-[#FFD166] font-bold">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Đang xem trước Giao thừa</span>
            </span>
            <button
              type="button"
              onClick={onExitTestMode}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#FFD166] bg-[#FFD166] px-3 py-1 text-xs font-extrabold text-[#1A1446] hover:bg-[#ffe18c] transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Quay lại giờ thực tế</span>
            </button>
          </motion.div>
        )}
      </div>

      {/* Center Greeting Card + Frame Switcher + Action Buttons */}
      <main className="relative z-20 my-6 w-full max-w-2xl flex flex-col items-center gap-6">
        {/* Festive Year Headline */}
        <motion.div
          initial={prefersReducedMotion ? false : { y: 18, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.5 }}
          className="text-center space-y-1 pointer-events-none select-none"
        >
          <p className="font-mono text-xs sm:text-sm font-bold uppercase tracking-[0.22em] text-[#FFD166]">
            Chúc Mừng Năm Mới • 00:00 Mùng 1 Tết
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[#FFFBF0] drop-shadow-[0_4px_18px_rgba(0,0,0,0.45)]">
            Xuân Đinh Mùi 2027
          </h1>
        </motion.div>

        {/* The Greeting Card */}
        <motion.article
          data-finale-interactive="true"
          initial={prefersReducedMotion ? false : { scale: 0.92, opacity: 0, y: 24 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 280, damping: 24, delay: 0.1 }}
          className={cn(
            `frame-${activeFrame}`,
            "w-full rounded-3xl p-6 sm:p-10 text-center cursor-default transition-all duration-300"
          )}
        >
          {/* Top Card Row: Greeting subtitle + Square Seal Stamp */}
          <div className="flex items-start justify-between gap-3">
            <span
              className={cn(
                "text-[11px] sm:text-xs font-mono font-bold uppercase tracking-widest",
                isDarkFrame
                  ? "text-[#FFD166]"
                  : isCeramicFrame
                    ? "text-[#1D4E89]"
                    : "text-[#E63946]"
              )}
            >
              Thiệp Khai Xuân
            </span>

            {/* Red Square Seal Stamp */}
            <div
              className={cn(
                "inline-flex flex-col items-center justify-center rounded-md border-2 px-2.5 py-1.5 font-mono text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider leading-tight -rotate-3 select-none",
                isDarkFrame
                  ? "border-[#FFD166] bg-[#C1121F] text-[#FFD166]"
                  : "border-[#C1121F] bg-[#C1121F]/10 text-[#C1121F]"
              )}
            >
              <span>Đinh Mùi</span>
              <span>2027</span>
            </div>
          </div>

          {/* Large Calligraphy Word */}
          <div className="my-4 sm:my-6 flex flex-col items-center">
            <div
              className={cn(
                "relative flex h-28 w-28 sm:h-36 sm:w-36 items-center justify-center rounded-full border-2 border-dashed",
                isDarkFrame
                  ? "border-[#FFD166]/65 bg-[#FFD166]/10"
                  : isCeramicFrame
                    ? "border-[#1D4E89]/45 bg-[#1D4E89]/5"
                    : "border-[#E63946]/50 bg-[#FFB703]/15"
              )}
            >
              <span
                className={cn(
                  "font-calligraphy text-6xl sm:text-7xl font-bold leading-none select-none",
                  isDarkFrame
                    ? "text-[#FFD166]"
                    : isCeramicFrame
                      ? "text-[#1D4E89]"
                      : "text-[#E63946]"
                )}
              >
                {data.calligraphyWord}
              </span>
            </div>
          </div>

          {/* Owner Wish OR Sealed Notice */}
          {wishIsSealed ? (
            <div
              className={cn(
                "mx-auto max-w-md rounded-2xl border-2 border-dashed p-5 space-y-2",
                isDarkFrame
                  ? "border-[#FFD166]/60 bg-black/25 text-[#FFF6DC]"
                  : "border-[#E63946]/50 bg-white/70 text-[#231F20]"
              )}
            >
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#E63946] text-[#FFFBF0]">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="font-display text-base sm:text-lg font-extrabold">
                Lời chúc thật sẽ tự mở khóa đúng 00:00 Giao thừa 06/02/2027!
              </p>
              <p
                className={cn(
                  "text-xs sm:text-sm leading-relaxed",
                  isDarkFrame ? "text-[#F3D9A4]" : "text-[#5C534E]"
                )}
              >
                Bạn vẫn có thể đổi chất liệu khung thiệp, bắn thêm pháo hoa và
                rút quẻ Bói Kiều Đinh Mùi 2027 ngay bây giờ nhé.
              </p>
            </div>
          ) : (
            <div className="mx-auto max-w-lg space-y-4">
              <p className="whitespace-pre-line text-base sm:text-lg font-medium leading-relaxed">
                {data.newYearWish}
              </p>
              <p
                className={cn(
                  "font-display text-sm sm:text-base font-bold",
                  isDarkFrame
                    ? "text-[#FFD166]"
                    : isCeramicFrame
                      ? "text-[#1D4E89]"
                      : "text-[#E63946]"
                )}
              >
                — Thân gửi từ {data.ownerName} —
              </p>
            </div>
          )}

          {/* Optional Launched Manifest Badge */}
          {trimmedManifest.length > 0 && (
            <div className="mt-5 flex justify-center">
              <div
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs sm:text-sm font-semibold max-w-full",
                  isDarkFrame
                    ? "border-[#FFD166]/60 bg-[#FFD166]/15 text-[#FFD166]"
                    : isCeramicFrame
                      ? "border-[#1D4E89]/40 bg-[#1D4E89]/10 text-[#16325B]"
                      : "border-[#E63946]/40 bg-[#FFB703]/20 text-[#231F20]"
                )}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Ước nguyện 2027: “{trimmedManifest}”
                </span>
              </div>
            </div>
          )}
        </motion.article>

        {/* 4-Material Frame Switcher Bar */}
        <div
          data-finale-interactive="true"
          className="w-full rounded-3xl border border-[#FFD166]/40 bg-[#1A1446]/82 p-4 backdrop-blur-md text-center cursor-default"
        >
          <div className="flex flex-wrap items-center justify-center gap-2">
            {FRAME_OPTIONS.map((frame) => {
              const unlocked = allFramesUnlocked || frame.id === data.cardFrame;
              const isSelected = activeFrame === frame.id;
              return (
                <button
                  key={frame.id}
                  type="button"
                  onClick={() => handleSelectFrame(frame.id)}
                  aria-pressed={isSelected}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border-2 px-3.5 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer",
                    isSelected
                      ? "border-[#FFD166] bg-[#FFD166] text-[#1A1446] shadow-[0_0_16px_rgba(255,209,102,0.45)]"
                      : unlocked
                        ? "border-[#FFFBF0]/30 bg-white/10 text-[#FFFBF0] hover:border-[#FFD166] hover:bg-white/15"
                        : "border-white/15 bg-white/5 text-[#E2D9F3]/60 hover:border-white/30"
                  )}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full border-2 shrink-0"
                    style={{
                      backgroundColor: frame.swatchBg,
                      borderColor: frame.swatchBorder,
                    }}
                    aria-hidden="true"
                  />
                  <span>{frame.label}</span>
                  {!unlocked && (
                    <Lock className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          <p
            className={cn(
              "mt-2.5 text-xs font-medium transition-colors",
              allFramesUnlocked
                ? "text-[#FFD166]"
                : lockedHintPulse
                  ? "text-[#FF4D5A] font-bold"
                  : "text-[#E2D9F3]/85"
            )}
          >
            {allFramesUnlocked
              ? "✨ Đã mở khóa trọn bộ 4 chất liệu thiệp dân gian!"
              : `Nhặt đủ 4/4 món vào Cốp xe để mở thêm khung (${collectedRoadCount}/4)`}
          </p>
        </div>

        {/* Action Buttons */}
        <div
          data-finale-interactive="true"
          className="w-full grid grid-cols-1 sm:grid-cols-3 gap-3 cursor-default"
        >
          <motion.button
            type="button"
            onClick={onOpenLuckyDraw}
            whileHover={prefersReducedMotion ? undefined : { y: -2 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
            transition={{ type: "spring", stiffness: 340, damping: 22 }}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[#FFD166] bg-[#FFD166] px-4 py-3.5 text-sm font-extrabold text-[#1A1446] shadow-[0_6px_22px_rgba(255,209,102,0.35)] hover:bg-[#ffe18c] transition-colors cursor-pointer"
          >
            <Wand2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Bói Kiều Đinh Mùi 2027</span>
          </motion.button>

          <motion.button
            type="button"
            onClick={handleShare}
            whileHover={prefersReducedMotion ? undefined : { y: -2 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
            transition={{ type: "spring", stiffness: 340, damping: 22 }}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[#FFD166]/80 bg-[#2B1657]/90 px-4 py-3.5 text-sm font-bold text-[#FFFBF0] hover:bg-[#3B185F] transition-colors cursor-pointer"
          >
            <Share2 className="h-4 w-4 shrink-0 text-[#FFD166]" aria-hidden="true" />
            <span>Chia sẻ / Gửi thiệp</span>
          </motion.button>

          <Link
            href="/create"
            className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[#FFD166] bg-[#FF4D5A] px-4 py-3.5 text-sm font-extrabold text-[#FFFBF0] shadow-[0_6px_22px_rgba(255,77,90,0.35)] hover:bg-[#e83c49] transition-colors text-center"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Tạo bản Recap của riêng bạn</span>
          </Link>
        </div>
      </main>

      {/* Bottom Sky Tap Hint */}
      <footer className="relative z-20 pb-2 text-center pointer-events-none select-none">
        <p className="text-xs text-[#E2D9F3]/75">
          Chạm vào khoảng trống bầu trời đêm để bắn thêm pháo hoa ✨
        </p>
      </footer>

      {/* Share Copy Toast */}
      <AnimatePresence>
        {shareToast && (
          <motion.div
            key="share-toast"
            data-finale-interactive="true"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            role="status"
            aria-live="polite"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-2 rounded-full border-2 border-[#FFD166] bg-[#1A1446]/95 px-5 py-2.5 text-xs sm:text-sm font-bold text-[#FFFBF0] shadow-festive-gold backdrop-blur-md"
          >
            <Check className="h-4 w-4 text-[#2EC4B6]" aria-hidden="true" />
            <span>{shareToast}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
