"""Uji jalur Overture skema v2.0.0 (taxonomy/basic_category) dan perilaku lewati-berkas pada fetch.

Data SINTETIS; tanpa jaringan. Pembaca parquet dan build butuh pyarrow/shapely/rasterio (dependensi proyek).
"""
import json
import shutil

import pytest

from bumi_pipeline import fetch
from bumi_pipeline.build import run_build
from bumi_pipeline.sources import read_overture_buildings, read_overture_places
from bumi_pipeline.validate import iter_chunks, run_validate

import synthetic


# ---------- pembaca parquet v2.0.0 ----------

def test_places_v2_taxonomy_mapped(tmp_path):
    synthetic.write_overture(tmp_path)
    got = read_overture_places(tmp_path / "overture" / "places.parquet", synthetic.BBOX)
    by_name = {p["name"]: p["kind"] for p in got}
    expected = {p[3]: p[6] for p in synthetic.OVERTURE_PLACES if p[3] != "Di Luar Bbox"}
    assert by_name == expected  # termasuk: tanpa kategori -> lainnya; di luar bbox tidak ikut
    assert all(p["id"].startswith("p_") for p in got)


def test_places_old_schema_gives_clear_error(tmp_path):
    synthetic.write_overture(tmp_path, places_schema="v1")
    with pytest.raises(SystemExit) as e:
        read_overture_places(tmp_path / "overture" / "places.parquet", synthetic.BBOX)
    assert "2026-09-23.0" in str(e.value) and "categories" in str(e.value)


def test_buildings_v2_use_and_roof(tmp_path):
    synthetic.write_overture(tmp_path)
    got = read_overture_buildings(tmp_path / "overture" / "buildings.parquet", synthetic.BBOX)
    assert len(got) == len(synthetic.OVERTURE_BUILDINGS)
    from bumi_pipeline import classify as C
    by_id = {b["id"]: b for b in got}
    for bid, _, _, _, _, h, nf, roof, use, roof_out in synthetic.OVERTURE_BUILDINGS:
        b = by_id[f"b_{bid}"]
        assert b["use"] == use and b["src"] == "overture"
        assert C.building_attrs(b["use"], b["height"], b["levels"], b["roof"], True)[2] == roof_out


# ---------- build end-to-end dengan Overture v2.0.0 ----------

def test_build_with_overture_v2(tmp_path):
    raw, out, work = tmp_path / "raw", tmp_path / "out", tmp_path / "work"
    synthetic.write_raw(raw)
    synthetic.write_overture(raw)
    run_build(synthetic.BBOX, out, raw, work, workers=1, force=False, limit=None, cfg=None,
              sensitive_path=None, use_corridor=False)
    rep = run_validate(out)
    assert rep["invalid"] == 0 and all(rep["criteria"].values()), rep["criteria"]
    pois = [p for _, c in iter_chunks(out) for p in c["pois"]]
    kinds = {p["name"]: p["kind"] for p in pois}
    for _, _, _, name, _, _, kind in synthetic.OVERTURE_PLACES:
        if name != "Di Luar Bbox":
            assert kinds[name] == kind, (name, kinds.get(name))
    assert "Di Luar Bbox" not in kinds
    blds = [b for _, c in iter_chunks(out) for b in c["buildings"]]
    assert any(b["id"].startswith("b_00000000-0000-4000-9000") and b["use"] == "worship" for b in blds)


# ---------- fetch: kolom, lewati-berkas, urutan ----------

def test_overture_columns_match_v2_schema():
    cols = {t[0]: t[3] for t in fetch.OVERTURE_TARGETS}
    assert "categories" not in cols["places"]
    assert {"taxonomy", "basic_category"} <= set(cols["places"])
    assert {"height", "num_floors", "class", "subtype", "roof_shape"} <= set(cols["buildings"])


