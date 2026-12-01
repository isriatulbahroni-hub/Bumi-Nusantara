# Modul dunia (`@bumi/world`, A3)

## Tujuan

Menampilkan dunia dari chunk (skema v1): medan, jalan, bangunan, vegetasi, POI, langit, cuaca, dan lampu malam; sekaligus menyediakan `IWorldService` (tinggi medan, jalan, bangunan, POI) untuk kendaraan, gameplay, dan UI.

## Cara menjalankan

```
npm run dev -w @bumi/world        # lalu buka http://localhost:5174/dev.html
npx vitest run packages/world     # uji unit
npm run typecheck -w @bumi/world
```

Harness `dev.html`: kamera bebas (seret = menoleh, WASD, Q/E, Shift = cepat), slider jam game, hari (menentukan cuaca), kualitas, dan panel statistik (fps, ms CPU per frame, draw call, segitiga, geometri, tekstur, heap JS, jumlah chunk). Parameter URL: `?q=low|medium|high`, `?src=http` (chunk nyata dari `/chunks`; bawaan: fixture berubin lewat `TiledFixtureChunkSource`).

## Arsitektur

```
ChunkSource (HTTP / fixture) -> ChunkBuilder (Web Worker, buildChunk) -> BuiltChunk
  -> ChunkView (mesh three + LOD) --> scene
  -> WorldService.addChunk (data untuk kueri)
Atmosphere (langit, matahari, bayangan, kabut, hujan) <- jam game (time:tick atau ctx.game.getClock)
```

- `builder/*`, `build-chunk.ts`: fungsi murni ChunkV1 -> buffer (aman di worker dan Node).
- `streaming.ts`: memilih chunk dalam radius preset (3/5/8) dengan histeresis pembongkaran (radius + 1).
- `module.ts` (`WorldRuntime`): memuat paling banyak 3 chunk bersamaan, menempel maksimal 2 chunk per frame (terdekat dulu), memancarkan `chunk:loaded` dan `chunk:unloaded`, mengikuti `player:moved`, `setFocus`, atau kamera bila belum ada fokus.
- `world-service.ts`: `IWorldService` murni data (tanpa three).
- `chunk-view.ts`: visibilitas per jarak (medan stride 1/2/4, jalan, lampu, bangunan, POI) dan vegetasi InstancedMesh dekat (model penuh) / tengah dan jauh (billboard) dengan anggaran segitiga per band.
- `atmosphere.ts`: kubah langit (shader gradien + cakram matahari), DirectionalLight dengan bayangan (preset medium/high), HemisphereLight, kabut, hujan (LineSegments), transisi cuaca halus; lampu jalan menyala menurut malam.

## API publik

`createWorldModule(options?)` mengembalikan `GameModule`. Saat `init`, modul memasang `WorldService` ke `ctx.world` (pola CC-3), jadi **muat modul dunia sebelum kendaraan dan gameplay**.

`IWorldService` (koordinat dunia render relatif `origin`):

- `setFocus(pos)`: memindahkan fokus streaming; bila jarak dari origin > 2 km, origin dipindah (`rebaseOrigin` dari core).
- `sampleGround(x, z)`: tinggi dan permukaan; jalan = `asphalt` (jembatan memakai tinggi jembatan), terowongan diabaikan, selain itu menurut tutupan lahan. `null` bila chunk belum dimuat.
- `getChunkCollisionData(id)`: grid tinggi, `originWorld` (sudut barat daya), `sizeM`.
- `getRoadSegments(id)`, `buildingAt(x, z)`, `poisNear(x, z, radius)`, `isChunkLoaded(id)`.

Tambahan di luar kontrak (tidak merusak): `WorldService.onRebase(cb)` (CC-4), `getChunkBuildingFootprints(id)` (usulan CC-2), `loadedIds()`, `chunkSouthWest(id)`, `chunkIdAt(x, z)`.

Jam game: `time:tick` dipakai bila segar (< 1,5 detik), selain itu `ctx.game.getClock()`. Cuaca dihitung deterministik dari hari dan blok 3 jam, sama untuk semua pemain.

## Keterbatasan (jujur)

- **Kode belum dijalankan oleh penulisnya** (sesi tanpa npm dan jaringan). Satu-satunya verifikasi adalah CI repo; sebagian uji dan seluruh tampilan belum pernah dilihat.
- **Belum fotorealistis.** Medan memakai warna vertex per tutupan lahan ditambah satu tekstur derau prosedural (bukan tekstur PBR foto). Bangunan dan jalan memakai warna vertex tanpa tekstur fasad; marka jalan dan detail jendela terbatas pada apa yang dibuat pembangun geometri.
- **Angka anggaran (docs/DESIGN.md bagian 11) belum diukur.** Konfigurasi LOD dirancang menuju anggaran, tetapi draw call di radius 8 (high) kemungkinan melebihi 1500 karena tiap chunk punya beberapa mesh; ukur dengan panel harness dan setel `lod.ts`.
- Langit tanpa bintang dan awan volumetrik; mendung hanya menggelapkan langit dan kabut. Tidak ada bulan; malam hanya diterangi HemisphereLight minimum dan lampu jalan.
- Lampu jalan berpendar lewat material emissive bersama (tiang ikut sedikit berpendar); belum ada cahaya titik nyata.
- Pergantian kualitas membongkar dan memuat ulang semua chunk.
- Belum diuji dengan chunk pilot A2 (Tol Jagorawi); harness memakai fixture berubin yang tepinya tidak selaras antar-chunk, jadi celah antar-chunk di harness bukan bukti kegagalan.
- Integrasi: `apps/web/src/main.ts` masih menambahkan bidang tanah, jalan, kabut, dan lampu placeholder yang akan tumpang tindih dengan dunia nyata; modul ini menimpa `scene.fog` dan `scene.background`. Perlu dibersihkan oleh A1.
