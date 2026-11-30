import type {
  ApiResult,
  IApiClient,
  MarketPrice,
  PlayerProfile,
  PropertyCard,
} from '../services';
import type { BuildingId } from '../types';

const FUEL_PRICE: Record<'reguler' | 'premium' | 'solar', number> = {
  reguler: 10_000,
  premium: 12_500,
  solar: 6_800,
};

const ok = <T>(value: T): ApiResult<T> => ({ ok: true, value });
const fail = <T>(error: string): ApiResult<T> => ({ ok: false, error });

/** API dalam memori: meniru aturan server (saldo tidak boleh negatif, satu bangunan satu pemilik). */
export class MockApiClient implements IApiClient {
  private profile: PlayerProfile = { id: 'u_mock', name: 'Pemain Contoh', cash: 1_000_000 };
  private readonly owners = new Map<BuildingId, string>();

  async signIn(_email: string, _password: string): Promise<ApiResult<PlayerProfile>> {
    return ok({ ...this.profile });
  }

  async signOut(): Promise<void> {}

  async getProfile(): Promise<ApiResult<PlayerProfile>> {
    return ok({ ...this.profile });
  }

  async spend(amount: number, _reason: string): Promise<ApiResult<{ cash: number }>> {
    if (!(amount > 0)) return fail('Jumlah harus lebih dari nol');
    if (amount > this.profile.cash) return fail('Saldo tidak cukup');
    this.profile.cash -= amount;
    return ok({ cash: this.profile.cash });
  }

  async transfer(_toPlayerId: string, amount: number): Promise<ApiResult<{ cash: number }>> {
    return this.spend(amount, 'transfer');
  }

  private card(buildingId: BuildingId): PropertyCard {
    return {
      buildingId,
      addr: 'Jl. Contoh No. 1',
      areaM2: 64,
      price: 250_000,
      ownerId: this.owners.get(buildingId) ?? null,
    };
  }

  async buyProperty(buildingId: BuildingId): Promise<ApiResult<PropertyCard>> {
    if (this.owners.has(buildingId)) return fail('Bangunan sudah dimiliki');
    const card = this.card(buildingId);
    const paid = await this.spend(card.price, 'beli properti');
    if (!paid.ok) return fail(paid.error);
    this.owners.set(buildingId, this.profile.id);
    return ok(this.card(buildingId));
  }

  async rentProperty(buildingId: BuildingId, days: number): Promise<ApiResult<PropertyCard>> {
    if (!(days >= 1)) return fail('Lama sewa minimal 1 hari');
    const paid = await this.spend(10_000 * days, 'sewa properti');
    return paid.ok ? ok(this.card(buildingId)) : fail(paid.error);
  }

  async refuel(
    liters: number,
    fuelType: 'reguler' | 'premium' | 'solar',
  ): Promise<ApiResult<{ cash: number; cost: number }>> {
    const cost = Math.round(liters * FUEL_PRICE[fuelType]);
    const paid = await this.spend(cost, 'isi bensin');
    return paid.ok ? ok({ cash: paid.value.cash, cost }) : fail(paid.error);
  }

  async workShift(_jobId: string): Promise<ApiResult<{ cash: number; earned: number }>> {
    const earned = 150_000;
    this.profile.cash += earned;
    return ok({ cash: this.profile.cash, earned });
  }

  async getMarketPrices(): Promise<ApiResult<MarketPrice[]>> {
    return ok([
      { item: 'beras', price: 14_000 },
      { item: 'minyak goreng', price: 18_000 },
    ]);
  }

  async vote(_electionId: string, _candidateId: string): Promise<ApiResult<null>> {
    return ok(null);
  }
}
