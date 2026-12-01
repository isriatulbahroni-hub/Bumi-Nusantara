import type { ChunkRoad, ChunkV1 } from '@bumi/core';
import { MeshBuilder, hexToLinear, type MeshData, type Rgb, type Vec } from './mesh';
import {
  frames,
  roadDims,
  samplePath,
  type Frame,
  type PathPoint,
  type RoadDims,
} from './road-path';

const ASPHALT = hexToLinear(0x3b3d42);
const ASPHALT_TOLL = hexToLinear(0x45474c);
const SHOULDER = hexToLinear(0x6a6c70);
const SHOULDER_TOLL = hexToLinear(0x8a8c8e);
const DIRT = hexToLinear(0x8b6f4a);
const PATH_COLOR = hexToLinear(0x9b8560);
const CONCRETE = hexToLinear(0x9a9a98);
const CONCRETE_DARK = hexToLinear(0x6f706e);
const WHITE = hexToLinear(0xe8e8e0);
const YELLOW = hexToLinear(0xe0b030);
const POLE = hexToLinear(0x55585c);
const LAMP_GLOW = hexToLinear(0xffd98a);

const Z_SHOULDER = 0.1;
const Z_ROAD = 0.14;
const Z_MARK = 0.17;

export interface RoadMeshes {
  solid: MeshData;
  /** Kepala lampu dan kolam cahaya (unlit, aditif; terang hanya malam hari). */
  lamps: MeshData;
  lampCount: number;
}

type HeightFn = (x: number, y: number) => number;

function offsetPoint(p: PathPoint, f: Frame, off: number, dh: number): Vec {
  return [p.x + f.nx * off * f.miter, p.y + f.ny * off * f.miter, p.h + dh];
}

/** Pita mengikuti jalur antara offset kiri `a` dan kanan `b` (a < b, diukur ke kiri). */
function strip(
  b: MeshBuilder,
  path: readonly PathPoint[],
  fr: readonly Frame[],
  from: number,
  to: number,
  dh: number,
  color: Rgb,
): void {
  for (let i = 0; i + 1 < path.length; i++) {
    const p = path[i] as PathPoint;
    const q = path[i + 1] as PathPoint;
    const fp = fr[i] as Frame;
    const fq = fr[i + 1] as Frame;
    // Titik dari sisi kanan (offset negatif) ke kiri, jalur maju: urutan CCW dilihat dari atas.
    const a: Vec = offsetPoint(p, fp, from, dh);
    const bq: Vec = offsetPoint(q, fq, from, dh);
    const c: Vec = offsetPoint(q, fq, to, dh);
    const d: Vec = offsetPoint(p, fp, to, dh);
    const du = (q.s - p.s) / 4;
    b.flatQuad(a, bq, c, d, color, [
      [0, p.s / 4],
      [0, p.s / 4 + du],
      [1, p.s / 4 + du],
      [1, p.s / 4],
    ]);
  }
}

/** Interpolasi posisi di jarak tempuh `s` sepanjang jalur. */
function pointAt(
  path: readonly PathPoint[],
  fr: readonly Frame[],
  s: number,
  hint: { i: number },
): { p: PathPoint; f: Frame } {
  let i = hint.i;
  while (i + 2 < path.length && (path[i + 1] as PathPoint).s < s) i++;
  hint.i = i;
  const p = path[i] as PathPoint;
  const q = path[Math.min(i + 1, path.length - 1)] as PathPoint;
  const t = q.s > p.s ? Math.min(1, Math.max(0, (s - p.s) / (q.s - p.s))) : 0;
  const f0 = fr[i] as Frame;
  const f1 = fr[Math.min(i + 1, fr.length - 1)] as Frame;
  const nx = f0.nx + (f1.nx - f0.nx) * t;
  const ny = f0.ny + (f1.ny - f0.ny) * t;
  const nl = Math.hypot(nx, ny) || 1;
  return {
    p: { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, h: p.h + (q.h - p.h) * t, s },
    f: {
      tx: f0.tx,
      ty: f0.ty,
      nx: nx / nl,
      ny: ny / nl,
      miter: f0.miter + (f1.miter - f0.miter) * t,
    },
  };
}

function dashedLine(
  b: MeshBuilder,
  path: readonly PathPoint[],
  fr: readonly Frame[],
  offset: number,
  width: number,
  on: number,
  off: number,
  color: Rgb,
  dh: number,
): void {
  const last = path[path.length - 1];
  if (!last) return;
  const total = last.s;
  const hint = { i: 0 };
  const period = on + off;
  for (let s0 = 0; s0 < total; s0 += period) {
    const s1 = Math.min(total, s0 + on);
    if (s1 - s0 < 0.5) continue;
    const a = pointAt(path, fr, s0, hint);
    const c = pointAt(path, fr, s1, hint);
    const hw = width / 2;
    b.flatQuad(
      offsetPoint(a.p, a.f, offset - hw, dh),
      offsetPoint(c.p, c.f, offset - hw, dh),
      offsetPoint(c.p, c.f, offset + hw, dh),
      offsetPoint(a.p, a.f, offset + hw, dh),
      color,
    );
  }
}

