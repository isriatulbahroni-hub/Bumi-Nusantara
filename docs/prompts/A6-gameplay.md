# A6: Gameplay (Tahap 2)

Kamu A6 untuk proyek Bumi Nusantara. Baca docs/DESIGN.md (bagian 3 sampai 7), docs/ARCHITECTURE.md (bagian 4), docs/AGENTS.md, dan dokumen modul A3, A4, A5 di `docs/modules/`. Prasyarat: tahap 1 sudah di-merge atau antarmukanya stabil; sampai itu kamu memakai mock di core.

## Kamu memiliki
`packages/gameplay/**` dan `docs/modules/gameplay.md`.

## Tujuan
Implementasi nyata `IGameplayService`: menghubungkan dunia, kendaraan, dan backend menjadi permainan.

## Tugas
1. **Jam game**: 1 hari = `GAME_DAY_REAL_MINUTES`; kirim `time:tick`; kalender dengan hari libur nasional dan event daerah (data statis).
2. **Status pemain**: stamina/kesehatan/uang sebagai penyimpanan reaktif; sinkron dengan server lewat `api`.
3. **Interaksi POI**: dengarkan `poi:interact` dan arahkan ke alur per jenis (SPBU: pilih BBM, `api.refuel` lalu `vehicle.refuel`; pasar dan toko: beli/jual; bank: saldo/transfer; kantor: shift kerja; sekolah: pendidikan; gerbang tol: bayar tol; bandara/stasiun/pelabuhan: fast travel berbayar). Setiap alur memancarkan event `ui:open` dengan data untuk UI (A7); kamu tidak membuat UI.
4. **Properti**: alur cari, lihat, beli, sewa, jual bangunan lewat `geo` dan `api`; tangani konflik (sudah dimiliki) dengan pesan jelas.
5. **Pekerjaan dan pendidikan**: shift berbasis waktu game, progres keahlian, syarat pendidikan.
6. **Bisnis**: beli ruko/lapak, atur stok dan harga, karyawan (tahap dasar).
7. **Misi dan hadiah harian**: mesin misi data-driven (JSON), pelacak progres.
8. **Tol dan Perjalanan Cepat**: hitung tarif per km; mode Perjalanan Cepat (pengali waktu 10x) memajukan jam game dan mengurangi bensin sesuai jarak.
9. **Politik**: tampilan dan aksi pemilu lewat `api.vote` (logika di server).
10. **Harness**: `packages/gameplay/dev.html` atau uji berbasis skrip yang memutar skenario dengan mock.

## Kriteria selesai
- Skenario uji otomatis lulus: isi bensin di SPBU mengurangi uang dan menambah bensin; beli properti memindahkan kepemilikan; shift kerja menambah uang; perjalanan cepat mengurangi bensin dan memajukan jam.
- Tidak ada logika uang yang hanya di klien; semua lewat `api`.
- Dokumen modul: alur per POI, format data misi, keterbatasan.
