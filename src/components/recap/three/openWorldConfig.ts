import type { SeasonId } from "@/types/recap";

export type WorldZoneId = "plaza" | "xuan" | "ha" | "thu" | "dong";

export const WORLD_RADIUS = 54;

export interface VehicleDriveState {
  x: number;
  z: number;
  heading: number;
  speed: number;
}

export interface WorldZoneConfig {
  id: WorldZoneId;
  seasonId?: SeasonId;
  label: string;
  shortLabel: string;
  sealName?: string;
  position: [number, number, number];
  spawnPos: [number, number, number];
  spawnHeading: number;
  color: string;
  radius: number;
}

export const WORLD_ZONES: readonly WorldZoneConfig[] = [
  {
    id: "plaza",
    label: "Sân Vận Động Trống Đồng & Bệ Linh Vật",
    shortLabel: "Trống Đồng",
    position: [0, 0, 0],
    spawnPos: [0, 0, 12],
    spawnHeading: Math.PI,
    color: "#FFD166",
    radius: 17,
  },
  {
    id: "xuan",
    seasonId: "xuan",
    label: "Khu Bắc Bộ (Tháp Rùa • Chùa Một Cột • Đoan Môn)",
    shortLabel: "Bắc Bộ",
    sealName: "Ấn Khai Xuân",
    position: [-24, 0, 22],
    spawnPos: [-17, 0, 17],
    spawnHeading: -Math.PI * 0.25,
    color: "#FF6B8B",
    radius: 16,
  },
  {
    id: "ha",
    seasonId: "ha",
    label: "Biển Đông (Cầu Rồng • Ngọ Môn • Rồng Lạc Việt)",
    shortLabel: "Biển Đông",
    sealName: "Ấn Vượt Sóng",
    position: [-30, 0, -8],
    spawnPos: [-21, 0, -5],
    spawnHeading: -Math.PI * 0.6,
    color: "#14B8A6",
    radius: 16,
  },
  {
    id: "thu",
    seasonId: "thu",
    label: "Non Cao & Phương Nam (Chợ Bến Thành • Hội An • Đền Hùng • Chim Lạc)",
    shortLabel: "Non Cao",
    sealName: "Ấn Gặp Gỡ",
    position: [28, 0, -6],
    spawnPos: [19, 0, -4],
    spawnHeading: Math.PI * 0.58,
    color: "#F59E0B",
    radius: 16,
  },
  {
    id: "dong",
    seasonId: "dong",
    label: "Đại Sảnh Ảnh 3D Khổng Lồ",
    shortLabel: "Đại Sảnh Ảnh",
    sealName: "Ấn Trở Về",
    position: [22, 0, 24],
    spawnPos: [14, 0, 18],
    spawnHeading: Math.PI * 0.24,
    color: "#E63946",
    radius: 17,
  },
] as const;

export function getZoneById(id: WorldZoneId): WorldZoneConfig {
  return WORLD_ZONES.find((z) => z.id === id) ?? WORLD_ZONES[0];
}

export function getNearestZone(x: number, z: number): WorldZoneConfig {
  let nearest: WorldZoneConfig = WORLD_ZONES[0];
  let bestDistSq = Number.POSITIVE_INFINITY;

  for (let i = 0; i < WORLD_ZONES.length; i++) {
    const zone = WORLD_ZONES[i];
    const dx = x - zone.position[0];
    const dz = z - zone.position[2];
    const distSq = dx * dx + dz * dz;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      nearest = zone;
    }
  }

  return nearest;
}

/** Scenic Auto-Tour loop cruising smoothly through all 4 Zones & Sân Vận Động Trống Đồng */
export const AUTO_TOUR_WAYPOINTS: readonly [number, number][] = [
  [0, 14],
  [-15, 19],
  [-24, 10],
  [-23, -6],
  [-14, -20],
  [0, -18],
  [18, -16],
  [24, -4],
  [21, 12],
  [14, 21],
  [4, 24],
] as const;
