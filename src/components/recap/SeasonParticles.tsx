"use client";

import React, { useEffect, useMemo, useState } from "react";
import Particles, { initParticlesEngine } from "@tsparticles/react";
import { loadSlim } from "@tsparticles/slim";
import { loadImageShape } from "@tsparticles/shape-image";
import type { ISourceOptions } from "@tsparticles/engine";
import type { SeasonId } from "@/types/recap";
import { getSeasonConfig } from "@/lib/lunar-seasons";

export interface SeasonParticlesProps {
  activeSeason: SeasonId;
  era: "2026" | "2027";
}

let engineInitPromise: Promise<void> | null = null;

function ensureParticlesEngine(): Promise<void> {
  if (!engineInitPromise) {
    engineInitPromise = initParticlesEngine(async (engine) => {
      await loadSlim(engine);
      await loadImageShape(engine);
    });
  }
  return engineInitPromise;
}

export function SeasonParticles({ activeSeason, era }: SeasonParticlesProps) {
  const [engineReady, setEngineReady] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateReduced = () => setReducedMotion(mq.matches);
    updateReduced();

    const updateViewport = () => setIsMobile(window.innerWidth < 768);
    updateViewport();

    mq.addEventListener("change", updateReduced);
    window.addEventListener("resize", updateViewport, { passive: true });

    let cancelled = false;
    if (!mq.matches) {
      void ensureParticlesEngine()
        .then(() => {
          if (!cancelled) setEngineReady(true);
        })
        .catch(() => {
          // Graceful silent fallback if canvas/particles cannot initialize
        });
    }

    return () => {
      cancelled = true;
      mq.removeEventListener("change", updateReduced);
      window.removeEventListener("resize", updateViewport);
    };
  }, []);

  // Re-trigger engine init if user toggles reduced motion off at runtime
  useEffect(() => {
    if (reducedMotion || engineReady) return;
    let cancelled = false;
    void ensureParticlesEngine()
      .then(() => {
        if (!cancelled) setEngineReady(true);
      })
      .catch(() => {
        // Silent fallback
      });
    return () => {
      cancelled = true;
    };
  }, [reducedMotion, engineReady]);

  const seasonConfig = getSeasonConfig(activeSeason);
  const particleAsset =
    era === "2027"
      ? "/particles/hoa-mai.svg"
      : `/particles/${seasonConfig.particleType}.svg`;

  const options = useMemo<ISourceOptions>(() => {
    // Cap strictly <= 12 particles on mobile (<768px) for silky 60fps
    const count = era === "2027" ? (isMobile ? 6 : 10) : isMobile ? 10 : 18;

    return {
      fullScreen: { enable: false },
      fpsLimit: 60,
      detectRetina: true,
      pauseOnBlur: true,
      pauseOnOutsideViewport: true,
      particles: {
        number: {
          value: count,
          density: {
            enable: false,
          },
        },
        shape: {
          type: "image",
          options: {
            image: [
              {
                src: particleAsset,
                width: 64,
                height: 64,
              },
            ],
          },
        },
        opacity: {
          value: era === "2027" ? { min: 0.25, max: 0.55 } : { min: 0.45, max: 0.85 },
        },
        size: {
          value: isMobile ? { min: 10, max: 17 } : { min: 13, max: 22 },
        },
        rotate: {
          value: { min: 0, max: 360 },
          direction: "random",
          animation: {
            enable: true,
            speed: 4,
          },
        },
        wobble: {
          enable: true,
          distance: 8,
          speed: 4,
        },
        move: {
          enable: true,
          direction: "bottom-right",
          speed: era === "2027" ? { min: 0.5, max: 1.1 } : { min: 0.8, max: 1.8 },
          straight: false,
          outModes: {
            default: "out",
          },
        },
      },
      interactivity: {
        events: {
          onHover: { enable: false },
          onClick: { enable: false },
        },
      },
    };
  }, [era, isMobile, particleAsset]);

  if (reducedMotion || !engineReady) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
    >
      <Particles
        id={`season-particles-${era}-${seasonConfig.particleType}`}
        options={options}
        className="h-full w-full"
      />
    </div>
  );
}
