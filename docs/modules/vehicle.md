# Modul Kendaraan (A4): status sebagian

Tujuan: implementasi nyata `IVehicleService` (mobil dengan fisika, bensin, kamera, kontrol). Lihat docs/status/A4.md untuk apa yang sudah dan belum ada.

## Format `VehicleSpec`
Lihat `src/spec.ts`. Semua nama merek hanya di `displayName`; `id` netral (mis. `premium-chiron`). Chiron adalah merek dagang nyata, nama tampilan bisa diganti di `src/specs.ts` tanpa menyentuh kode lain. `model` berupa `{type:'glb', url}` atau `{type:'procedural', body, color}`. Konsumsi `consumptionL100` diacu pada 90 km/jam dengan gas sekitar 25 persen.

## Arsitektur
- `src/physics.ts`: dunia Rapier (`@dimforge/rapier3d-compat`), collider medan heightfield per chunk, collider bangunan, lantai datar sementara bila belum ada chunk, `PhysicsVehicle` (raycast vehicle controller). Langkah tetap 1/60 detik.
- `src/buildings.ts`: `buildWallMesh` (dinding bangunan satu chunk menjadi satu trimesh) dan `readFootprints` (membaca footprint dari dunia).
- `src/entity.ts`: `VehicleEntity` = fisika + transmisi + bensin + kontrol. Tanpa Three.js, diuji di Node.
- `src/service.ts`: `VehicleRuntime` = modul sekaligus `IVehicleService`. Saat `init` ia memasang dirinya ke `ctx.vehicle`, mengurus model, kamera, kontrol, audio, dan floating origin.
- `src/model.ts` dan `src/glb-map.ts`: pemuat GLB, peta node, rig gerak (roda, setir, pintu, lampu, sein, neon, cat).
- `src/procedural.ts`: model prosedural hatchback/pickup/motor, diberi nama node yang sama agar memakai rig yang sama.
- `src/audio.ts`: mesin, angin, ban menjerit, klakson (WebAudio, dibuka saat gestur pengguna pertama).
- `src/controls.ts`: keyboard, gamepad, dan tombol sentuh darurat (sementara sampai modul UI/A7 siap).
- `src/dev.ts` + `dev.html`: harness mandiri (`npm run dev -w @bumi/vehicle`, buka `/dev.html`).

## Konvensi
Heading 0 = utara, searah jarum jam; maju = (sin h, 0, -cos h). Rebase origin: `originShift(prev, next)` dari `ctx.world.origin`; semua body fisika, collider medan, dan collider bangunan digeser.

Ruang lokal fisika dan model: depan = -Z, kanan = +X. Yaw badan = -heading. `WheelSpec` menaruh roda depan di z positif; `PhysicsVehicle` membalik tanda z saat membuat roda. GLB dari Blender menghadap +Z (kiri = +X), jadi `rigGlbScene` memutar scene 180 derajat (opsi `modelForward: '+z'`, bawaan).

Kemudi: `ControlState.steer` positif = kanan; sudut roda Rapier positif = kiri, jadi dibalik di `PhysicsVehicle.prestep`. Pada `VisualState.steer` positif = kiri.

Kendali kamera: bila ada pengemudi, modul mengisi `camera.userData.cameraController = true` tiap frame; `apps/web/src/main.ts` lalu tidak memakai orbit bawaannya dan menyembunyikan kotak placeholder (CC-3).

## Collider bangunan (CC-2)
Saat `chunk:loaded`, `VehicleRuntime` memanggil `getChunkBuildingFootprints(id)` pada `ctx.world` (metode `WorldService` milik A3; belum ada di `IWorldService`, jadi dibaca lewat duck typing dan hasilnya kosong bila tidak ada). Dinding semua bangunan satu chunk digabung menjadi satu trimesh: bawah ditanam 1 m di bawah titik terendah cincin, atas = titik tertinggi cincin + `height` (maksimum 500 m). Tanpa atap. Collider dibuang saat `chunk:unloaded` dan digeser saat floating origin pindah. Sinar kamera (`castSegment`) ikut terhalang bangunan, jadi kamera tidak menembusnya.

## Event bensin (CC-1)
Saat bensin menipis atau habis, modul mengirim `vehicle:fuel` `{ handle, status: 'low' | 'empty', liters }` ke bus, lewat cast karena tipenya belum ada di `GameEvents` core. `VehicleRuntime.onFuelStatus(cb)` tetap tersedia dan setara.

## Model GLB dan peta node
1. Daftar node nyata: `npm run glb:nodes -w @bumi/vehicle > glb-nodes.txt` (dari akar repo). Kolom `three:` adalah nama setelah disanitasi three.js.
2. `src/glb-map.ts` mengenali bagian lewat pola nama (Inggris/Indonesia): `wheel:FL|FR|RL|RR`, `door:L|R`, `turn:L|R`, `steer`, `head`, `brake`, `neon`, `body`. Hanya node paling atas yang disimpan; keturunannya ikut bergerak.
3. Bila pola meleset, jangan ubah kode: berikan `opts.overrides`, mis. `{ 'wheel:FL': ['nama_node_persis'] }`. `VehicleModel.report` (juga di konsol: `[kendaraan] premium-chiron: ...`) mencantumkan bagian yang HILANG.
4. Asal GLB tidak diketahui: setelah dimuat, dasar model diletakkan di tanah dan tengahnya di atas titik asal. GLB dibundel Vite lewat `src/assets.ts` (`new URL(...)`), jadi tidak perlu menyalinnya ke folder public.

## Kontrol
WASD/panah: gas, rem/mundur, belok. Spasi: rem tangan. H: klakson. C: ganti kamera (chase, kap, kokpit, orbit). Q/E: sein kiri/kanan. X: hazard. L: lampu depan. O: buka/tutup pintu. N: neon. Gamepad standar: stik kiri, RT gas, LT rem, A rem tangan, B klakson, Y kamera. Perangkat sentuh: tombol darurat kiri, kanan, Rem, Gas, Kamera.

## Uji
`npx vitest run packages/vehicle`: bensin, transmisi, input, kamera, spec, math, pola peta node, model prosedural, mesh dinding bangunan, dan fisika (orientasi heightfield, maju, belok, Chiron stabil di 200 km/jam, kendaraan umum, motor, parkir).

## Belum ada
- Peta node belum dicocokkan dengan nama node GLB Chiron nyata (jalankan `glb:nodes`, lalu setel pola atau `overrides`).
- Collider bangunan belum diuji dengan footprint nyata dan belum ada uji tabrakan.
- Kemiringan sensor (tilt) belum dipasang; mixer sudah mendukung. Tanda sumbu berbeda per perangkat, jadi perlu uji di perangkat.
- Seluruh kode kendaraan belum terbukti jalan di CI.

## Keterbatasan model
- Setir diputar di sumbu Z lokal (kolom setir miring tidak dihitung).
- Kaca dan spion yang berupa saudara (bukan anak) node pintu tidak ikut membuka.
- Pintu diasumsikan berengsel vertikal biasa (bukan gunting/butterfly).
- Tidak ada kompresi Draco/Meshopt; tambahkan decoder bila GLB dikompresi.
- Roda GLB tidak naik-turun mengikuti suspensi (hanya berputar dan berbelok).
- Motor memakai raycast dua roda dengan torsi pemulih roll; belum condong saat berbelok.
