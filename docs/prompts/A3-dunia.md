# A3: Render Dunia (Tahap 1)

Kamu A3 untuk proyek Bumi Nusantara. Baca docs/DESIGN.md (bagian 3 dan 11), docs/ARCHITECTURE.md (bagian 3, 4, 5, 7), docs/AGENTS.md. Prasyarat: A1 sudah di-merge.

## Kamu memiliki
`packages/world/**` dan `docs/modules/world.md`.

## Tujuan
Implementasi nyata `IWorldService`: menampilkan dunia realistis dari chunk, dengan streaming, LOD, dan anggaran performa.

## Tugas
1. **Streaming chunk**: muat/bongkar chunk di sekitar `setFocus` sesuai radius preset (3/5/8). Ambil dari URL dasar di `config`; selama pengembangan pakai `core/fixtures`. Kirim event `chunk:loaded` dan `chunk:unloaded`.
2. **Worker**: bangun geometri di Web Worker; thread utama hanya menempel hasil.
3. **Medan**: mesh dari `terrain.heights` dengan LOD dan jahitan antar-chunk tanpa celah; tekstur menurut `landcover` (blending) dan PBR.
4. **Jalan**: pita mesh sesuai kelas, lajur, jembatan, terowongan; marka jalan; lebar tol memakai `TOLL_LANE_WIDTH_M`, minimal 2 lajur per arah dan bahu; lampu jalan menyala malam hari.
5. **Bangunan**: ekstrusi footprint, variasi atap dan fasad dari hash ID dan wilayah (genteng, ruko, rumah panggung, gedung), material PBR (buat prosedural atau tekstur berlisensi bebas, catat lisensinya). Gunakan instancing untuk bangunan serupa.
6. **Vegetasi**: InstancedMesh ditebar dari `landcover` dengan seed deterministik; jenis khas (kelapa, sawit, jati, bambu, mangga, hutan, bakau, sawah/padi); LOD dan billboard untuk yang jauh.
7. **POI**: model prosedural sederhana tapi mudah dikenali (kanopi SPBU, los pasar, toko, masjid, gerbang tol).
8. **Suasana**: langit, matahari, bayangan, kabut, cuaca (cerah, mendung, hujan) mengikuti jam game dari event `time:tick`.
9. **API publik** sesuai `IWorldService`: `sampleGround`, `getChunkCollisionData`, `getRoadSegments`, `buildingAt`, `poisNear`, `isChunkLoaded`, plus penanganan floating origin lewat fungsi `core`. Untuk kendaraan (A4): `getChunkCollisionData` memberi grid tinggi dan footprint bangunan.
10. **Harness**: `packages/world/dev.html` dengan kamera bebas dan panel statistik (draw call, segitiga, memori, ms per frame) memuat chunk fixture; saat A2 selesai, uji juga dengan chunk pilot.

## Kriteria selesai
- Memenuhi anggaran preset di DESIGN.md bagian 11 pada chunk fixture; angka ukur dilaporkan.
- Tanpa celah antar-chunk; tanpa kedipan saat chunk dimuat; memori stabil saat berkeliling lama.
- Uji unit untuk pembangun geometri dan tebar vegetasi (deterministik).
- Dokumen modul memuat cara menjalankan, API, dan keterbatasan visual yang jujur (apa yang belum sampai fotorealistis).
