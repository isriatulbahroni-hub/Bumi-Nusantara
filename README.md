# Bumi Nusantara

Dunia bersama (multiplayer) yang tampilannya dikejar sedekat mungkin dengan dunia nyata, setingkat game AAA, bukan gaya Roblox atau kartun. Dimulai dari Indonesia, lalu diperluas bertahap ke negara lain.

Pemain bisa berkendara di jalan aspal sungguhan, mampir ke SPBU, Indomaret, Alfamart, dan rumah sakit, membeli tanah dan rumah, membangun, bertani, bekerja, menjabat (sampai gubernur), membuat paspor, lalu melancong ke negara lain. Cuaca dan kejadian alam mengikuti Indonesia: hujan, panas, banjir, gempa.

> **Untuk Claude pelaksana:** baca [CLAUDE.md](CLAUDE.md) dulu. Di sana ada tabel "Kamu Claude N" yang menunjuk tugasmu.

## Arah (keputusan 2 Des 2026)

- **Klien game: Unreal Engine 5 (C++)** untuk laptop/PC, lalu HP dengan kualitas yang diturunkan. Browser dengan Three.js tidak cukup untuk tampilan yang dituju.
- **Satu dunia bersama**, bukan banyak dunia terpisah.
- **Dunia dari data nyata**: jalan, bangunan, dan tempat dari data peta, jadi tata letaknya mengikuti Indonesia.
- **Dibangun bertahap** dalam gelombang. Satu gelombang tidak dimulai sebelum gelombang sebelumnya selesai dan ditinjau.
- TypeScript hanya dipertahankan di bagian yang masih terpakai. Nasib kode TypeScript yang ada diputuskan oleh G1-A1 lewat ADR.

## Pilar

1. **Dunia nyata**: jalan, bangunan, SPBU, minimarket, rumah sakit berasal dari data peta sungguhan.
2. **Terasa nyata**: pencahayaan, cuaca tropis, siang-malam, detail lokal (warung, angkot, motor, kabel listrik, baliho).
3. **Hidup**: ekonomi, pemain lain, NPC, lalu lintas, pemerintahan.
4. **Laptop dan HP**: satu basis kode, profil kualitas bertingkat.
5. **Bertahap**: setiap gelombang menghasilkan sesuatu yang bisa dijalankan dan ditinjau.

## Roadmap

| Gelombang | Fokus | Isi ringkas | Status |
|---|---|---|---|
| G1 | Fondasi | Arsitektur dan kerangka Unreal, pipeline data peta, dunia, kendaraan, backend dunia bersama, cuaca dan waktu, karakter dan NPC, UI dan aset | Tugas siap, belum dikerjakan |
| G2 | Pilot bisa dimainkan | Satu area pilot: jalan kaki dan mengemudi, cuaca, login, dua pemain saling melihat | Belum |
| G3 | Ekonomi dan properti | Uang, kerja, beli tanah dan rumah, membangun, bertani | Belum |
| G4 | Masyarakat | Jabatan, pemilihan, hukum dan peraturan wilayah, layanan publik (rumah sakit, polisi, dan lain-lain) | Belum |
| G5 | Dunia luar | Paspor, imigrasi, bandara, negara kedua | Belum |
| G6 | Perluasan | Indonesia penuh, rilis HP, tambah negara satu per satu | Belum |

Daftar gelombang bisa berubah. Isi tiap gelombang ditulis setelah gelombang sebelumnya selesai (bukan sekaligus). Rincian: [docs/ROADMAP.md](docs/ROADMAP.md).

## Dokumen

| Dokumen | Isi |
|---|---|
| [CLAUDE.md](CLAUDE.md) | Pintu masuk untuk 8 Claude pelaksana |
| [docs/DESIGN.md](docs/DESIGN.md) | Rancangan game: dunia, rumah, mobil, ekonomi, UI |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Arsitektur teknis dan kontrak antar modul (akan diperbarui oleh G1-A1 untuk Unreal) |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Gelombang dan kriteria selesai |
| [docs/AGENTS.md](docs/AGENTS.md) | Aturan kerja 8 Claude paralel (arah browser lama) |
| [docs/prompts/G1-ATURAN.md](docs/prompts/G1-ATURAN.md) | Aturan bersama gelombang 1 |
| [docs/prompts/](docs/prompts/) | Prompt kerja: G1-A1 sampai G1-A8 (gelombang 1) dan A1 sampai A8 (arsip arah browser) |
| [docs/CONTRACT_CHANGES.md](docs/CONTRACT_CHANGES.md) | Usulan perubahan kontrak antar modul |

## Status

Gelombang 1 dalam persiapan. Status tiap agen ada di `docs/status/`. Pekerjaan sebelumnya (arah browser: A1 sampai A5 dan perbaikannya) sudah ada di `main`; dinilai ulang oleh G1-A1.

## Atribusi data (wajib ditampilkan di dalam game)

- (c) OpenStreetMap contributors (ODbL)
- Overture Maps Foundation (bangunan dan tempat)
- Copernicus DEM (medan) dan ESA WorldCover (tutupan lahan)

Periksa ulang syarat lisensi setiap sumber sebelum rilis publik.
