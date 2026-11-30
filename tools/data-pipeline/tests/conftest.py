import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent))
import synthetic  # noqa: E402


@pytest.fixture(scope="session")
def built(tmp_path_factory):
    """Jalankan build end-to-end pada data sintetis; kembalikan (raw, out)."""
    from bumi_pipeline.build import run_build

    base = tmp_path_factory.mktemp("synthetic")
    raw, out, work = base / "raw", base / "out", base / "work"
    synthetic.write_raw(raw)
    run_build(synthetic.BBOX, out, raw, work, workers=1, force=False, limit=None, cfg=None,
              sensitive_path=None, use_corridor=False)
    return raw, out
