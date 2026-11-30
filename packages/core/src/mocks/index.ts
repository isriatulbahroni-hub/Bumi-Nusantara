import { MockApiClient } from './api';
import { MockGameplayService } from './gameplay';
import { MockGeoService } from './geo';
import { MockNetService } from './net';
import { MockNpcService } from './npc';
import { MockVehicleService } from './vehicle';
import { MockWorldService } from './world';

export { MockApiClient, MockGameplayService, MockGeoService, MockNetService, MockNpcService };
export { MockVehicleService, MockWorldService };
export { MOCK_ADDRESSES } from './geo';

export interface MockServices {
  world: MockWorldService;
  vehicle: MockVehicleService;
  game: MockGameplayService;
  net: MockNetService;
  npc: MockNpcService;
  geo: MockGeoService;
  api: MockApiClient;
}

/** Satu set layanan palsu lengkap, siap dipasang ke `GameContext`. */
export function createMockServices(): MockServices {
  return {
    world: new MockWorldService(),
    vehicle: new MockVehicleService(),
    game: new MockGameplayService(),
    net: new MockNetService(),
    npc: new MockNpcService(),
    geo: new MockGeoService(),
    api: new MockApiClient(),
  };
}
