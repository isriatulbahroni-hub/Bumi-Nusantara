import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type PerspectiveCamera,
  type Scene,
} from 'three';
import { skyColors, sunState, weatherAt, weatherTarget, type Weather } from './atmosphere-model';
import { mulberry32 } from './hash';
import type { LodConfig } from './lod';
import type { WorldMaterials } from './materials';

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAG = /* glsl */ `
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform float sunGlow;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float up = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(horizon, zenith, pow(up, 0.55));
  col = mix(col, horizon * 0.7, clamp(-d.y * 5.0, 0.0, 1.0));
  float s = max(dot(d, normalize(sunDir)), 0.0);
  col += sunColor * (pow(s, 900.0) * 3.0 + pow(s, 12.0) * 0.18) * sunGlow;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const RAIN_W = 80;
const RAIN_Y0 = -10;
const RAIN_H = 40;
const RAIN_SPEED = 22;
const SHADOW_HALF = 160;

export interface AtmosphereState {
  day: number;
  hour: number;
  weather: Weather;
  cloud: number;
  rain: number;
}

/** Langit, matahari, bayangan, kabut, hujan, dan lampu malam; semuanya mengikuti jam game. */
export class Atmosphere {
  private readonly sky: Mesh;
  private readonly skyMat: ShaderMaterial;
  private readonly skyGeo: SphereGeometry;
  private readonly sun: DirectionalLight;
  private readonly hemi: HemisphereLight;
  private readonly fog: Fog;
  private readonly rainMesh: LineSegments;
  private readonly rainGeo: BufferGeometry;
  private readonly rainMat: LineBasicMaterial;
  private readonly drops: Float32Array;
  private readonly rainPos: Float32Array;
  private readonly background = new Color();
  private readonly tmp = new Vector3();
  private day = 0;
  private hour = 12;
  private snap = true;
  private weather: Weather = 'cerah';
  private cloud = 0.1;
  private rain = 0;
  private fogScale = 1;

  constructor(
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
    private readonly lod: LodConfig,
    private readonly materials: WorldMaterials,
  ) {
    this.skyGeo = new SphereGeometry(1, 24, 16);
    this.skyMat = new ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: {
        zenith: { value: new Color() },
        horizon: { value: new Color() },
        sunDir: { value: new Vector3(0, 1, 0) },
        sunColor: { value: new Color(1, 1, 1) },
        sunGlow: { value: 1 },
      },
      side: BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    this.sky = new Mesh(this.skyGeo, this.skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1000;
    this.sky.name = 'langit';

    this.sun = new DirectionalLight(0xffffff, 1);
    this.sun.name = 'matahari';
    if (lod.shadows) {
      this.sun.shadow.mapSize.set(lod.shadowMapSize, lod.shadowMapSize);
      const c = this.sun.shadow.camera;
      c.left = -SHADOW_HALF;
      c.right = SHADOW_HALF;
      c.top = SHADOW_HALF;
      c.bottom = -SHADOW_HALF;
      c.near = 1;
      c.far = 700;
      this.sun.shadow.bias = -0.0005;
      this.sun.shadow.normalBias = 0.5;
    }
    this.hemi = new HemisphereLight(0xffffff, 0x2a3320, 0.5);
    this.fog = new Fog(0xffffff, 50, 500);

    const n = Math.max(0, lod.rainDrops);
    this.drops = new Float32Array(n * 3);
    this.rainPos = new Float32Array(n * 6);
    const rnd = mulberry32(0x7a19);
    for (let i = 0; i < n; i++) {
      this.drops[i * 3] = (rnd() - 0.5) * RAIN_W;
      this.drops[i * 3 + 1] = RAIN_Y0 + rnd() * RAIN_H;
      this.drops[i * 3 + 2] = (rnd() - 0.5) * RAIN_W;
    }
    this.rainGeo = new BufferGeometry();
    this.rainGeo.setAttribute('position', new BufferAttribute(this.rainPos, 3));
    this.rainMat = new LineBasicMaterial({
      color: 0xbfd3e6,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.rainMesh = new LineSegments(this.rainGeo, this.rainMat);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    this.rainMesh.name = 'hujan';

    scene.add(this.sky, this.sun, this.sun.target, this.hemi, this.rainMesh);
    scene.fog = this.fog;
  }

  get state(): AtmosphereState {
    return {
      day: this.day,
      hour: this.hour,
      weather: this.weather,
      cloud: this.cloud,
      rain: this.rain,
    };
  }

  setClock(day: number, hour: number): void {
    this.day = day;
    this.hour = hour;
  }

  update(dt: number): void {
    const sun = sunState(this.hour);
    this.weather = weatherAt(this.day, this.hour);
    const target = weatherTarget(this.weather);
    const k = this.snap ? 1 : 1 - Math.exp(-dt / 8);
    this.snap = false;
    this.cloud += (target.cloud - this.cloud) * k;
    this.rain += (target.rain - this.rain) * k;
    this.fogScale += (target.fogScale - this.fogScale) * k;
    const c = skyColors(sun, this.cloud);
    const cam = this.camera;

    // langit
    const u = this.skyMat.uniforms;
    (u['zenith']?.value as Color).setRGB(c.zenith[0], c.zenith[1], c.zenith[2]);
    (u['horizon']?.value as Color).setRGB(c.horizon[0], c.horizon[1], c.horizon[2]);
    (u['sunColor']?.value as Color).setRGB(c.sunColor[0], c.sunColor[1], c.sunColor[2]);
    (u['sunDir']?.value as Vector3).set(sun.dir[0], sun.dir[1], sun.dir[2]);
    if (u['sunGlow']) u['sunGlow'].value = (1 - this.cloud * 0.85) * (sun.elevation > -0.15 ? 1 : 0);
    this.sky.position.copy(cam.position);
    this.sky.scale.setScalar(Math.max(50, cam.far * 0.9));

    // kabut dan latar
    this.fog.color.setRGB(c.fog[0], c.fog[1], c.fog[2]);
    this.fog.far = cam.far * 0.95 * this.fogScale;
    this.fog.near = this.fog.far * 0.2;
    this.background.setRGB(c.horizon[0], c.horizon[1], c.horizon[2]);
    this.scene.background = this.background;

    // cahaya
    this.sun.color.setRGB(c.sunColor[0], c.sunColor[1], c.sunColor[2]);
    this.sun.intensity = c.sunIntensity;
    this.tmp.set(
      Math.round(cam.position.x / 8) * 8,
      Math.round(cam.position.y / 8) * 8,
      Math.round(cam.position.z / 8) * 8,
    );
    this.sun.target.position.copy(this.tmp);
    this.sun.position.set(
      this.tmp.x + sun.dir[0] * 300,
      this.tmp.y + sun.dir[1] * 300,
      this.tmp.z + sun.dir[2] * 300,
    );
    this.sun.target.updateMatrixWorld();
    this.sun.castShadow = this.lod.shadows && sun.daylight > 0.05 && this.cloud < 0.9;
    this.hemi.color.setRGB(c.zenith[0], c.zenith[1], c.zenith[2]);
    this.hemi.groundColor.setRGB(0.12 * sun.daylight + 0.01, 0.14 * sun.daylight + 0.01, 0.1 * sun.daylight + 0.01);
    this.hemi.intensity = Math.max(c.hemiIntensity, 0.12);

    this.materials.setNight(sun.night);
    this.updateRain(dt);
  }

  private updateRain(dt: number): void {
    const n = this.drops.length / 3;
    if (this.rain < 0.02 || n === 0) {
      this.rainMesh.visible = false;
      return;
    }
    this.rainMesh.visible = true;
    this.rainMesh.position.copy(this.camera.position);
    this.rainMat.opacity = 0.15 + 0.4 * this.rain;
    const active = Math.floor(n * this.rain);
    for (let i = 0; i < active; i++) {
      const o = i * 3;
      let y = (this.drops[o + 1] ?? 0) - RAIN_SPEED * dt;
      if (y < RAIN_Y0) y += RAIN_H;
      this.drops[o + 1] = y;
      const x = this.drops[o] ?? 0;
      const z = this.drops[o + 2] ?? 0;
      const p = i * 6;
      this.rainPos[p] = x;
      this.rainPos[p + 1] = y;
      this.rainPos[p + 2] = z;
      this.rainPos[p + 3] = x - 0.12;
      this.rainPos[p + 4] = y + 0.9;
      this.rainPos[p + 5] = z;
    }
    this.rainGeo.setDrawRange(0, active * 2);
    (this.rainGeo.getAttribute('position') as BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.scene.remove(this.sky, this.sun, this.sun.target, this.hemi, this.rainMesh);
    if (this.scene.fog === this.fog) this.scene.fog = null;
    this.skyGeo.dispose();
    this.skyMat.dispose();
    this.rainGeo.dispose();
    this.rainMat.dispose();
    this.sun.shadow.dispose();
  }
}
