import { MeshBuilder, hexToLinear, type MeshData, type Rgb, type Vec } from './mesh';
import type { Species } from './vegetation';

const TRUNK = hexToLinear(0x6b4a2f);
const TRUNK_PALM = hexToLinear(0x8a7458);
const TRUNK_TEAK = hexToLinear(0x7a6248);
const BAMBOO = hexToLinear(0x8fa04a);
const LEAF_DARK = hexToLinear(0x2d5a2b);
const LEAF_MID = hexToLinear(0x3f7a35);
const LEAF_MANGO = hexToLinear(0x2f6a2c);
const LEAF_TEAK = hexToLinear(0x5f8f3a);
const LEAF_PALM = hexToLinear(0x4a8f3c);
const LEAF_SAWIT = hexToLinear(0x3f7d32);
const LEAF_BAMBOO = hexToLinear(0x7fae3c);
const LEAF_MANGROVE = hexToLinear(0x35633a);
const RICE = hexToLinear(0x8cc24a);

function frond(
  b: MeshBuilder,
  cx: number,
  cy: number,
  ch: number,
  angle: number,
  length: number,
  droop: number,
  width: number,
  color: Rgb,
): void {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const px = -dy * width;
  const py = dx * width;
  const base: Vec = [cx, cy, ch];
  const mid: Vec = [cx + dx * length * 0.55, cy + dy * length * 0.55, ch + droop * 0.1];
  const tip: Vec = [cx + dx * length, cy + dy * length, ch - droop];
  const l: Vec = [mid[0] + px, mid[1] + py, mid[2]];
  const r: Vec = [mid[0] - px, mid[1] - py, mid[2]];
  // dua sisi agar terlihat dari atas dan bawah
  b.flatTri(base, r, l, color);
  b.flatTri(base, l, r, color);
  b.flatTri(l, r, tip, color);
  b.flatTri(r, l, tip, color);
}

/** Model pohon LOD dekat, satuan meter, titik dasar di (0,0,0). */
export function buildSpeciesNear(sp: Species): MeshData {
  const b = new MeshBuilder();
  switch (sp) {
    case 'hutan':
      b.cylinder(0, 0, 0, 8, 0.35, 5, TRUNK);
      b.cone(0, 0, 4.5, 12, 3.3, 7, LEAF_DARK);
      b.cone(0, 0, 8.5, 14.5, 2.3, 7, LEAF_MID);
      break;
    case 'jati':
      b.cylinder(0, 0, 0, 7, 0.3, 5, TRUNK_TEAK);
      b.ellipsoid(0, 0, 9.2, 3.6, 3.6, 3.4, 7, 3, LEAF_TEAK);
      break;
    case 'mangga':
      b.cylinder(0, 0, 0, 3, 0.35, 5, TRUNK);
      b.ellipsoid(0, 0, 5.2, 3.3, 3.3, 2.7, 7, 3, LEAF_MANGO);
      break;
    case 'kelapa': {
      // batang melengkung dalam empat ruas + 9 pelepah
      let x = 0;
      for (let k = 0; k < 4; k++) {
        b.cylinder(x, 0, k * 2.4, (k + 1) * 2.4, 0.22 - k * 0.02, 5, TRUNK_PALM);
        x += 0.3;
      }
      for (let k = 0; k < 9; k++)
        frond(b, x, 0, 9.6, (k / 9) * Math.PI * 2, 3.8, 1.6, 0.45, LEAF_PALM);
      break;
    }
    case 'sawit':
      b.cylinder(0, 0, 0, 4.2, 0.38, 6, TRUNK_PALM);
      for (let k = 0; k < 14; k++)
        frond(b, 0, 0, 4.2, (k / 14) * Math.PI * 2, 3.6, 1.4, 0.5, LEAF_SAWIT);
      break;
    case 'bambu':
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const x = Math.cos(a) * 0.7;
        const y = Math.sin(a) * 0.7;
        b.cylinder(x, y, 0, 7 + (k % 3), 0.07, 4, BAMBOO);
        b.ellipsoid(x * 1.6, y * 1.6, 7.4 + (k % 3), 0.9, 0.9, 1.1, 5, 2, LEAF_BAMBOO);
      }
      break;
    case 'bakau':
      b.ellipsoid(0, 0, 2.4, 2.2, 2.2, 1.2, 6, 2, LEAF_MANGROVE);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        b.cone(Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0, 1.8, 0.25, 4, TRUNK);
      }
      break;
    case 'padi':
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI;
        const dx = Math.cos(a) * 0.35;
        const dy = Math.sin(a) * 0.35;
        const p0: Vec = [-dx, -dy, 0];
        const p1: Vec = [dx, dy, 0];
        const p2: Vec = [dx * 0.4, dy * 0.4, 0.8];
        b.flatTri(p0, p1, p2, RICE);
        b.flatTri(p1, p0, p2, RICE);
      }
      break;
  }
  return b.build();
}

interface Silhouette {
  height: number;
  width: number;
  /** Tinggi awal mahkota (0..1 dari tinggi). */
  crownStart: number;
  crown: Rgb;
  trunk: Rgb;
}

const SILHOUETTES: Readonly<Record<Species, Silhouette>> = {
  hutan: { height: 14, width: 6.6, crownStart: 0.3, crown: LEAF_DARK, trunk: TRUNK },
  jati: { height: 12.6, width: 7.2, crownStart: 0.5, crown: LEAF_TEAK, trunk: TRUNK_TEAK },
  mangga: { height: 7.9, width: 6.6, crownStart: 0.4, crown: LEAF_MANGO, trunk: TRUNK },
  kelapa: { height: 10, width: 7.6, crownStart: 0.85, crown: LEAF_PALM, trunk: TRUNK_PALM },
  sawit: { height: 6, width: 7.2, crownStart: 0.65, crown: LEAF_SAWIT, trunk: TRUNK_PALM },
  bambu: { height: 9, width: 3.4, crownStart: 0.4, crown: LEAF_BAMBOO, trunk: BAMBOO },
  bakau: { height: 3.6, width: 4.4, crownStart: 0.35, crown: LEAF_MANGROVE, trunk: TRUNK },
  padi: { height: 0.8, width: 0.9, crownStart: 0.0, crown: RICE, trunk: RICE },
};

/** Billboard jauh: dua bidang bersilang berbentuk siluet (3 segitiga per bidang). Material harus DoubleSide. */
export function buildSpeciesBillboard(sp: Species): MeshData {
  const s = SILHOUETTES[sp];
  const b = new MeshBuilder();
  for (let k = 0; k < 2; k++) {
    const a = (k * Math.PI) / 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const hw = s.width / 2;
    const cs = s.height * s.crownStart;
    const P = (u: number, h: number): Vec => [dx * u, dy * u, h];
    // batang
    if (cs > 0.2) {
      b.flatTri(P(-0.2, 0), P(0.2, 0), P(0.2, cs), s.trunk);
      b.flatTri(P(-0.2, 0), P(0.2, cs), P(-0.2, cs), s.trunk);
    }
    // mahkota: segitiga lebar + atas
    b.flatTri(P(-hw, cs), P(hw, cs), P(0, s.height), s.crown);
    b.flatTri(P(hw, cs), P(-hw, cs), P(0, s.height), s.crown);
  }
  return b.build();
}
