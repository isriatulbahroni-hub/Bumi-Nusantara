import type { PoiKind, RoadClass } from './chunk-schema';
import type { BuildingId, ChunkId, LatLng, Mercator, SurfaceType, Vec3 } from './types';

// ---------- Dunia ----------

export interface GroundSample {
  height: number;
  surface: SurfaceType;
}

export interface RoadSegment {
  id: string;
  cls: RoadClass;
  lanes: number;
  toll: boolean;
  bridge: boolean;
  tunnel: boolean;
  /** Titik dalam koordinat dunia render (relatif origin saat ini). */
  pts: Vec3[];
}

export interface ChunkCollisionData {
  id: ChunkId;
  res: number;
  /** Tinggi medan (meter), res*res, baris dari selatan. */
  heights: Float32Array;
  /** Posisi dunia sudut barat daya chunk. */
  originWorld: Vec3;
  sizeM: number;
}

export interface BuildingInfo {
  id: BuildingId;
  addr: string;
  use: string;
  height: number;
  /** Luas footprint dalam meter persegi. */
  areaM2: number;
}

export interface PoiInfo {
  id: string;
  kind: PoiKind;
  name: string;
  /** Posisi dunia render. */
  pos: Vec3;
}

export interface IWorldService {
  /** Origin floating saat ini (Mercator). */
  readonly origin: Mercator;
  /** Pindahkan titik fokus streaming (posisi dunia). */
  setFocus(pos: Vec3): void;
  sampleGround(x: number, z: number): GroundSample | null;
  getChunkCollisionData(id: ChunkId): ChunkCollisionData | null;
  getRoadSegments(id: ChunkId): RoadSegment[];
  buildingAt(x: number, z: number): BuildingInfo | null;
  poisNear(x: number, z: number, radius: number): PoiInfo[];
  isChunkLoaded(id: ChunkId): boolean;
}

// ---------- Kendaraan ----------

export type VehicleHandle = string;

export interface VehicleState {
  handle: VehicleHandle;
  specId: string;
  pos: Vec3;
  /** Arah hadap dalam radian (0 = utara, searah jarum jam). */
  heading: number;
  /** Kecepatan m/s. */
  speed: number;
  fuelLiters: number;
  fuelCapacityLiters: number;
  occupied: boolean;
}

export interface IVehicleService {
  spawn(specId: string, at: Vec3, heading: number): VehicleHandle;
  enterDriverSeat(h: VehicleHandle): void;
  exit(h: VehicleHandle): void;
  /** Tambah bensin; mengembalikan liter yang benar-benar masuk (dibatasi kapasitas). */
  refuel(h: VehicleHandle, liters: number): number;
  getState(h: VehicleHandle): VehicleState | null;
  despawn(h: VehicleHandle): void;
}

// ---------- Gameplay ----------

export interface PlayerProfile {
  id: string;
  name: string;
  cash: number;
}

export interface GameClock {
  /** Hari game ke-n sejak mulai (0-based). */
  day: number;
  /** Jam game 0..24. */
  hour: number;
}

export interface IGameplayService {
  getClock(): GameClock;
  getPlayer(): PlayerProfile;
  /** Jalankan aksi untuk sebuah POI (isi bensin, belanja, kerja, dll.). */
  interact(poi: PoiInfo): Promise<void>;
}

// ---------- Multiplayer ----------

export interface NetState {
  playerId: string;
  pos: Vec3;
  heading: number;
  speed: number;
  /** Waktu klien (ms epoch). */
  t: number;
}

export interface ChatMessage {
  from: string;
  text: string;
  t: number;
}

export interface INetService {
  connect(): Promise<void>;
  joinArea(areaId: string): Promise<void>;
  sendState(state: NetState): void;
  /** Berlangganan state pemain lain; mengembalikan fungsi berhenti. */
  onRemote(cb: (state: NetState) => void): () => void;
  chat: {
    send(text: string): void;
    on(cb: (msg: ChatMessage) => void): () => void;
  };
}

// ---------- NPC ----------

export interface NpcChatRequest {
  npcId: string;
  message: string;
  context?: Record<string, unknown>;
}
export interface NpcChatResponse {
  reply: string;
  emotion: 'netral' | 'senang' | 'sedih' | 'marah' | 'kaget';
}
export interface INpcService {
  /** Dialog dijalankan di server; klien tidak memegang kunci API. */
  chat(req: NpcChatRequest): Promise<NpcChatResponse>;
}

// ---------- Geo ----------

export interface GeoResult {
  id: string;
  label: string;
  latLng: LatLng;
  buildingId?: BuildingId;
}
export interface IGeoService {
  search(query: string, limit: number): Promise<GeoResult[]>;
  reverse(latLng: LatLng): Promise<GeoResult | null>;
}

// ---------- API server ----------

export type ApiResult<T> = { ok: true; value: T } | { ok: false; error: string };

export interface PropertyCard {
  buildingId: BuildingId;
  addr: string;
  areaM2: number;
  price: number;
  ownerId: string | null;
}
export interface MarketPrice {
  item: string;
  price: number;
}
export interface IApiClient {
  signIn(email: string, password: string): Promise<ApiResult<PlayerProfile>>;
  signOut(): Promise<void>;
  getProfile(): Promise<ApiResult<PlayerProfile>>;
  spend(amount: number, reason: string): Promise<ApiResult<{ cash: number }>>;
  transfer(toPlayerId: string, amount: number): Promise<ApiResult<{ cash: number }>>;
  buyProperty(buildingId: BuildingId): Promise<ApiResult<PropertyCard>>;
  rentProperty(buildingId: BuildingId, days: number): Promise<ApiResult<PropertyCard>>;
  refuel(liters: number, fuelType: 'reguler' | 'premium' | 'solar'): Promise<ApiResult<{ cash: number; cost: number }>>;
  workShift(jobId: string): Promise<ApiResult<{ cash: number; earned: number }>>;
  getMarketPrices(): Promise<ApiResult<MarketPrice[]>>;
  vote(electionId: string, candidateId: string): Promise<ApiResult<null>>;
}
