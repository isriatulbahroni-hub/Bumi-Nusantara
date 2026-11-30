import json

import pytest

from bumi_pipeline import cli
from bumi_pipeline.build import run_build
from bumi_pipeline.fetch import dem_tile_names, run_fetch, worldcover_tile_names
from bumi_pipeline.search_index import COLUMNS, run_search_index
from bumi_pipeline.validate import iter_chunks, run_validate, validate_chunk

import synthetic


def test_validate_passes_and_criteria(built):
    _, out = built
    rep = run_validate(out)
    c = rep["criteria"]
    assert rep["chunks"] >= 4 and rep["invalid"] == 0
    assert all(c.values()), c  # validate lulus, ada SPBU, pasar, tol, medan tidak datar
    assert rep["stats"]["roads:total"] > 0 and rep["stats"]["buildings:total"] > 0


def test_build_is_resumable_and_deterministic(built):
    raw, out = built
    first = {p: p.read_bytes() for p in (out / "chunks").glob("*/*/*.json.gz")}
    n_built, n_skip = run_build(synthetic.BBOX, out, raw, out.parent / "work", 1, False, None, None, None, False)
    assert n_built == 0 and n_skip == len(first)
    n_built, _ = run_build(synthetic.BBOX, out, raw, out.parent / "work", 1, True, None, None, None, False)
    assert n_built == len(first)
    assert {p: p.read_bytes() for p in first} == first  # keluaran identik byte demi byte


def test_chunk_path_matches_id(built):
    _, out = built
    for f, c in iter_chunks(out):
        assert f.name == f"{c['id']['y']}.json.gz" and f.parent.name == str(c["id"]["x"])


def test_validator_rejects_bad_chunk(built):
    _, out = built
    _, c = next(iter_chunks(out))
    assert validate_chunk(c) == []
    bad = json.loads(json.dumps(c))
    bad["roads"][0]["cls"] = "autobahn"
    bad["terrain"]["res"] = 33
    errs = validate_chunk(bad)
    assert any("cls" in e for e in errs) and any("terrain.res" in e for e in errs)


def test_search_index_columns(built, tmp_path):
    _, out = built
    n, csv_path, pq_path = run_search_index(out, tmp_path)
    assert n > 0 and csv_path.read_text(encoding="utf-8").splitlines()[0] == ",".join(COLUMNS)
    import pyarrow.parquet as pq
    assert pq.read_table(pq_path).column_names == COLUMNS


def test_basemap_pmtiles_written(built, tmp_path):
    from bumi_pipeline.basemap import run_basemap
    _, out = built
    info = run_basemap(out, tmp_path / "b.pmtiles")
    assert info["tiles"] > 0 and (tmp_path / "b.pmtiles").read_bytes()[:7] == b"PMTiles"


def test_sensitive_location_removes_buildings(built, tmp_path):
    raw, _ = built
    cfg = tmp_path / "sens.json"
    cfg.write_text(json.dumps({"version": 1, "locations": [
        {"id": "t", "enabled": True, "type": "circle", "center_lnglat": [106.8742, -6.2932], "radius_m": 60}]}))
    out = tmp_path / "out"
    run_build(synthetic.BBOX, out, raw, tmp_path / "work", 1, False, None, None, cfg, False)
    rep = run_validate(out)
    assert rep["stats"]["excluded:sensitive"] >= 1
    assert all(b["addr"] != "Jalan Mawar No. 5" for _, c in iter_chunks(out) for b in c["buildings"])


def test_cli_validate_exit_codes(built, tmp_path):
    _, out = built
    assert cli.main(["validate", "--out", str(out)]) == 0
    empty = tmp_path / "kosong"
    (empty / "chunks").mkdir(parents=True)
    assert cli.main(["validate", "--out", str(empty)]) == 1


def test_cli_rejects_bad_bbox():
    with pytest.raises(SystemExit):
        cli.main(["build", "--bbox", "1,2,0,3"])


def test_fetch_tile_names_pilot():
    bbox = (106.80, -6.70, 106.94, -6.20)
    assert dem_tile_names(bbox) == ["Copernicus_DSM_COG_10_S07_00_E106_00_DEM"]
    assert worldcover_tile_names(bbox) == ["S09E105"]


def test_fetch_dry_run_writes_nothing(tmp_path, capsys):
    run_fetch((106.8, -6.7, 106.94, -6.2), tmp_path, {"dem", "worldcover"}, dry_run=True)
    assert "[dry-run]" in capsys.readouterr().out and not any(tmp_path.iterdir())


def test_fetch_overture_needs_release(tmp_path):
    with pytest.raises(SystemExit):
        run_fetch((106.8, -6.7, 106.94, -6.2), tmp_path, {"overture"})
