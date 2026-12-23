"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { motion } from "motion/react";
import { Check, Sparkles, Compass, Images, ChevronDown, ChevronUp, Layers } from "lucide-react";
import type { Chapter, SeasonId } from "@/types/recap";
import type { RecapStats } from "@/lib/lunar-seasons";
import { formatVietnameseDate, getSeasonConfig } from "@/lib/lunar-seasons";
import type { CollectibleId } from "@/data/cultural-collectibles";
import { getCollectibleBySeason } from "@/data/cultural-collectibles";
import { HeritageParallax } from "@/components/recap/HeritageParallax";
import { PolaroidCard } from "@/components/recap/PolaroidCard";
import { cn } from "@/lib/utils";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

function getYearMonthFromIso(isoDate: string): string | null {
  const formatted = formatVietnameseDate(isoDate);
  const match = formatted.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (!match) return null;
  return `${match[3]}-${match[2]}`;
}

export interface SeasonChapterProps {
  chapter: Chapter;
  stats: RecapStats;
  enableTrend2026: boolean;
  collectedIds: CollectibleId[];
  onCollectItem: (id: CollectibleId) => void;
  onInView?: (seasonId: SeasonId) => void;
}

const HORIZONTAL_MODE_LIMIT = 16;
const INITIAL_GRID_COUNT = 12;
const GRID_PAGE_STEP = 12;

const SEASON_BADGE_COLORS: Record<SeasonId, string> = {
  xuan: "bg-[#E63946] text-[#FFFBF0]",
  ha: "bg-[#FF6B2B] text-[#FFFBF0]",
  thu: "bg-[#FFB703] text-[#231F20]",
  dong: "bg-[#1D4E89] text-[#FFFBF0]",
};

