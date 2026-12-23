"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import NumberFlow from "@number-flow/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Calendar, Lock, Megaphone, Plus, Sparkles } from "lucide-react";
import type { RecapData } from "@/types/recap";
import type { RecapStats, TimeRemaining } from "@/lib/lunar-seasons";
import { audioManager } from "@/lib/audio-manager";
import { DongSonDrumRing } from "@/components/recap/DongHoStickers";
import { ManifestStation } from "@/components/recap/ManifestStation";
import { PushSubscribeButton } from "@/components/pwa/PushSubscribeButton";
import { cn } from "@/lib/utils";

export interface CountdownStationProps {
  data: RecapData;
  stats: RecapStats;
  slug: string;
  manifestText: string;
  onManifestChange: (val: string) => void;
  timeRemaining: TimeRemaining | null;
  isTestCountdown: boolean;
  testSecondsLeft: number | null;
  onStartTestCountdown: () => void;
  onOpenPostNyeGate: () => void;
}

const TIME_UNITS = [
  { key: "days", label: "Ngày" },
  { key: "hours", label: "Giờ" },
  { key: "minutes", label: "Phút" },
  { key: "seconds", label: "Giây" },
] as const;

export function CountdownStation({
  data,
  stats,
  slug,
  manifestText,
  onManifestChange,
  timeRemaining,
  isTestCountdown,
  testSecondsLeft,
  onStartTestCountdown,
  onOpenPostNyeGate,
}: CountdownStationProps) {
  const prefersReducedMotion = useReducedMotion();

  // Compute active final climax second:
  // - Test countdown: 5..1
  // - Real countdown: 10..1
  let climaxSecond: number | null = null;
  if (
    isTestCountdown &&
    testSecondsLeft !== null &&
    testSecondsLeft >= 1 &&
    testSecondsLeft <= 5
  ) {
    climaxSecond = testSecondsLeft;
  } else if (
    !isTestCountdown &&
    timeRemaining !== null &&
    !timeRemaining.isAfterNYE &&
    timeRemaining.totalMs > 0 &&
    timeRemaining.totalMs <= 10_000
  ) {
    climaxSecond = Math.min(10, Math.max(1, Math.ceil(timeRemaining.totalMs / 1000)));
  }

  // Play phach-flip once per climax tick
  const lastTickRef = useRef<number | null>(null);
  useEffect(() => {
    if (climaxSecond !== null && climaxSecond !== lastTickRef.current) {
      lastTickRef.current = climaxSecond;
      audioManager.playSfx("phach-flip");
    } else if (climaxSecond === null) {
      lastTickRef.current = null;
    }
  }, [climaxSecond]);

  const isAfterNYE = timeRemaining?.isAfterNYE ?? false;

  return (
    <section
      id="countdown-station"
      aria-label="Trạm đếm ngược Giao thừa Đinh Mùi 2027"
      className="relative overflow-hidden py-16 sm:py-24 px-4 pb-36"
    >
      {/* Slowly spinning Đông Sơn bronze drum backdrop */}
      <div
        className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden"
        aria-hidden="true"
      >
        <div className="w-[460px] h-[460px] sm:w-[680px] sm:h-[680px] opacity-15 text-[#E63946]">
          <DongSonDrumRing className="w-full h-full" />
        </div>
      </div>

      {/* Subtle warm radial glow */}
      <div
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[560px] rounded-full bg-[#FFB703]/15 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto max-w-3xl flex flex-col items-center text-center gap-6 sm:gap-8">
        {/* Header & Stats Summary */}
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#231F20] bg-[#FFF4DA] px-4 py-1 text-xs font-bold uppercase tracking-widest text-[#E63946] shadow-festive-sm">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Trạm cuối • Đón Giao thừa Đinh Mùi 2027</span>
          </div>

          <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[#231F20] leading-tight">
            {isAfterNYE
              ? "Đã bước sang Đinh Mùi 2027!"
              : "Sắp chạm mốc Giao thừa 2027"}
          </h2>

          <p className="text-base sm:text-lg font-medium text-[#5C534E]">
            Đã bon bon qua{" "}
            <span className="font-display font-extrabold text-[#E63946] tabular-nums">
              {stats.totalMoments}
            </span>{" "}
            khoảnh khắc trong năm Bính Ngọ
          </p>

          {stats.busiestMonthLabel && (
            <div className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#231F20] bg-white px-3.5 py-1 text-xs sm:text-sm font-semibold text-[#231F20] shadow-festive-sm">
              <Calendar className="h-3.5 w-3.5 text-[#FF6B2B]" aria-hidden="true" />
              <span>
                Tháng rộn ràng nhất:{" "}
                <strong className="text-[#E63946]">
                  {stats.busiestMonthLabel}
                </strong>{" "}
                ({stats.busiestMonthCount} ảnh)
              </span>
            </div>
          )}
        </div>

        {/* Countdown Block OR Post-NYE Celebration Banner */}
        {isAfterNYE ? (
          <motion.div
            initial={prefersReducedMotion ? false : { scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 300, damping: 22 }}
            className="w-full rounded-3xl border-2 border-[#231F20] bg-gradient-to-br from-[#FFF4DA] via-[#FFFBF0] to-[#FFE5B4] p-6 sm:p-8 shadow-festive space-y-5"
          >
            <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#231F20] bg-[#E63946] px-4 py-1 text-xs sm:text-sm font-bold text-[#FFFBF0] shadow-festive-sm">
              <span>🎆 Mùng 1 Tết Đinh Mùi • 06/02/2027</span>
            </div>

            <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#231F20]">
              Đã bước sang Đinh Mùi 2027!
            </p>
            <p className="text-sm sm:text-base text-[#5C534E] max-w-lg mx-auto">
              Pháo hoa bầu trời đêm và thiệp chúc Tết từ{" "}
              <strong className="text-[#231F20]">{data.ownerName}</strong> đã sẵn
              sàng. Chọn một điều ước bên dưới rồi bấm mở cổng nhé!
            </p>

            <motion.button
              type="button"
              onClick={onOpenPostNyeGate}
              whileHover={prefersReducedMotion ? undefined : { scale: 1.03, y: -2 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
              transition={{ type: "spring", stiffness: 320, damping: 20 }}
              className="inline-flex items-center justify-center gap-2.5 rounded-2xl border-2 border-[#231F20] bg-[#E63946] px-7 py-4 font-display text-lg sm:text-xl font-extrabold text-[#FFFBF0] shadow-festive hover:bg-[#d32f3d] transition-colors cursor-pointer"
            >
              <Sparkles className="h-5 w-5 text-[#FFB703]" aria-hidden="true" />
              <span>Mở cổng đón pháo hoa</span>
            </motion.button>
          </motion.div>
        ) : (
          <div className="w-full space-y-3">
            {/* 4-Block Countdown (Hydration-safe skeleton when timeRemaining === null) */}
            <div
              className="grid grid-cols-4 gap-2 sm:gap-4"
              aria-live="off"
              aria-label="Đồng hồ đếm ngược tới Giao thừa Đinh Mùi 2027"
            >
              {TIME_UNITS.map((unit) => {
                const value = timeRemaining ? timeRemaining[unit.key] : null;
                return (
                  <div
                    key={unit.key}
                    className="flex flex-col items-center justify-center rounded-2xl sm:rounded-3xl border-2 border-[#231F20] bg-white px-2 py-4 sm:px-4 sm:py-6 shadow-festive"
                  >
                    <div className="font-mono text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight text-[#E63946] tabular-nums leading-none">
                      {value === null ? (
                        <span aria-hidden="true">--</span>
                      ) : (
                        <NumberFlow
                          value={value}
                          format={{
                            minimumIntegerDigits: 2,
                            useGrouping: false,
                          }}
                        />
                      )}
                    </div>
                    <span className="mt-2 text-[11px] sm:text-xs font-bold uppercase tracking-widest text-[#5C534E]">
                      {unit.label}
                    </span>
                  </div>
                );
              })}
            </div>

            <p className="font-mono text-xs text-[#5C534E] tabular-nums">
              00:00:00 Thứ Bảy, 06/02/2027 (Mùng 1 Tết Đinh Mùi • UTC+7)
            </p>
          </div>
        )}

        {/* Manifest Station */}
        <ManifestStation
          enableTrend2026={data.enableTrend2026}
          value={manifestText}
          onChange={onManifestChange}
        />

        {/* Sealed Wish Preview Card if locked until NYE */}
        {!isAfterNYE && data.lockWishUntilNYE && (
          <div className="w-full rounded-3xl border-2 border-[#231F20] bg-gradient-to-r from-[#FFF5F6] via-[#FFFBF0] to-[#FFF4DA] p-5 shadow-festive-sm flex items-start gap-4 text-left">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[#231F20] bg-[#E63946] text-[#FFFBF0] shadow-festive-sm">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="font-display text-base sm:text-lg font-extrabold text-[#231F20]">
                Lời chúc đầu năm đang được niêm phong
              </p>
              <p className="text-xs sm:text-sm text-[#5C534E] leading-relaxed">
                Phong bì chúc Tết của{" "}
                <strong className="text-[#231F20]">{data.ownerName}</strong> sẽ
                tự động mở khóa đúng khoảnh khắc 00:00 Giao thừa 06/02/2027. Hẹn
                chuông bên dưới để không bỏ lỡ nhé!
              </p>
            </div>
          </div>
        )}

        {/* 3 Crisp Action Buttons */}
        {!isAfterNYE ? (
          <div className="w-full grid grid-cols-1 sm:grid-cols-3 items-start gap-3 pt-1">
            {/* 1. Create your own Tết Recap */}
            <Link
              href="/create"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#231F20] bg-[#E63946] px-4 py-3 text-sm font-bold text-[#FFFBF0] shadow-festive-sm hover:-translate-y-0.5 active:translate-y-0 hover:bg-[#d32f3d] transition-all text-center"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Tạo chuyến xe Tết của riêng bạn</span>
            </Link>

            {/* 2. Push Notification Subscribe */}
            <PushSubscribeButton
              recapSlug={slug}
              className="w-full justify-center"
            />

            {/* 3. Test 5s NYE Countdown */}
            <button
              type="button"
              onClick={onStartTestCountdown}
              disabled={isTestCountdown}
              className={cn(
                "inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#231F20] bg-[#FF6B2B] px-4 py-3 text-sm font-bold text-[#FFFBF0] shadow-festive-sm hover:-translate-y-0.5 active:translate-y-0 hover:bg-[#eb5d20] transition-all cursor-pointer",
                isTestCountdown && "opacity-60 cursor-not-allowed"
              )}
            >
              <Megaphone className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Bấm còi chạy thử 5s Giao thừa</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              href="/create"
              className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[#231F20] bg-[#FFFBF0] px-5 py-3 text-sm font-bold text-[#231F20] shadow-festive hover:bg-[#FFB703]/40 transition-colors"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Tạo chuyến xe Tết của riêng bạn</span>
            </Link>
          </div>
        )}
      </div>

      {/* Final Climax Fullscreen Overlay (1..10s real OR 1..5s test) */}
      <AnimatePresence>
        {climaxSecond !== null && (
          <motion.div
            key="climax-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            role="status"
            aria-live="assertive"
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#1A1446]/90 backdrop-blur-md p-6 text-center select-none"
          >
            {/* Spinning golden bronze drum behind giant countdown */}
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              aria-hidden="true"
            >
              <div className="w-[340px] h-[340px] sm:w-[520px] sm:h-[520px] opacity-20 text-[#FFD166]">
                <DongSonDrumRing className="w-full h-full" />
              </div>
            </div>

            <div className="relative z-10 flex flex-col items-center gap-5">
              <span className="inline-flex items-center gap-2 rounded-full border-2 border-[#FFD166] bg-[#2B1657]/90 px-4 py-1.5 text-xs sm:text-sm font-bold uppercase tracking-widest text-[#FFD166]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isTestCountdown
                    ? "Chạy thử Giao thừa Đinh Mùi 2027"
                    : "Đếm ngược Giao thừa Đinh Mùi 2027"}
                </span>
              </span>

              <div className="h-44 sm:h-56 flex items-center justify-center">
                <AnimatePresence mode="popLayout">
                  <motion.span
                    key={climaxSecond}
                    initial={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { scale: 0.4, opacity: 0, y: 24 }
                    }
                    animate={
                      prefersReducedMotion
                        ? { opacity: 1 }
                        : { scale: 1, opacity: 1, y: 0 }
                    }
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { scale: 1.45, opacity: 0 }
                    }
                    transition={{
                      type: "spring",
                      stiffness: 360,
                      damping: 20,
                    }}
                    className="font-mono text-[8.5rem] sm:text-[11.5rem] font-extrabold leading-none text-[#FFD166] tabular-nums drop-shadow-[0_8px_28px_rgba(255,209,102,0.55)]"
                  >
                    {climaxSecond}
                  </motion.span>
                </AnimatePresence>
              </div>

              <p className="font-display text-lg sm:text-2xl font-bold text-[#FFFBF0]/90">
                Chuẩn bị ngắm pháo hoa rực rỡ nào! 🎆
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
