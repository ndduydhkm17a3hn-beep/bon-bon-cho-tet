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
      // Era 2027 Finale: sweeping wide shot cleanly inside the +Z Stadium entrance portal framing the Bowl + Oculus + 36m Pleated Fan + Fireworks
      const swayX = reducedMotion ? 0 : Math.sin(elapsed * 0.16) * 2.1;
      const swayY = reducedMotion ? 0 : Math.cos(elapsed * 0.13) * 0.35;

      scratch.desiredPos
        .copy(scratch.plazaOrigin)
        .addScaledVector(scratch.plazaTangent, -16.2)
        .addScaledVector(scratch.plazaRight, swayX + pointerX * 1.3);
      scratch.desiredPos.y = scratch.plazaOrigin.y + 4.4 + swayY + pointerY * 0.5;

      scratch.desiredLook
        .copy(scratch.plazaOrigin)
        .addScaledVector(scratch.plazaTangent, 11.0)
        .addScaledVector(scratch.plazaRight, pointerX * 1.8);
      scratch.desiredLook.y = scratch.plazaOrigin.y + 10.6 + pointerY * 1.0;
    } else {
      // Era 2026: 4-Act Film-Grade Camera Choreography (zero per-frame allocations)
      const t = Math.max(0.02, Math.min(0.98, progressRef.current));
      curve.getPointAt(t, scratch.point);
      curve.getTangentAt(t, scratch.tangent).normalize();
      scratch.right.crossVectors(scratch.tangent, scratch.up).normalize();

      const speedBoost = reducedMotion
        ? 0
        : Math.min(1.4, Math.abs(velocityRef.current) * 0.07);

      // Smooth Act transition weights along t:
      // Act I (0.02..0.27): Low immersive colonnade glide
      // Act II (0.27..0.50): Right-side framing looking diagonally left over Biển Đông & Dragon
      // Act III (0.50..0.74): Left-side framing looking diagonally right over Shophouses, Citadel, Mountains & Chim Lạc
      // Act IV (0.74..0.97): Rising cinematic crane shot revealing Trống Đồng Plaza & 36m Pleated Golden Fan
      const w12 = smoothstep(0.24, 0.31, t);
      const w23 = smoothstep(0.47, 0.54, t);
      const w34 = smoothstep(0.71, 0.78, t);
      const wCrane = smoothstep(0.74, 0.97, t);

      // Blend camera rig parameters cleanly across Acts I -> II -> III -> IV
      let backDist = THREE.MathUtils.lerp(7.4, 8.6, w12);
      backDist = THREE.MathUtils.lerp(backDist, 8.5, w23);
      backDist = THREE.MathUtils.lerp(
        backDist,
        THREE.MathUtils.lerp(8.4, 14.5, wCrane),
        w34
      );

      let sideOffset = THREE.MathUtils.lerp(0.0, 2.4, w12);
      sideOffset = THREE.MathUtils.lerp(sideOffset, -2.3, w23);
      sideOffset = THREE.MathUtils.lerp(sideOffset, 0.0, w34);

      let camHeight = THREE.MathUtils.lerp(2.65, 3.7, w12);
      camHeight = THREE.MathUtils.lerp(camHeight, 3.5, w23);
      camHeight = THREE.MathUtils.lerp(
        camHeight,
        THREE.MathUtils.lerp(3.6, 5.8, wCrane),
        w34
      );

      let lookAhead = THREE.MathUtils.lerp(12.5, 11.2, w12);
      lookAhead = THREE.MathUtils.lerp(lookAhead, 11.5, w23);
      lookAhead = THREE.MathUtils.lerp(
        lookAhead,
        THREE.MathUtils.lerp(11.0, 14.0, wCrane),
        w34
      );

      let lookSide = THREE.MathUtils.lerp(-0.35, -2.6, w12);
      lookSide = THREE.MathUtils.lerp(lookSide, 2.6, w23);
      lookSide = THREE.MathUtils.lerp(lookSide, 0.0, w34);

      let lookHeight = THREE.MathUtils.lerp(1.65, 2.4, w12);
      lookHeight = THREE.MathUtils.lerp(lookHeight, 2.5, w23);
      lookHeight = THREE.MathUtils.lerp(
        lookHeight,
        THREE.MathUtils.lerp(2.2, 4.4, wCrane),
        w34
      );

      // Keep pointer parallax subtle inside Act I arcade so camera never clips columns/lanterns
      const pointerScale = THREE.MathUtils.lerp(0.55, 1.15, w12);

      scratch.drivePos
        .copy(scratch.point)
        .addScaledVector(scratch.tangent, -(backDist + speedBoost * (1 - w34 * 0.6)))
        .addScaledVector(scratch.right, sideOffset + pointerX * pointerScale);
      scratch.drivePos.y =
        scratch.point.y + camHeight + pointerY * 0.42 * pointerScale;

      scratch.driveLook
        .copy(scratch.point)
        .addScaledVector(scratch.tangent, lookAhead)
        .addScaledVector(scratch.right, lookSide + pointerX * 0.75);
      scratch.driveLook.y = scratch.point.y + lookHeight + pointerY * 0.35;

      // Blend smoothly into Sân Vận Động Trống Đồng portal overlook (cleanly under 8.35m entrance arch!)
      const plazaBlend = smoothstep(0.88, 0.97, t);

      if (plazaBlend > 0.001) {
        scratch.plazaPos
          .copy(scratch.plazaOrigin)
          .addScaledVector(scratch.plazaTangent, -14.8)
          .addScaledVector(scratch.plazaRight, pointerX * 1.2);
        scratch.plazaPos.y = scratch.plazaOrigin.y + 5.6 + pointerY * 0.45;

        scratch.plazaLook
          .copy(scratch.plazaOrigin)
          .addScaledVector(scratch.plazaTangent, 7.5)
          .addScaledVector(scratch.plazaRight, pointerX * 0.8);
        scratch.plazaLook.y = scratch.plazaOrigin.y + 4.8 + pointerY * 0.35;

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

    const damping = reducedMotion ? 8.0 : 3.4;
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
