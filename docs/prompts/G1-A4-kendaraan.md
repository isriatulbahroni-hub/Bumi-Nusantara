# G1-A4: Kendaraan

Baca dulu `docs/prompts/G1-ATURAN.md`.

## Tujuan
Modul C++ `BumiVehicles`: mobil dan motor yang terasa nyata, bisa dikemudikan di laptop dan HP, dan siap dipakai di dunia bersama.

## Tugas
1. Dasar fisika dengan **Chaos Vehicles** (atau alternatif yang kamu nilai lebih baik; jelaskan): mesin, transmisi, suspensi, ban, rem, traksi di aspal kering dan basah.
2. **Kelas kendaraan**: mobil penumpang, pikap, angkot, bus, truk, motor. Data tiap kendaraan di tabel data (bukan hardcode) agar mudah ditambah.
3. **Bahan bakar**: konsumsi, tangki, dan antarmuka untuk SPBU (mengisi, harga dari server). Kendaraan mogok bila bensin habis.
4. **Kerusakan dan perawatan** sederhana (oli, ban, aki) sebagai data dan logika dasar.
5. **Kendali**: papan ketik/gamepad (laptop) dan sentuh/miring (HP). Kamera orang ketiga dan dalam kendaraan.
6. **Pengaruh cuaca**: antarmuka untuk menerima kondisi permukaan (kering/basah/banjir) dari `BumiWeather` dan `BumiWorld`; sebelum final, pakai stub.
7. **Jaringan**: rancang agar kendaraan bisa direplikasi (posisi, kecepatan, kemudi) di dunia bersama; ikuti aturan jaringan di ADR G1-A1 (sebelum ada, usulkan di CONTRACT_CHANGES.md).
8. Mobil Chiron yang sudah dibuat di Blender: tulis persyaratan impor (skala, pivot, nama tulang roda, LOD) di `docs/modules/vehicle.md`.
9. Daftar kebutuhan aset (model, suara mesin, ban, efek asap/debu).

## Di luar lingkup
Sistem pembelian kendaraan dan ekonomi (gelombang 3), lalu lintas NPC (G1-A7).

## Selesai bila
Logika non-render (konsumsi bensin, kelas kendaraan, tabel data) punya uji otomatis yang lulus; kode fisika dan kendali terdokumentasi dan ditandai belum dikompilasi bila memang belum; kebutuhan aset terdaftar.
