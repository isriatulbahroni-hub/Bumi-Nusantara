"""Perintah fetch: unduh sumber data terbuka ke data/raw (di-gitignore).

Sumber, URL, dan lisensi didokumentasikan di docs/modules/data-pipeline.md.
URL di sini adalah pola yang diketahui; yang sudah terbukti hanya yang tercatat di dokumen modul.

Berkas yang sudah ada dilewati (OSM, Overture, DEM, WorldCover) supaya unduhan besar tidak berulang.
Catatan: di GitHub Actions runner selalu baru, jadi `data/raw` harus di-cache oleh workflow agar
lewati-berkas ini berguna di antar-run (lihat docs/modules/data-pipeline.md).
"""
from __future__ import annotations

import json
import logging
import math
import shutil
import subprocess
import urllib.request
from pathlib import Path

log = logging.getLogger("bumi")

OSM_URL = "https://download.geofabrik.de/asia/indonesia/java-latest.osm.pbf"
DEM_URL = "https://copernicus-dem-30m.s3.amazonaws.com/{name}/{name}.tif"
WC_URL = "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{tile}_Map.tif"
OVERTURE_S3 = "s3://overturemaps-us-west-2/release/{release}/theme={theme}/type={type}/*"
UA = "bumi-nusantara-pipeline/0.1 (+https://github.com/isriatulbahroni-hub/Bumi-Nusantara)"
META_NAME = "_fetch_meta.json"

# Kolom Overture yang diambil. Skema v2.0.0 (rilis 2026-09-23.0 dst.): places TIDAK lagi punya `categories`;
# gunakan `taxonomy` (primary, hierarchy, alternates) dan `basic_category`. Kolom buildings tidak berubah
# di v2.0.0 (height, num_floors, class, subtype, roof_shape, names tetap ada).
OVERTURE_TARGETS = [
    ("buildings", "building", "buildings.parquet",
     ["id", "geometry", "height", "num_floors", "class", "subtype", "roof_shape", "names"]),
    ("places", "place", "places.parquet",
     ["id", "geometry", "names", "basic_category", "taxonomy", "addresses"]),
]
BBOX_COLUMNS = ("bbox",)  # dipakai untuk filter spasial; harus ada di sumber


def _hemi(v: int, pos: str, neg: str, width: int) -> str:
    return f"{pos if v >= 0 else neg}{abs(v):0{width}d}"


def dem_tile_names(bbox) -> list[str]:
    """Nama tile Copernicus GLO-30 (1x1 derajat, dinamai sudut barat daya) yang menutupi bbox."""
    names = []
    for lat in range(math.floor(bbox[1]), math.floor(bbox[3]) + 1):
        for lng in range(math.floor(bbox[0]), math.floor(bbox[2]) + 1):
            names.append(f"Copernicus_DSM_COG_10_{_hemi(lat, 'N', 'S', 2)}_00_{_hemi(lng, 'E', 'W', 3)}_00_DEM")
    return names


def worldcover_tile_names(bbox) -> list[str]:
    """Nama tile ESA WorldCover (3x3 derajat, dinamai sudut barat daya, kelipatan 3)."""
    names = []
    for lat in range(math.floor(bbox[1] / 3) * 3, math.floor(bbox[3] / 3) * 3 + 1, 3):
        for lng in range(math.floor(bbox[0] / 3) * 3, math.floor(bbox[2] / 3) * 3 + 1, 3):
            names.append(f"{_hemi(lat, 'N', 'S', 2)}{_hemi(lng, 'E', 'W', 3)}")
    return names


def _meta_read(raw: Path) -> dict:
    p = raw / META_NAME
    try:
        return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    except (OSError, ValueError):
        return {}


def _meta_update(raw: Path, **kv) -> None:
    meta = _meta_read(raw)
    meta.update(kv)
    raw.mkdir(parents=True, exist_ok=True)
    tmp = raw / (META_NAME + ".tmp")
    tmp.write_text(json.dumps(meta, indent=1, sort_keys=True), encoding="utf-8")
    tmp.replace(raw / META_NAME)


def download(url: str, dest: Path, dry_run: bool = False) -> Path:
    """Unduh ke dest lewat berkas .part lalu rename (aman bila terhenti). Lewati bila sudah ada."""
    if dest.exists():
        log.info("sudah ada, lewati: %s", dest)
        return dest
    if dry_run:
        print(f"[dry-run] {url} -> {dest}")
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_suffix(dest.suffix + ".part")
    log.info("unduh %s", url)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r, part.open("wb") as fh:  # noqa: S310 - URL tetap dari konstanta/argumen
        shutil.copyfileobj(r, fh, 1 << 20)
    part.replace(dest)
    return dest


