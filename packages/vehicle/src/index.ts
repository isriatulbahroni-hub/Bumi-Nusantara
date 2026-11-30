import type { GameContext, GameModule, ModuleKind } from '@bumi/core';

export * from './spec';
export * from './specs';
export * from './glb-map';
export * from './model';

/**
 * Status modul untuk layar muat. TETAP 'mock' sampai `VehicleService` asli (Rapier) ada dan teruji.
 * Ganti ke 'real' hanya setelah itu; jangan sebelum.
 */
export const VEHICLE_MODULE_KIND: ModuleKind = 'mock';

/** Stub kendaraan: belum melakukan apa pun dan memakai layanan mock dari `@bumi/core`. Pemilik: A4. */
export function createVehicleModule(): GameModule {
  return {
    id: 'vehicle',
    async init(_ctx: GameContext): Promise<void> {},
    update(_dt: number): void {},
    dispose(): void {},
  };
}
