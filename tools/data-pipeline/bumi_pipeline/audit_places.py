"""Audit pemetaan POI Overture: tampilkan slug taksonomi yang jatuh ke "lainnya" pada data nyata.

Pakai setelah `fetch` untuk melengkapi `classify.OVERTURE_PLACE_KIND_BY_SLUG` dari nilai yang benar-benar
ada di data, bukan dari tebakan:

    python -m bumi_pipeline.audit_places --raw data/raw --top 60
"""
from __future__ import annotations

import argparse
from collections import Counter
from pathlib import Path

from . import classify as C


def audit(path: Path, top: int = 60) -> dict:
    import pyarrow.parquet as pq

    names = set(pq.ParquetFile(path).schema_arrow.names)
    cols = [c for c in ("taxonomy", "basic_category") if c in names]
    if not cols:
        raise SystemExit(f"{path}: tidak ada kolom taxonomy/basic_category (skema lama?).")
    tbl = pq.read_table(path, columns=cols).to_pydict()
    n = len(next(iter(tbl.values())))
    tax = tbl.get("taxonomy", [None] * n)
    basic = tbl.get("basic_category", [None] * n)
    per_kind: Counter = Counter()
    unmapped: Counter = Counter()
    for t, b in zip(tax, basic):
        kind = C.overture_place_kind(t, b)
        per_kind[kind] += 1
        if kind == "lainnya":
            hier = ">".join((t or {}).get("hierarchy") or []) or "(tanpa hierarchy)"
            unmapped[(hier, b or "")] += 1
    return {"total": n, "per_kind": dict(per_kind), "unmapped_top": unmapped.most_common(top)}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--raw", type=Path, default=Path("data/raw"))
    ap.add_argument("--top", type=int, default=60)
    args = ap.parse_args(argv)
    path = args.raw / "overture" / "places.parquet"
    if not path.exists():
        raise SystemExit(f"{path} tidak ada; jalankan `fetch --only overture` dulu.")
    rep = audit(path, args.top)
    print(f"total place: {rep['total']}")
    for k in C.POI_KINDS:
        print(f"  {k:12s} {rep['per_kind'].get(k, 0)}")
    print("\nSlug yang jatuh ke 'lainnya' (jumlah, hierarchy, basic_category):")
    for (hier, basic), cnt in rep["unmapped_top"]:
        print(f"  {cnt:7d}  {hier}  [{basic}]")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