def fetch_osm(bbox, raw: Path, url: str | None, dry_run: bool) -> None:
    osm_dir = raw / "osm"
    full = osm_dir / "region.osm.pbf"
    full_kept = osm_dir / "region.osm.pbf.full"  # ekstrak besar yang disingkirkan setelah dipotong
    area = osm_dir / "area.osm.pbf"
    want_bbox = [float(v) for v in bbox]

    # 1) Potongan bbox sudah ada dan bbox-nya sama -> tidak perlu unduh atau memotong lagi.
    if area.exists():
        have = _meta_read(raw).get("osm_area_bbox")
        if have == want_bbox or have is None:
            if have is None:
                log.warning("area.osm.pbf ada tanpa catatan bbox; dipakai apa adanya: %s", area)
            log.info("sudah ada, lewati unduhan dan pemotongan OSM: %s", area)
            return
        log.info("bbox berubah (%s -> %s): potong ulang area.osm.pbf", have, want_bbox)

    # 2) Ekstrak besar: pakai yang ada (termasuk yang sudah di-rename .full), unduh hanya bila tidak ada.
    if full.exists():
        source = full
        log.info("sudah ada, lewati: %s", full)
    elif full_kept.exists():
        source = full_kept
        log.info("sudah ada, lewati unduhan: %s", full_kept)
    else:
        source = download(url or OSM_URL, full, dry_run)
    if dry_run:
        return

    tool = shutil.which("osmium")
    if tool is None:
        log.warning("osmium-tool tidak ada: build akan membaca seluruh ekstrak (lambat). "
                    "Pasang osmium-tool agar bbox dipotong dulu.")
        return
    box = ",".join(str(v) for v in bbox)
    tmp = area.with_name("area.tmp.osm.pbf")
    subprocess.run([tool, "extract", "--bbox", box, "--strategy", "complete_ways", "--overwrite",
                    "-f", "pbf", "-o", str(tmp), str(source)], check=True)
    tmp.replace(area)
    _meta_update(raw, osm_area_bbox=want_bbox)
    # build membaca semua *.pbf di data/raw/osm; singkirkan ekstrak besar agar tidak dibaca dobel
    if source == full:
        full.rename(full_kept)


def _check_remote_columns(con, src: str, theme: str, needed: list[str]) -> None:
    """Gagal cepat dengan pesan jelas bila skema sumber tidak punya kolom yang dibutuhkan."""
    rows = con.execute(f"DESCRIBE SELECT * FROM read_parquet('{src}', hive_partitioning=1)").fetchall()
    have = {r[0] for r in rows}
    missing = [c for c in [*needed, *BBOX_COLUMNS] if c not in have]
    if missing:
        hint = ""
        if theme == "places" and "categories" in have:
            hint = " Rilis ini masih memakai skema lama (categories); pakai rilis >= 2026-09-23.0 (skema v2.0.0)."
        raise SystemExit(f"Overture {theme}: kolom tidak ada di sumber: {missing}. "
                         f"Kolom tersedia: {sorted(have)}.{hint}")


def fetch_overture(bbox, raw: Path, release: str | None, dry_run: bool) -> None:
    if not release:
        raise SystemExit("Overture: beri --overture-release (mis. 2026-10-21.0) atau set env OVERTURE_RELEASE. "
                         "Cek rilis terbaru di docs.overturemaps.org; Overture menghapus rilis lama setelah sekitar 60 hari.")
    want_bbox = [float(v) for v in bbox]
    for theme, typ, fname, cols in OVERTURE_TARGETS:
        dest = raw / "overture" / fname
        src = OVERTURE_S3.format(release=release, theme=theme, type=typ)
        key = f"overture_{theme}"
        if dest.exists():
            have = _meta_read(raw).get(key)
            if have is None:
                log.warning("%s ada tanpa catatan rilis/bbox; dipakai apa adanya", dest)
                continue
            if have == {"release": release, "bbox": want_bbox}:
                log.info("sudah ada, lewati: %s", dest)
                continue
            log.info("rilis/bbox berubah (%s): unduh ulang %s", have, dest)
        if dry_run:
            print(f"[dry-run] duckdb {src} bbox={bbox} -> {dest}")
            continue
        import duckdb

        dest.parent.mkdir(parents=True, exist_ok=True)
        con = duckdb.connect()
        con.execute("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';")
        _check_remote_columns(con, src, theme, cols)
        part = dest.with_suffix(".part")
        con.execute(
            f"COPY (SELECT {', '.join(cols)} FROM read_parquet('{src}', hive_partitioning=1) "
            f"WHERE bbox.xmin <= {bbox[2]} AND bbox.xmax >= {bbox[0]} "
            f"AND bbox.ymin <= {bbox[3]} AND bbox.ymax >= {bbox[1]}) TO '{part}' (FORMAT parquet)")
        part.replace(dest)
        _meta_update(raw, **{key: {"release": release, "bbox": want_bbox}})
        log.info("Overture %s -> %s", theme, dest)


def run_fetch(bbox, raw: Path, only: set[str], overture_release: str | None = None,
              osm_url: str | None = None, dry_run: bool = False) -> None:
    unknown = only - {"osm", "overture", "dem", "worldcover"}
    if unknown:
        raise SystemExit(f"--only tidak dikenal: {sorted(unknown)}")
    # Urutan: yang murah dan mudah gagal dulu (Overture), unduhan OSM yang lama (sekitar 8 menit) terakhir,
    # supaya kegagalan skema/rilis tidak terjadi setelah menunggu.
    if "overture" in only:
        fetch_overture(bbox, raw, overture_release, dry_run)
    if "dem" in only:
        for n in dem_tile_names(bbox):
            download(DEM_URL.format(name=n), raw / "dem" / f"{n}.tif", dry_run)
    if "worldcover" in only:
        for t in worldcover_tile_names(bbox):
            download(WC_URL.format(tile=t), raw / "worldcover" / f"{t}.tif", dry_run)
    if "osm" in only:
        fetch_osm(bbox, raw, osm_url, dry_run)
