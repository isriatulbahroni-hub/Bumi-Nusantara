import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import type { BufferGeometry } from 'three';
import type { VehicleSpec } from './spec';

export type ProceduralBody = 'hatchback' | 'pickup' | 'motorbike';

/**
 * Model prosedural. Node diberi nama yang dikenali `glb-map` (Body, Wheel_FL, Headlight_L, Taillight_L, Turn_L),
 * jadi `rigGlbScene` bisa memutar roda, menyalakan lampu, dan mengecat tanpa kode khusus.
 * Ruang model: depan = -Z, kiri = -X, titik asal di tanah di antara roda.
 */
export function buildProceduralScene(spec: VehicleSpec, body: ProceduralBody, color: string): Group {
  const g = new Group();
  g.name = `procedural-${body}`;
  const L = spec.chassisHalf.z * 2;
  const W = spec.chassisHalf.x * 2;

  const paint = (): MeshStandardMaterial => new MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.45 });
  const dark = (): MeshStandardMaterial => new MeshStandardMaterial({ color: 0x15181c, roughness: 0.9 });
  const glass = (): MeshStandardMaterial =>
    new MeshStandardMaterial({ color: 0x1b2a3a, metalness: 0.2, roughness: 0.15, transparent: true, opacity: 0.8 });

  const add = (geo: BufferGeometry, mat: MeshStandardMaterial, name: string, x: number, y: number, z: number): Mesh => {
    const m = new Mesh(geo, mat);
    m.name = name;
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  const box = (w: number, h: number, l: number): BoxGeometry => new BoxGeometry(w, h, l);

  const lamp = (name: string, x: number, y: number, z: number, hex: number, size = 0.18): void => {
    add(box(size * 1.4, size, 0.06), new MeshStandardMaterial({ color: hex, emissive: 0x000000 }), name, x, y, z);
  };

  const clearance = 0.28;
  if (body === 'hatchback') {
    add(box(W * 0.95, 0.6, L), paint(), 'Body', 0, clearance + 0.3, 0);
    add(box(W * 0.85, 0.5, L * 0.55), glass(), 'Glass_cabin', 0, clearance + 0.85, L * 0.05);
    add(box(W * 0.8, 0.06, L * 0.5), paint(), 'Body_roof', 0, clearance + 1.13, L * 0.05);
  } else if (body === 'pickup') {
    add(box(W * 0.95, 0.75, L), paint(), 'Body', 0, clearance + 0.38, 0);
    add(box(W * 0.9, 0.65, L * 0.38), glass(), 'Glass_cab', 0, clearance + 1.05, -L * 0.17);
    add(box(W * 0.85, 0.06, L * 0.36), paint(), 'Body_roof', 0, clearance + 1.4, -L * 0.17);
    // bak terbuka: dinding samping dan belakang
    add(box(0.08, 0.35, L * 0.42), paint(), 'Body_bed_L', -W * 0.45, clearance + 0.92, L * 0.28);
    add(box(0.08, 0.35, L * 0.42), paint(), 'Body_bed_R', W * 0.45, clearance + 0.92, L * 0.28);
    add(box(W * 0.9, 0.35, 0.08), paint(), 'Body_bed_tail', 0, clearance + 0.92, L * 0.49);
  } else {
    add(box(0.22, 0.35, L * 0.55), paint(), 'Body', 0, 0.62, 0.05);
    add(box(0.26, 0.2, 0.5), paint(), 'Body_tank', 0, 0.9, -0.25);
    add(box(0.28, 0.1, 0.55), dark(), 'Seat', 0, 0.85, 0.35);
    add(box(0.7, 0.05, 0.06), dark(), 'Handlebar', 0, 1.05, -0.5);
  }

  // Lampu dan sein.
  const front = -L / 2;
  const rear = L / 2;
  const lx = body === 'motorbike' ? 0.08 : W * 0.32;
  const ly = body === 'motorbike' ? 0.85 : clearance + 0.5;
  lamp('Headlight_L', -lx, ly, front, 0xffffee);
  lamp('Headlight_R', lx, ly, front, 0xffffee);
  lamp('Taillight_L', -lx, ly, rear, 0x990000);
  lamp('Taillight_R', lx, ly, rear, 0x990000);
  const tx = body === 'motorbike' ? 0.25 : W * 0.46;
  lamp('Turn_L', -tx, ly - 0.08, front, 0xaa6600, 0.12);
  lamp('Turn_R', tx, ly - 0.08, front, 0xaa6600, 0.12);

  // Roda: tiap roda satu grup (ban + pelek bergaris agar putarannya terlihat).
  for (const w of spec.wheels) {
    const slot = `${w.z > 0 ? 'F' : 'R'}${w.x <= 0 ? 'L' : 'R'}`;
    const wheel = new Group();
    wheel.name = `Wheel_${slot}`;
    const width = body === 'motorbike' ? 0.14 : 0.24;
    const tireGeo = new CylinderGeometry(w.radius, w.radius, width, 20);
    tireGeo.rotateZ(Math.PI / 2);
    const tire = new Mesh(tireGeo, dark());
    tire.name = 'Tire';
    wheel.add(tire);
    const rim = new Mesh(
      new BoxGeometry(width * 1.05, w.radius * 1.3, w.radius * 0.28),
      new MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.8, roughness: 0.3 }),
    );
    rim.name = 'Rim';
    wheel.add(rim);
    // Spec: depan = +z; ruang model: depan = -z.
    wheel.position.set(w.x, w.radius, -w.z);
    g.add(wheel);
  }
  return g;
}
