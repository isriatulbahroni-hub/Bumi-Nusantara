"""Basemap PMTiles (MVT) untuk MapLibre. Dibuat dari chunk z15, jadi tile z15 = chunk."""
from __future__ import annotations

import gzip
import json
from collections import defaultdict
from pathlib import Path

import mapbox_vector_tile
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer
from shapely.geometry import LineString, Point, Polygon, box

from .geo import chunk_origin, merc_to_lnglat, tile_bounds_merc
from .validate import iter_chunks

ROAD_MIN_ZOOM = {"motorway": 10, "trunk": 10, "primary": 11, "secondary": 12, "tertiary": 13,
                 "residential": 14, "service": 15, "track": 15, "path": 15}
LC_MIN_ZOOM = {"water": 10, "forest": 11, "mangrove": 11, "paddy": 12, "oilpalm": 12, "crop": 12,
               "urban": 11, "grass": 13, "shrub": 13, "bare": 13}
BUILDINGS_MIN_ZOOM = 14
POI_MIN_ZOOM = 14


def run_basemap(out: Path, dest: Path, min_zoom: int = 10, max_zoom: int = 15) -> dict:
    feats = defaultdict(lambda: {"roads": [], "landcover": [], "buildings": [], "pois": []})
    lons, lats = [], []
    for _, c in iter_chunks(out):
        x, y = c["id"]["x"], c["id"]["y"]
        ox, oy = chunk_origin(x, y)
        sh = lambda pts: [(ox + px, oy + py) for px, py in pts]
        d = {"roads": [(r, LineString(sh(r["pts"]))) for r in c["roads"]],
             "landcover": [(l, Polygon(sh(l["ring"]))) for l in c["landcover"]],
             "buildings": [(b, Polygon(sh(b["ring"]))) for b in c["buildings"]],
             "pois": [(p, Point(ox + p["x"], oy + p["y"])) for p in c["pois"]]}
        feats[(x, y)] = d
        lng, lat = merc_to_lnglat(ox, oy)
        lons.append(float(lng)); lats.append(float(lat))
    if not feats:
        raise SystemExit("Tidak ada chunk di " + str(out))

    tiles = []
    for z in range(min_zoom, max_zoom + 1):
        shift = 15 - z
        groups = defaultdict(list)
        for (x, y) in feats:
            groups[(x >> shift, y >> shift)].append((x, y))
        for (tx, ty), members in groups.items():
            b = tile_bounds_merc(z, tx, ty)
            clip = box(*b).buffer((b[2] - b[0]) / 4096 * 8)
            tol = (b[2] - b[0]) / 4096 * 1.5
            layers = {"roads": [], "landcover": [], "buildings": [], "pois": []}
            for m in members:
                d = feats[m]
                for r, g in d["roads"]:
                    if ROAD_MIN_ZOOM[r["cls"]] <= z:
                        g = g.simplify(tol)
                        if not g.is_empty:
                            layers["roads"].append({"geometry": g, "properties": {
                                "cls": r["cls"], "name": r["name"], "toll": int(r["toll"]),
                                "bridge": int(r["bridge"]), "tunnel": int(r["tunnel"])}})
                for l, g in d["landcover"]:
                    if LC_MIN_ZOOM[l["cls"]] <= z and g.is_valid:
                        layers["landcover"].append({"geometry": g.simplify(tol), "properties": {"cls": l["cls"]}})
                if z >= BUILDINGS_MIN_ZOOM:
                    for bld, g in d["buildings"]:
                        if g.is_valid:
                            layers["buildings"].append({"geometry": g, "properties": {"h": bld["h"], "use": bld["use"]}})
                if z >= POI_MIN_ZOOM:
                    for p, g in d["pois"]:
                        layers["pois"].append({"geometry": g, "properties": {"kind": p["kind"], "name": p["name"]}})
            for ly in layers.values():
                for f in ly:
                    f["geometry"] = f["geometry"].intersection(clip)
                ly[:] = [f for f in ly if not f["geometry"].is_empty]
            payload = [{"name": n, "features": f} for n, f in layers.items() if f]
            if not payload:
                continue
            mvt = mapbox_vector_tile.encode(payload, default_options={"quantize_bounds": b, "extents": 4096})
            tiles.append((zxy_to_tileid(z, tx, ty), gzip.compress(mvt, mtime=0)))
    tiles.sort(key=lambda t: t[0])
    dest.parent.mkdir(parents=True, exist_ok=True)
    minlon, maxlon, minlat, maxlat = min(lons), max(lons) + 0.012, min(lats), max(lats) + 0.011
    with dest.open("wb") as fh:
        w = Writer(fh)
        for tid, data in tiles:
            w.write_tile(tid, data)
        w.finalize({
            "tile_type": TileType.MVT, "tile_compression": Compression.GZIP,
            "min_zoom": min_zoom, "max_zoom": max_zoom,
            "min_lon_e7": int(minlon * 1e7), "min_lat_e7": int(minlat * 1e7),
            "max_lon_e7": int(maxlon * 1e7), "max_lat_e7": int(maxlat * 1e7),
            "center_zoom": 13, "center_lon_e7": int((minlon + maxlon) / 2 * 1e7),
            "center_lat_e7": int((minlat + maxlat) / 2 * 1e7),
        }, {"name": "Bumi Nusantara basemap (pilot)", "format": "pbf",
            "attribution": "© OpenStreetMap contributors, Overture Maps Foundation, ESA WorldCover, Copernicus DEM",
            "vector_layers": [{"id": n, "fields": {}} for n in ("roads", "landcover", "buildings", "pois")]})
    return {"tiles": len(tiles), "bytes": dest.stat().st_size}
