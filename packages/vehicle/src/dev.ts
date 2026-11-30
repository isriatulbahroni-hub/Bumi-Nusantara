import { EventBus, createMockServices } from '@bumi/core';
import type { GameConfig, GameContext, GameEvents } from '@bumi/core';
import {
  AmbientLight,
  Color,
  DirectionalLight,
  Fog,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from 'three';
import { VehicleRuntime } from './service';

/** Harness mandiri: dunia mock datar + jalan, hanya modul kendaraan. Kontrol: WASD/panah, Spasi, H, C, Q/E/X/L/O/N. */
async function main(): Promise<void> {
  const canvas = document.getElementById('game');
  const hud = document.getElementById('hud');
  if (!(canvas instanceof HTMLCanvasElement) || !hud) throw new Error('Elemen halaman tidak ditemukan');

  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const camera = new PerspectiveCamera(60, 1, 0.1, 3000);
  const resize = (): void => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();

  const scene = new Scene();
  scene.background = new Color(0x9ec8e0);
  scene.fog = new Fog(0x9ec8e0, 120, 1500);
  scene.add(new AmbientLight(0xffffff, 0.8));
  const sun = new DirectionalLight(0xffffff, 1.4);
  sun.position.set(80, 120, 40);
  scene.add(sun);
  const ground = new Mesh(new PlaneGeometry(8000, 8000), new MeshStandardMaterial({ color: 0x4c8a4a }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  const road = new Mesh(new PlaneGeometry(4000, 10), new MeshStandardMaterial({ color: 0x3a3d42 }));
  road.rotation.x = -Math.PI / 2;
  road.position.y = 0.02;
  scene.add(road);

  const mocks = createMockServices();
  const config: GameConfig = { quality: 'high', language: 'id', env: 'development', chunkBaseUrl: '/chunks' };
  const ctx: GameContext = {
    renderer,
    scene,
    camera,
    bus: new EventBus<GameEvents>(),
    config,
    world: mocks.world,
    vehicle: mocks.vehicle,
    game: mocks.game,
    net: mocks.net,
    npc: mocks.npc,
    geo: mocks.geo,
    api: mocks.api,
  };

  const runtime = new VehicleRuntime({ touchPad: true });
  await runtime.init(ctx);

  let last = performance.now();
  const frame = (now: number): void => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    mocks.game.advance(dt);
    runtime.update(dt);
    renderer.render(scene, camera);
    const e = runtime.debugEntity('veh-1');
    if (e) {
      const p = e.pose();
      hud.textContent = [
        `${e.spec.displayName}`,
        `${(p.forwardSpeed * 3.6).toFixed(0)} km/jam  gigi ${e.gear}  ${e.rpm.toFixed(0)} rpm`,
        `bensin ${e.fuel.liters.toFixed(1)} / ${e.fuel.capacity} L`,
        `roda menyentuh ${p.wheelsInContact}`,
        ...(runtime.reports.get(e.spec.id) ?? ['memuat model...']),
      ].join('\n');
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

main().catch((err: unknown) => {
  console.error(err);
});
