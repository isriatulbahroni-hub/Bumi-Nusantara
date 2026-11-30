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


# ---------------------------------------------------------------------------------------------
# Overture places, skema v2.0.0 (rilis 2026-09-23.0 dan sesudahnya): kolom `categories` SUDAH DIHAPUS.
# Gantinya: `taxonomy` (struct: primary, hierarchy[], alternates[]) dan `basic_category` (string).
#
# Aturan: SLUG PERSIS (bukan substring). Urutan evaluasi: taxonomy.hierarchy dari daun ke akar, lalu
# taxonomy.primary, lalu basic_category. Daun yang lebih spesifik menang atas induk yang lebih umum.
# Panduan Overture menyarankan memakai `hierarchy` untuk agregasi, dan menyebut bahwa setiap
# basic_category juga merupakan kategori di taksonomi penuh, jadi satu kamus cukup untuk keduanya.
#
# Hanya slug yang ditemukan di dokumentasi/data Overture yang dimuat di sini. Sumber:
#  [G]  docs.overturemaps.org/guides/places/ (halaman diperbarui 2026-11-18): hierarchy/basic dasar:
#       restaurant, casual_eatery, cafe, market, farmers_market, park, hotel, historic_site, shopping,
#       food_and_drink, lodging, dan contoh jalur food_and_drink > restaurant > ...
#  [D]  data Overture rilis 2026-01-21.0 (tech.marksblogg.com/overture-places-pois.html, 2026-02-02),
#       tampilan nilai nyata `taxonomy.hierarchy` dan `basic_category`: gas_station (jalur
#       travel_and_transportation > automotive_and_ground_transport > fueling_station > gas_station),
#       hospital, school, place_of_worship (di bawah religious_organization), grocery_store
#       (shopping > food_and_beverage_store > grocery_store), convenience_store, shopping_mall,
#       coffee_shop, fast_food_restaurant, bank, atm, college_university, government_office,
#       civic_organization_office, post_office.
# PERHATIAN: [D] diambil sebelum pembaruan taksonomi Maret/Juni/September 2026 (407 kategori
# diganti nama, 80 dihapus). Slug bertanda [D] yang tidak lagi ada hanya berakibat tidak cocok
# (jatuh ke "lainnya"), tidak pernah salah cocok. Jalankan `python -m bumi_pipeline.audit_places`
# pada data nyata untuk melihat slug yang jatuh ke "lainnya", lalu lengkapi tabel ini.
#
# BELUM terverifikasi (tidak ada slug yang bisa dikonfirmasi dari dokumentasi yang bisa diakses):
# bandara, stasiun, pelabuhan, gerbang_tol. Untuk keempatnya, pipeline mengandalkan OSM.
# CSV taksonomi resmi (labs.overturemaps.org/web-tools/taxonomy-explorer/taxonomy/2026-10-21.0/taxonomy.csv)
# tidak bisa diunduh otomatis (robots.txt); unduh manual lalu cocokkan.
# ---------------------------------------------------------------------------------------------
OVERTURE_PLACE_KIND_BY_SLUG = {
    # spbu: hanya gas_station (induk fueling_station juga memuat pengisian lain, mis. EV, jadi tidak dipetakan)
    "gas_station": "spbu",                                                           # [D]
    # pasar
    "market": "pasar", "farmers_market": "pasar",                                    # [G]
    # toko (akar `shopping` sebagai cadangan; daun seperti market tetap menang karena daun dicek dulu)
    "grocery_store": "toko", "convenience_store": "toko", "shopping_mall": "toko",   # [D]
    "shopping": "toko",                                                              # [G]
    # bank
    "bank": "bank", "atm": "bank",                                                   # [D]
    # rumah sakit
    "hospital": "rs",                                                                # [D]
    # sekolah dan kampus (college_university dicek sebelum school karena daun lebih dulu)
    "school": "sekolah", "elementary_school": "sekolah", "high_school": "sekolah",   # [D]
    "preschool": "sekolah",                                                          # [D]
    "college_university": "kampus",                                                  # [D]
    # tempat ibadah
    "place_of_worship": "ibadah", "religious_organization": "ibadah",                # [D]
    # taman
    "park": "taman",                                                                 # [G]
    # resto
    "restaurant": "resto", "casual_eatery": "resto", "cafe": "resto",                # [G]
    "coffee_shop": "resto", "fast_food_restaurant": "resto",                         # [D]
    # kantor
    "government_office": "kantor", "civic_organization_office": "kantor",            # [D]
    "post_office": "kantor",                                                         # [D]
}

