import {
  AdditiveBlending,
  Box3,
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
} from 'three';
import type { Material, Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ROOT_PATH, applyOverrides, buildNodeMap, childPath } from './glb-map';
import type { BucketKey, NodeInfo, NodeMap, NodeOverrides, Side, WheelSlot } from './glb-map';

/**
 * Model kendaraan dari GLB. GLB bersifat statis, jadi semua gerakan dibuat di sini:
 * roda (putar + belok), setir, pintu (engsel), lampu (emissive), sein/hazard (kedip), neon (prosedural),
 * dan cat (MeshPhysicalMaterial dengan clearcoat).
 *
 * Konvensi: GLB dari Blender menghadap +Z, kiri = +X, atas = +Y. Dunia game: maju = -Z (lihat docs).
 * `modelForward` ('+z' bawaan) menentukan apakah wrapper diputar 180 derajat.
 */

export interface VisualState {
  /** m/s, positif = maju. */
  speed: number;
  /** Radian, positif = belok kiri. */
  steer: number;
  brake: boolean;
  headlights: boolean;
  hazard: boolean;
  turnLeft: boolean;
  turnRight: boolean;
  /** Target bukaan pintu 0..1 (dihaluskan di dalam). */
  doorLeft: number;
  doorRight: number;
  neon: boolean;
}

export const IDLE_VISUAL: VisualState = {
  speed: 0,
  steer: 0,
  brake: false,
  headlights: false,
  hazard: false,
  turnLeft: false,
  turnRight: false,
  doorLeft: 0,
  doorRight: 0,
  neon: false,
};

export interface LoadOptions {
  overrides?: NodeOverrides;
  /** Warna cat (CSS), mis. '#112233'. */
  paint?: string;
  neonColor?: string;
  modelForward?: '+z' | '-z';
  /** Berapa kali sudut roda setir mengikuti sudut roda depan. */
  steerWheelRatio?: number;
  /** Bukaan pintu maksimum (radian). */
  maxDoorAngle?: number;
}

export interface VehicleModel {
  root: Group;
  map: NodeMap;
  /** Ringkasan untuk log dev: yang ditemukan, yang hilang, jari-jari roda. */
  report: string[];
  update(dt: number, state: VisualState): void;
  setPaint(color: string): void;
  dispose(): void;
}

interface WheelRig {
  steerPivot: Group;
  spinPivot: Group;
  radius: number;
  steers: boolean;
}
interface DoorRig {
  pivot: Group;
  sign: number;
  open: number;
}
interface LightRig {
  mats: MeshStandardMaterial[];
}

function indexNodes(scene: Object3D): { infos: NodeInfo[]; byPath: Map<string, Object3D> } {
  const infos: NodeInfo[] = [];
  const byPath = new Map<string, Object3D>();
  const walk = (o: Object3D, parentPath: string, idx: number): void => {
    const path = childPath(parentPath, o.name, idx);
    infos.push({ path, name: o.name });
    byPath.set(path, o);
    o.children.forEach((c, i) => walk(c, path, i));
  };
  scene.children.forEach((c, i) => walk(c, ROOT_PATH, i));
  return { infos, byPath };
}

function collectMeshes(objs: Object3D[]): Mesh[] {
  const out: Mesh[] = [];
  for (const o of objs) {
    o.traverse((c) => {
      if (c instanceof Mesh) out.push(c);
    });
  }
  return out;
}

function unionBox(objs: Object3D[]): Box3 {
  const box = new Box3();
  for (const o of objs) box.union(new Box3().setFromObject(o));
  return box;
}

/** Gandakan material standar per mesh agar mengubah emissive satu lampu tidak menyentuh bagian lain. */
function ownStandardMaterials(meshes: Mesh[]): MeshStandardMaterial[] {
  const out: MeshStandardMaterial[] = [];
  const own = (mat: Material): Material => {
    if (mat instanceof MeshStandardMaterial) {
      const copy = mat.clone();
      out.push(copy);
      return copy;
    }
    return mat;
  };
  for (const m of meshes) {
    m.material = Array.isArray(m.material) ? m.material.map(own) : own(m.material);
  }
  return out;
}

