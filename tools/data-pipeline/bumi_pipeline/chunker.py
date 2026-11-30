"""Membangun satu chunk skema v1 dari State fitur dan raster."""
from __future__ import annotations

import base64
import gzip
import json
from collections import Counter

import numpy as np
import shapely
from shapely.geometry import Polygon, box
from shapely.ops import unary_union
from shapely.geometry.polygon import orient

from . import classify as C
from .geo import CHUNK_M, chunk_box, chunk_origin, to_local
from .rasters import terrain_grid, worldcover_polygons

LC_ORDER = ["bare", "urban", "grass", "crop", "shrub", "paddy", "oilpalm", "forest", "mangrove", "water"]


def _lines(g):
    if g.is_empty:
        return []
    if g.geom_type == "LineString":
        return [g]
    if hasattr(g, "geoms"):
        return [p for sub in g.geoms for p in _lines(sub)]
    return []


def _polys(g):
    if g.is_empty:
        return []
    if g.geom_type == "Polygon":
        return [g]
    if hasattr(g, "geoms"):
        return [p for sub in g.geoms for p in _polys(sub)]
    return []


def _ring(poly: Polygon, ox, oy, simp: float):
    p = orient(poly.simplify(simp) if simp else poly, 1.0)
    pts = to_local(list(p.exterior.coords)[:-1], ox, oy)
    return pts if len(pts) >= 3 else None


class State:
    """Fitur + indeks spasial + raster. Dibuat sekali, lalu dibagi ke worker lewat fork."""

    def __init__(self, features: dict, dem=None, wc=None, sensitive=None):
        self.f = features
        self.dem, self.wc = dem, wc
        self.sensitive = unary_union(sensitive) if sensitive else None
        self.trees = {k: shapely.STRtree([i["geom"] for i in features[k]])
                      for k in ("roads", "buildings", "landcover", "pois")}


def build_chunk(st: State, x: int, y: int):
    ox, oy = chunk_origin(x, y)
    cbox = chunk_box(x, y)
    stats: Counter = Counter()

    # --- jalan
    roads = []
    for i in st.trees["roads"].query(cbox):
        r = st.f["roads"][int(i)]
        pieces = [p for p in _lines(r["geom"].intersection(cbox)) if p.length >= 1.0]
        for k, p in enumerate(pieces):
            coords = list(p.simplify(0.5).coords)
            if r["props"]["reverse"]:
                coords.reverse()
            pr = r["props"]
            roads.append({"id": r["id"] + (f"_{k}" if k else ""), "cls": pr["cls"], "lanes": pr["lanes"],
                          "oneway": pr["oneway"], "toll": pr["toll"], "bridge": pr["bridge"],
                          "tunnel": pr["tunnel"], "name": pr["name"], "pts": to_local(coords, ox, oy)})
            stats[f"road:{pr['cls']}"] += 1
            stats["road:toll"] += pr["toll"]
    roads.sort(key=lambda r: r["id"])

    # --- bangunan (dimiliki chunk yang memuat titik representatifnya; cincin tidak dipotong)
    buildings, seen = [], set()
    near = cbox.buffer(250)
    for i in st.trees["buildings"].query(near):
        b = st.f["buildings"][int(i)]
        for k, poly in enumerate(_polys(b["geom"])):
            rp = poly.representative_point()
            if not (ox <= rp.x < ox + CHUNK_M and oy <= rp.y < oy + CHUNK_M) or poly.area < 4.0:
                continue
            if st.sensitive is not None and st.sensitive.intersects(poly):
                stats["excluded:building"] += 1
                continue
            ring = _ring(poly, ox, oy, 0.3)
            if ring is None:
                continue
            h, lv, roof, est = C.building_attrs(b["use"], b["height"], b["levels"], b["roof"], True)
            bid = b["id"] if b["src"] == "overture" and b["id"] else C.stable_id("b", shapely.to_wkb(shapely.set_precision(poly, 0.01)))
            if k:
                bid += f"_{k}"
            if bid in seen:
                continue
            seen.add(bid)
            buildings.append({"id": bid, "h": h, "levels": lv, "roof": roof, "use": b["use"],
                              "addr": b["addr"], "ring": ring})
            stats["bld"] += 1
            stats["bld:h_estimated"] += est
            stats["bld:addr"] += bool(b["addr"])
            stats[f"bld_src:{b['src']}"] += 1
    buildings.sort(key=lambda b: b["id"])

    # --- tutupan lahan
    osm_polys = []
    for i in st.trees["landcover"].query(cbox):
        l = st.f["landcover"][int(i)]
        g = l["geom"].intersection(cbox)
        for p in _polys(g):
            if p.area >= 20.0:
                osm_polys.append((l["cls"], p))
    osm_union = unary_union([p for _, p in osm_polys]) if osm_polys else None
    landcover = []
    for cls, g in worldcover_polygons(st.wc, x, y):
        g = g.intersection(cbox)
        if osm_union is not None:
            g = g.difference(osm_union)
        for p in _polys(g):
            if p.area >= 600.0 and (ring := _ring(p, ox, oy, 0)):
                landcover.append({"cls": cls, "ring": ring})
                stats[f"lc_wc:{cls}"] += 1
    for cls, p in sorted(osm_polys, key=lambda t: LC_ORDER.index(t[0])):
        if ring := _ring(p, ox, oy, 1.0):
            landcover.append({"cls": cls, "ring": ring})
            stats[f"lc_osm:{cls}"] += 1

    # --- POI
    pois = []
    for i in st.trees["pois"].query(cbox):
        p = st.f["pois"][int(i)]
        g = p["geom"]
        if not (ox <= g.x < ox + CHUNK_M and oy <= g.y < oy + CHUNK_M):
            continue
        if st.sensitive is not None and st.sensitive.intersects(g):
            stats["excluded:poi"] += 1
            continue
        pois.append({"id": p["id"], "kind": p["kind"], "name": p["name"],
                     "x": round(float(g.x - ox), 2), "y": round(float(g.y - oy), 2)})
        stats[f"poi:{p['kind']}"] += 1
    pois.sort(key=lambda p: p["id"])

    # --- medan
    h = terrain_grid(st.dem, x, y)
    q = np.round(h * 10)
    stats["terrain:clamped"] += int(((q > 32767) | (q < -32768)).sum())
    q = np.clip(q, -32768, 32767).astype("<i2")
    chunk = {
        "v": 1, "id": {"z": 15, "x": x, "y": y},
        "terrain": {"res": 65, "minH": float(q.min()) / 10, "maxH": float(q.max()) / 10,
                    "heights": base64.b64encode(q.tobytes()).decode("ascii")},
        "roads": roads, "buildings": buildings, "landcover": landcover, "pois": pois,
    }
    return chunk, dict(stats)


def dump_chunk(chunk: dict) -> bytes:
    raw = json.dumps(chunk, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return gzip.compress(raw, compresslevel=9, mtime=0)
