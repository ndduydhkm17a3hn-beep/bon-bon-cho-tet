"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { SEASON_STOPS } from "@/components/recap/three/roadCurve";

export interface TetSkyAndAtmosphereProps {
  progressRef: React.MutableRefObject<number>;
  era: "2026" | "2027";
  isMobile: boolean;
  reducedMotion: boolean;
}

interface PaletteStop {
  t: number;
  zenith: THREE.Color;
  midSky: THREE.Color;
  horizon: THREE.Color;
  bottom: THREE.Color;
  sunColor: THREE.Color;
  cloudLight: THREE.Color;
  cloudShadow: THREE.Color;
  fog: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  rimColor: THREE.Color;
  sunIntensity: number;
  hemiIntensity: number;
  sunDir: THREE.Vector3;
}

const SEASON_PALETTES: readonly PaletteStop[] = [
  {
    // Xuân: Makoto Shinkai crisp morning azure + sakura rose + warm cream sunrise
    t: SEASON_STOPS.xuan.center,
    zenith: new THREE.Color("#4B93F5"),
    midSky: new THREE.Color("#B8D9FF"),
    horizon: new THREE.Color("#FFD4CE"),
    bottom: new THREE.Color("#FFF4E2"),
    sunColor: new THREE.Color("#FFE4B0"),
    cloudLight: new THREE.Color("#FFFDF8"),
    cloudShadow: new THREE.Color("#DFB8D4"),
    fog: new THREE.Color("#FFECE2"),
    hemiSky: new THREE.Color("#E8F2FF"),
    hemiGround: new THREE.Color("#CFA382"),
    rimColor: new THREE.Color("#FFD3B6"),
    sunIntensity: 2.55,
    hemiIntensity: 1.05,
    sunDir: new THREE.Vector3(0.42, 0.34, -0.84).normalize(),
  },
  {
    // Hạ: Studio Ghibli radiant cerulean blue summer sky + crisp cumulus clouds
    t: SEASON_STOPS.ha.center,
    zenith: new THREE.Color("#1C74E4"),
    midSky: new THREE.Color("#6FC4FF"),
    horizon: new THREE.Color("#FDE9B0"),
    bottom: new THREE.Color("#FFFBEB"),
    sunColor: new THREE.Color("#FFF3B8"),
    cloudLight: new THREE.Color("#FFFFFF"),
    cloudShadow: new THREE.Color("#9EC0EB"),
    fog: new THREE.Color("#EEF6FF"),
    hemiSky: new THREE.Color("#CFEBFF"),
    hemiGround: new THREE.Color("#B99C6B"),
    rimColor: new THREE.Color("#FFF0B8"),
    sunIntensity: 2.85,
    hemiIntensity: 1.12,
    sunDir: new THREE.Vector3(0.3, 0.54, -0.78).normalize(),
  },
  {
    // Thu: Shinkai golden-hour Hội An sunset (violet zenith -> tangerine -> amber)
    t: SEASON_STOPS.thu.center,
    zenith: new THREE.Color("#4C2A9B"),
    midSky: new THREE.Color("#B54B88"),
    horizon: new THREE.Color("#FB853C"),
    bottom: new THREE.Color("#FDE68A"),
    sunColor: new THREE.Color("#FFC145"),
    cloudLight: new THREE.Color("#FFE49C"),
    cloudShadow: new THREE.Color("#7E3B78"),
    fog: new THREE.Color("#FAD8B4"),
    hemiSky: new THREE.Color("#FDBA74"),
    hemiGround: new THREE.Color("#7D4A3F"),
    rimColor: new THREE.Color("#FFAE52"),
    sunIntensity: 2.35,
    hemiIntensity: 0.92,
    sunDir: new THREE.Vector3(-0.34, 0.22, -0.91).normalize(),
  },
  {
    // Đông: Cozy 29 Tết twilight (deep indigo -> rose crimson -> lantern gold)
    t: SEASON_STOPS.dong.center,
    zenith: new THREE.Color("#231D68"),
    midSky: new THREE.Color("#6B2D70"),
    horizon: new THREE.Color("#E13B5D"),
    bottom: new THREE.Color("#FCD385"),
    sunColor: new THREE.Color("#FF924C"),
    cloudLight: new THREE.Color("#FFC48C"),
    cloudShadow: new THREE.Color("#4A255E"),
    fog: new THREE.Color("#4B2D5C"),
    hemiSky: new THREE.Color("#F9A8B8"),
    hemiGround: new THREE.Color("#452D4B"),
    rimColor: new THREE.Color("#FF9B70"),
    sunIntensity: 1.7,
    hemiIntensity: 0.85,
    sunDir: new THREE.Vector3(-0.18, 0.15, -0.97).normalize(),
  },
];

