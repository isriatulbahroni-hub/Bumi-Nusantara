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

(Belum ada usulan.)

## CC-2: Event pemindahan origin (floating origin)
- Dari: A3
- Tanggal: 2026-11-30
- Masalah: `IWorldService.setFocus` memindahkan origin dan chunk milik world, tetapi tidak ada cara standar memberi tahu modul lain (kendaraan, kamera, NPC, pemain jarak jauh) untuk menggeser objeknya. Bila tidak digeser, posisi mereka melompat relatif dunia.
- Usulan: tambah ke `GameEvents` `'world:rebased': { shift: Vec3; origin: Mercator }`. `shift` ditambahkan ke posisi setiap objek dunia di luar world. A3 memancarkannya setelah `rebaseOrigin`. Sementara itu `WorldService.onRebase(cb)` tersedia tanpa mengubah kontrak.
- Dampak ke agen lain: A4, A6, A8 (dan A1 untuk kamera) berlangganan dan menggeser posisinya.
- Status: usulan

## CC-3: Footprint bangunan di data tabrakan
- Dari: A3
- Tanggal: 2026-11-30
- Masalah: prompt A3 meminta `getChunkCollisionData` memberi grid tinggi dan footprint bangunan untuk A4, tetapi `ChunkCollisionData` hanya punya grid tinggi.
- Usulan: tambah field opsional `buildings?: { id: string; ring: [number, number][]; height: number; baseHeight: number }[]` pada `ChunkCollisionData` (ring: meter lokal chunk, x timur, y utara dari `originWorld`). Implementasi A3 (`WorldChunkCollision`) sudah mengisinya sebagai subtipe, sehingga tidak merusak kontrak lama.
- Dampak ke agen lain: A4 membaca `buildings` untuk tabrakan; mock di core boleh tetap tanpa field itu.
- Status: usulan
