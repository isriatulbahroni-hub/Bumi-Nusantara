import type { ChunkV1, PoiKind } from '@bumi/core';
import { hashString, unitFromHash } from './hash';
import { MeshBuilder, hexToLinear, type MeshData, type Rgb, type Vec } from './mesh';
import { samplePath, type PathPoint } from './road-path';

const C = {
  white: hexToLinear(0xeeeeea),
  gray: hexToLinear(0x9a9c9e),
  dark: hexToLinear(0x4a4d52),
  yellow: hexToLinear(0xf2c230),
  orange: hexToLinear(0xe0833a),
  blue: hexToLinear(0x3d6fb5),
  green: hexToLinear(0x3f8f5a),
  red: hexToLinear(0xc23a32),
  cream: hexToLinear(0xf0e2c4),
  brown: hexToLinear(0x8a6a48),
  glass: hexToLinear(0x8fb0c4),
  gold: hexToLinear(0xd6a935),
};

/** Arah jalan terdekat (sudut terhadap timur) dari titik lokal; null bila tidak ada jalan. */
export function nearestRoadAngle(
  roadPaths: readonly PathPoint[][],
  x: number,
  y: number,
): { angle: number; dist: number } | null {
  let best: { angle: number; dist: number } | null = null;
  for (const path of roadPaths) {
    for (let i = 0; i + 1 < path.length; i++) {
      const a = path[i] as PathPoint;
      const b = path[i + 1] as PathPoint;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2));
      const d = Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
      if (!best || d < best.dist) best = { angle: Math.atan2(dy, dx), dist: d };
    }
  }
  return best;
}

type Place = (u: number, v: number, h: number) => Vec;

function boxAt(
  b: MeshBuilder,
  p: Place,
  u0: number,
  v0: number,
  h0: number,
  u1: number,
  v1: number,
  h1: number,
  color: Rgb,
): void {
  // Kotak berorientasi: 8 sudut -> 6 sisi (normal keluar).
  const c = (u: number, v: number, h: number): Vec => p(u, v, h);
  b.flatQuad(c(u0, v0, h1), c(u1, v0, h1), c(u1, v1, h1), c(u0, v1, h1), color);
  b.flatQuad(c(u0, v0, h0), c(u1, v0, h0), c(u1, v0, h1), c(u0, v0, h1), color);
  b.flatQuad(c(u1, v0, h0), c(u1, v1, h0), c(u1, v1, h1), c(u1, v0, h1), color);
  b.flatQuad(c(u1, v1, h0), c(u0, v1, h0), c(u0, v1, h1), c(u1, v1, h1), color);
  b.flatQuad(c(u0, v1, h0), c(u0, v0, h0), c(u0, v0, h1), c(u0, v1, h1), color);
}

