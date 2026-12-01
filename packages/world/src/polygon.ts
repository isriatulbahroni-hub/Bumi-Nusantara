import type { LocalPoint } from '@bumi/core';

export function signedArea(ring: readonly LocalPoint[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i] as LocalPoint;
    const q = ring[(i + 1) % ring.length] as LocalPoint;
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function polygonArea(ring: readonly LocalPoint[]): number {
  return Math.abs(signedArea(ring));
}

/** Ring tanpa titik penutup duplikat dan berarah CCW. */
export function normalizeRing(ring: readonly LocalPoint[]): LocalPoint[] {
  let r = ring.slice();
  const first = r[0];
  const last = r[r.length - 1];
  if (r.length > 3 && first && last && first[0] === last[0] && first[1] === last[1])
    r = r.slice(0, -1);
  return signedArea(r) < 0 ? r.reverse() : r;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function ringBounds(ring: readonly LocalPoint[]): Bounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of ring) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  return { minX, minY, maxX, maxY };
}

export function pointInRing(x: number, y: number, ring: readonly LocalPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i] as LocalPoint;
    const b = ring[j] as LocalPoint;
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0])
      inside = !inside;
  }
  return inside;
}

export function centroid(ring: readonly LocalPoint[]): LocalPoint {
  let x = 0;
  let y = 0;
  for (const p of ring) {
    x += p[0];
    y += p[1];
  }
  return [x / ring.length, y / ring.length];
}

function cross(o: LocalPoint, a: LocalPoint, b: LocalPoint): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

function inTriangle(p: LocalPoint, a: LocalPoint, b: LocalPoint, c: LocalPoint): boolean {
  const d1 = cross(a, b, p);
  const d2 = cross(b, c, p);
  const d3 = cross(c, a, p);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}

/**
 * Triangulasi ear-clipping untuk poligon sederhana CCW tanpa lubang.
 * Mengembalikan indeks segitiga (CCW) ke dalam `ring`. Bila poligon rusak (memotong diri),
 * sisa titik dilipat dengan kipas agar tidak ada loop tak berujung.
 */
export function triangulate(ring: readonly LocalPoint[]): number[] {
  const n = ring.length;
  if (n < 3) return [];
  const idx: number[] = [];
  for (let i = 0; i < n; i++) idx.push(i);
  const out: number[] = [];
  let guard = 0;
  while (idx.length > 3 && guard++ < n * n) {
    let clipped = false;
    for (let k = 0; k < idx.length; k++) {
      const ia = idx[(k + idx.length - 1) % idx.length] as number;
      const ib = idx[k] as number;
      const ic = idx[(k + 1) % idx.length] as number;
      const a = ring[ia] as LocalPoint;
      const b = ring[ib] as LocalPoint;
      const c = ring[ic] as LocalPoint;
      if (cross(a, b, c) <= 1e-9) continue;
      let ear = true;
      for (const j of idx) {
        if (j === ia || j === ib || j === ic) continue;
        if (inTriangle(ring[j] as LocalPoint, a, b, c)) {
          ear = false;
          break;
        }
      }
      if (!ear) continue;
      out.push(ia, ib, ic);
      idx.splice(k, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (idx.length >= 3) {
    const base = idx[0] as number;
    for (let k = 1; k + 1 < idx.length; k++) out.push(base, idx[k] as number, idx[k + 1] as number);
  }
  return out;
}

export interface OrientedBox {
  cx: number;
  cy: number;
  /** Setengah panjang sepanjang sumbu panjang (u) dan pendek (v). */
  halfU: number;
  halfV: number;
  /** Sudut sumbu panjang terhadap timur (radian). */
  angle: number;
  /** Rasio luas poligon terhadap luas kotak (1 = persegi panjang sempurna). */
  fill: number;
}

/** Kotak berorientasi menurut sisi terpanjang poligon (cukup untuk atap pelana/limas). */
export function orientedBox(ring: readonly LocalPoint[]): OrientedBox {
  let best = 0;
  let angle = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i] as LocalPoint;
    const b = ring[(i + 1) % ring.length] as LocalPoint;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len > best) {
      best = len;
      angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    }
  }
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const p of ring) {
    const u = p[0] * ca + p[1] * sa;
    const v = -p[0] * sa + p[1] * ca;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const cu = (minU + maxU) / 2;
  const cv = (minV + maxV) / 2;
  const halfU = (maxU - minU) / 2;
  const halfV = (maxV - minV) / 2;
  const boxArea = 4 * halfU * halfV;
  return {
    cx: cu * ca - cv * sa,
    cy: cu * sa + cv * ca,
    halfU,
    halfV,
    angle,
    fill: boxArea > 0 ? polygonArea(ring) / boxArea : 0,
  };
}
