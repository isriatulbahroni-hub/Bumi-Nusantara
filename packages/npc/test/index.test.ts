import { describe, expect, it } from 'vitest';
import { createNpcModule } from '../src';

describe('@bumi/npc (stub)', () => {
  it('mengekspor modul dengan id yang benar', () => {
    const m = createNpcModule();
    expect(m.id).toBe('npc');
    expect(() => m.update(0.016)).not.toThrow();
    expect(() => m.dispose()).not.toThrow();
  });
});