function build(kind: PoiKind, b: MeshBuilder, p: Place, hash: number): void {
  const pick = <T>(list: readonly T[]): T => list[hash % list.length] as T;
  switch (kind) {
    case 'spbu': {
      // kanopi di atas empat tiang, dua pulau pompa, minimarket kecil (warna netral, tanpa merek)
      boxAt(b, p, -9, -6, 5.2, 9, 6, 5.8, C.white);
      boxAt(b, p, -9, -6, 5.8, 9, 6, 6.0, C.yellow);
      for (const [u, v] of [
        [-8, -4],
        [8, -4],
        [-8, 4],
        [8, 4],
      ] as const)
        boxAt(b, p, u - 0.25, v - 0.25, 0, u + 0.25, v + 0.25, 5.2, C.gray);
      for (const u of [-4, 4]) {
        boxAt(b, p, u - 1.5, -0.8, 0, u + 1.5, 0.8, 0.25, C.gray);
        boxAt(b, p, u - 0.35, -0.3, 0.25, u + 0.35, 0.3, 1.5, C.yellow);
      }
      boxAt(b, p, -6, 9, 0, 6, 15, 3.4, C.cream);
      boxAt(b, p, -6.2, 8.8, 3.4, 6.2, 15.2, 3.7, C.red);
      break;
    }
    case 'pasar': {
      // los pasar: atap panjang rendah di atas tiang + lapak berpayung terpal warna-warni
      boxAt(b, p, -18, -10, 4.2, 18, 10, 4.6, C.blue);
      for (let u = -16; u <= 16; u += 8)
        for (const v of [-9, 9]) boxAt(b, p, u - 0.2, v - 0.2, 0, u + 0.2, v + 0.2, 4.2, C.gray);
      const tarps = [C.orange, C.red, C.green, C.yellow, C.blue];
      for (let i = 0; i < 8; i++) {
        const u = -15 + i * 4.2;
        const col = tarps[(hash + i) % tarps.length] as Rgb;
        boxAt(b, p, u - 1.4, -7, 0, u + 1.4, -5, 1.0, C.brown);
        boxAt(b, p, u - 1.7, -7.4, 2.2, u + 1.7, -4.6, 2.35, col);
        boxAt(b, p, u - 1.4, 5, 0, u + 1.4, 7, 1.0, C.brown);
        boxAt(b, p, u - 1.7, 4.6, 2.2, u + 1.7, 7.4, 2.35, col);
      }
      break;
    }
    case 'toko': {
      boxAt(b, p, -5, -4, 0, 5, 4, 3.4, pick([C.cream, C.white]));
      boxAt(b, p, -5.2, -4.2, 3.4, 5.2, 4.2, 3.7, pick([C.red, C.blue, C.green]));
      boxAt(b, p, -4, -4.1, 2.4, 4, -3.9, 3.3, C.yellow);
      break;
    }
    case 'resto': {
      boxAt(b, p, -6, -5, 0, 6, 5, 3.6, C.cream);
      boxAt(b, p, -6.4, -5.4, 3.6, 6.4, 5.4, 3.9, C.orange);
      boxAt(b, p, -6, -9, 2.4, 6, -5, 2.6, pick([C.red, C.green]));
      break;
    }
    case 'bank': {
      boxAt(b, p, -8, -6, 0, 8, 6, 5.5, C.glass);
      boxAt(b, p, -8.3, -6.3, 5.5, 8.3, 6.3, 5.9, C.blue);
      for (const u of [-5, -1.7, 1.7, 5]) boxAt(b, p, u - 0.3, -8, 0, u + 0.3, -7.4, 4.8, C.white);
      boxAt(b, p, -8.5, -8.3, 4.8, 8.5, -6, 5.2, C.white);
      break;
    }
    case 'rs': {
      boxAt(b, p, -14, -8, 0, 14, 8, 11, C.white);
      boxAt(b, p, -14.3, -8.3, 11, 14.3, 8.3, 11.4, C.gray);
      boxAt(b, p, -1.2, -8.4, 7, 1.2, -8.0, 9.4, C.red);
      boxAt(b, p, -2.4, -8.4, 7.9, 2.4, -8.0, 8.5, C.red);
      break;
    }
    case 'sekolah': {
      boxAt(b, p, -16, -5, 0, 16, 5, 4, C.cream);
      boxAt(b, p, -16.4, -5.4, 4, 16.4, 5.4, 4.4, C.red);
      boxAt(b, p, 19.8, -10.2, 0, 20.2, -9.8, 9, C.gray);
      boxAt(b, p, 20.2, -10.1, 7.5, 22.4, -9.9, 8.9, C.red);
      break;
    }
    case 'kampus': {
      boxAt(b, p, -18, -10, 0, 18, 10, 12, C.cream);
      boxAt(b, p, -18.4, -10.4, 12, 18.4, 10.4, 12.5, C.gray);
      boxAt(b, p, -4, -10.5, 0, 4, -10, 12, C.glass);
      break;
    }
    case 'kantor': {
      boxAt(b, p, -9, -7, 0, 9, 7, 16, C.glass);
      boxAt(b, p, -9.2, -7.2, 16, 9.2, 7.2, 16.5, C.gray);
      break;
    }
    case 'ibadah': {
      // masjid: bangunan kotak, kubah, menara
      boxAt(b, p, -9, -9, 0, 9, 9, 6, C.cream);
      boxAt(b, p, -9.3, -9.3, 6, 9.3, 9.3, 6.4, C.green);
      const dome = 12;
      for (let s = 0; s < dome; s++) {
        const a0 = (s / dome) * Math.PI * 2;
        const a1 = ((s + 1) / dome) * Math.PI * 2;
        const r0 = 5;
        for (let ring = 0; ring < 3; ring++) {
          const t0 = ring / 3;
          const t1 = (ring + 1) / 3;
          const rr0 = r0 * Math.cos(t0 * Math.PI * 0.5);
          const rr1 = r0 * Math.cos(t1 * Math.PI * 0.5);
          const h0 = 6.4 + r0 * Math.sin(t0 * Math.PI * 0.5);
          const h1 = 6.4 + r0 * Math.sin(t1 * Math.PI * 0.5);
          b.flatQuad(
            p(rr0 * Math.cos(a0), rr0 * Math.sin(a0), h0),
            p(rr0 * Math.cos(a1), rr0 * Math.sin(a1), h0),
            p(rr1 * Math.cos(a1), rr1 * Math.sin(a1), h1),
            p(rr1 * Math.cos(a0), rr1 * Math.sin(a0), h1),
            C.gold,
          );
        }
      }
      boxAt(b, p, 10, 7, 0, 12.5, 9.5, 17, C.white);
      boxAt(b, p, 9.8, 6.8, 17, 12.7, 9.7, 17.6, C.green);
      break;
    }
    case 'gerbang_tol': {
      // portal melintang jalan (sumbu v = melintang), pulau loket
      boxAt(b, p, -4, -14, 5.6, 4, 14, 6.4, C.white);
      boxAt(b, p, -4, -14, 6.4, 4, 14, 6.7, C.blue);
      for (const v of [-13, 13]) boxAt(b, p, -0.6, v - 0.6, 0, 0.6, v + 0.6, 5.6, C.gray);
      for (let v = -9; v <= 9; v += 4.5) {
        boxAt(b, p, -1.5, v - 0.9, 0, 1.5, v + 0.9, 0.3, C.gray);
        boxAt(b, p, -1.2, v - 0.7, 0.3, 1.2, v + 0.7, 2.6, C.white);
        boxAt(b, p, -1.3, v - 0.8, 2.6, 1.3, v + 0.8, 2.8, C.blue);
      }
      break;
    }
    case 'stasiun':
    case 'pelabuhan':
    case 'bandara': {
      boxAt(b, p, -20, -10, 0, 20, 10, 8, C.glass);
      boxAt(b, p, -21, -11, 8, 21, 11, 8.6, C.gray);
      boxAt(b, p, -20, -14, 5, 20, -10, 5.4, C.blue);
      break;
    }
    case 'taman': {
      boxAt(b, p, -3, -2, 0, 3, 2, 2.6, C.brown);
      boxAt(b, p, -3.6, -2.6, 2.6, 3.6, 2.6, 3.0, C.red);
      break;
    }
    default: {
      boxAt(b, p, -0.1, -0.1, 0, 0.1, 0.1, 3.4, C.gray);
      boxAt(b, p, -1.0, -0.2, 2.2, 1.0, 0.2, 3.4, C.orange);
      break;
    }
  }
}

export interface PoiMeshes {
  mesh: MeshData;
  count: number;
}

export function buildPois(chunk: ChunkV1, heightAt: (x: number, y: number) => number): PoiMeshes {
  const b = new MeshBuilder();
  const roadPaths = chunk.roads.map((r) => samplePath(r, heightAt));
  let count = 0;
  for (const poi of chunk.pois) {
    count++;
    const hash = hashString(poi.id);
    const road = nearestRoadAngle(roadPaths, poi.x, poi.y);
    // Hadap ke jalan terdekat bila dekat (<60 m); gerbang tol melintang jalan.
    let angle = unitFromHash(hash) * Math.PI * 2;
    if (road && road.dist < 60) angle = road.angle;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const ground = heightAt(poi.x, poi.y);
    const place: Place = (u, v, h) => [poi.x + u * c - v * s, poi.y + u * s + v * c, ground + h];
    build(poi.kind, b, place, hash);
  }
  return { mesh: b.build(), count };
}
