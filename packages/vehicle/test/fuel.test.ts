import { describe, expect, it } from 'vitest';
import { FuelTank, LOW_FUEL_FRACTION } from '../src/fuel';

const SPEC = { fuelCapacityLiters: 50, consumptionL100: 8, idleLph: 0.8, maxSpeedKmh: 180 };

describe('FuelTank', () => {
  it('konsumsi mendekati spesifikasi pada 90 km/jam', () => {
    const t = new FuelTank(SPEC);
    const lPerHour = t.rate(90 / 3.6, 0.25) * 3600;
    expect(lPerHour / 0.9).toBeGreaterThan(6.5);
    expect(lPerHour / 0.9).toBeLessThan(9.5);
  });

  it('refuel dibatasi kapasitas dan mengembalikan liter yang masuk', () => {
    const t = new FuelTank(SPEC, 0.9);
    expect(t.refuel(20)).toBeCloseTo(5, 5);
    expect(t.liters).toBeCloseTo(50, 5);
    expect(t.refuel(-3)).toBe(0);
    expect(t.refuel(Number.NaN)).toBe(0);
  });

  it('mengirim status menipis lalu habis tepat sekali', () => {
    const t = new FuelTank(SPEC, LOW_FUEL_FRACTION + 0.01);
    const seen: string[] = [];
    for (let i = 0; i < 60 * 3600; i++) {
      const s = t.consume(1 / 60, 25, 0.5);
      if (s) seen.push(s);
      if (!t.hasFuel) break;
    }
    expect(seen).toEqual(['low', 'empty']);
  });

  it('tidak mengonsumsi saat mesin mati', () => {
    const t = new FuelTank(SPEC);
    t.consume(10, 30, 1, false);
    expect(t.liters).toBe(50);
  });
});
