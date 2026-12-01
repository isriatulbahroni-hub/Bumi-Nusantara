import RAPIER from '@dimforge/rapier3d-compat';
import type { Collider, DynamicRayCastVehicleController, RigidBody, World } from '@dimforge/rapier3d-compat';
import type { ChunkCollisionData, Vec3 } from '@bumi/core';
import { buildWallMesh } from './buildings';
import type { Footprint } from './buildings';
import { headingFromForward } from './math';
import type { VehicleSpec } from './spec';

export const FIXED_DT = 1 / 60;
const GRAVITY = 9.81;

type RapierModule = typeof RAPIER;

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

/** Putar vektor v dengan kuaternion q. */
export function rotateByQuat(q: Quat, v: Vec3): Vec3 {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
}

/** Panggil metode bila ada (beberapa setter hanya ada di versi Rapier tertentu). */
function callIfPresent(target: object, method: string, ...args: unknown[]): void {
  const fn = (target as Record<string, unknown>)[method];
  if (typeof fn === 'function') (fn as (...a: unknown[]) => unknown).apply(target, args);
}

interface Fixed {
  body: RigidBody;
  collider: Collider;
}

export interface DriveInput {
  /** Gaya dorong total pada roda penggerak (N), bertanda. */
  engineForce: number;
  /** -1 kiri .. 1 kanan. */
  steer: number;
  /** 0..1 */
  brake: number;
  handbrake: boolean;
  /** Pengali traksi permukaan 0..1. */
  traction: number;
}

export const PARKED_INPUT: DriveInput = { engineForce: 0, steer: 0, brake: 1, handbrake: true, traction: 1 };

export interface BodyPose {
  pos: Vec3;
  quat: Quat;
  /** 0 = utara, searah jarum jam. */
  heading: number;
  /** m/s searah depan kendaraan (negatif = mundur). */
  forwardSpeed: number;
  /** m/s ke samping (positif = kanan). */
  lateralSpeed: number;
  speed: number;
  up: Vec3;
  wheelsInContact: number;
}

/**
 * Dunia fisika. Konvensi: dunia X timur, Y atas, Z selatan; depan kendaraan di ruang lokal = -Z,
 * kanan = +X. Maju di dunia = (sin h, 0, -cos h), jadi yaw badan = -heading.
 */
export class VehiclePhysics {
  readonly world: World;
  private readonly chunks = new Map<string, Fixed>();
  private readonly buildings = new Map<string, Fixed>();
  private floor: Fixed | null = null;
  private readonly vehicles = new Set<PhysicsVehicle>();

  private constructor(readonly rapier: RapierModule) {
    this.world = new rapier.World({ x: 0, y: -GRAVITY, z: 0 });
    this.world.timestep = FIXED_DT;
    this.floor = this.makeFloor();
  }

  static async create(): Promise<VehiclePhysics> {
    await RAPIER.init();
    return new VehiclePhysics(RAPIER);
  }

  /** Lantai datar sementara (tinggi 0) selama belum ada chunk medan. */
  private makeFloor(): Fixed {
    const R = this.rapier;
    const body = this.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
    const collider = this.world.createCollider(R.ColliderDesc.cuboid(4000, 0.5, 4000).setFriction(1), body);
    return { body, collider };
  }

  private removeFixed(f: Fixed): void {
    this.world.removeCollider(f.collider, false);
    this.world.removeRigidBody(f.body);
  }

  get chunkCount(): number {
    return this.chunks.size;
  }

  get buildingCount(): number {
    return this.buildings.size;
  }

  /**
   * Tambah collider medan dari data chunk. heights[r*res + c]: baris r dari selatan, kolom c dari barat.
   * Rapier: baris matriks bertambah ke +Z (selatan), kolom ke +X, disimpan column-major.
   */
  addChunk(key: string, data: ChunkCollisionData): void {
    this.removeChunk(key);
    const res = data.res;
    if (res < 2 || data.heights.length < res * res) return;
    const R = this.rapier;
    const n = res - 1;
    const h = new Float32Array(res * res);
    for (let r = 0; r < res; r++) {
      for (let c = 0; c < res; c++) {
        h[c * res + (res - 1 - r)] = data.heights[r * res + c] ?? 0;
      }
    }
    const half = data.sizeM / 2;
    const body = this.world.createRigidBody(
      R.RigidBodyDesc.fixed().setTranslation(data.originWorld.x + half, data.originWorld.y, data.originWorld.z - half),
    );
    const collider = this.world.createCollider(
      R.ColliderDesc.heightfield(n, n, h, { x: data.sizeM, y: 1, z: data.sizeM }).setFriction(1),
      body,
    );
    this.chunks.set(key, { body, collider });
    if (this.floor) {
      this.removeFixed(this.floor);
      this.floor = null;
    }
  }

