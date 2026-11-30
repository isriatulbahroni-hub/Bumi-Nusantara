# tools/data-pipeline (A2)

Pipeline Python 3.11+ yang mengubah data peta terbuka menjadi chunk z15 skema v1 (ARCHITECTURE bagian 5),
indeks pencarian `geo_index`, dan basemap PMTiles. Dokumentasi lengkap: `docs/modules/data-pipeline.md`.

```bash
cd tools/data-pipeline
pip install -e '.[dev]'
python -m pytest                      # uji pada data sintetis (tanpa jaringan)
python -m bumi_pipeline.cli --help    # atau: bumi-pipeline --help
```

Perintah: `fetch`, `build`, `search-index`, `basemap`, `validate`. Data masuk/keluar di `data/raw`, `data/work`, `data/out` (di-gitignore).
`samples/synthetic/` berisi tiga chunk SINTETIS (karangan, bukan data nyata) hasil uji.
