"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import NumberFlow from "@number-flow/react";
import { Volume2, VolumeX, Megaphone } from "lucide-react";
import type { OutfitType, VehicleType } from "@/types/recap";
import { VehicleIllustration } from "@/components/recap/DongHoStickers";
import { cn } from "@/lib/utils";

export interface RoadProgressBarProps {
  progress: number;
  velocity: number;
  vehicle: VehicleType;
  outfit: OutfitType;
  isMuted: boolean;
  onToggleMute: () => void;
  onHonk: () => void;
}

export function RoadProgressBar({
  progress,
  velocity,
  vehicle,
  outfit,
  isMuted,
  onToggleMute,
  onHonk,
}: RoadProgressBarProps) {
  const [showBeepBubble, setShowBeepBubble] = useState(false);
  const beepTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (beepTimerRef.current !== null) {
        window.clearTimeout(beepTimerRef.current);
      }
    };
  }, []);

  const clampedProgress = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const odoKm = Math.round(clampedProgress * 2026);
  const absVel = Number.isFinite(velocity) ? Math.abs(velocity) : 0;
  const tiltDeg = Math.max(-7, Math.min(7, -(Number.isFinite(velocity) ? velocity : 0) * 0.45));

  const handleHonkClick = () => {
    setShowBeepBubble(true);
    onHonk();
    if (beepTimerRef.current !== null) {
      window.clearTimeout(beepTimerRef.current);
    }
    beepTimerRef.current = window.setTimeout(() => setShowBeepBubble(false), 620);
  };

  return (
    <div
      role="region"
      aria-label="Thanh tiến độ hành trình năm 2026"
      className="fixed bottom-3 left-1/2 z-40 w-[calc(100%-1.25rem)] max-w-2xl -translate-x-1/2"
    >
      <div className="flex items-center gap-2 sm:gap-3 rounded-full border-2 border-[#231F20] bg-[#FFFBF0]/95 px-3 py-1.5 sm:px-4 sm:py-2 text-[#231F20] shadow-festive backdrop-blur-md">
        {/* Left: ODO 0000 -> 2026 km */}
        <div className="flex shrink-0 flex-col items-start leading-none">
          <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#5C534E]">
            ODO 2026
          </span>
          <div className="flex items-baseline gap-0.5 font-mono text-sm sm:text-base font-bold tabular-nums text-[#E63946]">
            <NumberFlow
              value={odoKm}
              format={{ minimumIntegerDigits: 4, useGrouping: false }}
            />
            <span className="text-[10px] font-sans font-semibold text-[#5C534E]">
              km
            </span>
          </div>
        </div>

        {/* Center: Dashed Highway Track + Moving Vehicle (GPU transform-only) */}
        <div className="relative flex-1 h-10 flex items-center select-none">
          {/* Road Surface */}
          <div className="relative w-full h-3 rounded-full bg-[#FFF4DA] border border-[#231F20]/25 overflow-hidden">
            {/* Progress fill using scaleX transform */}
            <div
              className="h-full w-full origin-left bg-[#FFB703]/45"
              style={{
                transform: `scaleX(${clampedProgress})`,
                willChange: "transform",
              }}
            />
            {/* Dashed road centerline */}
            <div className="pointer-events-none absolute inset-x-2 top-1/2 -translate-y-1/2 border-t-2 border-dashed border-[#231F20]/35" />
          </div>

          {/* Start / End Milestone Dots */}
          <span className="pointer-events-none absolute left-0.5 -bottom-0.5 text-[9px] font-mono font-bold text-[#5C534E]">
            01
          </span>
          <span className="pointer-events-none absolute right-0.5 -bottom-0.5 text-[9px] font-mono font-bold text-[#E63946]">
            27
          </span>

          {/* Sliding Vehicle Container: pure GPU translate3d across available track */}
          <div className="pointer-events-none absolute inset-y-0 left-0 right-11 flex items-center">
            <div
              className="w-full"
              style={{
                transform: `translate3d(${clampedProgress * 100}%, 0, 0)`,
                willChange: "transform",
              }}
            >
              <div
                className="relative w-12 -mt-2 transition-transform duration-150 ease-out"
                style={{
                  transform: `rotate(${tiltDeg}deg)`,
                }}
              >
                <AnimatePresence>
                  {showBeepBubble && (
                    <motion.span
                      initial={{ opacity: 0, y: 4, scale: 0.6 }}
                      animate={{ opacity: 1, y: -14, scale: 1 }}
                      exit={{ opacity: 0, y: -20, scale: 0.8 }}
                      transition={{ type: "spring", stiffness: 360, damping: 20 }}
                      className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#231F20] bg-[#FFB703] px-1.5 py-0.5 text-[10px] font-extrabold text-[#231F20]"
                    >
                      Bíp bíp!
                    </motion.span>
                  )}
                </AnimatePresence>
                <VehicleIllustration
                  vehicle={vehicle}
                  outfit={outfit}
                  tilted={absVel > 2.5}
                  className="h-9 w-12"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right: Horn "Bíp!" + Mute Toggle */}
        <div className="flex shrink-0 items-center gap-1.5">
          <motion.button
            type="button"
            onClick={handleHonkClick}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.92 }}
            transition={{ type: "spring", stiffness: 360, damping: 20 }}
            aria-label="Bấm còi xe"
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border-2 border-[#231F20] bg-[#FFB703] px-2.5 py-1 text-xs font-extrabold text-[#231F20] shadow-festive-sm hover:bg-[#FFCA3A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E63946]"
          >
            <Megaphone className="h-3.5 w-3.5" />
            <span>Bíp!</span>
          </motion.button>

          <motion.button
            type="button"
            onClick={onToggleMute}
            whileTap={{ scale: 0.92 }}
            aria-label={isMuted ? "Bật âm thanh" : "Tắt âm thanh"}
            aria-pressed={isMuted}
            className={cn(
              "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-[#231F20] shadow-festive-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E63946]",
              isMuted
                ? "bg-[#FFF4DA] text-[#5C534E]"
                : "bg-[#1B998B] text-[#FFFBF0]"
            )}
          >
            {isMuted ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </motion.button>
        </div>
      </div>
    </div>
  );
}
