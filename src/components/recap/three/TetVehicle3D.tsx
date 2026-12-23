"use client";

import React, { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import type { OutfitType, VehicleType } from "@/types/recap";

export interface TetVehicle3DProps {
  vehicle: VehicleType;
  outfit: OutfitType;
  progressRef: React.MutableRefObject<number>;
  velocityRef: React.MutableRefObject<number>;
  honkCount: number;
  curve: THREE.CatmullRomCurve3;
}

const VEHICLE_GLB_PATHS: Record<VehicleType, string> = {
  "xe-may": "/models/scooter-tet.glb",
  "o-to": "/models/car-tet.glb",
};

// Preload both sculpted Blender vehicles so switching in Intro is instantaneous
useGLTF.preload(VEHICLE_GLB_PATHS["xe-may"]);
useGLTF.preload(VEHICLE_GLB_PATHS["o-to"]);

const OUTFIT_TINT_HEX: Record<OutfitType, string> = {
  "ao-dai": "#E63946", // Classic festive vermilion crimson Áo Dài
  "co-phuc": "#FFF6E3", // Imperial ivory-cream Nhật Bình robe
  "ao-ba-ba": "#1B998B", // Southern jade-teal Áo Bà Ba
};

function VehicleFallbackPlaceholder({ vehicle }: { vehicle: VehicleType }) {
  return (
    <group>
      <mesh position={[0, 0.55, 0]} castShadow>
        <capsuleGeometry args={[vehicle === "o-to" ? 0.55 : 0.34, 1.2, 8, 16]} />
        <meshStandardMaterial
          color="#E63946"
          emissive="#FFB703"
          emissiveIntensity={0.2}
          roughness={0.35}
        />
      </mesh>
    </group>
  );
}

function LoadedVehicleGLB({
  vehicle,
  outfit,
  wheelAngleRef,
}: {
  vehicle: VehicleType;
  outfit: OutfitType;
  wheelAngleRef: React.MutableRefObject<number>;
}) {
  const url = VEHICLE_GLB_PATHS[vehicle];
  const { scene } = useGLTF(url);

  // Clone scene graph safely (enables shadows + extracts Wheel_* & Rider_AoDai handles)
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

        // Clone Rider_AoDai material so outfit tinting never mutates useGLTF cache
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

  // Apply subtle anime-cinematic outfit accent color when user switches outfit
  useEffect(() => {
    const tint = OUTFIT_TINT_HEX[outfit];
    for (const mat of outfitClonedMaterials) {
      mat.color.set(tint);
      mat.needsUpdate = true;
    }
  }, [outfit, outfitClonedMaterials]);

  // Dispose only the cloned outfit materials on unmount/switch (leave cached glTF buffers intact)
  useEffect(() => {
    return () => {
      for (const mat of outfitClonedMaterials) {
        mat.dispose();
      }
    };
  }, [outfitClonedMaterials]);

  // Spin Wheel_Front / Wheel_Rear / Wheel_FL..RR smoothly around local X axle
  useFrame(() => {
    const angle = wheelAngleRef.current;
    for (let i = 0; i < wheelNodes.length; i++) {
      wheelNodes[i].rotation.x = angle;
    }
  });

  return <primitive object={clonedScene} />;
}

export function TetVehicle3D({
  vehicle,
  outfit,
  progressRef,
  velocityRef,
  honkCount,
  curve,
}: TetVehicle3DProps) {
  const rootRef = useRef<THREE.Group | null>(null);
  const bodyRef = useRef<THREE.Group | null>(null);
  const headlightBeamRef = useRef<THREE.Mesh | null>(null);
  const honkRingRef = useRef<THREE.Mesh | null>(null);
  const wheelAngleRef = useRef<number>(0);

  // Pre-allocated animation & spline state — ZERO allocations inside useFrame
  const anim = useRef({
    smoothT: 0.02,
    prevT: 0.02,
    honkTimer: 0,
    lastHonkCount: honkCount,
    point: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    tangentAhead: new THREE.Vector3(),
    smoothRoll: 0,
    smoothPitch: 0,
  });

  useEffect(() => {
    if (honkCount !== anim.current.lastHonkCount) {
      anim.current.lastHonkCount = honkCount;
      anim.current.honkTimer = 1;
    }
  }, [honkCount]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.getElapsedTime();
    const a = anim.current;

    const targetT = Math.max(0.02, Math.min(0.98, progressRef.current));
    a.smoothT = THREE.MathUtils.lerp(a.smoothT, targetT, 1 - Math.exp(-8.5 * dt));

    curve.getPointAt(a.smoothT, a.point);
    curve.getTangentAt(a.smoothT, a.tangent).normalize();

    const aheadT = Math.min(0.999, a.smoothT + 0.018);
    curve.getTangentAt(aheadT, a.tangentAhead).normalize();

    // Place Blender model cleanly on road surface (tires sit at Y = 0, front faces +Z)
    if (rootRef.current) {
      rootRef.current.position.set(a.point.x, a.point.y + 0.015, a.point.z);
      rootRef.current.rotation.set(0, Math.atan2(a.tangent.x, a.tangent.z), 0);
    }

    // Turn lean & scroll-velocity acceleration pitch
    const turnCrossY =
      a.tangent.x * a.tangentAhead.z - a.tangent.z * a.tangentAhead.x;
    const vel = Number.isFinite(velocityRef.current) ? velocityRef.current : 0;

    const leanScale = vehicle === "xe-may" ? 2.5 : 1.15;
    const targetRoll = THREE.MathUtils.clamp(
      turnCrossY * leanScale,
      -0.22,
      0.22
    );
    const targetPitch = THREE.MathUtils.clamp(-vel * 0.01, -0.08, 0.07);

    a.smoothRoll = THREE.MathUtils.lerp(
      a.smoothRoll,
      targetRoll,
      1 - Math.exp(-7 * dt)
    );
    a.smoothPitch = THREE.MathUtils.lerp(
      a.smoothPitch,
      targetPitch,
      1 - Math.exp(-7 * dt)
    );

    // Playful honk bounce & wheelie impulse
    let honkBounceY = 0;
    let honkWheelie = 0;
    if (a.honkTimer > 0) {
      a.honkTimer = Math.max(0, a.honkTimer - dt * 1.9);
      const progress = 1 - a.honkTimer;
      honkBounceY = Math.sin(progress * Math.PI) * 0.3;
      honkWheelie =
        -Math.sin(progress * Math.PI) * (vehicle === "xe-may" ? 0.16 : 0.08);
    }

    if (bodyRef.current) {
      const idleHum = Math.sin(elapsed * 13) * 0.006;
      bodyRef.current.position.y = idleHum + honkBounceY;
      bodyRef.current.rotation.z = a.smoothRoll;
      bodyRef.current.rotation.x = a.smoothPitch + honkWheelie;
    }

    // Spin Wheel_* meshes smoothly based on spline travel + scroll velocity
    const travelMeters = (a.smoothT - a.prevT) * 160;
    a.prevT = a.smoothT;
    const wheelRadius = vehicle === "xe-may" ? 0.3 : 0.32;
    wheelAngleRef.current += travelMeters / wheelRadius + vel * dt * 0.06;

    // Warm volumetric headlight beam pulse & expanding honk ring
    if (headlightBeamRef.current) {
      const mat = headlightBeamRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.15 + a.honkTimer * 0.36;
    }

    if (honkRingRef.current) {
      if (a.honkTimer > 0.02) {
        const ringScale = 0.5 + (1 - a.honkTimer) * 2.5;
        honkRingRef.current.visible = true;
        honkRingRef.current.scale.setScalar(ringScale);
        const mat = honkRingRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = a.honkTimer * 0.85;
      } else {
        honkRingRef.current.visible = false;
      }
    }
  });

  const isCar = vehicle === "o-to";

  return (
    <group ref={rootRef}>
      <group ref={bodyRef}>
        {/* Soft Anime Contact Shadow Blob right under tires */}
        <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[isCar ? 1.85 : 1.15, 28]} />
          <meshBasicMaterial
            color="#1A1216"
            transparent
            opacity={0.28}
            depthWrite={false}
          />
        </mesh>

        {/* Expanding Golden Honk Ripple Ring */}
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

        {/* Warm Volumetric Headlight Glow Cone */}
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

        {/* Subtle Warm Headlight Point Pool */}
        <pointLight
          position={[0, isCar ? 0.8 : 1.05, isCar ? 2.1 : 1.45]}
          color="#FFE599"
          intensity={10}
          distance={9}
          decay={2}
        />

        {/* Sculpted Blender Anime .glb Vehicle */}
        <Suspense fallback={<VehicleFallbackPlaceholder vehicle={vehicle} />}>
          <LoadedVehicleGLB
            vehicle={vehicle}
            outfit={outfit}
            wheelAngleRef={wheelAngleRef}
          />
        </Suspense>
      </group>
    </group>
  );
}
