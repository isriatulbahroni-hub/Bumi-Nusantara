import { describe, expect, it } from 'vitest';
import type { ChunkCollisionData } from '@bumi/core';
import { IDLE_CONTROLS, VehicleEntity } from '../src/entity';
import type { ControlState } from '../src/input';
import { clamp, wrapAngle } from '../src/math';
import { FIXED_DT, VehiclePhysics } from '../src/physics';
import type { VehicleSpec } from '../src/spec';
import { CHIRON, HATCHBACK, MOTORBIKE, PICKUP } from '../src/specs';

const EAST = Math.PI / 2;

function spawn(phys: VehiclePhysics, spec: VehicleSpec, heading = EAST): VehicleEntity {
  const e = new VehicleEntity('t', spec, phys, { x: 0, y: 2, z: 0 }, heading, 1);
  e.body.teleport({ x: 0, y: -e.body.groundOffset + 0.1, z: 0 }, heading);
  e.occupied = true;
  return e;
}

function run(
  phys: VehiclePhysics,
  e: VehicleEntity,
  seconds: number,
  ctrl: (e: VehicleEntity, t: number) => Partial<ControlState>,
): void {
  const n = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < n; i++) {
    e.controls = { ...IDLE_CONTROLS, ...ctrl(e, i * FIXED_DT) };
    e.fixedStep(FIXED_DT);
    phys.step();
  }
}

/** Pengendali gas sederhana: menahan kecepatan target (m/s). */
const hold =
  (target: number) =>
  (e: VehicleEntity): Partial<ControlState> => ({
    throttle: clamp((target - e.pose().forwardSpeed) * 0.25, 0, 1),
  });

describe('medan heightfield', () => {
  it('tinggi mengikuti kolom (timur) dan baris (utara)', async () => {
    const phys = await VehiclePhysics.create();
    // res 3 => 2x2 sel @ 50 m. heights[r*3+c], r dari selatan, c dari barat.
    const heights = new Float32Array(9);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) heights[r * 3 + c] = c * 10 + r * 100;
    const data: ChunkCollisionData = {
      id: { z: 15, x: 0, y: 0 },
      res: 3,
      heights,
      originWorld: { x: 0, y: 0, z: 100 },
      sizeM: 100,
    };
    phys.addChunk('t', data);
    phys.step();
    const at = (x: number, z: number): number => phys.heightAt(x, z) ?? Number.NaN;
    expect(at(0.5, 99.5)).toBeCloseTo(1, -1); // barat daya: kolom 0, baris 0
    expect(Math.abs(at(99.5, 99.5) - 21)).toBeLessThan(3); // tenggara: kolom 2
    expect(Math.abs(at(0.5, 0.5) - 199)).toBeLessThan(3); // barat laut: baris 2 (utara)
    expect(Math.abs(at(99.5, 0.5) - 219)).toBeLessThan(3); // timur laut
    phys.dispose();
  });
});