  removeChunk(key: string): void {
    this.removeBuildings(key);
    const f = this.chunks.get(key);
    if (!f) return;
    this.removeFixed(f);
    this.chunks.delete(key);
    if (this.chunks.size === 0 && !this.floor) this.floor = this.makeFloor();
  }

  /**
   * Collider bangunan satu chunk (dinding saja, satu trimesh). Memanggil ulang dengan kunci yang sama
   * menggantikan yang lama; daftar kosong hanya membuang yang lama. Vertex memakai koordinat dunia,
   * jadi body berada di titik asal dan `shift` cukup menggeser body.
   */
  addBuildings(key: string, items: readonly Footprint[]): void {
    this.removeBuildings(key);
    const mesh = buildWallMesh(items);
    if (!mesh) return;
    const R = this.rapier;
    const body = this.world.createRigidBody(R.RigidBodyDesc.fixed());
    const collider = this.world.createCollider(
      R.ColliderDesc.trimesh(mesh.vertices, mesh.indices).setFriction(0.3).setRestitution(0),
      body,
    );
    this.buildings.set(key, { body, collider });
  }

  removeBuildings(key: string): void {
    const f = this.buildings.get(key);
    if (!f) return;
    this.removeFixed(f);
    this.buildings.delete(key);
  }

  /** Geser semua objek saat floating origin pindah. */
  shift(s: Vec3): void {
    for (const f of this.chunks.values()) {
      const t = f.body.translation();
      f.body.setTranslation({ x: t.x + s.x, y: t.y + s.y, z: t.z + s.z }, false);
    }
    for (const f of this.buildings.values()) {
      const t = f.body.translation();
      f.body.setTranslation({ x: t.x + s.x, y: t.y + s.y, z: t.z + s.z }, false);
    }
    for (const v of this.vehicles) v.shift(s);
  }

  /** Tinggi medan di (x, z), atau null bila tidak ada collider. */
  heightAt(x: number, z: number): number | null {
    const R = this.rapier;
    const ray = new R.Ray({ x, y: 5000, z }, { x: 0, y: -1, z: 0 });
    const hit = this.world.castRay(ray, 10000, true, R.QueryFilterFlags.EXCLUDE_DYNAMIC);
    if (!hit) return null;
    const t = (hit as unknown as { timeOfImpact?: number; toi?: number }).timeOfImpact ?? (hit as unknown as { toi?: number }).toi;
    return typeof t === 'number' ? 5000 - t : null;
  }

  /** Titik tabrak pertama pada segmen (hanya benda statis), atau null. */
  castSegment(from: Vec3, to: Vec3): Vec3 | null {
    const R = this.rapier;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return null;
    const dir = { x: dx / len, y: dy / len, z: dz / len };
    const hit = this.world.castRay(new R.Ray(from, dir), len, true, R.QueryFilterFlags.EXCLUDE_DYNAMIC);
    if (!hit) return null;
    const t = (hit as unknown as { timeOfImpact?: number; toi?: number }).timeOfImpact ?? (hit as unknown as { toi?: number }).toi;
    if (typeof t !== 'number') return null;
    return { x: from.x + dir.x * t, y: from.y + dir.y * t, z: from.z + dir.z * t };
  }

  createVehicle(spec: VehicleSpec, pos: Vec3, heading: number): PhysicsVehicle {
    const v = new PhysicsVehicle(this, spec, pos, heading);
    this.vehicles.add(v);
    return v;
  }

  /** @internal dipanggil PhysicsVehicle.dispose */
  unregister(v: PhysicsVehicle): void {
    this.vehicles.delete(v);
  }

  /** Satu langkah tetap (FIXED_DT). */
  step(): void {
    for (const v of this.vehicles) v.prestep();
    this.world.step();
  }

  dispose(): void {
    this.world.free();
  }
}

export class PhysicsVehicle {
  readonly body: RigidBody;
  readonly controller: DynamicRayCastVehicleController;
  /** Jarak vertikal pusat massa -> tanah saat diam (negatif = tanah di bawah pusat massa). */
  readonly groundOffset: number;
  private input: DriveInput = { ...PARKED_INPUT };

  constructor(
    private readonly phys: VehiclePhysics,
    readonly spec: VehicleSpec,
    pos: Vec3,
    heading: number,
  ) {
    const R = phys.rapier;
    const yaw = -heading;
    const world = phys.world;
    this.body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(pos.x, pos.y, pos.z)
        .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
        .setLinearDamping(0.03)
        .setAngularDamping(1.0)
        .setCanSleep(false)
        .setCcdEnabled(true),
    );
    const h = spec.chassisHalf;
    // Gesekan sasis kecil agar goresan ke tanah tidak bertindak sebagai rem.
    world.createCollider(
      R.ColliderDesc.cuboid(h.x, h.y, h.z).setMass(spec.massKg).setFriction(0.05).setRestitution(0),
      this.body,
    );

