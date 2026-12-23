"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import confetti from "canvas-confetti";
import { Sparkles, ArrowRight, Volume2 } from "lucide-react";
import type { OutfitType, RecapData, VehicleType } from "@/types/recap";
import { audioManager } from "@/lib/audio-manager";
import {
  DongHoSticker,
  DongSonDrumRing,
  VehicleIllustration,
} from "@/components/recap/DongHoStickers";
import { cn } from "@/lib/utils";

export interface IntroGateProps {
  data: RecapData;
  onEnter: () => void;
}

const PENNANT_COLORS = [
  "#E63946",
  "#FFB703",
  "#1B998B",
  "#FF6B2B",
  "#1D4E89",
  "#E63946",
  "#FFB703",
  "#1B998B",
  "#FF6B2B",
  "#1D4E89",
  "#E63946",
  "#FFB703",
];

const OUTFIT_LABELS: Record<OutfitType, string> = {
  "ao-dai": "Áo dài",
  "co-phuc": "Nhật Bình",
  "ao-ba-ba": "Áo bà ba",
};

const VEHICLE_LABELS: Record<VehicleType, string> = {
  "xe-may": "Xe máy chở đào",
  "o-to": "Ô tô chở quất",
};

const OUTFIT_ORDER: OutfitType[] = ["ao-dai", "co-phuc", "ao-ba-ba"];

