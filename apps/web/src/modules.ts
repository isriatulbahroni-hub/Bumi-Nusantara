import type { ModuleDescriptor } from '@bumi/core';
import { API_MODULE_KIND, createApiModule } from '@bumi/api';
import { GAMEPLAY_MODULE_KIND, createGameplayModule } from '@bumi/gameplay';
import { MAP_MODULE_KIND, createMapModule } from '@bumi/map';
import { NET_MODULE_KIND, createNetModule } from '@bumi/net';
import { NPC_MODULE_KIND, createNpcModule } from '@bumi/npc';
import { UI_MODULE_KIND, createUiModule } from '@bumi/ui';
import { VEHICLE_MODULE_KIND, createVehicleModule } from '@bumi/vehicle';
import { WORLD_MODULE_KIND, createWorldModule } from '@bumi/world';

/**
 * Daftar modul yang dimuat composition root, dalam urutan init.
 * Untuk mengganti stub dengan modul asli: ubah KIND paket menjadi 'real' di paketnya sendiri;
 * daftar ini tidak perlu diubah.
 */
export const MODULES: readonly ModuleDescriptor[] = [
  { id: 'world', label: 'Dunia', kind: WORLD_MODULE_KIND, create: createWorldModule },
  { id: 'vehicle', label: 'Kendaraan', kind: VEHICLE_MODULE_KIND, create: createVehicleModule },
  { id: 'api', label: 'Server (API)', kind: API_MODULE_KIND, create: createApiModule },
  { id: 'gameplay', label: 'Gameplay', kind: GAMEPLAY_MODULE_KIND, create: createGameplayModule },
  { id: 'ui', label: 'Antarmuka', kind: UI_MODULE_KIND, create: createUiModule },
  { id: 'map', label: 'Peta', kind: MAP_MODULE_KIND, create: createMapModule },
  { id: 'net', label: 'Multiplayer', kind: NET_MODULE_KIND, create: createNetModule },
  { id: 'npc', label: 'Warga NPC', kind: NPC_MODULE_KIND, create: createNpcModule },
];
