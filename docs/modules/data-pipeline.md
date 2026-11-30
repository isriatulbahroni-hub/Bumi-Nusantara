# Modul: Pipeline Data (A2)

## Tujuan
Mengubah data peta terbuka (OSM, Overture, Copernicus DEM, ESA WorldCover) menjadi chunk z15 skema v1
(ARCHITECTURE bagian 5), indeks pencarian untuk tabel `geo_index`, dan basemap PMTiles untuk MapLibre.
Kode: `tools/data-pipeline/` (paket `bumi_pipeline`).

## Cara menjalankan
```bash
cd tools/data-pipeline
pip install -e '.[dev]'            # Python 3.11+; perlu pyosmium, rasterio, shapely, duckdb, pyarrow, pmtiles
python -m pytest                   # uji pada data sintetis, tanpa jaringan
# pilot Jagorawi (butuh jaringan dan disk, lihat bawah):
python -m bumi_pipeline.cli fetch --overture-release <rilis>      # bbox dari config/pilot.json
python -m bumi_pipeline.cli build --out data/out --workers 4      # resumable; --force untuk bangun ulang
python -m bumi_pipeline.cli validate --out data/out
python -m bumi_pipeline.cli search-index --out data/out           # geo_index.csv + .parquet
python -m bumi_pipeline.cli basemap --out data/out                # data/out/basemap.pmtiles
python -m bumi_pipeline.audit_places --raw data/raw               # slug Overture yang jatuh ke "lainnya"
```
Opsi penting: `build --bbox minlng,minlat,maxlng,maxlat` (menimpa config), `--no-corridor` (semua tile dalam bbox),
`--limit N` (uji cepat), `fetch --only osm,dem` , `fetch --dry-run` (cetak URL saja).
Keluaran chunk: `data/out/chunks/15/<x>/<y>.json.gz`. `build` memakai file yang sudah ada (dapat dilanjutkan),
menulis atomik (`.tmp` lalu rename), dan paralel per tile lewat `fork` (Linux/Termux; di OS lain jalan serial).

## Sumber, URL, lisensi
Kolom lisensi ditulis dari pengetahuan umum dan BELUM diverifikasi terhadap situs sumber, kecuali yang tertulis "terverifikasi". **Ron perlu mengeceknya sebelum rilis.**

| Sumber | URL/pola di `fetch.py` | Lisensi (perlu dicek) | Atribusi |
|---|---|---|---|
| OSM (ekstrak Geofabrik Jawa) | `download.geofabrik.de/asia/indonesia/java-latest.osm.pbf` | ODbL 1.0 | © OpenStreetMap contributors |
| Overture places | S3 `overturemaps-us-west-2/release/<rilis>/theme=places/type=place/*` lewat DuckDB | terverifikasi dari panduan Overture (docs.overturemaps.org/guides/places/, 2026-11-18): CDLA-Permissive-2.0 dan Apache-2.0 tergantung sumber; tidak memuat data OSM | Overture Maps Foundation (rincian per sumber: docs.overturemaps.org/attribution/) |
| Overture buildings | S3 `.../release/<rilis>/theme=buildings/type=building/*` | belum diverifikasi; tema ini menggabungkan beberapa sumber (OSM, Google, Microsoft, dll. menurut catatan rilis), jadi lisensinya campuran dan bisa memuat kewajiban ODbL | Overture Maps Foundation |
| Copernicus DEM GLO-30 | `copernicus-dem-30m.s3.amazonaws.com/<tile>/<tile>.tif` | lisensi Copernicus (bebas dengan atribusi) | Contains modified Copernicus data |
| ESA WorldCover 2021 v200 | `esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/...` | CC BY 4.0 | ESA WorldCover 2021 |

Pola URL OSM, DEM, WorldCover BELUM diuji ke server oleh A2 (jaringan sandbox hanya mengizinkan pypi/github). Versi rilis Overture wajib diberikan
(`--overture-release`), tidak ditebak. Atribusi sudah ditulis di metadata PMTiles.

## Overture skema v2.0.0 (rilis 2026-09-23.0 dan sesudahnya)
Run Actions "Pipeline pilot" gagal di `fetch` dengan `Binder Error` karena kolom `categories` pada places sudah dihapus
(catatan rilis 2026-09-23, "Breaking Changes"). Penggantinya: `taxonomy` (struct `primary`, `hierarchy[]`, `alternates[]`) dan `basic_category`.
- `fetch` places kini mengambil `id, geometry, names, basic_category, taxonomy, addresses`. Sebelum menyalin, `fetch` memeriksa skema sumber (`DESCRIBE`) dan berhenti dengan pesan jelas bila ada kolom yang hilang.
- Kolom buildings dicek terhadap referensi skema v2.0.0: `id, geometry, height, num_floors, class, subtype, roof_shape, names` semuanya masih ada; tidak ada perubahan yang merusak untuk buildings. Yang berubah/ditemukan: nilai `RoofShape` v2.0.0 memakai `half_hipped` (garis bawah) dan menambah `gambrel, mansard, saltbox, sawtooth, onion, round, spherical`; `ROOF_MAP` kini memuatnya. Catatan rilis 2026-09-23 menyebut kelas baru `shelter`; kelas ini dipetakan ke `other` (halte/bangunan kecil). Daftar `BuildingClass` yang bisa dibaca A2 belum memuat `shelter`, jadi ada selisih dokumentasi (tidak berbahaya: nilai tak dikenal jatuh ke subtype lalu `other`).
- Pemetaan POI: `classify.overture_place_kind(taxonomy, basic_category)`; slug PERSIS (bukan substring), dicek dari daun ke akar `hierarchy`, lalu `primary`, lalu `basic_category`. Aturan lama memakai substring pada `categories.primary` (mis. "port" mencocokkan "sports_club"); itu dihapus.
- Verifikasi slug: sebagian terverifikasi dari dokumentasi/data Overture (ditandai [G] dan [D] di `classify.py`, beserta sumbernya). [D] berasal dari data rilis 2026-01-21.0, sebelum pembaruan taksonomi Maret/Juni/September 2026. **Belum terverifikasi:** `bandara`, `stasiun`, `pelabuhan`, `gerbang_tol` untuk Overture (tidak ada slug yang bisa dikonfirmasi); keempatnya saat ini hanya datang dari OSM. CSV taksonomi resmi (`labs.overturemaps.org/web-tools/taxonomy-explorer/taxonomy/2026-10-21.0/taxonomy.csv`) melarang pengunduhan otomatis, jadi unduh manual dan cocokkan slug di tabel.
- `python -m bumi_pipeline.audit_places --raw data/raw` mencetak hitungan per jenis dan slug (hierarchy dan basic_category) yang jatuh ke "lainnya" pada data nyata; gunakan itu untuk melengkapi tabel, jangan menebak.
- Overture menghapus rilis lama setelah sekitar 60 hari (menurut tulisan tech.marksblogg.com, Februari 2026; belum dicek ke dokumentasi Overture), jadi rilis `2026-10-21.0` akan hilang sekitar pertengahan/akhir Desember 2026. Cek rilis terbaru di docs.overturemaps.org sebelum menjalankan.

