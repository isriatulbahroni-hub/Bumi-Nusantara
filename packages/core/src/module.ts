import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { QualityPreset } from './types';
import type { EventBus } from './event-bus';
import type { GameEvents } from './events';
import type {
  IApiClient,
  IGameplayService,
  IGeoService,
  INetService,
  INpcService,
  IVehicleService,
  IWorldService,
} from './services';

export interface GameConfig {
  quality: QualityPreset;
  language: 'id' | 'en';
  env: 'development' | 'production' | 'test';
  /** Basis URL chunk statis, mis. `/chunks` atau URL CDN. */
  chunkBaseUrl: string;
}

export interface GameContext {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  bus: EventBus<GameEvents>;
  config: GameConfig;
  world: IWorldService;
  vehicle: IVehicleService;
  game: IGameplayService;
  net: INetService;
  npc: INpcService;
  geo: IGeoService;
  api: IApiClient;
}

export interface GameModule {
  id: string;
  init(ctx: GameContext): Promise<void>;
  /** dt dalam detik. */
  update(dt: number): void;
  dispose(): void;
}

/** Status satu modul untuk layar muat. */
export type ModuleKind = 'mock' | 'real';
export interface ModuleDescriptor {
  id: string;
  /** Nama tampilan (Indonesia). */
  label: string;
  kind: ModuleKind;
  create(): GameModule;
}
