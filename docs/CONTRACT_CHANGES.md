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
