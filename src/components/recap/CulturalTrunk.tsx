"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ShoppingBag,
  Star,
  X,
  Check,
  Lock,
  Sparkles,
  Gift,
} from "lucide-react";
import type {
  CollectibleId,
  CulturalCollectible,
} from "@/data/cultural-collectibles";
import {
  HIDDEN_COLLECTIBLE,
  ROAD_COLLECTIBLES,
} from "@/data/cultural-collectibles";
import { cn } from "@/lib/utils";

export interface CulturalTrunkProps {
  collectedIds: CollectibleId[];
  recentToast: CulturalCollectible | null;
  onDismissToast: () => void;
  /** When true, renders the trigger pill inline inside a floating HUD bar instead of fixed top-right */
  inline?: boolean;
}

const SEASON_HINT: Record<string, string> = {
  xuan: "Chặng I • Hoàng Thành Thăng Long",
  ha: "Chặng II • Kinh Thành Huế",
  thu: "Chặng III • Phố Cổ Hội An",
  dong: "Chặng IV • Chợ Hoa 29 Tết",
};

export function CulturalTrunk({
  collectedIds,
  recentToast,
  onDismissToast,
  inline = false,
}: CulturalTrunkProps) {
  const [isOpen, setIsOpen] = useState(false);

  const roadCollectedCount = ROAD_COLLECTIBLES.filter((item) =>
    collectedIds.includes(item.id)
  ).length;
  const hasAllRoadItems = roadCollectedCount === ROAD_COLLECTIBLES.length;
  const hasHiddenEgg = collectedIds.includes(HIDDEN_COLLECTIBLE.id);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const triggerPill = (
    <motion.button
      type="button"
      onClick={() => setIsOpen(true)}
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.95 }}
      transition={{ type: "spring", stiffness: 360, damping: 24 }}
      aria-label={`Mở Cốp xe văn hóa: đã nhặt ${roadCollectedCount} trên 4 món`}
      className={cn(
        "inline-flex cursor-pointer items-center gap-2 rounded-full border border-amber-500/35 bg-[#FFFBF0]/82 px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm font-bold text-[#231F20] shadow-[0_8px_24px_rgba(35,31,32,0.12)] backdrop-blur-xl transition-all hover:border-amber-500/70 hover:bg-[#FFFBF0]/95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E63946]",
        "[[data-era='2027']_&]:border-[#FFD166]/40 [[data-era='2027']_&]:bg-[#1A1446]/72 [[data-era='2027']_&]:text-[#FFFBF0] [[data-era='2027']_&]:shadow-[0_8px_28px_rgba(0,0,0,0.45)] [[data-era='2027']_&]:hover:bg-[#2B1657]/85"
      )}
    >
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#E63946] to-[#FF6B2B] text-[#FFFBF0] shadow-xs">
        <ShoppingBag className="h-3.5 w-3.5" />
      </span>
      <span className="hidden sm:inline tracking-tight">Cốp xe</span>
      <span
        className={cn(
          "rounded-full border border-amber-500/30 bg-amber-100/70 px-2 py-0.5 font-mono text-xs font-extrabold tabular-nums text-[#C1121F]",
          "[[data-era='2027']_&]:border-[#FFD166]/35 [[data-era='2027']_&]:bg-[#FFD166]/15 [[data-era='2027']_&]:text-[#FFD166]"
        )}
      >
        {roadCollectedCount}/4
      </span>
      {hasHiddenEgg && (
        <motion.span
          initial={{ scale: 0, rotate: -45 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 360, damping: 18 }}
          title="Đã tìm thấy Quạt giấy & Tò he bí mật!"
          className="inline-flex items-center"
        >
          <Star className="h-4 w-4 fill-[#FFB703] text-[#FFB703] drop-shadow-[0_0_6px_rgba(255,183,3,0.7)]" />
        </motion.span>
      )}
    </motion.button>
  );

  return (
    <>
      {/* ================= GLASSMORPHIC TRUNK PILL ================= */}
      {inline ? (
        triggerPill
      ) : (
        <div className="fixed right-3 top-3 sm:right-4 sm:top-4 z-40">
          {triggerPill}
        </div>
      )}

      {/* ================= FROSTED GLASS COLLECTIBLE TOAST ================= */}
      <AnimatePresence>
        {recentToast && (
          <motion.div
            key={recentToast.id}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 320, damping: 24 }}
            className={cn(
              "fixed right-3 top-16 sm:right-4 sm:top-[4.75rem] z-50 w-[calc(100vw-1.5rem)] max-w-sm rounded-2xl border border-amber-500/40 bg-[#FFFBF0]/90 p-4 text-[#231F20] shadow-[0_18px_40px_rgba(35,31,32,0.18)] backdrop-blur-xl",
              "[[data-era='2027']_&]:border-[#FFD166]/45 [[data-era='2027']_&]:bg-[#1B1547]/88 [[data-era='2027']_&]:text-[#FFFBF0] [[data-era='2027']_&]:shadow-[0_18px_44px_rgba(0,0,0,0.55)]"
            )}
          >
            <div className="flex items-start gap-3">
              <div
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-500/35 text-2xl shadow-inner"
                style={{ backgroundColor: `${recentToast.accentColor}26` }}
              >
                {recentToast.emoji}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-[#E63946] [[data-era='2027']_&]:text-[#FFD166]">
                      Đã cất vào cốp • {recentToast.category}
                    </span>
                    <h3 className="font-display text-base font-extrabold leading-tight">
                      {recentToast.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={onDismissToast}
                    aria-label="Đóng thông báo"
                    className="cursor-pointer rounded-full p-1 text-current/60 transition-colors hover:bg-black/5 hover:text-current [[data-era='2027']_&]:hover:bg-white/10"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <p className="mt-1.5 text-xs leading-relaxed text-[#5C534E] [[data-era='2027']_&]:text-[#E2D9F3]">
                  {recentToast.shortFact}
                </p>

                <p className="mt-2 border-l-2 border-[#FFB703] pl-2.5 text-[11px] italic font-medium text-[#231F20]/90 [[data-era='2027']_&]:text-[#FFF3D6]">
                  “{recentToast.proverb}”
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= FROSTED GLASS CULTURAL TRUNK MODAL ================= */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#140E2E]/55 p-0 sm:p-4 backdrop-blur-md"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="cultural-trunk-title"
              initial={{ y: 40, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 28, opacity: 0, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 320, damping: 26 }}
              onClick={(e) => e.stopPropagation()}
              className={cn(
                "flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-amber-500/35 bg-[#FFFBF0]/94 text-[#231F20] shadow-[0_24px_64px_rgba(20,14,46,0.38)] backdrop-blur-2xl",
                "[[data-era='2027']_&]:border-[#FFD166]/35 [[data-era='2027']_&]:bg-[#1A1446]/92 [[data-era='2027']_&]:text-[#FFFBF0]"
              )}
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-amber-500/20 bg-gradient-to-r from-amber-100/55 via-orange-50/45 to-rose-50/45 px-5 py-4 [[data-era='2027']_&]:from-[#2B1657]/75 [[data-era='2027']_&]:via-[#1A1446]/65 [[data-era='2027']_&]:to-[#3B185F]/75">
                <div>
                  <h2
                    id="cultural-trunk-title"
                    className="font-display text-xl font-extrabold tracking-tight"
                  >
                    Cốp Xe Văn Hóa Việt
                  </h2>
                  <p className="text-xs font-medium text-[#5C534E] [[data-era='2027']_&]:text-[#E2D9F3]">
                    Chạm vào 4 bảo vật 3D ven đại lộ để mở khóa quà Giao thừa
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Đóng Cốp xe"
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-amber-500/30 bg-white/75 text-[#231F20] transition-colors hover:bg-white [[data-era='2027']_&]:bg-white/10 [[data-era='2027']_&]:text-[#FFFBF0] [[data-era='2027']_&]:hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                {/* 4 Roadside Collectible Slots */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#5C534E] [[data-era='2027']_&]:text-[#E2D9F3]">
                    <span>4 Bảo Vật 3D Ven Đường</span>
                    <span className="font-mono font-extrabold text-[#E63946] [[data-era='2027']_&]:text-[#FFD166]">
                      {roadCollectedCount}/4
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5">
                    {ROAD_COLLECTIBLES.map((item) => {
                      const found = collectedIds.includes(item.id);
                      return (
                        <div
                          key={item.id}
                          className={cn(
                            "rounded-2xl border p-3.5 transition-colors",
                            found
                              ? "border-amber-500/35 bg-white/80 shadow-xs [[data-era='2027']_&]:border-[#FFD166]/35 [[data-era='2027']_&]:bg-white/8"
                              : "border-dashed border-amber-900/20 bg-amber-50/40 [[data-era='2027']_&]:border-white/20 [[data-era='2027']_&]:bg-white/4"
                          )}
                        >
                          <div className="flex items-start gap-3">
                            <div
                              aria-hidden="true"
                              className={cn(
                                "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-xl",
                                found
                                  ? "border-amber-500/35"
                                  : "border-dashed border-amber-900/20 bg-white/50 grayscale opacity-55 [[data-era='2027']_&]:border-white/20 [[data-era='2027']_&]:bg-white/5"
                              )}
                              style={
                                found
                                  ? { backgroundColor: `${item.accentColor}24` }
                                  : undefined
                              }
                            >
                              {item.emoji}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="font-display text-sm sm:text-base font-extrabold">
                                  {found ? item.name : "Bảo vật chưa nhặt"}
                                </h3>
                                {found ? (
                                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 [[data-era='2027']_&]:text-[#2EC4B6]">
                                    <Check className="h-3 w-3" />
                                    Đã cất
                                  </span>
                                ) : (
                                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/5 px-2 py-0.5 text-[10px] font-semibold text-[#5C534E] [[data-era='2027']_&]:bg-white/10 [[data-era='2027']_&]:text-[#E2D9F3]">
                                    <Lock className="h-3 w-3" />
                                    {SEASON_HINT[item.seasonId] ?? "Ven đường"}
                                  </span>
                                )}
                              </div>

                              {found ? (
                                <>
                                  <p className="mt-1 text-xs leading-relaxed text-[#5C534E] [[data-era='2027']_&]:text-[#E2D9F3]">
                                    {item.shortFact}
                                  </p>
                                  <p className="mt-1.5 border-l-2 border-[#FFB703] pl-2.5 text-[11px] italic font-medium opacity-90">
                                    “{item.proverb}”
                                  </p>
                                </>
                              ) : (
                                <p className="mt-1 text-xs text-[#5C534E] [[data-era='2027']_&]:text-[#E2D9F3]/80">
                                  Lái xe qua {SEASON_HINT[item.seasonId] ?? "chặng tương ứng"} và bấm vào bệ phát sáng ven đường nhé!
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 1 Secret Easter Egg Slot */}
                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#E63946] [[data-era='2027']_&]:text-[#FFD166]">
                    <Star className="h-3.5 w-3.5 fill-[#FFB703] text-[#FFB703]" />
                    <span>Báu Vật Bí Mật (Easter Egg)</span>
                  </div>

                  <div
                    className={cn(
                      "rounded-2xl border p-3.5",
                      hasHiddenEgg
                        ? "border-amber-500/50 bg-gradient-to-br from-amber-50/90 to-rose-50/80 shadow-xs [[data-era='2027']_&]:from-[#FFD166]/15 [[data-era='2027']_&]:to-[#FF4D5A]/15"
                        : "border-dashed border-rose-500/35 bg-rose-50/45 [[data-era='2027']_&]:bg-rose-500/8"
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        aria-hidden="true"
                        className={cn(
                          "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-2xl",
                          hasHiddenEgg
                            ? "border-amber-500/40 bg-amber-400/20"
                            : "border-dashed border-rose-400/40 bg-white/50 opacity-65 [[data-era='2027']_&]:bg-white/5"
                        )}
                      >
                        {hasHiddenEgg ? HIDDEN_COLLECTIBLE.emoji : "🎁"}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-sm sm:text-base font-extrabold">
                            {hasHiddenEgg
                              ? HIDDEN_COLLECTIBLE.name
                              : "Báu vật ẩn sau khung ảnh 3D (???)"}
                          </h3>
                          {hasHiddenEgg && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-[#E63946] to-[#FF6B2B] px-2.5 py-0.5 text-[10px] font-bold text-[#FFFBF0]">
                              <Sparkles className="h-3 w-3" />
                              Đã tìm ra!
                            </span>
                          )}
                        </div>

                        {hasHiddenEgg ? (
                          <>
                            <p className="mt-1 text-xs leading-relaxed text-[#5C534E] [[data-era='2027']_&]:text-[#E2D9F3]">
                              {HIDDEN_COLLECTIBLE.shortFact}
                            </p>
                            <p className="mt-1.5 border-l-2 border-[#E63946] pl-2.5 text-[11px] italic font-medium opacity-90">
                              “{HIDDEN_COLLECTIBLE.proverb}”
                            </p>
                          </>
                        ) : (
                          <p className="mt-1 text-xs leading-relaxed text-[#5C534E] [[data-era='2027']_&]:text-[#E2D9F3]/80">
                            Mẹo nhỏ: Chạm mở các khung ảnh 3D nổi dọc đại lộ rồi lật mặt sau — một món quà dân gian đang trốn ở phía sau đấy!
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Reward Unlock Status */}
                <div className="rounded-2xl border border-amber-500/30 bg-amber-50/60 p-3.5 space-y-2.5 [[data-era='2027']_&]:border-[#FFD166]/25 [[data-era='2027']_&]:bg-white/6">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
                    <Gift className="h-4 w-4 text-[#E63946] [[data-era='2027']_&]:text-[#FFD166]" />
                    <span>Phần Thưởng Đêm Giao Thừa Đinh Mùi</span>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/20 bg-white/75 px-3 py-2.5 text-xs [[data-era='2027']_&]:border-white/10 [[data-era='2027']_&]:bg-white/8">
                    <div>
                      <p className="font-bold">4 Chất liệu Khung Thiệp 3D</p>
                      <p className="text-[11px] text-[#5C534E] [[data-era='2027']_&]:text-[#E2D9F3]/80">
                        Giấy Nắng Sớm • Sơn Mài • Gốm Men Lam • Thổ Cẩm
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold",
                        hasAllRoadItems
                          ? "bg-emerald-600 text-white"
                          : "border border-amber-500/30 bg-amber-100/60 text-[#5C534E] [[data-era='2027']_&]:bg-white/10 [[data-era='2027']_&]:text-[#E2D9F3]"
                      )}
                    >
                      {hasAllRoadItems
                        ? "Đã mở khóa ✓"
                        : `Còn ${4 - roadCollectedCount} món`}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/20 bg-white/75 px-3 py-2.5 text-xs [[data-era='2027']_&]:border-white/10 [[data-era='2027']_&]:bg-white/8">
                    <div>
                      <p className="font-bold">
                        Quẻ Đinh Mùi Thượng Cát (Xòe quạt 180°)
                      </p>
                      <p className="text-[11px] text-[#5C534E] [[data-era='2027']_&]:text-[#E2D9F3]/80">
                        Mở khóa trong phần Bói Kiều đầu năm
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold",
                        hasHiddenEgg
                          ? "bg-gradient-to-r from-[#E63946] to-[#FF6B2B] text-white"
                          : "border border-amber-500/30 bg-amber-100/60 text-[#5C534E] [[data-era='2027']_&]:bg-white/10 [[data-era='2027']_&]:text-[#E2D9F3]"
                      )}
                    >
                      {hasHiddenEgg ? "Đã mở khóa ★" : "Chưa mở"}
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
