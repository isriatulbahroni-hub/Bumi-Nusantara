# A4: Kendaraan (Tahap 1)

Kamu A4 untuk proyek Bumi Nusantara. Baca docs/DESIGN.md (bagian 5 dan 10), docs/ARCHITECTURE.md (bagian 3 dan 4), docs/AGENTS.md, dan `assets/source/README.md` (daftar properti kontrol `CAR_CTRL` mobil Chiron). Prasyarat: A1 sudah di-merge.

## Kamu memiliki
`packages/vehicle/**` dan `docs/modules/vehicle.md`.

## Tujuan
Implementasi nyata `IVehicleService`: mobil yang enak dikemudikan di dunia nyata, dengan bensin dan kontrol HP/desktop.

## Tugas
1. **Model**: muat `assets/models/mobil-bugatti-chiron.glb`. GLB bersifat statis (driver Blender, cat berbutir, clearcoat, dan halo neon tidak ikut). Jalankan skrip yang mendaftar nama node/material GLB, lalu petakan ke fungsi kendaraan: roda berputar dan berbelok, setir, pintu (rotasi pada engsel), lampu depan, lampu rem, lampu sein/hazard berkedip, neon bila ada. Buat ulang material yang hilang secara prosedural di Three.js.
2. **Data-driven**: `VehicleSpec` (JSON) berisi model, massa, daya, kapasitas bensin, konsumsi, parameter suspensi, `displayName`. Semua nama merek hanya ada di berkas spec. Sediakan spec Chiron dan minimal tiga kendaraan umum prosedural sederhana (hatchback, pickup, motor) agar ada kendaraan untuk dibeli.
3. **Fisika**: Rapier `DynamicRayCastVehicleController`. Collider medan dari `getChunkCollisionData` (grid tinggi) dan bangunan dari footprint, dibangun saat `chunk:loaded` dan dibuang saat `chunk:unloaded`. Traksi per `SurfaceType` dari `sampleGround`. Transmisi otomatis, rem, rem tangan.
4. **Bensin**: konsumsi dari gas dan kecepatan; `refuel(h, liters)`; event ke gameplay saat bensin menipis atau habis. Pembayaran bukan urusanmu (A5/A6).
5. **Kontrol**: keyboard, gamepad, dan sentuh. Kontrol sentuh dimiliki UI (A7) dan datang lewat event `input:virtual`; kamu hanya mengonsumsinya. Juga opsi kemiringan perangkat.
6. **Kamera**: kejar (chase), kap mesin, kokpit, orbit. Transisi halus; tidak menembus bangunan.
7. **Audio**: suara mesin WebAudio sintetis berdasarkan RPM, ban berdecit, angin, klakson.
8. **Floating origin**: patuhi rebase dari core tanpa teleport fisika (geser semua body).
9. **Harness**: `packages/vehicle/dev.html` dengan medan datar dan mock dunia dari core; kemudian uji di dunia nyata saat A3 selesai.

## Kriteria selesai
- Mobil stabil di kecepatan sampai 200 km/jam di jalan lurus dan bisa menikung tanpa meledak/menembus tanah; tes otomatis untuk kestabilan.
- Bensin berkurang wajar dan `refuel` bekerja; event dikirim dengan benar.
- Berfungsi dengan keyboard, gamepad, dan input virtual.
- Dokumen modul: cara menjalankan, format `VehicleSpec`, peta node GLB, keterbatasan. Catat bahwa Chiron adalah merek dagang nyata dan nama tampilan bisa diganti di spec.
