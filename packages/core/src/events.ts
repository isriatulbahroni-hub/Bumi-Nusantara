import type { ChunkId, Vec3 } from './types';
import type { NetState, PoiInfo, VehicleHandle } from './services';

export interface InputVirtual {
  /** Kemudi -1 (kiri) .. 1 (kanan). */
  steer: number;
  /** Gas 0..1. */
  throttle: number;
  /** Rem 0..1. */
  brake: number;
  horn?: boolean;
  cameraToggle?: boolean;
}

export interface GameEvents {
  'chunk:loaded': { id: ChunkId };
  'chunk:unloaded': { id: ChunkId };
  'player:moved': { pos: Vec3; heading: number };
  'vehicle:entered': { handle: VehicleHandle };
  'vehicle:exited': { handle: VehicleHandle };
  'poi:interact': { poi: PoiInfo };
  'time:tick': { day: number; hour: number };
  'money:changed': { cash: number; delta: number };
  'input:virtual': InputVirtual;
  'ui:open': { panel: string };
  'ui:close': { panel: string };
  'net:remote-joined': { state: NetState };
  'net:remote-left': { playerId: string };
}
