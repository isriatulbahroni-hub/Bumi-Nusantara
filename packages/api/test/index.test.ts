import { describe, expect, it } from 'vitest';
import { MockApiClient } from '@bumi/core';
import type { GameContext } from '@bumi/core';
import {
  API_ERROR_MESSAGES,
  API_MODULE_KIND,
  SupabaseApiClient,
  createApiClient,
  createApiModule,
  parseApiError,
  parseAuthError,
  type SupabaseLike,
} from '../src';

interface Call {
  fn: string;
  args?: Record<string, unknown>;
}

/** Klien Supabase palsu: jawaban RPC diatur per nama fungsi. */
function fake(
  answers: Record<string, { data?: unknown; error?: { message: string } | null } | (() => never)>,
  opts: { session?: boolean; signInError?: string } = {},
) {
  const calls: Call[] = [];
  const sb: SupabaseLike = {
    async rpc(fn, args) {
      calls.push({ fn, args });
      const a = answers[fn];
      if (typeof a === 'function') a();
      const r = (a ?? { data: null }) as { data?: unknown; error?: { message: string } | null };
      return { data: r.data ?? null, error: r.error ?? null };
    },
    auth: {
      async signInWithPassword() {
        return opts.signInError
          ? { data: { session: null }, error: { message: opts.signInError } }
          : { data: { session: {} }, error: null };
      },
      async signOut() {
        return { error: null };
      },
      async getSession() {
        return { data: { session: opts.session ? {} : null }, error: null };
      },
    },
  };
  return { sb, calls };
}

const PROFILE = { id: 'u1', name: 'Budi', cash: 5_000, educationLevel: 0 };
const CARD = {
  buildingId: 'b1',
  addr: 'Jl. Mawar 1',
  areaM2: 40,
  price: 80_000,
  ownerId: 'u1',
  forSale: false,
};

describe('parseApiError', () => {
  it('memetakan kode server ke pesan Indonesia', () => {
    expect(parseApiError({ message: 'insufficient_funds' })).toEqual({
      code: 'insufficient_funds',
      message: 'Saldo tidak cukup',
    });
    expect(parseApiError({ message: 'already_owned' }).code).toBe('already_owned');
  });

  it('mengenali galat sesi dan jaringan, selain itu unknown', () => {
    expect(parseApiError({ message: 'JWT expired' }).code).toBe('not_authenticated');
    expect(parseApiError({ message: 'TypeError: Failed to fetch' }).code).toBe('network');
    expect(parseApiError({ message: 'sesuatu yang aneh' }).code).toBe('unknown');
    expect(parseApiError(null).code).toBe('unknown');
  });

  it('semua kode punya pesan tak kosong', () => {
    for (const msg of Object.values(API_ERROR_MESSAGES)) expect(msg.length).toBeGreaterThan(3);
  });

  it('galat masuk akun diterjemahkan', () => {
    expect(parseAuthError({ message: 'Invalid login credentials' }).message).toBe(
      'Email atau kata sandi salah',
    );
  });
});