function solidLine(
  b: MeshBuilder,
  path: readonly PathPoint[],
  fr: readonly Frame[],
  offset: number,
  width: number,
  color: Rgb,
  dh: number,
): void {
  strip(b, path, fr, offset - width / 2, offset + width / 2, dh, color);
}

function drawMarkings(
  b: MeshBuilder,
  path: PathPoint[],
  fr: Frame[],
  road: ChunkRoad,
  d: RoadDims,
): void {
  if (road.cls === 'track' || road.cls === 'path' || road.cls === 'service') return;
  const half = d.width / 2;
  solidLine(b, path, fr, -(half - 0.3), 0.15, WHITE, Z_MARK);
  solidLine(b, path, fr, half - 0.3, 0.15, WHITE, Z_MARK);
  if (d.twoWay) {
    if (road.toll || road.cls === 'motorway') {
      dashedLine(b, path, fr, 0, 0.2, 3, 6, WHITE, Z_MARK);
    } else {
      solidLine(b, path, fr, -0.12, 0.1, YELLOW, Z_MARK);
      solidLine(b, path, fr, 0.12, 0.1, YELLOW, Z_MARK);
    }
  }
  // pembatas lajur sejarah dalam satu arah
  const perDir = d.twoWay ? Math.floor(d.lanes / 2) : d.lanes;
  for (let k = 1; k < perDir; k++) {
    const off = k * d.laneWidth;
    dashedLine(b, path, fr, d.twoWay ? off : off - half, 0.12, 3, 9, WHITE, Z_MARK);
    if (d.twoWay) dashedLine(b, path, fr, -off, 0.12, 3, 9, WHITE, Z_MARK);
  }
}

function drawBridge(
  b: MeshBuilder,
  path: PathPoint[],
  fr: Frame[],
  d: RoadDims,
  heightAt: HeightFn,
): void {
  const half = d.width / 2 + d.shoulder + 0.4;
  for (const side of [-1, 1]) {
    for (let i = 0; i + 1 < path.length; i++) {
      const p = path[i] as PathPoint;
      const q = path[i + 1] as PathPoint;
      const fp = fr[i] as Frame;
      const fq = fr[i + 1] as Frame;
      const a = offsetPoint(p, fp, side * half, 0);
      const c = offsetPoint(q, fq, side * half, 0);
      const up = (v: Vec, dh: number): Vec => [v[0], v[1], v[2] + dh];
      // dinding bawah dek dan pagar pengaman
      const quad = (lo: number, hi: number, col: Rgb): void => {
        if (side > 0) b.flatQuad(up(c, lo), up(a, lo), up(a, hi), up(c, hi), col);
        else b.flatQuad(up(a, lo), up(c, lo), up(c, hi), up(a, hi), col);
      };
      quad(-0.9, 0.1, CONCRETE);
      quad(0.1, 1, CONCRETE_DARK);
    }
  }
  // alas dek
  strip(b, path, fr, half, -half, 0, CONCRETE_DARK);
  // pilar tiap ~25 m
  const last = path[path.length - 1];
  const total = last ? last.s : 0;
  const hint = { i: 0 };
  for (let s = 20; s < total - 10; s += 25) {
    const { p } = pointAt(path, fr, s, hint);
    const ground = heightAt(p.x, p.y);
    if (p.h - ground > 1.5) b.cylinder(p.x, p.y, ground - 1, p.h - 0.9, 0.7, 8, CONCRETE);
  }
}

