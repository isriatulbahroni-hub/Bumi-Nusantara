"""Data SINTETIS (karangan) untuk menguji pipeline tanpa jaringan. Bukan data nyata.

Menulis ke folder raw: osm/area.osm (XML kecil), dem/dem.tif, worldcover/wc.tif.
Area: sekitar lng 106.870-106.884, lat -6.300 s.d. -6.288 (kira-kira 2x2 chunk z15).
Jalankan `python tests/synthetic.py <folder_raw>` untuk membuat berkasnya.
Overture sintetis (skema v2.0.0) ditulis terpisah oleh `write_overture`, supaya fixture `built`
yang lama (hanya OSM) tidak berubah.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import rasterio
from rasterio.transform import from_origin

BBOX = (106.868, -6.302, 106.886, -6.286)

OSM_XML = """<?xml version='1.0' encoding='UTF-8'?>
<osm version="0.6" generator="sintetis">
  <node id="1" lat="-6.2950" lon="106.8680"/>
  <node id="2" lat="-6.2950" lon="106.8860"/>
  <node id="3" lat="-6.2990" lon="106.8680"/>
  <node id="4" lat="-6.2990" lon="106.8860"/>
  <node id="10" lat="-6.2930" lon="106.8740"/>
  <node id="11" lat="-6.2930" lon="106.8744"/>
  <node id="12" lat="-6.2934" lon="106.8744"/>
  <node id="13" lat="-6.2934" lon="106.8740"/>
  <node id="20" lat="-6.2975" lon="106.8790"/>
  <node id="21" lat="-6.2975" lon="106.8800"/>
  <node id="22" lat="-6.2985" lon="106.8800"/>
  <node id="23" lat="-6.2985" lon="106.8790"/>
  <node id="30" lat="-6.2962" lon="106.8770">
    <tag k="amenity" v="fuel"/><tag k="name" v="SPBU Contoh"/>
  </node>
  <node id="40" lat="-6.2940" lon="106.8820"/>
  <node id="41" lat="-6.2944" lon="106.8820"/>
  <node id="42" lat="-6.2944" lon="106.8825"/>
  <node id="43" lat="-6.2940" lon="106.8825"/>
  <node id="50" lat="-6.2900" lon="106.8700"/>
  <node id="51" lat="-6.3010" lon="106.8700"/>
  <node id="60" lat="-6.2920" lon="106.8780"/>
  <node id="61" lat="-6.2920" lon="106.8840"/>
  <node id="62" lat="-6.2925" lon="106.8840"/>
  <node id="63" lat="-6.2925" lon="106.8780"/>
  <way id="100"><nd ref="1"/><nd ref="2"/>
    <tag k="highway" v="motorway"/><tag k="toll" v="yes"/><tag k="name" v="Tol Jagorawi"/><tag k="lanes" v="3"/>
  </way>
  <way id="101"><nd ref="3"/><nd ref="4"/>
    <tag k="highway" v="residential"/><tag k="name" v="Jalan Contoh"/>
  </way>
  <way id="102"><nd ref="50"/><nd ref="51"/>
    <tag k="highway" v="secondary"/><tag k="name" v="Jalan Raya Contoh"/><tag k="bridge" v="yes"/>
  </way>
  <way id="110"><nd ref="10"/><nd ref="11"/><nd ref="12"/><nd ref="13"/><nd ref="10"/>
    <tag k="building" v="house"/><tag k="addr:street" v="Jalan Mawar"/><tag k="addr:housenumber" v="5"/><tag k="building:levels" v="2"/>
  </way>
  <way id="111"><nd ref="20"/><nd ref="21"/><nd ref="22"/><nd ref="23"/><nd ref="20"/>
    <tag k="building" v="retail"/><tag k="amenity" v="marketplace"/><tag k="name" v="Pasar Contoh"/>
  </way>
  <way id="112"><nd ref="40"/><nd ref="41"/><nd ref="42"/><nd ref="43"/><nd ref="40"/>
    <tag k="building" v="yes"/>
  </way>
  <way id="120"><nd ref="60"/><nd ref="61"/><nd ref="62"/><nd ref="63"/><nd ref="60"/>
    <tag k="landuse" v="farmland"/><tag k="crop" v="rice"/>
  </way>
