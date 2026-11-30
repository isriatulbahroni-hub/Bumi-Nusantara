import { latLngToMercator } from '../coords';
import type {
  BuildingInfo,
  ChunkCollisionData,
  GroundSample,
  IWorldService,
  PoiInfo,
  RoadSegment,
} from '../services';
import type { ChunkId, Mercator, Vec3 } from '../types';

const ROAD_HALF_WIDTH_M = 5;

/** Dunia datar: tinggi 0, satu jalan lurus aspal sepanjang sumbu X, dua POI, satu rumah. */
export class MockWorldService implements IWorldService {
  origin: Mercator = latLngToMercator({ lat: -6.3715, lng: 106.8995 });
  focus: Vec3 = { x: 0, y: 0, z: 0 };

  private readonly pois: PoiInfo[] = [
    { id: 'p_mock_spbu', kind: 'spbu', name: 'SPBU Contoh', pos: { x: 60, y: 0, z: 14 } },
    { id: 'p_mock_toko', kind: 'toko', name: 'Toko Contoh', pos: { x: -40, y: 0, z: -14 } },
  ];

  private readonly house: BuildingInfo = {
    id: 'b_mock_1',
    addr: 'Jl. Contoh No. 1',
    use: 'house',
    height: 6,
    areaM2: 64,
  };

  setFocus(pos: Vec3): void {
    this.focus = { ...pos };
  }

  sampleGround(_x: number, z: number): GroundSample {
    return { height: 0, surface: Math.abs(z) <= ROAD_HALF_WIDTH_M ? 'asphalt' : 'grass' };
  }

  getChunkCollisionData(id: ChunkId): ChunkCollisionData {
    return {
      id,
      res: 2,
      heights: new Float32Array(4),
      originWorld: { x: -500, y: 0, z: 500 },
      sizeM: 1000,
    };
  }

  getRoadSegments(): RoadSegment[] {
    return [
      {
        id: 'r_mock_1',
        cls: 'primary',
        lanes: 2,
        toll: false,
        bridge: false,
        tunnel: false,
        pts: [
          { x: -500, y: 0, z: 0 },
          { x: 500, y: 0, z: 0 },
        ],
      },
    ];
  }

  /** Rumah contoh menempati x 20..28, z 12..20 (8 m x 8 m = 64 m2). */
  buildingAt(x: number, z: number): BuildingInfo | null {
    return x >= 20 && x <= 28 && z >= 12 && z <= 20 ? { ...this.house } : null;
  }

  poisNear(x: number, z: number, radius: number): PoiInfo[] {
    return this.pois.filter((p) => Math.hypot(p.pos.x - x, p.pos.z - z) <= radius);
  }

  isChunkLoaded(): boolean {
    return true;
  }
}