    const s = spec.suspension;
    const n = spec.wheels.length;
    // Tekanan statis tidak boleh melebihi 60 persen panjang istirahat (mis. motor dengan dua roda).
    const stiffness = Math.max(s.stiffness, GRAVITY / (n * 0.6 * s.restLength));
    const compressionStatic = GRAVITY / (n * stiffness);

    this.controller = world.createVehicleController(this.body);
    spec.wheels.forEach((w, i) => {
      // Spec: depan = +z. Ruang lokal Rapier di sini: depan = -z.
      this.controller.addWheel({ x: w.x, y: w.y, z: -w.z }, { x: 0, y: -1, z: 0 }, { x: 1, y: 0, z: 0 }, s.restLength, w.radius);
      this.controller.setWheelSuspensionStiffness(i, stiffness);
      this.controller.setWheelMaxSuspensionTravel(i, s.maxTravel);
      this.controller.setWheelFrictionSlip(i, s.frictionSlip);
      callIfPresent(this.controller, 'setWheelSuspensionCompression', i, s.compression);
      callIfPresent(this.controller, 'setWheelSuspensionRelaxation', i, s.relaxation);
      callIfPresent(this.controller, 'setWheelMaxSuspensionForce', i, spec.massKg * 25);
    });

    const w0 = spec.wheels[0];
    this.groundOffset = w0 ? w0.y - (s.restLength - compressionStatic) - w0.radius : -h.y;
  }

  drive(input: DriveInput): void {
    this.input = input;
  }

  /** Dipanggil oleh VehiclePhysics.step sebelum world.step. */
  prestep(): void {
    const s = this.input;
    const spec = this.spec;
    const c = this.controller;
    const nDrive = Math.max(1, spec.wheels.filter((w) => w.drive).length);
    spec.wheels.forEach((w, i) => {
      // Sudut roda positif = belok kiri; input kemudi positif = kanan.
      c.setWheelSteering(i, w.steer ? -s.steer * spec.maxSteerRad : 0);
      c.setWheelEngineForce(i, w.drive ? s.engineForce / nDrive : 0);
      const rear = !w.steer;
      c.setWheelBrake(i, spec.brakeForce * (s.brake + (s.handbrake && rear ? 2 : 0)));
      c.setWheelFrictionSlip(i, spec.suspension.frictionSlip * s.traction * (s.handbrake && rear ? 0.55 : 1));
    });

    const v = this.body.linvel();
    if (spec.kind === 'car') {
      // Gaya tekan ke bawah kecil yang naik dengan kuadrat kecepatan.
      const speed2 = v.x * v.x + v.y * v.y + v.z * v.z;
      this.body.applyImpulse({ x: 0, y: -spec.massKg * 0.0004 * speed2 * FIXED_DT, z: 0 }, true);
    } else {
      this.stabilizeBike();
    }
    c.updateVehicle(FIXED_DT);
  }

  /** Motor: kedua roda sejajar, jadi roll dijaga dengan torsi pemulih (PD) agar tidak roboh. */
  private stabilizeBike(): void {
    const q = this.body.rotation();
    const up = rotateByQuat(q, { x: 0, y: 1, z: 0 });
    const w = this.body.angvel();
    const kp = this.spec.massKg * 3;
    const kd = this.spec.massKg * 0.8;
    this.body.applyTorqueImpulse(
      { x: (-up.z * kp - w.x * kd) * FIXED_DT, y: 0, z: (up.x * kp - w.z * kd) * FIXED_DT },
      true,
    );
  }

  pose(): BodyPose {
    const t = this.body.translation();
    const q = this.body.rotation();
    const v = this.body.linvel();
    const quat: Quat = { x: q.x, y: q.y, z: q.z, w: q.w };
    const fwd = rotateByQuat(quat, { x: 0, y: 0, z: -1 });
    const right = rotateByQuat(quat, { x: 1, y: 0, z: 0 });
    const up = rotateByQuat(quat, { x: 0, y: 1, z: 0 });
    let contacts = 0;
    for (let i = 0; i < this.controller.numWheels(); i++) if (this.controller.wheelIsInContact(i)) contacts++;
    return {
      pos: { x: t.x, y: t.y, z: t.z },
      quat,
      heading: headingFromForward(fwd.x, fwd.z),
      forwardSpeed: v.x * fwd.x + v.y * fwd.y + v.z * fwd.z,
      lateralSpeed: v.x * right.x + v.y * right.y + v.z * right.z,
      speed: Math.hypot(v.x, v.y, v.z),
      up,
      wheelsInContact: contacts,
    };
  }

  teleport(pos: Vec3, heading: number): void {
    const yaw = -heading;
    this.body.setTranslation(pos, true);
    this.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  shift(s: Vec3): void {
    const t = this.body.translation();
    this.body.setTranslation({ x: t.x + s.x, y: t.y + s.y, z: t.z + s.z }, true);
  }

  dispose(): void {
    this.phys.unregister(this);
    this.phys.world.removeVehicleController(this.controller);
    this.phys.world.removeRigidBody(this.body);
  }
}
