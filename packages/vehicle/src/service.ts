import type { ChunkId, GameContext, GameModule, IVehicleService, Vec3, VehicleHandle, VehicleState } from '@bumi/core';
import { Box3, Group } from 'three';
import { resolveModelUrl } from './assets';
import { EngineAudio } from './audio';
import { readFootprints } from './buildings';
import { CameraRig } from './camera';
import { ControlSources, TouchPad } from './controls';
import type { VehicleAction } from './controls';
import { IDLE_CONTROLS, VehicleEntity } from './entity';
import type { FuelStatus } from './fuel';
import { InputMixer } from './input';
import { originShift } from './math';
import { loadGlbModel, rigGlbScene } from './model';
import type { VehicleModel, VisualState } from './model';
import { FIXED_DT, VehiclePhysics, rotateByQuat } from './physics';
import type { BodyPose } from './physics';
import { buildProceduralScene } from './procedural';
import { TRACTION } from './spec';
import { getSpec } from './specs';

export interface VehicleModuleOptions {
  /** Munculkan satu kendaraan dan langsung dikemudikan (sementara, sampai gameplay/A6 yang menaruh kendaraan). */
  autoSpawn?: boolean;
  autoSpawnSpecId?: string;
  /** Tombol sentuh darurat; bawaan aktif di perangkat sentuh. */
  touchPad?: boolean;
  audio?: boolean;
}

interface Slot {
  entity: VehicleEntity;
  holder: Group;
  model: VehicleModel | null;
  disposed: boolean;
  turnL: boolean;
  turnR: boolean;
  hazard: boolean;
  doorsOpen: boolean;
  neon: boolean;
  lightsManual: boolean | null;
}

const chunkKey = (id: ChunkId): string => `${id.x}_${id.y}`;

/**
 * Kirim `vehicle:fuel` (CC-1). Tipe event belum ada di `GameEvents` core, jadi dikirim lewat cast;
 * hapus cast ini setelah Arsitek menyetujui CC-1.
 */
function emitFuelEvent(bus: unknown, handle: VehicleHandle, status: FuelStatus, liters: number): void {
  if (status === 'ok') return;
  (bus as { emit(event: string, payload: unknown): void }).emit('vehicle:fuel', { handle, status, liters });
}

function loadingGone(): boolean {
  const el = document.getElementById('loading');
  if (!el) return true;
  if (el.hidden) return true;
  const cs = getComputedStyle(el);
  return cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0' || el.classList.contains('hidden');
}

/**
 * Modul kendaraan asli (A4): fisika Rapier, GLB/prosedural, bensin, kamera, kontrol, audio.
 * Menggantikan `ctx.vehicle` (mock) dengan dirinya sendiri saat init.
 */
export class VehicleRuntime implements GameModule, IVehicleService {
  readonly id = 'vehicle';
  private ctx: GameContext | null = null;
  private phys: VehiclePhysics | null = null;
  private readonly slots = new Map<string, Slot>();
  private readonly mixer = new InputMixer();
  private readonly sources = new ControlSources();
  private pad: TouchPad | null = null;
  private audio: EngineAudio | null = null;
  private camRig: CameraRig | null = null;
  private activeHandle: string | null = null;
  private counter = 0;
  private acc = 0;
  private lastOrigin = { x: 0, y: 0 };
  private offs: (() => void)[] = [];
  private readonly fuelListeners = new Set<(handle: VehicleHandle, status: FuelStatus) => void>();
  private padCheckAt = 0;
  /** Ringkasan pemuatan model terakhir (untuk log/dev). */
  readonly reports = new Map<string, string[]>();

  constructor(private readonly opts: VehicleModuleOptions = {}) {}

  // ---------- GameModule ----------

