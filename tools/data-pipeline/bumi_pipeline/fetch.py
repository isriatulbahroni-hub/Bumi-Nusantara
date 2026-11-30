"""Perintah fetch: unduh sumber data terbuka ke data/raw (di-gitignore).

Sumber, URL, dan lisensi didokumentasikan di docs/modules/data-pipeline.md.
URL di sini adalah pola yang diketahui, BELUM diuji terhadap server pada sesi penulisan.
"""
from __future__ import annotations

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
    pbf = download(url or OSM_URL, raw / "osm" / "region.osm.pbf", dry_run)
    out = raw / "osm" / "area.osm.pbf"
    if dry_run or out.exists():
        return
    tool = shutil.which("osmium")
    if tool is None:
        log.warning("osmium-tool tidak ada: build akan membaca seluruh ekstrak (lambat). "
                    "Pasang osmium-tool agar bbox dipotong dulu.")
        return
    box = ",".join(str(v) for v in bbox)
    subprocess.run([tool, "extract", "--bbox", box, "--strategy", "complete_ways", "-o", str(out), str(pbf)], check=True)
    # build membaca semua *.pbf di data/raw/osm; singkirkan ekstrak besar agar tidak dibaca dobel
    pbf.rename(pbf.with_suffix(".pbf.full"))


def fetch_overture(bbox, raw: Path, release: str | None, dry_run: bool) -> None:
    if not release:
        raise SystemExit("Overture: beri --overture-release (mis. 2025-10-22.0) atau set env OVERTURE_RELEASE. "
                         "Cek rilis terbaru di docs.overturemaps.org.")
    targets = [("buildings", "building", "buildings.parquet",
                "id, geometry, height, num_floors, class, subtype, roof_shape, names"),
               ("places", "place", "places.parquet", "id, geometry, names, categories, addresses")]
    for theme, typ, fname, cols in targets:
        dest = raw / "overture" / fname
        src = OVERTURE_S3.format(release=release, theme=theme, type=typ)
        if dest.exists():
            log.info("sudah ada, lewati: %s", dest)
            continue
        if dry_run:
            print(f"[dry-run] duckdb {src} bbox={bbox} -> {dest}")
            continue
        import duckdb

        dest.parent.mkdir(parents=True, exist_ok=True)
        con = duckdb.connect()
        con.execute("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';")
        part = dest.with_suffix(".part")
        con.execute(
            f"COPY (SELECT {cols} FROM read_parquet('{src}', hive_partitioning=1) "
            f"WHERE bbox.xmin <= {bbox[2]} AND bbox.xmax >= {bbox[0]} "
            f"AND bbox.ymin <= {bbox[3]} AND bbox.ymax >= {bbox[1]}) TO '{part}' (FORMAT parquet)")
        part.replace(dest)
        log.info("Overture %s -> %s", theme, dest)


def run_fetch(bbox, raw: Path, only: set[str], overture_release: str | None = None,
              osm_url: str | None = None, dry_run: bool = False) -> None:
    unknown = only - {"osm", "overture", "dem", "worldcover"}
    if unknown:
        raise SystemExit(f"--only tidak dikenal: {sorted(unknown)}")
    if "osm" in only:
        fetch_osm(bbox, raw, osm_url, dry_run)
    if "overture" in only:
        fetch_overture(bbox, raw, overture_release, dry_run)
    if "dem" in only:
        for n in dem_tile_names(bbox):
            download(DEM_URL.format(name=n), raw / "dem" / f"{n}.tif", dry_run)
    if "worldcover" in only:
        for t in worldcover_tile_names(bbox):
            download(WC_URL.format(tile=t), raw / "worldcover" / f"{t}.tif", dry_run)
