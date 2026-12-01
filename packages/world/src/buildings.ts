import type { ChunkBuilding, BuildingUse, LocalPoint } from '@bumi/core';
import { ShapeUtils, Vector2 } from 'three';
import { MeshBuilder, mix, rgb, scale } from './builder';
import { hashString } from './rng';
import type { LodTier, MeshData, RGB } from './types';

const WALLS: Readonly<Record<BuildingUse, readonly RGB[]>> = {
  house: [rgb(0xe9dcc3), rgb(0xd8c7a6), rgb(0xcfd8c4), rgb(0xe8c9b0), rgb(0xf0ece0)],
  shop: [rgb(0xe3d3a8), rgb(0xd9e0e6), rgb(0xe8b9a0), rgb(0xcfc3b8)],
  office: [rgb(0xb7c4cf), rgb(0xc9ced3), rgb(0xa9b8c4)],
  school: [rgb(0xf0e6c8), rgb(0xe9d9a8)],
  worship: [rgb(0xf3f1ea), rgb(0xe8efe8)],
  industrial: [rgb(0xa9aeb2), rgb(0x9aa3a8)],
  other: [rgb(0xd7cdb8), rgb(0xcfc7bd)],
};
const ROOFS: readonly RGB[] = [rgb(0xa5503a), rgb(0xb4623f), rgb(0x8f4533), rgb(0x9c5a45)];
const FLAT_ROOF: RGB = rgb(0x8d8f91);
const METAL_ROOF: RGB = rgb(0x6f7a82);

export function ringArea(ring: readonly LocalPoint[]): number {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const p = ring[i];
    const q = ring[j];
    if (p && q) a += q[0] * p[1] - p[0] * q[1];
  }
  return a / 2;
}

/** Luas footprint (m2), selalu positif. */
export const footprintArea = (ring: readonly LocalPoint[]): number => Math.abs(ringArea(ring));

/** Tutup datar dari ring (triangulasi telinga). Mengembalikan indeks segitiga. */
function triangulate(ring: readonly LocalPoint[]): number[][] {
  const contour = ring.map((p) => new Vector2(p[0], p[1]));
  return ShapeUtils.triangulateShape(contour, []);
}

interface Frame {
  cos: number;
  sin: number;
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  fill: number;
}

/** Bingkai sumbu panjang: putar ring sehingga sisi terpanjangnya sejajar sumbu u. */
function frameOf(ring: readonly LocalPoint[]): Frame {
  let best = 0,
    bx = 1,
    by = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    if (!p || !q) continue;
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len > best) {
      best = len;
      bx = (q[0] - p[0]) / len;
      by = (q[1] - p[1]) / len;
    }
  }
  let u0 = Infinity,
    u1 = -Infinity,
    v0 = Infinity,
    v1 = -Infinity;
  for (const p of ring) {
    const u = p[0] * bx + p[1] * by;
    const v = -p[0] * by + p[1] * bx;
    u0 = Math.min(u0, u);
    u1 = Math.max(u1, u);
    v0 = Math.min(v0, v);
    v1 = Math.max(v1, v);
  }
  const fill = footprintArea(ring) / Math.max((u1 - u0) * (v1 - v0), 1e-6);
  return { cos: bx, sin: by, u0, u1, v0, v1, fill };
}

const fromFrame = (f: Frame, u: number, v: number): [number, number] => [
  u * f.cos - v * f.sin,
  u * f.sin + v * f.cos,
];

export interface BuildingStats {
  count: number;
}