  async init(ctx: GameContext): Promise<void> {
    this.ctx = ctx;
    this.phys = await VehiclePhysics.create();
    this.lastOrigin = { x: ctx.world.origin.x, y: ctx.world.origin.y };
    ctx.vehicle = this;

    const phys = this.phys;
    this.offs.push(
      ctx.bus.on('chunk:loaded', ({ id }) => {
        const key = chunkKey(id);
        const data = ctx.world.getChunkCollisionData(id);
        if (data) phys.addChunk(key, data);
        // Selalu dipanggil: daftar kosong membuang collider bangunan lama (CC-2).
        phys.addBuildings(key, readFootprints(ctx.world, id));
      }),
      ctx.bus.on('chunk:unloaded', ({ id }) => phys.removeChunk(chunkKey(id))),
    );

    this.sources.attach();
    this.sources.onAction((a) => this.onAction(a));
    this.sources.onUserGesture(() => this.audio?.unlock());

    const isTouch = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    if (this.opts.touchPad ?? isTouch) {
      this.pad = new TouchPad();
      this.pad.attach();
    }

    if (this.opts.autoSpawn !== false) {
      const ground = ctx.world.sampleGround(0, 2.5)?.height ?? 0;
      const h = this.spawn(this.opts.autoSpawnSpecId ?? 'premium-chiron', { x: 0, y: ground, z: 2.5 }, Math.PI / 2);
      this.enterDriverSeat(h);
    }
  }

  update(dt: number): void {
    const ctx = this.ctx;
    const phys = this.phys;
    if (!ctx || !phys) return;
    const now = performance.now() / 1000;

    // Floating origin: geser semua benda fisika dan kamera.
    const o = ctx.world.origin;
    if (o.x !== this.lastOrigin.x || o.y !== this.lastOrigin.y) {
      const s = originShift(this.lastOrigin, o);
      phys.shift(s);
      this.camRig?.applyShift(s);
      this.lastOrigin = { x: o.x, y: o.y };
    }

    // Input untuk kendaraan aktif.
    const active = this.active();
    if (active) {
      const v = this.pad?.read();
      if (v) this.mixer.setVirtual(v, now);
      const p = active.entity.pose();
      active.entity.controls = this.mixer.mix(dt, now, p.forwardSpeed, this.sources.keys, this.sources.pad(), null);
    }

    // Traksi per permukaan, lalu langkah fisika tetap.
    for (const s of this.slots.values()) {
      const p = s.entity.pose().pos;
      const g = ctx.world.sampleGround(p.x, p.z);
      s.entity.traction = g ? TRACTION[g.surface] : 1;
    }
    this.acc = Math.min(this.acc + dt, 0.1);
    let steps = 0;
    while (this.acc >= FIXED_DT && steps < 6) {
      for (const s of this.slots.values()) {
        const st = s.entity.fixedStep(FIXED_DT);
        if (st) {
          for (const cb of this.fuelListeners) cb(s.entity.handle, st);
          emitFuelEvent(ctx.bus, s.entity.handle, st, s.entity.fuel.liters);
        }
      }
      phys.step();
      this.acc -= FIXED_DT;
      steps++;
    }
    if (steps >= 6) this.acc = 0;

    // Sinkronkan model, lampu, roda.
    const poses = new Map<string, BodyPose>();
    for (const s of this.slots.values()) {
      const e = s.entity;
      let p = e.pose();
      if (p.pos.y < -100 || !Number.isFinite(p.pos.y)) {
        const gy = phys.heightAt(p.pos.x, p.pos.z) ?? 0;
        e.body.teleport({ x: p.pos.x, y: gy - e.body.groundOffset + 0.5, z: p.pos.z }, p.heading);
        p = e.pose();
      }
      poses.set(e.handle, p);
      const off = rotateByQuat(p.quat, { x: 0, y: e.body.groundOffset, z: 0 });
      s.holder.position.set(p.pos.x + off.x, p.pos.y + off.y, p.pos.z + off.z);
      s.holder.quaternion.set(p.quat.x, p.quat.y, p.quat.z, p.quat.w);
      if (s.model) {
        const c = e.occupied ? e.controls : IDLE_CONTROLS;
        const vs: VisualState = {
          speed: p.forwardSpeed,
          steer: -c.steer * e.spec.maxSteerRad,
          brake: e.occupied && (c.brake > 0.1 || (e.gear === -1 && c.throttle > 0.1)),
          headlights: s.lightsManual ?? true,
          hazard: s.hazard,
          turnLeft: s.turnL,
          turnRight: s.turnR,
          doorLeft: s.doorsOpen ? 1 : 0,
          doorRight: s.doorsOpen ? 1 : 0,
          neon: s.neon,
        };
        s.model.update(dt, vs);
      }
    }

    // Kamera, streaming, audio, event untuk kendaraan aktif.
    if (active && this.camRig) {
      const p = poses.get(active.entity.handle);
      if (p) {
        const c = active.entity.controls;
        if (c.cameraToggle) this.camRig.cycle();
        const cp = this.camRig.update(dt, { pos: p.pos, heading: p.heading, speed: p.forwardSpeed });
        const cam = ctx.camera;
        cam.position.set(cp.position.x, cp.position.y, cp.position.z);
        cam.lookAt(cp.lookAt.x, cp.lookAt.y, cp.lookAt.z);
        if (Math.abs(cam.fov - cp.fov) > 0.01) {
          cam.fov = cp.fov;
          cam.updateProjectionMatrix();
        }
        cam.userData['cameraController'] = true;
        ctx.world.setFocus(p.pos);
        ctx.bus.emit('player:moved', { pos: p.pos, heading: p.heading });
        this.audio?.update({
          rpm: active.entity.rpm,
          throttle: c.throttle,
          speed: p.forwardSpeed,
          lateralSpeed: p.lateralSpeed,
          horn: c.horn,
          engineOn: active.entity.fuel.hasFuel,
        });
      }
    } else {
      ctx.camera.userData['cameraController'] = false;
    }

    // Tombol sentuh hanya tampil setelah layar muat hilang.
    if (this.pad && now > this.padCheckAt) {
      this.padCheckAt = now + 0.5;
      this.pad.setVisible(!!active && loadingGone());
    }
  }

