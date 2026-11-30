# Modul Kendaraan (A4): status sebagian

Tujuan: implementasi nyata `IVehicleService` (mobil dengan fisika, bensin, kamera, kontrol). Lihat docs/status/A4.md untuk apa yang sudah dan belum ada.

## Format `VehicleSpec`
Lihat `src/spec.ts`. Semua nama merek hanya di `displayName`; `id` netral (mis. `premium-chiron`). Chiron adalah merek dagang nyata, nama tampilan bisa diganti di `src/specs.ts` tanpa menyentuh kode lain. `model` berupa `{type:'glb', url}` atau `{type:'procedural', body, color}`. Konsumsi `consumptionL100` diacu pada 90 km/jam dengan gas sekitar 25 persen.

## Konvensi
Heading 0 = utara, searah jarum jam; maju = (sin h, 0, -cos h). Rebase origin: `originShift(prev, next)` dari `ctx.world.origin`.

GLB dari Blender menghadap +Z (kiri = +X). Karena maju di dunia game adalah -Z, `rigGlbScene` memutar scene 180 derajat (opsi `modelForward: '+z'`, bawaan). `WheelSpec` di `specs.ts` menaruh roda depan di z positif; saat Rapier dihubungkan, samakan dengan konvensi maju = -Z (atau balik tanda z di spec).

## Model GLB dan peta node
1. Daftar node nyata: `npm run glb:nodes -w @bumi/vehicle > glb-nodes.txt` (dari akar repo). Kolom `three:` adalah nama setelah disanitasi three.js.
2. `src/glb-map.ts` mengenali bagian lewat pola nama (Inggris/Indonesia): `wheel:FL|FR|RL|RR`, `door:L|R`, `turn:L|R`, `steer`, `head`, `brake`, `neon`, `body`. Hanya node paling atas yang disimpan; keturunannya ikut bergerak.
3. `src/model.ts`: `loadGlbModel(url, opts)` mengembalikan `VehicleModel` dengan `update(dt, VisualState)`: roda berputar dan berbelok (pivot di pusat roda), setir, pintu (engsel di tepi depan sisi luar), lampu depan/rem/sein/hazard (emissive, kedip 1,5 Hz), neon prosedural (bidang cahaya di bawah mobil), cat `MeshPhysicalMaterial` dengan clearcoat.
4. Bila pola meleset, jangan ubah kode: berikan `opts.overrides`, mis. `{ 'wheel:FL': ['nama_node_persis'] }`. `VehicleModel.report` mencantumkan bagian yang HILANG.

## Uji
`npx vitest run packages/vehicle` (bensin, transmisi, input, kamera, spec, math, pola peta node).

## Belum ada
Peta node terhadap nama GLB nyata (belum dijalankan), fisika Rapier, model prosedural (hatchback/pickup/motor), audio, `VehicleService` asli, `dev.html`. `VEHICLE_MODULE_KIND` tetap `'mock'`.

## Keterbatasan model
- Setir diputar di sumbu Z lokal (kolom setir miring tidak dihitung).
- Kaca dan spion yang berupa saudara (bukan anak) node pintu tidak ikut membuka.
- Pintu diasumsikan berengsel vertikal biasa (bukan gunting/butterfly).
- Tidak ada kompresi Draco/Meshopt; tambahkan decoder bila GLB dikompresi.
- Berkas GLB ada di `assets/models/`; aplikasi web harus menyajikannya di `/models/` (spec memakai `/models/mobil-bugatti-chiron.glb`).
