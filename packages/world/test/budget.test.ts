import { CHUNK_SIZE_M, QUALITY_BUDGETS, fixtureChunks, type QualityPreset } from '@bumi/core';
import { describe, expect, it } from 'vitest';
import { buildChunk, type BuiltChunk } from '../src/build-chunk';
import { ChunkView, buildVegProtos, disposeVegProtos } from '../src/chunk-view';
import { lodConfig, type LodConfig } from '../src/lod';
import { WorldMaterials } from '../src/materials';
import {
  FIXED_DRAW_CALLS,
  SHADOW_HALF_M,
  planChunk,
  planVegetation,
  vegProtoTriangles,
} from '../src/render-plan';
import { INSTANCE_STRIDE, SPECIES } from '../src/vegetation';

/**
 * Uji anggaran performa (docs/DESIGN.md bagian 11) tanpa browser: menghitung draw call (Mesh + InstancedMesh)
 * dan segitiga dari rencana render yang sama dengan ChunkView. Laporan angka dicetak lewat console.info;
 * jalankan `npx vitest run packages/world/test/budget.test.ts` untuk melihatnya.
 *
 * Cakupan dan batasan: adegan disusun dari tiga chunk fixture yang diubin dengan aturan TiledFixtureChunkSource.
 * Fixture jarang (beberapa bangunan dan jalan), jadi angka ini bukan angka kota padat; chunk pilot A2 diperlukan.
 */

const PRESETS: readonly QualityPreset[] = ['low', 'medium', 'high'];
const NAMES = ['tol', 'permukiman', 'alam'] as const;
const TILE_X = 26114;
const TILE_Y = 16965;
/** Posisi fokus di dalam chunk pusat (0..0.5 cukup karena radius simetris; 0.5 = tengah chunk). */
const FRACTIONS = [0, 0.125, 0.25, 0.375, 0.5] as const;

const built: BuiltChunk[] = fixtureChunks.map((c) => buildChunk(c));

interface SceneTotals {
  chunks: number;
  drawCalls: number;
  shadowDrawCalls: number;
  triangles: number;
  shadowTriangles: number;
}

function sceneAround(
  pool: readonly BuiltChunk[],
  lod: LodConfig,
  fx: number,
  fy: number,
): SceneTotals {
  const protoTris = vegProtoTriangles();
  const span = Math.ceil(lod.radius) + 1;
  const shadowHalf = SHADOW_HALF_M / CHUNK_SIZE_M;
  const t: SceneTotals = {
    chunks: 0,
    drawCalls: 0,
    shadowDrawCalls: 0,
    triangles: 0,
    shadowTriangles: 0,
  };
  for (let dy = -span; dy <= span; dy++) {
    for (let dx = -span; dx <= span; dx++) {
      const ox = dx + 0.5 - fx;
      const oy = dy + 0.5 - fy;
      const dist = Math.hypot(ox, oy);
      if (dist > lod.radius) continue;
      const b = pool[Math.abs((TILE_X + dx) * 7 + (TILE_Y + dy) * 13) % pool.length] as BuiltChunk;
      const plan = planChunk(b, protoTris, lod, dist);
      t.chunks++;
      t.drawCalls += plan.drawCalls.total;
      t.triangles += plan.triangles.total;
      // Lintasan bayangan hanya menggambar chunk yang beririsan dengan kotak bayangan di sekitar fokus.
      if (Math.abs(ox) <= 0.5 + shadowHalf && Math.abs(oy) <= 0.5 + shadowHalf) {
        t.shadowDrawCalls += plan.shadow.drawCalls;
        t.shadowTriangles += plan.shadow.triangles;
      }
    }
  }
  return t;
}

interface Worst {
  /** Draw call lintasan utama + bayangan + objek tetap, terburuk di semua posisi fokus yang dicoba. */
  drawCalls: number;
  triangles: number;
  chunks: number;
  main: SceneTotals;
}

function worstScene(pool: readonly BuiltChunk[], lod: LodConfig): Worst {
  const worst: Worst = {
    drawCalls: 0,
    triangles: 0,
    chunks: 0,
    main: { chunks: 0, drawCalls: 0, shadowDrawCalls: 0, triangles: 0, shadowTriangles: 0 },
  };
  for (const fx of FRACTIONS) {
    for (const fy of FRACTIONS) {
      const s = sceneAround(pool, lod, fx, fy);
      const calls = s.drawCalls + s.shadowDrawCalls + FIXED_DRAW_CALLS;
      const tris = s.triangles + s.shadowTriangles;
      if (calls > worst.drawCalls) {
        worst.drawCalls = calls;
        worst.main = s;
      }
      worst.triangles = Math.max(worst.triangles, tris);
      worst.chunks = Math.max(worst.chunks, s.chunks);
    }
  }
  return worst;
}

/** Chunk uji terburuk: semua bagian terisi dan kedelapan jenis pohon ada (batas atas draw call). */
function stressChunk(pool: readonly BuiltChunk[]): BuiltChunk {
  const tol = pool[0] as BuiltChunk;
  const pm = pool[1] as BuiltChunk;
  const vegetation: BuiltChunk['vegetation'] = {};
  for (const sp of SPECIES) vegetation[sp] = new Float32Array(2000 * INSTANCE_STRIDE);
  return { ...pm, roads: tol.roads, lamps: tol.lamps, vegetation };
}

