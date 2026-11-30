import type { GeoResult, IGeoService } from '../services';
import type { LatLng } from '../types';

export const MOCK_ADDRESSES: readonly GeoResult[] = [
  { id: 'g1', label: 'Jl. Contoh No. 1, Cibubur, Jakarta Timur', latLng: { lat: -6.3715, lng: 106.8995 }, buildingId: 'b_mock_1' },
  { id: 'g2', label: 'Pasar Contoh, Depok', latLng: { lat: -6.4025, lng: 106.8186 } },
  { id: 'g3', label: 'SPBU Contoh, Gerbang Tol Cibubur', latLng: { lat: -6.3698, lng: 106.9021 } },
  { id: 'g4', label: 'Jl. Raya Contoh Km 30, Depok', latLng: { lat: -6.3902, lng: 106.8461 } },
  { id: 'g5', label: 'Desa Sawah Contoh, Bogor', latLng: { lat: -6.62, lng: 106.93 } },
];

const distance = (a: LatLng, b: LatLng): number => Math.hypot(a.lat - b.lat, a.lng - b.lng);

export class MockGeoService implements IGeoService {
  async search(query: string, limit: number): Promise<GeoResult[]> {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return MOCK_ADDRESSES.filter((a) => a.label.toLowerCase().includes(q)).slice(0, Math.max(0, limit));
  }

  async reverse(latLng: LatLng): Promise<GeoResult | null> {
    let best: GeoResult | null = null;
    for (const a of MOCK_ADDRESSES) {
      if (!best || distance(a.latLng, latLng) < distance(best.latLng, latLng)) best = a;
    }
    return best;
  }
}
