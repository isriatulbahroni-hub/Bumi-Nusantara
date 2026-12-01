# Usulan Perubahan Kontrak

Hanya Arsitek (lewat A1) yang mengubah `packages/core` dan docs/ARCHITECTURE.md. Agen lain menulis usulan di sini. Tambahkan di bawah; jangan menghapus entri lain.

Format entri:

```
## CC-<nomor>: <judul singkat>
- Dari: A<n>
- Tanggal:
- Masalah:
- Usulan (tanda tangan TypeScript atau skema):
- Dampak ke agen lain:
- Status: usulan | disetujui | ditolak (diisi Arsitek)
```

## CC-1: Event bensin kendaraan
- Dari: A4
- Tanggal: 2026-11-30
- Masalah: tugas A4 meminta event ke gameplay saat bensin menipis atau habis, tetapi `GameEvents` di core tidak punya event kendaraan selain `vehicle:entered` dan `vehicle:exited`.
- Usulan: tambah ke `GameEvents`: `'vehicle:fuel': { handle: VehicleHandle; status: 'low' | 'empty'; liters: number }`.
- Dampak ke agen lain: hanya penambahan. A6 berlangganan untuk peringatan dan panggilan bantuan berbayar. Floating origin tidak butuh event baru: A4 mendeteksi perubahan `ctx.world.origin` tiap frame dan menggeser semua body.
- Status: usulan. Sementara `FuelTank.consume` mengembalikan perubahan status; pengiriman ke bus menunggu keputusan Arsitek.

## CC-2: Footprint bangunan untuk collider kendaraan
- Dari: A4
- Tanggal: 2026-12-01
- Masalah: `IWorldService` hanya memberi tinggi medan lewat `getChunkCollisionData`. Tidak ada cara mengambil footprint bangunan per chunk, jadi kendaraan belum bisa menabrak bangunan.
- Usulan: tambah `getChunkBuildingFootprints(id: ChunkId): { id: BuildingId; ring: Vec3[]; height: number }[]` ke `IWorldService` (koordinat dunia render, cincin tertutup).
- Dampak ke agen lain: A3 (dunia) mengimplementasikan; A4 membuat collider ekstrusi per bangunan.
- Status: usulan.

## CC-3: Kendali kamera oleh modul dan penggantian `ctx.vehicle`
- Dari: A4
- Tanggal: 2026-12-01
- Masalah: `apps/web/src/main.ts` selalu menimpa kamera dengan orbit bawaan setelah `update` modul, dan `ctx.vehicle` dibuat dari mock sebelum modul dimuat.
- Usulan: (1) modul yang mengendalikan kamera menandai `camera.userData.cameraController = true` tiap frame; main.ts melewati orbit dan menyembunyikan kotak placeholder saat penanda itu aktif (sudah diterapkan di main.ts oleh A4 atas permintaan pemilik). (2) Modul kendaraan memasang layanan nyata dengan `ctx.vehicle = this` saat `init`. Disarankan kontrak resmi, mis. `ctx.cameraController` dan `ctx.services` yang dapat diganti.
- Dampak ke agen lain: A1 meninjau perubahan main.ts; A6/A7 tidak perlu mengubah apa pun, tetapi harus memuat gameplay/UI setelah kendaraan agar `ctx.vehicle` sudah asli.

## CC-4: Event cuaca, event rebase origin, dan pembersihan placeholder A1
- Dari: A3
- Tanggal: 2026-12-01
- Masalah: (a) `GameEvents` tidak punya event untuk cuaca; (b) saat origin dipindah (floating origin) modul lain hanya bisa mendeteksi lewat perubahan `ctx.world.origin`; (c) `buildScene` di apps/web membuat tanah, jalan, dan lampu placeholder yang menimpa dunia asli.
- Usulan: tambah ke `GameEvents`: `'weather:changed': { weather: 'clear' | 'overcast' | 'rain' }` (A6 yang memutuskan cuaca, A3 menggambarnya) dan `'world:rebased': { shift: Vec3 }`. Hapus tanah, jalan, dan lampu placeholder dari `buildScene` setelah modul dunia asli tersambung. Sementara `WorldService` punya `setWeather(w)` dan `onRebase(cb)`, dan `createWorldModule` menghapus bidang PlaneGeometry serta lampu bawaan dari scene saat init.
- Dampak ke agen lain: hanya penambahan; A1 mengubah `buildScene`; A4 boleh memakai `world:rebased` bila disetujui.
- Status: usulan.
