import type { ChunkV1 } from '../chunk-schema';
import { SIZE, chunkId, rect, terrain } from './build';

/** Chunk 1: koridor tol (Cibubur) dengan gerbang tol dan SPBU. */
export const chunkTol: ChunkV1 = {
  v: 1,
  id: chunkId(26114, 16965),
  terrain: terrain(62, 1.5),
  roads: [
    {
      id: 'r_tol_1',
      cls: 'motorway',
      lanes: 2,
      oneway: false,
      toll: true,
      bridge: false,
      tunnel: false,
      name: 'Jalan Tol Contoh',
      pts: [[0, 600], [400, 610], [800, 590], [SIZE, 600]],
    },
    {
      id: 'r_tol_2',
      cls: 'secondary',
      lanes: 2,
      oneway: false,
      toll: false,
      bridge: false,
      tunnel: false,
      name: 'Jl. Akses Contoh',
      pts: [[300, 0], [300, 300], [330, 560]],
    },
  ],
  buildings: [
    { id: 'b_tol_1', h: 5, levels: 1, roof: 'flat', use: 'shop', addr: 'Jl. Akses Contoh No. 2', ring: rect(350, 200, 20, 12) },
  ],
  landcover: [
    { cls: 'grass', ring: rect(0, 0, SIZE, SIZE) },
    { cls: 'urban', ring: rect(280, 150, 140, 120) },
  ],
  pois: [
    { id: 'p_tol_gerbang', kind: 'gerbang_tol', name: 'Gerbang Tol Contoh', x: 820, y: 596 },
    { id: 'p_tol_spbu', kind: 'spbu', name: 'SPBU Contoh', x: 340, y: 540 },
  ],
};

/** Chunk 2: permukiman dengan rumah dan pasar. */
export const chunkPermukiman: ChunkV1 = {
  v: 1,
  id: chunkId(26106, 16967),
  terrain: terrain(80, 0.8),
  roads: [
    { id: 'r_pm_1', cls: 'tertiary', lanes: 2, oneway: false, toll: false, bridge: false, tunnel: false, name: 'Jl. Utama Contoh', pts: [[0, 400], [SIZE, 420]] },
    { id: 'r_pm_2', cls: 'residential', lanes: 1, oneway: false, toll: false, bridge: false, tunnel: false, name: 'Gang Mawar', pts: [[200, 400], [200, 800]] },
    { id: 'r_pm_3', cls: 'residential', lanes: 1, oneway: true, toll: false, bridge: false, tunnel: false, name: 'Gang Melati', pts: [[600, 410], [600, 900]] },
  ],
  buildings: [
    { id: 'b_pm_1', h: 5, levels: 1, roof: 'gable', use: 'house', addr: 'Gang Mawar No. 1', ring: rect(215, 450, 10, 9) },
    { id: 'b_pm_2', h: 5, levels: 1, roof: 'gable', use: 'house', addr: 'Gang Mawar No. 2', ring: rect(215, 500, 10, 9) },
    { id: 'b_pm_3', h: 6.5, levels: 2, roof: 'hip', use: 'house', addr: 'Gang Melati No. 3', ring: rect(615, 500, 12, 10) },
    { id: 'b_pm_4', h: 7, levels: 2, roof: 'flat', use: 'shop', addr: 'Jl. Utama Contoh No. 10', ring: rect(300, 430, 16, 10) },
    { id: 'b_pm_5', h: 8, levels: 1, roof: 'hip', use: 'other', addr: 'Pasar Contoh', ring: rect(700, 440, 40, 30) },
    { id: 'b_pm_6', h: 6, levels: 1, roof: 'hip', use: 'worship', addr: 'Jl. Utama Contoh No. 22', ring: rect(450, 380, 18, 18) },
  ],
  landcover: [
    { cls: 'urban', ring: rect(0, 0, SIZE, SIZE) },
    { cls: 'grass', ring: rect(900, 100, 250, 250) },
  ],
  pois: [
    { id: 'p_pm_pasar', kind: 'pasar', name: 'Pasar Contoh', x: 720, y: 455 },
    { id: 'p_pm_toko', kind: 'toko', name: 'Toko Contoh', x: 308, y: 435 },
    { id: 'p_pm_ibadah', kind: 'ibadah', name: 'Masjid Contoh', x: 459, y: 389 },
  ],
};

/** Chunk 3: hutan dan sawah, hampir tanpa bangunan. */
export const chunkAlam: ChunkV1 = {
  v: 1,
  id: chunkId(26117, 16987),
  terrain: terrain(120, 6),
  roads: [
    { id: 'r_al_1', cls: 'track', lanes: 1, oneway: false, toll: false, bridge: false, tunnel: false, name: '', pts: [[100, 100], [500, 300], [900, 350]] },
  ],
  buildings: [
    { id: 'b_al_1', h: 3, levels: 1, roof: 'gable', use: 'house', addr: 'Pondok Sawah', ring: rect(520, 320, 6, 5) },
  ],
  landcover: [
    { cls: 'forest', ring: rect(0, 0, SIZE, 500) },
    { cls: 'paddy', ring: rect(0, 500, SIZE, 500) },
    { cls: 'water', ring: rect(900, 900, 200, 200) },
  ],
  pois: [{ id: 'p_al_taman', kind: 'taman', name: 'Saung Contoh', x: 540, y: 330 }],
};

export const fixtureChunks: readonly ChunkV1[] = [chunkTol, chunkPermukiman, chunkAlam];

export { rect, terrain } from './build';
