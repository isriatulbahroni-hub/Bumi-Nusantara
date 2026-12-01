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
import { terrainBand, vegBand, vegetationFraction, type LodConfig, type VegBand } from './lod';
import type { WorldMaterials } from './materials';
import type { MeshData } from './mesh';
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
    private readonly lod: LodConfig,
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
    const tb = terrainBand(d, this.lod);
    this.terrain.forEach((m, i) => {
      if (m) m.visible = i === tb;
    });
    const show = (m: Mesh | null, on: boolean): void => {
      if (m) m.visible = on;
    };
    show(this.roads, d < this.lod.terrainMid);
    show(this.lamps, d < this.lod.lampDist);
    show(this.walls, d < this.lod.buildingDist);
    show(this.roofs, d < this.lod.buildingDist);
    show(this.pois, d < this.lod.poiDist);
    this.showVegetation(vegBand(d, this.lod));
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
    const lod = this.lod;
    const budget =
      band === 'near' ? lod.vegTrisNear : band === 'mid' ? lod.vegTrisMid : lod.vegTrisFar;
    const full = band === 'near';
    const species = SPECIES.filter((sp) => (this.built.vegetation[sp]?.length ?? 0) > 0);
    const counts = species.map((sp) => (this.built.vegetation[sp]?.length ?? 0) / INSTANCE_STRIDE);
    const tris = species.map((sp) =>
      full ? this.protos[sp].nearTris : this.protos[sp].billboardTris,
    );
    const frac = vegetationFraction(counts, tris, budget);
    const out: InstancedMesh[] = [];
    species.forEach((sp, k) => {
      const arr = this.built.vegetation[sp];
      if (!arr) return;
      const n = Math.floor((counts[k] ?? 0) * frac);
      if (n <= 0) return;
      const geo = full ? this.protos[sp].near : this.protos[sp].billboard;
      const im = new InstancedMesh(geo, this.mats.veg, n);
      for (let i = 0; i < n; i++) {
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
    });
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
