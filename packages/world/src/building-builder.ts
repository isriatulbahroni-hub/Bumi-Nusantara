import type { BuildingUse, ChunkBuilding, ChunkV1, LocalPoint } from '@bumi/core';
import { hashString, mixHash, unitFromHash } from './hash';
import { MeshBuilder, hexToLinear, scaleRgb, type MeshData, type Rgb, type Vec } from './mesh';
import { normalizeRing, orientedBox, polygonArea, triangulate, centroid } from './polygon';
import { regionStyle, type RegionStyle } from './region';

export interface BuildingMeshes {
  /** Dinding: UV (1 satuan = 1 lantai tinggi x 3 m lebar) untuk tekstur jendela. */
  walls: MeshData;
  /** Atap, tiang panggung, dan perabot atap: hanya warna vertex. */
  roofs: MeshData;
  count: number;
}

const HOUSE_WALLS = [0xf1e4c8, 0xede9df, 0xb8d4e3, 0xc5dbb4, 0xf0cdb5, 0xecd88a, 0xe6d3bd].map(
  hexToLinear,
);
const SHOP_WALLS = [0xe8d9b0, 0xd9a58f, 0xc4d3dd, 0xe5e0d2, 0xe2c27a].map(hexToLinear);
const GLASS_WALLS = [0x7f9fb5, 0x9db4c0, 0x6f8797].map(hexToLinear);
const GENTENG = [0xb5533a, 0xa84a32, 0xc0623f, 0x9a4630].map(hexToLinear);
const SENG = [0x6c7075, 0x7b8085, 0x8a6f5a].map(hexToLinear);
const CONCRETE_ROOF = hexToLinear(0x8c8d8a);
const WOOD = hexToLinear(0x7a5a3a);
const WOOD_WALLS = [0xa07c55, 0x8e6c48, 0xb48e60].map(hexToLinear);
const GREEN_ROOF = hexToLinear(0x4f8a5b);
const SCHOOL_ROOF = hexToLinear(0xa94a36);
const INDUSTRIAL_WALL = hexToLinear(0x9aa0a6);

const STILT_HEIGHT_M = 1.4;
const FLOOR_M = 3.2;

function pick<T>(list: readonly T[], u: number): T {
  return list[Math.min(list.length - 1, Math.floor(u * list.length))] as T;
}

interface Style {
  wall: Rgb;
  roof: Rgb;
  roofType: 'gable' | 'hip' | 'flat';
  stilts: boolean;
  parapet: boolean;
  rooftopBox: boolean;
}

function styleFor(
  b: ChunkBuilding,
  region: RegionStyle,
  u1: number,
  u2: number,
  u3: number,
  area: number,
): Style {
  const use: BuildingUse = b.use;
  const wantsPitched = b.roof === 'gable' || b.roof === 'hip';
  let roofType: Style['roofType'] =
    b.roof === 'gable' ? 'gable' : b.roof === 'hip' ? 'hip' : 'flat';
  let wall: Rgb;
  let roof: Rgb;
  let stilts = false;
  let parapet = false;
  let rooftopBox = false;

  switch (use) {
    case 'house':
      wall = pick(HOUSE_WALLS, u1);
      roof = region === 'beton' ? pick(SENG, u2) : u2 < 0.8 ? pick(GENTENG, u3) : pick(SENG, u3);
      if (region === 'panggung' && u3 < 0.7 && area < 140) {
        stilts = true;
        wall = pick(WOOD_WALLS, u1);
        roof = pick(SENG, u2);
        roofType = 'gable';
      } else if (!wantsPitched && region !== 'beton') {
        roofType = u2 < 0.6 ? 'gable' : 'hip';
      }
      break;
    case 'shop':
      wall = pick(SHOP_WALLS, u1);
      roof = CONCRETE_ROOF;
      roofType = 'flat';
      parapet = true;
      break;
    case 'office':
      wall = pick(GLASS_WALLS, u1);
      roof = CONCRETE_ROOF;
      roofType = 'flat';
      parapet = true;
      rooftopBox = true;
      break;
    case 'school':
      wall = scaleRgb(HOUSE_WALLS[1] as Rgb, 1.05);
      roof = SCHOOL_ROOF;
      roofType = wantsPitched ? roofType : 'hip';
      break;
    case 'worship':
      wall = scaleRgb(HOUSE_WALLS[1] as Rgb, 1.05);
      roof = GREEN_ROOF;
      roofType = 'hip';
      break;
    case 'industrial':
      wall = INDUSTRIAL_WALL;
      roof = pick(SENG, u2);
      roofType = wantsPitched ? 'gable' : 'flat';
      break;
    default:
      wall = pick(SHOP_WALLS, u1);
      roof = b.h > 12 ? CONCRETE_ROOF : pick(SENG, u2);
      parapet = roofType === 'flat';
      break;
  }
  return { wall: scaleRgb(wall, 0.94 + u3 * 0.12), roof, roofType, stilts, parapet, rooftopBox };
}