export function IntroGate({ data, onEnter }: IntroGateProps) {
  const [previewVehicle, setPreviewVehicle] = useState<VehicleType>(data.vehicle);
  const [previewOutfit, setPreviewOutfit] = useState<OutfitType>(data.outfit);
  const [isRevving, setIsRevving] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const revTimerRef = useRef<number | null>(null);
  const enterTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (revTimerRef.current !== null) window.clearTimeout(revTimerRef.current);
      if (enterTimerRef.current !== null) window.clearTimeout(enterTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setPreviewVehicle(data.vehicle);
    setPreviewOutfit(data.outfit);
  }, [data.vehicle, data.outfit]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const handleToggleVehicle = () => {
    setPreviewVehicle((prev) => (prev === "xe-may" ? "o-to" : "xe-may"));
    setIsRevving(true);
    if (revTimerRef.current !== null) window.clearTimeout(revTimerRef.current);
    revTimerRef.current = window.setTimeout(() => setIsRevving(false), 320);
  };

  const handleCycleOutfit = () => {
    setPreviewOutfit((prev) => {
      const idx = OUTFIT_ORDER.indexOf(prev);
      return OUTFIT_ORDER[(idx + 1) % OUTFIT_ORDER.length];
    });
  };

  const handleEnter = () => {
    if (isLeaving) return;
    setIsLeaving(true);
    setIsRevving(true);

    audioManager.unlockAndStart();

    if (!prefersReducedMotion) {
      try {
        void confetti({
          particleCount: 55,
          spread: 75,
          origin: { y: 0.68 },
          colors: ["#E63946", "#FFB703", "#FF6B2B", "#1B998B", "#FF8FA3"],
          disableForReducedMotion: true,
        });
      } catch {
        // Ignore confetti failures on unsupported canvas
      }
    }

    const delayMs = prefersReducedMotion ? 60 : 480;
    if (enterTimerRef.current !== null) window.clearTimeout(enterTimerRef.current);
    enterTimerRef.current = window.setTimeout(() => {
      onEnter();
    }, delayMs);
  };

  return (
    <motion.section
      initial={false}
      animate={
        isLeaving
          ? { y: "-105%", opacity: 0.92 }
          : { y: "0%", opacity: 1 }
      }
      transition={{
        duration: prefersReducedMotion ? 0.12 : 0.52,
        ease: [0.22, 1, 0.36, 1],
      }}
      aria-label="Cổng vào hành trình Bon Bon Chở Tết"
      className="fixed inset-0 z-50 flex flex-col items-center justify-between overflow-y-auto bg-[#FFFBF0] text-[#231F20]"
    >
      {/* Subtle rotating Đông Sơn Bronze Drum watermark */}
      <div className="pointer-events-none fixed inset-0 flex items-center justify-center overflow-hidden">
        <DongSonDrumRing className="h-[540px] w-[540px] sm:h-[680px] sm:w-[680px] text-[#FFB703] opacity-[0.14]" />
      </div>

      {/* Top Festive Triangular Pennant Bunting (Cờ dây hội chợ Tết) */}
      <div className="relative z-10 w-full overflow-hidden pt-0">
        <svg
          viewBox="0 0 1200 72"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="h-12 sm:h-16 w-full"
        >
          <path
            d="M -10 8 Q 300 40 600 16 T 1210 12"
            fill="none"
            stroke="#231F20"
            strokeWidth="3"
          />
          {PENNANT_COLORS.map((color, idx) => {
            const x = idx * 100 + 20;
            const yOffset = idx % 2 === 0 ? 18 : 24;
            return (
              <polygon
                key={idx}
                points={`${x},${yOffset} ${x + 68},${yOffset - 2} ${x + 34},${yOffset + 40}`}
                fill={color}
                stroke="#231F20"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
            );
          })}
        </svg>
      </div>

      {/* Main Centered Invitation Content */}
      <div className="relative z-10 mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-5 py-4 text-center">
        {/* Decorative Đông Hồ folk stickers in corners (desktop) */}
        <DongHoSticker
          variant="ngua"
          className="pointer-events-none hidden sm:block absolute -left-8 top-10 h-16 w-16 -rotate-12 opacity-90"
        />
        <DongHoSticker
          variant="hoa-dao"
          className="pointer-events-none hidden sm:block absolute -right-8 top-12 h-16 w-16 rotate-12 opacity-90"
        />

        {/* Season Pill Badge */}
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border-2 border-[#231F20] bg-[#FFF4DA] px-4 py-1 text-xs sm:text-sm font-bold tracking-wide text-[#231F20] shadow-festive-sm">
          <Sparkles className="h-3.5 w-3.5 text-[#E63946]" />
          <span>BÍNH NGỌ 2026 → ĐINH MÙI 2027</span>
        </div>

        {/* Interactive Vehicle + Outfit Showcase */}
        <div className="relative my-2 flex flex-col items-center">
          <motion.button
            type="button"
            onClick={handleToggleVehicle}
            whileHover={prefersReducedMotion ? undefined : { scale: 1.04 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
            transition={{ type: "spring", stiffness: 320, damping: 22 }}
            aria-label="Chạm vào xe để đổi thử xe máy hoặc ô tô"
            className="group relative cursor-pointer rounded-3xl border-2 border-[#231F20] bg-[#FFF4DA]/90 px-6 py-3 shadow-festive focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E63946]"
          >
            <VehicleIllustration
              vehicle={previewVehicle}
              outfit={previewOutfit}
              tilted={isRevving}
              className="h-32 w-48 sm:h-40 sm:w-60"
            />
            <span className="mt-1 inline-block rounded-full bg-[#231F20] px-2.5 py-0.5 text-[11px] font-semibold text-[#FFFBF0]">
              Chạm xe để thử đổi dáng!
            </span>
          </motion.button>

          {/* Playful Local Preview Switcher Pills */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleToggleVehicle}
              className={cn(
                "cursor-pointer rounded-full border-2 border-[#231F20] bg-white px-3 py-1 text-xs font-bold text-[#231F20] transition-transform hover:-translate-y-0.5 active:translate-y-0 shadow-festive-sm"
              )}
            >
              🛵 {VEHICLE_LABELS[previewVehicle]}
            </button>
            <button
              type="button"
              onClick={handleCycleOutfit}
              className={cn(
                "cursor-pointer rounded-full border-2 border-[#231F20] bg-white px-3 py-1 text-xs font-bold text-[#231F20] transition-transform hover:-translate-y-0.5 active:translate-y-0 shadow-festive-sm"
              )}
            >
              👘 {OUTFIT_LABELS[previewOutfit]}
            </button>
          </div>
        </div>

        {/* Owner Title */}
        <h1 className="mt-4 font-display text-3xl sm:text-5xl font-extrabold leading-tight tracking-tight text-[#231F20]">
          Bon Bon Chở Tết
          <span className="mt-1 block text-xl sm:text-2xl font-bold text-[#E63946]">
            cùng {data.ownerName}
          </span>
        </h1>

        {/* Intro Message */}
        <p className="mt-3 max-w-md rounded-2xl border-2 border-[#231F20]/15 bg-white/85 px-4 py-3 text-sm sm:text-base leading-relaxed text-[#5C534E]">
          {data.introMessage}
        </p>

        {/* Bouncy Spring Primary CTA */}
        <motion.button
          type="button"
          onClick={handleEnter}
          disabled={isLeaving}
          whileHover={prefersReducedMotion ? undefined : { scale: 1.04, y: -2 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.96, y: 1 }}
          transition={{ type: "spring", stiffness: 320, damping: 22 }}
          className="mt-6 inline-flex cursor-pointer items-center gap-2.5 rounded-full border-2 border-[#231F20] bg-[#E63946] px-7 py-3.5 font-display text-lg sm:text-xl font-extrabold text-[#FFFBF0] shadow-festive transition-colors hover:bg-[#D62839] disabled:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFB703]"
        >
          <span>Vặn ga mở năm 2026</span>
          <ArrowRight className="h-5 w-5" />
        </motion.button>

        {/* Gentle Audio Hint */}
        <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#5C534E]">
          <Volume2 className="h-3.5 w-3.5 text-[#1B998B]" />
          <span>Mở nhạc xuân nhẹ nhàng • Cuộn để ngắm lại hành trình 4 mùa</span>
        </p>
      </div>

      {/* Bottom Road Strip Accent */}
      <div className="relative z-10 w-full border-t-2 border-[#231F20] bg-[#FFF4DA] py-2 text-center text-xs font-semibold text-[#5C534E]">
        Chợ Hoa Nắng Sớm • Khởi hành từ Mùng 1 Bính Ngọ đến 00:00 Đinh Mùi
      </div>
    </motion.section>
  );
}
