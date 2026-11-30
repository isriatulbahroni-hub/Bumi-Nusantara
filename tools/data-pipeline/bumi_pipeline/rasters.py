"""Pengambilan sampel DEM (tinggi medan) dan WorldCover (tutupan lahan) dari GeoTIFF lokal."""
from __future__ import annotations

from pathlib import Path

import numpy as np
import rasterio
from rasterio.features import shapes
from rasterio.windows import Window
from shapely.geometry import shape

from . import classify as C
from .geo import CHUNK_M, TERRAIN_RES, chunk_origin, geom_to_merc, merc_to_lnglat


class Mosaic:
    """Kumpulan GeoTIFF lon/lat (north-up) yang diperlakukan sebagai satu raster."""

    def __init__(self, files: list[Path]):
        self.files = [Path(f) for f in files]
        self.bounds = []
        for f in self.files:
            with rasterio.open(f) as ds:
                if ds.crs is None or ds.crs.to_epsg() != 4326:
                    raise ValueError(f"{f}: CRS harus EPSG:4326")
                self.bounds.append(ds.bounds)

    def _window(self, ds, west, south, east, north, pad=1):
        a = ds.transform
        c0 = int(np.floor((west - a.c) / a.a)) - pad
        c1 = int(np.ceil((east - a.c) / a.a)) + pad
        r0 = int(np.floor((north - a.f) / a.e)) - pad
        r1 = int(np.ceil((south - a.f) / a.e)) + pad
        c0, r0 = max(c0, 0), max(r0, 0)
        c1, r1 = min(c1, ds.width), min(r1, ds.height)
        return Window(c0, r0, max(c1 - c0, 0), max(r1 - r0, 0))

    def sample(self, lng: np.ndarray, lat: np.ndarray) -> np.ndarray:
        """Interpolasi bilinear; NaN bila titik di luar semua berkas."""
        out = np.full(lng.shape, np.nan)
        for f, b in zip(self.files, self.bounds):
            m = (lng >= b.left) & (lng <= b.right) & (lat >= b.bottom) & (lat <= b.top) & np.isnan(out)
            if not m.any():
                continue
            with rasterio.open(f) as ds:
                w = self._window(ds, lng[m].min(), lat[m].min(), lng[m].max(), lat[m].max())
                if w.width == 0 or w.height == 0:
                    continue
                arr = ds.read(1, window=w).astype(float)
                if ds.nodata is not None:
                    arr[arr == ds.nodata] = np.nan
                a = ds.transform
                col = (lng[m] - a.c) / a.a - 0.5 - w.col_off
                row = (lat[m] - a.f) / a.e - 0.5 - w.row_off
                c0 = np.clip(np.floor(col).astype(int), 0, arr.shape[1] - 1)
                r0 = np.clip(np.floor(row).astype(int), 0, arr.shape[0] - 1)
                c1, r1 = np.minimum(c0 + 1, arr.shape[1] - 1), np.minimum(r0 + 1, arr.shape[0] - 1)
                fc, fr = np.clip(col - c0, 0, 1), np.clip(row - r0, 0, 1)
                v = (arr[r0, c0] * (1 - fc) * (1 - fr) + arr[r0, c1] * fc * (1 - fr)
                     + arr[r1, c0] * (1 - fc) * fr + arr[r1, c1] * fc * fr)
                out[m] = v
        return out

    def read_window(self, west, south, east, north):
        """Baca (array, transform) irisan pertama yang meliputi bbox; None bila tidak ada."""
        for f, b in zip(self.files, self.bounds):
            if west < b.right and east > b.left and south < b.top and north > b.bottom:
                with rasterio.open(f) as ds:
                    w = self._window(ds, west, south, east, north, pad=0)
                    if w.width == 0 or w.height == 0:
                        continue
                    return ds.read(1, window=w), ds.window_transform(w)
        return None


def terrain_grid(dem: Mosaic | None, x: int, y: int) -> np.ndarray:
    """65x65 tinggi (meter), baris dari selatan, titik sudut-ke-sudut (tepi dibagi dengan chunk tetangga)."""
    ox, oy = chunk_origin(x, y)
    step = CHUNK_M / (TERRAIN_RES - 1)
    xs = ox + np.arange(TERRAIN_RES) * step
    ys = oy + np.arange(TERRAIN_RES) * step
    gx, gy = np.meshgrid(xs, ys)  # baris pertama = selatan
    if dem is None:
        return np.zeros((TERRAIN_RES, TERRAIN_RES))
    lng, lat = merc_to_lnglat(gx, gy)
    h = dem.sample(lng, lat)
    return np.nan_to_num(h, nan=0.0)


def worldcover_polygons(wc: Mosaic | None, x: int, y: int, min_area_m2: float = 600.0, simplify_m: float = 8.0):
    """Vektorisasi WorldCover untuk satu chunk -> [(kelas, polygon Mercator)]."""
    if wc is None:
        return []
    ox, oy = chunk_origin(x, y)
    west, south = merc_to_lnglat(ox, oy)
    east, north = merc_to_lnglat(ox + CHUNK_M, oy + CHUNK_M)
    res = wc.read_window(float(west), float(south), float(east), float(north))
    if res is None:
        return []
    arr, tr = res
    arr = arr.astype(np.uint8)
    out = []
    for geom, val in shapes(arr, mask=arr != 0, transform=tr):
        cls = C.WORLDCOVER_MAP.get(int(val))
        if cls is None:
            continue
        g = geom_to_merc(shape(geom))
        if g.area < min_area_m2:
            continue
        out.append((cls, g.simplify(simplify_m)))
    return out
