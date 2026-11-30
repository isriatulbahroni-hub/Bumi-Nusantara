import { describe, expect, it } from 'vitest';
import { createWorldModule } from '../src';

describe('@bumi/world (stub)', () => {
  it('mengekspor modul dengan id yang benar', () => {
    const m = createWorldModule();
    expect(m.id).toBe('world');
    expect(() => m.update(0.016)).not.toThrow();
    expect(() => m.dispose()).not.toThrow();
  });
});
