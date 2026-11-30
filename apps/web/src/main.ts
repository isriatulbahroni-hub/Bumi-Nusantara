import './style.css';
import {
  CHUNK_SIZE_M,
  EventBus,
  createMockServices,
  type GameConfig,
  type GameContext,
  type GameEvents,
  type GameModule,
  type QualityPreset,
} from '@bumi/core';
import {
  AmbientLight,
  BoxGeometry,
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
import { createLoadingScreen } from './loading';
import { MODULES } from './modules';
import { loadQuality, pixelRatioFor, saveQuality, viewDistanceChunks } from './quality';

const MAX_DT_S = 0.1;

function buildScene(scene: Scene): Mesh {
  scene.background = new Color(0x9ec8e0);
  scene.fog = new Fog(0x9ec8e0, 80, 900);
  scene.add(new AmbientLight(0xffffff, 0.7));
  const sun = new DirectionalLight(0xffffff, 1.2);
  sun.position.set(80, 120, 40);
  scene.add(sun);

  const ground = new Mesh(new PlaneGeometry(4000, 4000), new MeshStandardMaterial({ color: 0x4c8a4a }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const road = new Mesh(new PlaneGeometry(2000, 10), new MeshStandardMaterial({ color: 0x3a3d42 }));
  road.rotation.x = -Math.PI / 2;
  road.position.y = 0.02;
  scene.add(road);

  const car = new Mesh(new BoxGeometry(4.4, 1.3, 1.9), new MeshStandardMaterial({ color: 0x2b5fc4 }));
  car.position.set(0, 0.65, 1.5);
  scene.add(car);
  return car;
}

async function main(): Promise<void> {
  const canvas = document.getElementById('game');
  const loadingRoot = document.getElementById('loading');
  if (!(canvas instanceof HTMLCanvasElement) || !loadingRoot) throw new Error('Elemen halaman tidak ditemukan');

  let quality: QualityPreset = loadQuality();
  const config: GameConfig = {
    quality,
    language: 'id',
    env: import.meta.env.DEV ? 'development' : 'production',
    chunkBaseUrl: import.meta.env.VITE_CHUNK_BASE_URL ?? '/chunks',
  };
  let renderer: WebGLRenderer | null = null;
  const camera = new PerspectiveCamera(60, 1, 0.1, viewDistanceChunks(quality) * CHUNK_SIZE_M);

  const applyQuality = (q: QualityPreset): void => {
    quality = q;
    config.quality = q;
    saveQuality(q);
    camera.far = viewDistanceChunks(q) * CHUNK_SIZE_M;
    camera.updateProjectionMatrix();
    renderer?.setPixelRatio(pixelRatioFor(q));
  };

  const loading = createLoadingScreen(loadingRoot, MODULES, quality, applyQuality);

  try {
    renderer = new WebGLRenderer({ canvas, antialias: quality !== 'low' });
  } catch {
    loading.showError('Perangkat ini tidak mendukung WebGL, jadi dunia tidak dapat ditampilkan.');
    throw new Error('WebGL tidak tersedia');
  }
  renderer.setPixelRatio(pixelRatioFor(quality));

  const resize = (): void => {
    renderer?.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();

  const scene = new Scene();
  const car = buildScene(scene);

  const mocks = createMockServices();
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

  const loaded: GameModule[] = [];
  for (const d of MODULES) {
    loading.setStatus(d.id, 'memuat');
    try {
      const m = d.create();
      await m.init(ctx);
      loaded.push(m);
      loading.setStatus(d.id, d.kind);
    } catch (err) {
      loading.setStatus(d.id, 'gagal');
      loading.showError(`Modul "${d.label}" gagal dimuat.`);
      console.error(`Modul ${d.id} gagal init`, err);
    }
  }

  let last = performance.now();
  let t = 0;
  const frame = (now: number): void => {
    const dt = Math.min((now - last) / 1000, MAX_DT_S);
    last = now;
    t += dt;
    mocks.game.advance(dt);
    for (const m of loaded) m.update(dt);

    // Bila sebuah modul (mis. kendaraan) mengendalikan kamera, kotak placeholder disembunyikan
    // dan kamera orbit bawaan tidak dipakai. Modul menandainya lewat camera.userData.cameraController.
    const cameraTaken = camera.userData['cameraController'] === true;
    car.visible = !cameraTaken;
    if (!cameraTaken) {
      // Kamera mengorbit pelan di sekitar mobil kotak selama layar muat/awal.
      camera.position.set(Math.cos(t * 0.2) * 14, 5, Math.sin(t * 0.2) * 14 + 1.5);
      camera.lookAt(car.position);
    }
    renderer?.render(scene, camera);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  await loading.ready();
  loading.hide();
}

main().catch((err: unknown) => {
  console.error(err);
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err: unknown) => {
      console.warn('Service worker gagal didaftarkan', err);
    });
  });
}
