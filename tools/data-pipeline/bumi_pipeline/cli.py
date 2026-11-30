"""CLI pipeline: fetch, build, search-index, basemap, validate."""
from __future__ import annotations

import argparse
import json
import logging
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CONFIG = ROOT / "config" / "pilot.json"
DEFAULT_SENSITIVE = ROOT / "config" / "sensitive_locations.json"


def _bbox(text: str) -> tuple[float, float, float, float]:
    try:
        v = tuple(float(p) for p in text.split(","))
    except ValueError as e:
        raise argparse.ArgumentTypeError("bbox harus 4 angka: minlng,minlat,maxlng,maxlat") from e
    if len(v) != 4 or not (v[0] < v[2] and v[1] < v[3]):
        raise argparse.ArgumentTypeError("bbox harus minlng,minlat,maxlng,maxlat dengan min < max")
    return v  # type: ignore[return-value]


def _load_config(path: Path | None) -> dict | None:
    if path is None or not path.exists():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def _resolve_bbox(args) -> tuple[float, float, float, float]:
    if args.bbox:
        return args.bbox
    cfg = _load_config(args.config)
    if cfg and cfg.get("bbox"):
        return tuple(cfg["bbox"])  # type: ignore[return-value]
    raise SystemExit("Beri --bbox minlng,minlat,maxlng,maxlat atau --config yang memuat bbox.")


def _add_common(p: argparse.ArgumentParser) -> None:
    p.add_argument("--bbox", type=_bbox, help="minlng,minlat,maxlng,maxlat (default: bbox dari --config)")
    p.add_argument("--config", type=Path, default=DEFAULT_CONFIG, help="config area (default: config/pilot.json)")
    p.add_argument("--raw", type=Path, default=Path("data/raw"), help="folder data mentah (di-gitignore)")


def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(prog="bumi-pipeline", description="Pipeline data Bumi Nusantara (A2)")
    ap.add_argument("-v", "--verbose", action="store_true")
    sub = ap.add_subparsers(dest="cmd", required=True)

    f = sub.add_parser("fetch", help="unduh OSM, Overture, Copernicus DEM, ESA WorldCover untuk bbox")
    _add_common(f)
    f.add_argument("--only", default="osm,overture,dem,worldcover",
                   help="daftar dipisah koma: osm,overture,dem,worldcover")
    f.add_argument("--overture-release", default=os.environ.get("OVERTURE_RELEASE"),
                   help="versi rilis Overture, mis. 2025-10-22.0 (wajib untuk overture; atau env OVERTURE_RELEASE)")
    f.add_argument("--osm-url", default=None, help="timpa URL ekstrak OSM (default: Geofabrik Jawa)")
    f.add_argument("--dry-run", action="store_true", help="hanya cetak URL yang akan diunduh")

    b = sub.add_parser("build", help="bangun chunk z15 skema v1")
    _add_common(b)
    b.add_argument("--out", type=Path, default=Path("data/out"))
    b.add_argument("--work", type=Path, default=Path("data/work"))
    b.add_argument("--workers", type=int, default=max(1, (os.cpu_count() or 2) - 1))
    b.add_argument("--force", action="store_true", help="bangun ulang chunk yang sudah ada")
    b.add_argument("--limit", type=int, default=None, help="batasi jumlah tile (untuk uji)")
    b.add_argument("--sensitive", type=Path, default=DEFAULT_SENSITIVE)
    b.add_argument("--no-corridor", action="store_true", help="semua tile dalam bbox, bukan hanya buffer koridor tol")
    b.add_argument("--buffer-m", type=float, default=None, help="timpa buffer koridor (meter)")

    s = sub.add_parser("search-index", help="keluarkan geo_index.csv/.parquet dari chunk")
    s.add_argument("--out", type=Path, default=Path("data/out"))
    s.add_argument("--dest", type=Path, default=None, help="folder keluaran (default: --out)")

    m = sub.add_parser("basemap", help="buat basemap PMTiles dari chunk")
    m.add_argument("--out", type=Path, default=Path("data/out"))
    m.add_argument("--dest", type=Path, default=None, help="berkas .pmtiles (default: <out>/basemap.pmtiles)")
    m.add_argument("--min-zoom", type=int, default=10)
    m.add_argument("--max-zoom", type=int, default=15)

    v = sub.add_parser("validate", help="validasi semua chunk dan cetak statistik")
    v.add_argument("--out", type=Path, default=Path("data/out"))
    v.add_argument("--report", type=Path, default=None, help="tulis laporan JSON (default: <out>/validate_report.json)")
    return ap


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    logging.basicConfig(level=logging.DEBUG if args.verbose else logging.INFO,
                        format="%(asctime)s %(levelname)s %(message)s")

    if args.cmd == "fetch":
        from .fetch import run_fetch
        bbox = _resolve_bbox(args)
        only = {x.strip() for x in args.only.split(",") if x.strip()}
        run_fetch(bbox, args.raw, only, overture_release=args.overture_release,
                  osm_url=args.osm_url, dry_run=args.dry_run)
        return 0

    if args.cmd == "build":
        from .build import run_build
        bbox = _resolve_bbox(args)
        cfg = _load_config(args.config)
        run_build(bbox, args.out, args.raw, args.work, args.workers, args.force, args.limit, cfg,
                  args.sensitive, use_corridor=not args.no_corridor, buffer_m=args.buffer_m)
        return 0

    if args.cmd == "search-index":
        from .search_index import run_search_index
        n, csv_path, pq_path = run_search_index(args.out, args.dest)
        print(f"{n} baris -> {csv_path} dan {pq_path}")
        return 0

    if args.cmd == "basemap":
        from .basemap import run_basemap
        dest = args.dest or args.out / "basemap.pmtiles"
        info = run_basemap(args.out, dest, args.min_zoom, args.max_zoom)
        print(f"{info['tiles']} tile, {info['bytes']} byte -> {dest}")
        return 0

    if args.cmd == "validate":
        from .validate import run_validate
        report_path = args.report or args.out / "validate_report.json"
        report = run_validate(args.out, report_path)
        print(json.dumps({k: v for k, v in report.items() if k != "stats"}, indent=2, ensure_ascii=False))
        for k, v in report["stats"].items():
            print(f"  {k}: {v}")
        return 0 if report["criteria"]["validate_passes"] else 1

    return 2


if __name__ == "__main__":
    sys.exit(main())
