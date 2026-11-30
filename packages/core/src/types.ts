export interface LatLng {
  lat: number;
  lng: number;
}

/** Koordinat EPSG:3857 (Web Mercator) dalam meter. */
export interface Mercator {
  x: number;
  y: number;
}

/** Posisi di dunia render Three.js: X timur, Y atas, Z selatan. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ChunkId {
  z: 15;
  x: number;
  y: number;
}

export type BuildingId = string;

export type SurfaceType = 'asphalt' | 'concrete' | 'dirt' | 'grass' | 'sand' | 'water';

export type QualityPreset = 'low' | 'medium' | 'high';
