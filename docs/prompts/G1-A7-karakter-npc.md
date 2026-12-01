# G1-A7: Karakter, NPC, dan lalu lintas

Baca dulu `docs/prompts/G1-ATURAN.md`.

## Tujuan
Modul C++ `BumiCharacters`: karakter pemain yang bergerak realistis, NPC yang hidup, dan lalu lintas yang membuat dunia terasa ramai.

## Tugas
1. **Karakter pemain**: gerak (jalan, lari, jongkok, loncat), naik dan turun kendaraan, interaksi dengan benda dan tempat (antarmuka umum). Dasar yang cocok untuk replikasi di dunia bersama.
2. **Kustomisasi karakter**: rancang sistem data (tubuh, wajah, pakaian) yang kompatibel dengan karakter manusia realistis (misalnya MetaHuman; periksa dan catat lisensinya sebelum mengandalkannya).
3. **Animasi**: kebutuhan dan state machine (diam, jalan, lari, mengemudi, naik motor); kebutuhan retarget ke rangka standar.
4. **NPC**: pejalan kaki, pedagang, pekerja. Jadwal harian sederhana, rute di trotoar/penyeberangan, reaksi terhadap hujan dan gempa (antarmuka ke `BumiWeather`).
5. **Lalu lintas**: kendaraan NPC mengikuti jalan dari data (antarmuka ke `BumiWorld`), aturan dasar (lajur, lampu lalu lintas, antre, memberi jalan). Tulis logika pengikut jalur sebagai kode murni yang bisa diuji.
6. **Skala dan performa**: jumlah NPC dan kendaraan besar harus dikendalikan (jarak, LOD perilaku, pooling). Tulis anggaran performa target untuk laptop dan HP.
7. **Jaringan**: NPC dikendalikan server atau klien? Usulkan di CONTRACT_CHANGES.md mengikuti ADR G1-A1.
8. Daftar kebutuhan aset (rangka, animasi, model orang, pakaian).

## Di luar lingkup
Percakapan NPC berbasis AI (gelombang berikutnya), pekerjaan dan ekonomi NPC.

## Selesai bila
Logika non-render (jadwal, pengikut jalur, aturan lalu lintas) punya uji lulus; antarmuka ke modul lain tertulis; kode render ditandai belum dikompilasi bila memang belum; kebutuhan aset terdaftar.
