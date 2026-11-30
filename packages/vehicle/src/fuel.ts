import type { VehicleSpec } from './spec';

export type FuelStatus = 'ok' | 'low' | 'empty';

/** Ambang menipis: 15 persen kapasitas. */
export const LOW_FUEL_FRACTION = 0.15;

export class FuelTank {
  liters: number;
  private status: FuelStatus = 'ok';

  constructor(
    private readonly spec: Pick<
      VehicleSpec,
      'fuelCapacityLiters' | 'consumptionL100' | 'idleLph' | 'maxSpeedKmh'
    >,
    initialFraction = 1,
  ) {
    this.liters = Math.max(0, Math.min(1, initialFraction)) * spec.fuelCapacityLiters;
    this.status = this.computeStatus();
  }

  get capacity(): number {
    return this.spec.fuelCapacityLiters;
  }

  private computeStatus(): FuelStatus {
    if (this.liters <= 0) return 'empty';
    if (this.liters <= this.capacity * LOW_FUEL_FRACTION) return 'low';
    return 'ok';
  }

  /** Laju konsumsi (liter/detik). Naik dengan kecepatan dan gas. */
  rate(speedMs: number, throttle: number): number {
    const kmh = Math.abs(speedMs) * 3.6;
    const base = (this.spec.consumptionL100 / 100) * kmh; // L/jam pada beban sedang (90 km/jam)
    const m = this.spec.maxSpeedKmh;
    // Dinormalkan agar tepat 1 pada 90 km/jam (titik acuan spesifikasi).
    const aero = (1 + 2 * (kmh / m) ** 2) / (1 + 2 * (90 / m) ** 2);
    const load = 0.3 + 2.4 * Math.max(0, Math.min(1, throttle));
    const perHour = this.spec.idleLph + base * aero * load;
    return perHour / 3600;
  }

  /**
   * Kurangi bensin untuk dt detik. Mengembalikan perubahan status
   * (untuk dikirim sebagai event) atau null bila tidak berubah.
   */
  consume(dt: number, speedMs: number, throttle: number, engineOn = true): FuelStatus | null {
    if (engineOn && this.liters > 0) {
      this.liters = Math.max(0, this.liters - this.rate(speedMs, throttle) * dt);
    }
    const next = this.computeStatus();
    if (next === this.status) return null;
    const worsened = next === 'empty' || (next === 'low' && this.status === 'ok');
    this.status = next;
    return worsened ? next : null;
  }

  /** Tambah bensin; mengembalikan liter yang benar-benar masuk. */
  refuel(liters: number): number {
    if (!Number.isFinite(liters) || liters <= 0) return 0;
    const space = this.capacity - this.liters;
    const added = Math.min(space, liters);
    this.liters += added;
    this.status = this.computeStatus();
    return added;
  }

  get hasFuel(): boolean {
    return this.liters > 0;
  }
}
