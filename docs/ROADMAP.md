# Roadmap Bumi Nusantara

Setiap gelombang harus menghasilkan sesuatu yang bisa dijalankan dan ditinjau. Gelombang berikutnya baru dirinci setelah gelombang sebelumnya selesai.

## Arah saat ini (Unreal Engine 5, dunia bersama)

| Gelombang | Fokus | Isi | Kriteria selesai |
|---|---|---|---|
| G1 | Fondasi | 8 Claude paralel: arsitektur dan kerangka Unreal, pipeline data, dunia, kendaraan, backend dunia bersama, cuaca dan waktu, karakter dan NPC, UI dan aset | Tiap agen punya modul yang terdokumentasi, kontrak antar modul tertulis, bagian yang bisa diuji tanpa editor lulus uji; yang belum teruji ditandai jujur |
| G2 | Pilot bisa dimainkan | Satu area pilot nyata (usulan awal: koridor tol Jagorawi dan sekitarnya) dengan jalan, bangunan, SPBU/minimarket/rumah sakit dari data peta; jalan kaki dan mengemudi; cuaca dan siang-malam; login; dua pemain saling melihat | Dua pemain di satu dunia bisa berjalan, mengemudi, dan melihat cuaca yang sama di laptop |
| G3 | Ekonomi dan properti | Uang, pekerjaan, beli tanah dan rumah, membangun, bertani | Pemain membeli tanah, membangun atau membeli rumah, bekerja, dan saldo tersimpan di server |
| G4 | Masyarakat | Jabatan dan pemilihan (sampai gubernur), peraturan wilayah, layanan publik | Satu wilayah punya pemilihan yang berjalan dan jabatan yang punya wewenang nyata |
| G5 | Dunia luar | Paspor, imigrasi, bandara, negara kedua | Pemain membuat paspor dan terbang ke negara kedua |
| G6 | Perluasan | Indonesia penuh, rilis HP, tambah negara satu per satu | Beta publik |

Catatan: G2 sampai G6 hanya kerangka. Kriteria rinci ditulis saat gelombang itu dimulai. Ukuran data dan biaya server memengaruhi G6.

## Arsip: milestone arah browser (Three.js, TypeScript)

Dipertahankan sebagai catatan sejarah. Nasib kodenya diputuskan G1-A1.

| Milestone | Nama | Isi |
|---|---|---|
| M0 | Fondasi | Monorepo, core, mock, CI, aset mobil |
| M1 | Mengemudi di Jagorawi | Dunia pilot dari data nyata, mobil dikemudikan, SPBU isi bensin |
| M2 | Punya rumah | Login, pencarian alamat, klaim/beli properti, uang, kerja shift |
| M3 | Dunia hidup | Multiplayer, chat, NPC AI, lalu lintas, pasar, saham |
| M4 | Satu pulau | Jawa penuh, streaming skala besar, CDN |
| M5 | Nusantara | Seluruh Indonesia, politik, event, Android |
