"use client";

import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type {
  Moment,
  OutfitType,
  RecapData,
  VehicleType,
} from "@/types/recap";
import type { RecapStats } from "@/lib/lunar-seasons";
import type { CollectibleId } from "@/data/cultural-collectibles";
import { createRoadCurve } from "@/components/recap/three/roadCurve";
import { TetSkyAndAtmosphere } from "@/components/recap/three/TetSkyAndAtmosphere";
import { TetVehicle3D } from "@/components/recap/three/TetVehicle3D";
import { TetLandmarks3D } from "@/components/recap/three/TetLandmarks3D";
import { PhotoGallery3D } from "@/components/recap/three/PhotoMonolith3D";
import { Fireworks3D } from "@/components/recap/three/Fireworks3D";

export interface TetWorldCanvasProps {
  data: RecapData;
  stats: RecapStats;
  entered: boolean;
  era: "2026" | "2027";
  progressRef: React.MutableRefObject<number>;
  velocityRef: React.MutableRefObject<number>;
  vehicle: VehicleType;
  outfit: OutfitType;
  honkCount: number;
  collectedIds: CollectibleId[];
  burstRequest: { id: number; x: number; y: number } | null;
  onCollectItem: (id: CollectibleId) => void;
  onSelectMoment: (moment: Moment) => void;
  onSkyClick?: (ndcX: number, ndcY: number) => void;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface CameraRigProps {
  curve: THREE.CatmullRomCurve3;
  entered: boolean;
  era: "2026" | "2027";
  progressRef: React.MutableRefObject<number>;
  velocityRef: React.MutableRefObject<number>;
  reducedMotion: boolean;
}

function CameraRig({
  curve,
  entered,
  era,
  progressRef,
  velocityRef,
  reducedMotion,
}: CameraRigProps) {
  const { camera } = useThree();
  const initializedRef = useRef(false);

  // Pre-allocated scratch vectors — ZERO allocations inside useFrame
  const scratch = useMemo(
    () => ({
      up: new THREE.Vector3(0, 1, 0),
      point: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      drivePos: new THREE.Vector3(),
      driveLook: new THREE.Vector3(),
      plazaOrigin: new THREE.Vector3(),
      plazaTangent: new THREE.Vector3(),
      plazaRight: new THREE.Vector3(),
      plazaPos: new THREE.Vector3(),
      plazaLook: new THREE.Vector3(),
      desiredPos: new THREE.Vector3(),
      desiredLook: new THREE.Vector3(),
      currentLook: new THREE.Vector3(),
    }),
    []
  );

  // Precompute Trống Đồng Plaza anchor at t = 0.98
  useEffect(() => {
    curve.getPointAt(0.98, scratch.plazaOrigin);
    curve.getTangentAt(0.98, scratch.plazaTangent).normalize();
    scratch.plazaRight
      .crossVectors(scratch.plazaTangent, scratch.up)
      .normalize();
  }, [curve, scratch]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.getElapsedTime();
    const pointerX = reducedMotion ? 0 : state.pointer.x;
    const pointerY = reducedMotion ? 0 : state.pointer.y;

    if (!entered) {
      // Intro Diorama: gentle hero orbit around parked 3D vehicle at t = 0.02
      curve.getPointAt(0.02, scratch.point);
      curve.getTangentAt(0.02, scratch.tangent).normalize();
      scratch.right.crossVectors(scratch.tangent, scratch.up).normalize();

      const orbitAngle = reducedMotion
        ? 0.56
        : 0.56 + Math.sin(elapsed * 0.28) * 0.42 + pointerX * 0.26;
      const radius = 5.6;
      const cosA = Math.cos(orbitAngle);
      const sinA = Math.sin(orbitAngle);

      // Position slightly in front-right of vehicle so rider & peach/kumquat shine
      scratch.desiredPos
        .copy(scratch.point)
        .addScaledVector(scratch.tangent, cosA * radius)
        .addScaledVector(scratch.right, sinA * radius);
      scratch.desiredPos.y = scratch.point.y + 2.15 + pointerY * 0.3;

      scratch.desiredLook.copy(scratch.point);
      scratch.desiredLook.y += 1.15;
    } else if (era === "2027") {
      // Giao Thừa Finale: elevated plaza frame tilted upward toward 3D Fireworks & Sky Lanterns
      const swayX = reducedMotion ? 0 : Math.sin(elapsed * 0.18) * 1.9;
      const swayY = reducedMotion ? 0 : Math.cos(elapsed * 0.14) * 0.45;

      scratch.desiredPos
        .copy(scratch.plazaOrigin)
        .addScaledVector(scratch.plazaTangent, -14.8)
        .addScaledVector(scratch.plazaRight, swayX + pointerX * 1.4);
      scratch.desiredPos.y = scratch.plazaOrigin.y + 3.6 + swayY + pointerY * 0.6;

      scratch.desiredLook
        .copy(scratch.plazaOrigin)
        .addScaledVector(scratch.plazaTangent, 12.0)
        .addScaledVector(scratch.plazaRight, pointerX * 2.2);
      scratch.desiredLook.y = scratch.plazaOrigin.y + 11.4 + pointerY * 1.2;
    } else {
      // Era 2026 Driving + Smooth Transition into Trống Đồng Countdown Plaza
      const t = Math.max(0.02, Math.min(0.98, progressRef.current));
      curve.getPointAt(t, scratch.point);
      curve.getTangentAt(t, scratch.tangent).normalize();
      scratch.right.crossVectors(scratch.tangent, scratch.up).normalize();

      const speedBoost = reducedMotion
        ? 0
        : Math.min(1.6, Math.abs(velocityRef.current) * 0.08);

      // Chase camera slightly behind & above the vehicle
      scratch.drivePos
        .copy(scratch.point)
        .addScaledVector(scratch.tangent, -(8.4 + speedBoost))
        .addScaledVector(scratch.right, pointerX * 1.25);
      scratch.drivePos.y = scratch.point.y + 3.45 + pointerY * 0.5;

      scratch.driveLook
        .copy(scratch.point)
        .addScaledVector(scratch.tangent, 10.5)
        .addScaledVector(scratch.right, pointerX * 0.8);
      scratch.driveLook.y = scratch.point.y + 1.8 + pointerY * 0.35;

      // Blend smoothly into grand elevated plaza overlook as t approaches 0.90..0.97
      const plazaBlend = smoothstep(0.88, 0.97, t);

      if (plazaBlend > 0.001) {
        scratch.plazaPos
          .copy(scratch.plazaOrigin)
          .addScaledVector(scratch.plazaTangent, -13.2)
          .addScaledVector(scratch.plazaRight, 1.8 + pointerX * 1.3);
        scratch.plazaPos.y = scratch.plazaOrigin.y + 6.4 + pointerY * 0.55;

        scratch.plazaLook
          .copy(scratch.plazaOrigin)
          .addScaledVector(scratch.plazaTangent, 2.0);
        scratch.plazaLook.y = scratch.plazaOrigin.y + 1.9;

        scratch.desiredPos.lerpVectors(
          scratch.drivePos,
          scratch.plazaPos,
          plazaBlend
        );
        scratch.desiredLook.lerpVectors(
          scratch.driveLook,
          scratch.plazaLook,
          plazaBlend
        );
      } else {
        scratch.desiredPos.copy(scratch.drivePos);
        scratch.desiredLook.copy(scratch.driveLook);
      }
    }

    if (!initializedRef.current) {
      camera.position.copy(scratch.desiredPos);
      scratch.currentLook.copy(scratch.desiredLook);
      camera.lookAt(scratch.currentLook);
      initializedRef.current = true;
      return;
    }

    const damping = reducedMotion ? 8.0 : 4.2;
    const alpha = 1 - Math.exp(-damping * dt);
    camera.position.lerp(scratch.desiredPos, alpha);
    scratch.currentLook.lerp(scratch.desiredLook, alpha);
    camera.lookAt(scratch.currentLook);
  });

