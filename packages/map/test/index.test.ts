import { describe, expect, it } from 'vitest';
import { createMapModule } from '../src';

describe('@bumi/map (stub)', () => {
  it('mengekspor modul dengan id yang benar', () => {
    const m = createMapModule();
    expect(m.id).toBe('map');
    expect(() => m.update(0.016)).not.toThrow();
    expect(() => m.dispose()).not.toThrow();
  });
});
