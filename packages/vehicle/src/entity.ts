import type { Vec3 } from '@bumi/core';
import { Drivetrain } from './drivetrain';
import { FuelTank } from './fuel';
import type { FuelStatus } from './fuel';
import type { ControlState } from './input';
import { FIXED_DT, PARKED_INPUT } from './physics';
import type { BodyPose, PhysicsVehicle, VehiclePhysics } from './physics';
import type { VehicleSpec } from './spec';

export const IDLE_CONTROLS: ControlState = {
  steer: 0,
  throttle: 0,
  brake: 0,
  handbrake: false,
  horn: false,
  cameraToggle: false,
};

/** Satu kendaraan: fisika + transmisi + bensin + kontrol. Tanpa Three.js, jadi bisa diuji di Node. */
export class VehicleEntity {
  readonly body: PhysicsVehicle;
  readonly drivetrain: Drivetrain;
  readonly fuel: FuelTank;
  occupied = false;
  controls: ControlState = IDLE_CONTROLS;
  /** Pengali traksi permukaan, diperbarui per frame oleh layanan. */
  traction = 1;
  rpm = 0;
  gear = 1;

  constructor(
    readonly handle: string,
    readonly spec: VehicleSpec,
    phys: VehiclePhysics,
    pos: Vec3,
    heading: number,
    fuelFraction = 0.6,
  ) {
    this.body = phys.createVehicle(spec, pos, heading);
    this.drivetrain = new Drivetrain({
      powerKw: spec.powerKw,
      gearRatios: spec.gearRatios,
      finalDrive: spec.finalDrive,
      maxSpeedKmh: spec.maxSpeedKmh,
      wheelRadius: (spec.wheels.find((w) => w.drive) ?? spec.wheels[0])?.radius ?? 0.3,
    });
    this.fuel = new FuelTank(spec, fuelFraction);
  }

  pose(): BodyPose {
    return this.body.pose();
  }

  /** Satu langkah tetap (FIXED_DT): hitung gaya mesin dan rem, lalu kirim ke fisika. Jangan panggil world.step. */
  fixedStep(dt: number = FIXED_DT): FuelStatus | null {
    const pose = this.body.pose();
    if (!this.occupied) {
      this.body.drive({ ...PARKED_INPUT, traction: this.traction });
      this.rpm = 0;
      return null;
    }
    const c = this.controls;
    const out = this.drivetrain.update(dt, pose.forwardSpeed, c.throttle, c.brake, this.fuel.hasFuel);
    this.rpm = out.rpm;
    this.gear = out.gear;
    const reversing = out.gear === -1;
    // Saat mundur, pedal gas berfungsi sebagai rem bila kendaraan masih bergerak mundur.
    let brake = reversing ? c.throttle : c.brake;
    if (c.throttle < 0.02 && brake < 0.02) brake = 0.04; // rem mesin
    this.body.drive({
      engineForce: out.engineForce,
      steer: c.steer,
      brake,
      handbrake: c.handbrake,
      traction: this.traction,
    });
    return this.fuel.consume(dt, pose.forwardSpeed, c.throttle, true);
  }

  dispose(): void {
    this.body.dispose();
  }
}
