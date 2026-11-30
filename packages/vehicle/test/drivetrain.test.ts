import { describe, expect, it } from 'vitest';
import { Drivetrain } from '../src/drivetrain';

const SPEC = {
  powerKw: 90,
  gearRatios: [3.6, 2.1, 1.4, 1.0, 0.8],
  finalDrive: 3.9,
  maxSpeedKmh: 190,
  wheelRadius: 0.32,
};

function run(seconds: number, throttle: number) {
  const d = new Drivetrain(SPEC);
  let v = 0;
  const dt = 1 / 60;
  const gears = new Set<number>();
  for (let t = 0; t < seconds; t += dt) {
    const o = d.update(dt, v, throttle, 0, true);
    const drag = 0.5 * 1.2 * 0.7 * 2.2 * v * v + 0.015 * 1200 * 9.81;
    v += ((o.engineForce - drag) / 1200) * dt;
    gears.add(o.gear);
  }
  return { v, gears, d };
}

describe('Drivetrain', () => {
  it('berpindah gigi naik saat berakselerasi dan tidak melewati batas kecepatan', () => {
    const { v, gears } = run(60, 1);
    expect(gears.size).toBeGreaterThan(2);
    expect(v * 3.6).toBeLessThanOrEqual(190);
    expect(v * 3.6).toBeGreaterThan(120);
  });

  it('tanpa bensin tidak ada gaya dorong', () => {
    const d = new Drivetrain(SPEC);
    expect(d.update(1 / 60, 5, 1, 0, false).engineForce).toBe(0);
  });

  it('masuk gigi mundur saat diam dan rem ditekan', () => {
    const d = new Drivetrain(SPEC);
    const o = d.update(1 / 60, 0, 0, 1, true);
    expect(o.gear).toBe(-1);
    expect(o.engineForce).toBeLessThan(0);
  });
});
