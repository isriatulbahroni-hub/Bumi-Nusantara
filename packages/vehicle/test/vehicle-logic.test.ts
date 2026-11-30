import { describe, expect, it } from 'vitest';
import { CameraRig } from '../src/camera';
import { InputMixer, EMPTY_KEYS, steerLimit } from '../src/input';
import { forwardFromHeading, originShift, wrapAngle } from '../src/math';
import { ALL_SPECS } from '../src/specs';
import { TRACTION, validateSpec } from '../src/spec';

describe('spesifikasi kendaraan', () => {
  it('semua spec valid dan id unik', () => {
    for (const s of ALL_SPECS) expect(validateSpec(s)).toEqual([]);
    expect(new Set(ALL_SPECS.map((s) => s.id)).size).toBe(ALL_SPECS.length);
  });
  it('nama merek hanya di displayName', () => {
    for (const s of ALL_SPECS) expect(s.id.toLowerCase().includes('bugatti')).toBe(false);
  });
  it('traksi aspal tertinggi, air terendah', () => {
    expect(TRACTION.asphalt).toBeGreaterThan(TRACTION.grass);
    expect(TRACTION.water).toBeLessThan(TRACTION.sand);
  });
});

describe('math', () => {
  it('heading 0 = utara = -Z; 90 derajat = timur = +X', () => {
    const n = forwardFromHeading(0);
    expect(n.z).toBeCloseTo(-1, 6);
    const e = forwardFromHeading(Math.PI / 2);
    expect(e.x).toBeCloseTo(1, 6);
  });
  it('wrapAngle', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI, 6);
  });
  it('originShift cocok dengan definisi dunia render', () => {
    const prev = { x: 1000, y: 2000 };
    const next = { x: 1500, y: 1800 };
    const s = originShift(prev, next);
    // titik Mercator tetap (1700, 2300): posisi dunia lama vs baru
    const oldW = { x: 1700 - prev.x, z: -(2300 - prev.y) };
    const newW = { x: 1700 - next.x, z: -(2300 - next.y) };
    expect(oldW.x + s.x).toBeCloseTo(newW.x, 6);
    expect(oldW.z + s.z).toBeCloseTo(newW.z, 6);
  });
});

describe('InputMixer', () => {
  it('kemudi dibatasi di kecepatan tinggi', () => {
    expect(steerLimit(0)).toBe(1);
    expect(steerLimit(200 / 3.6)).toBeLessThan(0.4);
  });
  it('input virtual dipakai lalu kedaluwarsa', () => {
    const m = new InputMixer();
    m.setVirtual({ steer: 0, throttle: 1, brake: 0 }, 10);
    expect(m.mix(1 / 60, 10.1, 0, EMPTY_KEYS, null, null).throttle).toBe(1);
    expect(m.mix(1 / 60, 11, 0, EMPTY_KEYS, null, null).throttle).toBe(0);
  });
  it('tombol kamera hanya memicu pada tepi naik', () => {
    const m = new InputMixer();
    const k = { ...EMPTY_KEYS, cameraToggle: true };
    expect(m.mix(0.016, 0, 0, k, null, null).cameraToggle).toBe(true);
    expect(m.mix(0.016, 0.1, 0, k, null, null).cameraToggle).toBe(false);
  });
});

describe('CameraRig', () => {
  const rig = () => new CameraRig({ chassisHalf: { x: 1, y: 0.5, z: 2 } });
  const target = { pos: { x: 0, y: 0, z: 0 }, heading: 0, speed: 0 };
  it('kamera chase berada di belakang mobil', () => {
    const r = rig();
    const p = r.update(0.016, target);
    expect(p.position.z).toBeGreaterThan(0); // mobil menghadap utara (-Z), kamera di selatan
  });
  it('geser origin menggeser pose tersimpan', () => {
    const r = rig();
    const a = r.update(0.016, target);
    r.applyShift({ x: 100, y: 0, z: 0 });
    const b = r.update(0.016, { ...target, pos: { x: 100, y: 0, z: 0 } });
    expect(Math.abs(b.position.x - a.position.x - 100)).toBeLessThan(1);
  });
  it('tidak menembus bangunan: posisi ditarik ke depan titik tabrak', () => {
    const r = new CameraRig({ chassisHalf: { x: 1, y: 0.5, z: 2 }, clearance: () => ({ x: 0, y: 2, z: 3 }) });
    const p = r.update(0.016, target);
    expect(p.position.z).toBeLessThan(3.01);
  });
  it('siklus mode mencakup empat mode', () => {
    const r = rig();
    const seen = new Set([r.mode, r.cycle(), r.cycle(), r.cycle()]);
    expect(seen.size).toBe(4);
  });
});