  dispose(): void {
    for (const off of this.offs) off();
    this.offs = [];
    this.sources.detach();
    this.pad?.detach();
    this.audio?.dispose();
    for (const h of [...this.slots.keys()]) this.despawn(h);
    this.phys?.dispose();
    this.phys = null;
    if (this.ctx) this.ctx.camera.userData['cameraController'] = false;
    this.ctx = null;
  }

  // ---------- IVehicleService ----------

  /** `at` adalah titik di tanah; pusat massa ditempatkan di atasnya sesuai tinggi suspensi. */
  spawn(specId: string, at: Vec3, heading: number): VehicleHandle {
    const ctx = this.ctx;
    const phys = this.phys;
    if (!ctx || !phys) throw new Error('Modul kendaraan belum diinisialisasi');
    const spec = getSpec(specId);
    if (!spec) throw new Error(`Spesifikasi kendaraan tidak dikenal: ${specId}`);
    const handle = `veh-${++this.counter}`;
    const entity = new VehicleEntity(handle, spec, phys, { x: at.x, y: at.y + 2, z: at.z }, heading);
    entity.body.teleport({ x: at.x, y: at.y - entity.body.groundOffset + 0.1, z: at.z }, heading);
    const holder = new Group();
    holder.name = `vehicle-${handle}`;
    ctx.scene.add(holder);
    const slot: Slot = {
      entity,
      holder,
      model: null,
      disposed: false,
      turnL: false,
      turnR: false,
      hazard: false,
      doorsOpen: false,
      neon: false,
      lightsManual: null,
    };
    this.slots.set(handle, slot);
    void this.loadModel(slot);
    return handle;
  }

  enterDriverSeat(h: VehicleHandle): void {
    const slot = this.slots.get(h);
    const ctx = this.ctx;
    const phys = this.phys;
    if (!slot || !ctx || !phys) return;
    if (this.activeHandle && this.activeHandle !== h) this.exit(this.activeHandle);
    slot.entity.occupied = true;
    this.activeHandle = h;
    this.camRig = new CameraRig({ chassisHalf: slot.entity.spec.chassisHalf, clearance: (a, b) => phys.castSegment(a, b) });
    this.sources.setEnabled(true);
    if (this.opts.audio !== false) {
      const spec = slot.entity.spec;
      this.audio?.dispose();
      this.audio = new EngineAudio(spec.kind === 'motorbike' ? 2 : spec.powerKw > 500 ? 8 : 4);
    }
    ctx.bus.emit('vehicle:entered', { handle: h });
  }

