import { describe, expect, it } from 'vitest';
import { createMockServices } from '../src';

describe('mock services', () => {
  it('dunia datar dengan satu jalan lurus', async () => {
    const { world } = createMockServices();
    expect(world.sampleGround(0, 0)?.surface).toBe('asphalt');
    expect(world.sampleGround(0, 50)?.surface).toBe('grass');
    expect(world.getRoadSegments()).toHaveLength(1);
    expect(world.buildingAt(24, 16)?.id).toBe('b_mock_1');
    expect(world.buildingAt(0, 0)).toBeNull();
    expect(world.poisNear(60, 14, 5)).toHaveLength(1);
  });

  it('kendaraan: isi bensin dibatasi kapasitas', () => {
    const { vehicle } = createMockServices();
    const h = vehicle.spawn('kotak', { x: 0, y: 0, z: 0 }, 0);
    const added = vehicle.refuel(h, 1000);
    const s = vehicle.getState(h);
    expect(added).toBe(25);
    expect(s?.fuelLiters).toBe(s?.fuelCapacityLiters);
  });

  it('api: saldo tidak boleh negatif dan satu bangunan satu pemilik', async () => {
    const { api } = createMockServices();
    const big = await api.spend(10_000_000, 'uji');
    expect(big.ok).toBe(false);
    const first = await api.buyProperty('b_1');
    expect(first.ok).toBe(true);
    const again = await api.buyProperty('b_1');
    expect(again.ok).toBe(false);
  });

  it('geo punya 5 alamat contoh dan mencari berdasarkan teks', async () => {
    const { geo } = createMockServices();
    const all = await geo.search('contoh', 10);
    expect(all).toHaveLength(5);
    expect((await geo.search('depok', 10)).length).toBeGreaterThan(0);
    expect(await geo.search('', 10)).toHaveLength(0);
  });

  it('npc membalas dengan template', async () => {
    const { npc } = createMockServices();
    const r = await npc.chat({ npcId: 'warga1', message: 'halo' });
    expect(r.reply.includes('halo')).toBe(true);
  });

  it('jam game: 1 hari = 60 menit nyata, mulai pukul 06.00', () => {
    const { game } = createMockServices();
    expect(game.getClock().hour).toBeCloseTo(6, 6);
    game.advance(30 * 60);
    expect(game.getClock().hour).toBeCloseTo(18, 6);
    game.advance(30 * 60);
    expect(game.getClock().day).toBe(1);
  });
});
