"use client";

import React, { useCallback, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

export interface LakeFireworks3DProps {
  active: boolean;
  centerZ: number;
  burstRequest: { id: number; x: number; y: number } | null;
  isMobile: boolean;
  reducedMotion: boolean;
}

// Authentic 35mm pyrotechnic palette (tungsten-gold, silver-titanium glitter, deep crimson, copper-amber)
const LAKE_FIREWORK_PALETTE = [
  new THREE.Color("#FFE4A0"), // Warm Tungsten Gold
  new THREE.Color("#E63B48"), // Deep Lacquer Crimson
  new THREE.Color("#E8F0FF"), // Silver-Titanium Glitter
  new THREE.Color("#FF9248"), // Copper-Amber Willow
  new THREE.Color("#FFF2CE"), // Hot Champagne Spark
  new THREE.Color("#E8A49A"), // Soft Rose-Bronze
];

const ROCKET_SPARK_COLOR = new THREE.Color("#FFF3D6");

const LAKE_FW_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (520.0 / max(1.0, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const LAKE_FW_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist = length(uv);
    if (dist > 0.5) discard;

    // Hot optical pinhole core + soft atmospheric scatter halo (triggers UnrealBloom cleanly)
    float core = exp(-dist * dist * 22.0);
    float halo = smoothstep(0.5, 0.0, dist) * 0.55;
    float intensity = (core + halo) * vAlpha;
    vec3 col = mix(vColor * 1.9, vec3(1.25, 1.2, 1.1), core * 0.6);

    gl_FragColor = vec4(col, intensity);
  }
`;

const FLASH_POOL_SIZE = 3;
const ROCKET_POOL_SIZE = 6;

interface RocketSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  targetY: number;
  styleIndex: number;
  trailTimer: number;
}

interface FlashSlot {
  intensity: number;
  age: number;
  duration: number;
  x: number;
  y: number;
  z: number;
  r: number;
  g: number;
  b: number;
}

export function LakeFireworks3D({
  active,
  centerZ,
  burstRequest,
  isMobile,
  reducedMotion,
}: LakeFireworks3DProps) {
  // Fixed GPU-light particle pool so resizing across breakpoints never resets active bursts
  const poolSize = 1800;
  const centerZRef = useRef(centerZ);
  centerZRef.current = centerZ;

  const flashLight0Ref = useRef<THREE.PointLight | null>(null);
  const flashLight1Ref = useRef<THREE.PointLight | null>(null);
  const flashLight2Ref = useRef<THREE.PointLight | null>(null);
  const flashLightRefs = useMemo(
    () => [flashLight0Ref, flashLight1Ref, flashLight2Ref],
    []
  );

  // Pre-allocated typed particle buffers, rocket pool & dynamic flash-light pool (ZERO allocations in useFrame)
  const sim = useMemo(() => {
    const rockets: RocketSlot[] = [];
    for (let i = 0; i < ROCKET_POOL_SIZE; i++) {
      rockets.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        targetY: 16,
        styleIndex: 0,
        trailTimer: 0,
      });
    }

    const flashes: FlashSlot[] = [];
    for (let i = 0; i < FLASH_POOL_SIZE; i++) {
      flashes.push({
        intensity: 0,
        age: 1,
        duration: 0.85,
        x: 0,
        y: 16,
        z: -20,
        r: 1,
        g: 0.88,
        b: 0.65,
      });
    }

    return {
      positions: new Float32Array(poolSize * 3),
      velocities: new Float32Array(poolSize * 3),
      colors: new Float32Array(poolSize * 3),
      ages: new Float32Array(poolSize),
      lifetimes: new Float32Array(poolSize),
      sizes: new Float32Array(poolSize),
      alphas: new Float32Array(poolSize),
      cursor: 0,
      cooldown: 0.3,
      burstSeq: 0,
      lastRequestId: -1,
      rockets,
      rocketCursor: 0,
      flashes,
      flashCursor: 0,
    };
  }, [poolSize]);

  const { geometry, material } = useMemo(() => {
    sim.lifetimes.fill(0);
    sim.alphas.fill(0);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(sim.positions, 3));
    geom.setAttribute("aColor", new THREE.BufferAttribute(sim.colors, 3));
    geom.setAttribute("aSize", new THREE.BufferAttribute(sim.sizes, 1));
    geom.setAttribute("aAlpha", new THREE.BufferAttribute(sim.alphas, 1));

    const mat = new THREE.ShaderMaterial({
      vertexShader: LAKE_FW_VERTEX_SHADER,
      fragmentShader: LAKE_FW_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return { geometry: geom, material: mat };
  }, [sim]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  const triggerWaterFlash = useCallback(
    (x: number, y: number, z: number, col: THREE.Color) => {
      const slot = sim.flashes[sim.flashCursor];
      sim.flashCursor = (sim.flashCursor + 1) % FLASH_POOL_SIZE;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.r = col.r;
      slot.g = col.g;
      slot.b = col.b;
      slot.age = 0;
      slot.duration = 0.82;
      slot.intensity = isMobile ? 190 : 270;
    },
    [isMobile, sim]
  );

  const spawnBurst = useCallback(
    (ox: number, oy: number, oz: number, styleIndex: number) => {
      const particlesPerBurst = isMobile ? 105 : 180;
      const primary =
        LAKE_FIREWORK_PALETTE[styleIndex % LAKE_FIREWORK_PALETTE.length];
      const secondary =
        LAKE_FIREWORK_PALETTE[(styleIndex + 2) % LAKE_FIREWORK_PALETTE.length];
      const style = styleIndex % 3; // 0: Chrysanthemum, 1: Tungsten-Gold Willow, 2: Double Peony

      // Trigger physical PointLight flash illuminating mist & shimmering water waves below
      triggerWaterFlash(ox, oy, oz, primary);

      for (let i = 0; i < particlesPerBurst; i++) {
        const idx = sim.cursor;
        sim.cursor = (sim.cursor + 1) % poolSize;

        const u = Math.random();
        const v = Math.random();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);

        let speed = 6.4 + Math.random() * 6.0;
        let col = primary;
        let life = 1.9 + Math.random() * 1.15;
        let size = 1.65 + Math.random() * 1.45;

        if (style === 1) {
          // Graceful drooping Tungsten-Gold Willow
          col =
            i % 4 === 0 ? LAKE_FIREWORK_PALETTE[4] : LAKE_FIREWORK_PALETTE[0];
          speed = 5.0 + Math.random() * 4.8;
          life = 2.45 + Math.random() * 1.15;
          size = 1.85 + Math.random() * 1.3;
        } else if (style === 2) {
          // Crisp Double Peony with silver-titanium inner pistil
          const isInner = i < particlesPerBurst * 0.34;
          speed = isInner ? 4.2 + Math.random() * 1.6 : 9.2 + Math.random() * 3.2;
          col = isInner ? secondary : primary;
          life = isInner ? 1.55 + Math.random() * 0.5 : 2.05 + Math.random() * 0.8;
        }

        const sinP = Math.sin(phi);
        const i3 = idx * 3;
        sim.positions[i3] = ox;
        sim.positions[i3 + 1] = oy;
        sim.positions[i3 + 2] = oz;

        sim.velocities[i3] = sinP * Math.cos(theta) * speed;
        sim.velocities[i3 + 1] = Math.cos(phi) * speed;
        sim.velocities[i3 + 2] = sinP * Math.sin(theta) * speed;

        sim.colors[i3] = col.r;
        sim.colors[i3 + 1] = col.g;
        sim.colors[i3 + 2] = col.b;

        sim.ages[idx] = 0;
        sim.lifetimes[idx] = life;
        sim.sizes[idx] = size;
        sim.alphas[idx] = 1;
      }
    },
    [isMobile, poolSize, sim, triggerWaterFlash]
  );

  const launchRocket = useCallback(
    (targetX: number, targetY: number, targetZ: number, styleIndex: number) => {
      const slot = sim.rockets[sim.rocketCursor];
      sim.rocketCursor = (sim.rocketCursor + 1) % ROCKET_POOL_SIZE;

      const flightTime = 0.55 + Math.random() * 0.28;
      const startX = targetX + (Math.random() - 0.5) * 3.5;
      const startY = 0.6;
      const startZ = targetZ + (Math.random() - 0.5) * 2.5;

      slot.active = true;
      slot.x = startX;
      slot.y = startY;
      slot.z = startZ;
      slot.vx = (targetX - startX) / flightTime;
      slot.vy = (targetY - startY) / flightTime;
      slot.vz = (targetZ - startZ) / flightTime;
      slot.targetY = targetY;
      slot.styleIndex = styleIndex;
      slot.trailTimer = 0;
    },
    [sim]
  );

  // Immediate interactive burst when user taps the Mirror Lake night sky
  useEffect(() => {
    if (!active || !burstRequest) return;
    if (burstRequest.id === sim.lastRequestId) return;
    sim.lastRequestId = burstRequest.id;

    const cz = centerZRef.current;
    const ndcX = THREE.MathUtils.clamp(burstRequest.x, -1, 1);
    const ndcY = THREE.MathUtils.clamp(burstRequest.y, -1, 1);

    const bx = ndcX * 18;
    const by = 15 + ndcY * 6.5;
    const bz = cz - 18 - Math.abs(ndcX) * 6;

    sim.burstSeq += 1;
    spawnBurst(bx, by, bz, sim.burstSeq);
  }, [active, burstRequest, sim, spawnBurst]);

  // Opening celebratory volley over the Mirror Lake
  useEffect(() => {
    if (!active) return;
    const cz = centerZRef.current;
    spawnBurst(-9, 14.5, cz - 16, 0);
    spawnBurst(9, 16.5, cz - 20, 1);
    launchRocket(0, 19.5, cz - 24, 2);
    launchRocket(-4.5, 14, cz - 15, 3);
    sim.cooldown = reducedMotion ? 1.5 : 0.6;
  }, [active, reducedMotion, sim, spawnBurst, launchRocket]);

  useFrame((state, delta) => {
    if (!active) return;
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.getElapsedTime();
    const cz = centerZRef.current;

    // 1. Schedule new ascending firework rockets
    sim.cooldown -= dt;
    if (sim.cooldown <= 0) {
      sim.burstSeq += 1;
      const spreadX = (Math.random() - 0.5) * 32;
      const heightY = 12 + Math.random() * 12; // Y = 12..24m
      const depthZ = cz - 14 - Math.random() * 18; // centerZ - 14..-32m
      launchRocket(spreadX, heightY, depthZ, sim.burstSeq);
      sim.cooldown = reducedMotion
        ? 1.6 + Math.random() * 0.6
        : isMobile
        ? 0.78 + Math.random() * 0.42
        : 0.52 + Math.random() * 0.36;
    }

    // 2. Advance ascending rockets & emit crisp white-gold launch trail sparks
    for (let r = 0; r < ROCKET_POOL_SIZE; r++) {
      const rocket = sim.rockets[r];
      if (!rocket.active) continue;

      rocket.x += rocket.vx * dt;
      rocket.y += rocket.vy * dt;
      rocket.z += rocket.vz * dt;
      rocket.trailTimer += dt;

      if (rocket.trailTimer >= 0.018) {
        rocket.trailTimer = 0;
        const idx = sim.cursor;
        sim.cursor = (sim.cursor + 1) % poolSize;
        const i3 = idx * 3;
        sim.positions[i3] = rocket.x + (Math.random() - 0.5) * 0.14;
        sim.positions[i3 + 1] = rocket.y;
        sim.positions[i3 + 2] = rocket.z + (Math.random() - 0.5) * 0.14;

        sim.velocities[i3] = (Math.random() - 0.5) * 0.9;
        sim.velocities[i3 + 1] = -2.2 - Math.random() * 1.4;
        sim.velocities[i3 + 2] = (Math.random() - 0.5) * 0.9;

        sim.colors[i3] = ROCKET_SPARK_COLOR.r;
        sim.colors[i3 + 1] = ROCKET_SPARK_COLOR.g;
        sim.colors[i3 + 2] = ROCKET_SPARK_COLOR.b;

        sim.ages[idx] = 0;
        sim.lifetimes[idx] = 0.38 + Math.random() * 0.22;
        sim.sizes[idx] = 1.35 + Math.random() * 0.65;
        sim.alphas[idx] = 0.95;
      }

      if (rocket.y >= rocket.targetY) {
        rocket.active = false;
        spawnBurst(rocket.x, rocket.y, rocket.z, rocket.styleIndex);
      }
    }

    // 3. Update physical PointLight water-flash illumination (exponential decay over ~0.82s)
    for (let f = 0; f < FLASH_POOL_SIZE; f++) {
      const slot = sim.flashes[f];
      const light = flashLightRefs[f].current;
      if (!light) continue;

      if (slot.age < slot.duration) {
        slot.age += dt;
        const t = Math.min(1, slot.age / slot.duration);
        // Fast optical peak followed by smooth atmospheric decay
        const decay = Math.pow(1 - t, 2.4);
        light.position.set(slot.x, slot.y, slot.z);
        light.color.setRGB(slot.r, slot.g, slot.b);
        light.intensity = slot.intensity * decay;
      } else {
        light.intensity = 0;
      }
    }

    // 4. Integrate burst & trail particles with natural air drag, gravity droop & glitter flicker
    const drag = Math.pow(0.952, dt * 60);
    const gravity = 4.1;

    for (let i = 0; i < poolSize; i++) {
      const life = sim.lifetimes[i];
      if (life <= 0) continue;

      const age = sim.ages[i] + dt;
      sim.ages[i] = age;
      if (age >= life) {
        sim.lifetimes[i] = 0;
        sim.alphas[i] = 0;
        continue;
      }

      const i3 = i * 3;
      sim.velocities[i3] *= drag;
      sim.velocities[i3 + 1] = sim.velocities[i3 + 1] * drag - gravity * dt;
      sim.velocities[i3 + 2] *= drag;

      sim.positions[i3] += sim.velocities[i3] * dt;
      sim.positions[i3 + 1] += sim.velocities[i3 + 1] * dt;
      sim.positions[i3 + 2] += sim.velocities[i3 + 2] * dt;

      const p = age / life;
      // Magnesium glitter twinkle in second half of spark trajectory
      const twinkle =
        p > 0.52 ? 0.58 + 0.42 * Math.sin(elapsed * 30 + i * 3.7) : 1;
      sim.alphas[i] = Math.max(0, (1 - p * p) * twinkle);
    }

    (geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (geometry.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
    (geometry.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    (geometry.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
  });

  if (!active) {
    return null;
  }

  return (
    <group>
      <points
        geometry={geometry}
        material={material}
        frustumCulled={false}
      />
      {/* Dynamic Water-Flash PointLights physically illuminating the mist & dark lake waves */}
      <pointLight ref={flashLight0Ref} intensity={0} distance={78} decay={1.5} />
      <pointLight ref={flashLight1Ref} intensity={0} distance={78} decay={1.5} />
      <pointLight ref={flashLight2Ref} intensity={0} distance={78} decay={1.5} />
    </group>
  );
}