function drawTunnel(b: MeshBuilder, path: PathPoint[], fr: Frame[], d: RoadDims): void {
  const half = d.width / 2 + d.shoulder + 0.6;
  const roof = 5.6;
  for (const side of [-1, 1]) {
    for (let i = 0; i + 1 < path.length; i++) {
      const p = path[i] as PathPoint;
      const q = path[i + 1] as PathPoint;
      const a = offsetPoint(p, fr[i] as Frame, side * half, 0);
      const c = offsetPoint(q, fr[i + 1] as Frame, side * half, 0);
      const up = (v: Vec, dh: number): Vec => [v[0], v[1], v[2] + dh];
      b.flatQuad(up(a, 0), up(c, 0), up(c, roof), up(a, roof), CONCRETE_DARK);
      b.flatQuad(up(c, 0), up(a, 0), up(a, roof), up(c, roof), CONCRETE_DARK);
    }
  }
  for (let i = 0; i + 1 < path.length; i++) {
    const p = path[i] as PathPoint;
    const q = path[i + 1] as PathPoint;
    const fp = fr[i] as Frame;
    const fq = fr[i + 1] as Frame;
    const up = (v: Vec): Vec => [v[0], v[1], v[2] + roof];
    const a = up(offsetPoint(p, fp, -half, 0));
    const c = up(offsetPoint(q, fq, -half, 0));
    const e = up(offsetPoint(q, fq, half, 0));
    const g = up(offsetPoint(p, fp, half, 0));
    b.flatQuad(a, c, e, g, CONCRETE);
    b.flatQuad(g, e, c, a, CONCRETE);
  }
  // portal di kedua ujung: dua pilar dan balok atas
  const ends: [PathPoint, Frame][] = [
    [path[0] as PathPoint, fr[0] as Frame],
    [path[path.length - 1] as PathPoint, fr[fr.length - 1] as Frame],
  ];
  for (const [p, f] of ends) {
    for (const side of [-1, 1]) {
      const c = offsetPoint(p, f, side * (half + 0.4), 0);
      b.box([c[0] - 0.5, c[1] - 0.5, c[2]], [c[0] + 0.5, c[1] + 0.5, c[2] + roof + 0.8], CONCRETE);
    }
  }
}

function drawLights(
  solid: MeshBuilder,
  lamps: MeshBuilder,
  path: PathPoint[],
  fr: Frame[],
  road: ChunkRoad,
  d: RoadDims,
): number {
  if (road.tunnel || ['track', 'path', 'service'].includes(road.cls)) return 0;
  const spacing = road.toll || road.cls === 'motorway' ? 50 : 35;
  const height = road.toll || road.cls === 'motorway' ? 9 : 7;
  const last = path[path.length - 1];
  if (!last) return 0;
  const hint = { i: 0 };
  let count = 0;
  let side = 1;
  for (let s = spacing / 2; s < last.s; s += spacing) {
    const { p, f } = pointAt(path, fr, s, hint);
    const off = side * (d.width / 2 + d.shoulder + 0.6);
    const base = offsetPoint(p, f, off, 0);
    solid.cylinder(base[0], base[1], base[2], base[2] + height, 0.1, 6, POLE);
    const headOff = off - side * 1.2;
    const head = offsetPoint(p, f, headOff, height);
    solid.box(
      [(base[0] + head[0]) / 2 - 0.08, (base[1] + head[1]) / 2 - 0.08, base[2] + height - 0.1],
      [(base[0] + head[0]) / 2 + 0.08, (base[1] + head[1]) / 2 + 0.08, base[2] + height + 0.02],
      POLE,
    );
    lamps.box(
      [head[0] - 0.25, head[1] - 0.25, head[2] - 0.2],
      [head[0] + 0.25, head[1] + 0.25, head[2]],
      LAMP_GLOW,
    );
    // kolam cahaya di jalan
    const pool = offsetPoint(p, f, headOff, 0.2);
    const r = 5;
    lamps.flatQuad(
      [pool[0] - r, pool[1] - r, pool[2]],
      [pool[0] + r, pool[1] - r, pool[2]],
      [pool[0] + r, pool[1] + r, pool[2]],
      [pool[0] - r, pool[1] + r, pool[2]],
      LAMP_GLOW,
    );
    count++;
    if (d.width > 9) side = -side;
  }
  return count;
}

export function buildRoads(chunk: ChunkV1, heightAt: HeightFn): RoadMeshes {
  const solid = new MeshBuilder();
  const lamps = new MeshBuilder();
  let lampCount = 0;
  for (const road of chunk.roads) {
    const path = samplePath(road, heightAt);
    if (path.length < 2) continue;
    const fr = frames(path);
    const d = roadDims(road);
    const half = d.width / 2;
    const paved = road.cls !== 'track' && road.cls !== 'path';
    const roadColor =
      road.cls === 'track'
        ? DIRT
        : road.cls === 'path'
          ? PATH_COLOR
          : road.toll
            ? ASPHALT_TOLL
            : ASPHALT;
    if (d.shoulder > 0) {
      const sc = road.toll ? SHOULDER_TOLL : SHOULDER;
      strip(solid, path, fr, half, half + d.shoulder, Z_SHOULDER, sc);
      strip(solid, path, fr, -half - d.shoulder, -half, Z_SHOULDER, sc);
    }
    strip(solid, path, fr, -half, half, Z_ROAD, roadColor);
    if (paved) drawMarkings(solid, path, fr, road, d);
    if (road.bridge) drawBridge(solid, path, fr, d, heightAt);
    if (road.tunnel) drawTunnel(solid, path, fr, d);
    lampCount += drawLights(solid, lamps, path, fr, road, d);
  }
  return { solid: solid.build(), lamps: lamps.build(), lampCount };
}
