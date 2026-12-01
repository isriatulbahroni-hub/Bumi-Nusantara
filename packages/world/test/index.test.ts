import { describe, expect, it } from 'vitest';
import { createWorldModule, WORLD_MODULE_KIND } from '../src';

describe('@bumi/world (modul)', () => {
  it('mengekspor modul asli dengan id yang benar', () => {
    const m = createWorldModule();
    expect(WORLD_MODULE_KIND).toBe('real');
    expect(m.id).toBe('world');
    expect(() => m.update(0.016)).not.toThrow();
    expect(() => m.dispose()).not.toThrow();
  });
});