</osm>
"""


def write_raw(raw: Path) -> None:
    (raw / "osm").mkdir(parents=True, exist_ok=True)
    (raw / "dem").mkdir(parents=True, exist_ok=True)
    (raw / "worldcover").mkdir(parents=True, exist_ok=True)
    (raw / "osm" / "area.osm").write_text(OSM_XML, encoding="utf-8")

    west, south, east, north, res = 106.80, -6.40, 106.95, -6.20, 0.001
    w, h = round((east - west) / res), round((north - south) / res)
    tr = from_origin(west, north, res, res)
    prof = dict(driver="GTiff", height=h, width=w, count=1, crs="EPSG:4326", transform=tr)

    lng = west + (np.arange(w) + 0.5) * res
    dem = np.tile(20.0 + 3000.0 * (lng - west), (h, 1)).astype("float32")  # lereng ke timur, tidak datar
    with rasterio.open(raw / "dem" / "dem.tif", "w", dtype="float32", **prof) as ds:
        ds.write(dem, 1)

    wc = np.full((h, w), 10, dtype="uint8")  # hutan
    wc[:, : w // 2] = 40  # sawah/tanaman (crop) di barat
    wc[: h // 4, :] = 50  # urban di utara
    with rasterio.open(raw / "worldcover" / "wc.tif", "w", dtype="uint8", **prof) as ds:
        ds.write(wc, 1)


# --- Overture SINTETIS skema v2.0.0 (karangan; bentuk kolom mengikuti schema reference v2.0.0) ---------
# (id, lng, lat, nama, basic_category, taxonomy|None, jenis yang diharapkan). Semua di dalam BBOX dan
# jauh (>40 m) dari POI OSM sintetis, supaya tidak dibuang oleh penghapusan duplikat saat merge.
OVERTURE_PLACES = [
    ("00000000-0000-4000-8000-000000000001", 106.8700, -6.2970, "SPBU Overture", "gas_station",
     {"primary": "gas_station", "alternates": None, "hierarchy": [
         "travel_and_transportation", "automotive_and_ground_transport", "fueling_station", "gas_station"]}, "spbu"),
    ("00000000-0000-4000-8000-000000000002", 106.8725, -6.2995, "RS Overture", "hospital",
     {"primary": "hospital", "alternates": None, "hierarchy": ["health_care", "hospital"]}, "rs"),
    ("00000000-0000-4000-8000-000000000003", 106.8832, -6.2998, "Masjid Overture", "place_of_worship",
     {"primary": "place_of_worship", "alternates": None, "hierarchy": [
         "cultural_and_historic", "religious_organization", "place_of_worship"]}, "ibadah"),
    ("00000000-0000-4000-8000-000000000004", 106.8770, -6.2880, "Toko Overture", "grocery_store",
     {"primary": "grocery_store", "alternates": None, "hierarchy": [
         "shopping", "food_and_beverage_store", "grocery_store"]}, "toko"),
    ("00000000-0000-4000-8000-000000000005", 106.8690, -6.2890, "Pasar Overture", "farmers_market",
     {"primary": "farmers_market", "alternates": None, "hierarchy": ["shopping", "market", "farmers_market"]}, "pasar"),
    ("00000000-0000-4000-8000-000000000006", 106.8800, -6.2870, "Museum Overture", "museum",
     {"primary": "museum", "alternates": None, "hierarchy": ["arts_and_entertainment", "museum"]}, "lainnya"),
    ("00000000-0000-4000-8000-000000000007", 106.8810, -6.2880, "Tanpa Kategori", None, None, "lainnya"),
    ("00000000-0000-4000-8000-000000000008", 107.5000, -6.2000, "Di Luar Bbox", "hospital",
     {"primary": "hospital", "alternates": None, "hierarchy": ["health_care", "hospital"]}, "rs"),
]
# (id, lng_barat, lat_selatan, class, subtype, height, num_floors, roof_shape, use diharapkan, atap diharapkan)
OVERTURE_BUILDINGS = [
    ("00000000-0000-4000-9000-000000000001", 106.8750, -6.2900, "church", "religious", 12.5, 3, "half_hipped", "worship", "hip"),
    ("00000000-0000-4000-9000-000000000002", 106.8760, -6.2900, "shelter", "civic", None, None, None, "other", "gable"),
    ("00000000-0000-4000-9000-000000000003", 106.8770, -6.2900, None, "residential", None, 1, "mansard", "house", "hip"),
]


def write_overture(raw: Path, places_schema: str = "v2") -> None:
    """Tulis overture/places.parquet dan overture/buildings.parquet. places_schema="v1" meniru skema lama
    (kolom `categories`, tanpa taxonomy/basic_category) untuk menguji pesan galat."""
    import pyarrow as pa
    import pyarrow.parquet as pq
    import shapely

    d = raw / "overture"
    d.mkdir(parents=True, exist_ok=True)
    names_t = pa.struct([("primary", pa.string())])
    tax_t = pa.struct([("primary", pa.string()), ("hierarchy", pa.list_(pa.string())),
                       ("alternates", pa.list_(pa.string()))])
    addr_t = pa.list_(pa.struct([("freeform", pa.string())]))
    cols = {
        "id": pa.array([p[0] for p in OVERTURE_PLACES], pa.string()),
        "geometry": pa.array([shapely.to_wkb(shapely.Point(p[1], p[2])) for p in OVERTURE_PLACES], pa.binary()),
        "names": pa.array([{"primary": p[3]} for p in OVERTURE_PLACES], names_t),
        "addresses": pa.array([[{"freeform": "Jl. Contoh"}] for _ in OVERTURE_PLACES], addr_t),
    }
    if places_schema == "v2":
        cols["basic_category"] = pa.array([p[4] for p in OVERTURE_PLACES], pa.string())
        cols["taxonomy"] = pa.array([p[5] for p in OVERTURE_PLACES], tax_t)
    else:
        cat_t = pa.struct([("primary", pa.string()), ("alternate", pa.list_(pa.string()))])
        cols["categories"] = pa.array([{"primary": p[4], "alternate": None} for p in OVERTURE_PLACES], cat_t)
    pq.write_table(pa.table(cols), d / "places.parquet")

    polys = [shapely.box(b[1], b[2], b[1] + 0.0002, b[2] + 0.0002) for b in OVERTURE_BUILDINGS]
    bcols = {
        "id": pa.array([b[0] for b in OVERTURE_BUILDINGS], pa.string()),
        "geometry": pa.array([shapely.to_wkb(p) for p in polys], pa.binary()),
        "class": pa.array([b[3] for b in OVERTURE_BUILDINGS], pa.string()),
        "subtype": pa.array([b[4] for b in OVERTURE_BUILDINGS], pa.string()),
        "height": pa.array([b[5] for b in OVERTURE_BUILDINGS], pa.float64()),
        "num_floors": pa.array([b[6] for b in OVERTURE_BUILDINGS], pa.int32()),
        "roof_shape": pa.array([b[7] for b in OVERTURE_BUILDINGS], pa.string()),
        "names": pa.array([None for _ in OVERTURE_BUILDINGS], names_t),
    }
    pq.write_table(pa.table(bcols), d / "buildings.parquet")


if __name__ == "__main__":
    write_raw(Path(sys.argv[1]))
    if "--overture" in sys.argv[2:]:
        write_overture(Path(sys.argv[1]))
    print("ok")
