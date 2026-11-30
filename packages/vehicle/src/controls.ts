import type { InputVirtual } from '@bumi/core';
import { EMPTY_KEYS } from './input';
import type { RawKeys, RawPad } from './input';

export type VehicleAction = 'turnL' | 'turnR' | 'hazard' | 'headlights' | 'doors' | 'neon';

const ACTION_KEYS: Record<string, VehicleAction | undefined> = {
  KeyQ: 'turnL',
  KeyE: 'turnR',
  KeyX: 'hazard',
  KeyL: 'headlights',
  KeyO: 'doors',
  KeyN: 'neon',
};

const hasWindow = (): boolean => typeof window !== 'undefined';

/** Keyboard (WASD/panah, Spasi rem tangan, H klakson, C kamera; Q/E sein, X hazard, L lampu, O pintu, N neon) dan gamepad. */
export class ControlSources {
  readonly keys: RawKeys = { ...EMPTY_KEYS };
  private enabled = false;
  private readonly actionCbs: ((a: VehicleAction) => void)[] = [];
  private readonly gestureCbs: (() => void)[] = [];
  private readonly onDown = (e: KeyboardEvent): void => this.onKey(e, true);
  private readonly onUp = (e: KeyboardEvent): void => this.onKey(e, false);
  private readonly onGesture = (): void => {
    for (const cb of this.gestureCbs) cb();
  };

  attach(): void {
    if (!hasWindow()) return;
    window.addEventListener('keydown', this.onDown);
    window.addEventListener('keyup', this.onUp);
    window.addEventListener('pointerdown', this.onGesture);
  }

  detach(): void {
    if (!hasWindow()) return;
    window.removeEventListener('keydown', this.onDown);
    window.removeEventListener('keyup', this.onUp);
    window.removeEventListener('pointerdown', this.onGesture);
  }

  setEnabled(v: boolean): void {
    this.enabled = v;
    if (!v) Object.assign(this.keys, EMPTY_KEYS);
  }

  onAction(cb: (a: VehicleAction) => void): void {
    this.actionCbs.push(cb);
  }

  /** Dipanggil pada gestur pengguna (untuk membuka WebAudio). */
  onUserGesture(cb: () => void): void {
    this.gestureCbs.push(cb);
  }

  private onKey(e: KeyboardEvent, pressed: boolean): void {
    if (pressed) this.onGesture();
    const t = e.target;
    if (t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    let handled = true;
    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        this.keys.left = pressed;
        break;
      case 'ArrowRight':
      case 'KeyD':
        this.keys.right = pressed;
        break;
      case 'ArrowUp':
      case 'KeyW':
        this.keys.up = pressed;
        break;
      case 'ArrowDown':
      case 'KeyS':
        this.keys.down = pressed;
        break;
      case 'Space':
        this.keys.space = pressed;
        break;
      case 'KeyH':
        this.keys.horn = pressed;
        break;
      case 'KeyC':
        this.keys.cameraToggle = pressed;
        break;
      default:
        handled = false;
    }
    if (pressed && !e.repeat) {
      const action = ACTION_KEYS[e.code];
      if (action) for (const cb of this.actionCbs) cb(action);
    }
    if (handled && this.enabled) e.preventDefault();
  }

  pad(): RawPad | null {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return null;
    for (const p of navigator.getGamepads()) {
      if (!p || !p.connected) continue;
      return {
        steer: p.axes[0] ?? 0,
        throttle: p.buttons[7]?.value ?? 0,
        brake: p.buttons[6]?.value ?? 0,
        handbrake: p.buttons[0]?.pressed ?? false,
        horn: p.buttons[1]?.pressed ?? false,
        cameraToggle: p.buttons[3]?.pressed ?? false,
      };
    }
    return null;
  }
}

/**
 * Tombol sentuh darurat (sementara, sampai modul UI/A7 selesai): kiri, kanan, gas, rem, kamera.
 * Hanya dipasang di perangkat sentuh dan hanya terlihat saat ada pengemudi.
 */
export class TouchPad {
  private readonly root: HTMLDivElement;
  private readonly state = { left: false, right: false, gas: false, brake: false };
  private camPressed = false;

  constructor() {
    const root = document.createElement('div');
    root.style.cssText =
      'position:fixed;inset:0;pointer-events:none;z-index:5;display:none;font-family:system-ui,sans-serif;';
    const mk = (label: string, css: string, press: () => void, release: () => void): void => {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText =
        'position:absolute;pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;' +
        'border:2px solid rgba(255,255,255,.55);border-radius:18px;background:rgba(10,20,30,.45);' +
        'color:#fff;font-size:18px;font-weight:600;' +
        css;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        press();
      });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, release);
      root.appendChild(b);
    };
    const s = this.state;
    mk('◀', 'left:16px;bottom:24px;width:84px;height:84px;', () => { s.left = true; }, () => { s.left = false; });
    mk('▶', 'left:112px;bottom:24px;width:84px;height:84px;', () => { s.right = true; }, () => { s.right = false; });
    mk('Rem', 'right:112px;bottom:24px;width:84px;height:84px;', () => { s.brake = true; }, () => { s.brake = false; });
    mk('Gas', 'right:16px;bottom:24px;width:84px;height:120px;', () => { s.gas = true; }, () => { s.gas = false; });
    mk('Kamera', 'right:16px;top:16px;width:92px;height:44px;font-size:14px;', () => { this.camPressed = true; }, () => undefined);
    this.root = root;
  }

  attach(): void {
    document.body.appendChild(this.root);
  }

  detach(): void {
    this.root.remove();
  }

  setVisible(v: boolean): void {
    this.root.style.display = v ? 'block' : 'none';
  }

  read(): InputVirtual | null {
    const s = this.state;
    if (!s.left && !s.right && !s.gas && !s.brake && !this.camPressed) return null;
    const cam = this.camPressed;
    this.camPressed = false;
    return { steer: (s.right ? 1 : 0) - (s.left ? 1 : 0), throttle: s.gas ? 1 : 0, brake: s.brake ? 1 : 0, cameraToggle: cam };
  }
}
