import type { SurfaceType } from '@bumi/core';

export type VehicleKind = 'car' | 'motorbike';
export type ModelSource =
  | { type: 'glb'; url: string }
  | { type: 'procedural'; body: 'hatchback' | 'pickup' | 'motorbike'; color: string };

export interface SuspensionSpec {
  restLength: number;
  stiffness: number;
  compression: number;
  relaxation: number;
  maxTravel: number;
  frictionSlip: number;
}

export interface WheelSpec {
  /** Posisi pusat roda relatif pusat massa (meter; x kanan, y atas, z depan). */
  x: number;
  y: number;
  z: number;
  radius: number;
  steer: boolean;
  drive: boolean;
}

export interface VehicleSpec {
  id: string;
  /** Nama tampilan; merek dagang hanya boleh ada di sini. */
  displayName: string;
  kind: VehicleKind;
  model: ModelSource;
  massKg: number;
  /** Daya puncak (kW). */
  powerKw: number;
  maxSpeedKmh: number;
  fuelCapacityLiters: number;
  /** Konsumsi L/100 km pada 90 km/jam dengan gas sekitar 25 persen. */
  consumptionL100: number;
  /** Konsumsi diam (L/jam). */
  idleLph: number;
  /** Tinggi pusat massa dan dimensi collider sasis (setengah ukuran). */
  chassisHalf: { x: number; y: number; z: number };
  suspension: SuspensionSpec;
  wheels: WheelSpec[];
  /** Rasio gigi maju (otomatis); gigi akhir diurus di drivetrain. */
  gearRatios: number[];
  finalDrive: number;
  maxSteerRad: number;
  brakeForce: number;
}

export const TRACTION: Record<SurfaceType, number> = {
  asphalt: 1,
  concrete: 0.95,
  dirt: 0.6,
  grass: 0.5,
  sand: 0.4,
  water: 0.15,
};

export function validateSpec(spec: VehicleSpec): string[] {
  const errors: string[] = [];
  const pos = (n: number, label: string): void => {
    if (!Number.isFinite(n) || n <= 0) errors.push(`${spec.id}: ${label} harus > 0`);
  };
  pos(spec.massKg, 'massKg');
  pos(spec.powerKw, 'powerKw');
  pos(spec.maxSpeedKmh, 'maxSpeedKmh');
  pos(spec.fuelCapacityLiters, 'fuelCapacityLiters');
  pos(spec.consumptionL100, 'consumptionL100');
  if (spec.wheels.length < 2) errors.push(`${spec.id}: minimal 2 roda`);
  if (spec.gearRatios.length < 1) errors.push(`${spec.id}: gearRatios kosong`);
  if (!spec.wheels.some((w) => w.drive)) errors.push(`${spec.id}: tidak ada roda penggerak`);
  return errors;
}
