# G1-A1: Arsitektur dan fondasi

Baca dulu `docs/prompts/G1-ATURAN.md`.

## Tujuan
Menyiapkan landasan supaya 8 Claude bisa bekerja paralel di proyek Unreal tanpa bentrok, dan memutuskan nasib kode browser/TypeScript yang sudah ada.

## Tugas
1. **Audit kode yang ada** di `main` (`packages/*`, `apps/web`, `server/`, `supabase/`, `tools/`, `assets/`). Untuk tiap bagian tulis: apa isinya, apakah masih berguna untuk arah Unreal, dan rekomendasi (pertahankan, migrasi, arsipkan, hapus).
2. **ADR** di `docs/adr/`: (a) pilihan engine dan alasannya, (b) arsitektur klien-server dunia bersama, (c) bahasa tiap komponen, (d) nasib TypeScript, (e) aturan jaringan dasar (apa yang diputuskan server, apa yang boleh klien). Sebutkan juga alternatif yang ditolak.
3. **Kerangka proyek Unreal** di `client/`: `BumiNusantara.uproject`, `Config/`, target `Editor` dan `Game` dan `Server`, dan daftarkan modul `BumiCore`, `BumiWorld`, `BumiVehicles`, `BumiWeather`, `BumiCharacters`, `BumiUI`. Buat `BumiCore` berisi tipe dan antarmuka bersama (misalnya waktu dunia, ID entitas, antarmuka layanan) yang dipakai modul lain.
4. **Git LFS dan ignore**: `.gitattributes` untuk aset biner (.uasset, .umap, .fbx, .blend, tekstur, audio), `.gitignore` standar Unreal (Intermediate, Saved, Binaries, DerivedDataCache).
5. **Konvensi**: struktur folder, penamaan, cara menulis kontrak, cara mengusulkan perubahan, standar kode C++ (singkat).
6. **CI dasar** di `.github/` untuk yang bisa dicek tanpa editor (lint Python, uji server, validasi skema). Tulis jelas apa yang tidak bisa dicek CI.
7. **Perbarui `docs/ARCHITECTURE.md`** untuk arah Unreal: peta komponen dan alur data dari data peta sampai pemain melihat dunia, dan tabel kontrak antar modul.
8. **Perbarui `docs/AGENTS.md`** dengan catatan bahwa aturan gelombang 1 ada di `docs/prompts/G1-ATURAN.md`.

## Di luar lingkup
Aset 3D, gameplay, UI, dan sistem lain milik agen lain.

## Selesai bila
ADR dan audit ada, kerangka proyek terdokumentasi cara membukanya di Unreal Editor, LFS aktif, konvensi tertulis, dan agen lain bisa bekerja di modulnya tanpa menunggu.
