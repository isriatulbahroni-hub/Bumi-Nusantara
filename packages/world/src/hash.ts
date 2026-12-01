import type { ChunkId } from '@bumi/core';

/** FNV-1a 32-bit untuk string. Deterministik di semua platform. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Campur dua bilangan bulat 32-bit menjadi satu hash. */
export function mixHash(a: number, b: number): number {
  let h = (a ^ Math.imul(b, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export function hashChunkId(id: ChunkId): number {
  return mixHash(mixHash(id.x, id.y), id.z);
}

/** PRNG mulberry32: deretan angka [0,1) yang sama untuk seed yang sama. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Angka [0,1) dari hash, untuk variasi per-objek tanpa menyimpan keadaan. */
export function unitFromHash(h: number): number {
  return (h >>> 0) / 4294967296;
}