describe('kendaraan di dunia fisika', () => {
  it('maju ke arah heading dan tetap lurus', async () => {
    const phys = await VehiclePhysics.create();
    const e = spawn(phys, HATCHBACK);
    run(phys, e, 1.5, () => ({}));
    run(phys, e, 6, hold(15));
    const p = e.pose();
    expect(p.forwardSpeed).toBeGreaterThan(8);
    expect(p.pos.x).toBeGreaterThan(20); // timur
    expect(Math.abs(p.pos.z)).toBeLessThan(2);
    expect(Math.abs(wrapAngle(p.heading - EAST))).toBeLessThan(0.15);
    phys.dispose();
  });

  it('kemudi kanan menambah heading (searah jarum jam) dan tetap tegak', async () => {
    const phys = await VehiclePhysics.create();
    const e = spawn(phys, HATCHBACK);
    run(phys, e, 1.5, () => ({}));
    run(phys, e, 5, hold(12));
    const h0 = e.pose().heading;
    // Stir kecil dan singkat agar perubahan heading < 180 derajat (tidak terbungkus).
    run(phys, e, 1.5, (en) => ({ ...hold(12)(en), steer: 0.15 }));
    const p = e.pose();
    const dh = wrapAngle(p.heading - h0);
    expect(dh).toBeGreaterThan(0.05);
    expect(dh).toBeLessThan(3);
    expect(p.up.y).toBeGreaterThan(0.9);
    phys.dispose();
  });

  it('Chiron stabil di 200 km/jam', { timeout: 60_000 }, async () => {
    const phys = await VehiclePhysics.create();
    const e = spawn(phys, CHIRON);
    const fuel0 = e.fuel.liters;
    run(phys, e, 1.5, () => ({}));
    run(phys, e, 40, hold(200 / 3.6));
    const p = e.pose();
    expect(Number.isFinite(p.pos.x)).toBe(true);
    expect(p.forwardSpeed).toBeGreaterThan(50);
    expect(p.forwardSpeed).toBeLessThan(60);
    expect(p.up.y).toBeGreaterThan(0.95);
    // Ratusan meter lurus tanpa stir: simpangan samping kecil dibanding jarak tempuh (>1 km).
    expect(Math.abs(p.pos.z)).toBeLessThan(20);
    expect(p.pos.y).toBeGreaterThan(-0.5);
    expect(p.pos.y).toBeLessThan(1.5);
    expect(p.wheelsInContact).toBeGreaterThanOrEqual(3);
    expect(e.fuel.liters).toBeLessThan(fuel0);
    phys.dispose();
  });

  it('Chiron bisa menikung di kecepatan menengah tanpa terguling', { timeout: 60_000 }, async () => {
    const phys = await VehiclePhysics.create();
    const e = spawn(phys, CHIRON);
    run(phys, e, 1.5, () => ({}));
    run(phys, e, 15, hold(25));
    const h0 = e.pose().heading;
    run(phys, e, 1.5, (en) => ({ ...hold(25)(en), steer: 0.1 }));
    const p = e.pose();
    const dh = wrapAngle(p.heading - h0);
    expect(dh).toBeGreaterThan(0.15);
    expect(dh).toBeLessThan(2.5);
    expect(p.up.y).toBeGreaterThan(0.9);
    phys.dispose();
  });

  it.each([HATCHBACK, PICKUP])('$displayName stabil di kecepatan jalan', { timeout: 60_000 }, async (spec) => {
    const phys = await VehiclePhysics.create();
    const e = spawn(phys, spec);
    const target = Math.min(100, spec.maxSpeedKmh * 0.6) / 3.6;
    run(phys, e, 1.5, () => ({}));
    run(phys, e, 20, hold(target));
    const p = e.pose();
    expect(Number.isFinite(p.pos.x)).toBe(true);
    expect(p.up.y).toBeGreaterThan(0.9);
    expect(p.forwardSpeed).toBeGreaterThan(target * 0.7);
    phys.dispose();
  });

  it('motor tidak roboh', { timeout: 60_000 }, async () => {
    const phys = await VehiclePhysics.create();
    const e = spawn(phys, MOTORBIKE);
    run(phys, e, 1.5, () => ({}));
    run(phys, e, 12, hold(15));
    const p = e.pose();
    expect(Number.isFinite(p.pos.x)).toBe(true);
    expect(p.up.y).toBeGreaterThan(0.7);
    expect(p.forwardSpeed).toBeGreaterThan(8);
    phys.dispose();
  });

  it('kendaraan tanpa pengemudi tetap parkir', async () => {
    const phys = await VehiclePhysics.create();
    const e = spawn(phys, HATCHBACK);
    e.occupied = false;
    run(phys, e, 1.5, () => ({}));
    const p0 = e.pose().pos;
    run(phys, e, 3, () => ({}));
    const p1 = e.pose().pos;
    expect(Math.hypot(p1.x - p0.x, p1.z - p0.z)).toBeLessThan(0.5);
    phys.dispose();
  });
});
