"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { SeasonId } from "@/types/recap";
import {
  STORY_ACTS,
  type JourneyArchetype,
} from "@/data/story-acts";

export interface StoryBeatOverlayProps {
  activeSeason: SeasonId;
  progress: number;
  archetype: JourneyArchetype;
  entered: boolean;
  era: "2026" | "2027";
}

const TITLE_CARD_DURATION_MS = 2600;

export function StoryBeatOverlay({
  activeSeason,
  progress,
  archetype,
  entered,
  era,
}: StoryBeatOverlayProps) {
  const prefersReducedMotion = useReducedMotion();
  const [titleCardSeason, setTitleCardSeason] = useState<SeasonId | null>(null);
  const lastAnnouncedSeasonRef = useRef<SeasonId | null>(null);
  const dismissTimerRef = useRef<number | null>(null);

  const isActive = entered && era === "2026" && progress < 0.86;

  // Trigger brief cinematic Chapter Title Card when entering or crossing into a new Act
  useEffect(() => {
    if (!isActive) {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
      setTitleCardSeason(null);
      if (!entered) {
        lastAnnouncedSeasonRef.current = null;
      }
      return;
    }

    if (lastAnnouncedSeasonRef.current === activeSeason) return;
    lastAnnouncedSeasonRef.current = activeSeason;
    setTitleCardSeason(activeSeason);

    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
    }
    dismissTimerRef.current = window.setTimeout(() => {
      setTitleCardSeason(null);
      dismissTimerRef.current = null;
    }, TITLE_CARD_DURATION_MS);
  }, [activeSeason, entered, isActive]);

  // Guaranteed timer cleanup on unmount
  useEffect(() => {
    return () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
    };
  }, []);

  if (!isActive) {
    return null;
  }

  const act = STORY_ACTS[activeSeason];
  const mappedT = 0.02 + Math.max(0, Math.min(1, progress)) * 0.96;
  const midpoint = (act.rangeStart + act.rangeEnd) * 0.5;
  const beatIndex: 0 | 1 = mappedT >= midpoint ? 1 : 0;
  const currentBeat = act.beats[archetype][beatIndex];
  const titleCardAct = titleCardSeason ? STORY_ACTS[titleCardSeason] : null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-0 z-30 select-none"
    >
      {/* ================= BRIEF CINEMATIC CHAPTER TITLE CARD ================= */}
      <AnimatePresence>
        {titleCardAct && (
          <motion.div
            key={`title-card-${titleCardAct.id}`}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 14, scale: 0.96 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, y: 0, scale: 1 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -12, scale: 1.02 }
            }
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-x-4 top-[19vh] sm:top-[18vh] flex flex-col items-center text-center"
          >
            <div className="rounded-3xl bg-[radial-gradient(ellipse_at_center,rgba(24,14,18,0.52)_0%,rgba(24,14,18,0.22)_62%,transparent_100%)] px-8 py-5 backdrop-blur-[2px]">
              <p className="font-mono text-xs sm:text-sm font-bold tracking-[0.32em] text-[#FFD166] drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
                {titleCardAct.actRoman}
              </p>

              <div
                aria-hidden="true"
                className="mx-auto my-2.5 h-px w-24 sm:w-32 bg-gradient-to-r from-transparent via-[#FFD166] to-transparent"
              />

              <h2 className="font-display text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-[#FFFBF0] drop-shadow-[0_4px_22px_rgba(0,0,0,0.7)]">
                {titleCardAct.actHeading}
              </h2>

              <p className="mt-2 max-w-md text-xs sm:text-sm font-medium italic text-[#FFF3D6]/92 drop-shadow-[0_2px_12px_rgba(0,0,0,0.75)]">
                “{titleCardAct.epigraph}”
              </p>

              <p className="mt-2 font-mono text-[10px] sm:text-[11px] font-semibold tracking-wider text-[#FFD166]/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)]">
                {titleCardAct.landmarksLine}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= MOVIE-SUBTITLE STORY BEAT (Above Bottom Dock) ================= */}
      <div className="fixed inset-x-4 bottom-[5.4rem] sm:bottom-[5.75rem] flex justify-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${activeSeason}-${archetype}-${beatIndex}`}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 10 }
            }
            animate={{ opacity: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -8 }
            }
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-xl rounded-2xl border border-[#FFD166]/30 bg-[#160F1D]/68 px-4 py-2.5 sm:px-6 sm:py-3 text-center shadow-[0_12px_36px_rgba(10,6,18,0.38)] backdrop-blur-md"
          >
            <p className="text-xs sm:text-sm font-medium leading-relaxed text-[#FFFBF0] drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)]">
              <span className="block">{currentBeat.line1}</span>
              <span className="block text-[#FFE5A8]">{currentBeat.line2}</span>
            </p>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
