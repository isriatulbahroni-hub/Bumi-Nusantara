import { describe, expect, it } from 'vitest';
import { EventBus, type GameEvents } from '../src';

describe('EventBus', () => {
  it('mengirim payload ke pendengar dan bisa berhenti', () => {
    const bus = new EventBus<GameEvents>();
    const seen: number[] = [];
    const off = bus.on('money:changed', (e) => seen.push(e.cash));
    bus.emit('money:changed', { cash: 10, delta: 10 });
    off();
    bus.emit('money:changed', { cash: 20, delta: 10 });
    expect(seen).toEqual([10]);
  });

  it('once hanya sekali', () => {
    const bus = new EventBus<GameEvents>();
    let n = 0;
    bus.once('ui:open', () => n++);
    bus.emit('ui:open', { panel: 'peta' });
    bus.emit('ui:open', { panel: 'peta' });
    expect(n).toBe(1);
  });

  it('pendengar yang berhenti saat emit tidak merusak iterasi', () => {
    const bus = new EventBus<GameEvents>();
    const order: string[] = [];
    const offA = bus.on('ui:close', () => {
      order.push('a');
      offA();
    });
    bus.on('ui:close', () => order.push('b'));
    bus.emit('ui:close', { panel: 'x' });
    bus.emit('ui:close', { panel: 'x' });
    expect(order).toEqual(['a', 'b', 'b']);
  });
});
