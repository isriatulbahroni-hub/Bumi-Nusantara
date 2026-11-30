import type { VehicleSpec, WheelSpec } from './spec';

function fourWheels(track: number, base: number, radius: number, y: number, frontDrive: boolean, rearDrive: boolean): WheelSpec[] {
  const hx = track / 2;
  const hz = base / 2;
  return [
    { x: -hx, y, z: hz, radius, steer: true, drive: frontDrive },
    { x: hx, y, z: hz, radius, steer: true, drive: frontDrive },
    { x: -hx, y, z: -hz, radius, steer: false, drive: rearDrive },
    { x: hx, y, z: -hz, radius, steer: false, drive: rearDrive },
  ];
}

/** Mobil premium. Chiron adalah merek dagang nyata: ganti displayName bila perlu. */
export const CHIRON: VehicleSpec = {
  id: 'premium-chiron',
  displayName: 'Bugatti Chiron',
  kind: 'car',
  model: { type: 'glb', url: '/models/mobil-bugatti-chiron.glb' },
  massKg: 1995,
  powerKw: 1103,
  maxSpeedKmh: 420,
  fuelCapacityLiters: 100,
  consumptionL100: 20,
  idleLph: 1.6,
  chassisHalf: { x: 1.0, y: 0.5, z: 2.2 },
  suspension: { restLength: 0.2, stiffness: 38, compression: 4.4, relaxation: 5.2, maxTravel: 0.18, frictionSlip: 3.4 },
  wheels: fourWheels(1.65, 2.71, 0.37, -0.1, true, true),
  gearRatios: [3.8, 2.6, 1.9, 1.45, 1.1, 0.88, 0.7],
  finalDrive: 3.2,
  maxSteerRad: 0.5,
  brakeForce: 90,
};

export const HATCHBACK: VehicleSpec = {
  id: 'umum-hatchback',
  displayName: 'Hatchback Kota',
  kind: 'car',
  model: { type: 'procedural', body: 'hatchback', color: '#c0392b' },
  massKg: 1050,
  powerKw: 66,
  maxSpeedKmh: 175,
  fuelCapacityLiters: 40,
  consumptionL100: 6.5,
  idleLph: 0.7,
  chassisHalf: { x: 0.85, y: 0.55, z: 1.9 },
  suspension: { restLength: 0.25, stiffness: 24, compression: 3.4, relaxation: 4.2, maxTravel: 0.25, frictionSlip: 2.6 },
  wheels: fourWheels(1.5, 2.5, 0.3, -0.15, true, false),
  gearRatios: [3.6, 2.1, 1.4, 1.0, 0.8],
  finalDrive: 3.9,
  maxSteerRad: 0.55,
  brakeForce: 55,
};

export const PICKUP: VehicleSpec = {
  id: 'umum-pickup',
  displayName: 'Pickup Bak Terbuka',
  kind: 'car',
  model: { type: 'procedural', body: 'pickup', color: '#2c3e50' },
  massKg: 1800,
  powerKw: 110,
  maxSpeedKmh: 165,
  fuelCapacityLiters: 70,
  consumptionL100: 10.5,
  idleLph: 1.0,
  chassisHalf: { x: 0.95, y: 0.7, z: 2.6 },
  suspension: { restLength: 0.35, stiffness: 28, compression: 3.6, relaxation: 4.4, maxTravel: 0.35, frictionSlip: 2.8 },
  wheels: fourWheels(1.65, 3.1, 0.36, -0.2, false, true),
  gearRatios: [4.2, 2.4, 1.5, 1.0, 0.78],
  finalDrive: 3.7,
  maxSteerRad: 0.5,
  brakeForce: 70,
};

export const MOTORBIKE: VehicleSpec = {
  id: 'umum-motor',
  displayName: 'Motor Bebek',
  kind: 'motorbike',
  model: { type: 'procedural', body: 'motorbike', color: '#e67e22' },
  massKg: 120,
  powerKw: 8,
  maxSpeedKmh: 105,
  fuelCapacityLiters: 4.2,
  consumptionL100: 1.9,
  idleLph: 0.15,
  chassisHalf: { x: 0.3, y: 0.5, z: 0.9 },
  suspension: { restLength: 0.18, stiffness: 18, compression: 2.6, relaxation: 3.2, maxTravel: 0.15, frictionSlip: 2.2 },
  // Pendekatan raycast: dua roda sejajar, kestabilan roll dijaga di physics (lihat docs).
  wheels: [
    { x: 0, y: -0.2, z: 0.6, radius: 0.28, steer: true, drive: false },
    { x: 0, y: -0.2, z: -0.6, radius: 0.28, steer: false, drive: true },
  ],
  gearRatios: [3.0, 1.9, 1.3, 1.0],
  finalDrive: 4.2,
  maxSteerRad: 0.45,
  brakeForce: 14,
};

export const ALL_SPECS: readonly VehicleSpec[] = [CHIRON, HATCHBACK, PICKUP, MOTORBIKE];

export function getSpec(id: string): VehicleSpec | undefined {
  return ALL_SPECS.find((s) => s.id === id);
}
