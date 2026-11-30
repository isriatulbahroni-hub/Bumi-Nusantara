"""Buat tiga chunk contoh SINTETIS (karangan, bukan data nyata) di samples/synthetic/*.json.

Jalankan dari tools/data-pipeline:  python samples/make_samples.py
Memakai tests/synthetic.py (OSM XML kecil + DEM/WorldCover buatan), menjalankan `build`,
lalu menyalin tiga chunk terisi (JSON biasa, tidak di-gzip) agar mudah dibaca.
"""
from __future__ import annotations

import gzip
import json
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "tests"))
import synthetic  # noqa: E402

from bumi_pipeline.build import run_build  # noqa: E402


def main() -> None:
    dest = HERE / "synthetic"
    dest.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        raw, out = Path(tmp) / "raw", Path(tmp) / "out"
        synthetic.write_raw(raw)
        run_build(synthetic.BBOX, out, raw, Path(tmp) / "work", 1, False, None, None, None, use_corridor=False)
        files = sorted((out / "chunks").glob("*/*/*.json.gz"))
        files.sort(key=lambda f: -len(gzip.decompress(f.read_bytes())))  # yang paling berisi dulu
        for f in files[:3]:
            c = json.loads(gzip.decompress(f.read_bytes()))
            name = f"chunk_15_{c['id']['x']}_{c['id']['y']}.json"
            (dest / name).write_text(json.dumps(c, separators=(",", ":")), encoding="utf-8")
            print(name)


if __name__ == "__main__":
    main()