const NIGHT_2027_PALETTE: PaletteStop = {
  t: 1,
  zenith: new THREE.Color("#080620"),
  midSky: new THREE.Color("#141040"),
  horizon: new THREE.Color("#291759"),
  bottom: new THREE.Color("#3D1B63"),
  sunColor: new THREE.Color("#FFD166"),
  cloudLight: new THREE.Color("#694A9E"),
  cloudShadow: new THREE.Color("#1E1544"),
  fog: new THREE.Color("#151038"),
  hemiSky: new THREE.Color("#6E74F2"),
  hemiGround: new THREE.Color("#2A1654"),
  rimColor: new THREE.Color("#A88BFF"),
  sunIntensity: 1.25,
  hemiIntensity: 0.8,
  sunDir: new THREE.Vector3(0.22, 0.44, -0.87).normalize(),
};

const PETAL_SEASON_COLORS: readonly [THREE.Color, THREE.Color, THREE.Color][] = [
  [new THREE.Color("#FF7597"), new THREE.Color("#FFB3C6"), new THREE.Color("#FFF0F3")], // Xuân
  [new THREE.Color("#FFB703"), new THREE.Color("#FFD166"), new THREE.Color("#FFF3B0")], // Hạ
  [new THREE.Color("#FB923C"), new THREE.Color("#F59E0B"), new THREE.Color("#E63946")], // Thu
  [new THREE.Color("#FF8FA3"), new THREE.Color("#FFD166"), new THREE.Color("#FFF0D6")], // Đông
];

