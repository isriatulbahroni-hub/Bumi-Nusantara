import { describe, expect, it } from 'vitest';
import { createGameplayModule } from '../src';

describe('@bumi/gameplay (stub)', () => {
  it('mengekspor modul dengan id yang benar', () => {
    const m = createGameplayModule();
    expect(m.id).toBe('gameplay');
    expect(() => m.update(0.016)).not.toThrow();
    expect(() => m.dispose()).not.toThrow();
  });
});
