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
- Status: usulan.

## CC-4: Event pemindahan origin (floating origin)
- Dari: A3
- Tanggal: 2026-12-01
- Masalah: `IWorldService.setFocus` memindahkan origin dan chunk milik world, tetapi tidak ada cara standar memberi tahu modul lain (kamera, NPC, pemain jarak jauh) untuk menggeser objeknya. A4 sudah menyiasati dengan membaca `ctx.world.origin` tiap frame (lihat CC-1), tetapi modul lain harus menebak.
- Usulan: tambah ke `GameEvents` `'world:rebased': { shift: Vec3; origin: Mercator }`; `shift` ditambahkan ke posisi setiap objek dunia di luar world. A3 memancarkannya setelah `rebaseOrigin`. Prioritas rendah selama semua modul memakai polling seperti A4. Sementara itu `WorldService.onRebase(cb)` tersedia tanpa mengubah kontrak.
- Dampak ke agen lain: A6, A8 (dan A1 untuk kamera) bila tidak memakai polling.
- Status: usulan

## CC-5: Klien API asli: RPC tambahan dan pemasangan `ctx.api`
- Dari: A5
- Tanggal: 2026-12-01
- Masalah: Server sudah punya RPC `claim_daily_reward`, `buy_vehicle`, `list_property`, `place_order_market` (dan `study_education`, `report_building`) yang belum ada di `IApiClient`. Klien asli juga perlu menggantikan `ctx.api` (mock) saat aplikasi dibuka.
- Usulan (tanda tangan TypeScript): tambahkan ke `IApiClient`: `claimDailyReward(): Promise<ApiResult<{cash:number; reward:number; streak:number}>>`; `buyVehicle(specId: string): Promise<ApiResult<{cash:number; vehicleId:string; specId:string}>>`; `listProperty(buildingId: BuildingId, kind: 'sale'|'rent', price: number): Promise<ApiResult<PropertyCard>>`; `placeOrderMarket(item: string, side: 'buy'|'sell', qty: number): Promise<ApiResult<{cash:number; qtyHeld:number; price:number; total:number}>>`. Izinkan modul `api` mengganti `ctx.api` saat `init` (seperti CC-3 untuk `ctx.vehicle`). `apps/web` membuat klien supabase-js dari `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` lalu memberikannya ke `createApiModule({ supabase })`.
- Dampak ke agen lain: A1 (kontrak dan pemasangan di apps/web, dependensi `@supabase/supabase-js` di apps/web), A6 (memakai RPC baru), `MockApiClient` perlu metode yang sama.
- Status: usulan
