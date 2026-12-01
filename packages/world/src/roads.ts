import { TOLL_LANE_WIDTH_M, type ChunkRoad, type RoadClass } from '@bumi/core';
import { MeshBuilder, rgb } from './builder';
import type { InstanceSet, LodTier, MeshData, RGB } from './types';

const LANE_W = 3.2;
const ASPHALT: RGB = rgb(0x3b3d42);
const ASPHALT_TOLL: RGB = rgb(0x34363b);
const DIRT: RGB = rgb(0x8a7556);
const PAVE: RGB = rgb(0x6c6e72);
const LINE_WHITE: RGB = rgb(0xe9e9e4);
const LINE_YELLOW: RGB = rgb(0xe8c84a);

/** Tambahan tinggi di atas medan agar jalan tidak tertembus segitiga medan (menurut tier). */
const LIFT: Readonly<Record<LodTier, number>> = { 0: 0.18, 1: 0.45, 2: 1.0 };

export function laneCount(r: Pick<ChunkRoad, 'cls' | 'lanes' | 'oneway' | 'toll'>): number {
  if (r.toll) return Math.max(r.lanes, 4);
  if (r.cls === 'path') return 1;
  return r.oneway ? Math.max(r.lanes, 1) : Math.max(r.lanes, 2);
}

/** Lebar total badan jalan (meter), termasuk bahu untuk tol. */
export function roadWidth(r: Pick<ChunkRoad, 'cls' | 'lanes' | 'oneway' | 'toll'>): number {
  if (r.toll) return laneCount(r) * TOLL_LANE_WIDTH_M + 2 * 2.5 + 1.5;
  if (r.cls === 'path') return 1.6;
  if (r.cls === 'track') return 3.5;
  if (r.cls === 'residential' || r.cls === 'service')
    return Math.max(laneCount(r) * LANE_W, r.lanes <= 1 ? 4 : 0);
  return laneCount(r) * LANE_W + 1.2;
}

const LIT_CLASSES: ReadonlySet<RoadClass> = new Set([
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
]);
const EDGE_LINE_CLASSES: ReadonlySet<RoadClass> = new Set([
  'motorway',
  'trunk',
  'primary',
  'secondary',
]);

interface Sample {
  x: number;
  y: number;
  /** Jarak tempuh sepanjang polyline. */
  d: number;
  h: number;
  nx: number;
  ny: number;
}

/** Resample polyline lokal menjadi titik berjarak <= stepM, hitung tinggi dan normal kiri. */
export function resampleRoad(
  pts: ReadonlyArray<readonly [number, number]>,
  stepM: number,
  heightAt: (x: number, y: number) => number,
  bridge: boolean,
): Sample[] {
  const raw: Array<{ x: number; y: number; d: number }> = [];
  let dist = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (!a || !b) continue;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const parts = Math.max(1, Math.ceil(len / stepM));
    for (let k = 0; k < parts; k++) {
      const t = k / parts;
      raw.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, d: dist + len * t });
    }
    dist += len;
  }
  const last = pts[pts.length - 1];
  if (last) raw.push({ x: last[0], y: last[1], d: dist });
  if (raw.length < 2) return [];

  const first = raw[0];
  const end = raw[raw.length - 1];
  const h0 = first ? heightAt(first.x, first.y) : 0;
  const h1 = end ? heightAt(end.x, end.y) : 0;
  return raw.map((p, i) => {
    const prev = raw[Math.max(i - 1, 0)] ?? p;
    const next = raw[Math.min(i + 1, raw.length - 1)] ?? p;
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const t = dist > 0 ? p.d / dist : 0;
    const h = bridge ? h0 + (h1 - h0) * t + 0.6 : heightAt(p.x, p.y);
    return { x: p.x, y: p.y, d: p.d, h, nx: -dy, ny: dx };
  });
}

/** Pita jalan di atas polyline: offset (m) dari sumbu ke tengah pita, lebar w. */
function ribbon(
  b: MeshBuilder,
  s: readonly Sample[],
  baseH: number,
  lift: number,
  offset: number,
  w: number,
  color: RGB,
): void {
  const first = b.vertexCount;
  for (const p of s) {
    const cx = p.x + p.nx * offset;
    const cy = p.y + p.ny * offset;
    const hw = w / 2;
    const y = p.h - baseH + lift;
    b.vertex(cx + p.nx * hw, y, -(cy + p.ny * hw), 0, 1, 0, color);
    b.vertex(cx - p.nx * hw, y, -(cy - p.ny * hw), 0, 1, 0, color);
  }
  for (let i = 0; i < s.length - 1; i++) {
    const l0 = first + i * 2;
    b.tri(l0, l0 + 1, l0 + 2);
    b.tri(l0 + 1, l0 + 3, l0 + 2);
  }
}

