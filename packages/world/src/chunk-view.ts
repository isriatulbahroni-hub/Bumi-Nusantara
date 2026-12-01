import {
  BufferAttribute,
  BufferGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type Material,
} from 'three';
import type { ChunkId, Vec3 } from '@bumi/core';
import type { BuiltChunk } from './build-chunk';
import { vegBandBudget, vegBandMaxSpecies, visibleParts, type LodConfig, type VegBand } from './lod';
import type { WorldMaterials } from './materials';
import type { MeshData } from './mesh';
import { planVegetation } from './render-plan';
import { INSTANCE_STRIDE, SPECIES, type Species } from './vegetation';
import { buildSpeciesBillboard, buildSpeciesNear } from './vegetation-protos';

export function geometryFrom(m: MeshData): BufferGeometry | null {
  if (m.indices.length === 0) return null;
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.positions, 3));
  g.setAttribute('normal', new BufferAttribute(m.normals, 3));
  g.setAttribute('color', new BufferAttribute(m.colors, 3));
  g.setAttribute('uv', new BufferAttribute(m.uvs, 2));
  g.setIndex(new BufferAttribute(m.indices, 1));
  g.computeBoundingSphere();
  return g;
}

export interface VegProto {
  near: BufferGeometry;
  billboard: BufferGeometry;
  nearTris: number;
  billboardTris: number;
}
export type VegProtos = Record<Species, VegProto>;

/** Geometri model pohon bersama (dibangun sekali, dipakai semua chunk lewat InstancedMesh). */
export function buildVegProtos(): VegProtos {
  const out = {} as VegProtos;
  for (const sp of SPECIES) {
    const near = buildSpeciesNear(sp);
    const bb = buildSpeciesBillboard(sp);
    out[sp] = {
      near: geometryFrom(near) ?? new BufferGeometry(),
      billboard: geometryFrom(bb) ?? new BufferGeometry(),
      nearTris: near.indices.length / 3,
      billboardTris: bb.indices.length / 3,
    };
  }
  return out;
}

export function disposeVegProtos(p: VegProtos): void {
  for (const sp of SPECIES) {
    p[sp].near.dispose();
    p[sp].billboard.dispose();
  }
}

const AXIS_Y = new Vector3(0, 1, 0);
const qTmp = new Quaternion();
const pTmp = new Vector3();
const sTmp = new Vector3();
const mTmp = new Matrix4();

const VEG_BANDS: readonly VegBand[] = ['near', 'mid', 'far'];

/** Hitungan objek yang benar-benar terlihat di grup chunk (dipakai uji anggaran sebagai pembanding rencana). */
export interface ChunkRenderStats {
  drawCalls: number;
  triangles: number;
  /** Mesh terlihat yang membuang bayangan: biaya tambahan lintasan bayangan. */
  shadowDrawCalls: number;
  shadowTriangles: number;
}

/**
 * Satu chunk di scene three. Menyimpan mesh hasil worker dan mengatur visibilitas menurut
 * jarak ke fokus (LOD medan, jarak gambar bangunan/POI/lampu, vegetasi dekat/tengah/jauh).
 */
export class ChunkView {
  readonly group = new Group();
  private readonly terrain: (Mesh | null)[];
  private readonly roads: Mesh | null;
  private readonly lamps: Mesh | null;
  private readonly walls: Mesh | null;
  private readonly roofs: Mesh | null;
  private readonly pois: Mesh | null;
  private readonly owned: BufferGeometry[] = [];
  private readonly vegMeshes = new Map<VegBand, InstancedMesh[]>();
  private currentVeg: VegBand | null = null;

  constructor(
    readonly id: ChunkId,
    private readonly built: BuiltChunk,
    private readonly mats: WorldMaterials,
    private readonly protos: VegProtos,
    private lod: LodConfig,
    initialDistance: number,
  ) {
    this.group.name = `chunk ${id.x}/${id.y}`;
    this.terrain = built.terrain.map((m) => this.mk(m, mats.terrain, false, true));
    this.roads = this.mk(built.roads, mats.road, false, true);
    this.lamps = this.mk(built.lamps, mats.lamp, false, false);
    this.walls = this.mk(built.buildingWalls, mats.wall, lod.shadows, lod.shadows);
    this.roofs = this.mk(built.buildingRoofs, mats.roof, lod.shadows, lod.shadows);
    this.pois = this.mk(built.pois, mats.poi, false, false);
    this.setDistance(initialDistance);
  }

  /** Letakkan grup di sudut barat daya chunk (posisi dunia). */
  place(sw: Vec3): void {
    this.group.position.set(sw.x, 0, sw.z);
  }

