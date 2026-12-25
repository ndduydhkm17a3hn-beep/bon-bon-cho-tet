"use client";

import React, {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type {
  Moment,
  OutfitType,
  RecapData,
  SeasonId,
  VehicleType,
} from "@/types/recap";
import type { RecapStats } from "@/lib/lunar-seasons";
import type { CollectibleId } from "@/data/cultural-collectibles";
import type {
  VehicleDriveState,
  WorldZoneId,
} from "@/components/recap/three/openWorldConfig";
import { TetSkyAndAtmosphere } from "@/components/recap/three/TetSkyAndAtmosphere";
import { OpenWorldIsland3D } from "@/components/recap/three/OpenWorldIsland3D";
import { ZodiacMascot3D } from "@/components/recap/three/ZodiacMascot3D";
import { GiantPhotoGallery3D } from "@/components/recap/three/GiantPhotoGallery3D";
import { FreeRoamVehicle3D } from "@/components/recap/three/FreeRoamVehicle3D";
import { Fireworks3D } from "@/components/recap/three/Fireworks3D";

export interface TetWorldCanvasProps {
  data: RecapData;
  allMoments: Moment[];
  galleryPage: number;
  stats: RecapStats;
  entered: boolean;
  era: "2026" | "2027";
  activeZoneId: WorldZoneId;
  unlockedSeals: SeasonId[];
  driveStateRef: React.MutableRefObject<VehicleDriveState>;
  joystickRef: React.MutableRefObject<{ x: number; y: number }>;
  keysRef: React.MutableRefObject<{
    forward: boolean;
    back: boolean;
    left: boolean;
    right: boolean;
  }>;
  fastTravelRef: React.MutableRefObject<{
    x: number;
    z: number;
    heading: number;
  } | null>;
  autoTour: boolean;
  vehicle: VehicleType;
  outfit: OutfitType;
  honkCount: number;
  collectedIds: CollectibleId[];
  burstRequest: { id: number; x: number; y: number } | null;
  onCollectItem: (id: CollectibleId) => void;
  onSelectMoment: (moment: Moment) => void;
  onSkyClick?: (ndcX: number, ndcY: number) => void;
}

const ZONE_SKY_PROGRESS: Record<WorldZoneId, number> = {
  plaza: 0.78,
  xuan: 0.16,
  ha: 0.38,
  thu: 0.58,
  dong: 0.72,
};

const STADIUM_FIREWORKS_CENTER: [number, number, number] = [0, 0, 0];

interface OpenWorldCameraRigProps {
  entered: boolean;
  era: "2026" | "2027";
  driveStateRef: React.MutableRefObject<VehicleDriveState>;
  orbitRef: React.MutableRefObject<{ yaw: number; pitch: number }>;
  reducedMotion: boolean;
}

function OpenWorldCameraRig({
  entered,
  era,
  driveStateRef,
  orbitRef,
  reducedMotion,
}: OpenWorldCameraRigProps) {
  const { camera } = useThree();
  const initializedRef = useRef(false);

  // Pre-allocated scratch objects — ZERO allocations inside useFrame
  const scratch = useMemo(
    () => ({
      desiredPos: new THREE.Vector3(),
      desiredLook: new THREE.Vector3(),
      currentLook: new THREE.Vector3(),
      smoothedOrbitYaw: 0,
      smoothedOrbitPitch: 0,
    }),
    []
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.getElapsedTime();

    const orbitAlpha = 1 - Math.exp(-9.0 * dt);
    scratch.smoothedOrbitYaw +=
      (orbitRef.current.yaw - scratch.smoothedOrbitYaw) * orbitAlpha;
    scratch.smoothedOrbitPitch +=
      (orbitRef.current.pitch - scratch.smoothedOrbitPitch) * orbitAlpha;

    const drive = driveStateRef.current;

    if (!entered) {
      // Intro Hero Diorama: gracefully orbit around vehicle & central Trống Đồng Stadium + Thiên Mã 2026
      const baseAngle = reducedMotion ? 0.35 : elapsed * 0.2;
      const angle = baseAngle + scratch.smoothedOrbitYaw;
      const radius = 15.5;
      const elevation = 5.4 + scratch.smoothedOrbitPitch * 4.0;

      scratch.desiredPos.set(
        drive.x + Math.sin(angle) * radius,
        elevation,
        drive.z + Math.cos(angle) * radius
      );
      scratch.desiredLook.set(drive.x * 0.35, 3.2, drive.z * 0.35);
    } else if (era === "2027") {
      // Era 2027 Grand Transformation & Fireworks Vista inside Sân Vận Động Trống Đồng:
      // Frames Thiên Mã -> Linh Dương transformation at (0,1,0), 36m Pleated Fan at (0,1.5,-26),
      // soaring Dragon & Chim Lạc, Sky Lanterns, and 3D Fireworks over the open oculus!
      const sway = reducedMotion ? 0 : Math.sin(elapsed * 0.22) * 1.4;
      const angle = scratch.smoothedOrbitYaw;
      const dist = 16.5;

      scratch.desiredPos.set(
        Math.sin(angle) * dist + sway,
        Math.max(2.6, 5.2 + scratch.smoothedOrbitPitch * 5.0),
        Math.cos(angle) * dist
      );
      scratch.desiredLook.set(
        Math.sin(angle) * -4.0,
        6.8 + scratch.smoothedOrbitPitch * 4.5,
        Math.cos(angle) * -8.0
      );
    } else {
      // Free-Roam Open-World Chase + 360° Orbit Camera around the driving vehicle
      const heading = drive.heading;
      const totalYaw = heading + Math.PI + scratch.smoothedOrbitYaw;
      const pitch = scratch.smoothedOrbitPitch;

      const speedPull = reducedMotion
        ? 0
        : Math.min(2.2, Math.abs(drive.speed) * 0.14);
      const followRadius = 10.4 + speedPull;
      const horizDist = followRadius * Math.cos(pitch * 0.6);
      const camHeight = Math.max(2.2, 4.7 + Math.sin(pitch) * followRadius * 0.65);

      scratch.desiredPos.set(
        drive.x + Math.sin(totalYaw) * horizDist,
        camHeight,
        drive.z + Math.cos(totalYaw) * horizDist
      );

      // Look slightly ahead of the vehicle in the direction of the orbit view
      const lookForwardYaw = totalYaw + Math.PI;
      const lookAhead = 6.5;
      scratch.desiredLook.set(
        drive.x + Math.sin(lookForwardYaw) * lookAhead,
        2.3 + pitch * 2.2,
        drive.z + Math.cos(lookForwardYaw) * lookAhead
      );
    }

    if (!initializedRef.current) {
      camera.position.copy(scratch.desiredPos);
      scratch.currentLook.copy(scratch.desiredLook);
      camera.lookAt(scratch.currentLook);
      initializedRef.current = true;
      return;
    }

    const damping = reducedMotion ? 8.0 : 5.2;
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
        Chế độ nhẹ (trình duyệt chưa bật WebGL) — Mở Album để xem ảnh &amp; đón
        Giao thừa
      </div>
    </div>
  );
}

export function TetWorldCanvas({
  data,
  allMoments,
  galleryPage,
  stats,
  entered,
  era,
  activeZoneId,
  unlockedSeals,
  driveStateRef,
  joystickRef,
  keysRef,
  fastTravelRef,
  autoTour,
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

  // Sky progress smoothly synced from activeZoneId for TetSkyAndAtmosphere
  const skyProgressRef = useRef<number>(ZONE_SKY_PROGRESS[activeZoneId]);
  useEffect(() => {
    skyProgressRef.current = ZONE_SKY_PROGRESS[activeZoneId];
  }, [activeZoneId]);

  // Free 360° orbit drag refs (0 React re-renders during drag)
  const orbitRef = useRef<{ yaw: number; pitch: number }>({
    yaw: 0,
    pitch: 0.08,
  });
  const dragStateRef = useRef<{
    pointerId: number | null;
    lastX: number;
    lastY: number;
    totalMove: number;
    didDrag: boolean;
  }>({
    pointerId: null,
    lastX: 0,
    lastY: 0,
    totalMove: 0,
    didDrag: false,
  });

  // Reset orbit smoothly when switching into Era 2027 finale
  useEffect(() => {
    if (era === "2027") {
      orbitRef.current.yaw = 0;
      orbitRef.current.pitch = 0.05;
    }
  }, [era]);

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

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (dragStateRef.current.pointerId !== null) return;
      dragStateRef.current.pointerId = e.pointerId;
      dragStateRef.current.lastX = e.clientX;
      dragStateRef.current.lastY = e.clientY;
      dragStateRef.current.totalMove = 0;
      dragStateRef.current.didDrag = false;
    },
    []
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const ds = dragStateRef.current;
      if (ds.pointerId !== e.pointerId) return;

      const dx = e.clientX - ds.lastX;
      const dy = e.clientY - ds.lastY;
      ds.lastX = e.clientX;
      ds.lastY = e.clientY;
      ds.totalMove += Math.hypot(dx, dy);

      if (ds.totalMove >= 6) {
        ds.didDrag = true;
      }

      if (ds.didDrag) {
        orbitRef.current.yaw -= dx * 0.006;
        orbitRef.current.pitch = Math.max(
          -0.25,
          Math.min(0.68, orbitRef.current.pitch + dy * 0.0045)
        );
      }
    },
    []
  );

  const handlePointerUpOrCancel = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const ds = dragStateRef.current;
      if (ds.pointerId !== e.pointerId) return;
      ds.pointerId = null;
    },
    []
  );

  const handleDoubleClick = useCallback(() => {
    orbitRef.current.yaw = 0;
    orbitRef.current.pitch = 0.08;
  }, []);

  const handlePointerMissed = useCallback(
    (event: MouseEvent) => {
      if (dragStateRef.current.didDrag) return;
      if (era !== "2027" || !onSkyClick) return;
      if (
        typeof window === "undefined" ||
        window.innerWidth === 0 ||
        window.innerHeight === 0
      ) {
        return;
      }
      const ndcX = (event.clientX / window.innerWidth) * 2 - 1;
      const ndcY = -(event.clientY / window.innerHeight) * 2 + 1;
      onSkyClick(ndcX, ndcY);
    },
    [era, onSkyClick]
  );

  if (contextLost) {
    return <WebGLFallbackBackdrop era={era} />;
  }

  return (
    <WebGLErrorBoundary era={era}>
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onDoubleClick={handleDoubleClick}
        style={{ touchAction: "none" }}
        className="fixed inset-0 z-0 h-full w-full select-none cursor-grab active:cursor-grabbing"
      >
        <Canvas
          shadows="percentage"
          dpr={isMobile ? [1, 1.5] : [1, 2]}
          gl={{
            antialias: true,
            powerPreference: "high-performance",
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: era === "2027" ? 1.12 : 1.06,
          }}
          camera={{ fov: 60, near: 0.2, far: 480 }}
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
            <OpenWorldCameraRig
              entered={entered}
              era={era}
              driveStateRef={driveStateRef}
              orbitRef={orbitRef}
              reducedMotion={reducedMotion}
            />

            <TetSkyAndAtmosphere
              progressRef={skyProgressRef}
              era={era}
              isMobile={isMobile}
              reducedMotion={reducedMotion}
            />

            <OpenWorldIsland3D
              era={era}
              activeZoneId={activeZoneId}
              unlockedSeals={unlockedSeals}
              collectedIds={collectedIds}
              onCollectItem={onCollectItem}
            />

            <ZodiacMascot3D era={era} reducedMotion={reducedMotion} />

            <GiantPhotoGallery3D
              moments={allMoments}
              page={galleryPage}
              stats={stats}
              enableTrend2026={data.enableTrend2026}
              onSelectMoment={onSelectMoment}
            />

            <FreeRoamVehicle3D
              vehicle={vehicle}
              outfit={outfit}
              driveStateRef={driveStateRef}
              joystickRef={joystickRef}
              keysRef={keysRef}
              fastTravelRef={fastTravelRef}
              autoTour={autoTour}
              entered={entered}
              era={era}
              honkCount={honkCount}
            />

            <Fireworks3D
              active={era === "2027"}
              centerPosition={STADIUM_FIREWORKS_CENTER}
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
