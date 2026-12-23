"use client";

import { useId } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Check, Sparkles, X } from "lucide-react";
import { MANIFEST_PRESETS } from "@/data/trends-2026";
import { cn } from "@/lib/utils";

export interface ManifestStationProps {
  enableTrend2026: boolean;
  value: string;
  onChange: (val: string) => void;
}

const MAX_MANIFEST_LENGTH = 60;

export function ManifestStation({
  enableTrend2026,
  value,
  onChange,
}: ManifestStationProps) {
  const inputId = useId();
  const prefersReducedMotion = useReducedMotion();
  const presets = MANIFEST_PRESETS[enableTrend2026 ? "trend" : "classic"];

  const heading = enableTrend2026
    ? "Trạm Manifest Đinh Mùi 2027"
    : "Điều ước đầu năm 2027";

  const subcopy = enableTrend2026
    ? "Chọn nhanh một tín hiệu vũ trụ hoặc tự viết ước nguyện để thả lên bầu trời đêm Giao thừa."
    : "Chọn nhanh một lời chúc lành hoặc tự viết điều ước để thả lên bầu trời đêm Giao thừa.";

  const handleSelectPreset = (preset: string) => {
    const trimmed = preset.slice(0, MAX_MANIFEST_LENGTH);
    onChange(value === trimmed ? "" : trimmed);
  };

  return (
    <div className="w-full rounded-[24px] border border-[#231F20]/10 bg-[#FFFBF0]/82 p-4 sm:p-5 text-left text-[#231F20] shadow-[0_12px_36px_rgba(35,20,10,0.08)] backdrop-blur-xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-display text-lg sm:text-xl font-extrabold tracking-tight text-[#231F20]">
            <Sparkles className="h-4 w-4 shrink-0 text-[#E63946]" aria-hidden="true" />
            <span>{heading}</span>
          </h3>
          <p className="mt-0.5 text-xs sm:text-sm text-[#5C534E] leading-relaxed">
            {subcopy}
          </p>
        </div>
      </div>

      {/* Quick-pick glass chips */}
      <div
        className="mt-3.5 flex flex-wrap gap-1.5 sm:gap-2"
        role="group"
        aria-label={heading}
      >
        {presets.map((preset) => {
          const isSelected = value === preset;
          return (
            <motion.button
              key={preset}
              type="button"
              onClick={() => handleSelectPreset(preset)}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              transition={{ type: "spring", stiffness: 360, damping: 24 }}
              aria-pressed={isSelected}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                isSelected
                  ? "border-[#E63946] bg-[#E63946] text-[#FFFBF0] shadow-[0_6px_18px_rgba(230,57,70,0.28)]"
                  : "border-[#231F20]/12 bg-white/80 text-[#231F20] hover:border-[#E63946]/45 hover:bg-white"
              )}
            >
              {isSelected && (
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{preset}</span>
            </motion.button>
          );
        })}
      </div>

      {/* Custom 1-line input */}
      <div className="mt-3.5">
        <label htmlFor={inputId} className="sr-only">
          Tự viết điều ước đầu năm (tối đa {MAX_MANIFEST_LENGTH} ký tự)
        </label>
        <div className="relative flex items-center">
          <input
            id={inputId}
            type="text"
            maxLength={MAX_MANIFEST_LENGTH}
            value={value}
            onChange={(e) =>
              onChange(e.target.value.slice(0, MAX_MANIFEST_LENGTH))
            }
            placeholder={
              enableTrend2026
                ? "Hoặc tự viết: 2027 ví dày, deadline tự né..."
                : "Hoặc tự viết điều ước ngắn cho năm mới..."
            }
            className="w-full rounded-2xl border border-[#231F20]/15 bg-white/90 px-4 py-2.5 pr-20 text-sm font-medium text-[#231F20] placeholder:text-[#5C534E]/60 transition-colors focus:border-[#E63946] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E63946]/20"
          />

          <div className="absolute right-3 flex items-center gap-1.5">
            {value.length > 0 && (
              <button
                type="button"
                onClick={() => onChange("")}
                aria-label="Xóa điều ước"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#231F20]/8 text-[#5C534E] hover:bg-[#E63946] hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            <span
              className={cn(
                "font-mono text-[11px] font-semibold tabular-nums",
                value.length >= MAX_MANIFEST_LENGTH
                  ? "text-[#E63946]"
                  : "text-[#5C534E]/80"
              )}
            >
              {value.length}/{MAX_MANIFEST_LENGTH}
            </span>
          </div>
        </div>
      </div>

      {value.trim().length > 0 && (
        <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-[#FFB703]/16 px-3 py-1.5 text-xs text-[#231F20]">
          <span aria-hidden="true">🏮</span>
          <p className="truncate">
            <span className="font-semibold text-[#C1121F]">
              Đèn trời 00:00:{" "}
            </span>
            <span className="italic">“{value.trim()}”</span>
          </p>
        </div>
      )}
    </div>
  );
}
