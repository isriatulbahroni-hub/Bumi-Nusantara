import type { VehicleSpec } from './spec';

export const IDLE_RPM = 900;
export const REDLINE_RPM = 7000;
const UPSHIFT_RPM = 6200;
const DOWNSHIFT_RPM = 2600;
const SHIFT_COOLDOWN_S = 0.35;

export interface DrivetrainOutput {
  /** Gaya dorong total pada roda penggerak (N), sudah termasuk tanda arah. */
  engineForce: number;
  rpm: number;
  /** 1..n maju, 0 = netral, -1 = mundur. */
  gear: number;
}

export class Drivetrain {
  gear = 1;
  rpm = IDLE_RPM;
  private cooldown = 0;

  constructor(
    private readonly spec: Pick<
      VehicleSpec,
      'powerKw' | 'gearRatios' | 'finalDrive' | 'maxSpeedKmh'
    > & { wheelRadius: number },
  ) {}

  /** Kurva torsi sederhana (0..1) terhadap RPM: puncak di tengah, jatuh dekat redline. */
  static torqueCurve(rpm: number): number {
    const x = (rpm - IDLE_RPM) / (REDLINE_RPM - IDLE_RPM);
    const c = Math.max(0, Math.min(1, x));
    return 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, c * 1.25)) - 0.2 * c * c;
  }

  update(
    dt: number,
    speedMs: number,
    throttle: number,
    brake: number,
    hasFuel: boolean,
  ): DrivetrainOutput {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const forwardSpeed = speedMs;

    // Mundur: rem ditekan pada kecepatan hampir nol dan gas tidak ditekan.
    if (this.gear !== -1 && brake > 0.5 && throttle < 0.05 && forwardSpeed < 0.8) {
      this.gear = -1;
    } else if (this.gear === -1 && throttle > 0.5 && forwardSpeed > -0.8) {
      this.gear = 1;
    }

    const reversing = this.gear === -1;
    const ratios = this.spec.gearRatios;
    const idx = Math.max(0, Math.min(ratios.length - 1, Math.abs(this.gear) - 1));
    const ratio = (reversing ? 3.2 : (ratios[idx] ?? 1)) * this.spec.finalDrive;
    const wheelRpm = (Math.abs(forwardSpeed) / (2 * Math.PI * this.spec.wheelRadius)) * 60;
    this.rpm = Math.max(IDLE_RPM, Math.min(REDLINE_RPM, wheelRpm * ratio));

    if (!reversing && this.cooldown <= 0) {
      if (this.rpm > UPSHIFT_RPM && this.gear < ratios.length) {
        this.gear += 1;
        this.cooldown = SHIFT_COOLDOWN_S;
      } else if (this.rpm < DOWNSHIFT_RPM && this.gear > 1) {
        this.gear -= 1;
        this.cooldown = SHIFT_COOLDOWN_S;
      }
    }

    const drive = reversing ? brake : throttle;
    let force = 0;
    if (hasFuel && drive > 0) {
      const powerW = this.spec.powerKw * 1000;
      const omega = (Math.max(this.rpm, IDLE_RPM) * 2 * Math.PI) / 60;
      const torque = (powerW / omega) * Drivetrain.torqueCurve(this.rpm) * 1.6;
      force = ((torque * ratio) / this.spec.wheelRadius) * drive;
      // Batas kecepatan: dorongan memudar mendekati maxSpeed.
      const limit = this.spec.maxSpeedKmh / 3.6;
      const frac = Math.abs(forwardSpeed) / limit;
      if (frac >= 1) force = 0;
      else if (frac > 0.9) force *= (1 - frac) / 0.1;
      if (reversing) force = -Math.min(Math.abs(force), 6000);
    }
    return { engineForce: force, rpm: this.rpm, gear: this.gear };
  }
}
