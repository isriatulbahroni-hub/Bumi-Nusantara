"""Pemetaan tag OSM / kategori Overture ke kelas skema v1. Semua aturan di sini adalah heuristik."""
from __future__ import annotations

import hashlib
import re

ROAD_MAP = {
    "motorway": "motorway", "motorway_link": "motorway",
    "trunk": "trunk", "trunk_link": "trunk",
    "primary": "primary", "primary_link": "primary",
    "secondary": "secondary", "secondary_link": "secondary",
    "tertiary": "tertiary", "tertiary_link": "tertiary",
    "residential": "residential", "unclassified": "residential", "living_street": "residential",
    "service": "service", "track": "track",
    "path": "path", "footway": "path", "cycleway": "path", "bridleway": "path", "steps": "path",
}
DEFAULT_LANES = {"motorway": 2, "trunk": 2, "primary": 2, "secondary": 2, "tertiary": 2,
                 "residential": 2, "service": 1, "track": 1, "path": 1}


def _int(v, default=None):
    if v is None:
        return default
    m = re.match(r"\s*(\d+)", str(v))
    return int(m.group(1)) if m else default


def _float(v, default=None):
    if v is None:
        return default
    m = re.match(r"\s*(-?\d+(?:[.,]\d+)?)", str(v))
    return float(m.group(1).replace(",", ".")) if m else default


def road_props(tags: dict) -> dict | None:
    hw = tags.get("highway")
    cls = ROAD_MAP.get(hw or "")
    if cls is None or tags.get("area") == "yes":
        return None
    oneway_tag = tags.get("oneway")
    oneway = oneway_tag in ("yes", "true", "1", "-1") or tags.get("junction") == "roundabout"
    if oneway_tag is None and cls == "motorway":
        oneway = True
    lanes = _int(tags.get("lanes"), DEFAULT_LANES[cls]) or DEFAULT_LANES[cls]
    bridge = tags.get("bridge", "no") not in ("no", "")
    tunnel = tags.get("tunnel", "no") not in ("no", "")
    return {
        "cls": cls, "lanes": max(1, lanes), "oneway": bool(oneway),
        "reverse": oneway_tag == "-1",
        "toll": tags.get("toll") == "yes",
        "bridge": bridge, "tunnel": tunnel,
        "name": (tags.get("name") or tags.get("ref") or "").strip(),
    }


POI_AMENITY = {
    "fuel": "spbu", "marketplace": "pasar", "bank": "bank", "hospital": "rs",
    "school": "sekolah", "kindergarten": "sekolah", "university": "kampus", "college": "kampus",
    "place_of_worship": "ibadah", "restaurant": "resto", "cafe": "resto", "fast_food": "resto",
    "food_court": "resto", "ferry_terminal": "pelabuhan", "townhall": "kantor",
    "courthouse": "kantor", "police": "kantor",
}


def osm_poi_kind(tags: dict) -> str | None:
    am = tags.get("amenity")
    if am in POI_AMENITY:
        return POI_AMENITY[am]
    if tags.get("barrier") == "toll_booth" or tags.get("highway") == "toll_gantry":
        return "gerbang_tol"
    if tags.get("aeroway") == "aerodrome":
        return "bandara"
    if tags.get("railway") == "station" or tags.get("public_transport") == "station" and tags.get("train") == "yes":
        return "stasiun"
    if tags.get("harbour") == "yes" or tags.get("landuse") == "harbour" or tags.get("industrial") == "port":
        return "pelabuhan"
    if tags.get("leisure") in ("park", "garden"):
        return "taman"
    if tags.get("shop"):
        return "toko"
    if tags.get("office") in ("government", "administrative") or tags.get("amenity") == "public_building":
        return "kantor"
    if tags.get("name") and (tags.get("amenity") or tags.get("tourism")):
        return "lainnya"
    return None


# Overture places: categories.primary -> kind (pencocokan substring, urutan penting)
OVERTURE_PLACE_RULES = [
    ("gas_station", "spbu"), ("fuel", "spbu"),
    ("market", "pasar"), ("grocery", "toko"), ("supermarket", "toko"), ("convenience", "toko"),
    ("shopping", "toko"), ("store", "toko"), ("retail", "toko"),
    ("bank", "bank"), ("atm", "bank"),
    ("hospital", "rs"),
    ("university", "kampus"), ("college", "kampus"),
    ("school", "sekolah"),
    ("airport", "bandara"), ("train_station", "stasiun"), ("railway_station", "stasiun"),
    ("port", "pelabuhan"), ("ferry", "pelabuhan"),
    ("toll", "gerbang_tol"),
    ("mosque", "ibadah"), ("church", "ibadah"), ("temple", "ibadah"), ("place_of_worship", "ibadah"),
    ("religious", "ibadah"),
    ("park", "taman"),
    ("restaurant", "resto"), ("cafe", "resto"), ("coffee", "resto"), ("food", "resto"),
    ("government", "kantor"), ("office", "kantor"),
]


def overture_place_kind(category: str | None) -> str:
    c = (category or "").lower()
    for needle, kind in OVERTURE_PLACE_RULES:
        if needle in c:
            return kind
    return "lainnya"


