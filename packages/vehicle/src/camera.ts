import type { Vec3 } from '@bumi/core';
import { clamp, damp, forwardFromHeading, wrapAngle } from './math';

export type CameraMode = 'chase' | 'hood' | 'cockpit' | 'orbit';
export const CAMERA_ORDER: readonly CameraMode[] = ['chase', 'hood', 'cockpit', 'orbit'];

export interface CameraTarget {
  pos: Vec3;
  heading: number;
  speed: number;
}

export interface CameraPose {
  position: Vec3;
  lookAt: Vec3;
  fov: number;
}

/** Mengembalikan titik tabrak pertama pada segmen from->to, atau null bila bebas. */
export type ClearanceFn = (from: Vec3, to: Vec3) => Vec3 | null;

export interface CameraRigOptions {
  /** Setengah dimensi sasis, dipakai untuk menempatkan kamera kap/kokpit. */
  chassisHalf: { x: number; y: number; z: number };
  clearance?: ClearanceFn;
}

const MARGIN = 0.4;

function add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}
function scale(a: Vec3, k: number): Vec3 {
  return { x: a.x * k, y: a.y * k, z: a.z * k };
}
function lerp3(a: Vec3, b: Vec3, t: number): Vec3 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}

export class CameraRig {
  mode: CameraMode = 'chase';
  private pose: CameraPose | null = null;
  private yaw = 0; // offset orbit (rad)
  private pitch = 0.25;
  private chaseHeading = 0;

  constructor(private readonly opts: CameraRigOptions) {}

  setMode(m: CameraMode): void {
    this.mode = m;
    this.pose = null; // transisi dimulai ulang dari pose baru lewat damping awal
  }

  cycle(): CameraMode {
    const i = CAMERA_ORDER.indexOf(this.mode);
    this.setMode(CAMERA_ORDER[(i + 1) % CAMERA_ORDER.length] ?? 'chase');
    return this.mode;
  }

  /** Seret orbit (radian). */
  orbit(dYaw: number, dPitch: number): void {
    this.yaw = wrapAngle(this.yaw + dYaw);
    this.pitch = clamp(this.pitch + dPitch, -0.1, 1.2);
  }

  /** Geser semua posisi tersimpan saat floating origin pindah. */
  applyShift(shift: Vec3): void {
    if (this.pose) {
      this.pose = {
        ...this.pose,
        position: add(this.pose.position, shift),
        lookAt: add(this.pose.lookAt, shift),
      };
    }
  }

  private desired(t: CameraTarget, dt: number): { pos: Vec3; look: Vec3; fov: number; snap: boolean } {
    const h = this.opts.chassisHalf;
    const fwd = forwardFromHeading(t.heading);
    const right: Vec3 = { x: -fwd.z, y: 0, z: fwd.x };
    const kmh = Math.abs(t.speed) * 3.6;
    switch (this.mode) {
      case 'hood': {
        const p = add(add(t.pos, scale(fwd, h.z * 0.35)), { x: 0, y: h.y + 0.55, z: 0 });
        return { pos: p, look: add(p, scale(fwd, 20)), fov: 70 + kmh * 0.05, snap: true };
      }
      case 'cockpit': {
        const p = add(add(add(t.pos, scale(fwd, h.z * 0.05)), scale(right, -h.x * 0.35)), { x: 0, y: h.y + 0.35, z: 0 });
        return { pos: p, look: add(p, scale(fwd, 20)), fov: 75 + kmh * 0.04, snap: true };
      }
      case 'orbit': {
        const dist = 7 + h.z;
        const a = t.heading + Math.PI + this.yaw;
        const horiz = Math.cos(this.pitch) * dist;
        const p = add(t.pos, { x: Math.sin(a) * horiz, y: Math.sin(this.pitch) * dist + 1, z: -Math.cos(a) * horiz });
        return { pos: p, look: add(t.pos, { x: 0, y: 1, z: 0 }), fov: 60, snap: false };
      }
      default: {
        // chase: arah kamera mengikuti heading dengan jeda halus.
        this.chaseHeading += wrapAngle(t.heading - this.chaseHeading) * (1 - Math.exp(-3.5 * dt));
        const cf = forwardFromHeading(this.chaseHeading);
        const dist = 5.5 + h.z * 0.6 + clamp(kmh / 60, 0, 2.5);
        const p = add(t.pos, { x: -cf.x * dist, y: h.y + 2 + clamp(kmh / 120, 0, 0.8), z: -cf.z * dist });
        return { pos: p, look: add(t.pos, { x: cf.x * 4, y: h.y + 0.6, z: cf.z * 4 }), fov: 60 + clamp(kmh * 0.12, 0, 22), snap: false };
      }
    }
  }

  update(dt: number, t: CameraTarget): CameraPose {
    const d = this.desired(t, dt);
    let position = d.pos;
    // Jangan menembus bangunan: tarik kamera ke depan titik tabrak.
    if (!d.snap && this.opts.clearance) {
      const anchor = d.look;
      const hit = this.opts.clearance(anchor, position);
      if (hit) {
        const dir = { x: anchor.x - hit.x, y: anchor.y - hit.y, z: anchor.z - hit.z };
        const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
        position = add(hit, scale(dir, Math.min(MARGIN / len, 1)));
      }
    }
    if (!this.pose || d.snap) {
      // Mode kap/kokpit menempel langsung (tanpa lag); transisi dari mode lain dihaluskan di bawah.
      const first = !this.pose;
      this.pose = { position, lookAt: d.look, fov: d.fov };
      if (first && !d.snap) this.chaseHeading = t.heading;
      return this.pose;
    }
    const k = 1 - Math.exp(-9 * dt);
    this.pose = {
      position: lerp3(this.pose.position, position, k),
      lookAt: lerp3(this.pose.lookAt, d.look, 1 - Math.exp(-14 * dt)),
      fov: damp(this.pose.fov, d.fov, 4, dt),
    };
    return this.pose;
  }
}
