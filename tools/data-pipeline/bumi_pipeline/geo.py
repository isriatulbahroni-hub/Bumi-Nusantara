"""Matematika koordinat. Harus identik dengan packages/core/src/coords.ts (EPSG:3857, meter)."""
from __future__ import annotations

import math

import numpy as np
import shapely
from shapely.geometry import box

R = 6378137.0
HALF = math.pi * R
Z = 15
CHUNK_M = 2 * HALF / 2**Z
TERRAIN_RES = 65


def lnglat_to_merc(lng, lat):
    """Skalar atau array numpy -> (x, y) Mercator meter."""
    lng = np.asarray(lng, dtype=float)
    lat = np.clip(np.asarray(lat, dtype=float), -85.0511287798066, 85.0511287798066)
    x = R * np.radians(lng)
    y = R * np.log(np.tan(np.pi / 4 + np.radians(lat) / 2))
    return x, y


def merc_to_lnglat(x, y):
    x = np.asarray(x, dtype=float)
    y = np.asarray(y, dtype=float)
    lng = np.degrees(x / R)
    lat = np.degrees(2 * np.arctan(np.exp(y / R)) - np.pi / 2)
    return lng, lat


def geom_to_merc(geom):
    return shapely.transform(geom, lambda c: np.column_stack(lnglat_to_merc(c[:, 0], c[:, 1])))


def geom_to_lnglat(geom):
    return shapely.transform(geom, lambda c: np.column_stack(merc_to_lnglat(c[:, 0], c[:, 1])))


def tile_of_merc(x: float, y: float) -> tuple[int, int]:
    return int(math.floor((x + HALF) / CHUNK_M)), int(math.floor((HALF - y) / CHUNK_M))


def chunk_origin(x: int, y: int) -> tuple[float, float]:
    """Sudut barat daya chunk (Mercator)."""
    return x * CHUNK_M - HALF, HALF - (y + 1) * CHUNK_M


def chunk_box(x: int, y: int):
    ox, oy = chunk_origin(x, y)
    return box(ox, oy, ox + CHUNK_M, oy + CHUNK_M)


def tile_bounds_merc(z: int, x: int, y: int) -> tuple[float, float, float, float]:
    size = 2 * HALF / 2**z
    minx = x * size - HALF
    maxy = HALF - y * size
    return minx, maxy - size, minx + size, maxy


def tiles_for_bbox(bbox: tuple[float, float, float, float]) -> list[tuple[int, int]]:
    """bbox = (minlng, minlat, maxlng, maxlat) -> daftar (x, y) chunk z15."""
    x0, y0 = lnglat_to_merc(bbox[0], bbox[1])
    x1, y1 = lnglat_to_merc(bbox[2], bbox[3])
    tx0, ty1 = tile_of_merc(float(x0), float(y0))  # barat daya: y terbesar
    tx1, ty0 = tile_of_merc(float(x1), float(y1))  # timur laut: y terkecil
    return [(x, y) for x in range(tx0, tx1 + 1) for y in range(ty0, ty1 + 1)]


def to_local(coords, ox: float, oy: float, nd: int = 2) -> list[list[float]]:
    return [[round(float(px - ox), nd), round(float(py - oy), nd)] for px, py in coords]