export function buildBuildings(
  buildings: readonly ChunkBuilding[],
  heightAt: (x: number, y: number) => number,
  baseH: number,
  tier: LodTier,
): MeshData {
  const b = new MeshBuilder();
  for (const bd of buildings) {
    const ring = bd.ring;
    if (ring.length < 3) continue;
    if (tier === 2 && footprintArea(ring) < 25) continue; // bangunan kecil tak terlihat dari jauh

    const hash = hashString(bd.id);
    let ground = Infinity;
    for (const p of ring) ground = Math.min(ground, heightAt(p[0], p[1]));
    const gy = ground - baseH;
    const palette = WALLS[bd.use];
    const wall = scale(
      palette[hash % palette.length] ?? rgb(0xdddddd),
      0.94 + ((hash >> 8) % 12) / 100,
    );
    const pitched = (bd.roof === 'gable' || bd.roof === 'hip') && bd.h >= 3;
    const roofH = pitched ? Math.min(Math.max(bd.h * 0.3, 1.2), 3.5) : 0;
    const wallTop = gy + Math.max(bd.h - roofH, 2);
    const bottom = gy - 0.8;

    // Dinding: arah luar ditentukan dari pusat ring.
    let cx = 0,
      cy = 0;
    for (const p of ring) {
      cx += p[0];
      cy += p[1];
    }
    cx /= ring.length;
    cy /= ring.length;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i];
      const q = ring[(i + 1) % ring.length];
      if (!p || !q) continue;
      const out: [number, number, number] = [(p[0] + q[0]) / 2 - cx, 0, -((p[1] + q[1]) / 2 - cy)];
      const shade = scale(
        wall,
        0.88 + 0.12 * Math.abs(Math.sin(Math.atan2(q[1] - p[1], q[0] - p[0]))),
      );
      b.facedTri([p[0], bottom, -p[1]], [q[0], bottom, -q[1]], [q[0], wallTop, -q[1]], out, shade);
      b.facedTri([p[0], bottom, -p[1]], [q[0], wallTop, -q[1]], [p[0], wallTop, -p[1]], out, shade);
    }

    const f = frameOf(ring);
    const canPitch = pitched && f.fill >= 0.8 && ring.length <= 6;
    if (canPitch) {
      const roof = scale(
        ROOFS[(hash >> 4) % ROOFS.length] ?? rgb(0xa5503a),
        0.95 + ((hash >> 12) % 10) / 100,
      );
      const over = 0.35;
      const u0 = f.u0 - over,
        u1 = f.u1 + over,
        v0 = f.v0 - over,
        v1 = f.v1 + over;
      const vm = (v0 + v1) / 2;
      const top = wallTop + roofH;
      const P = (u: number, v: number, y: number): [number, number, number] => {
        const [x, ly] = fromFrame(f, u, v);
        return [x, y, -ly];
      };
      const up: [number, number, number] = [0, 1, 0];
      if (bd.roof === 'gable') {
        const a = P(u0, v0, wallTop),
          c = P(u1, v0, wallTop),
          d = P(u1, vm, top),
          e = P(u0, vm, top);
        const g = P(u0, v1, wallTop),
          h = P(u1, v1, wallTop);
        b.facedTri(a, c, d, up, roof);
        b.facedTri(a, d, e, up, roof);
        b.facedTri(g, h, d, up, roof);
        b.facedTri(g, d, e, up, roof);
        b.facedTri(
          P(u0, v0, wallTop),
          P(u0, v1, wallTop),
          P(u0, vm, top),
          [-f.cos, 0, f.sin],
          wall,
        );
        b.facedTri(
          P(u1, v0, wallTop),
          P(u1, v1, wallTop),
          P(u1, vm, top),
          [f.cos, 0, -f.sin],
          wall,
        );
      } else {
        const inset = Math.min((v1 - v0) / 2, (u1 - u0) / 2) * 0.9;
        const r0 = P(u0 + inset, vm, top),
          r1 = P(u1 - inset, vm, top);
        const a = P(u0, v0, wallTop),
          c = P(u1, v0, wallTop),
          g = P(u0, v1, wallTop),
          h = P(u1, v1, wallTop);
        b.facedTri(a, c, r1, up, roof);
        b.facedTri(a, r1, r0, up, roof);
        b.facedTri(g, h, r1, up, roof);
        b.facedTri(g, r1, r0, up, roof);
        b.facedTri(a, g, r0, up, scale(roof, 0.9));
        b.facedTri(c, h, r1, up, scale(roof, 0.9));
      }
    } else {
      const cap = bd.use === 'industrial' ? METAL_ROOF : mix(FLAT_ROOF, wall, 0.25);
      for (const t of triangulate(ring)) {
        const [i0, i1, i2] = t;
        const p0 = ring[i0 ?? 0],
          p1 = ring[i1 ?? 0],
          p2 = ring[i2 ?? 0];
        if (!p0 || !p1 || !p2) continue;
        b.facedTri(
          [p0[0], wallTop, -p0[1]],
          [p1[0], wallTop, -p1[1]],
          [p2[0], wallTop, -p2[1]],
          [0, 1, 0],
          cap,
        );
      }
    }
  }
  return b.build();
}