## Lewati berkas yang sudah ada (fetch)
- OSM: bila `data/raw/osm/area.osm.pbf` ada dan bbox-nya sama (dicatat di `data/raw/_fetch_meta.json`), tidak ada unduhan atau pemotongan. Ekstrak Jawa yang sudah dipotong disimpan sebagai `region.osm.pbf.full` dan dipakai lagi (dulu terunduh ulang karena nama berubah). Bbox berubah: dipotong ulang dari ekstrak yang ada.
- Overture: `buildings.parquet` / `places.parquet` dilewati bila rilis dan bbox sama dengan catatan; rilis atau bbox berbeda: diunduh ulang.
- DEM, WorldCover: dilewati bila berkas ada.
- Urutan: Overture, DEM, WorldCover, OSM terakhir, supaya kegagalan skema/rilis muncul sebelum unduhan OSM yang lama.
- Runner GitHub Actions selalu baru, sehingga lewati-berkas hanya berguna di antar-run bila `tools/data-pipeline/data/raw` di-cache oleh workflow (`actions/cache`). Workflow di `.github/` bukan milik A2 dan belum diubah; usulan ada di laporan `docs/status/A2.md`.

## Pemetaan data ke skema (ringkas)
- Jalan: tag `highway` dipetakan ke 9 kelas; `toll=yes` menjadi `toll`; `oneway`, `lanes`, `bridge`, `tunnel`, `name` (atau `ref`).
- Bangunan: ID Overture bila ada, selain itu hash geometri (`b_<sha1[:12]>`); tinggi dari `height`, atau `levels` x 3,2 m, atau default per `use`; alamat dari `addr:*`. `use` Overture dari `class` dulu, lalu `subtype`.
- Tutupan lahan: WorldCover (divektorkan) ditimpa poligon OSM; `paddy`, `oilpalm`, `mangrove` dari tag OSM (`landuse=paddy`, `crop=oil_palm`, `wetland=mangrove`) dan WorldCover 95.
- POI: 16 jenis skema; Overture dibuang bila ada POI OSM sejenis dalam 40 m.
- Medan: 65x65 Int16 desimeter, tepi dibagi dengan chunk tetangga. Lokasi sensitif: `config/sensitive_locations.json` (lingkaran/poligon) menghilangkan bangunan dan POI di dalamnya.

## Waktu proses dan disk
- Terukur: build sintetis 6 chunk selesai di bawah 1 detik.
- TIDAK terukur pada data nyata. Perkiraan kasar (belum dibuktikan): ekstrak Jawa OSM sekitar 1 GB lebih, tiap tile WorldCover beberapa ratus MB, DEM beberapa puluh MB per tile 1 derajat. Pasang `osmium-tool` agar `fetch` memotong bbox dulu; tanpa itu `build` membaca seluruh ekstrak Jawa dan lambat.

## Keterbatasan (jujur)
- Pilot Jagorawi belum selesai dengan data nyata. Kriteria selesai (SPBU, pasar, ruas tol, medan tidak datar pada data nyata) baru terbukti pada data sintetis.
- `config/pilot.json`: bbox dan polyline cadangan koridor adalah perkiraan, belum dicocokkan dengan OSM.
- Alamat hanya dari `addr:*` dan sering kosong; tinggi bangunan banyak yang perkiraan (jumlahnya dilaporkan `validate`); ID bangunan OSM-saja berbasis hash sehingga berubah bila geometri berubah.
- `search-index` menulis satu baris jalan per nama per chunk (nama yang sama muncul berulang antar chunk); skema `geo_index` dari A5 belum dicek.
- Overture: pemetaan `taxonomy`/`basic_category` hanya sebagian terverifikasi (lihat bagian Overture skema v2.0.0); membaca `geometry` sebagai WKB dari hasil `COPY` DuckDB belum diuji pada berkas Overture nyata (pada data sintetis ditulis langsung sebagai WKB).
- Daftar lokasi sensitif sengaja kosong; kebijakannya perlu diputuskan Ron/Arsitek.
- Chunk contoh nyata belum ada: `samples/make_samples.py` hanya menghasilkan chunk sintetis (karangan), dan tidak dikomit.
- Basemap hanya menyalin geometri chunk (tanpa label teks/ikon); detail lanjut urusan A7.
