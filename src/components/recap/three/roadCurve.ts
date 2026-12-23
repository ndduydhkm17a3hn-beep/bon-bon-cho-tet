import * as THREE from "three";
import type { SeasonId } from "@/types/recap";

export const ROAD_LENGTH = 160;

export interface SeasonStopRange {
  start: number;
  end: number;
  center: number;
  t: number;
}

export const SEASON_STOPS: {
  intro: SeasonStopRange;
  xuan: SeasonStopRange;
  ha: SeasonStopRange;
  thu: SeasonStopRange;
  dong: SeasonStopRange;
  plaza: SeasonStopRange;
} = {
  intro: { start: 0.0, end: 0.08, center: 0.02, t: 0.02 },
  xuan: { start: 0.08, end: 0.28, center: 0.18, t: 0.18 },
  ha: { start: 0.28, end: 0.48, center: 0.38, t: 0.38 },
  thu: { start: 0.48, end: 0.68, center: 0.58, t: 0.58 },
  dong: { start: 0.68, end: 0.86, center: 0.77, t: 0.77 },
  plaza: { start: 0.94, end: 1.0, center: 0.98, t: 0.98 },
};

const CURVE_CONTROL_POINTS: readonly [number, number, number][] = [
  [0, 0, 0],
  [1.6, 0.15, -16],
  [6.4, 0.75, -33],
  [2.2, 1.05, -51],
  [-6.2, 0.7, -69],
  [-4.6, 1.25, -87],
  [4.0, 0.95, -105],
  [5.4, 0.65, -123],
  [1.4, 1.25, -142],
  [0, 1.6, -157],
  [0, 1.6, -162],
];

export function createRoadCurve(): THREE.CatmullRomCurve3 {
  const points = CURVE_CONTROL_POINTS.map(
    ([x, y, z]) => new THREE.Vector3(x, y, z)
  );
  return new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.5);
}

export function getSeasonAtProgress(t: number): SeasonId {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
  if (clamped < SEASON_STOPS.xuan.end) return "xuan";
  if (clamped < SEASON_STOPS.ha.end) return "ha";
  if (clamped < SEASON_STOPS.thu.end) return "thu";
  return "dong";
}

export interface RoadFrame {
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  headingY: number;
}

export function getRoadFrameAt(
  curve: THREE.CatmullRomCurve3,
  t: number
): RoadFrame {
  const clamped = Math.max(0.0001, Math.min(0.9999, t));
  const point = curve.getPointAt(clamped);
  const tangent = curve.getTangentAt(clamped).normalize();
  // Forward x Up = (-tan.z, 0, tan.x) -> points to the driver's right side
  const right = new THREE.Vector3(-tangent.z, 0, tangent.x);
  if (right.lengthSq() < 1e-6) {
    right.set(1, 0, 0);
  } else {
    right.normalize();
  }
  const headingY = Math.atan2(tangent.x, tangent.z);
  return { point, tangent, right, headingY };
}

export interface PhotoPlacement {
  position: [number, number, number];
  rotationY: number;
  t: number;
  side: -1 | 1;
}

export function computePhotoPlacement(
  seasonId: SeasonId,
  indexInSeason: number,
  totalInSeason: number,
  curve: THREE.CatmullRomCurve3
): PhotoPlacement {
  const range = SEASON_STOPS[seasonId];
  const padStart = range.start + 0.015;
  const padEnd = range.end - 0.015;
  const span = Math.max(0.01, padEnd - padStart);

  const ratio =
    totalInSeason <= 1 ? 0.5 : indexInSeason / Math.max(1, totalInSeason - 1);
  const t = padStart + ratio * span;
  const side: -1 | 1 = indexInSeason % 2 === 0 ? -1 : 1;

  const { point, tangent, right } = getRoadFrameAt(curve, t);

  // Alternate gracefully outside the wide open boulevard with subtle depth stagger (~5.8..6.6m)
  const stagger = ((indexInSeason % 3) - 1) * 0.38;
  const lateralDistance = 6.18 + stagger;
  const elevation = 2.55 + (indexInSeason % 2 === 0 ? 0.08 : 0.38);

  const px = point.x + right.x * side * lateralDistance;
  const py = point.y + elevation;
  const pz = point.z + right.z * side * lateralDistance;

  // Face back toward approaching camera (-tangent) angled ~22° inward toward road
  const faceApproachY = Math.atan2(-tangent.x, -tangent.z);
  const rotationY = faceApproachY - side * 0.38;

  return {
    position: [px, py, pz],
    rotationY,
    t,
    side,
  };
}

const COLLECTIBLE_PLACEMENT_META: Record<
  SeasonId,
  { tOffset: number; side: -1 | 1 }
> = {
  xuan: { tOffset: 0.02, side: 1 },
  ha: { tOffset: 0.01, side: -1 },
  thu: { tOffset: 0.02, side: 1 },
  dong: { tOffset: 0.01, side: -1 },
};

export function getCollectiblePosition(
  seasonId: SeasonId,
  curve: THREE.CatmullRomCurve3
): [number, number, number] {
  const range = SEASON_STOPS[seasonId];
  const meta = COLLECTIBLE_PLACEMENT_META[seasonId];
  const t = Math.min(0.88, Math.max(0.08, range.center + meta.tOffset));
  const { point, right } = getRoadFrameAt(curve, t);
  const lateral = 3.65;

  return [
    point.x + right.x * meta.side * lateral,
    point.y + 1.05,
    point.z + right.z * meta.side * lateral,
  ];
}
