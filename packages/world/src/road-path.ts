import { TOLL_LANE_WIDTH_M, type ChunkRoad, type LocalPoint, type RoadClass } from '@bumi/core';

export const LANE_WIDTH_M: Readonly<Record<RoadClass, number>> = {
  motorway: 3.75,
  trunk: 3.5,
  primary: 3.5,
  secondary: 3.25,
  tertiary: 3,
  residential: 2.75,
  service: 2.5,
  track: 2.5,
  path: 1.2,
};

export interface RoadDims {
  /** Total lajur yang digambar (kedua arah). */
  lanes: number;
  laneWidth: number;
  /** Lebar aspal (lajur x lebar lajur). */
  width: number;
  /** Lebar bahu di setiap sisi. */
  shoulder: number;
  twoWay: boolean;
}

/**
 * Dimensi jalan. Tol memakai TOLL_LANE_WIDTH_M, minimal 2 lajur per arah (4 untuk dua arah) dan bahu 3 m
 * (docs/DESIGN.md bagian 3). Jalan lain memakai lebar lajur menurut kelas.
 */
export function roadDims(road: Pick<ChunkRoad, 'cls' | 'lanes' | 'oneway' | 'toll'>): RoadDims {
  const twoWay = !road.oneway;
  let lanes = Math.max(1, road.lanes);
  let shoulder = 0;
  let laneWidth = LANE_WIDTH_M[road.cls];
  if (road.toll) {
    lanes = Math.max(lanes, twoWay ? 4 : 2);
    shoulder = 3;
    laneWidth = TOLL_LANE_WIDTH_M;
  } else {
    if (road.cls === 'motorway' || road.cls === 'trunk') shoulder = 2.5;
    else if (road.cls === 'primary') shoulder = 1;
    if (twoWay && lanes < 2 && road.cls !== 'path' && road.cls !== 'track') lanes = 2;
    if (road.cls === 'residential' || road.cls === 'service') lanes = Math.max(lanes, 2);
  }
  return { lanes, laneWidth, width: lanes * laneWidth, shoulder, twoWay };
}

export interface PathPoint {
  x: number;
  y: number;
  /** Tinggi permukaan jalan (meter). */
  h: number;
  /** Jarak tempuh sepanjang jalan (meter). */
  s: number;
}

const MAX_STEP_M = 12;
const BRIDGE_CLEARANCE_M = 5;

/**
 * Pecah polyline jalan menjadi titik berjarak <= MAX_STEP_M dan beri tinggi.
 * Jalan biasa mengikuti medan; terowongan mengikuti medan yang dihaluskan (medan tidak dilubangi).
 * Jembatan memakai garis lurus antara dua ujungnya, dinaikkan agar tidak pernah di bawah medan,
 * ditambah BRIDGE_CLEARANCE_M, lalu menyatu dengan medan pada 30 m terakhir di kedua ujung.
 */
export function samplePath(
  road: Pick<ChunkRoad, 'pts' | 'bridge' | 'tunnel'>,
  heightAt: (x: number, y: number) => number,
): PathPoint[] {
  const raw: PathPoint[] = [];
  let s = 0;
  for (let i = 0; i < road.pts.length; i++) {
    const p = road.pts[i] as LocalPoint;
    if (i > 0) {
      const q = road.pts[i - 1] as LocalPoint;
      const len = Math.hypot(p[0] - q[0], p[1] - q[1]);
      const n = Math.max(1, Math.ceil(len / MAX_STEP_M));
      for (let k = 1; k <= n; k++) {
        const t = k / n;
        const x = q[0] + (p[0] - q[0]) * t;
        const y = q[1] + (p[1] - q[1]) * t;
        raw.push({ x, y, h: heightAt(x, y), s: s + len * t });
      }
      s += len;
    } else {
      raw.push({ x: p[0], y: p[1], h: heightAt(p[0], p[1]), s: 0 });
    }
  }
  const first = raw[0];
  const last = raw[raw.length - 1];
  if (road.bridge && first && last && raw.length > 2) {
    const total = last.s || 1;
    let lift = 0;
    for (const p of raw) {
      const line = first.h + (last.h - first.h) * (p.s / total);
      lift = Math.max(lift, p.h - line);
    }
    for (const p of raw) {
      const line = first.h + (last.h - first.h) * (p.s / total);
      const ramp = Math.min(1, Math.min(p.s, total - p.s) / 30);
      p.h = p.h + (line + lift + BRIDGE_CLEARANCE_M - p.h) * ramp;
    }
  } else if (road.tunnel && raw.length > 2) {
    smooth(raw, 3);
  }
  return raw;
}

function smooth(path: PathPoint[], passes: number): void {
  for (let n = 0; n < passes; n++) {
    const hs = path.map((p) => p.h);
    for (let i = 1; i < path.length - 1; i++) {
      (path[i] as PathPoint).h =
        ((hs[i - 1] as number) + 2 * (hs[i] as number) + (hs[i + 1] as number)) / 4;
    }
  }
}

export interface Frame {
  /** Arah singgung (satuan). */
  tx: number;
  ty: number;
  /** Normal kiri (satuan) = (-ty, tx). */
  nx: number;
  ny: number;
  /** Faktor miter agar lebar tetap konstan di tikungan (dibatasi). */
  miter: number;
}

export function frames(path: readonly PathPoint[]): Frame[] {
  const out: Frame[] = [];
  for (let i = 0; i < path.length; i++) {
    const p = path[i] as PathPoint;
    const a = path[Math.max(0, i - 1)] as PathPoint;
    const b = path[Math.min(path.length - 1, i + 1)] as PathPoint;
    let tx = b.x - a.x;
    let ty = b.y - a.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    let miter = 1;
    if (i > 0 && i < path.length - 1) {
      const dx1 = p.x - a.x;
      const dy1 = p.y - a.y;
      const l1 = Math.hypot(dx1, dy1) || 1;
      const dx2 = b.x - p.x;
      const dy2 = b.y - p.y;
      const l2 = Math.hypot(dx2, dy2) || 1;
      const cos = (dx1 * dx2 + dy1 * dy2) / (l1 * l2);
      miter = Math.min(
        1.6,
        1 / Math.max(0.6, Math.cos(Math.acos(Math.max(-1, Math.min(1, cos))) / 2)),
      );
    }
    out.push({ tx, ty, nx: -ty, ny: tx, miter });
  }
  return out;
}