# 16 jenis skema v1 (urutan sama dengan ARCHITECTURE bagian 5); dipakai tes dan audit.
POI_KINDS = ("spbu", "pasar", "toko", "bank", "rs", "sekolah", "kampus", "bandara", "stasiun",
             "pelabuhan", "gerbang_tol", "ibadah", "taman", "resto", "kantor", "lainnya")


def overture_place_kind(taxonomy: dict | None = None, basic_category: str | None = None) -> str:
    """Petakan satu place Overture v2.0.0 ke satu dari 16 jenis POI.

    taxonomy: dict {"primary": str, "hierarchy": [str, ...], "alternates": [...]} atau None.
    basic_category: string atau None. Tanpa kecocokan -> "lainnya".
    """
    tx = taxonomy or {}
    hierarchy = [h for h in (tx.get("hierarchy") or []) if h]
    chain = list(reversed(hierarchy))  # daun -> akar
    primary = tx.get("primary")
    if primary and primary not in chain:
        chain.insert(0, primary)
    if basic_category:
        chain.append(basic_category)
    for slug in chain:
        kind = OVERTURE_PLACE_KIND_BY_SLUG.get(slug)
        if kind:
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
# Overture buildings: kunci boleh nilai `class` atau `subtype`. Semua kunci di bawah adalah nilai resmi
# BuildingClass / BuildingSubtype skema v2.0.0 (docs.overturemaps.org/schema/reference/buildings/types/),
# kecuali "shelter" (kelas baru rilis 2026-09-23: bangunan kecil seperti halte, sengaja "other") dan
# "place_of_worship" (tidak ada di daftar kelas; dibiarkan agar data lama tetap cocok, tidak berbahaya).
BUILDING_USE_OVERTURE = {
    # rumah
    "residential": "house", "house": "house", "apartments": "house", "detached": "house",
    "bungalow": "house", "cabin": "house", "dormitory": "house", "dwelling_house": "house",
    "semi": "house", "semidetached_house": "house", "terrace": "house", "stilt_house": "house",
    "houseboat": "house", "hut": "house", "static_caravan": "house", "ger": "house", "trullo": "house",
    # toko / komersial
    "commercial": "shop", "retail": "shop", "supermarket": "shop", "kiosk": "shop", "hotel": "shop",
    # kantor / sipil
    "service": "office", "civic": "office", "government": "office", "public": "office", "medical": "office",
    "office": "office", "hospital": "office", "fire_station": "office", "post_office": "office",
    "library": "office",
    # sekolah
    "education": "school", "school": "school", "university": "school", "college": "school",
    "kindergarten": "school",
    # ibadah
    "religious": "worship", "place_of_worship": "worship", "mosque": "worship", "church": "worship",
    "cathedral": "worship", "chapel": "worship", "temple": "worship", "synagogue": "worship",
    "shrine": "worship", "wayside_shrine": "worship", "monastery": "worship", "presbytery": "worship",
    # industri
    "industrial": "industrial", "warehouse": "industrial", "factory": "industrial",
    "manufacture": "industrial", "agricultural": "industrial", "barn": "industrial",
    "cowshed": "industrial", "farm": "industrial", "farm_auxiliary": "industrial",
    "glasshouse": "industrial", "greenhouse": "industrial", "silo": "industrial", "stable": "industrial",
    "sty": "industrial",
    # kecil / bukan bangunan penghuni
    "shelter": "other",
}


def overture_building_use(cls: str | None, subtype: str | None) -> str:
    """Coba `class` dulu (lebih spesifik), lalu `subtype`; tidak cocok -> "other"."""
    for v in (cls, subtype):
        if v and v in BUILDING_USE_OVERTURE:
            return BUILDING_USE_OVERTURE[v]
    return "other"


DEFAULT_LEVELS = {"house": 1, "shop": 2, "office": 3, "school": 2, "worship": 1, "industrial": 1, "other": 1}
LEVEL_H = 3.2
# Nilai Overture RoofShape v2.0.0: dome, flat, gabled, gambrel, half_hipped, hipped, mansard, onion,
# pyramidal, round, saltbox, sawtooth, skillion, spherical. OSM `roof:shape` memakai "half-hipped"
# (tanda hubung), jadi dua ejaan dimuat. Pemetaan ke gable/hip/flat/none adalah heuristik.
ROOF_MAP = {"gabled": "gable", "gable": "gable", "hipped": "hip", "hip": "hip", "flat": "flat",
            "pyramidal": "hip", "skillion": "gable", "half-hipped": "hip", "half_hipped": "hip",
            "gambrel": "gable", "saltbox": "gable", "sawtooth": "gable", "mansard": "hip",
            "dome": "none", "onion": "none", "round": "none", "spherical": "none", "none": "none"}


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
