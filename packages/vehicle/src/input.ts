import type { InputVirtual } from '@bumi/core';
import { clamp, damp } from './math';

export interface ControlState {
  steer: number;
  throttle: number;
  brake: number;
  handbrake: boolean;
  horn: boolean;
  cameraToggle: boolean;
}

export interface RawKeys {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  space: boolean;
  horn: boolean;
  cameraToggle: boolean;
}

export interface RawPad {
  steer: number; // -1..1
  throttle: number; // 0..1
  brake: number; // 0..1
  handbrake: boolean;
  horn: boolean;
  cameraToggle: boolean;
}

export const EMPTY_KEYS: RawKeys = { left: false, right: false, up: false, down: false, space: false, horn: false, cameraToggle: false };

/** Pengurangan sudut kemudi di kecepatan tinggi agar stabil. */
export function steerLimit(speedMs: number): number {
  const kmh = Math.abs(speedMs) * 3.6;
  return clamp(1 - kmh / 260, 0.18, 1);
}

const DEADZONE = 0.12;
export function deadzone(v: number): number {
  return Math.abs(v) < DEADZONE ? 0 : (v - Math.sign(v) * DEADZONE) / (1 - DEADZONE);
}

/**
 * Menggabungkan keyboard, gamepad, input virtual (UI sentuh), dan kemiringan.
 * Sumber yang paling aktif menang; steer dihaluskan.
 */
export class InputMixer {
  private steerSmooth = 0;
  private virtual: InputVirtual | null = null;
  private virtualAt = -Infinity;
  private lastCameraToggle = false;

  setVirtual(v: InputVirtual, nowS: number): void {
    this.virtual = v;
    this.virtualAt = nowS;
  }

  /** tilt: -1..1 (sudah dinormalisasi dari gamma/beta), null bila nonaktif. */
  mix(dt: number, nowS: number, speedMs: number, keys: RawKeys, pad: RawPad | null, tilt: number | null): ControlState {
    let steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    let throttle = keys.up ? 1 : 0;
    let brake = keys.down ? 1 : 0;
    let handbrake = keys.space;
    let horn = keys.horn;
    let cam = keys.cameraToggle;

    if (pad) {
      const s = deadzone(pad.steer);
      if (s !== 0) steer = s;
      throttle = Math.max(throttle, pad.throttle);
      brake = Math.max(brake, pad.brake);
      handbrake ||= pad.handbrake;
      horn ||= pad.horn;
      cam ||= pad.cameraToggle;
    }
    if (tilt !== null && steer === 0) steer = clamp(deadzone(tilt), -1, 1);

    // Input virtual kedaluwarsa bila tidak diperbarui 0,5 detik (jari terlepas / UI ditutup).
    if (this.virtual && nowS - this.virtualAt < 0.5) {
      if (this.virtual.steer !== 0) steer = this.virtual.steer;
      throttle = Math.max(throttle, this.virtual.throttle);
      brake = Math.max(brake, this.virtual.brake);
      horn ||= !!this.virtual.horn;
      cam ||= !!this.virtual.cameraToggle;
    }

    const target = clamp(steer, -1, 1) * steerLimit(speedMs);
    // Kembali ke tengah lebih cepat daripada berbelok.
    const lambda = target === 0 || Math.sign(target) !== Math.sign(this.steerSmooth) ? 14 : 8;
    this.steerSmooth = damp(this.steerSmooth, target, lambda, dt);

    // Pemicu kamera hanya pada tepi naik.
    const camEdge = cam && !this.lastCameraToggle;
    this.lastCameraToggle = cam;

    return {
      steer: this.steerSmooth,
      throttle: clamp(throttle, 0, 1),
      brake: clamp(brake, 0, 1),
      handbrake,
      horn,
      cameraToggle: camEdge,
    };
  }
}
