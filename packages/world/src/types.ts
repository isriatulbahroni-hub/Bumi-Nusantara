export type RGB = readonly [number, number, number];

export interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
}

/** Jenis objek yang digambar dengan InstancedMesh. */
export type InstanceKind = 'tree' | 'palm' | 'bush' | 'lampPole' | 'lampHead';

export interface InstanceSet {
  kind: InstanceKind;
  /** 5 float per instance: x, y, z (lokal chunk, y relatif baseH), skala, rotasi Y. */
  data: Float32Array;
}

/** 0 = dekat (detail penuh), 1 = menengah, 2 = jauh. */
export type LodTier = 0 | 1 | 2;

export interface BuildOptions {
  /** Tinggi referensi (meter) yang dikurangkan dari semua ketinggian medan. */
  baseH: number;
  tier: LodTier;
  /** Lebar chunk dalam meter. */
  sizeM: number;
  /** Batas jumlah pohon per chunk untuk tier 0. */
  maxTrees: number;
}

export interface ChunkGeometry {
  terrain: MeshData;
  roads: MeshData;
  marks: MeshData;
  buildings: MeshData;
  pois: MeshData;
  instances: InstanceSet[];
  triangles: number;
}
