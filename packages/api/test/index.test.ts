import { describe, expect, it } from 'vitest';
import { createApiModule } from '../src';

describe('@bumi/api (stub)', () => {
  it('mengekspor modul dengan id yang benar', () => {
    const m = createApiModule();
    expect(m.id).toBe('api');
    expect(() => m.update(0.016)).not.toThrow();
    expect(() => m.dispose()).not.toThrow();
  });
});
