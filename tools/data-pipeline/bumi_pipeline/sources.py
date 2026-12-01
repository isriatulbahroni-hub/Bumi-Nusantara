"""Pembaca sumber lokal: OSM (.pbf/.osm) lewat pyosmium dan Overture (parquet) lewat pyarrow.

Semua geometri dikeluarkan dalam Mercator (meter) sebagai objek shapely.
"""
from __future__ import annotations

import logging
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import Point, box

from . import classify as C
from .geo import geom_to_merc, lnglat_to_merc

log = logging.getLogger("bumi")


def _wkb(s):
    return shapely.from_wkb(s, ) if isinstance(s, (bytes, bytearray)) else shapely.from_wkb(bytes.fromhex(s))


def read_osm(path: Path, bbox: tuple[float, float, float, float]) -> dict:
    """Baca satu berkas OSM. Hanya fitur yang beririsan dengan bbox (lng/lat) yang disimpan."""
    import osmium

    wf = osmium.geom.WKBFactory()
    bb = box(*bbox)
    out = {"roads": [], "waterways": [], "buildings": [], "landcover": [], "pois": [], "addr_points": []}
    fp = osmium.FileProcessor(str(path)).with_locations().with_areas()
    n = 0
    for o in fp:
        if len(o.tags) == 0:
            continue
        try:
            if o.is_node():
                t = {x.k: x.v for x in o.tags}
                g = _wkb(wf.create_point(o))
                if not bb.intersects(g):
                    continue
                kind = C.osm_poi_kind(t)
                if kind:
                    out["pois"].append({"geom": g, "kind": kind, "name": t.get("name", ""), "id": f"p_osm_n{o.id}"})
                addr = C.osm_address(t)
                if addr and t.get("addr:housenumber"):
                    out["addr_points"].append({"geom": g, "addr": addr})
            elif o.is_way():
                t = {x.k: x.v for x in o.tags}
                if "highway" in t:
                    props = C.road_props(t)
                    if props is None:
                        continue
                    g = _wkb(wf.create_linestring(o))
                    if g.is_empty or not bb.intersects(g):
                        continue
                    out["roads"].append({"geom": g, "props": props, "id": f"r_osm_w{o.id}"})
                elif t.get("waterway") in C.WATERWAY_WIDTH_M:
                    g = _wkb(wf.create_linestring(o))
                    if bb.intersects(g):
                        out["waterways"].append({"geom": g, "width": C.WATERWAY_WIDTH_M[t["waterway"]]})
            elif o.is_area():
                t = {x.k: x.v for x in o.tags}
                aid = f"{'w' if o.from_way() else 'r'}{o.orig_id()}"
                want_b = "building" in t and t.get("building") != "no"
                lc = C.osm_landcover(t)
                kind = C.osm_poi_kind(t) if not want_b or t.get("amenity") or t.get("shop") else None
                if not (want_b or lc or kind):
                    continue
                g = _wkb(wf.create_multipolygon(o))
                if g.is_empty or not bb.intersects(g):
                    continue
                if want_b:
                    use = C.osm_building_use(t)
                    out["buildings"].append({
                        "geom": g, "id": f"b_osm_{aid}", "use": use,
                        "height": C._float(t.get("height")), "levels": C._int(t.get("building:levels")),
                        "roof": t.get("roof:shape"), "addr": C.osm_address(t), "src": "osm",
                    })
                    if C.osm_address(t):
                        out["addr_points"].append({"geom": g.representative_point(), "addr": C.osm_address(t)})
                if lc:
                    out["landcover"].append({"geom": g, "cls": lc})
                if kind:
                    out["pois"].append({"geom": g.representative_point(), "kind": kind,
                                        "name": t.get("name", ""), "id": f"p_osm_{aid}"})
        except (RuntimeError, ValueError, osmium.InvalidLocationError):
            continue  # geometri rusak/tidak lengkap dilewati
        n += 1
    log.info("OSM %s: %d objek bertag diproses", path.name, n)
    return {k: _project(v) for k, v in out.items()}