class _FakeCon:
    def __init__(self, columns):
        self.columns = columns

    def execute(self, _sql):
        class R:
            def fetchall(_s):
                return [(c, "VARCHAR", "YES", None, None, None) for c in self.columns]
        return R()


def test_check_remote_columns_ok_and_missing():
    ok = ["id", "geometry", "names", "basic_category", "taxonomy", "addresses", "bbox", "extra"]
    fetch._check_remote_columns(_FakeCon(ok), "s3://x", "places", ["id", "taxonomy", "basic_category"])
    old = ["id", "geometry", "names", "categories", "addresses", "bbox"]
    with pytest.raises(SystemExit) as e:
        fetch._check_remote_columns(_FakeCon(old), "s3://x", "places", ["id", "taxonomy", "basic_category"])
    msg = str(e.value)
    assert "taxonomy" in msg and "2026-09-23.0" in msg


def test_fetch_osm_skips_when_area_exists(tmp_path, monkeypatch):
    (tmp_path / "osm").mkdir()
    (tmp_path / "osm" / "area.osm.pbf").write_bytes(b"x")
    fetch._meta_update(tmp_path, osm_area_bbox=[1.0, 2.0, 3.0, 4.0])
    monkeypatch.setattr(fetch, "download", lambda *a, **k: pytest.fail("tidak boleh mengunduh"))
    fetch.fetch_osm((1, 2, 3, 4), tmp_path, None, dry_run=False)


def test_fetch_osm_reuses_renamed_full_extract(tmp_path, monkeypatch):
    # Kasus bug lama: setelah dipotong, region.osm.pbf di-rename .full, run berikutnya mengunduh ulang 8 menit.
    (tmp_path / "osm").mkdir()
    (tmp_path / "osm" / "region.osm.pbf.full").write_bytes(b"x")
    monkeypatch.setattr(fetch, "download", lambda *a, **k: pytest.fail("tidak boleh mengunduh ulang"))
    monkeypatch.setattr(fetch.shutil, "which", lambda _n: None)  # tanpa osmium: hanya cek tidak unduh
    fetch.fetch_osm((1, 2, 3, 4), tmp_path, None, dry_run=False)


def test_fetch_overture_skips_same_release_and_bbox(tmp_path):
    (tmp_path / "overture").mkdir()
    bbox = (106.8, -6.7, 106.94, -6.2)
    for theme, _typ, fname, _cols in fetch.OVERTURE_TARGETS:
        (tmp_path / "overture" / fname).write_bytes(b"x")
        fetch._meta_update(tmp_path, **{f"overture_{theme}": {"release": "2026-10-21.0",
                                                               "bbox": [float(v) for v in bbox]}})
    # tidak boleh mengimpor duckdb atau menyentuh jaringan: semuanya dilewati
    fetch.fetch_overture(bbox, tmp_path, "2026-10-21.0", dry_run=False)


def test_fetch_overture_refetches_on_new_release(tmp_path, capsys):
    (tmp_path / "overture").mkdir()
    bbox = (106.8, -6.7, 106.94, -6.2)
    for theme, _typ, fname, _cols in fetch.OVERTURE_TARGETS:
        (tmp_path / "overture" / fname).write_bytes(b"x")
        fetch._meta_update(tmp_path, **{f"overture_{theme}": {"release": "2026-09-23.0",
                                                               "bbox": [float(v) for v in bbox]}})
    fetch.fetch_overture(bbox, tmp_path, "2026-11-18.0", dry_run=True)
    assert capsys.readouterr().out.count("[dry-run] duckdb") == 2


def test_run_fetch_does_overture_before_osm(tmp_path, capsys):
    fetch.run_fetch((106.8, -6.7, 106.94, -6.2), tmp_path, {"osm", "overture", "dem", "worldcover"},
                    overture_release="2026-11-18.0", dry_run=True)
    out = capsys.readouterr().out
    assert out.index("[dry-run] duckdb") < out.index("java-latest.osm.pbf")