export function SeasonChapter({
  chapter,
  stats,
  enableTrend2026,
  collectedIds,
  onCollectItem,
  onInView,
}: SeasonChapterProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const onInViewRef = useRef(onInView);
  onInViewRef.current = onInView;
  const hasPaginatedRef = useRef(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_GRID_COUNT);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    setVisibleCount(INITIAL_GRID_COUNT);
    hasPaginatedRef.current = false;
  }, [chapter.id]);

  const hasMoments = chapter.moments.length > 0;
  const isLargeChapter = chapter.moments.length > HORIZONTAL_MODE_LIMIT;
  const effectiveVisibleCount = isLargeChapter
    ? Math.min(visibleCount, chapter.moments.length)
    : chapter.moments.length;
  const visibleMoments = isLargeChapter
    ? chapter.moments.slice(0, effectiveVisibleCount)
    : chapter.moments;
  const remainingCount = Math.max(0, chapter.moments.length - effectiveVisibleCount);

  const seasonConfig = getSeasonConfig(chapter.id);
  const collectible = getCollectibleBySeason(chapter.id);
  const isCollectibleFound = collectedIds.includes(collectible.id);
  const isHiddenEggCollected = collectedIds.includes("quat-giay-to-he");

  // Refresh downstream ScrollTriggers cleanly whenever grid pagination changes height
  useEffect(() => {
    if (!isLargeChapter || !hasPaginatedRef.current) return;
    const rafId = window.requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [effectiveVisibleCount, isLargeChapter]);

  useGSAP(
    () => {
      if (!hasMoments || !sectionRef.current) return;

      const sectionEl = sectionRef.current;

      // Active season tracking across all viewports and both layout modes
      ScrollTrigger.create({
        trigger: sectionEl,
        start: "top 55%",
        end: "bottom 45%",
        onEnter: () => onInViewRef.current?.(chapter.id),
        onEnterBack: () => onInViewRef.current?.(chapter.id),
      });

      const mm = gsap.matchMedia();

      if (isLargeChapter) {
        // Large chapters (> 16 photos): lightweight single-container reveal (no horizontal pin)
        mm.add("(prefers-reduced-motion: no-preference)", () => {
          const gridEl = sectionEl.querySelector(".polaroid-grid-container");
          if (gridEl) {
            gsap.fromTo(
              gridEl,
              { opacity: 0, y: 20 },
              {
                opacity: 1,
                y: 0,
                duration: 0.5,
                ease: "power2.out",
                scrollTrigger: {
                  trigger: sectionEl,
                  start: "top 80%",
                  once: true,
                },
              }
            );
          }
        });

        return () => {
          mm.revert();
        };
      }

      // Desktop (>= 768px) with motion enabled & <= 16 photos: clean pinned horizontal scrub
      mm.add(
        "(min-width: 768px) and (prefers-reduced-motion: no-preference)",
        () => {
          const trackEl = trackRef.current;
          const viewportEl = viewportRef.current;
          if (!trackEl || !viewportEl) return;

          const getDistance = () => {
            const available = viewportEl.clientWidth;
            const total = trackEl.scrollWidth;
            return Math.max(0, total - available + 64);
          };

          const initialDistance = getDistance();

          if (initialDistance > 24) {
            const tl = gsap.timeline({
              scrollTrigger: {
                trigger: sectionEl,
                start: "top top",
                end: () => `+=${Math.max(480, getDistance() * 1.1)}`,
                pin: true,
                pinSpacing: true,
                scrub: 0.75,
                anticipatePin: 1,
                invalidateOnRefresh: true,
              },
            });

            tl.to(
              trackEl,
              {
                x: () => -getDistance(),
                ease: "none",
              },
              0
            );

            // Subtle parallax drift on architectural landmark layer
            const heritageEl = sectionEl.querySelector(".heritage-bg-layer");
            if (heritageEl) {
              tl.to(
                heritageEl,
                {
                  x: -48,
                  ease: "none",
                },
                0
              );
            }
          } else {
            // Fewer cards fitting neatly on desktop: crisp bouncy reveal without empty pin
            gsap.fromTo(
              ".polaroid-slot",
              { opacity: 0, y: 28, scale: 0.96 },
              {
                opacity: 1,
                y: 0,
                scale: 1,
                duration: 0.65,
                stagger: 0.1,
                ease: "back.out(1.4)",
                scrollTrigger: {
                  trigger: sectionEl,
                  start: "top 75%",
                  once: true,
                },
              }
            );
          }
        }
      );

      // Mobile (< 768px) & <= 16 photos: NO horizontal pinning (native snap carousel + bouncy entrance)
      mm.add(
        "(max-width: 767px) and (prefers-reduced-motion: no-preference)",
        () => {
          gsap.fromTo(
            ".polaroid-slot",
            { opacity: 0, y: 24, scale: 0.95 },
            {
              opacity: 1,
              y: 0,
              scale: 1,
              duration: 0.55,
              stagger: 0.08,
              ease: "back.out(1.4)",
              scrollTrigger: {
                trigger: sectionEl,
                start: "top 80%",
                once: true,
              },
            }
          );
        }
      );

      return () => {
        mm.revert();
      };
    },
    {
      scope: sectionRef,
      dependencies: [chapter.id, chapter.moments.length, hasMoments, isLargeChapter],
    }
  );

  const handleLoadMore = () => {
    hasPaginatedRef.current = true;
    setVisibleCount((prev) =>
      Math.min(chapter.moments.length, prev + GRID_PAGE_STEP)
    );
  };

  const handleShowAll = () => {
    hasPaginatedRef.current = true;
    setVisibleCount(chapter.moments.length);
  };

  const handleCollapseGrid = () => {
    hasPaginatedRef.current = true;
    setVisibleCount(INITIAL_GRID_COUNT);
    sectionRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start",
    });
  };

  if (!hasMoments) {
    return null;
  }

  return (
    <section
      ref={sectionRef}
      id={`chapter-${chapter.id}`}
      data-season={chapter.id}
      style={{ backgroundColor: seasonConfig.bgTintVar }}
      className="relative w-full md:min-h-screen flex flex-col justify-between overflow-hidden border-b-2 border-[#231F20]/15 pt-16 pb-20 md:pt-14 md:pb-24"
    >
      {/* ================= TOP HEADER + DEDICATED COLLECTIBLE MARGIN ================= */}
      <div className="relative z-20 mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          {/* Chapter Title & Cultural Landmark Tag */}
          <div className="max-w-2xl">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center rounded-full border-2 border-[#231F20] px-3 py-0.5 text-xs font-extrabold uppercase tracking-wide shadow-festive-sm",
                  SEASON_BADGE_COLORS[chapter.id]
                )}
              >
                {seasonConfig.roman}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#231F20]/20 bg-white/80 px-2.5 py-0.5 text-xs font-semibold text-[#5C534E]">
                <Compass className="h-3.5 w-3.5 text-[#1D4E89]" />
                {seasonConfig.heritageName}
              </span>
              {isLargeChapter && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#231F20]/25 bg-[#FFF4DA] px-2.5 py-0.5 text-xs font-extrabold text-[#E63946] tabular-nums">
                  <Images className="h-3.5 w-3.5" />
                  {chapter.moments.length} khoảnh khắc
                </span>
              )}
            </div>

            <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[#231F20]">
              {chapter.title}
            </h2>
            {chapter.subtitle && (
              <p className="mt-1 text-sm sm:text-base font-medium text-[#5C534E]">
                {chapter.subtitle}
              </p>
            )}
          </div>

          {/* Dedicated Roadside Cultural Collectible Slot (NEVER overlaps Polaroids) */}
          <div className="shrink-0 self-start md:self-end">
            {isCollectibleFound ? (
              <div className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#1B998B] bg-[#1B998B]/12 px-3.5 py-2 text-xs sm:text-sm font-bold text-[#14746F]">
                <span aria-hidden="true" className="text-lg">
                  {collectible.emoji}
                </span>
                <span>{collectible.name}</span>
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#1B998B] text-[#FFFBF0]">
                  <Check className="h-3.5 w-3.5" />
                </span>
              </div>
            ) : (
              <motion.button
                type="button"
                onClick={() => onCollectItem(collectible.id)}
                animate={prefersReducedMotion ? undefined : { y: [0, -5, 0] }}
                transition={{
                  duration: 2.6,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                whileHover={prefersReducedMotion ? undefined : { scale: 1.05 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.93 }}
                aria-label={`Nhặt món đồ văn hóa ven đường: ${collectible.name}`}
                className="group inline-flex cursor-pointer items-center gap-2.5 rounded-2xl border-2 border-[#231F20] bg-[#FFFBF0] px-3.5 py-2 text-left text-[#231F20] shadow-festive-sm transition-colors hover:bg-[#FFF4DA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E63946]"
              >
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#231F20]/20 text-xl"
                  style={{ backgroundColor: `${collectible.accentColor}22` }}
                >
                  {collectible.emoji}
                </span>
                <div className="flex flex-col leading-tight">
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#E63946]">
                    <Sparkles className="h-3 w-3" />
                    Quà ven đường • Nhặt ngay
                  </span>
                  <span className="text-xs sm:text-sm font-extrabold text-[#231F20]">
                    {collectible.name}
                  </span>
                </div>
              </motion.button>
            )}
          </div>
        </div>
      </div>

      {/* ================= POLAROID PHOTO HERO GALLERY ================= */}
      {isLargeChapter ? (
        <div className="polaroid-grid-container relative z-20 my-6 md:my-8 mx-auto w-full max-w-[1380px] px-5 sm:px-8 pt-4 pb-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8 justify-items-center items-start">
            {visibleMoments.map((moment, idx) => {
              const momentMonth = getYearMonthFromIso(moment.takenAt);
              const isBusiestMonth =
                Boolean(stats.busiestMonth) &&
                stats.busiestMonthCount >= 2 &&
                momentMonth === stats.busiestMonth;
              const isLatestMoment = stats.latestMomentId === moment.id;
              const isHiddenEgg = stats.hiddenEggMomentId === moment.id;

              return (
                <div
                  key={moment.id}
                  className="w-full max-w-[316px] [&>div]:max-w-full"
                >
                  <PolaroidCard
                    moment={moment}
                    index={idx}
                    enableTrend2026={enableTrend2026}
                    isBusiestMonth={isBusiestMonth}
                    isLatestMoment={isLatestMoment}
                    isHiddenEgg={isHiddenEgg}
                    isHiddenEggCollected={isHiddenEggCollected}
                    onCollectHiddenEgg={() => onCollectItem("quat-giay-to-he")}
                  />
                </div>
              );
            })}
          </div>

          {/* Incremental Grid Pagination Controls */}
          <div className="mt-10 flex flex-col items-center gap-3">
            <p className="rounded-full border border-[#231F20]/20 bg-white/85 px-3.5 py-1 text-xs font-bold text-[#5C534E] tabular-nums">
              Đang hiển thị {effectiveVisibleCount} / {chapter.moments.length} khoảnh khắc • Chạm ảnh bất kỳ để lật
            </p>

            {remainingCount > 0 ? (
              <div className="flex flex-wrap items-center justify-center gap-3">
                <motion.button
                  type="button"
                  onClick={handleLoadMore}
                  whileHover={prefersReducedMotion ? undefined : { scale: 1.04, y: -2 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                  transition={{ type: "spring", stiffness: 320, damping: 22 }}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full border-2 border-[#231F20] bg-[#E63946] px-5 py-2.5 font-display text-sm sm:text-base font-extrabold text-[#FFFBF0] shadow-festive transition-colors hover:bg-[#D62839] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB703]"
                >
                  <ChevronDown className="h-4 w-4" />
                  <span>Xem thêm ảnh (còn {remainingCount} khoảnh khắc)</span>
                </motion.button>

                <motion.button
                  type="button"
                  onClick={handleShowAll}
                  whileHover={prefersReducedMotion ? undefined : { scale: 1.04, y: -2 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                  transition={{ type: "spring", stiffness: 320, damping: 22 }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border-2 border-[#231F20] bg-[#FFFBF0] px-4 py-2.5 text-xs sm:text-sm font-extrabold text-[#231F20] shadow-festive-sm transition-colors hover:bg-[#FFF4DA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E63946]"
                >
                  <Layers className="h-4 w-4 text-[#1D4E89]" />
                  <span>Xem tất cả</span>
                </motion.button>
              </div>
            ) : (
              <motion.button
                type="button"
                onClick={handleCollapseGrid}
                whileHover={prefersReducedMotion ? undefined : { scale: 1.04 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                transition={{ type: "spring", stiffness: 320, damping: 22 }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border-2 border-[#231F20] bg-[#FFFBF0] px-4 py-2 text-xs sm:text-sm font-extrabold text-[#231F20] shadow-festive-sm transition-colors hover:bg-[#FFF4DA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E63946]"
              >
                <ChevronUp className="h-4 w-4 text-[#E63946]" />
                <span>Thu gọn về {INITIAL_GRID_COUNT} ảnh</span>
              </motion.button>
            )}
          </div>
        </div>
      ) : (
        <div
          ref={viewportRef}
          className="relative z-20 my-6 md:my-8 w-full overflow-hidden"
        >
          <div
            ref={trackRef}
            className={cn(
              "flex items-start gap-6 sm:gap-8 px-5 sm:px-8 md:px-14 pt-6 pb-8",
              // Mobile: smooth native horizontal snap carousel (zero scroll-jacking)
              "overflow-x-auto snap-x snap-mandatory scroll-px-5 md:overflow-visible md:snap-none md:w-max"
            )}
          >
            {visibleMoments.map((moment, idx) => {
              const momentMonth = getYearMonthFromIso(moment.takenAt);
              const isBusiestMonth =
                Boolean(stats.busiestMonth) &&
                stats.busiestMonthCount >= 2 &&
                momentMonth === stats.busiestMonth;
              const isLatestMoment = stats.latestMomentId === moment.id;
              const isHiddenEgg = stats.hiddenEggMomentId === moment.id;

              return (
                <div
                  key={moment.id}
                  className="polaroid-slot snap-center shrink-0 w-[82vw] max-w-[320px] md:w-auto"
                >
                  <PolaroidCard
                    moment={moment}
                    index={idx}
                    enableTrend2026={enableTrend2026}
                    isBusiestMonth={isBusiestMonth}
                    isLatestMoment={isLatestMoment}
                    isHiddenEgg={isHiddenEgg}
                    isHiddenEggCollected={isHiddenEggCollected}
                    onCollectHiddenEgg={() => onCollectItem("quat-giay-to-he")}
                  />
                </div>
              );
            })}
          </div>

          {/* Mobile swipe cue */}
          {chapter.moments.length > 1 && (
            <p className="mt-0.5 text-center text-xs font-semibold text-[#5C534E]/80 md:hidden">
              ← Vuốt ngang để xem {chapter.moments.length} khoảnh khắc • Chạm ảnh để lật →
            </p>
          )}
        </div>
      )}

      {/* ================= CULTURAL HERITAGE HORIZON & STREET SIGNS ================= */}
      <div className="relative z-10 w-full mt-auto">
        <HeritageParallax
          seasonId={chapter.id}
          enableTrend2026={enableTrend2026}
        />
      </div>
    </section>
  );
}
