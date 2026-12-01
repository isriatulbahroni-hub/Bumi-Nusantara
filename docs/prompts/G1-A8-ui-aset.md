# G1-A8: UI, aset, dan performa laptop/HP

Baca dulu `docs/prompts/G1-ATURAN.md`.

## Tujuan
Modul C++ `BumiUI` dan jalur aset, supaya game bisa dimainkan di laptop dan HP dengan antarmuka yang jelas, dan aset 3D (Blender, marketplace) masuk ke Unreal dengan standar yang sama.

## Tugas
1. **Antarmuka dasar (UMG/Slate)**: HUD (kecepatan, bensin, jam, cuaca, uang), menu utama, peta mini dan peta besar, notifikasi. Teks pemain berbahasa Indonesia.
2. **Input dua platform**: papan ketik/mouse/gamepad di laptop; sentuh (joystick virtual, tombol) di HP. Satu sistem input dengan pemetaan per platform.
3. **Profil kualitas**: tingkat Rendah/Menengah/Tinggi/Ultra dengan pengaturan yang jelas (jarak pandang, bayangan, kepadatan NPC, resolusi). Deteksi perangkat dan anggaran performa (target FPS laptop dan HP; tulis angka usulan dan cara mengukurnya).
4. **Pipeline aset** di `tools/asset-pipeline/**`: skrip Blender/Python untuk memeriksa dan mengekspor model sesuai standar (skala, pivot, penamaan, LOD, jumlah poligon per kategori, material) dan skrip validasi yang berjalan di CI.
5. **Standar aset** di `docs/modules/ui-assets.md`: penamaan, struktur folder konten, anggaran poligon dan tekstur per jenis (kendaraan, bangunan, prop, karakter), aturan LOD, ukuran tekstur untuk HP.
6. **Mobil Chiron** (`nikora_chiron.blend`): tulis daftar periksa agar sesuai standar tersebut (tanpa mengubah file biner).
7. **Kumpulkan daftar kebutuhan aset** dari dokumen modul agen lain menjadi satu katalog (`docs/modules/ui-assets.md`) berprioritas, supaya jelas aset apa yang harus dibuat lebih dulu.
8. **Aksesibilitas dasar**: ukuran teks, kontras, kontrol ulang tombol.

## Di luar lingkup
UI ekonomi/properti/pemilihan (gelombang 3 dan 4), pembuatan aset 3D itu sendiri.

## Selesai bila
Skrip validasi aset punya uji lulus; standar dan katalog aset tertulis; kode UI ditandai belum dikompilasi bila memang belum; anggaran performa terdokumentasi dengan cara mengukurnya.
