import math

from bumi_pipeline import classify as C
from bumi_pipeline.geo import CHUNK_M, chunk_origin, lnglat_to_merc, merc_to_lnglat, tile_of_merc, tiles_for_bbox


def test_chunk_size_z15():
    assert abs(CHUNK_M - 1222.9924525628) < 1e-6


def test_roundtrip_and_tile_origin():
    x, y = lnglat_to_merc(106.87, -6.30)
    lng, lat = merc_to_lnglat(x, y)
    assert abs(float(lng) - 106.87) < 1e-9 and abs(float(lat) + 6.30) < 1e-9
    tx, ty = tile_of_merc(float(x), float(y))
    ox, oy = chunk_origin(tx, ty)  # sudut barat daya
    assert ox <= float(x) < ox + CHUNK_M and oy <= float(y) < oy + CHUNK_M


def test_tiles_for_bbox_nonempty_and_unique():
    t = tiles_for_bbox((106.868, -6.302, 106.886, -6.286))
    assert len(t) == len(set(t)) >= 4


def test_road_props_toll_oneway_bridge():
    p = C.road_props({"highway": "motorway", "toll": "yes", "name": "Tol X", "bridge": "viaduct"})
    assert p["cls"] == "motorway" and p["toll"] and p["oneway"] and p["bridge"] and not p["tunnel"]
    assert C.road_props({"highway": "proposed"}) is None
    assert C.road_props({"highway": "residential", "oneway": "-1"})["reverse"]


def test_building_attrs_estimates_and_uses_data():
    h, lv, roof, est = C.building_attrs("house", None, None, None, True)
    assert est and lv == 1 and h > 2.5 and roof == "gable"
    h, lv, roof, est = C.building_attrs("office", 40.0, None, "flat", True)
    assert not est and h == 40.0 and lv >= 10 and roof == "flat"


def test_poi_and_landcover_classes():
    assert C.osm_poi_kind({"amenity": "fuel"}) == "spbu"
    assert C.osm_poi_kind({"amenity": "marketplace"}) == "pasar"
    assert C.osm_poi_kind({"barrier": "toll_booth"}) == "gerbang_tol"
    # Overture v2.0.0: taxonomy (primary, hierarchy) + basic_category; `categories` sudah dihapus
    gas = {"primary": "gas_station", "alternates": None,
           "hierarchy": ["travel_and_transportation", "automotive_and_ground_transport", "fueling_station", "gas_station"]}
    assert C.overture_place_kind(gas, "gas_station") == "spbu"
    assert C.osm_landcover({"landuse": "paddy"}) == "paddy"
    assert C.osm_landcover({"crop": "oil_palm", "landuse": "farmland"}) == "oilpalm"
    assert C.osm_landcover({"natural": "wetland", "wetland": "mangrove"}) == "mangrove"


def test_stable_id_deterministic():
    assert C.stable_id("b", b"abc") == C.stable_id("b", b"abc") != C.stable_id("b", b"abd")
    assert math.isfinite(C.LEVEL_H)
