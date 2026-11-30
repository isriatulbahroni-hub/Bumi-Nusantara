# A7: UI dan Peta (Tahap 2)

Kamu A7 untuk proyek Bumi Nusantara. Baca docs/DESIGN.md (bagian 4, 10, 12), docs/ARCHITECTURE.md (bagian 4), docs/AGENTS.md, dan dokumen modul A2 sampai A6 di `docs/modules/`. Prasyarat: tahap 1 sudah di-merge atau antarmukanya stabil; sampai itu kamu memakai mock di core.

## Kamu memiliki
`packages/ui/**`, `packages/map/**`, dan `docs/modules/ui.md`.

## Tujuan
Antarmuka yang nyaman di HP (layar sentuh) dan desktop, serta peta 2D dengan pencarian alamat.

## Tugas
1. **Framework**: Preact, gaya mobile-first, mode gelap, aksesibilitas dasar (label teks pada ikon, ukuran target sentuh minimal 44 px). Teks Indonesia; siapkan mekanisme i18n untuk bahasa Inggris.
2. **HUD**: speedometer, bensin, jam game, uang, minimap, penunjuk tujuan, notifikasi.
3. **Kontrol sentuh**: joystick virtual, pedal gas/rem, tombol kamera dan klakson. Kirim lewat `bus.emit('input:virtual', ...)`; A4 yang mengonsumsi. Dukung multi-sentuh dan area aman (notch).
4. **Menu**: profil/KTP, statistik, inventori, properti, pekerjaan, pendidikan, misi, ranking, politik, kalender, saham, toko, teman, pengaturan (kualitas grafis, bahasa, suara), FAQ. Tampilkan data dari `ctx.game` dan `ctx.api`. Buka layar berdasarkan event `ui:open` dari gameplay.
5. **Peta** (`packages/map`): MapLibre GL JS dengan basemap PMTiles dari A2 (jangan memakai server tile publik OSM untuk beban produksi, kebijakan penggunaannya melarang); layar penuh dan minimap; tampilkan posisi pemain, POI, dan bangunan milik pemain.
6. **Pencarian alamat**: kotak cari memakai `ctx.geo.search`, daftar hasil, lalu terbang ke lokasi dan tampilkan kartu properti (alamat, luas, harga, status, tombol beli/sewa/lihat). Tampilkan atribusi data (OSM, Overture, Copernicus, WorldCover) di peta dan di layar tentang.
7. **Laporan bangunan**: tombol laporkan/sembunyikan bangunan di kartu properti, memanggil `ctx.api`.
8. **Performa UI**: UI tidak boleh menurunkan FPS game; hindari render ulang berlebihan; muat menu secara lazy.
9. **Harness**: `packages/ui/dev.html` dan `packages/map/dev.html` memakai mock.

## Kriteria selesai
- Semua layar di atas bisa dibuka dengan data mock dan tidak meluap di layar 360 px.
- Kontrol sentuh mengirim event yang benar (diuji dengan uji unit).
- Pencarian alamat contoh terbang ke lokasi dan membuka kartu properti.
- Dokumen modul: daftar layar, event yang dikirim dan dikonsumsi, keterbatasan.
