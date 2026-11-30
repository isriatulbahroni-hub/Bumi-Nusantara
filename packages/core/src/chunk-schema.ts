import { TERRAIN_RES } from './constants';
import type { ChunkId } from './types';

export type RoadClass =
  | 'motorway'
  | 'trunk'
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'residential'
  | 'service'
  | 'track'
  | 'path';
export type RoofType = 'gable' | 'hip' | 'flat' | 'none';
export type BuildingUse = 'house' | 'shop' | 'office' | 'school' | 'worship' | 'industrial' | 'other';
export type LandcoverClass =
  | 'forest'
  | 'shrub'
  | 'grass'
  | 'crop'
  | 'paddy'
  | 'oilpalm'
  | 'water'
  | 'urban'
  | 'bare'
  | 'mangrove';
export type PoiKind =
  | 'spbu'
  | 'pasar'
  | 'toko'
  | 'bank'
  | 'rs'
  | 'sekolah'
  | 'kampus'
  | 'kantor'
  | 'bandara'
  | 'stasiun'
  | 'pelabuhan'
  | 'gerbang_tol'
  | 'ibadah'
  | 'taman'
  | 'resto'
  | 'lainnya';

/** Titik lokal chunk: meter dari sudut barat daya (x timur, y utara). */
export type LocalPoint = [number, number];

export interface ChunkTerrain {
  res: number;
  minH: number;
  maxH: number;
  /** Base64 Int16 little-endian, satuan desimeter, res*res nilai, baris dari selatan. */
  heights: string;
}
export interface ChunkRoad {
  id: string;
  cls: RoadClass;
  lanes: number;
  oneway: boolean;
  toll: boolean;
  bridge: boolean;
  tunnel: boolean;
  name: string;
  pts: LocalPoint[];
}
export interface ChunkBuilding {
  id: string;
  h: number;
  levels: number;
  roof: RoofType;
  use: BuildingUse;
  addr: string;
  ring: LocalPoint[];
}
export interface ChunkLandcover {
  cls: LandcoverClass;
  ring: LocalPoint[];
}
export interface ChunkPoi {
  id: string;
  kind: PoiKind;
  name: string;
  x: number;
  y: number;
}
export interface ChunkV1 {
  v: 1;
  id: ChunkId;
  terrain: ChunkTerrain;
  roads: ChunkRoad[];
  buildings: ChunkBuilding[];
  landcover: ChunkLandcover[];
  pois: ChunkPoi[];
}

export const ROAD_CLASSES: readonly RoadClass[] = [
  'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'service', 'track', 'path',
];
export const ROOF_TYPES: readonly RoofType[] = ['gable', 'hip', 'flat', 'none'];
export const BUILDING_USES: readonly BuildingUse[] = [
  'house', 'shop', 'office', 'school', 'worship', 'industrial', 'other',
];
export const LANDCOVER_CLASSES: readonly LandcoverClass[] = [
  'forest', 'shrub', 'grass', 'crop', 'paddy', 'oilpalm', 'water', 'urban', 'bare', 'mangrove',
];
export const POI_KINDS: readonly PoiKind[] = [
  'spbu', 'pasar', 'toko', 'bank', 'rs', 'sekolah', 'kampus', 'kantor', 'bandara', 'stasiun',
  'pelabuhan', 'gerbang_tol', 'ibadah', 'taman', 'resto', 'lainnya',
];

export type ChunkValidation = { ok: true; chunk: ChunkV1 } | { ok: false; errors: string[] };

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isPoint = (v: unknown): boolean =>
  Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1]);

function checkPoints(v: unknown, min: number, path: string, errors: string[]): void {
  if (!Array.isArray(v) || v.length < min || !v.every(isPoint)) {
    errors.push(`${path}: perlu daftar titik [x,y] (minimal ${min})`);
  }
}

function oneOf<T extends string>(v: unknown, list: readonly T[]): v is T {
  return typeof v === 'string' && (list as readonly string[]).includes(v);
}

function base64ByteLength(b64: string): number | null {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(b64) || b64.length % 4 !== 0) return null;
  const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return (b64.length / 4) * 3 - pad;
}

