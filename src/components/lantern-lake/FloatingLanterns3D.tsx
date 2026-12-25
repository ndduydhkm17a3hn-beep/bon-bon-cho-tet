"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

export interface FloatingLanterns3DProps {
  era: "2026" | "2027";
  isMobile: boolean;
  reducedMotion: boolean;
  wishLaunchId: number;
}

// Authentic handmade rice-paper & silk lantern tones (no cartoon neon pinks)
const PAPER_LANTERN_PALETTE = [
  "#F4E4C8", // Warm cream-parchment
  "#EAD2B0", // Aged silk ivory
  "#D48276", // Muted lotus-terracotta
  "#E3B891", // Warm tea-dyed paper
];

export function FloatingLanterns3D({
  era,
  isMobile,
  reducedMotion,
  wishLaunchId,
}: FloatingLanterns3DProps) {
  // Fixed crisp GPU-light counts so crossing 768px on resize never rebuilds instanced buffers
  const lotusCount = 96;
  const skyLanternCount = 42;

  const lotusPetalsRef = useRef<THREE.InstancedMesh | null>(null);
  const lotusCoresRef = useRef<THREE.InstancedMesh | null>(null);
  const skyBodiesRef = useRef<THREE.InstancedMesh | null>(null);
  const skyFlamesRef = useRef<THREE.InstancedMesh | null>(null);
  const heroWishRef = useRef<THREE.Group | null>(null);

  // Hero Wish Lantern flight state (ZERO allocations in useFrame)
  const wishState = useRef({
    active: false,
    lastLaunchId: wishLaunchId,
    startX: 0,
    startZ: -8,
    y: 1.5,
    age: 0,
  });

  // Procedural geometries & photorealistic silk/paper materials (explicitly disposed on unmount)
  const resources = useMemo(() => {
    // Sculpted 8-petal rice-paper water lantern cup (Hoa Đăng)
    const lotusPetalGeom = new THREE.CylinderGeometry(0.42, 0.24, 0.26, 8, 1, true);
    const lotusPetalMat = new THREE.MeshStandardMaterial({
      color: "#F4E4C8",
      emissive: "#B86B32",
      emissiveIntensity: 0.34,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    // Organic teardrop wax-candle flame core (triggers selective HDR UnrealBloom)
    const lotusCoreGeom = new THREE.SphereGeometry(0.085, 10, 8);
    const lotusCoreMat = new THREE.MeshStandardMaterial({
      color: "#FFF8E7",
      emissive: "#FFD685",
      emissiveIntensity: 3.3,
      roughness: 0.2,
      toneMapped: false,
    });

    // Translucent parchment-amber paper sky lantern body (Đèn Trời)
    const skyBodyGeom = new THREE.CylinderGeometry(0.46, 0.24, 0.94, 12, 1, false);
    const skyBodyMat = new THREE.MeshStandardMaterial({
      color: "#E89D4A",
      emissive: "#D46F24",
      emissiveIntensity: 0.92,
      roughness: 0.82,
      metalness: 0.02,
      transparent: true,
      opacity: 0.86,
    });

    // Hot white-gold fuel burner flame at the base opening of each sky lantern
    const skyFlameGeom = new THREE.SphereGeometry(0.135, 10, 8);
    const skyFlameMat = new THREE.MeshStandardMaterial({
      color: "#FFF6DC",
      emissive: "#FFF2CC",
      emissiveIntensity: 3.6,
      roughness: 0.15,
      toneMapped: false,
    });

    // Hero Wish Sky Lantern geometries & materials
    const heroBodyGeom = new THREE.CylinderGeometry(0.68, 0.36, 1.34, 14, 1, false);
    const heroBodyMat = new THREE.MeshStandardMaterial({
      color: "#E89D4A",
      emissive: "#D46F24",
      emissiveIntensity: 1.35,
      roughness: 0.75,
      transparent: true,
      opacity: 0.9,
    });
    const heroCoreGeom = new THREE.SphereGeometry(0.21, 12, 10);
    const heroCoreMat = new THREE.MeshStandardMaterial({
      color: "#FFFDF5",
      emissive: "#FFF2CC",
      emissiveIntensity: 4.2,
      toneMapped: false,
    });

    return {
      lotusPetalGeom,
      lotusPetalMat,
      lotusCoreGeom,
      lotusCoreMat,
      skyBodyGeom,
      skyBodyMat,
      skyFlameGeom,
      skyFlameMat,
      heroBodyGeom,
      heroBodyMat,
      heroCoreGeom,
      heroCoreMat,
    };
  }, []);

  // Deterministic seeds & pre-allocated scratch objects (ZERO allocations in useFrame)
  const seeds = useMemo(() => {
    let s = 20260217;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };

    const lx = new Float32Array(lotusCount);
    const lz = new Float32Array(lotusCount);
    const lPhase = new Float32Array(lotusCount);
    const lScale = new Float32Array(lotusCount);
    const lSpeed = new Float32Array(lotusCount);
    const lWarmth = new Float32Array(lotusCount);

    for (let i = 0; i < lotusCount; i++) {
      const side = rand() > 0.5 ? 1 : -1;
      const lateral = 2.4 + Math.pow(rand(), 0.74) * 44;
      lx[i] = side * lateral;
      lz[i] = (rand() - 0.5) * 140;
      lPhase[i] = rand() * Math.PI * 2;
      lScale[i] = 0.68 + rand() * 0.58;
      lSpeed[i] = 0.22 + rand() * 0.42;
      lWarmth[i] = 0.72 + rand() * 0.48; // Organic per-candle brightness variation
    }

    const sx = new Float32Array(skyLanternCount);
    const sy = new Float32Array(skyLanternCount);
    const sz = new Float32Array(skyLanternCount);
    const sPhase = new Float32Array(skyLanternCount);
    const sScale = new Float32Array(skyLanternCount);
    const sSpeed = new Float32Array(skyLanternCount);

    for (let i = 0; i < skyLanternCount; i++) {
      sx[i] = (rand() - 0.5) * 96;
      sy[i] = 2.4 + rand() * 34;
      sz[i] = (rand() - 0.5) * 140;
      sPhase[i] = rand() * Math.PI * 2;
      sScale[i] = 0.65 + rand() * 0.68;
      sSpeed[i] = 0.38 + rand() * 0.62;
    }

    return {
      lx,
      lz,
      lPhase,
      lScale,
      lSpeed,
      lWarmth,
      sx,
      sy,
      sz,
      sPhase,
      sScale,
      sSpeed,
      dummy: new THREE.Object3D(),
      color: new THREE.Color(),
      flameColor: new THREE.Color(),
      petalColorsInitialized: false,
      skyColorsInitialized: false,
    };
  }, [lotusCount, skyLanternCount]);

  // Strict GPU disposal on unmount
  useEffect(() => {
    return () => {
      resources.lotusPetalGeom.dispose();
      resources.lotusPetalMat.dispose();
      resources.lotusCoreGeom.dispose();
      resources.lotusCoreMat.dispose();
      resources.skyBodyGeom.dispose();
      resources.skyBodyMat.dispose();
      resources.skyFlameGeom.dispose();
      resources.skyFlameMat.dispose();
      resources.heroBodyGeom.dispose();
      resources.heroBodyMat.dispose();
      resources.heroCoreGeom.dispose();
      resources.heroCoreMat.dispose();
    };
  }, [resources]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.getElapsedTime();
    const camX = state.camera.position.x;
    const camZ = state.camera.position.z;
    const motion = reducedMotion ? 0.12 : 1;
    const eraBoost = era === "2027" ? 1.25 : 1.0;

    // Trigger Hero Wish Sky Lantern whenever wishLaunchId increments
    if (wishLaunchId > 0 && wishLaunchId !== wishState.current.lastLaunchId) {
      wishState.current.lastLaunchId = wishLaunchId;
      wishState.current.active = true;
      wishState.current.startX = camX;
      wishState.current.startZ = camZ - 10;
      wishState.current.y = 1.5;
      wishState.current.age = 0;
    }

    // 1. Update Floating Paper Water Lanterns (Hoa Đăng) wrapping seamlessly around camera Z
    const petalsMesh = lotusPetalsRef.current;
    const coresMesh = lotusCoresRef.current;
    if (petalsMesh && coresMesh) {
      const spanZ = 140;
      const anchorZ = camZ - 48;

      for (let i = 0; i < lotusCount; i++) {
        const ph = seeds.lPhase[i];
        const sc = seeds.lScale[i];
        const warmth = seeds.lWarmth[i];

        if (!reducedMotion) {
          seeds.lz[i] -= dt * seeds.lSpeed[i] * 0.42;
        }

        let relZ = seeds.lz[i] - anchorZ;
        relZ = ((((relZ + spanZ * 0.5) % spanZ) + spanZ) % spanZ) - spanZ * 0.5;
        const wz = anchorZ + relZ;
        const wx = seeds.lx[i] + Math.sin(elapsed * 0.38 + ph) * 0.52 * motion;
        const wy = 0.08 + Math.sin(elapsed * 1.28 + ph) * 0.032 * motion;

        // Rice-paper outer lantern cup
        seeds.dummy.position.set(wx, wy + 0.06, wz);
        seeds.dummy.rotation.set(
          Math.sin(elapsed * 0.85 + ph) * 0.045 * motion,
          elapsed * 0.14 * motion + ph,
          Math.cos(elapsed * 0.78 + ph) * 0.045 * motion
        );
        seeds.dummy.scale.setScalar(sc);
        seeds.dummy.updateMatrix();
        petalsMesh.setMatrixAt(i, seeds.dummy.matrix);

        // Organic dual-frequency wax candle flicker inside each lantern
        const flicker =
          1.0 +
          (Math.sin(elapsed * 6.2 + ph * 3.1) * 0.13 +
            Math.sin(elapsed * 13.7 + ph * 7.3) * 0.07) *
            motion;
        seeds.dummy.position.set(wx, wy + 0.14, wz);
        seeds.dummy.rotation.set(0, 0, 0);
        seeds.dummy.scale.set(sc * flicker, sc * 1.45 * flicker, sc * flicker);
        seeds.dummy.updateMatrix();
        coresMesh.setMatrixAt(i, seeds.dummy.matrix);

        // Subtle organic per-candle brightness modulation (triggers natural HDR Bloom)
        const lum = warmth * (0.88 + 0.18 * flicker);
        seeds.flameColor.setRGB(1.0 * lum, 0.82 * lum, 0.46 * lum);
        coresMesh.setColorAt(i, seeds.flameColor);

        if (!seeds.petalColorsInitialized) {
          seeds.color.set(
            PAPER_LANTERN_PALETTE[i % PAPER_LANTERN_PALETTE.length]
          );
          petalsMesh.setColorAt(i, seeds.color);
        }
      }

      petalsMesh.instanceMatrix.needsUpdate = true;
      coresMesh.instanceMatrix.needsUpdate = true;
      if (coresMesh.instanceColor) {
        coresMesh.instanceColor.needsUpdate = true;
      }
      if (!seeds.petalColorsInitialized && petalsMesh.instanceColor) {
        petalsMesh.instanceColor.needsUpdate = true;
        seeds.petalColorsInitialized = true;
      }
    }

    // 2. Update Rising Parchment Sky Lanterns (Đèn Trời) + Hot Base Flame Cores
    const skyBodies = skyBodiesRef.current;
    const skyFlames = skyFlamesRef.current;
    if (skyBodies && skyFlames) {
      const spanZ = 140;
      const anchorZ = camZ - 58;

      for (let i = 0; i < skyLanternCount; i++) {
        const ph = seeds.sPhase[i];
        const sc = seeds.sScale[i];

        if (!reducedMotion) {
          seeds.sy[i] += dt * seeds.sSpeed[i] * eraBoost;
          if (seeds.sy[i] > 38) {
            seeds.sy[i] = 1.8;
          }
        }

        let relZ = seeds.sz[i] - anchorZ;
        relZ = ((((relZ + spanZ * 0.5) % spanZ) + spanZ) % spanZ) - spanZ * 0.5;
        const wz = anchorZ + relZ;
        const wx = seeds.sx[i] + Math.sin(elapsed * 0.42 + ph) * 1.15 * motion;
        const wy = seeds.sy[i];
        const tiltX = Math.sin(elapsed * 0.65 + ph) * 0.065 * motion;
        const tiltZ = Math.cos(elapsed * 0.58 + ph) * 0.065 * motion;

        seeds.dummy.position.set(wx, wy, wz);
        seeds.dummy.rotation.set(tiltX, elapsed * 0.14 * motion + ph, tiltZ);
        seeds.dummy.scale.setScalar(sc);
        seeds.dummy.updateMatrix();
        skyBodies.setMatrixAt(i, seeds.dummy.matrix);

        // Hot white-gold flame at the lower opening of the sky lantern
        const flameFlicker =
          0.92 + Math.sin(elapsed * 7.8 + ph * 4.3) * 0.14 * motion;
        seeds.dummy.position.set(wx, wy - 0.34 * sc, wz);
        seeds.dummy.rotation.set(0, 0, 0);
        seeds.dummy.scale.setScalar(sc * flameFlicker);
        seeds.dummy.updateMatrix();
        skyFlames.setMatrixAt(i, seeds.dummy.matrix);

        if (!seeds.skyColorsInitialized) {
          // Subtle parchment hue variation across distant sky lanterns
          const tone = 0.86 + (i % 5) * 0.06;
          seeds.color.setRGB(0.91 * tone, 0.62 * tone, 0.29 * tone);
          skyBodies.setColorAt(i, seeds.color);
        }
      }

      skyBodies.instanceMatrix.needsUpdate = true;
      skyFlames.instanceMatrix.needsUpdate = true;
      if (!seeds.skyColorsInitialized && skyBodies.instanceColor) {
        skyBodies.instanceColor.needsUpdate = true;
        seeds.skyColorsInitialized = true;
      }
    }

    // 3. Animate Hero Wish Sky Lantern when launched
    const hero = heroWishRef.current;
    if (hero) {
      const ws = wishState.current;
      if (ws.active) {
        ws.age += dt;
        ws.y += dt * (reducedMotion ? 3.8 : 2.35);
        const swayX = Math.sin(ws.age * 1.35) * 1.05;
        const driftZ = -ws.age * 1.25;
        hero.visible = true;
        hero.position.set(ws.startX + swayX, ws.y, ws.startZ + driftZ);
        hero.rotation.y = ws.age * 0.42;
        hero.rotation.z = Math.sin(ws.age * 1.05) * 0.07;
        const fadeOut = ws.y > 24 ? Math.max(0, 1 - (ws.y - 24) / 4) : 1;
        hero.scale.setScalar(0.35 + Math.min(0.85, ws.age * 0.9) * fadeOut);

        if (ws.y >= 28) {
          ws.active = false;
          hero.visible = false;
        }
      } else {
        hero.visible = false;
      }
    }
  });

  return (
    <group>
      {/* Floating Rice-Paper Water Lanterns (Hoa Đăng) on Mirror Lake Surface */}
      <instancedMesh
        ref={lotusPetalsRef}
        args={[resources.lotusPetalGeom, resources.lotusPetalMat, lotusCount]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={lotusCoresRef}
        args={[resources.lotusCoreGeom, resources.lotusCoreMat, lotusCount]}
        frustumCulled={false}
      />

      {/* Rising Parchment-Amber Sky Lanterns (Đèn Trời) & Base Flame Cores */}
      <instancedMesh
        ref={skyBodiesRef}
        args={[resources.skyBodyGeom, resources.skyBodyMat, skyLanternCount]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={skyFlamesRef}
        args={[resources.skyFlameGeom, resources.skyFlameMat, skyLanternCount]}
        frustumCulled={false}
      />

      {/* Hero Wish Sky Lantern launched when user sends a 2027 Wish */}
      <group ref={heroWishRef} visible={false}>
        <mesh
          geometry={resources.heroBodyGeom}
          material={resources.heroBodyMat}
        />
        <mesh
          geometry={resources.heroCoreGeom}
          material={resources.heroCoreMat}
          position={[0, -0.46, 0]}
        />
        <pointLight
          position={[0, -0.35, 0]}
          color="#FFB85C"
          intensity={42}
          distance={24}
          decay={2}
        />
      </group>
    </group>
  );
}
