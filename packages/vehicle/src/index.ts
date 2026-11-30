import type { GameModule, ModuleKind } from '@bumi/core';
import { VehicleRuntime } from './service';
import type { VehicleModuleOptions } from './service';

export * from './spec';
export * from './specs';
export * from './glb-map';
export * from './model';
export * from './procedural';
export * from './entity';
export * from './physics';
export { VehicleRuntime } from './service';
export type { VehicleModuleOptions } from './service';

/** Status modul untuk layar muat: kendaraan nyata (fisika Rapier, GLB, bensin, kamera, kontrol, audio). */
export const VEHICLE_MODULE_KIND: ModuleKind = 'real';

/**
 * Modul kendaraan asli. Saat init, menggantikan `ctx.vehicle` dengan layanan nyata.
 * Bawaan memunculkan satu Chiron yang langsung dikemudikan; gameplay (A6) dapat memakai `{ autoSpawn: false }`.
 */
export function createVehicleModule(opts: VehicleModuleOptions = {}): GameModule {
  return new VehicleRuntime(opts);
}
