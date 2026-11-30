import { describe, expect, it } from 'vitest';
import { createNetModule } from '../src';

describe('@bumi/net (stub)', () => {
  it('mengekspor modul dengan id yang benar', () => {
    const m = createNetModule();
    expect(m.id).toBe('net');
    expect(() => m.update(0.016)).not.toThrow();
    expect(() => m.dispose()).not.toThrow();
  });
});