/** Validator runtime skema chunk v1. Tidak melempar; mengembalikan daftar kesalahan. */
export function validateChunk(input: unknown): ChunkValidation {
  const errors: string[] = [];
  if (!isRec(input)) return { ok: false, errors: ['chunk: harus berupa objek'] };

  if (input.v !== 1) errors.push('v: harus 1');

  const id = input.id;
  if (!isRec(id) || id.z !== 15 || !Number.isInteger(id.x) || !Number.isInteger(id.y)) {
    errors.push('id: perlu {z:15, x:int, y:int}');
  }

  const t = input.terrain;
  if (!isRec(t)) {
    errors.push('terrain: harus objek');
  } else {
    if (t.res !== TERRAIN_RES) errors.push(`terrain.res: harus ${TERRAIN_RES}`);
    if (!isNum(t.minH) || !isNum(t.maxH) || t.minH > t.maxH) {
      errors.push('terrain.minH/maxH: angka dan minH <= maxH');
    }
    if (typeof t.heights !== 'string') {
      errors.push('terrain.heights: harus string base64');
    } else if (isNum(t.res)) {
      const len = base64ByteLength(t.heights);
      if (len === null) errors.push('terrain.heights: base64 tidak valid');
      else if (len !== t.res * t.res * 2) {
        errors.push(`terrain.heights: panjang ${len} byte, seharusnya ${t.res * t.res * 2}`);
      }
    }
  }

  const list = (key: string): unknown[] => {
    const v = input[key];
    if (!Array.isArray(v)) {
      errors.push(`${key}: harus array`);
      return [];
    }
    return v;
  };

  list('roads').forEach((r, i) => {
    const p = `roads[${i}]`;
    if (!isRec(r)) return void errors.push(`${p}: harus objek`);
    if (typeof r.id !== 'string') errors.push(`${p}.id: string`);
    if (!oneOf(r.cls, ROAD_CLASSES)) errors.push(`${p}.cls: tidak dikenal`);
    if (!Number.isInteger(r.lanes) || (r.lanes as number) < 1) errors.push(`${p}.lanes: int >= 1`);
    for (const k of ['oneway', 'toll', 'bridge', 'tunnel']) {
      if (typeof r[k] !== 'boolean') errors.push(`${p}.${k}: boolean`);
    }
    if (typeof r.name !== 'string') errors.push(`${p}.name: string`);
    checkPoints(r.pts, 2, `${p}.pts`, errors);
  });

  list('buildings').forEach((b, i) => {
    const p = `buildings[${i}]`;
    if (!isRec(b)) return void errors.push(`${p}: harus objek`);
    if (typeof b.id !== 'string') errors.push(`${p}.id: string`);
    if (!isNum(b.h) || b.h <= 0) errors.push(`${p}.h: angka > 0`);
    if (!Number.isInteger(b.levels) || (b.levels as number) < 1) errors.push(`${p}.levels: int >= 1`);
    if (!oneOf(b.roof, ROOF_TYPES)) errors.push(`${p}.roof: tidak dikenal`);
    if (!oneOf(b.use, BUILDING_USES)) errors.push(`${p}.use: tidak dikenal`);
    if (typeof b.addr !== 'string') errors.push(`${p}.addr: string`);
    checkPoints(b.ring, 3, `${p}.ring`, errors);
  });

  list('landcover').forEach((l, i) => {
    const p = `landcover[${i}]`;
    if (!isRec(l)) return void errors.push(`${p}: harus objek`);
    if (!oneOf(l.cls, LANDCOVER_CLASSES)) errors.push(`${p}.cls: tidak dikenal`);
    checkPoints(l.ring, 3, `${p}.ring`, errors);
  });

  list('pois').forEach((o, i) => {
    const p = `pois[${i}]`;
    if (!isRec(o)) return void errors.push(`${p}: harus objek`);
    if (typeof o.id !== 'string') errors.push(`${p}.id: string`);
    if (!oneOf(o.kind, POI_KINDS)) errors.push(`${p}.kind: tidak dikenal`);
    if (typeof o.name !== 'string') errors.push(`${p}.name: string`);
    if (!isNum(o.x) || !isNum(o.y)) errors.push(`${p}.x/y: angka`);
  });

  return errors.length === 0 ? { ok: true, chunk: input as unknown as ChunkV1 } : { ok: false, errors };
}

/** Dekode `terrain.heights` menjadi tinggi dalam meter (res*res, baris dari selatan). */
export function decodeHeights(terrain: ChunkTerrain): Float32Array {
  const bin = atob(terrain.heights);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const out = new Float32Array(terrain.res * terrain.res);
  for (let i = 0; i < out.length; i++) out[i] = view.getInt16(i * 2, true) / 10;
  return out;
}

/** Enkode tinggi (meter) menjadi base64 Int16 desimeter little-endian. */
export function encodeHeights(metres: ArrayLike<number>): string {
  const bytes = new Uint8Array(metres.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < metres.length; i++) {
    view.setInt16(i * 2, Math.round((metres[i] ?? 0) * 10), true);
  }
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}