  return null;
}

interface WebGLErrorBoundaryProps {
  era: "2026" | "2027";
  children: React.ReactNode;
}

interface WebGLErrorBoundaryState {
  hasError: boolean;
}

class WebGLErrorBoundary extends Component<
  WebGLErrorBoundaryProps,
  WebGLErrorBoundaryState
> {
  constructor(props: WebGLErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): WebGLErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    // Graceful non-WebGL fallback rendered below
  }

  render() {
    if (this.state.hasError) {
      return <WebGLFallbackBackdrop era={this.props.era} />;
    }
    return this.props.children;
  }
}

function WebGLFallbackBackdrop({ era }: { era: "2026" | "2027" }) {
  return (
    <div
      className={
        era === "2027"
          ? "fixed inset-0 z-0 bg-gradient-to-b from-[#0D0A2B] via-[#1A1446] to-[#3B185F]"
          : "fixed inset-0 z-0 bg-gradient-to-b from-[#93C5FD]/35 via-[#FFF4DA] to-[#FFFBF0]"
      }
    >
      <div className="pointer-events-none fixed bottom-24 left-1/2 -translate-x-1/2 rounded-full border border-white/25 bg-black/45 px-4 py-1.5 text-xs font-medium text-white backdrop-blur-md">
        Chế độ nhẹ (trình duyệt chưa bật WebGL) — Mở Album để xem ảnh &amp; đón Giao thừa
      </div>
    </div>
  );
}

