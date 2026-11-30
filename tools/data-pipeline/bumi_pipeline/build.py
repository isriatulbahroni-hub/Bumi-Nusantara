"""Perintah build: fitur + raster -> chunk z15 (paralel per tile, dapat dilanjutkan)."""
from __future__ import annotations

import json
import logging
import multiprocessing as mp
import os
import pickle
import re
import time
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString
from shapely.ops import unary_union
from shapely.prepared import prep

from . import classify as C
from .chunker import State, build_chunk, dump_chunk
from .geo import chunk_box, geom_to_merc, tiles_for_bbox
from .rasters import Mosaic
from .sensitive import load_sensitive
from .sources import read_osm, read_overture_buildings, read_overture_places

log = logging.getLogger("bumi")
_STATE: State | None = None


def _inputs(raw: Path) -> dict[str, list[Path]]:
    # set(): berkas seperti area.osm.pbf cocok dengan "*.pbf" dan "*.osm.pbf"; tanpa dedup ia terbaca dua kali
    # (waktu baca ganda dan fitur OSM terduplikasi).
    g = lambda sub, pats: sorted({p for pat in pats for p in (raw / sub).glob(pat)}) if (raw / sub).exists() else []
    return {
        "osm": g("osm", ["*.pbf", "*.osm", "*.osm.xml", "*.osm.pbf"]),
        "dem": g("dem", ["*.tif"]),
        "wc": g("worldcover", ["*.tif"]),
        "ov_b": g("overture", ["buildings.parquet"]),
        "ov_p": g("overture", ["places.parquet"]),
    }


def merge_features(osm: dict, ov_buildings: list[dict], ov_places: list[dict]) -> dict:
    """Gabungkan OSM + Overture. Overture dipakai untuk bangunan/tempat; OSM mengisi yang belum ada."""
    feats = {k: list(v) for k, v in osm.items()}
    # alamat OSM -> bangunan Overture
    if ov_buildings:
        tree = shapely.STRtree([b["geom"] for b in ov_buildings])
        for ap in osm["addr_points"]:
            for i in tree.query(ap["geom"], predicate="within"):
                if not ov_buildings[int(i)]["addr"]:
                    ov_buildings[int(i)]["addr"] = ap["addr"]
        extra = []
        for b in osm["buildings"]:
            hit = tree.query(b["geom"], predicate="intersects")
            overlap = any(b["geom"].intersection(ov_buildings[int(i)]["geom"]).area
                          > 0.5 * min(b["geom"].area, ov_buildings[int(i)]["geom"].area) for i in hit)
            if not overlap:
                extra.append(b)
        feats["buildings"] = ov_buildings + extra
    # POI: buang tempat Overture yang sejenis dalam 40 m dari POI OSM
    if ov_places:
        otree = shapely.STRtree([p["geom"] for p in osm["pois"]]) if osm["pois"] else None
        for p in ov_places:
            if otree is not None:
                near = otree.query(p["geom"].buffer(40))
                if any(osm["pois"][int(i)]["kind"] == p["kind"] for i in near):
                    continue
            feats["pois"].append(p)
    # sungai/kanal -> poligon air
    for w in feats.pop("waterways"):
        feats["landcover"].append({"geom": w["geom"].buffer(w["width"] / 2), "cls": "water"})
    feats.pop("addr_points")
    return feats


