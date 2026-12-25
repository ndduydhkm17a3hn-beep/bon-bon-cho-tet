"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export interface MobileJoystickProps {
  joystickRef: React.MutableRefObject<{ x: number; y: number }>;
  className?: string;
}

const OUTER_RADIUS = 46;
const MAX_KNOB_TRAVEL = 32;

export function MobileJoystick({
  joystickRef,
  className,
}: MobileJoystickProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const centerRef = useRef<{ cx: number; cy: number }>({ cx: 0, cy: 0 });

  const setKnobVisual = useCallback(
    (dx: number, dy: number, active: boolean) => {
      const knob = knobRef.current;
      if (!knob) return;
      knob.style.transition = active
        ? "none"
        : "transform 180ms cubic-bezier(0.22, 1, 0.36, 1)";
      knob.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    },
    []
  );

  const resetStick = useCallback(() => {
    activePointerIdRef.current = null;
    joystickRef.current.x = 0;
    joystickRef.current.y = 0;
    setKnobVisual(0, 0, false);
  }, [joystickRef, setKnobVisual]);

  useEffect(() => {
    return () => {
      joystickRef.current.x = 0;
      joystickRef.current.y = 0;
    };
  }, [joystickRef]);

  const updateFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const rawDx = clientX - centerRef.current.cx;
      const rawDy = clientY - centerRef.current.cy;
      const dist = Math.hypot(rawDx, rawDy);

      let clampedDx = rawDx;
      let clampedDy = rawDy;
      if (dist > MAX_KNOB_TRAVEL && dist > 0) {
        const scale = MAX_KNOB_TRAVEL / dist;
        clampedDx = rawDx * scale;
        clampedDy = rawDy * scale;
      }

      // Normalize: x right = +1, y forward (up on screen) = +1
      const normX = clampedDx / MAX_KNOB_TRAVEL;
      const normY = -clampedDy / MAX_KNOB_TRAVEL;

      // Tiny deadzone for clean resting feel
      joystickRef.current.x = Math.abs(normX) < 0.06 ? 0 : normX;
      joystickRef.current.y = Math.abs(normY) < 0.06 ? 0 : normY;

      setKnobVisual(clampedDx, clampedDy, true);
    },
    [joystickRef, setKnobVisual]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== null) return;
    e.stopPropagation();

    const pad = padRef.current;
    if (!pad) return;

    const rect = pad.getBoundingClientRect();
    centerRef.current.cx = rect.left + rect.width * 0.5;
    centerRef.current.cy = rect.top + rect.height * 0.5;
    activePointerIdRef.current = e.pointerId;

    try {
      pad.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without pointer capture
    }

    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    const pad = padRef.current;
    if (pad) {
      try {
        if (pad.hasPointerCapture(e.pointerId)) {
          pad.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }
    }
    resetStick();
  };

  return (
    <div
      ref={padRef}
      role="application"
      aria-label="Cần điều khiển lái xe 360 độ"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      style={{
        width: OUTER_RADIUS * 2,
        height: OUTER_RADIUS * 2,
        touchAction: "none",
      }}
      className={cn(
        "relative flex items-center justify-center rounded-full border border-[#FFD166]/45 bg-[#1B1226]/42 shadow-[0_10px_32px_rgba(12,8,20,0.3)] backdrop-blur-xl select-none cursor-grab active:cursor-grabbing",
        className
      )}
    >
      {/* Subtle directional guides */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-2 text-[9px] font-bold text-[#FFFBF0]/55"
      >
        ▲
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2 text-[9px] font-bold text-[#FFFBF0]/55"
      >
        ▼
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-2 text-[9px] font-bold text-[#FFFBF0]/55"
      >
        ◀
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-2 text-[9px] font-bold text-[#FFFBF0]/55"
      >
        ▶
      </span>

      {/* Inner dashed ring */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-11 w-11 rounded-full border border-dashed border-[#FFFBF0]/25"
      />

      {/* Luminous Thumb Knob (moved purely via DOM translate3d, 0 React re-renders) */}
      <div
        ref={knobRef}
        aria-hidden="true"
        style={{
          transform: "translate3d(0px, 0px, 0px)",
          willChange: "transform",
        }}
        className="pointer-events-none flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#FFFBF0]/85 bg-gradient-to-br from-[#FFD166] via-[#FF8C42] to-[#E63946] shadow-[0_6px_18px_rgba(230,57,70,0.45)]"
      >
        <div className="h-3 w-3 rounded-full bg-[#FFFBF0]/85" />
      </div>
    </div>
  );
}
