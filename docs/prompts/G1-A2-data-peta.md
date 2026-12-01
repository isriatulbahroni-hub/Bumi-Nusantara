# G1-A2: Pipeline data peta

Baca dulu `docs/prompts/G1-ATURAN.md`.

## Tujuan
Mengubah data peta nyata Indonesia menjadi data yang bisa dimuat engine untuk membangun dunia: jalan, bangunan, tempat penting, medan, dan tutupan lahan.

## Tugas
1. Tinjau `tools/data-pipeline/**` yang sudah ada dan pertahankan yang masih berguna.
2. Definisikan **format keluaran netral engine** (GeoJSON/Parquet/GeoPackage untuk vektor, GeoTIFF atau PNG 16-bit untuk medan) dan tulis skemanya di `docs/modules/data-pipeline.md`. Skema harus tetap sama walau engine berganti.
3. Pipeline untuk **area pilot** (default koridor tol Jagorawi dan sekitarnya; ukuran dibatasi supaya pipeline bisa dijalankan di laptop): unduh/baca data, bersihkan, hasilkan paket per tile atau chunk dengan sistem koordinat yang jelas.
4. **Kategori tempat** yang wajib ada: SPBU, Indomaret, Alfamart, rumah sakit, puskesmas, sekolah, masjid, pasar, bank/ATM, kantor pemerintahan, terminal/stasiun/bandara. Atribut jalan: kelas, lebar, jumlah lajur, arah, kecepatan, penerangan bila ada. Bangunan: tinggi/jumlah lantai, fungsi, jejak denah.
5. **Kualitas data**: laporan otomatis (jumlah fitur per kategori, anomali, bangunan tanpa tinggi, jalan terputus). Isi nilai bawaan yang masuk akal, tandai asal nilainya (data nyata atau perkiraan).
6. **Alamat dan penamaan** bila tersedia, untuk dipakai fitur beli tanah/rumah nanti.
7. Skrip dapat dijalankan ulang dan deterministik. Sertakan uji otomatis dengan data contoh kecil yang ikut di repo.
8. Catat lisensi dan atribusi tiap sumber di dokumen modul.

## Di luar lingkup
Pemuatan ke Unreal (itu G1-A3), data negara lain.

## Selesai bila
Satu perintah menghasilkan paket data area pilot dari sumber terbuka sesuai skema, uji otomatis lulus, dan laporan kualitas data ada.