def load_state(raw: Path, work: Path, bbox, sensitive_path: Path | None) -> State:
    inp = _inputs(raw)
    if not inp["osm"]:
        raise SystemExit(f"Tidak ada berkas OSM di {raw/'osm'}. Jalankan `fetch` dulu.")
    key = json.dumps([[(str(p), p.stat().st_size, int(p.stat().st_mtime)) for ps in inp.values() for p in ps], list(bbox), 3])
    cache = work / "features.pkl"
    feats = None
    if cache.exists():
        try:
            k, feats = pickle.loads(cache.read_bytes())
            feats = feats if k == key else None
        except Exception:  # noqa: BLE001 - cache rusak -> bangun ulang
            feats = None
    if feats is None:
        osm = {k: [] for k in ("roads", "waterways", "buildings", "landcover", "pois", "addr_points")}
        for p in inp["osm"]:
            part = read_osm(p, bbox)
            for k in osm:
                osm[k] += part[k]
        ovb = read_overture_buildings(inp["ov_b"][0], bbox) if inp["ov_b"] else []
        ovp = read_overture_places(inp["ov_p"][0], bbox) if inp["ov_p"] else []
        if not ovb:
            log.warning("Overture bangunan tidak ada: memakai bangunan OSM saja (ID = hash geometri).")
        feats = merge_features(osm, ovb, ovp)
        work.mkdir(parents=True, exist_ok=True)
        cache.write_bytes(pickle.dumps((key, feats), protocol=5))
    dem = Mosaic(inp["dem"]) if inp["dem"] else None
    wc = Mosaic(inp["wc"]) if inp["wc"] else None
    if dem is None:
        log.warning("DEM tidak ada: medan akan datar (0 m).")
    if wc is None:
        log.warning("WorldCover tidak ada: tutupan lahan hanya dari OSM.")
    return State(feats, dem, wc, load_sensitive(sensitive_path))


def select_tiles(st: State, bbox, cfg: dict | None, use_corridor: bool, buffer_m: float | None):
    tiles = tiles_for_bbox(tuple(bbox))
    if not use_corridor or not cfg:
        return tiles
    c = cfg.get("corridor") or {}
    rx = re.compile(c.get("name_regex", "$^"), re.I)
    toll = [r["geom"] for r in st.f["roads"]
            if r["props"]["toll"] and r["props"]["cls"] in ("motorway", "trunk") and rx.search(r["props"]["name"])]
    if toll:
        spine = unary_union(toll)
        log.info("Koridor: %d ruas tol cocok '%s' di OSM", len(toll), c.get("name_regex"))
    elif c.get("fallback_polyline_lnglat"):
        spine = geom_to_merc(LineString(c["fallback_polyline_lnglat"]))
        log.warning("Ruas tol tidak ditemukan di OSM: memakai polyline perkiraan dari config")
    else:
        return tiles
    zone = prep(spine.buffer(buffer_m or c.get("buffer_m", 3000)))
    return [t for t in tiles if zone.intersects(chunk_box(*t))]


def _work(args):
    x, y, out_dir, force = args
    path = out_dir / "chunks" / "15" / str(x) / f"{y}.json.gz"
    if path.exists() and not force:
        return x, y, "skip", None
    chunk, stats = build_chunk(_STATE, x, y)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_bytes(dump_chunk(chunk))
    os.replace(tmp, path)  # atomik: proses yang terhenti tidak meninggalkan chunk setengah jadi
    return x, y, "built", stats


def run_build(bbox, out_dir: Path, raw: Path, work: Path, workers: int, force: bool, limit: int | None,
              cfg: dict | None, sensitive_path: Path | None, use_corridor: bool = True,
              buffer_m: float | None = None, only: list[tuple[int, int]] | None = None):
    global _STATE
    t0 = time.time()
    _STATE = load_state(raw, work, bbox, sensitive_path)
    tiles = only or select_tiles(_STATE, bbox, cfg, use_corridor, buffer_m)
    if limit:
        tiles = tiles[:limit]
    log.info("Memproses %d tile dengan %d worker", len(tiles), workers)
    out_dir.mkdir(parents=True, exist_ok=True)
    log_path = out_dir / "build_log.jsonl"
    jobs = [(x, y, out_dir, force) for x, y in tiles]
    n_built = n_skip = 0
    with log_path.open("a", encoding="utf-8") as lf:
        def handle(res):
            nonlocal n_built, n_skip
            x, y, status, stats = res
            if status == "skip":
                n_skip += 1
                return
            n_built += 1
            lf.write(json.dumps({"x": x, "y": y, "stats": stats}) + "\n")
            lf.flush()
            if n_built % 25 == 0:
                log.info("  %d/%d tile selesai", n_built + n_skip, len(jobs))
        if workers > 1 and "fork" in mp.get_all_start_methods():
            with mp.get_context("fork").Pool(workers) as pool:
                for res in pool.imap_unordered(_work, jobs, chunksize=4):
                    handle(res)
        else:
            for j in jobs:
                handle(_work(j))
    log.info("Selesai: %d dibuat, %d dilewati (sudah ada) dalam %.1f dtk", n_built, n_skip, time.time() - t0)
    return n_built, n_skip
