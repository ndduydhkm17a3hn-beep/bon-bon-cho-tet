"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  RotateCw,
  Sparkles,
  User,
  X,
} from "lucide-react";
import type { Moment } from "@/types/recap";
import {
  formatVietnameseDate,
  getSeasonByDate,
  getSeasonConfig,
  type RecapStats,
} from "@/lib/lunar-seasons";
import { audioManager } from "@/lib/audio-manager";
import { cn } from "@/lib/utils";

export interface PhotoInspectorModalProps {
  moment: Moment | null;
  allMoments: readonly Moment[];
  stats: RecapStats;
  enableTrend2026: boolean;
  isHiddenEggCollected: boolean;
  onCollectHiddenEgg: () => void;
  onSelectMoment: (moment: Moment) => void;
  onClose: () => void;
}

function getYearMonthFromIso(isoDate: string): string | null {
  const formatted = formatVietnameseDate(isoDate);
  const match = formatted.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (!match) return null;
  return `${match[3]}-${match[2]}`;
}

export function PhotoInspectorModal({
  moment,
  allMoments,
  stats,
  enableTrend2026,
  isHiddenEggCollected,
  onCollectHiddenEgg,
  onSelectMoment,
  onClose,
}: PhotoInspectorModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [isFlipped, setIsFlipped] = useState(false);

  const currentIndex = useMemo(() => {
    if (!moment) return -1;
    return allMoments.findIndex((item) => item.id === moment.id);
  }, [allMoments, moment]);

  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < allMoments.length - 1;

  // Reset flip state whenever inspected photo changes
  useEffect(() => {
    setIsFlipped(false);
  }, [moment?.id]);

  // Keyboard shortcuts: Esc closes, Left/Right navigate, Space flips
  useEffect(() => {
    if (!moment) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowLeft" && hasPrev) {
        e.preventDefault();
        onSelectMoment(allMoments[currentIndex - 1]);
      } else if (e.key === "ArrowRight" && hasNext) {
        e.preventDefault();
        onSelectMoment(allMoments[currentIndex + 1]);
      } else if (
        e.key === " " &&
        !(e.target instanceof HTMLButtonElement) &&
        !(e.target instanceof HTMLInputElement)
      ) {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
        audioManager.playSfx("phach-flip");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [allMoments, currentIndex, hasNext, hasPrev, moment, onClose, onSelectMoment]);

  const handleToggleFlip = () => {
    setIsFlipped((prev) => !prev);
    audioManager.playSfx("phach-flip");
  };

  const handlePrev = () => {
    if (!hasPrev) return;
    onSelectMoment(allMoments[currentIndex - 1]);
  };

  const handleNext = () => {
    if (!hasNext) return;
    onSelectMoment(allMoments[currentIndex + 1]);
  };

  const momentMonth = moment ? getYearMonthFromIso(moment.takenAt) : null;
  const isBusiestMonth = Boolean(
    moment &&
      stats.busiestMonth &&
      stats.busiestMonthCount >= 2 &&
      momentMonth === stats.busiestMonth
  );
  const isLatestMoment = Boolean(moment && stats.latestMomentId === moment.id);
  const isHiddenEgg = Boolean(moment && stats.hiddenEggMomentId === moment.id);
  const seasonConfig = moment
    ? getSeasonConfig(getSeasonByDate(moment.takenAt))
    : null;
  const formattedDate = moment ? formatVietnameseDate(moment.takenAt) : "";

  return (
    <AnimatePresence>
      {moment && (
        <motion.div
          key="photo-inspector-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Chi tiết khoảnh khắc"
          className="pointer-events-auto fixed inset-0 z-[70] flex items-center justify-center bg-[#120E30]/75 p-4 backdrop-blur-xl"
        >
          <div className="relative flex w-full max-w-2xl flex-col items-center gap-4">
            {/* Top Meta & Close Bar */}
            <div className="flex w-full max-w-md items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/12 px-3.5 py-1.5 text-xs font-semibold text-[#FFFBF0] backdrop-blur-md">
                <span>{seasonConfig?.roman}</span>
                <span className="opacity-40">•</span>
                <span className="font-mono tabular-nums">
                  {currentIndex + 1}/{allMoments.length}
                </span>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng khung ảnh"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-white/14 text-[#FFFBF0] backdrop-blur-md transition-colors hover:bg-[#E63946] hover:border-[#E63946]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Automatic Context Badges (never covering the photo) */}
            {(isBusiestMonth ||
              isLatestMoment ||
              (enableTrend2026 && moment.trendTag)) && (
              <div className="flex flex-wrap items-center justify-center gap-2 max-w-md">
                {isBusiestMonth && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFB703]/45 bg-[#FFB703]/20 px-3 py-1 text-xs font-semibold text-[#FFD166] backdrop-blur-md">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Tháng chăm chụp nhất</span>
                  </span>
                )}
                {isLatestMoment && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF4D5A]/50 bg-[#FF4D5A]/22 px-3 py-1 text-xs font-semibold text-[#FFE5E7] backdrop-blur-md">
                    <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Khoảnh khắc cuối năm</span>
                  </span>
                )}
                {enableTrend2026 && moment.trendTag && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/14 px-3 py-1 text-xs font-semibold text-[#FFFBF0] backdrop-blur-md">
                    <span>#{moment.trendTag}</span>
                  </span>
                )}
              </div>
            )}

            {/* Main Row: Prev Arrow + 3D Flippable Gallery Card + Next Arrow */}
            <div className="flex w-full items-center justify-center gap-3 sm:gap-5">
              {/* Desktop Prev Button */}
              <button
                type="button"
                onClick={handlePrev}
                disabled={!hasPrev}
                aria-label="Ảnh trước"
                className={cn(
                  "hidden sm:inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/12 text-[#FFFBF0] backdrop-blur-md transition-all",
                  hasPrev
                    ? "cursor-pointer hover:bg-white/24 hover:scale-105"
                    : "opacity-30 cursor-not-allowed"
                )}
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>

              {/* 3D Perspective Flip Container */}
              <div
                className="w-full max-w-[390px]"
                style={{ perspective: "1400px" }}
              >
                <motion.div
                  key={moment.id}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 0.94, y: 12 }
                  }
                  animate={{
                    opacity: 1,
                    scale: 1,
                    y: 0,
                    rotateY: isFlipped ? 180 : 0,
                  }}
                  transition={{
                    opacity: { duration: 0.22 },
                    scale: { type: "spring", stiffness: 280, damping: 24 },
                    rotateY: prefersReducedMotion
                      ? { duration: 0.15 }
                      : { type: "spring", stiffness: 220, damping: 24 },
                  }}
                  style={{ transformStyle: "preserve-3d" }}
                  className="relative w-full aspect-[4/4.85]"
                >
                  {/* ================= FRONT FACE: PHOTO HERO ================= */}
                  <div
                    onClick={handleToggleFlip}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleToggleFlip();
                    }}
                    aria-label="Chạm để lật mặt sau xem lời ghi chú"
                    style={{ backfaceVisibility: "hidden" }}
                    className="absolute inset-0 flex cursor-pointer flex-col rounded-[28px] border border-[#FFB703]/35 bg-[#FFFBF0]/96 p-3.5 sm:p-4 text-[#231F20] shadow-[0_24px_64px_rgba(10,6,30,0.45)]"
                  >
                    <div className="relative w-full aspect-square overflow-hidden rounded-[20px] bg-[#FFF4DA]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={moment.imageUrl}
                        alt={moment.caption || "Khoảnh khắc năm Bính Ngọ 2026"}
                        className="h-full w-full object-cover"
                      />
                    </div>

                    <div className="mt-3 flex flex-1 flex-col justify-between gap-2 px-1">
                      <p className="line-clamp-2 text-sm font-medium leading-snug text-[#231F20]">
                        {moment.caption || "Khoảnh khắc đẹp trong năm Bính Ngọ 2026"}
                      </p>

                      <div className="flex items-center justify-between gap-2 text-xs text-[#5C534E]">
                        <span className="font-mono tabular-nums">
                          {formattedDate}
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#E63946]">
                          {isHiddenEgg && !isHiddenEggCollected && (
                            <span
                              className="h-2 w-2 rounded-full bg-[#FFB703] animate-ping"
                              aria-hidden="true"
                            />
                          )}
                          <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Lật mặt sau</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* ================= BACK FACE: STORY & HIDDEN EGG ================= */}
                  <div
                    style={{
                      backfaceVisibility: "hidden",
                      transform: "rotateY(180deg)",
                    }}
                    className="absolute inset-0 flex flex-col justify-between rounded-[28px] border border-[#FFB703]/45 bg-gradient-to-br from-[#FFFDF7] via-[#FFF6E5] to-[#FFEFD0] p-5 sm:p-6 text-[#231F20] shadow-[0_24px_64px_rgba(10,6,30,0.45)]"
                  >
                    <div className="space-y-4 overflow-y-auto pr-1">
                      <div className="flex items-center justify-between gap-2 border-b border-[#231F20]/10 pb-3">
                        <span className="text-xs font-bold text-[#E63946]">
                          {seasonConfig?.title}
                        </span>
                        <button
                          type="button"
                          onClick={handleToggleFlip}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#231F20]/8 px-2.5 py-1 text-xs font-semibold text-[#231F20] hover:bg-[#231F20]/15 transition-colors"
                        >
                          <RotateCw className="h-3 w-3" aria-hidden="true" />
                          <span>Xem ảnh</span>
                        </button>
                      </div>

                      <p className="whitespace-pre-line text-base sm:text-lg font-medium leading-relaxed text-[#231F20]">
                        {moment.caption ||
                          "Một khoảnh khắc thật đáng nhớ trên chuyến xe Bính Ngọ 2026."}
                      </p>

                      <div className="flex flex-wrap gap-2 text-xs text-[#5C534E]">
                        {moment.sender && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 font-medium text-[#231F20] shadow-xs">
                            <User className="h-3.5 w-3.5 text-[#E63946]" aria-hidden="true" />
                            <span>{moment.sender}</span>
                          </span>
                        )}
                        {formattedDate && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 font-mono font-medium text-[#231F20] tabular-nums shadow-xs">
                            <Calendar className="h-3.5 w-3.5 text-[#1D4E89]" aria-hidden="true" />
                            <span>{formattedDate}</span>
                          </span>
                        )}
                      </div>

                      {/* Hidden Easter Egg Discovery */}
                      {isHiddenEgg && (
                        <div className="mt-3 rounded-2xl border border-[#E63946]/30 bg-gradient-to-br from-[#FFF5F5] to-[#FFF0D4] p-4 space-y-2.5">
                          <div className="flex items-center gap-2 text-xs font-bold text-[#E63946]">
                            <Sparkles className="h-4 w-4" aria-hidden="true" />
                            <span>Báu vật dân gian bí mật!</span>
                          </div>
                          {isHiddenEggCollected ? (
                            <div className="inline-flex items-center gap-2 rounded-xl bg-[#1B998B]/15 px-3 py-2 text-xs font-bold text-[#14746F]">
                              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                              <span>
                                Đã cất Quạt giấy &amp; Tò he vào Cốp xe — Quẻ
                                Thượng Cát đã mở khóa!
                              </span>
                            </div>
                          ) : (
                            <motion.button
                              type="button"
                              onClick={onCollectHiddenEgg}
                              whileHover={
                                prefersReducedMotion ? undefined : { scale: 1.02 }
                              }
                              whileTap={
                                prefersReducedMotion ? undefined : { scale: 0.96 }
                              }
                              className="w-full inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E63946] to-[#FF6B2B] px-4 py-2.5 text-sm font-bold text-[#FFFBF0] shadow-[0_8px_22px_rgba(230,57,70,0.35)] hover:brightness-105 transition-all"
                            >
                              <span aria-hidden="true">🪭</span>
                              <span>Nhặt Quạt giấy &amp; Tò he ẩn!</span>
                            </motion.button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 text-center">
                      <button
                        type="button"
                        onClick={handleToggleFlip}
                        className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#5C534E] hover:text-[#231F20] transition-colors"
                      >
                        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Chạm để lật lại mặt ảnh</span>
                      </button>
                    </div>
                  </div>
                </motion.div>
              </div>

              {/* Desktop Next Button */}
              <button
                type="button"
                onClick={handleNext}
                disabled={!hasNext}
                aria-label="Ảnh tiếp theo"
                className={cn(
                  "hidden sm:inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/12 text-[#FFFBF0] backdrop-blur-md transition-all",
                  hasNext
                    ? "cursor-pointer hover:bg-white/24 hover:scale-105"
                    : "opacity-30 cursor-not-allowed"
                )}
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Mobile Controls + Quick Flip Bar */}
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handlePrev}
                disabled={!hasPrev}
                aria-label="Ảnh trước"
                className={cn(
                  "inline-flex sm:hidden h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/12 text-[#FFFBF0] backdrop-blur-md",
                  hasPrev ? "cursor-pointer" : "opacity-30"
                )}
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleToggleFlip}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/25 bg-white/14 px-4 py-2 text-xs font-semibold text-[#FFFBF0] backdrop-blur-md hover:bg-white/24 transition-colors"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isFlipped ? "Xem mặt ảnh" : "Lật xem ghi chú"}</span>
              </button>

              <button
                type="button"
                onClick={handleNext}
                disabled={!hasNext}
                aria-label="Ảnh tiếp theo"
                className={cn(
                  "inline-flex sm:hidden h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/12 text-[#FFFBF0] backdrop-blur-md",
                  hasNext ? "cursor-pointer" : "opacity-30"
                )}
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
