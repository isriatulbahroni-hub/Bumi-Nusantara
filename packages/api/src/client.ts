import type {
  ApiResult,
  BuildingId,
  IApiClient,
  MarketPrice,
  PlayerProfile,
  PropertyCard,
} from '@bumi/core';
import {
  apiFailure,
  parseApiError,
  parseAuthError,
  type ApiFailure,
  type RawError,
} from './errors';

/** Bagian minimal dari `SupabaseClient` (supabase-js) yang dipakai klien; memudahkan uji dengan klien palsu. */
export interface SupabaseLike {
  rpc(
    fn: string,
    args?: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: RawError | null }>;
  auth: {
    signInWithPassword(c: {
      email: string;
      password: string;
    }): PromiseLike<{ data: { session: unknown }; error: RawError | null }>;
    signOut(): PromiseLike<{ error: RawError | null }>;
    getSession(): PromiseLike<{ data: { session: unknown }; error: RawError | null }>;
  };
}

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const ok = <T>(value: T): ApiResult<T> => ({ ok: true, value });
const fail = <T>(f: ApiFailure): ApiResult<T> => ({ ok: false, error: f.message });
const bad = <T>(): ApiResult<T> => fail(apiFailure('bad_response'));

function toProfile(d: unknown): PlayerProfile | null {
  if (!isRec(d) || typeof d.id !== 'string' || typeof d.name !== 'string' || !isNum(d.cash))
    return null;
  return { id: d.id, name: d.name, cash: d.cash };
}

function toCard(d: unknown): PropertyCard | null {
  if (
    !isRec(d) ||
    typeof d.buildingId !== 'string' ||
    typeof d.addr !== 'string' ||
    !isNum(d.areaM2) ||
    !isNum(d.price)
  ) {
    return null;
  }
  return {
    buildingId: d.buildingId,
    addr: d.addr,
    areaM2: d.areaM2,
    price: d.price,
    ownerId: typeof d.ownerId === 'string' ? d.ownerId : null,
  };
}

/**
 * Klien `IApiClient` di atas Supabase. Semua aturan (saldo, kepemilikan, laju) ditegakkan server;
 * klien hanya memanggil RPC, memeriksa bentuk respons, dan menerjemahkan galat ke pesan Indonesia.
 * Sesi (simpan dan segarkan token) diurus supabase-js: buat klien dengan `persistSession` dan
 * `autoRefreshToken` aktif (bawaan), lalu panggil `restoreSession()` saat aplikasi dibuka.
 */
export class SupabaseApiClient implements IApiClient {
  constructor(private readonly sb: SupabaseLike) {}

  private async rpc<T>(
    fn: string,
    args: Rec | undefined,
    map: (data: unknown) => T | null,
  ): Promise<ApiResult<T>> {
    try {
      const { data, error } = await this.sb.rpc(fn, args);
      if (error) return fail(parseApiError(error));
      const value = map(data);
      return value === null ? bad<T>() : ok(value);
    } catch (e) {
      return fail(parseApiError({ message: e instanceof Error ? e.message : 'network' }));
    }
  }

  async signIn(email: string, password: string): Promise<ApiResult<PlayerProfile>> {
    try {
      const { error } = await this.sb.auth.signInWithPassword({ email, password });
      if (error) return fail(parseAuthError(error));
    } catch (e) {
      return fail(parseApiError({ message: e instanceof Error ? e.message : 'network' }));
    }
    return this.getProfile();
  }

  async signOut(): Promise<void> {
    try {
      await this.sb.auth.signOut();
    } catch {
      // keluar tetap dianggap berhasil di sisi klien
    }
  }

  /** Pulihkan sesi tersimpan. Mengembalikan profil bila masih masuk; galat `not_authenticated` bila tidak. */
  async restoreSession(): Promise<ApiResult<PlayerProfile>> {
    try {
      const { data, error } = await this.sb.auth.getSession();
      if (error) return fail(parseAuthError(error));
      if (!data.session) return fail(apiFailure('not_authenticated'));
    } catch (e) {
      return fail(parseApiError({ message: e instanceof Error ? e.message : 'network' }));
    }
    return this.getProfile();
  }