  private mk(m: MeshData, mat: Material, cast: boolean, receive: boolean): Mesh | null {
    const g = geometryFrom(m);
    if (!g) return null;
    this.owned.push(g);
    const mesh = new Mesh(g, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.visible = false;
    this.group.add(mesh);
    return mesh;
  }

  /** Jarak fokus ke pusat chunk dalam satuan chunk. */
  setDistance(d: number): void {
    const parts = visibleParts(d, this.lod);
    this.terrain.forEach((m, i) => {
      if (m) m.visible = i === parts.terrain;
    });
    const show = (m: Mesh | null, on: boolean): void => {
      if (m) m.visible = on;
    };
    show(this.roads, parts.roads);
    show(this.lamps, parts.lamps);
    show(this.walls, parts.buildings);
    show(this.roofs, parts.buildings);
    show(this.pois, parts.pois);
    this.showVegetation(parts.vegetation);
  }

  /**
   * Terapkan preset kualitas baru tanpa membangun ulang geometri: mesh medan, jalan, bangunan, dan POI
   * dipertahankan (hasil worker tidak bergantung pada preset). Yang berubah hanya jarak LOD (lewat
   * setDistance), bendera bayangan, dan pita vegetasi yang anggaran segitiga atau batas jenisnya berbeda.
   * Mengembalikan jumlah pita vegetasi yang dibuang agar dibangun ulang secara lazy.
   */
  applyLod(next: LodConfig, distance: number): { vegetationBandsRebuilt: number } {
    const prev = this.lod;
    this.lod = next;
    if (prev.shadows !== next.shadows) {
      for (const m of [this.walls, this.roofs]) {
        if (!m) continue;
        m.castShadow = next.shadows;
        m.receiveShadow = next.shadows;
      }
    }
    let rebuilt = 0;
    for (const band of VEG_BANDS) {
      const meshes = this.vegMeshes.get(band);
      if (!meshes) continue;
      if (
        vegBandBudget(band, prev) === vegBandBudget(band, next) &&
        vegBandMaxSpecies(band, prev) === vegBandMaxSpecies(band, next)
      )
        continue;
      for (const m of meshes) {
        this.group.remove(m);
        m.dispose();
      }
      this.vegMeshes.delete(band);
      if (this.currentVeg === band) this.currentVeg = null;
      rebuilt++;
    }
    this.setDistance(distance);
    return { vegetationBandsRebuilt: rebuilt };
  }

  /** Jumlah draw call dan segitiga yang saat ini terlihat di grup ini. */
  renderStats(): ChunkRenderStats {
    const s: ChunkRenderStats = { drawCalls: 0, triangles: 0, shadowDrawCalls: 0, shadowTriangles: 0 };
    for (const child of this.group.children) {
      if (!(child instanceof Mesh) || !child.visible) continue;
      const perInstance = (child.geometry.index?.count ?? 0) / 3;
      const t = perInstance * (child instanceof InstancedMesh ? child.count : 1);
      s.drawCalls++;
      s.triangles += t;
      if (child.castShadow) {
        s.shadowDrawCalls++;
        s.shadowTriangles += t;
      }
    }
    return s;
  }

  private showVegetation(band: VegBand): void {
    if (this.currentVeg === band) return;
    if (this.currentVeg) for (const m of this.vegMeshes.get(this.currentVeg) ?? []) m.visible = false;
    let meshes = this.vegMeshes.get(band);
    if (!meshes) {
      meshes = this.createVegetation(band);
      this.vegMeshes.set(band, meshes);
    }
    for (const m of meshes) m.visible = true;
    this.currentVeg = band;
  }

  private createVegetation(band: VegBand): InstancedMesh[] {
    const full = band === 'near';
    const out: InstancedMesh[] = [];
    for (const p of planVegetation(this.built.vegetation, this.protos, band, this.lod)) {
      const arr = this.built.vegetation[p.species];
      if (!arr) continue;
      const geo = full ? this.protos[p.species].near : this.protos[p.species].billboard;
      const im = new InstancedMesh(geo, this.mats.veg, p.count);
      for (let i = 0; i < p.count; i++) {
        const o = i * INSTANCE_STRIDE;
        const x = arr[o] ?? 0;
        const y = arr[o + 1] ?? 0;
        const h = arr[o + 2] ?? 0;
        const rot = arr[o + 3] ?? 0;
        const s = arr[o + 4] ?? 1;
        pTmp.set(x, h, -y);
        qTmp.setFromAxisAngle(AXIS_Y, rot);
        sTmp.set(s, s, s);
        mTmp.compose(pTmp, qTmp, sTmp);
        im.setMatrixAt(i, mTmp);
      }
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = false;
      im.receiveShadow = false;
      im.visible = false;
      this.group.add(im);
      out.push(im);
    }
    return out;
  }

  dispose(): void {
    for (const g of this.owned) g.dispose();
    for (const list of this.vegMeshes.values()) for (const m of list) m.dispose();
    this.group.clear();
    this.vegMeshes.clear();
    this.owned.length = 0;
  }
}