def _project(items: list[dict]) -> list[dict]:
    if not items:
        return items
    geoms = np.array([i["geom"] for i in items], dtype=object)
    proj = shapely.transform(geoms, lambda c: np.column_stack(lnglat_to_merc(c[:, 0], c[:, 1])))
    for it, g in zip(items, proj):
        it["geom"] = g
    return items


def read_overture_buildings(path: Path, bbox) -> list[dict]:
    """Baca buildings Overture (skema v1.x maupun v2.0.0; kolom yang dipakai tidak berubah di v2.0.0)."""
    import pyarrow.parquet as pq

    names = set(pq.ParquetFile(path).schema_arrow.names)
    cols = [c for c in ("id", "geometry", "height", "num_floors", "class", "subtype", "roof_shape", "names") if c in names]
    tbl = pq.read_table(path, columns=cols).to_pydict()
    geoms = shapely.from_wkb(np.array(tbl["geometry"], dtype=object))
    bb = box(*bbox)
    keep = shapely.intersects(geoms, bb)
    items = []
    # Kolom kosong dibuat SEKALI. (Dulu `tbl.get(k, [None] * len(geoms))` membuat list sepanjang seluruh data
    # di setiap bangunan: O(N^2), berjam-jam untuk jutaan bangunan.)
    none_col = [None] * len(geoms)
    col = {k: tbl.get(k) or none_col for k in ("id", "height", "num_floors", "class", "subtype", "roof_shape")}
    for i in np.flatnonzero(keep):
        g = geoms[i]
        if g.geom_type not in ("Polygon", "MultiPolygon") or g.is_empty:
            continue
        # class lebih spesifik dari subtype; coba class dulu lalu subtype (lihat classify.overture_building_use)
        use = C.overture_building_use(col["class"][i], col["subtype"][i])
        rid = col["id"][i]
        items.append({
            "geom": g, "id": f"b_{rid}" if rid else None, "use": use,
            "height": col["height"][i],
            "levels": col["num_floors"][i],
            "roof": col["roof_shape"][i], "addr": "", "src": "overture",
        })
    out = _project(items)
    log.info("Overture buildings: %d dalam bbox", len(out))
    return out


def read_overture_places(path: Path, bbox) -> list[dict]:
    """Baca places Overture skema v2.0.0: kategori dari `taxonomy` (primary, hierarchy) dan `basic_category`."""
    import pyarrow.parquet as pq

    names = set(pq.ParquetFile(path).schema_arrow.names)
    if "taxonomy" not in names and "basic_category" not in names:
        hint = " (berkas memakai skema lama dengan `categories`)" if "categories" in names else ""
        raise SystemExit(f"{path}: tidak ada kolom taxonomy/basic_category{hint}. "
                         "Jalankan ulang `fetch` dengan rilis Overture >= 2026-09-23.0 (skema v2.0.0).")
    cols = [c for c in ("id", "geometry", "names", "basic_category", "taxonomy", "addresses") if c in names]
    tbl = pq.read_table(path, columns=cols).to_pydict()
    geoms = shapely.from_wkb(np.array(tbl["geometry"], dtype=object))
    bb = box(*bbox)
    none_col = [None] * len(geoms)
    items = []
    for i in np.flatnonzero(shapely.intersects(geoms, bb)):
        g = geoms[i]
        if g.geom_type != "Point":
            continue
        nm = (tbl.get("names", none_col)[i] or {}).get("primary") or ""
        kind = C.overture_place_kind(tbl.get("taxonomy", none_col)[i], tbl.get("basic_category", none_col)[i])
        items.append({"geom": g, "kind": kind, "name": nm, "id": f"p_{tbl['id'][i]}"})
    out = _project(items)
    log.info("Overture places: %d dalam bbox", len(out))
    return out
