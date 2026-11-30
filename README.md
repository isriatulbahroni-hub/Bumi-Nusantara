# Bumi Nusantara

Game open world 3D yang berjalan di browser HP dan desktop: seluruh Indonesia dari Sabang sampai Merauke, di atas geografi dan alamat dunia nyata.

Cukup buka di browser (PWA, tanpa instal). Cari rumahmu di peta, beli atau sewa, naik mobil lewat jalan tol sepanjang pulau, isi bensin di SPBU, belanja di pasar, bekerja, berbisnis, sampai ikut pemilu.

> **Untuk Claude pelaksana:** baca [CLAUDE.md](CLAUDE.md) dulu. Di sana ada tabel "Kamu Claude N" yang menunjuk tugasmu.

## Pilar

1. **Dunia nyata**: jalan, tol, bangunan, SPBU, dan pasar berasal dari data peta sungguhan.
2. **Terasa nyata**: tampilan realistis (medan, jalan, pohon, rumah, cuaca, siang-malam), bukan kartun low-poly.
3. **Hidup**: ekonomi, pemain lain, dan NPC berbasis AI.
4. **Bisa dimainkan di HP**: target 30 FPS di HP kelas menengah.
5. **Dibangun bertahap**: setiap milestone bisa dimainkan.

## Stack

TypeScript (strict), Vite, Three.js, Rapier (fisika), MapLibre GL JS (peta), Supabase (Postgres, Auth, Realtime, Edge Functions), pipeline data Python (OpenStreetMap, Overture Maps, Copernicus DEM). Detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Dokumen

| Dokumen | Isi |
|---|---|
| [CLAUDE.md](CLAUDE.md) | Pintu masuk untuk 8 Claude pelaksana |
| [docs/DESIGN.md](docs/DESIGN.md) | Rancangan game: dunia, rumah, mobil, ekonomi, UI |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Arsitektur teknis, struktur monorepo, kontrak antar modul |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Milestone dan kriteria selesai |
| [docs/AGENTS.md](docs/AGENTS.md) | Aturan kerja 8 Claude paralel, kepemilikan folder, urutan tahap |
| [docs/prompts/](docs/prompts/) | Prompt kerja untuk A1 sampai A8 |
| [docs/CONTRACT_CHANGES.md](docs/CONTRACT_CHANGES.md) | Usulan perubahan kontrak antar modul |

## Status

Tahap perancangan. Belum ada kode. Urutan pengerjaan ada di docs/AGENTS.md; status tiap agen ada di `docs/status/`.

## Atribusi data (wajib ditampilkan di dalam game)

- (c) OpenStreetMap contributors (ODbL)
- Overture Maps Foundation (bangunan dan tempat)
- Copernicus DEM (medan) dan ESA WorldCover (tutupan lahan)

Periksa ulang syarat lisensi setiap sumber sebelum rilis publik.
