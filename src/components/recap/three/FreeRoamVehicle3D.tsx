"use client";

import React, { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import type { OutfitType, VehicleType } from "@/types/recap";
import {
  AUTO_TOUR_WAYPOINTS,
  WORLD_RADIUS,
  type VehicleDriveState,
} from "@/components/recap/three/openWorldConfig";

export interface FreeRoamVehicle3DProps {
  vehicle: VehicleType;
  outfit: OutfitType;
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
  entered: boolean;
  era: "2026" | "2027";
  honkCount: number;
}

const VEHICLE_GLB_PATHS: Record<VehicleType, string> = {
  "xe-may": "/models/scooter-tet.glb",
  "o-to": "/models/car-tet.glb",
};

useGLTF.preload(VEHICLE_GLB_PATHS["xe-may"]);
useGLTF.preload(VEHICLE_GLB_PATHS["o-to"]);

const OUTFIT_TINT_HEX: Record<OutfitType, string> = {
  "ao-dai": "#E63946",
  "co-phuc": "#FFF6E3",
  "ao-ba-ba": "#1B998B",
};

function shortestAngleDiff(from: number, to: number): number {
  const twoPi = Math.PI * 2;
  return ((((to - from + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
}

function VehicleFallbackPlaceholder({ vehicle }: { vehicle: VehicleType }) {
  return (
    <mesh position={[0, 0.55, 0]} castShadow>
      <capsuleGeometry args={[vehicle === "o-to" ? 0.55 : 0.34, 1.2, 8, 16]} />
      <meshStandardMaterial
        color="#E63946"
        emissive="#FFB703"
        emissiveIntensity={0.22}
        roughness={0.35}
      />
    </mesh>
  );
}

function LoadedFreeRoamVehicleGLB({
  vehicle,
  outfit,
  wheelAngleRef,
}: {
  vehicle: VehicleType;
  outfit: OutfitType;
  wheelAngleRef: React.MutableRefObject<number>;
}) {
  const { scene } = useGLTF(VEHICLE_GLB_PATHS[vehicle]);

  const { clonedScene, wheelNodes, outfitClonedMaterials } = useMemo(() => {
    const cloned = scene.clone(true);
    const wheels: THREE.Object3D[] = [];
    const outfitMats: THREE.MeshStandardMaterial[] = [];

    cloned.traverse((obj) => {
      if (obj.name.startsWith("Wheel_")) {
        wheels.push(obj);
      }

      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        const isRiderOutfitMesh =
          obj.name === "Rider_AoDai" ||
          obj.name.startsWith("Rider_AoDai") ||
          obj.parent?.name === "Rider_AoDai";

        if (isRiderOutfitMesh && mesh.material) {
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((m) => {
              const copy = m.clone();
              if (copy instanceof THREE.MeshStandardMaterial) {
                outfitMats.push(copy);
              }
              return copy;
            });
          } else {
            const copy = mesh.material.clone();
            mesh.material = copy;
            if (copy instanceof THREE.MeshStandardMaterial) {
              outfitMats.push(copy);
            }
          }
        }
      }
    });

    return {
      clonedScene: cloned,
      wheelNodes: wheels,
      outfitClonedMaterials: outfitMats,
    };
  }, [scene]);

  useEffect(() => {
    const tint = OUTFIT_TINT_HEX[outfit];
    for (const mat of outfitClonedMaterials) {
      mat.color.set(tint);
      mat.needsUpdate = true;
    }
  }, [outfit, outfitClonedMaterials]);

  useEffect(() => {
    return () => {
      for (const mat of outfitClonedMaterials) {
        mat.dispose();
      }
    };
  }, [outfitClonedMaterials]);

  useFrame(() => {
    const angle = wheelAngleRef.current;
    for (let i = 0; i < wheelNodes.length; i++) {
      wheelNodes[i].rotation.x = angle;
    }
  });

  return <primitive object={clonedScene} />;
}

export function FreeRoamVehicle3D({
  vehicle,
  outfit,
  driveStateRef,
  joystickRef,
  keysRef,
  fastTravelRef,
  autoTour,
  entered,
  era,
  honkCount,
}: FreeRoamVehicle3DProps) {
  const rootRef = useRef<THREE.Group | null>(null);
  const bodyRef = useRef<THREE.Group | null>(null);
  const headlightBeamRef = useRef<THREE.Mesh | null>(null);
  const honkRingRef = useRef<THREE.Mesh | null>(null);
  const wheelAngleRef = useRef<number>(0);

  // Pre-allocated physics state — ZERO per-frame allocations in useFrame
  const phys = useRef({
    smoothRoll: 0,
    smoothPitch: 0,
    honkTimer: 0,
    lastHonkCount: honkCount,
    tourIndex: 0,
  });

  useEffect(() => {
    if (honkCount !== phys.current.lastHonkCount) {
      phys.current.lastHonkCount = honkCount;
      phys.current.honkTimer = 1;
    }
  }, [honkCount]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.getElapsedTime();
    const ds = driveStateRef.current;
    const p = phys.current;

    const maxSpeed = vehicle === "o-to" ? 15.5 : 14.5;
    const maxReverse = -6.5;
    const accelRate = 22.0;
    const turnRate = vehicle === "o-to" ? 2.15 : 2.55;

    let steerInput = 0;
    let throttleInput = 0;

    if (!entered) {
      // Intro diorama: parked regally facing Sân Vận Động Trống Đồng & Thiên Mã
      ds.x = THREE.MathUtils.lerp(ds.x, 0, 1 - Math.exp(-6 * dt));
      ds.z = THREE.MathUtils.lerp(ds.z, 12, 1 - Math.exp(-6 * dt));
      ds.heading += shortestAngleDiff(ds.heading, Math.PI) * (1 - Math.exp(-6 * dt));
      ds.speed = 0;
    } else if (era === "2027") {
      // Era 2027 Finale: glide gracefully to front-row viewing spot facing the Zodiac Transformation
      ds.x = THREE.MathUtils.lerp(ds.x, 0, 1 - Math.exp(-3.5 * dt));
      ds.z = THREE.MathUtils.lerp(ds.z, 12.6, 1 - Math.exp(-3.5 * dt));
      ds.heading +=
        shortestAngleDiff(ds.heading, Math.PI) * (1 - Math.exp(-4.0 * dt));
      ds.speed = THREE.MathUtils.lerp(ds.speed, 0, 1 - Math.exp(-6 * dt));
    } else {
      // Combine Virtual Joystick + WASD / Arrow Keys
      const joy = joystickRef.current;
      const keys = keysRef.current;

      const keyThrottle = (keys.forward ? 1 : 0) - (keys.back ? 1 : 0);
      const keySteer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);

      throttleInput =
        Math.abs(joy.y) > 0.06
          ? THREE.MathUtils.clamp(joy.y, -1, 1)
          : keyThrottle;
      steerInput =
        Math.abs(joy.x) > 0.06
          ? THREE.MathUtils.clamp(joy.x, -1, 1)
          : keySteer;

      const hasManualInput =
        Math.abs(throttleInput) > 0.05 || Math.abs(steerInput) > 0.05;

      // Manual input immediately cancels fast-travel glide
      if (hasManualInput && fastTravelRef.current) {
        fastTravelRef.current = null;
      }

      if (fastTravelRef.current) {
        // Smooth Fast-Travel glide straight to the selected Zone spawn
        const target = fastTravelRef.current;
        const dx = target.x - ds.x;
        const dz = target.z - ds.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 0.55) {
          ds.x = target.x;
          ds.z = target.z;
          ds.heading +=
            shortestAngleDiff(ds.heading, target.heading) *
            (1 - Math.exp(-9 * dt));
          ds.speed = THREE.MathUtils.lerp(ds.speed, 0, 1 - Math.exp(-8 * dt));
          if (Math.abs(shortestAngleDiff(ds.heading, target.heading)) < 0.08) {
            fastTravelRef.current = null;
          }
        } else {
          const desiredHeading = Math.atan2(dx, dz);
          const diff = shortestAngleDiff(ds.heading, desiredHeading);
          ds.heading += diff * (1 - Math.exp(-7.5 * dt));
          const cruiseSpeed = Math.min(24, Math.max(7.5, dist * 1.45));
          ds.speed = THREE.MathUtils.lerp(
            ds.speed,
            cruiseSpeed,
            1 - Math.exp(-6 * dt)
          );
          const step = Math.min(dist, ds.speed * dt);
          ds.x += (dx / dist) * step;
          ds.z += (dz / dist) * step;
          steerInput = THREE.MathUtils.clamp(-diff, -1, 1);
        }
      } else if (!hasManualInput && autoTour) {
        // Scenic Auto-Tour loop cruising smoothly through all 4 Zones & Stadium
        const wp = AUTO_TOUR_WAYPOINTS[p.tourIndex];
        const dx = wp[0] - ds.x;
        const dz = wp[1] - ds.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 3.2) {
          p.tourIndex = (p.tourIndex + 1) % AUTO_TOUR_WAYPOINTS.length;
        }

        const desiredHeading = Math.atan2(dx, dz);
        const diff = shortestAngleDiff(ds.heading, desiredHeading);
        ds.heading += diff * (1 - Math.exp(-3.2 * dt));
        ds.speed = THREE.MathUtils.lerp(ds.speed, 9.2, 1 - Math.exp(-3.5 * dt));
        ds.x += Math.sin(ds.heading) * ds.speed * dt;
        ds.z += Math.cos(ds.heading) * ds.speed * dt;
        steerInput = THREE.MathUtils.clamp(-diff * 1.5, -1, 1);
      } else {
        // Direct 360° Free-Roam Driving Physics
        if (Math.abs(throttleInput) > 0.05) {
          const targetSpd =
            throttleInput > 0
              ? throttleInput * maxSpeed
              : throttleInput * Math.abs(maxReverse);
          ds.speed = THREE.MathUtils.lerp(
            ds.speed,
            targetSpd,
            1 - Math.exp(-(accelRate * 0.25) * dt)
          );
        } else {
          // Natural smooth coasting friction
          ds.speed = THREE.MathUtils.lerp(ds.speed, 0, 1 - Math.exp(-4.8 * dt));
          if (Math.abs(ds.speed) < 0.04) ds.speed = 0;
        }

        // Responsive steering (allow turning even at low speeds for easy mobile control)
        const reverseInvert = ds.speed < -0.5 ? -1 : 1;
        const steerAuthority = Math.abs(ds.speed) > 0.25 ? 1 : 0.65;
        ds.heading -= steerInput * turnRate * steerAuthority * reverseInvert * dt;

        ds.x += Math.sin(ds.heading) * ds.speed * dt;
        ds.z += Math.cos(ds.heading) * ds.speed * dt;
      }

      // Soft circular island boundary clamp (r <= WORLD_RADIUS - 4)
      const maxR = WORLD_RADIUS - 4;
      const distCenter = Math.hypot(ds.x, ds.z);
      if (distCenter > maxR) {
        const inv = maxR / distCenter;
        ds.x *= inv;
        ds.z *= inv;
        ds.speed *= 0.85;
      }

      // Soft push-out around central Zodiac Mascot Pedestal (r < 5.2m)
      const minPedestalR = 5.2;
      if (distCenter < minPedestalR && distCenter > 0.001) {
        const push = minPedestalR / distCenter;
        ds.x *= push;
        ds.z *= push;
      } else if (distCenter <= 0.001) {
        ds.z = minPedestalR;
      }
    }

    // Apply transform to vehicle root
    if (rootRef.current) {
      rootRef.current.position.set(ds.x, 0.04, ds.z);
      rootRef.current.rotation.set(0, ds.heading, 0);
    }

    // Banking lean into turns & subtle pitch on acceleration
    const leanScale = vehicle === "xe-may" ? 0.26 : 0.1;
    const speedRatio = Math.min(1, Math.abs(ds.speed) / 10);
    const targetRoll = -steerInput * leanScale * (0.35 + speedRatio * 0.65);
    const targetPitch = THREE.MathUtils.clamp(-throttleInput * 0.05, -0.06, 0.06);

    p.smoothRoll = THREE.MathUtils.lerp(
      p.smoothRoll,
      targetRoll,
      1 - Math.exp(-8 * dt)
    );
    p.smoothPitch = THREE.MathUtils.lerp(
      p.smoothPitch,
      targetPitch,
      1 - Math.exp(-7 * dt)
    );

    // Playful honk bounce & wheelie
    let honkBounceY = 0;
    let honkWheelie = 0;
    if (p.honkTimer > 0) {
      p.honkTimer = Math.max(0, p.honkTimer - dt * 1.9);
      const prog = 1 - p.honkTimer;
      honkBounceY = Math.sin(prog * Math.PI) * 0.32;
      honkWheelie =
        -Math.sin(prog * Math.PI) * (vehicle === "xe-may" ? 0.16 : 0.08);
    }

    if (bodyRef.current) {
      const idleHum = Math.sin(elapsed * 13) * 0.006;
      bodyRef.current.position.y = idleHum + honkBounceY;
      bodyRef.current.rotation.z = p.smoothRoll;
      bodyRef.current.rotation.x = p.smoothPitch + honkWheelie;
    }

    // Spin Wheel_* meshes proportionally to actual forward speed
    const wheelRadius = vehicle === "xe-may" ? 0.3 : 0.32;
    wheelAngleRef.current += (ds.speed * dt) / wheelRadius;

    // Headlight beam & honk ring
    if (headlightBeamRef.current) {
      const mat = headlightBeamRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = (era === "2027" ? 0.24 : 0.15) + p.honkTimer * 0.36;
    }
    if (honkRingRef.current) {
      if (p.honkTimer > 0.02) {
        const ringScale = 0.5 + (1 - p.honkTimer) * 2.5;
        honkRingRef.current.visible = true;
        honkRingRef.current.scale.setScalar(ringScale);
        const mat = honkRingRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = p.honkTimer * 0.85;
      } else {
        honkRingRef.current.visible = false;
      }
    }
  });

  const isCar = vehicle === "o-to";

  return (
    <group ref={rootRef} position={[0, 0.04, 12]} rotation={[0, Math.PI, 0]}>
      <group ref={bodyRef}>
        {/* Ground contact shadow disc */}
        <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[isCar ? 1.85 : 1.15, 28]} />
          <meshBasicMaterial
            color="#1A1216"
            transparent
            opacity={0.28}
            depthWrite={false}
          />
        </mesh>

        {/* Honk ripple ring */}
        <mesh
          ref={honkRingRef}
          position={[0, isCar ? 0.9 : 1.05, isCar ? 1.85 : 1.32]}
          visible={false}
        >
          <ringGeometry args={[0.26, 0.36, 28]} />
          <meshBasicMaterial
            color="#FFD166"
            side={THREE.DoubleSide}
            transparent
            opacity={0.85}
            depthWrite={false}
          />
        </mesh>

        {/* Warm Volumetric Headlight Cone */}
        <mesh
          ref={headlightBeamRef}
          position={[0, isCar ? 0.62 : 1.0, isCar ? 2.85 : 2.15]}
          rotation={[-Math.PI / 2 - 0.08, 0, 0]}
        >
          <coneGeometry args={[isCar ? 1.05 : 0.64, 2.7, 18, 1, true]} />
          <meshBasicMaterial
            color="#FFE89E"
            transparent
            opacity={0.15}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        <pointLight
          position={[0, isCar ? 0.8 : 1.05, isCar ? 2.1 : 1.45]}
          color="#FFE599"
          intensity={12}
          distance={10}
          decay={2}
        />

        {/* Sculpted Blender .glb Vehicle */}
        <Suspense fallback={<VehicleFallbackPlaceholder vehicle={vehicle} />}>
          <LoadedFreeRoamVehicleGLB
            vehicle={vehicle}
            outfit={outfit}
            wheelAngleRef={wheelAngleRef}
          />
        </Suspense>
      </group>
    </group>
  );
}