function rot(cx: number, cy: number, c: number, s: number, u: number, v: number): [number, number] {
  return [cx + u * c - v * s, cy + u * s + v * c];
}

export function buildBuildings(
  chunk: ChunkV1,
  heightAt: (x: number, y: number) => number,
): BuildingMeshes {
  const walls = new MeshBuilder();
  const roofs = new MeshBuilder();
  const region = regionStyle(chunk.id);
  let count = 0;

  for (const b of chunk.buildings) {
    const ring = normalizeRing(b.ring);
    if (ring.length < 3) continue;
    const area = polygonArea(ring);
    if (area < 2) continue;
    count++;
    const hash = hashString(b.id);
    const u1 = unitFromHash(hash);
    const u2 = unitFromHash(mixHash(hash, 1));
    const u3 = unitFromHash(mixHash(hash, 2));
    const st = styleFor(b, region, u1, u2, u3, area);

    let ground = Infinity;
    for (const p of ring) ground = Math.min(ground, heightAt(p[0], p[1]));
    const bottom = st.stilts ? ground + STILT_HEIGHT_M : ground - 1;
    const wallTop = ground + b.h + (st.stilts ? STILT_HEIGHT_M : 0);
    const floors = Math.max(1, b.use === 'house' ? b.levels : Math.round(b.h / FLOOR_M));
    const topWall = wallTop + (st.parapet ? 0.5 : 0);

    // Dinding (normal keluar untuk ring CCW).
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i] as LocalPoint;
      const c = ring[(i + 1) % ring.length] as LocalPoint;
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (len < 0.01) continue;
      const uMax = Math.max(1, Math.round(len / 3));
      const vMax = st.stilts ? 1 : floors;
      walls.flatQuad(
        [a[0], a[1], bottom],
        [c[0], c[1], bottom],
        [c[0], c[1], topWall],
        [a[0], a[1], topWall],
        st.wall,
        [
          [0, 0],
          [uMax, 0],
          [uMax, vMax],
          [0, vMax],
        ],
      );
    }
    if (st.stilts) {
      const bx = orientedBox(ring);
      const c = Math.cos(bx.angle);
      const s = Math.sin(bx.angle);
      for (const [fu, fv] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
        [0, -1],
        [0, 1],
      ] as const) {
        const [px, py] = rot(bx.cx, bx.cy, c, s, fu * (bx.halfU - 0.4), fv * (bx.halfV - 0.4));
        roofs.cylinder(px, py, ground - 0.8, bottom, 0.12, 6, WOOD);
      }
      // lantai panggung (bawah rumah)
      const tri = triangulate(ring);
      for (let k = 0; k + 2 < tri.length; k += 3) {
        const p0 = ring[tri[k] as number] as LocalPoint;
        const p1 = ring[tri[k + 1] as number] as LocalPoint;
        const p2 = ring[tri[k + 2] as number] as LocalPoint;
        roofs.flatTri([p0[0], p0[1], bottom], [p2[0], p2[1], bottom], [p1[0], p1[1], bottom], WOOD);
      }
    }

    // Atap
    const box = orientedBox(ring);
    const rect = box.fill >= 0.82 && box.halfU > 0.5 && box.halfV > 0.5;
    if (st.roofType === 'flat' || (!rect && area > 400)) {
      const tri = triangulate(ring);
      for (let k = 0; k + 2 < tri.length; k += 3) {
        const p0 = ring[tri[k] as number] as LocalPoint;
        const p1 = ring[tri[k + 1] as number] as LocalPoint;
        const p2 = ring[tri[k + 2] as number] as LocalPoint;
        roofs.flatTri(
          [p0[0], p0[1], wallTop],
          [p1[0], p1[1], wallTop],
          [p2[0], p2[1], wallTop],
          st.roof,
        );
      }
      if (st.rooftopBox) {
        const [bx0, by0] = rot(box.cx, box.cy, Math.cos(box.angle), Math.sin(box.angle), 0, 0);
        const r = Math.min(2.5, box.halfV * 0.4);
        roofs.box([bx0 - r, by0 - r, wallTop], [bx0 + r, by0 + r, wallTop + 2.4], CONCRETE_ROOF);
      }
    } else if (rect) {
      const c = Math.cos(box.angle);
      const s = Math.sin(box.angle);
      const eave = 0.35;
      const hu = box.halfU + eave;
      const hv = box.halfV + eave;
      const rise = Math.min(4, Math.max(1.2, 0.35 * 2 * box.halfV));
      const e = wallTop - 0.05;
      const r = e + rise;
      const P = (u: number, v: number, h: number): Vec => {
        const [x, y] = rot(box.cx, box.cy, c, s, u, v);
        return [x, y, h];
      };
      const dark = scaleRgb(st.roof, 0.82);
      if (st.roofType === 'gable') {
        roofs.flatQuad(P(-hu, 0, r), P(hu, 0, r), P(hu, hv, e), P(-hu, hv, e), st.roof);
        roofs.flatQuad(P(hu, 0, r), P(-hu, 0, r), P(-hu, -hv, e), P(hu, -hv, e), dark);
        roofs.flatTri(
          P(box.halfU, -box.halfV, e),
          P(box.halfU, box.halfV, e),
          P(box.halfU, 0, r - 0.35),
          st.wall,
        );
        roofs.flatTri(
          P(-box.halfU, box.halfV, e),
          P(-box.halfU, -box.halfV, e),
          P(-box.halfU, 0, r - 0.35),
          st.wall,
        );
      } else {
        const ru = Math.max(0, hu - hv);
        roofs.flatQuad(P(-ru, 0, r), P(ru, 0, r), P(hu, hv, e), P(-hu, hv, e), st.roof);
        roofs.flatQuad(P(ru, 0, r), P(-ru, 0, r), P(-hu, -hv, e), P(hu, -hv, e), dark);
        roofs.flatTri(P(hu, -hv, e), P(hu, hv, e), P(ru, 0, r), scaleRgb(st.roof, 0.9));
        roofs.flatTri(P(-hu, hv, e), P(-hu, -hv, e), P(-ru, 0, r), scaleRgb(st.roof, 0.9));
      }
    } else {
      // Poligon tak beraturan: limas dari titik pusat.
      const [cx, cy] = centroid(ring);
      const rise = Math.min(2.5, 0.25 * Math.sqrt(area));
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i] as LocalPoint;
        const c = ring[(i + 1) % ring.length] as LocalPoint;
        roofs.flatTri(
          [a[0], a[1], wallTop],
          [c[0], c[1], wallTop],
          [cx, cy, wallTop + rise],
          st.roof,
        );
      }
    }
  }
  return { walls: walls.build(), roofs: roofs.build(), count };
}