const NIGHT_SPARK_COLORS: readonly THREE.Color[] = [
  new THREE.Color("#FFD166"),
  new THREE.Color("#FF9F1C"),
  new THREE.Color("#FFF3B0"),
];

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDirection;
  void main() {
    vWorldDirection = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Makoto Shinkai / Studio Ghibli Painterly Anime SkyDome Shader:
 * - Multi-stop atmospheric gradient (zenith -> midSky -> horizon -> bottom)
 * - Painterly FBM cumulus clouds with sunlit warm tops + pastel lavender/peach undersides
 * - Sun corona & horizon bloom
 * - Starry Milky Way galaxy reveal for Era 2027 Giao Thừa night
 */
const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uMidSky;
  uniform vec3 uHorizon;
  uniform vec3 uBottom;
  uniform vec3 uSunColor;
  uniform vec3 uCloudLight;
  uniform vec3 uCloudShadow;
  uniform vec3 uSunDir;
  uniform float uNightFactor;
  uniform float uTime;

  varying vec3 vWorldDirection;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float hash31(vec3 p) {
    p = fract(p * vec3(443.897, 441.423, 437.195));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }

  float noise2D(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float val = 0.0;
    float amp = 0.52;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      val += amp * noise2D(p);
      p = rot * p * 2.04 + vec2(17.1, 31.7);
      amp *= 0.5;
    }
    return val;
  }

  void main() {
    vec3 dir = normalize(vWorldDirection);
    vec3 sunDir = normalize(uSunDir);
    float h = dir.y;

    // 1. Lush 4-band anime atmospheric gradient
    vec3 col = mix(uBottom, uHorizon, smoothstep(-0.16, 0.04, h));
    col = mix(col, uMidSky, smoothstep(0.02, 0.28, h));
    col = mix(col, uZenith, smoothstep(0.22, 0.78, h));

    // Soft glowing horizon mist
    float horizonBand = exp(-abs(h - 0.02) * 11.0);
    col = mix(col, uHorizon * 1.08, horizonBand * 0.26);

    // 2. Solar / Lunar radiance & crisp disc
    float sunDot = max(dot(dir, sunDir), 0.0);
    float wideHalo = pow(sunDot, 5.0) * 0.22;
    float tightGlow = pow(sunDot, 42.0) * 0.58;
    float sunDisc = smoothstep(0.9965, 0.9991, sunDot);
    col += uSunColor * (wideHalo * (1.0 - 0.5 * uNightFactor) + tightGlow + sunDisc * 0.92);

    // 3. Painterly Makoto Shinkai Cumulus Clouds
    if (h > 0.015 && uNightFactor < 0.96) {
      vec2 proj = dir.xz / (h + 0.24);
      vec2 wind = vec2(uTime * 0.014, uTime * 0.008);
      vec2 uv = proj * 0.78 + wind;

      // Domain-warped billowy cumulus puffs
      float warp = fbm(uv * 0.9 + vec2(3.1, 7.4));
      float baseCloud = fbm(uv + vec2(warp * 0.65, -warp * 0.45));

      // Directional highlight sample shifted toward the sun for sunlit anime cloud tops
      vec2 sunStep = sunDir.xz * 0.22;
      float litSample = fbm(uv + sunStep + vec2(warp * 0.65, -warp * 0.45));

      // Crisp painted anime silhouette edge + billowing volume
      float density = smoothstep(0.46, 0.72, baseCloud);
      // Secondary high wispy cirrus layer
      float cirrus = smoothstep(0.56, 0.84, fbm(proj * 1.45 - wind * 0.7)) * 0.35;

      // Shading: bright sunlit tops + pastel lavender/peach undersides
      float sunLit = clamp((baseCloud - litSample) * 2.8 + 0.55 + pow(sunDot, 4.0) * 0.45, 0.0, 1.0);
      // Slight quantized painterly softness (Shinkai cel-painted brush feel)
      float paintedLit = mix(sunLit, smoothstep(0.28, 0.76, sunLit), 0.65);
      vec3 cloudCol = mix(uCloudShadow, uCloudLight, paintedLit);
      // Silver-gold cloud rim near sun
      cloudCol += uSunColor * pow(sunDot, 10.0) * 0.38 * (1.0 - density * 0.35);

      float heightFade = smoothstep(0.015, 0.16, h) * (1.0 - smoothstep(0.68, 0.96, h));
      float cloudAlpha = clamp((density * 0.88 + cirrus) * heightFade * (1.0 - uNightFactor * 0.92), 0.0, 0.92);
      col = mix(col, cloudCol, cloudAlpha);
    }

    // 4. Era 2027 Deep Festival Night: Milky Way ribbon + twinkling stars
    if (h > 0.03 && uNightFactor > 0.04) {
      float horizonFade = smoothstep(0.03, 0.24, h);

      // Subtle violet-indigo Milky Way band
      float mwDist = abs(dir.x * 0.62 + dir.y * 0.52 - 0.18);
      float mwMask = exp(-mwDist * mwDist * 14.0) * fbm(dir.xz * 4.5 + vec2(1.2, 4.7));
      col += vec3(0.42, 0.32, 0.75) * mwMask * horizonFade * uNightFactor * 0.42;

      // Multi-scale crisp twinkling stars
      vec3 starCellA = floor(dir * 185.0);
      float seedA = hash31(starCellA);
      if (seedA > 0.991) {
        float twinkle = 0.55 + 0.45 * sin(uTime * 3.4 + seedA * 92.0);
        vec3 starTint = mix(vec3(1.0, 0.92, 0.76), vec3(0.8, 0.9, 1.0), fract(seedA * 113.0));
        col += starTint * twinkle * horizonFade * uNightFactor * 1.2;
      }

      vec3 starCellB = floor(dir * 310.0);
      float seedB = hash31(starCellB);
      if (seedB > 0.995) {
        float twinkleB = 0.5 + 0.5 * sin(uTime * 4.8 + seedB * 64.0);
        col += vec3(1.0, 0.96, 0.88) * twinkleB * horizonFade * uNightFactor * 0.8;
      }
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function TetSkyAndAtmosphere({
  progressRef,
  era,
  isMobile,
  reducedMotion,
}: TetSkyAndAtmosphereProps) {
  const skyMeshRef = useRef<THREE.Mesh | null>(null);
  const fogRef = useRef<THREE.Fog | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const sunTargetRef = useRef<THREE.Object3D | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const particlesRef = useRef<THREE.InstancedMesh | null>(null);

  const particleCount = isMobile ? 80 : 190;

  // Pre-allocated scratch values so useFrame executes with ZERO allocations
  const scratch = useMemo(
    () => ({
      zenith: new THREE.Color(),
      midSky: new THREE.Color(),
      horizon: new THREE.Color(),
      bottom: new THREE.Color(),
      sunColor: new THREE.Color(),
      cloudLight: new THREE.Color(),
      cloudShadow: new THREE.Color(),
      fog: new THREE.Color(),
      hemiSky: new THREE.Color(),
      hemiGround: new THREE.Color(),
      rimColor: new THREE.Color(),
      sunDir: new THREE.Vector3(),
      dummy: new THREE.Object3D(),
      particleColor: new THREE.Color(),
      nightBlend: 0,
      lastColorBucket: -1,
    }),
    []
  );

  const skyMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uZenith: { value: SEASON_PALETTES[0].zenith.clone() },
        uMidSky: { value: SEASON_PALETTES[0].midSky.clone() },
        uHorizon: { value: SEASON_PALETTES[0].horizon.clone() },
        uBottom: { value: SEASON_PALETTES[0].bottom.clone() },
        uSunColor: { value: SEASON_PALETTES[0].sunColor.clone() },
        uCloudLight: { value: SEASON_PALETTES[0].cloudLight.clone() },
        uCloudShadow: { value: SEASON_PALETTES[0].cloudShadow.clone() },
        uSunDir: { value: SEASON_PALETTES[0].sunDir.clone() },
        uNightFactor: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
  }, []);

  const skyGeometry = useMemo(() => new THREE.SphereGeometry(240, 32, 24), []);
  const particleGeometry = useMemo(() => new THREE.PlaneGeometry(0.24, 0.16), []);
  const particleMaterial = useMemo(() => {
    return new THREE.MeshBasicMaterial({
      color: "#FFFFFF",
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
  }, []);

  // Deterministic particle seed buffers (no hydration or per-frame allocations)
  const particleSeeds = useMemo(() => {
    const posX = new Float32Array(particleCount);
    const posY = new Float32Array(particleCount);
    const posZ = new Float32Array(particleCount);
    const phase = new Float32Array(particleCount);
    const speed = new Float32Array(particleCount);
    const scale = new Float32Array(particleCount);

    let seed = 20260217;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < particleCount; i++) {
      posX[i] = (nextRand() - 0.5) * 44;
      posY[i] = 0.8 + nextRand() * 14;
      posZ[i] = (nextRand() - 0.5) * 52;
      phase[i] = nextRand() * Math.PI * 2;
      speed[i] = 0.55 + nextRand() * 0.95;
      scale[i] = 0.65 + nextRand() * 0.9;
    }

    return { posX, posY, posZ, phase, speed, scale };
  }, [particleCount]);

  // Dispose manually created GPU resources on unmount
  useEffect(() => {
    return () => {
      skyGeometry.dispose();
      skyMaterial.dispose();
      particleGeometry.dispose();
      particleMaterial.dispose();
    };
  }, [skyGeometry, skyMaterial, particleGeometry, particleMaterial]);

  // Ensure directional light target is bound once mounted
  useEffect(() => {
    if (sunLightRef.current && sunTargetRef.current) {
      sunLightRef.current.target = sunTargetRef.current;
    }
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.getElapsedTime();
    const t = Math.max(0, Math.min(1, progressRef.current));

    let idxA = 0;
    let idxB = 0;
    let localMix = 0;

    if (t <= SEASON_PALETTES[0].t) {
      idxA = 0;
      idxB = 0;
      localMix = 0;
    } else if (t >= SEASON_PALETTES[SEASON_PALETTES.length - 1].t) {
      idxA = SEASON_PALETTES.length - 1;
      idxB = SEASON_PALETTES.length - 1;
      localMix = 0;
    } else {
      for (let i = 0; i < SEASON_PALETTES.length - 1; i++) {
        if (t >= SEASON_PALETTES[i].t && t <= SEASON_PALETTES[i + 1].t) {
          idxA = i;
          idxB = i + 1;
          localMix =
            (t - SEASON_PALETTES[i].t) /
            Math.max(0.001, SEASON_PALETTES[i + 1].t - SEASON_PALETTES[i].t);
          break;
        }
      }
    }

    const stopA = SEASON_PALETTES[idxA];
    const stopB = SEASON_PALETTES[idxB];

    scratch.zenith.lerpColors(stopA.zenith, stopB.zenith, localMix);
    scratch.midSky.lerpColors(stopA.midSky, stopB.midSky, localMix);
    scratch.horizon.lerpColors(stopA.horizon, stopB.horizon, localMix);
    scratch.bottom.lerpColors(stopA.bottom, stopB.bottom, localMix);
    scratch.sunColor.lerpColors(stopA.sunColor, stopB.sunColor, localMix);
    scratch.cloudLight.lerpColors(stopA.cloudLight, stopB.cloudLight, localMix);
    scratch.cloudShadow.lerpColors(stopA.cloudShadow, stopB.cloudShadow, localMix);
    scratch.fog.lerpColors(stopA.fog, stopB.fog, localMix);
    scratch.hemiSky.lerpColors(stopA.hemiSky, stopB.hemiSky, localMix);
    scratch.hemiGround.lerpColors(stopA.hemiGround, stopB.hemiGround, localMix);
    scratch.rimColor.lerpColors(stopA.rimColor, stopB.rimColor, localMix);
    scratch.sunDir.lerpVectors(stopA.sunDir, stopB.sunDir, localMix).normalize();

    let sunIntensity = THREE.MathUtils.lerp(
      stopA.sunIntensity,
      stopB.sunIntensity,
      localMix
    );
    let hemiIntensity = THREE.MathUtils.lerp(
      stopA.hemiIntensity,
      stopB.hemiIntensity,
      localMix
    );

    const targetNight = era === "2027" ? 1 : t > 0.85 ? (t - 0.85) * 2.2 : 0;
    scratch.nightBlend = THREE.MathUtils.lerp(
      scratch.nightBlend,
      Math.min(1, targetNight),
      1 - Math.exp(-3.2 * dt)
    );

    if (scratch.nightBlend > 0.001) {
      const nb = scratch.nightBlend;
      scratch.zenith.lerp(NIGHT_2027_PALETTE.zenith, nb);
      scratch.midSky.lerp(NIGHT_2027_PALETTE.midSky, nb);
      scratch.horizon.lerp(NIGHT_2027_PALETTE.horizon, nb);
      scratch.bottom.lerp(NIGHT_2027_PALETTE.bottom, nb);
      scratch.sunColor.lerp(NIGHT_2027_PALETTE.sunColor, nb);
      scratch.cloudLight.lerp(NIGHT_2027_PALETTE.cloudLight, nb);
      scratch.cloudShadow.lerp(NIGHT_2027_PALETTE.cloudShadow, nb);
      scratch.fog.lerp(NIGHT_2027_PALETTE.fog, nb);
      scratch.hemiSky.lerp(NIGHT_2027_PALETTE.hemiSky, nb);
      scratch.hemiGround.lerp(NIGHT_2027_PALETTE.hemiGround, nb);
      scratch.rimColor.lerp(NIGHT_2027_PALETTE.rimColor, nb);
      scratch.sunDir.lerp(NIGHT_2027_PALETTE.sunDir, nb).normalize();
      sunIntensity = THREE.MathUtils.lerp(
        sunIntensity,
        NIGHT_2027_PALETTE.sunIntensity,
        nb
      );
      hemiIntensity = THREE.MathUtils.lerp(
        hemiIntensity,
        NIGHT_2027_PALETTE.hemiIntensity,
        nb
      );
    }

    // Update sky shader uniforms & track camera position
    skyMaterial.uniforms.uZenith.value.copy(scratch.zenith);
    skyMaterial.uniforms.uMidSky.value.copy(scratch.midSky);
    skyMaterial.uniforms.uHorizon.value.copy(scratch.horizon);
    skyMaterial.uniforms.uBottom.value.copy(scratch.bottom);
    skyMaterial.uniforms.uSunColor.value.copy(scratch.sunColor);
    skyMaterial.uniforms.uCloudLight.value.copy(scratch.cloudLight);
    skyMaterial.uniforms.uCloudShadow.value.copy(scratch.cloudShadow);
    skyMaterial.uniforms.uSunDir.value.copy(scratch.sunDir);
    skyMaterial.uniforms.uNightFactor.value =
      era === "2027" ? Math.max(0.55, scratch.nightBlend) : scratch.nightBlend * 0.68;
    skyMaterial.uniforms.uTime.value = reducedMotion ? 0 : elapsed;

    if (skyMeshRef.current) {
      skyMeshRef.current.position.copy(state.camera.position);
    }

    // Sync scene fog
    if (fogRef.current) {
      fogRef.current.color.copy(scratch.fog);
      fogRef.current.near = era === "2027" ? 34 : 28;
      fogRef.current.far = era === "2027" ? 175 : 148;
    }

    // Sync Hemisphere, Sun, and Golden-Hour Rim Directional Light
    if (hemiLightRef.current) {
      hemiLightRef.current.color.copy(scratch.hemiSky);
      hemiLightRef.current.groundColor.copy(scratch.hemiGround);
      hemiLightRef.current.intensity = hemiIntensity;
    }

    if (rimLightRef.current) {
      rimLightRef.current.color.copy(scratch.rimColor);
    }

    if (sunLightRef.current && sunTargetRef.current) {
      const focusX = state.camera.position.x * 0.65;
      const focusZ = state.camera.position.z - 10;
      sunTargetRef.current.position.set(focusX, 0.8, focusZ);
      sunTargetRef.current.updateMatrixWorld();

      sunLightRef.current.position.set(
        focusX + scratch.sunDir.x * 36,
        Math.max(12, scratch.sunDir.y * 42),
        focusZ + scratch.sunDir.z * 26 + 18
      );
      sunLightRef.current.color.copy(scratch.sunColor);
      sunLightRef.current.intensity = sunIntensity;
    }

    // Update 3D drifting blossom petals (2026) / rising golden sparks (2027)
    const mesh = particlesRef.current;
    if (mesh) {
      const camX = state.camera.position.x;
      const camZ = state.camera.position.z;
      const motionScale = reducedMotion ? 0.12 : 1;
      const isNight = era === "2027";
      const seasonBucket = isNight
        ? 4
        : t < 0.28
        ? 0
        : t < 0.48
        ? 1
        : t < 0.68
        ? 2
        : 3;

      const needsColorUpdate = scratch.lastColorBucket !== seasonBucket;

      for (let i = 0; i < particleCount; i++) {
        const ph = particleSeeds.phase[i];
        const sp = particleSeeds.speed[i];
        const sc = particleSeeds.scale[i];

        if (!reducedMotion) {
          if (isNight) {
            particleSeeds.posY[i] += dt * sp * 0.95;
            if (particleSeeds.posY[i] > 16) particleSeeds.posY[i] = 0.6;
          } else {
            particleSeeds.posY[i] -= dt * sp * 0.85;
            if (particleSeeds.posY[i] < 0.3) particleSeeds.posY[i] = 14.5;
          }
        }

        let relZ = particleSeeds.posZ[i] - (camZ - 14);
        relZ = ((((relZ + 26) % 52) + 52) % 52) - 26;
        const worldZ = camZ - 14 + relZ;

        const swayX = Math.sin(elapsed * sp * 0.9 + ph) * 1.15 * motionScale;
        const worldX = camX * 0.55 + particleSeeds.posX[i] + swayX;
        const worldY = particleSeeds.posY[i];

        scratch.dummy.position.set(worldX, worldY, worldZ);
        scratch.dummy.rotation.set(
          elapsed * sp * 1.1 * motionScale + ph,
          elapsed * sp * 0.8 * motionScale + ph * 0.7,
          Math.sin(elapsed * 0.7 + ph) * 0.9
        );
        const finalScale = isNight ? sc * 0.62 : sc;
        scratch.dummy.scale.set(finalScale, finalScale, finalScale);
        scratch.dummy.updateMatrix();
        mesh.setMatrixAt(i, scratch.dummy.matrix);

        if (needsColorUpdate) {
          const palette = isNight
            ? NIGHT_SPARK_COLORS
            : PETAL_SEASON_COLORS[seasonBucket];
          scratch.particleColor.copy(palette[i % palette.length]);
          mesh.setColorAt(i, scratch.particleColor);
        }
      }

      mesh.instanceMatrix.needsUpdate = true;
      if (needsColorUpdate && mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
        scratch.lastColorBucket = seasonBucket;
      }
    }
  });

  return (
    <>
      <fog ref={fogRef} attach="fog" args={["#FFECE2", 28, 148]} />

      {/* Makoto Shinkai / Ghibli Painterly Anime SkyDome */}
      <mesh
        ref={skyMeshRef}
        geometry={skyGeometry}
        material={skyMaterial}
        frustumCulled={false}
        renderOrder={-10}
      />

      {/* Crisp Anime-Balanced Ambient + Hemisphere Sky/Ground Fill */}
      <ambientLight intensity={era === "2027" ? 0.28 : 0.34} color="#FFF4E4" />
      <hemisphereLight
        ref={hemiLightRef}
        args={["#DCEBFF", "#9A7456", 0.96]}
      />

      {/* Primary Shadow-Casting Sun / Moon Key Light tuned for Corrugated Roofs & Zigzag Fan Pleats */}
      <object3D ref={sunTargetRef} position={[0, 0, -10]} />
      <directionalLight
        ref={sunLightRef}
        castShadow
        position={[20, 22, 14]}
        intensity={2.75}
        color="#FFE0A3"
        shadow-mapSize={[isMobile ? 1024 : 2048, isMobile ? 1024 : 2048]}
        shadow-camera-left={-28}
        shadow-camera-right={28}
        shadow-camera-top={28}
        shadow-camera-bottom={-28}
        shadow-camera-near={4}
        shadow-camera-far={108}
        shadow-normalBias={0.03}
        shadow-bias={-0.0002}
      />

      {/* Warm Golden-Amber Architectural Rim Light + Subtle Cool Indigo Counter-Fill */}
      <directionalLight
        ref={rimLightRef}
        position={[-18, 14, 18]}
        intensity={era === "2027" ? 0.72 : 0.92}
        color={era === "2027" ? "#9C84FF" : "#FFCE99"}
      />
      <directionalLight
        position={[12, 9, -22]}
        intensity={era === "2027" ? 0.55 : 0.42}
        color={era === "2027" ? "#6366F1" : "#93B4E8"}
      />

      {/* 3D Drifting Blossom Petals / Golden Festival Sparks */}
      <instancedMesh
        ref={particlesRef}
        args={[particleGeometry, particleMaterial, particleCount]}
        frustumCulled={false}
      />
    </>
  );
}