describe('SupabaseApiClient', () => {
  it('signIn memanggil auth lalu get_profile', async () => {
    const { sb, calls } = fake({ get_profile: { data: PROFILE } });
    const r = await new SupabaseApiClient(sb).signIn('a@b.c', 'rahasia');
    expect(r).toEqual({ ok: true, value: { id: 'u1', name: 'Budi', cash: 5_000 } });
    expect(calls.map((c) => c.fn)).toEqual(['get_profile']);
  });

  it('signIn gagal tidak memanggil RPC', async () => {
    const { sb, calls } = fake({}, { signInError: 'Invalid login credentials' });
    const r = await new SupabaseApiClient(sb).signIn('a@b.c', 'salah');
    expect(r).toEqual({ ok: false, error: 'Email atau kata sandi salah' });
    expect(calls).toHaveLength(0);
  });

  it('restoreSession: tanpa sesi gagal, dengan sesi mengembalikan profil', async () => {
    const none = fake({ get_profile: { data: PROFILE } });
    expect((await new SupabaseApiClient(none.sb).restoreSession()).ok).toBe(false);
    expect(none.calls).toHaveLength(0);
    const has = fake({ get_profile: { data: PROFILE } }, { session: true });
    expect((await new SupabaseApiClient(has.sb).restoreSession()).ok).toBe(true);
  });

  it('spend dan transfer meneruskan argumen ke RPC dengan nama parameter server', async () => {
    const { sb, calls } = fake({
      spend: { data: { cash: 4_000 } },
      transfer: { data: { cash: 3_000 } },
    });
    const c = new SupabaseApiClient(sb);
    expect(await c.spend(1_000, 'kopi')).toEqual({ ok: true, value: { cash: 4_000 } });
    expect(await c.transfer('u2', 1_000)).toEqual({ ok: true, value: { cash: 3_000 } });
    expect(calls[0]).toEqual({ fn: 'spend', args: { p_amount: 1_000, p_reason: 'kopi' } });
    expect(calls[1]).toEqual({ fn: 'transfer', args: { p_to: 'u2', p_amount: 1_000 } });
  });

  it('galat server menjadi pesan Indonesia', async () => {
    const { sb } = fake({ spend: { error: { message: 'insufficient_funds' } } });
    expect(await new SupabaseApiClient(sb).spend(9_999_999, 'x')).toEqual({
      ok: false,
      error: 'Saldo tidak cukup',
    });
  });

  it('buyProperty dan rentProperty memetakan kartu properti', async () => {
    const { sb, calls } = fake({
      buy_property: { data: CARD },
      rent_property: { data: { ...CARD, ownerId: null } },
    });
    const c = new SupabaseApiClient(sb);
    expect(await c.buyProperty('b1')).toEqual({
      ok: true,
      value: { buildingId: 'b1', addr: 'Jl. Mawar 1', areaM2: 40, price: 80_000, ownerId: 'u1' },
    });
    const rent = await c.rentProperty('b1', 3);
    expect(rent.ok && rent.value.ownerId).toBe(null);
    expect(calls[1]?.args).toEqual({ p_building_id: 'b1', p_days: 3 });
  });

  it('bangunan yang sudah dimiliki ditolak dengan pesan jelas', async () => {
    const { sb } = fake({ buy_property: { error: { message: 'already_owned' } } });
    expect(await new SupabaseApiClient(sb).buyProperty('b1')).toEqual({
      ok: false,
      error: 'Bangunan sudah dimiliki pemain lain',
    });
  });

  it('refuel, workShift, pasar, dan vote', async () => {
    const { sb, calls } = fake({
      refuel: { data: { cash: 90, cost: 10 } },
      work_shift: { data: { cash: 500, earned: 200 } },
      get_market_prices: { data: [{ item: 'beras', price: 14_000 }] },
      vote: { data: null },
    });
    const c = new SupabaseApiClient(sb);
    expect(await c.refuel(1, 'solar')).toEqual({ ok: true, value: { cash: 90, cost: 10 } });
    expect(calls[0]?.args).toEqual({ p_liters: 1, p_fuel: 'solar' });
    expect(await c.workShift('kurir')).toEqual({ ok: true, value: { cash: 500, earned: 200 } });
    expect(await c.getMarketPrices()).toEqual({
      ok: true,
      value: [{ item: 'beras', price: 14_000 }],
    });
    expect(await c.vote('e1', 'k1')).toEqual({ ok: true, value: null });
  });

  it('respons berbentuk salah menjadi bad_response, bukan crash', async () => {
    const { sb } = fake({
      spend: { data: { cash: 'banyak' } },
      get_market_prices: { data: [{ item: 1 }] },
    });
    const c = new SupabaseApiClient(sb);
    expect(await c.spend(1, 'x')).toEqual({ ok: false, error: API_ERROR_MESSAGES.bad_response });
    expect(await c.getMarketPrices()).toEqual({
      ok: false,
      error: API_ERROR_MESSAGES.bad_response,
    });
  });

  it('lemparan jaringan menjadi galat network', async () => {
    const { sb } = fake({
      spend: () => {
        throw new Error('Failed to fetch');
      },
    });
    expect(await new SupabaseApiClient(sb).spend(1, 'x')).toEqual({
      ok: false,
      error: API_ERROR_MESSAGES.network,
    });
  });

  it('RPC tambahan: hadiah harian, kendaraan, listing, pasar', async () => {
    const { sb } = fake({
      claim_daily_reward: { data: { cash: 1, reward: 2, streak: 3 } },
      buy_vehicle: { data: { cash: 1, vehicleId: 'v1', specId: 'pickup' } },
      list_property: { data: CARD },
      place_order_market: { data: { cash: 1, qtyHeld: 2, price: 3, total: 4 } },
    });
    const c = new SupabaseApiClient(sb);
    expect((await c.claimDailyReward()).ok).toBe(true);
    expect((await c.buyVehicle('pickup')).ok).toBe(true);
    expect((await c.listProperty('b1', 'sale', 100)).ok).toBe(true);
    expect((await c.placeOrderMarket('beras', 'buy', 2)).ok).toBe(true);
  });
});

describe('createApiClient dan createApiModule', () => {
  it('tanpa klien Supabase memakai mock offline', () => {
    expect(createApiClient(null)).toBeInstanceOf(MockApiClient);
    expect(createApiClient(fake({}).sb)).toBeInstanceOf(SupabaseApiClient);
  });

  it('modul memasang klien asli ke ctx.api hanya bila ada klien Supabase', async () => {
    const mock = new MockApiClient();
    const ctx = { api: mock } as unknown as GameContext;
    await createApiModule().init(ctx);
    expect(ctx.api).toBe(mock);
    await createApiModule({ supabase: fake({}).sb }).init(ctx);
    expect(ctx.api).toBeInstanceOf(SupabaseApiClient);
  });

  it('modul punya id, status real, dan siklus hidup aman', () => {
    const m = createApiModule();
    expect(API_MODULE_KIND).toBe('real');
    expect(m.id).toBe('api');
    expect(() => m.update(0.016)).not.toThrow();
    expect(() => m.dispose()).not.toThrow();
  });
});
