import type { Mercator, Vec3 } from '@bumi/core';

/** Heading: 0 = utara, searah jarum jam. Dunia: X timur, Z selatan. */
export function forwardFromHeading(h: number): Vec3 {
  return { x: Math.sin(h), y: 0, z: -Math.cos(h) };
}

export function headingFromForward(x: number, z: number): number {
  return Math.atan2(x, -z);
}

export function wrapAngle(a: number): number {
  let r = a % (2 * Math.PI);
  if (r > Math.PI) r -= 2 * Math.PI;
  if (r < -Math.PI) r += 2 * Math.PI;
  return r;
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Geser yang harus ditambahkan ke semua objek dunia bila origin pindah
 * dari `prev` ke `next` (sama dengan RebaseResult.shift di core).
 * x_dunia = Mx - Mx0, z_dunia = -(My - My0).
 */
export function originShift(prev: Mercator, next: Mercator): Vec3 {
  return { x: prev.x - next.x, y: 0, z: next.y - prev.y };
}
