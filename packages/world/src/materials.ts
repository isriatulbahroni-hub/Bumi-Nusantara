import {
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RGBAFormat,
  RepeatWrapping,
  UnsignedByteType,
} from 'three';
import { mulberry32 } from './hash';

/** Tekstur detail abu-abu (derau) yang dikalikan dengan warna vertex medan. Prosedural, tanpa lisensi aset. */
export function makeDetailTexture(size = 128): DataTexture {
  const rnd = mulberry32(0x6d1f);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const v = 190 + Math.floor(rnd() * 65);
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Material bersama untuk semua chunk (warna datang dari vertex color hasil worker). */
export class WorldMaterials {
  readonly terrain: MeshStandardMaterial;
  readonly road: MeshStandardMaterial;
  readonly wall: MeshStandardMaterial;
  readonly roof: MeshStandardMaterial;
  readonly poi: MeshStandardMaterial;
  readonly lamp: MeshStandardMaterial;
  readonly veg: MeshStandardMaterial;
  private readonly detail: DataTexture | null;

  constructor(detail: DataTexture | null = null) {
    this.detail = detail;
    this.terrain = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      metalness: 0,
      map: detail,
    });
    this.road = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.wall = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02 });
    this.roof = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.02 });
    this.poi = new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 });
    this.lamp = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.6,
      emissive: 0xffd9a0,
      emissiveIntensity: 0,
    });
    this.veg = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0,
      side: DoubleSide,
    });
  }

  /** Lampu jalan menyala saat malam (0 = siang, 1 = malam penuh). */
  setNight(night: number): void {
    this.lamp.emissiveIntensity = night * 1.6;
  }

  /** Panggil setelah mengubah pengaturan bayangan renderer agar shader dikompilasi ulang. */
  refresh(): void {
    for (const m of this.all()) m.needsUpdate = true;
  }

  private all(): MeshStandardMaterial[] {
    return [this.terrain, this.road, this.wall, this.roof, this.poi, this.lamp, this.veg];
  }

  dispose(): void {
    for (const m of this.all()) m.dispose();
    this.detail?.dispose();
  }
}