BUILDING_USE_OSM = {
    "house": "house", "residential": "house", "detached": "house", "terrace": "house",
    "semidetached_house": "house", "bungalow": "house", "dormitory": "house", "apartments": "house",
    "retail": "shop", "commercial": "shop", "shop": "shop", "kiosk": "shop", "supermarket": "shop",
    "office": "office", "government": "office", "civic": "office", "hospital": "office",
    "school": "school", "kindergarten": "school", "university": "school", "college": "school",
    "mosque": "worship", "church": "worship", "temple": "worship", "chapel": "worship",
    "cathedral": "worship", "synagogue": "worship", "shrine": "worship", "religious": "worship",
    "industrial": "industrial", "warehouse": "industrial", "factory": "industrial", "manufacture": "industrial",
}
BUILDING_USE_OVERTURE = {
    "residential": "house", "house": "house", "apartments": "house", "detached": "house",
    "commercial": "shop", "retail": "shop", "service": "office",
    "education": "school", "school": "school", "university": "school",
    "religious": "worship", "place_of_worship": "worship", "mosque": "worship",
    "industrial": "industrial", "warehouse": "industrial", "agricultural": "industrial",
    "civic": "office", "government": "office", "medical": "office", "office": "office",
}
DEFAULT_LEVELS = {"house": 1, "shop": 2, "office": 3, "school": 2, "worship": 1, "industrial": 1, "other": 1}
LEVEL_H = 3.2
ROOF_MAP = {"gabled": "gable", "gable": "gable", "hipped": "hip", "hip": "hip", "flat": "flat",
            "pyramidal": "hip", "skillion": "gable", "half-hipped": "hip", "dome": "none", "none": "none"}


def osm_building_use(tags: dict) -> str:
    b = tags.get("building", "")
    if b in BUILDING_USE_OSM:
        return BUILDING_USE_OSM[b]
    if tags.get("amenity") == "place_of_worship":
        return "worship"
    if tags.get("amenity") in ("school", "kindergarten", "university", "college"):
        return "school"
    if tags.get("shop"):
        return "shop"
    if tags.get("office"):
        return "office"
    return "other"


def building_attrs(use: str, height, levels, roof_raw, levels_from_data: bool):
    """Kembalikan (h, levels, roof, h_estimated). Tinggi/lantai/atap diperkirakan bila data kosong."""
    estimated = False
    lv = int(levels) if levels else None
    h = float(height) if height else None
    if lv is None and h is not None:
        lv = max(1, round(h / LEVEL_H))
    if lv is None:
        lv = DEFAULT_LEVELS.get(use, 1)
    if h is None:
        h = round(lv * LEVEL_H + (1.0 if lv <= 2 else 0.0), 1)
        estimated = True
    roof = ROOF_MAP.get((roof_raw or "").lower())
    if roof is None:  # heuristik: rumah/tempat ibadah beratap miring, gedung tinggi datar
        if lv >= 4 or use in ("office", "industrial"):
            roof = "flat"
        elif use == "worship":
            roof = "hip"
        else:
            roof = "gable"
    return round(max(h, 2.5), 1), max(1, lv), roof, estimated


def osm_address(tags: dict) -> str:
    street = tags.get("addr:street", "").strip()
    num = tags.get("addr:housenumber", "").strip()
    parts = []
    if street:
        parts.append(f"{street} No. {num}" if num else street)
    elif num:
        parts.append(f"No. {num}")
    for k in ("addr:suburb", "addr:subdistrict", "addr:city", "addr:town", "addr:village"):
        if tags.get(k):
            parts.append(tags[k].strip())
            break
    full = tags.get("addr:full")
    return ", ".join(parts) if parts else (full or "").strip()


def osm_landcover(tags: dict) -> str | None:
    lu, nat = tags.get("landuse"), tags.get("natural")
    if nat == "wetland" and tags.get("wetland") == "mangrove" or nat == "mangrove":
        return "mangrove"
    if nat in ("water", "bay") or tags.get("waterway") == "riverbank" or lu in ("reservoir", "basin"):
        return "water"
    if lu == "paddy" or (lu == "farmland" and tags.get("crop") in ("rice", "paddy")):
        return "paddy"
    if tags.get("crop") == "oil_palm" or tags.get("trees") == "oil_palm" or tags.get("plant") == "oil_palm":
        return "oilpalm"
    if nat == "wood" or lu == "forest":
        return "forest"
    if nat in ("scrub", "heath"):
        return "shrub"
    if lu in ("grass", "meadow", "village_green", "recreation_ground") or nat == "grassland" \
            or tags.get("leisure") in ("park", "garden", "pitch"):
        return "grass"
    if lu in ("farmland", "orchard", "vineyard", "plant_nursery", "farmyard", "allotments"):
        return "crop"
    if lu in ("residential", "commercial", "retail", "industrial", "garages", "railway"):
        return "urban"
    if nat in ("bare_rock", "sand", "scree", "beach") or lu in ("quarry", "brownfield", "construction", "landfill"):
        return "bare"
    return None


WATERWAY_WIDTH_M = {"river": 20.0, "canal": 8.0, "stream": 3.0}

WORLDCOVER_MAP = {10: "forest", 20: "shrub", 30: "grass", 40: "crop", 50: "urban", 60: "bare",
                  70: "bare", 80: "water", 90: "grass", 95: "mangrove", 100: "grass"}


def stable_id(prefix: str, wkb: bytes) -> str:
    return f"{prefix}_{hashlib.sha1(wkb).hexdigest()[:12]}"
