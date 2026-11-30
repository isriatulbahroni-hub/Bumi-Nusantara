import type { IVehicleService, VehicleHandle, VehicleState } from '../services';
import type { Vec3 } from '../types';

const CAPACITY_L = 50;

/** Kendaraan kotak: hanya menyimpan status, tanpa fisika. */
export class MockVehicleService implements IVehicleService {
  private readonly vehicles = new Map<VehicleHandle, VehicleState>();
  private counter = 0;

  spawn(specId: string, at: Vec3, heading: number): VehicleHandle {
    const handle = `v_mock_${++this.counter}`;
    this.vehicles.set(handle, {
      handle,
      specId,
      pos: { ...at },
      heading,
      speed: 0,
      fuelLiters: CAPACITY_L / 2,
      fuelCapacityLiters: CAPACITY_L,
      occupied: false,
    });
    return handle;
  }

  enterDriverSeat(h: VehicleHandle): void {
    const v = this.vehicles.get(h);
    if (v) v.occupied = true;
  }

  exit(h: VehicleHandle): void {
    const v = this.vehicles.get(h);
    if (v) {
      v.occupied = false;
      v.speed = 0;
    }
  }

  refuel(h: VehicleHandle, liters: number): number {
    const v = this.vehicles.get(h);
    if (!v || liters <= 0) return 0;
    const added = Math.min(liters, v.fuelCapacityLiters - v.fuelLiters);
    v.fuelLiters += added;
    return added;
  }

  getState(h: VehicleHandle): VehicleState | null {
    const v = this.vehicles.get(h);
    return v ? { ...v, pos: { ...v.pos } } : null;
  }

  despawn(h: VehicleHandle): void {
    this.vehicles.delete(h);
  }
}
