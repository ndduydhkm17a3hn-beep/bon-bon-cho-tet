"use client";

import React, { useState } from "react";
import { motion } from "motion/react";
import { RotateCw, Sparkles, Check, Calendar, User } from "lucide-react";
import type { Moment } from "@/types/recap";
import { formatVietnameseDate } from "@/lib/lunar-seasons";
import { audioManager } from "@/lib/audio-manager";
import { DongHoSticker } from "@/components/recap/DongHoStickers";
import { cn } from "@/lib/utils";

export interface PolaroidCardProps {
  moment: Moment;
  index: number;
  enableTrend2026: boolean;
  isBusiestMonth: boolean;
  isLatestMoment: boolean;
  isHiddenEgg: boolean;
  isHiddenEggCollected: boolean;
  onCollectHiddenEgg: () => void;
}

const STICKER_VARIANTS: readonly ("ngua" | "de" | "ca-chep" | "hoa-dao")[] = [
  "ngua",
  "hoa-dao",
  "ca-chep",
  "de",
];

export function PolaroidCard({
  moment,
  index,
  enableTrend2026,
  isBusiestMonth,
  isLatestMoment,
  isHiddenEgg,
  isHiddenEggCollected,
  onCollectHiddenEgg,
}: PolaroidCardProps) {
  const [isFlipped, setIsFlipped] = useState(false);

  const tiltClass = index % 2 === 0 ? "-rotate-[2deg]" : "rotate-[1.8deg]";
  const stickerVariant = STICKER_VARIANTS[index % STICKER_VARIANTS.length];
  const formattedDate = formatVietnameseDate(moment.takenAt);
  const showTrendTag = enableTrend2026 && Boolean(moment.trendTag);

  const handleToggleFlip = () => {
    audioManager.playSfx("phach-flip");
    setIsFlipped((prev) => !prev);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleToggleFlip();
    }
  };

  return (
    <div
      className={cn(
        "relative w-full max-w-[320px] sm:w-[300px] md:w-[316px] shrink-0 transition-transform duration-300 hover:rotate-0",
        tiltClass
      )}
    >
      {/* Automatic Badges placed ABOVE the Polaroid frame — NEVER covering the photo */}
      {(isBusiestMonth || isLatestMoment) && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5 pl-1">
          {isBusiestMonth && (
            <span className="inline-flex items-center rounded-full border-2 border-[#231F20] bg-[#FFB703] px-2.5 py-0.5 text-[11px] font-extrabold text-[#231F20] shadow-festive-sm">
              📸 Tháng chăm chụp nhất
            </span>
          )}
          {isLatestMoment && (
            <span className="inline-flex items-center rounded-full border-2 border-[#231F20] bg-[#E63946] px-2.5 py-0.5 text-[11px] font-extrabold text-[#FFFBF0] shadow-festive-sm">
              🔥 Ảnh cuối năm
            </span>
          )}
        </div>
      )}

      {/* Corner Đông Hồ Sticker pinned OUTSIDE top-right border so 0% of photo is obscured */}
      <DongHoSticker
        variant={stickerVariant}
        className="pointer-events-none absolute -right-3 -top-3 z-20 h-11 w-11 rotate-6 drop-shadow-sm"
      />

      {/* 3D Flip Container */}
      <div
        role="button"
        tabIndex={0}
        onClick={handleToggleFlip}
        onKeyDown={handleKeyDown}
        aria-pressed={isFlipped}
        aria-label={
          isFlipped
            ? "Lật lại mặt trước xem ảnh"
            : `Lật xem lời nhắn của khoảnh khắc ${moment.caption || index + 1}`
        }
        style={{ perspective: 1200 }}
        className="group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E63946] rounded-2xl"
      >
        <motion.div
          initial={false}
          animate={{ rotateY: isFlipped ? 180 : 0 }}
          transition={{ type: "spring", stiffness: 280, damping: 24 }}
          style={{ transformStyle: "preserve-3d" }}
          className="relative w-full"
        >
          {/* ================= FRONT FACE (HERO PHOTO) ================= */}
          <div
            style={{ backfaceVisibility: "hidden" }}
            className="w-full rounded-2xl border-2 border-[#231F20] bg-white p-3 pb-4 text-[#231F20] shadow-festive"
          >
            {/* Unobstructed 1:1 Square Photo Container */}
            <div className="aspect-square w-full overflow-hidden rounded-lg border border-[#231F20]/15 bg-[#FFF4DA]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={moment.imageUrl}
                alt={moment.caption || "Khoảnh khắc năm Bính Ngọ 2026"}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              />
            </div>

            {/* White Polaroid Bottom Chin (Caption preview, Trend Tag, Flip Hint) */}
            <div className="mt-3 flex flex-col gap-2 px-0.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#5C534E]">
                <span className="font-mono tabular-nums truncate">
                  {formattedDate || "Bính Ngọ 2026"}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-[#1D4E89] font-bold">
                  <RotateCw className="h-3 w-3" />
                  Lật ảnh
                </span>
              </div>

              <p className="min-h-[2.6rem] text-sm font-semibold leading-snug text-[#231F20] line-clamp-2">
                {moment.caption || "Một khoảnh khắc đáng nhớ của năm 2026."}
              </p>

              <div className="flex min-h-[24px] flex-wrap items-center justify-between gap-1.5">
                {showTrendTag ? (
                  <span className="inline-flex items-center rounded-md border border-[#231F20] bg-[#FFF4DA] px-2 py-0.5 text-[11px] font-extrabold text-[#E63946]">
                    #{moment.trendTag}
                  </span>
                ) : (
                  <span className="text-[11px] font-medium text-[#5C534E]/80">
                    {moment.sender ? `📸 ${moment.sender}` : "Chạm để đọc thêm"}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* ================= BACK FACE (DETAILS + EASTER EGG) ================= */}
          <div
            style={{
              backfaceVisibility: "hidden",
              transform: "rotateY(180deg)",
            }}
            className="absolute inset-0 flex flex-col justify-between rounded-2xl border-2 border-[#231F20] bg-[#FFFBF0] p-4 sm:p-5 text-[#231F20] shadow-festive"
          >
            {/* Header Strip */}
            <div className="flex items-center justify-between border-b-2 border-dashed border-[#231F20]/20 pb-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#E63946]">
                <Calendar className="h-3.5 w-3.5 shrink-0" />
                <span className="font-mono tabular-nums">
                  {formattedDate || "Bính Ngọ 2026"}
                </span>
              </div>
              {showTrendTag && (
                <span className="rounded-md border border-[#231F20] bg-[#FFB703]/45 px-2 py-0.5 text-[10px] font-extrabold text-[#231F20]">
                  {moment.trendTag}
                </span>
              )}
            </div>

            {/* Full Caption & Sender */}
            <div className="my-3 flex-1 overflow-y-auto pr-1">
              <p className="text-sm sm:text-[15px] font-medium leading-relaxed text-[#231F20]">
                “{moment.caption || "Khoảnh khắc đáng nhớ trên hành trình Bính Ngọ 2026."}”
              </p>

              {moment.sender && (
                <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#231F20]/20 bg-[#FFF4DA] px-2.5 py-1 text-xs font-bold text-[#5C534E]">
                  <User className="h-3.5 w-3.5 text-[#1B998B]" />
                  <span>{moment.sender}</span>
                </div>
              )}
            </div>

            {/* Secret Hidden Egg Trigger (Quạt giấy & Tò he) */}
            {isHiddenEgg && (
              <div className="mb-2.5">
                {isHiddenEggCollected ? (
                  <div className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#1B998B] bg-[#1B998B]/15 px-3 py-2 text-xs font-extrabold text-[#14746F]">
                    <Check className="h-4 w-4 shrink-0" />
                    <span>Đã cất Quạt giấy & Tò he vào Cốp xe!</span>
                  </div>
                ) : (
                  <motion.button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCollectHiddenEgg();
                    }}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.96 }}
                    transition={{ type: "spring", stiffness: 340, damping: 20 }}
                    className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 border-[#231F20] bg-gradient-to-r from-[#E63946] via-[#FF6B2B] to-[#FFB703] px-3 py-2.5 text-xs sm:text-sm font-extrabold text-[#FFFBF0] shadow-festive-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#231F20]"
                  >
                    <Sparkles className="h-4 w-4 shrink-0" />
                    <span>Nhặt Quạt giấy & Tò he ẩn!</span>
                  </motion.button>
                )}
              </div>
            )}

            {/* Back Footer Cue */}
            <div className="flex items-center justify-between border-t border-[#231F20]/15 pt-2 text-[11px] font-bold text-[#5C534E]">
              <span>Mặt sau ký ức</span>
              <span className="inline-flex items-center gap-1 text-[#1D4E89]">
                <RotateCw className="h-3 w-3" />
                Xem lại ảnh
              </span>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
