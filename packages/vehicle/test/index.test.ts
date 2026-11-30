import { describe, expect, it } from 'vitest';
import { createVehicleModule } from '../src';

describe('@bumi/vehicle (stub)', () => {
  it('mengekspor modul dengan id yang benar', () => {
    const m = createVehicleModule();
    expect(m.id).toBe('vehicle');
    expect(() => m.update(0.016)).not.toThrow();
    expect(() => m.dispose()).not.toThrow();
  });
});
