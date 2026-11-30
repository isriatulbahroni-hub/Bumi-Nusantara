# Modul: Pipeline Data (A2)

## Tujuan
Mengubah data peta terbuka (OSM, Overture, Copernicus DEM, ESA WorldCover) menjadi chunk z15 skema v1
(ARCHITECTURE bagian 5), indeks pencarian untuk tabel `geo_index`, dan basemap PMTiles untuk MapLibre.
Kode: `tools/data-pipeline/` (paket `bumi_pipeline`).

## Cara menjalankan
```bash
cd tools/data-pipeline
pip install -e '.[dev]'            # Python 3.11+; perlu pyosmium, rasterio, shapely, duckdb, pyarrow, pmtiles
python -m pytest                   # 19 uji pada data sintetis, tanpa jaringan
# pilot Jagorawi (butuh jaringan dan disk, lihat bawah):
python -m bumi_pipeline.cli fetch --overture-release <rilis>      # bbox dari config/pilot.json
python -m bumi_pipeline.cli build --out data/out --workers 4      # resumable; --force untuk bangun ulang
python -m bumi_pipeline.cli validate --out data/out
python -m bumi_pipeline.cli search-index --out data/out           # geo_index.csv + .parquet
python -m bumi_pipeline.cli basemap --out data/out                # data/out/basemap.pmtiles
```
Opsi penting: `build --bbox minlng,minlat,maxlng,maxlat` (menimpa config), `--no-corridor` (semua tile dalam bbox),
`--limit N` (uji cepat), `fetch --only osm,dem` , `fetch --dry-run` (cetak URL saja).
Keluaran chunk: `data/out/chunks/15/<x>/<y>.json.gz`. `build` memakai file yang sudah ada (dapat dilanjutkan),
menulis atomik (`.tmp` lalu rename), dan paralel per tile lewat `fork` (Linux/Termux; di OS lain jalan serial).

## Sumber, URL, lisensi
Kolom lisensi ditulis dari pengetahuan umum dan BELUM diverifikasi terhadap situs sumber. **Ron perlu mengeceknya sebelum rilis.**

| Sumber | URL/pola di `fetch.py` | Lisensi (perlu dicek) | Atribusi |
|---|---|---|---|
| OSM (ekstrak Geofabrik Jawa) | `download.geofabrik.de/asia/indonesia/java-latest.osm.pbf` | ODbL 1.0 | © OpenStreetMap contributors |
| Overture buildings, places | S3 `overturemaps-us-west-2/release/<rilis>/theme=.../` lewat DuckDB | berbeda per tema (buildings kemungkinan ODbL, places kemungkinan CDLA-Permissive-2.0) | Overture Maps Foundation |
| Copernicus DEM GLO-30 | `copernicus-dem-30m.s3.amazonaws.com/<tile>/<tile>.tif` | lisensi Copernicus (bebas dengan atribusi) | Contains modified Copernicus data |
| ESA WorldCover 2021 v200 | `esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/...` | CC BY 4.0 | ESA WorldCover 2021 |

Semua URL dan pola nama tile BELUM diuji ke server (jaringan sandbox hanya mengizinkan pypi/github). Versi rilis Overture wajib diberikan
(`--overture-release`), tidak ditebak. Atribusi sudah ditulis di metadata PMTiles.

## Pemetaan data ke skema (ringkas)
- Jalan: tag `highway` dipetakan ke 9 kelas; `toll=yes` menjadi `toll`; `oneway`, `lanes`, `bridge`, `tunnel`, `name` (atau `ref`).
- Bangunan: ID Overture bila ada, selain itu hash geometri (`b_<sha1[:12]>`); tinggi dari `height`, atau `levels` x 3,2 m, atau default per `use`; alamat dari `addr:*`.
- Tutupan lahan: WorldCover (divektorkan) ditimpa poligon OSM; `paddy`, `oilpalm`, `mangrove` dari tag OSM (`landuse=paddy`, `crop=oil_palm`, `wetland=mangrove`) dan WorldCover 95.
- POI: 16 jenis skema; Overture dibuang bila ada POI OSM sejenis dalam 40 m.
- Medan: 65x65 Int16 desimeter, tepi dibagi dengan chunk tetangga. Lokasi sensitif: `config/sensitive_locations.json` (lingkaran/poligon) menghilangkan bangunan dan POI di dalamnya.

## Waktu proses dan disk
- Terukur: build sintetis 6 chunk selesai di bawah 1 detik; 19 uji lulus dalam sekitar 0,4 detik.
- TIDAK terukur pada data nyata. Perkiraan kasar (belum dibuktikan): ekstrak Jawa OSM sekitar 1 GB lebih, tiap tile WorldCover beberapa ratus MB, DEM beberapa puluh MB per tile 1 derajat. Pasang `osmium-tool` agar `fetch` memotong bbox dulu; tanpa itu `build` membaca seluruh ekstrak Jawa dan lambat.

## Keterbatasan (jujur)
- Pilot Jagorawi belum dijalankan dengan data nyata: `fetch` belum pernah mengunduh apa pun. Kriteria selesai (SPBU, pasar, ruas tol, medan tidak datar pada data nyata) baru terbukti pada data sintetis.
- `config/pilot.json`: bbox dan polyline cadangan koridor adalah perkiraan, belum dicocokkan dengan OSM.
- Alamat hanya dari `addr:*` dan sering kosong; tinggi bangunan banyak yang perkiraan (jumlahnya dilaporkan `validate`); ID bangunan OSM-saja berbasis hash sehingga berubah bila geometri berubah.
- `search-index` menulis satu baris jalan per nama per chunk (nama yang sama muncul berulang antar chunk); skema `geo_index` dari A5 belum dicek.
- Overture: kolom dan tipe diasumsikan dari skema umum; baca `geometry` sebagai WKB belum diuji pada berkas Overture nyata.
- Daftar lokasi sensitif sengaja kosong; kebijakannya perlu diputuskan Ron/Arsitek.
- Chunk contoh nyata belum ada: `samples/make_samples.py` hanya menghasilkan chunk sintetis (karangan), dan tidak dikomit.
- Basemap hanya menyalin geometri chunk (tanpa label teks/ikon); detail lanjut urusan A7.
