// Daftar node, mesh, dan material sebuah GLB (tanpa dependensi).
// Pakai: node packages/vehicle/scripts/list-glb-nodes.mjs [berkas.glb] > glb-nodes.txt
// Kolom `three` = nama setelah disanitasi three.js (spasi jadi _, karakter [ ] . : / dibuang).
// Nama itulah yang dipakai di `NodeOverrides`.
import { readFileSync } from 'node:fs';
import console from 'node:console';
import process from 'node:process';

const file = process.argv[2] ?? 'assets/models/mobil-bugatti-chiron.glb';
const buf = readFileSync(file);
if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${file} bukan GLB`);
const jsonLen = buf.readUInt32LE(12);
if (buf.readUInt32LE(16) !== 0x4e4f534a) throw new Error('chunk pertama bukan JSON');
const gltf = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));

const sanitize = (n) => n.replace(/\s/g, '_').replace(/[[\].:/]/g, '');
const nodes = gltf.nodes ?? [];
const meshes = gltf.meshes ?? [];
const materials = gltf.materials ?? [];

console.log(`# ${file}`);
console.log(`# node: ${nodes.length}, mesh: ${meshes.length}, material: ${materials.length}\n`);

const seen = new Set();
function walk(i, depth) {
  if (seen.has(i)) return;
  seen.add(i);
  const n = nodes[i];
  const raw = n.name ?? '(tanpa nama)';
  let extra = '';
  if (n.mesh !== undefined) {
    const m = meshes[n.mesh];
    const mats = [...new Set((m.primitives ?? []).map((p) => materials[p.material]?.name ?? '(tanpa material)'))];
    extra = `  [mesh ${m.name ?? n.mesh}; material: ${mats.join(', ')}]`;
  }
  const t = n.translation ? `  t=${n.translation.map((v) => v.toFixed(3)).join(',')}` : '';
  console.log(`${'  '.repeat(depth)}${raw}  (three: ${sanitize(raw)})${t}${extra}`);
  for (const c of n.children ?? []) walk(c, depth + 1);
}
for (const s of gltf.scenes ?? []) for (const r of s.nodes ?? []) walk(r, 0);

console.log('\n# Material');
materials.forEach((m, i) => console.log(`${i}: ${m.name ?? '(tanpa nama)'}`));
