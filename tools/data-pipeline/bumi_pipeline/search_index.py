"""Indeks pencarian untuk tabel geo_index: kolom nama, alamat, jenis, building_id, lat, lng."""
from __future__ import annotations

import csv
from pathlib import Path

import pyarrow as pa
import pyarrow.parquet as pq
from shapely.geometry import LineString, Point, Polygon

from .geo import chunk_origin, merc_to_lnglat
from .validate import iter_chunks

COLUMNS = ["nama", "alamat", "jenis", "building_id", "lat", "lng"]


def build_rows(out: Path):
    for f, c in iter_chunks(out):
        ox, oy = chunk_origin(c["id"]["x"], c["id"]["y"])
        polys = [(b, Polygon(b["ring"])) for b in c["buildings"]]

        def ll(x, y):
            lng, lat = merc_to_lnglat(ox + x, oy + y)
            return round(float(lat), 6), round(float(lng), 6)

        for p in c["pois"]:
            if not p["name"]:
                continue
            pt = Point(p["x"], p["y"])
            host = next((b for b, poly in polys if poly.contains(pt)), None)
            lat, lng = ll(p["x"], p["y"])
            yield [p["name"], host["addr"] if host else "", p["kind"], host["id"] if host else "", lat, lng]
        for b, poly in polys:
            if b["addr"]:
                rp = poly.representative_point()
                lat, lng = ll(rp.x, rp.y)
                yield [b["addr"], b["addr"], "bangunan", b["id"], lat, lng]
        seen = set()
        for r in c["roads"]:
            if r["name"] and r["name"] not in seen and r["cls"] not in ("path", "track"):
                seen.add(r["name"])
                mid = LineString(r["pts"]).interpolate(0.5, normalized=True)
                lat, lng = ll(mid.x, mid.y)
                yield [r["name"], "", "jalan", "", lat, lng]


def run_search_index(out: Path, dest_dir: Path | None = None) -> tuple[int, Path, Path]:
    dest = dest_dir or out
    rows = list(build_rows(out))
    csv_path, pq_path = dest / "geo_index.csv", dest / "geo_index.parquet"
    with csv_path.open("w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(COLUMNS)
        w.writerows(rows)
    cols = list(zip(*rows)) if rows else [[]] * len(COLUMNS)
    tbl = pa.table({c: list(v) for c, v in zip(COLUMNS, cols)})
    pq.write_table(tbl, pq_path)
    return len(rows), csv_path, pq_path
