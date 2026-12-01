# Aturan Bersama Gelombang 1

Berlaku untuk G1-A1 sampai G1-A8. Dimiliki Arsitek.

## Visi
Dunia bersama (multiplayer) yang tampilannya benar-benar nyata, setingkat game AAA, bukan gaya Roblox. Mulai dari Indonesia, diperluas bertahap. Sasaran: laptop/PC dan HP. Pemain bisa berkendara, membeli tanah dan rumah, bertani, bekerja, menjabat, membuat paspor dan pergi ke negara lain. Cuaca dan bencana mengikuti Indonesia.

## Teknologi
- Klien: **Unreal Engine 5 (C++)**, proyek di `client/`.
- Server dunia bersama dan backend: dirinci oleh G1-A1 (ADR) dan G1-A5. Default: Unreal Dedicated Server untuk simulasi waktu nyata, ditambah layanan backend dengan Postgres/Supabase untuk akun, ekonomi, dan properti.
- Pipeline data: Python.
- TypeScript dipertahankan hanya di bagian yang masih terpakai. Keputusan nasib kode TypeScript yang ada (`packages/*`, `apps/web`) ada di ADR milik G1-A1. **Sampai ADR itu di-merge, jangan menyunting `packages/*` dan `apps/web` kecuali itu folder milikmu di tabel bawah.**
- Area pilot default: koridor tol Jagorawi dan sekitarnya (Ron boleh menggantinya).

## Keterbatasan yang harus dinyatakan jujur
- Sesi Claude umumnya **tidak bisa membuka Unreal Editor atau mengompilasi proyek Unreal**. Tulis kode C++ dengan teliti agar bisa dikompilasi, tetapi tandai di laporan bahwa itu **belum dikompilasi/diuji** bila memang belum.
- Claude **tidak membuat aset biner** (.uasset, .umap, model 3D, tekstur). Yang dibuat: kode, data, skrip, konfigurasi, dokumen. Kebutuhan aset ditulis sebagai daftar di dokumen modulmu (nama, fungsi, perkiraan kerumitan) supaya bisa dibuat di Blender atau dibeli.
- Bagian yang bisa diuji tanpa editor (skrip Python, logika murni, skema DB, server) wajib punya uji otomatis dan harus lulus.
- Jangan mengklaim sesuatu "jalan" tanpa menjalankannya.

## Kepemilikan folder
Hanya boleh menyunting folder milik sendiri. Folder milik orang lain hanya dibaca.

| Agen | Nama | Memiliki |
|---|---|---|
| G1-A1 | Arsitektur dan fondasi | root (konfigurasi, `.github`, `.gitattributes`, `.gitignore`), `client/BumiNusantara.uproject`, `client/Config/**`, `client/Source/BumiNusantara/**` (modul utama), `client/Source/BumiCore/**`, `docs/**` kecuali yang dimiliki agen lain, `packages/core/**` (sampai ADR memutuskan) |
| G1-A2 | Pipeline data peta | `tools/data-pipeline/**`, `docs/modules/data-pipeline.md` |
| G1-A3 | Dunia | `client/Source/BumiWorld/**`, `docs/modules/world.md` |
| G1-A4 | Kendaraan | `client/Source/BumiVehicles/**`, `docs/modules/vehicle.md` |
| G1-A5 | Backend dan server | `supabase/**`, `server/**`, `packages/api/**`, `docs/modules/backend.md` |
| G1-A6 | Cuaca, waktu, bencana | `client/Source/BumiWeather/**`, `docs/modules/weather.md` |
| G1-A7 | Karakter, NPC, lalu lintas | `client/Source/BumiCharacters/**`, `docs/modules/characters.md` |
| G1-A8 | UI, aset, performa | `client/Source/BumiUI/**`, `tools/asset-pipeline/**`, `docs/modules/ui-assets.md` |

`docs/prompts/**` dan `docs/status/G1-A<N>.md` (masing-masing milik agen N) sesuai pemiliknya.

### Aturan modul Unreal
- Nama modul tetap: `BumiCore`, `BumiWorld`, `BumiVehicles`, `BumiWeather`, `BumiCharacters`, `BumiUI`. Jangan mengganti nama.
- G1-A1 mendaftarkan semua modul di `.uproject` dan target. Modul lain membuat folder `Source/<Modul>/` berisi `<Modul>.Build.cs`, `Public/`, `Private/` sendiri.
- File biner proyek (.uasset/.umap) tidak disunting bersamaan oleh dua agen. Karena Claude tidak membuat aset biner, ini berlaku bagi manusia yang menambahkan aset kemudian.

## Kontrak antar modul
- Antarmuka antar modul ditulis di `docs/ARCHITECTURE.md` (G1-A1) dan dokumen modul masing-masing.
- Butuh perubahan kontrak atau butuh sesuatu dari agen lain: tulis usulan di `docs/CONTRACT_CHANGES.md` (tambah di bawah, jangan menghapus entri lain), kerjakan bagian yang tidak bergantung padanya, dan beri tahu Ron.
- Selama kontrak belum final, gunakan antarmuka sementara (stub atau mock) yang kamu tulis di folder milikmu sendiri, dan tulis di laporan apa yang masih berupa stub.

## Git
- Branch: `agent/g1-a<N>-nama` (contoh `agent/g1-a3-dunia`).
- Satu PR per agen ke `main`. **Jangan push langsung ke main. Jangan push tanpa persetujuan Ron.** Kumpulkan perubahan dalam satu commit dan push sekali di akhir sesi setelah Ron setuju.
- Jangan mengomit rahasia. Hanya `.env.example`.
- Teks untuk pemain berbahasa Indonesia; identifier berbahasa Inggris.

## Definisi selesai
- Uji otomatis untuk bagian yang bisa diuji lulus.
- Dokumen modul memuat: tujuan, cara menjalankan, API/antarmuka publik, daftar kebutuhan aset, keterbatasan.
- Tidak ada perubahan di luar folder milikmu (`git diff --stat`).
- Laporan jujur menyebut apa yang belum dikompilasi atau diuji.

## Format laporan (`docs/status/G1-A<N>.md`)
```
LAPORAN G1-A<N> <nama>
Status: selesai | sebagian | terblokir
Yang dibuat: (ringkas)
Cara menjalankan: (perintah)
Hasil uji: (lulus/gagal; yang belum dikompilasi/diuji ditulis jelas)
Kebutuhan aset: (ringkas, rujuk dokumen modul)
Keterbatasan: (jujur)
Permintaan perubahan kontrak: (ada/tidak, rujuk CONTRACT_CHANGES.md)
Saran untuk gelombang 2:
```