  getProfile(): Promise<ApiResult<PlayerProfile>> {
    return this.rpc('get_profile', undefined, toProfile);
  }

  spend(amount: number, reason: string): Promise<ApiResult<{ cash: number }>> {
    return this.rpc('spend', { p_amount: amount, p_reason: reason }, (d) =>
      isRec(d) && isNum(d.cash) ? { cash: d.cash } : null,
    );
  }

  transfer(toPlayerId: string, amount: number): Promise<ApiResult<{ cash: number }>> {
    return this.rpc('transfer', { p_to: toPlayerId, p_amount: amount }, (d) =>
      isRec(d) && isNum(d.cash) ? { cash: d.cash } : null,
    );
  }

  buyProperty(buildingId: BuildingId): Promise<ApiResult<PropertyCard>> {
    return this.rpc('buy_property', { p_building_id: buildingId }, toCard);
  }

  rentProperty(buildingId: BuildingId, days: number): Promise<ApiResult<PropertyCard>> {
    return this.rpc('rent_property', { p_building_id: buildingId, p_days: days }, toCard);
  }

  refuel(
    liters: number,
    fuelType: 'reguler' | 'premium' | 'solar',
  ): Promise<ApiResult<{ cash: number; cost: number }>> {
    return this.rpc('refuel', { p_liters: liters, p_fuel: fuelType }, (d) =>
      isRec(d) && isNum(d.cash) && isNum(d.cost) ? { cash: d.cash, cost: d.cost } : null,
    );
  }

  workShift(jobId: string): Promise<ApiResult<{ cash: number; earned: number }>> {
    return this.rpc('work_shift', { p_job_id: jobId }, (d) =>
      isRec(d) && isNum(d.cash) && isNum(d.earned) ? { cash: d.cash, earned: d.earned } : null,
    );
  }

  getMarketPrices(): Promise<ApiResult<MarketPrice[]>> {
    return this.rpc('get_market_prices', undefined, (d) => {
      if (!Array.isArray(d)) return null;
      const out: MarketPrice[] = [];
      for (const r of d) {
        if (!isRec(r) || typeof r.item !== 'string' || !isNum(r.price)) return null;
        out.push({ item: r.item, price: r.price });
      }
      return out;
    });
  }

  vote(electionId: string, candidateId: string): Promise<ApiResult<null>> {
    return this.rpc(
      'vote',
      { p_election_id: electionId, p_candidate_id: candidateId },
      () => true,
    ).then((r) => (r.ok ? ok(null) : r));
  }

  // ---- RPC di luar IApiClient (diusulkan lewat CC-5) ----

  claimDailyReward(): Promise<ApiResult<{ cash: number; reward: number; streak: number }>> {
    return this.rpc('claim_daily_reward', undefined, (d) =>
      isRec(d) && isNum(d.cash) && isNum(d.reward) && isNum(d.streak)
        ? { cash: d.cash, reward: d.reward, streak: d.streak }
        : null,
    );
  }

  buyVehicle(
    specId: string,
  ): Promise<ApiResult<{ cash: number; vehicleId: string; specId: string }>> {
    return this.rpc('buy_vehicle', { p_spec_id: specId }, (d) =>
      isRec(d) && isNum(d.cash) && typeof d.vehicleId === 'string' && typeof d.specId === 'string'
        ? { cash: d.cash, vehicleId: d.vehicleId, specId: d.specId }
        : null,
    );
  }

  listProperty(
    buildingId: BuildingId,
    kind: 'sale' | 'rent',
    price: number,
  ): Promise<ApiResult<PropertyCard>> {
    return this.rpc(
      'list_property',
      { p_building_id: buildingId, p_kind: kind, p_price: price },
      toCard,
    );
  }

  placeOrderMarket(
    item: string,
    side: 'buy' | 'sell',
    qty: number,
  ): Promise<ApiResult<{ cash: number; qtyHeld: number; price: number; total: number }>> {
    return this.rpc('place_order_market', { p_item: item, p_side: side, p_qty: qty }, (d) =>
      isRec(d) && isNum(d.cash) && isNum(d.qtyHeld) && isNum(d.price) && isNum(d.total)
        ? { cash: d.cash, qtyHeld: d.qtyHeld, price: d.price, total: d.total }
        : null,
    );
  }
}