  exit(h: VehicleHandle): void {
    const slot = this.slots.get(h);
    if (!slot || !slot.entity.occupied) return;
    slot.entity.occupied = false;
    if (this.activeHandle === h) {
      this.activeHandle = null;
      this.camRig = null;
      this.sources.setEnabled(false);
      this.audio?.dispose();
      this.audio = null;
    }
    this.ctx?.bus.emit('vehicle:exited', { handle: h });
  }

  refuel(h: VehicleHandle, liters: number): number {
    return this.slots.get(h)?.entity.fuel.refuel(liters) ?? 0;
  }

  getState(h: VehicleHandle): VehicleState | null {
    const slot = this.slots.get(h);
    if (!slot) return null;
    const e = slot.entity;
    const p = e.pose();
    return {
      handle: h,
      specId: e.spec.id,
      pos: p.pos,
      heading: p.heading,
      speed: p.forwardSpeed,
      fuelLiters: e.fuel.liters,
      fuelCapacityLiters: e.fuel.capacity,
      occupied: e.occupied,
    };
  }

  despawn(h: VehicleHandle): void {
    const slot = this.slots.get(h);
    if (!slot) return;
    if (this.activeHandle === h) this.exit(h);
    slot.disposed = true;
    slot.holder.removeFromParent();
    slot.model?.dispose();
    slot.entity.dispose();
    this.slots.delete(h);
  }

  // ---------- Tambahan (bukan kontrak) ----------

  /** Berlangganan perubahan status bensin (sama dengan event `vehicle:fuel` di bus, lihat CC-1). */
  onFuelStatus(cb: (handle: VehicleHandle, status: FuelStatus) => void): () => void {
    this.fuelListeners.add(cb);
    return () => this.fuelListeners.delete(cb);
  }

  /** Untuk uji dan alat dev. */
  debugEntity(h: VehicleHandle): VehicleEntity | null {
    return this.slots.get(h)?.entity ?? null;
  }

  private active(): Slot | null {
    return this.activeHandle ? (this.slots.get(this.activeHandle) ?? null) : null;
  }

  private onAction(a: VehicleAction): void {
    const s = this.active();
    if (!s) return;
    switch (a) {
      case 'turnL':
        s.turnL = !s.turnL;
        if (s.turnL) s.turnR = false;
        break;
      case 'turnR':
        s.turnR = !s.turnR;
        if (s.turnR) s.turnL = false;
        break;
      case 'hazard':
        s.hazard = !s.hazard;
        break;
      case 'headlights':
        s.lightsManual = !(s.lightsManual ?? true);
        break;
      case 'doors':
        s.doorsOpen = !s.doorsOpen;
        break;
      case 'neon':
        s.neon = !s.neon;
        break;
    }
  }

  private async loadModel(slot: Slot): Promise<void> {
    const spec = slot.entity.spec;
    let model: VehicleModel;
    let measure = false;
    try {
      if (spec.model.type === 'glb') {
        model = await loadGlbModel(resolveModelUrl(spec.model.url));
        measure = true;
      } else {
        model = rigGlbScene(buildProceduralScene(spec, spec.model.body, spec.model.color), {
          modelForward: '-z',
          paint: spec.model.color,
        });
      }
    } catch (err) {
      console.warn(`Model ${spec.id} gagal dimuat, memakai model prosedural cadangan`, err);
      const body = spec.kind === 'motorbike' ? 'motorbike' : 'hatchback';
      model = rigGlbScene(buildProceduralScene(spec, body, '#8a8f98'), { modelForward: '-z' });
    }
    if (slot.disposed) {
      model.dispose();
      return;
    }
    if (measure) {
      // Letakkan dasar model di tanah dan tengahnya di atas titik asal (asal GLB tidak diketahui).
      const box = new Box3().setFromObject(model.root);
      if (!box.isEmpty()) {
        const c = box.getCenter(model.root.position.clone());
        model.root.position.set(-c.x, -box.min.y, -c.z);
      }
    }
    slot.model = model;
    slot.holder.add(model.root);
    this.reports.set(spec.id, model.report);
    console.info(`[kendaraan] ${spec.id}: ${model.report.join(' | ')}`);
  }
}