describe('segitiga medan per LOD (rumus tetap)', () => {
  it('stride 1/2/4 pada grid 65x65 termasuk rok tepi: 9216 / 2560 / 768', () => {
    for (const b of built) {
      expect(b.terrain.map((m) => m.indices.length / 3)).toEqual([9216, 2560, 768]);
    }
  });
});

describe('rencana render sama dengan ChunkView', () => {
  it('draw call dan segitiga rencana = yang terlihat di grup three (semua preset, semua pita)', () => {
    const mats = new WorldMaterials(null);
    const protos = buildVegProtos();
    const protoTris = vegProtoTriangles();
    try {
      for (const preset of PRESETS) {
        const lod = lodConfig(preset);
        for (const d of [0.3, 0.9, 1.5, 2.1, 2.9, 4.0, 6.5]) {
          for (const b of built) {
            const id = { z: 15 as const, x: 0, y: 0 };
            const view = new ChunkView(id, b, mats, protos, lod, d);
            const stats = view.renderStats();
            const plan = planChunk(b, protoTris, lod, d);
            expect(stats.drawCalls, `${preset} d=${d} draw call`).toBe(plan.drawCalls.total);
            expect(stats.triangles, `${preset} d=${d} segitiga`).toBe(plan.triangles.total);
            expect(stats.shadowDrawCalls, `${preset} d=${d} bayangan`).toBe(plan.shadow.drawCalls);
            expect(stats.shadowTriangles).toBe(plan.shadow.triangles);
            view.dispose();
          }
        }
      }
    } finally {
      disposeVegProtos(protos);
      mats.dispose();
    }
  });
});

describe('pembatas jenis vegetasi', () => {
  it('hanya jenis terbanyak yang dipertahankan dan anggaran segitiga pita dipatuhi', () => {
    const lod = lodConfig('high'); // pita jauh: 2 jenis
    const vegetation: BuiltChunk['vegetation'] = {
      hutan: new Float32Array(5000 * INSTANCE_STRIDE),
      jati: new Float32Array(100 * INSTANCE_STRIDE),
      bambu: new Float32Array(3000 * INSTANCE_STRIDE),
      padi: new Float32Array(1000 * INSTANCE_STRIDE),
    };
    const plan = planVegetation(vegetation, vegProtoTriangles(), 'far', lod);
    expect(plan.map((p) => p.species)).toEqual(['hutan', 'bambu']);
    const tris = plan.reduce((s, p) => s + p.count * p.triPerInstance, 0);
    expect(tris).toBeLessThanOrEqual(lod.vegTrisFar);
  });

  it('semua preset punya batas jenis >= 1 dan radius = viewChunks', () => {
    for (const preset of PRESETS) {
      const lod = lodConfig(preset);
      expect(lod.radius).toBe(QUALITY_BUDGETS[preset].viewChunks);
      expect(lod.vegSpeciesNear).toBeGreaterThanOrEqual(1);
      expect(lod.vegSpeciesMid).toBeGreaterThanOrEqual(1);
      expect(lod.vegSpeciesFar).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('anggaran DESIGN.md bagian 11 pada chunk fixture', () => {
  it('laporan per chunk fixture (draw call / segitiga) pada tiga jarak', () => {
    const protoTris = vegProtoTriangles();
    const lines: string[] = ['ANGKA PER CHUNK FIXTURE (draw call / segitiga; lintasan utama)'];
    for (const preset of PRESETS) {
      const lod = lodConfig(preset);
      const dists: [string, number][] = [
        ['dekat d=0.5', 0.5],
        [`tengah d=${((lod.terrainNear + lod.terrainMid) / 2).toFixed(1)}`, (lod.terrainNear + lod.terrainMid) / 2],
        [`jauh d=${lod.radius}`, lod.radius],
      ];
      for (const [label, d] of dists) {
        const cells = built.map((b, i) => {
          const p = planChunk(b, protoTris, lod, d);
          return `${NAMES[i] ?? i}: ${p.drawCalls.total} / ${Math.round(p.triangles.total)}`;
        });
        lines.push(`  ${preset.padEnd(6)} ${label.padEnd(14)} ${cells.join('   ')}`);
      }
    }
    console.info(lines.join('\n'));
    expect(lines.length).toBeGreaterThan(1);
  });

  for (const preset of PRESETS) {
    it(`preset ${preset}: adegan penuh di bawah anggaran draw call dan segitiga`, () => {
      const lod = lodConfig(preset);
      const budget = QUALITY_BUDGETS[preset];
      const w = worstScene(built, lod);
      const stress = worstScene([stressChunk(built)], lod);
      console.info(
        [
          `PRESET ${preset.toUpperCase()} (radius ${lod.radius}, hingga ${w.chunks} chunk)`,
          `  fixture   : draw call ${w.drawCalls} dari ${budget.maxDrawCalls} (utama ${w.main.drawCalls} + bayangan ${w.main.shadowDrawCalls} + tetap ${FIXED_DRAW_CALLS}); segitiga ${Math.round(w.triangles)} dari ${budget.maxTriangles}`,
          `  8 jenis   : draw call ${stress.drawCalls} dari ${budget.maxDrawCalls} (batas atas, tiap chunk punya 8 jenis pohon dan semua bagian terisi)`,
        ].join('\n'),
      );
      expect(w.drawCalls).toBeLessThanOrEqual(budget.maxDrawCalls);
      expect(w.triangles).toBeLessThanOrEqual(budget.maxTriangles);
      expect(stress.drawCalls).toBeLessThanOrEqual(budget.maxDrawCalls);
    });
  }
});
