# A2: Pipeline Data (Tahap 1)

Kamu A2 untuk proyek Bumi Nusantara. Baca docs/DESIGN.md, docs/ARCHITECTURE.md (terutama bagian 3, 5, 6), docs/AGENTS.md. Prasyarat: A1 sudah di-merge.

## Kamu memiliki
`tools/data-pipeline/**` saja. Contoh keluaran kecil taruh di `tools/data-pipeline/samples/`.

## Tujuan
Mengubah data peta terbuka menjadi chunk z15 sesuai skema v1 di ARCHITECTURE.md bagian 5, beserta indeks pencarian dan basemap.

## Tugas
1. Proyek Python 3.11+ (DuckDB, pyarrow, pyosmium atau osmium-tool, rasterio, shapely). Perintah CLI: `fetch`, `build --bbox ... --out data/out`, `search-index`, `basemap`, `validate`.
2. `fetch`: unduh ekstrak OSM Indonesia, bangunan dan tempat Overture untuk bbox, tile Copernicus DEM GLO-30, dan ESA WorldCover. Simpan di `data/raw/` (di-gitignore). Dokumentasikan setiap sumber, URL, dan lisensinya di `docs/modules/data-pipeline.md`; jangan mengasumsikan lisensi, tulis yang kamu verifikasi dan tandai yang perlu dicek Ron.
3. `build`: untuk tiap tile z15 dalam bbox, hasilkan JSON gzip: `terrain` (65x65 Int16 desimeter, base64), `roads` (kelas, lajur, oneway, `toll` dari tag tol, jembatan, terowongan, nama, titik dalam meter lokal), `buildings` (ID stabil: pakai ID Overture bila ada, jika tidak hash geometri; tinggi dari data atau perkiraan dari `levels`; atap; `use`; alamat dari `addr:*`), `landcover` dari WorldCover/OSM (termasuk `paddy`, `oilpalm`, `mangrove`), `pois` (SPBU, pasar, toko, bank, rumah sakit, sekolah, kampus, bandara, stasiun, pelabuhan, gerbang tol, tempat ibadah, taman, resto).
4. Koordinat chunk mengikuti ARCHITECTURE.md bagian 3 (EPSG:3857, meter dari sudut barat daya). Terapkan daftar pengecualian lokasi sensitif (berkas konfigurasi) yang menghilangkan detail bangunan tertentu.
5. `search-index`: keluarkan baris siap impor ke tabel `geo_index` (nama, alamat, jenis, building_id, lat, lng) sebagai CSV/Parquet; skema tabel dari A5, jadi tulis kolom persis seperti di atas dan beri tahu Ron bila A5 perlu menyesuaikan.
6. `basemap`: hasilkan PMTiles basemap area pilot untuk MapLibre (A7).
7. `validate`: cek tiap chunk terhadap skema (gunakan validator di `@bumi/core` bila sudah ada, atau JSON Schema yang kamu tulis dari skema), dan cetak statistik per jenis.

## Area pilot
Koridor Tol Jagorawi (Jakarta ke Bogor), bbox dengan margin sekitar 3 km di sisi tol. Jalankan end-to-end di area ini. Perluasan ke Jawa dan seluruh Indonesia hanya perlu mengganti bbox; rancang agar `build` bisa dijalankan paralel per tile dan dilanjutkan (resumable).

## Kriteria selesai
- `validate` lulus untuk seluruh chunk pilot; ada laporan statistik (jumlah jalan, bangunan, POI per jenis).
- Ada minimal satu SPBU, satu pasar, dan ruas jalan dengan `toll: true`; tinggi medan tidak datar.
- Tiga chunk contoh nyata di `samples/` (kecil).
- Dokumen modul menjelaskan cara menjalankan, waktu proses, kebutuhan disk, lisensi dan atribusi.
- Keterbatasan data (mis. alamat tidak lengkap, tinggi bangunan perkiraan) dilaporkan jujur.
