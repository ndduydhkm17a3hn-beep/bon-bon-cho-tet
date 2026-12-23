"use client";

import { useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { RotateCcw, Sparkles, Star, X } from "lucide-react";
import {
  GRAND_FORTUNES,
  REGULAR_FORTUNES,
  type LuckyFortune,
} from "@/data/lucky-fortunes";
import { audioManager } from "@/lib/audio-manager";
import { FoldingFanReveal } from "@/components/recap/DongHoStickers";
import { cn } from "@/lib/utils";

export interface LuckyDrawModalProps {
  open: boolean;
  onClose: () => void;
  enableTrend2026: boolean;
  hasHiddenEgg: boolean;
}

type DrawMode = "idle" | "shaking" | "regular" | "grand";

function pickRandomFortune(
  pool: readonly LuckyFortune[],
  previousId?: string | null
): LuckyFortune {
  if (pool.length <= 1) return pool[0];
  const filtered = previousId
    ? pool.filter((item) => item.id !== previousId)
    : pool;
  const source = filtered.length > 0 ? filtered : pool;
  const idx = Math.floor(Math.random() * source.length);
  return source[idx] ?? pool[0];
}

function BambooFortuneTube({ shaking }: { shaking: boolean }) {
  return (
    <svg
      viewBox="0 0 180 210"
      className="h-44 w-36 sm:h-48 sm:w-40 drop-shadow-[0_14px_24px_rgba(120,10,20,0.28)]"
      aria-hidden="true"
    >
      {/* Fortune sticks */}
      <g>
        <rect
          x="58"
          y={shaking ? "12" : "22"}
          width="10"
          height="78"
          rx="4"
          transform="rotate(-12 63 60)"
          fill="#FFE8A3"
          stroke="#5C3A21"
          strokeWidth="2"
        />
        <rect
          x="58"
          y={shaking ? "12" : "22"}
          width="10"
          height="16"
          rx="3"
          transform="rotate(-12 63 60)"
          fill="#E63946"
        />

        <rect
          x="76"
          y={shaking ? "8" : "18"}
          width="10"
          height="84"
          rx="4"
          transform="rotate(-4 81 60)"
          fill="#FFF3C4"
          stroke="#5C3A21"
          strokeWidth="2"
        />
        <rect
          x="76"
          y={shaking ? "8" : "18"}
          width="10"
          height="16"
          rx="3"
          transform="rotate(-4 81 60)"
          fill="#E63946"
        />

        <rect
          x="93"
          y={shaking ? "14" : "24"}
          width="10"
          height="80"
          rx="4"
          transform="rotate(5 98 62)"
          fill="#FFE8A3"
          stroke="#5C3A21"
          strokeWidth="2"
        />
        <rect
          x="93"
          y={shaking ? "14" : "24"}
          width="10"
          height="16"
          rx="3"
          transform="rotate(5 98 62)"
          fill="#E63946"
        />

        <rect
          x="110"
          y={shaking ? "18" : "28"}
          width="10"
          height="74"
          rx="4"
          transform="rotate(14 115 65)"
          fill="#FFF3C4"
          stroke="#5C3A21"
          strokeWidth="2"
        />
        <rect
          x="110"
          y={shaking ? "18" : "28"}
          width="10"
          height="16"
          rx="3"
          transform="rotate(14 115 65)"
          fill="#E63946"
        />
      </g>

      <defs>
        <linearGradient id="lacquer-tube" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#8A0E17" />
          <stop offset="35%" stopColor="#D62839" />
          <stop offset="70%" stopColor="#B51722" />
          <stop offset="100%" stopColor="#6E0A12" />
        </linearGradient>
      </defs>

      {/* Lacquered cylinder */}
      <path
        d="M44 82 C44 74 136 74 136 82 L130 186 C130 196 50 196 50 186 Z"
        fill="url(#lacquer-tube)"
        stroke="#4A090E"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <ellipse
        cx="90"
        cy="82"
        rx="46"
        ry="11"
        fill="#5C0C12"
        stroke="#FFD166"
        strokeWidth="2"
      />
      <path
        d="M46 104 Q90 114 134 104"
        fill="none"
        stroke="#FFD166"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M49 166 Q90 176 131 166"
        fill="none"
        stroke="#FFD166"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <polygon
        points="90,115 112,137 90,159 68,137"
        fill="#FFD166"
        stroke="#7A1118"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <text
        x="90"
        y="143"
        textAnchor="middle"
        fill="#4A090E"
        fontSize="15"
        fontWeight="800"
      >
        XĂM
      </text>
    </svg>
  );
}

export function LuckyDrawModal({
  open,
  onClose,
  enableTrend2026,
  hasHiddenEgg,
}: LuckyDrawModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [mode, setMode] = useState<DrawMode>("idle");
  const [fortune, setFortune] = useState<LuckyFortune | null>(null);
  const [isFanOpen, setIsFanOpen] = useState(false);

  const shakeTimerRef = useRef<number | null>(null);
  const fanTimerRef = useRef<number | null>(null);

  const clearTimers = () => {
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    if (fanTimerRef.current !== null) {
      window.clearTimeout(fanTimerRef.current);
      fanTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) {
      clearTimers();
      setMode("idle");
      setFortune(null);
      setIsFanOpen(false);
    }
    return () => {
      clearTimers();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const handleShakeRegular = () => {
    if (mode === "shaking") return;
    clearTimers();
    setIsFanOpen(false);
    setMode("shaking");
    audioManager.playSfx("phach-flip");

    const delay = prefersReducedMotion ? 220 : 900;
    shakeTimerRef.current = window.setTimeout(() => {
      const next = pickRandomFortune(REGULAR_FORTUNES, fortune?.id);
      setFortune(next);
      setMode("regular");
      audioManager.playSfx("collect-ting");

      confetti({
        particleCount: 36,
        spread: 65,
        origin: { x: 0.5, y: 0.5 },
        colors: ["#E63946", "#FFB703", "#FF6B2B", "#FFFBF0"],
        disableForReducedMotion: true,
      });
    }, delay);
  };

  const handleDrawGrandFortune = () => {
    clearTimers();
    setIsFanOpen(false);
    const next = pickRandomFortune(GRAND_FORTUNES, fortune?.id);
    setFortune(next);
    setMode("grand");
    audioManager.playSfx("cong-chieng");

    fanTimerRef.current = window.setTimeout(() => {
      setIsFanOpen(true);
      confetti({
        particleCount: 65,
        spread: 85,
        origin: { x: 0.5, y: 0.45 },
        colors: ["#FFD166", "#FF4D5A", "#FFFBF0", "#FF8C42"],
        disableForReducedMotion: true,
      });
    }, 90);
  };

  const meaningText = fortune
    ? enableTrend2026
      ? fortune.meaningTrend
      : fortune.meaningClassic
    : "";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="lucky-draw-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Bói Kiều Đinh Mùi 2027"
          className="pointer-events-auto fixed inset-0 z-[75] flex items-center justify-center bg-[#0F0B2C]/78 p-4 backdrop-blur-xl overflow-y-auto"
        >
          <motion.div
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { scale: 0.94, opacity: 0, y: 18 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { scale: 1, opacity: 1, y: 0 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { scale: 0.95, opacity: 0, y: 12 }
            }
            transition={{ type: "spring", stiffness: 300, damping: 24 }}
            className="relative my-auto w-full max-w-lg rounded-[30px] border border-[#FFD166]/45 bg-[#FFFBF0]/95 p-5 sm:p-7 text-[#231F20] shadow-[0_28px_72px_rgba(5,3,20,0.55)] backdrop-blur-2xl max-h-[92vh] overflow-y-auto"
          >
            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng hộp thoại Bói Kiều"
              className="absolute top-4 right-4 inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#231F20]/12 bg-white/80 text-[#5C534E] hover:bg-[#E63946] hover:text-white transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            {/* Header */}
            <div className="pr-10">
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#231F20]">
                Bói Kiều Đinh Mùi 2027
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#5C534E]">
                Lắc nhẹ ống xăm tre để nhận đôi câu Kiều và ca dao mở vận may cho
                năm mới.
              </p>
            </div>

            {/* Body */}
            <div className="mt-6 flex flex-col items-center text-center">
              {(mode === "idle" || mode === "shaking") && (
                <div className="flex flex-col items-center gap-5 py-2">
                  <motion.button
                    type="button"
                    onClick={handleShakeRegular}
                    disabled={mode === "shaking"}
                    aria-label="Lắc ống xăm tre"
                    animate={
                      mode === "shaking" && !prefersReducedMotion
                        ? {
                            rotate: [0, -14, 14, -12, 12, -7, 7, 0],
                            y: [0, -8, 3, -10, 2, -6, 0],
                          }
                        : { rotate: 0, y: 0 }
                    }
                    transition={{
                      duration: 0.85,
                      ease: "easeInOut",
                    }}
                    className="cursor-pointer focus:outline-none"
                  >
                    <BambooFortuneTube shaking={mode === "shaking"} />
                  </motion.button>

                  <button
                    type="button"
                    onClick={handleShakeRegular}
                    disabled={mode === "shaking"}
                    className={cn(
                      "inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#E63946] to-[#FF6B2B] px-7 py-3.5 font-display text-base sm:text-lg font-extrabold text-[#FFFBF0] shadow-[0_10px_28px_rgba(230,57,70,0.35)] hover:brightness-105 transition-all cursor-pointer",
                      mode === "shaking" && "opacity-75 cursor-wait"
                    )}
                  >
                    <Sparkles className="h-4 w-4 text-[#FFD166]" aria-hidden="true" />
                    <span>
                      {mode === "shaking"
                        ? "Đang lắc ống xăm..."
                        : "Lắc ống xăm đầu năm"}
                    </span>
                  </button>
                </div>
              )}

              {/* Regular Fortune Reveal */}
              {mode === "regular" && fortune && (
                <motion.div
                  key={fortune.id}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { scale: 0.94, opacity: 0, y: 14 }
                  }
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  transition={{ type: "spring", stiffness: 290, damping: 24 }}
                  className="w-full rounded-[24px] border border-[#FFB703]/45 bg-gradient-to-b from-white to-[#FFF6E5] p-5 sm:p-6 shadow-[0_12px_32px_rgba(120,60,10,0.1)] space-y-4"
                >
                  <span className="inline-flex items-center rounded-full bg-[#E63946]/12 px-3 py-1 text-xs font-bold text-[#E63946]">
                    Quẻ Xuân Đinh Mùi 2027
                  </span>

                  <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#C1121F]">
                    {fortune.title}
                  </h3>

                  <blockquote className="rounded-2xl border border-[#FFB703]/40 bg-[#FFFBF0] px-4 py-3.5">
                    <p className="whitespace-pre-line font-calligraphy text-2xl sm:text-3xl font-bold text-[#231F20] leading-snug">
                      {fortune.verse}
                    </p>
                    <footer className="mt-2 text-xs font-medium text-[#5C534E]">
                      — {fortune.source}
                    </footer>
                  </blockquote>

                  <p className="text-sm sm:text-base text-[#231F20] leading-relaxed">
                    {meaningText}
                  </p>

                  <div className="rounded-2xl bg-[#FFB703]/16 px-4 py-3 text-left text-xs sm:text-sm">
                    <span className="font-bold text-[#C1121F]">
                      ✨ Việc nhỏ gọi lộc:{" "}
                    </span>
                    <span className="font-medium text-[#231F20]">
                      {fortune.luckyAction}
                    </span>
                  </div>

                  <div className="pt-1 flex justify-center">
                    <button
                      type="button"
                      onClick={handleShakeRegular}
                      className="inline-flex items-center gap-2 rounded-full border border-[#231F20]/15 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-[#231F20] hover:bg-[#FFF4DA] transition-colors cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Lắc quẻ khác</span>
                    </button>
                  </div>
                </motion.div>
              )}

              {/* Grand Fortune Reveal inside 180° FoldingFanReveal */}
              {mode === "grand" && fortune && (
                <div className="w-full space-y-4">
                  <FoldingFanReveal isOpen={isFanOpen} className="w-full">
                    <div className="w-full space-y-3.5 text-center">
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#E63946] to-[#FF6B2B] px-3.5 py-1 text-xs font-bold text-[#FFFBF0]">
                        <Star
                          className="h-3.5 w-3.5 fill-[#FFD166] text-[#FFD166]"
                          aria-hidden="true"
                        />
                        <span>Quẻ Thượng Cát • Báu vật mở khóa</span>
                      </div>

                      <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#C1121F]">
                        {fortune.title}
                      </h3>

                      <blockquote className="rounded-2xl border border-[#FFB703]/50 bg-[#FFF4DA]/80 px-4 py-3">
                        <p className="whitespace-pre-line font-calligraphy text-2xl sm:text-3xl font-bold text-[#231F20] leading-snug">
                          {fortune.verse}
                        </p>
                        <footer className="mt-1.5 text-xs font-medium text-[#5C534E]">
                          — {fortune.source}
                        </footer>
                      </blockquote>

                      <p className="text-sm sm:text-base text-[#231F20] leading-relaxed">
                        {meaningText}
                      </p>

                      <div className="rounded-2xl bg-[#FFB703]/22 px-4 py-2.5 text-left text-xs sm:text-sm text-[#231F20]">
                        <span className="font-bold text-[#C1121F]">
                          🌟 Việc nhỏ gọi đại cát:{" "}
                        </span>
                        <span className="font-medium">{fortune.luckyAction}</span>
                      </div>
                    </div>
                  </FoldingFanReveal>

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleDrawGrandFortune}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#FFB703] px-4 py-2 text-xs sm:text-sm font-bold text-[#231F20] shadow-[0_6px_18px_rgba(255,183,3,0.3)] hover:brightness-105 transition-all cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Xòe quạt quẻ Thượng Cát khác</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleShakeRegular}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#231F20]/15 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-[#231F20] hover:bg-[#FFF4DA] transition-colors cursor-pointer"
                    >
                      <span>Về ống xăm thường</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Hidden Egg Unlock Section */}
              <div className="mt-5 w-full border-t border-[#231F20]/10 pt-4">
                {hasHiddenEgg ? (
                  <motion.button
                    type="button"
                    onClick={handleDrawGrandFortune}
                    whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#FFB703] via-[#FFD166] to-[#FF8C42] px-5 py-3.5 font-display text-base sm:text-lg font-extrabold text-[#231F20] shadow-[0_10px_28px_rgba(255,183,3,0.45)] hover:brightness-105 transition-all cursor-pointer"
                  >
                    <span aria-hidden="true">🪭</span>
                    <span>Xòe quạt rút Quẻ Thượng Cát</span>
                    <Star
                      className="h-4 w-4 fill-[#E63946] text-[#E63946]"
                      aria-hidden="true"
                    />
                  </motion.button>
                ) : (
                  <p className="text-xs text-[#5C534E] leading-relaxed">
                    🪭 Mẹo nhỏ: Bấm vào một khung ảnh 3D rồi lật mặt sau để tìm{" "}
                    <strong>Quạt giấy &amp; Tò he</strong> mở khóa Quẻ Thượng Cát!
                  </p>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
