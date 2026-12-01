import {
  CHUNK_SIZE_M,
  EventBus,
  createMockServices,
  type GameConfig,
  type GameContext,
  type GameEvents,
  type QualityPreset,
} from '@bumi/core';
import { PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { FallbackChunkSource, HttpChunkSource, TiledFixtureChunkSource } from './chunk-source';
import { lodConfig } from './lod';
import { WorldRuntime } from './module';

/**
 * Harness mandiri A3. Kamera bebas: seret mouse untuk menoleh, WASD gerak, Q/E turun/naik, Shift cepat.
 * Parameter URL: ?q=low|medium|high, ?src=http (pakai chunk nyata dari /chunks; bawaan: fixture berubin).
 */
function el<T extends HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Elemen #${id} tidak ada`);
  return e as T;
}

const params = new URLSearchParams(location.search);
const qParam = params.get('q');
let quality: QualityPreset = qParam === 'low' || qParam === 'high' ? qParam : 'medium';

const canvas = el<HTMLCanvasElement>('game');
const renderer = new WebGLRenderer({ canvas, antialias: quality !== 'low' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality === 'low' ? 1 : 2));
const scene = new Scene();
const camera = new PerspectiveCamera(60, 1, 0.5, lodConfig(quality).radius * CHUNK_SIZE_M);
camera.position.set(0, 220, 0);

const resize = (): void => {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
};
window.addEventListener('resize', resize);
resize();

const config: GameConfig = {
  quality,
  language: 'id',
  env: 'development',
  chunkBaseUrl: '/chunks',
};
const bus = new EventBus<GameEvents>();
const mocks = createMockServices();
const ctx: GameContext = {
  renderer,
  scene,
  camera,
  bus,
  config,
  world: mocks.world,
  vehicle: mocks.vehicle,
  game: mocks.game,
  net: mocks.net,
  npc: mocks.npc,
  geo: mocks.geo,
  api: mocks.api,
};

const source =
  params.get('src') === 'http'
    ? new HttpChunkSource(config.chunkBaseUrl)
    : new FallbackChunkSource(new HttpChunkSource(config.chunkBaseUrl), new TiledFixtureChunkSource());
const world = new WorldRuntime({ source });
world.service.onRebase(({ shift }) => {
  camera.position.add(new Vector3(shift.x, shift.y, shift.z));
});

// ---------- kontrol ----------
let yaw = 0;
let pitch = -0.35;
let dragging = false;
const keys = new Set<string>();
canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointerup', () => {
  dragging = false;
});
canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  yaw -= e.movementX * 0.003;
  pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * 0.003));
});
window.addEventListener('keydown', (e) => keys.add(e.key.toLowerCase()));
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

const hourInput = el<HTMLInputElement>('hour');
const dayInput = el<HTMLInputElement>('day');
const autoInput = el<HTMLInputElement>('auto');
const qualitySelect = el<HTMLSelectElement>('quality');
const statsEl = el<HTMLElement>('stats');
qualitySelect.value = quality;
qualitySelect.addEventListener('change', () => {
  const v = qualitySelect.value;
  quality = v === 'low' || v === 'high' ? v : 'medium';
  config.quality = quality;
  camera.far = lodConfig(quality).radius * CHUNK_SIZE_M;
  camera.updateProjectionMatrix();
});

function moveCamera(dt: number): void {
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  const fast = keys.has('shift') ? 10 : 1;
  const v = 40 * fast * dt;
  const dir = new Vector3();
  camera.getWorldDirection(dir);
  const right = new Vector3().crossVectors(dir, new Vector3(0, 1, 0)).normalize();
  if (keys.has('w')) camera.position.addScaledVector(dir, v);
  if (keys.has('s')) camera.position.addScaledVector(dir, -v);
  if (keys.has('d')) camera.position.addScaledVector(right, v);
  if (keys.has('a')) camera.position.addScaledVector(right, -v);
  if (keys.has('e')) camera.position.y += v;
  if (keys.has('q')) camera.position.y -= v;
}

let last = performance.now();
let cpuMs = 0;
let fps = 60;

function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  fps += (1 / Math.max(dt, 1e-4) - fps) * 0.05;
  const t0 = performance.now();
  moveCamera(dt);
  if (autoInput.checked) {
    let h = Number(hourInput.value) + dt * 0.2;
    if (h >= 24) {
      h -= 24;
      dayInput.value = String(Number(dayInput.value) + 1);
    }
    hourInput.value = String(h);
  }
  bus.emit('time:tick', { day: Number(dayInput.value), hour: Number(hourInput.value) });
  world.update(dt);
  renderer.render(scene, camera);
  cpuMs += (performance.now() - t0 - cpuMs) * 0.1;
  requestAnimationFrame(frame);
}

void world.init(ctx).then(() => {
  requestAnimationFrame(frame);
});

setInterval(() => {
  const info = renderer.info;
  const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  const s = world.stats();
  const lines = [
    `fps ${fps.toFixed(0)}  cpu ${cpuMs.toFixed(1)} ms/frame`,
    `draw call ${info.render.calls}  segitiga ${info.render.triangles}`,
    `geometri ${info.memory.geometries}  tekstur ${info.memory.textures}`,
    mem ? `heap JS ${(mem.usedJSHeapSize / 1048576).toFixed(0)} MB` : 'heap JS tidak tersedia',
    `chunk: ${s.loaded} dimuat, ${s.loading} diunduh, ${s.queued} antre`,
    `jam ${Number(hourInput.value).toFixed(1)}  hari ${dayInput.value}`,
    `origin ${world.service.origin.x.toFixed(0)}, ${world.service.origin.y.toFixed(0)}`,
  ];
  statsEl.textContent = lines.join('\n');
}, 250);