export function TetWorldCanvas({
  data,
  stats,
  entered,
  era,
  progressRef,
  velocityRef,
  vehicle,
  outfit,
  honkCount,
  collectedIds,
  burstRequest,
  onCollectItem,
  onSelectMoment,
  onSkyClick,
}: TetWorldCanvasProps) {
  const [isMobile, setIsMobile] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const curve = useMemo(() => createRoadCurve(), []);

  const plazaCenter = useMemo<[number, number, number]>(() => {
    const pt = curve.getPointAt(0.98);
    return [pt.x, pt.y, pt.z];
  }, [curve]);

  useEffect(() => {
    const updateViewport = () => {
      setIsMobile(window.innerWidth < 768);
    };
    updateViewport();
    window.addEventListener("resize", updateViewport, { passive: true });

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onMqChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onMqChange);

    return () => {
      window.removeEventListener("resize", updateViewport);
      mq.removeEventListener("change", onMqChange);
    };
  }, []);

  const handlePointerMissed = (event: MouseEvent) => {
    if (era !== "2027" || !onSkyClick) return;
    if (typeof window === "undefined" || window.innerWidth === 0 || window.innerHeight === 0) {
      return;
    }
    const ndcX = (event.clientX / window.innerWidth) * 2 - 1;
    const ndcY = -(event.clientY / window.innerHeight) * 2 + 1;
    onSkyClick(ndcX, ndcY);
  };

  if (contextLost) {
    return <WebGLFallbackBackdrop era={era} />;
  }

  return (
    <WebGLErrorBoundary era={era}>
      <div className="fixed inset-0 z-0 h-full w-full select-none">
        <Canvas
          shadows="percentage"
          dpr={isMobile ? [1, 1.5] : [1, 2]}
          gl={{
            antialias: true,
            powerPreference: "high-performance",
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: era === "2027" ? 1.1 : 1.05,
          }}
          camera={{ fov: 48, near: 0.2, far: 400 }}
          onPointerMissed={handlePointerMissed}
          onCreated={({ gl }) => {
            const canvas = gl.domElement;
            const handleContextLost = (e: Event) => {
              e.preventDefault();
              setContextLost(true);
            };
            canvas.addEventListener("webglcontextlost", handleContextLost, false);
          }}
        >
          <Suspense fallback={null}>
            <CameraRig
              curve={curve}
              entered={entered}
              era={era}
              progressRef={progressRef}
              velocityRef={velocityRef}
              reducedMotion={reducedMotion}
            />

            <TetSkyAndAtmosphere
              progressRef={progressRef}
              era={era}
              isMobile={isMobile}
              reducedMotion={reducedMotion}
            />

            <TetLandmarks3D
              curve={curve}
              era={era}
              collectedIds={collectedIds}
              onCollectItem={onCollectItem}
            />

            <TetVehicle3D
              vehicle={vehicle}
              outfit={outfit}
              progressRef={progressRef}
              velocityRef={velocityRef}
              honkCount={honkCount}
              curve={curve}
            />

            <PhotoGallery3D
              chapters={data.chapters}
              stats={stats}
              curve={curve}
              progressRef={progressRef}
              enableTrend2026={data.enableTrend2026}
              onSelectMoment={onSelectMoment}
            />

            <Fireworks3D
              active={era === "2027"}
              centerPosition={plazaCenter}
              burstRequest={burstRequest}
              isMobile={isMobile}
              reducedMotion={reducedMotion}
            />
          </Suspense>
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
}
