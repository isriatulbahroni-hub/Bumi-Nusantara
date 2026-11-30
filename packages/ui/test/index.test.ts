import { describe, expect, it } from 'vitest';
import { createUiModule } from '../src';

describe('@bumi/ui (stub)', () => {
  it('mengekspor modul dengan id yang benar', () => {
    const m = createUiModule();
    expect(m.id).toBe('ui');
    expect(() => m.update(0.016)).not.toThrow();
    expect(() => m.dispose()).not.toThrow();
  });
});