function lightRig(objs: Object3D[], emissive: string): LightRig {
  const mats = ownStandardMaterials(collectMeshes(objs));
  for (const m of mats) {
    m.emissive = new Color(emissive);
    m.emissiveIntensity = 0;
  }
  return { mats };
}

function setIntensity(rig: LightRig, value: number): void {
  for (const m of rig.mats) m.emissiveIntensity = value;
}

function makeNeon(box: Box3, color: string): Mesh {
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  let map: CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const g = canvas.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(64, 64, 8, 64, 64, 64);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
      map = new CanvasTexture(canvas);
    }
  }
  const mat = new MeshBasicMaterial({
    color: new Color(color),
    transparent: true,
    opacity: 0.55,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  if (map) mat.map = map;
  const mesh = new Mesh(new PlaneGeometry(size.x * 1.35, size.z * 1.35), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(center.x, box.min.y + 0.03, center.z);
  mesh.visible = false;
  mesh.name = 'procedural-neon';
  return mesh;
}

function pivotAt(parent: Object3D, position: Vector3, children: Object3D[]): Group {
  const pivot = new Group();
  pivot.position.copy(position);
  parent.add(pivot);
  pivot.updateWorldMatrix(true, false);
  for (const c of children) pivot.attach(c);
  return pivot;
}

/** Pasang rig gerak ke scene GLB yang sudah dimuat. Dipisah dari loader agar bisa dipakai di uji/harness. */
export function rigGlbScene(scene: Object3D, opts: LoadOptions = {}): VehicleModel {
  scene.updateMatrixWorld(true);
  const { infos, byPath } = indexNodes(scene);
  let map = buildNodeMap(infos);
  if (opts.overrides) map = applyOverrides(map, opts.overrides, infos);

  const nodes = (key: BucketKey): Object3D[] =>
    (map.parts[key] ?? []).map((p) => byPath.get(p)).filter((o): o is Object3D => o !== undefined);

  const report: string[] = [`node GLB: ${infos.length}`];
  const wholeBox = unionBox(scene.children);

  // Roda: pivot belok (Y) membungkus pivot putar (X), keduanya di pusat roda.
  const wheels: WheelRig[] = [];
  for (const slot of ['FL', 'FR', 'RL', 'RR'] as WheelSlot[]) {
    const objs = nodes(`wheel:${slot}`);
    if (objs.length === 0) continue;
    const box = unionBox(objs);
    const center = box.getCenter(new Vector3());
    const height = box.getSize(new Vector3()).y;
    const radius = height > 0.1 ? height / 2 : 0.35;
    const steerPivot = pivotAt(scene, center, []);
    const spinPivot = new Group();
    steerPivot.add(spinPivot);
    spinPivot.updateWorldMatrix(true, false);
    for (const o of objs) spinPivot.attach(o);
    wheels.push({ steerPivot, spinPivot, radius, steers: slot === 'FL' || slot === 'FR' });
    report.push(`roda ${slot}: jari-jari ${radius.toFixed(3)} m`);
  }

  // Setir: putar di sekitar sumbu Z lokal (pendekatan; kolom setir miring tidak dihitung).
  const steerObjs = nodes('steer');
  const steerWheel = steerObjs.length > 0 ? pivotAt(scene, unionBox(steerObjs).getCenter(new Vector3()), steerObjs) : null;

  // Pintu: engsel di tepi depan sisi luar, buka ke luar.
  const doors: Record<Side, DoorRig | null> = { L: null, R: null };
  for (const side of ['L', 'R'] as Side[]) {
    const objs = nodes(`door:${side}`);
    if (objs.length === 0) continue;
    const box = unionBox(objs);
    const center = box.getCenter(new Vector3());
    const sign = Math.sign(center.x) || (side === 'L' ? 1 : -1);
    const hinge = new Vector3(sign > 0 ? box.max.x : box.min.x, center.y, box.max.z);
    doors[side] = { pivot: pivotAt(scene, hinge, objs), sign, open: 0 };
  }

  const head = lightRig(nodes('head'), '#fff2cc');
  const brake = lightRig(nodes('brake'), '#ff1a1a');
  const turnL = lightRig(nodes('turn:L'), '#ffa000');
  const turnR = lightRig(nodes('turn:R'), '#ffa000');

  // Cat: material badan diganti MeshPhysicalMaterial dengan clearcoat (cat berbutir/clearcoat Blender tidak ikut GLB).
  const paintMats: MeshPhysicalMaterial[] = [];
  for (const mesh of collectMeshes(nodes('body'))) {
    const swap = (mat: Material): Material => {
      if (mat instanceof MeshStandardMaterial && !mat.transparent) {
        const p = new MeshPhysicalMaterial({
          color: mat.color.clone(),
          map: mat.map,
          normalMap: mat.normalMap,
          metalness: 0.85,
          roughness: 0.28,
          clearcoat: 1,
          clearcoatRoughness: 0.04,
        });
        paintMats.push(p);
        return p;
      }
      return mat;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  }
  const setPaint = (color: string): void => {
    for (const p of paintMats) p.color.set(color);
  };
  if (opts.paint) setPaint(opts.paint);

  const neon = makeNeon(wholeBox, opts.neonColor ?? '#22d3ee');
  scene.add(neon);

  const root = new Group();
  root.name = 'vehicle-model';
  if ((opts.modelForward ?? '+z') === '+z') scene.rotation.y = Math.PI;
  root.add(scene);

  report.push(`pintu: ${(['L', 'R'] as Side[]).filter((s) => doors[s]).join('') || 'tidak ada'}`);
  report.push(`cat: ${paintMats.length} material diganti`);
  report.push(map.missing.length > 0 ? `HILANG: ${map.missing.join(', ')} (pakai overrides)` : 'semua bagian wajib ditemukan');

  const ratio = opts.steerWheelRatio ?? 4;
  const maxDoor = opts.maxDoorAngle ?? 1.1;
  let t = 0;

  const update = (dt: number, s: VisualState): void => {
    t += dt;
    for (const w of wheels) {
      w.spinPivot.rotation.x = (w.spinPivot.rotation.x + (s.speed * dt) / w.radius) % (Math.PI * 2);
      w.steerPivot.rotation.y = w.steers ? s.steer : 0;
    }
    if (steerWheel) steerWheel.rotation.z = -s.steer * ratio;

    const k = Math.min(1, dt * 4);
    for (const side of ['L', 'R'] as Side[]) {
      const d = doors[side];
      if (!d) continue;
      const target = side === 'L' ? s.doorLeft : s.doorRight;
      d.open += (target - d.open) * k;
      d.pivot.rotation.y = -d.sign * maxDoor * d.open;
    }

    const blink = Math.floor(t * 3) % 2 === 0;
    setIntensity(head, s.headlights ? 3 : 0);
    setIntensity(brake, s.brake ? 4 : s.headlights ? 1.2 : 0);
    setIntensity(turnL, (s.turnLeft || s.hazard) && blink ? 4 : 0);
    setIntensity(turnR, (s.turnRight || s.hazard) && blink ? 4 : 0);

    neon.visible = s.neon;
    if (s.neon && neon.material instanceof MeshBasicMaterial) neon.material.opacity = 0.45 + 0.1 * Math.sin(t * 3);
  };

  const dispose = (): void => {
    scene.traverse((c) => {
      if (c instanceof Mesh) c.geometry.dispose();
    });
    for (const m of paintMats) m.dispose();
    for (const rig of [head, brake, turnL, turnR]) for (const m of rig.mats) m.dispose();
    neon.geometry.dispose();
    if (neon.material instanceof MeshBasicMaterial) {
      neon.material.map?.dispose();
      neon.material.dispose();
    }
  };

  return { root, map, report, update, setPaint, dispose };
}

export async function loadGlbModel(url: string, opts: LoadOptions = {}): Promise<VehicleModel> {
  const gltf = await new GLTFLoader().loadAsync(url);
  return rigGlbScene(gltf.scene, opts);
}