/** Garis putus-putus sepanjang polyline. */
function dashed(
  b: MeshBuilder,
  s: readonly Sample[],
  baseH: number,
  lift: number,
  offset: number,
  w: number,
  color: RGB,
  on: number,
  off: number,
): void {
  const total = s[s.length - 1]?.d ?? 0;
  const period = on + off;
  for (let start = 0; start < total; start += period) {
    const seg = s.filter((p) => p.d >= start - 2 && p.d <= start + on + 2);
    if (seg.length < 2) continue;
    // Pangkas ke [start, start+on] dengan interpolasi sederhana pada ujung.
    const clipped: Sample[] = [];
    for (let i = 0; i < seg.length - 1; i++) {
      const a = seg[i];
      const c = seg[i + 1];
      if (!a || !c) continue;
      const span = c.d - a.d || 1;
      const t0 = Math.max(0, (start - a.d) / span);
      const t1 = Math.min(1, (start + on - a.d) / span);
      if (t1 <= t0) continue;
      const lerp = (t: number): Sample => ({
        x: a.x + (c.x - a.x) * t,
        y: a.y + (c.y - a.y) * t,
        d: a.d + span * t,
        h: a.h + (c.h - a.h) * t,
        nx: a.nx + (c.nx - a.nx) * t,
        ny: a.ny + (c.ny - a.ny) * t,
      });
      if (clipped.length === 0) clipped.push(lerp(t0));
      clipped.push(lerp(t1));
    }
    if (clipped.length >= 2) ribbon(b, clipped, baseH, lift, offset, w, color);
  }
}

export interface RoadBuild {
  roads: MeshData;
  marks: MeshData;
  lamps: InstanceSet[];
}

export function buildRoads(
  roads: readonly ChunkRoad[],
  heightAt: (x: number, y: number) => number,
  baseH: number,
  tier: LodTier,
): RoadBuild {
  const body = new MeshBuilder();
  const marks = new MeshBuilder();
  const poles: number[] = [];
  const heads: number[] = [];
  const step = tier === 0 ? 8 : tier === 1 ? 16 : 32;
  const lift = LIFT[tier];

  for (const r of roads) {
    if (r.tunnel || r.pts.length < 2) continue; // terowongan tidak digambar (medan menutupinya)
    const s = resampleRoad(r.pts, step, heightAt, r.bridge);
    if (s.length < 2) continue;
    const w = roadWidth(r);
    const color =
      r.cls === 'track' || r.cls === 'path'
        ? DIRT
        : r.toll
          ? ASPHALT_TOLL
          : r.cls === 'service'
            ? PAVE
            : ASPHALT;
    ribbon(body, s, baseH, lift, 0, w, color);
    if (tier > 1 || r.cls === 'track' || r.cls === 'path') continue;

    const markLift = lift + 0.04;
    const lanes = laneCount(r);
    if (r.toll) {
      const half = (lanes * TOLL_LANE_WIDTH_M + 1.5) / 2;
      ribbon(marks, s, baseH, markLift, 0, 0.5, LINE_YELLOW);
      for (const side of [-1, 1]) ribbon(marks, s, baseH, markLift, side * half, 0.2, LINE_WHITE);
      for (let k = 1; k < lanes / 2; k++) {
        for (const side of [-1, 1]) {
          if (tier === 0)
            dashed(
              marks,
              s,
              baseH,
              markLift,
              side * (0.75 + k * TOLL_LANE_WIDTH_M),
              0.15,
              LINE_WHITE,
              3,
              6,
            );
        }
      }
    } else if (EDGE_LINE_CLASSES.has(r.cls) || lanes >= 2) {
      const half = (lanes * LANE_W) / 2;
      if (!r.oneway && lanes >= 2 && tier === 0)
        dashed(marks, s, baseH, markLift, 0, 0.14, LINE_YELLOW, 3, 6);
      if (EDGE_LINE_CLASSES.has(r.cls)) {
        for (const side of [-1, 1])
          ribbon(marks, s, baseH, markLift, side * half, 0.14, LINE_WHITE);
      }
    }

    if (tier === 0 && LIT_CLASSES.has(r.cls)) {
      const spacing = 45;
      const total = s[s.length - 1]?.d ?? 0;
      let side = 1;
      for (let d = spacing / 2; d < total; d += spacing) {
        const p = s.find((q) => q.d >= d);
        if (!p) break;
        const off = w / 2 + 1.2;
        const x = p.x + p.nx * off * side;
        const y = p.y + p.ny * off * side;
        const rot = Math.atan2(p.nx * -side, p.ny * -side);
        poles.push(x, p.h - baseH, -y, 1, rot);
        heads.push(x, p.h - baseH + 7, -y, 1, rot);
        side = -side;
      }
    }
  }

  const lamps: InstanceSet[] = [];
  if (poles.length) lamps.push({ kind: 'lampPole', data: new Float32Array(poles) });
  if (heads.length) lamps.push({ kind: 'lampHead', data: new Float32Array(heads) });
  return { roads: body.build(), marks: marks.build(), lamps };
}
