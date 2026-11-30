"""Daftar lokasi sensitif: detail bangunan/POI di dalam area dihilangkan dari chunk."""
from __future__ import annotations

import json
from pathlib import Path

from shapely.geometry import Point, Polygon

from .geo import geom_to_merc, lnglat_to_merc


def load_sensitive(path: Path | None):
    """Kembalikan daftar geometri Mercator dari entri yang enabled."""
    if path is None or not Path(path).exists():
        return []
    cfg = json.loads(Path(path).read_text(encoding="utf-8"))
    out = []
    for loc in cfg.get("locations", []):
        if not loc.get("enabled", True):
            continue
        if loc["type"] == "circle":
            lng, lat = loc["center_lnglat"]
            x, y = lnglat_to_merc(lng, lat)
            out.append(Point(float(x), float(y)).buffer(float(loc["radius_m"])))
        elif loc["type"] == "polygon":
            out.append(geom_to_merc(Polygon(loc["ring_lnglat"])))
        else:
            raise ValueError(f"sensitive_locations: type tidak dikenal: {loc['type']}")
    return out
