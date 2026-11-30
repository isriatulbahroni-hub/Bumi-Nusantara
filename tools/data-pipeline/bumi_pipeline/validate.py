"""Validator chunk skema v1 (port dari packages/core/src/chunk-schema.ts) + laporan statistik."""
from __future__ import annotations

import base64
import gzip
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

ROAD_CLASSES = {"motorway", "trunk", "primary", "secondary", "tertiary", "residential", "service", "track", "path"}
ROOFS = {"gable", "hip", "flat", "none"}
USES = {"house", "shop", "office", "school", "worship", "industrial", "other"}
LANDCOVER = {"forest", "shrub", "grass", "crop", "paddy", "oilpalm", "water", "urban", "bare", "mangrove"}
POI_KINDS = {"spbu", "pasar", "toko", "bank", "rs", "sekolah", "kampus", "kantor", "bandara", "stasiun",
             "pelabuhan", "gerbang_tol", "ibadah", "taman", "resto", "lainnya"}
TERRAIN_RES = 65


def _num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and v == v and abs(v) != float("inf")


def _int(v):
    return isinstance(v, int) and not isinstance(v, bool)


def _pts(v, lo):
    return isinstance(v, list) and len(v) >= lo and all(isinstance(p, list) and len(p) == 2 and _num(p[0]) and _num(p[1]) for p in v)


def validate_chunk(c) -> list[str]:
    e: list[str] = []
    if not isinstance(c, dict):
        return ["chunk: harus berupa objek"]
    if c.get("v") != 1:
        e.append("v: harus 1")
    i = c.get("id")
    if not (isinstance(i, dict) and i.get("z") == 15 and _int(i.get("x")) and _int(i.get("y"))):
        e.append("id: perlu {z:15, x:int, y:int}")
    t = c.get("terrain")
    if not isinstance(t, dict):
        e.append("terrain: harus objek")
    else:
        if t.get("res") != TERRAIN_RES:
            e.append(f"terrain.res: harus {TERRAIN_RES}")
        if not (_num(t.get("minH")) and _num(t.get("maxH")) and t["minH"] <= t["maxH"]):
            e.append("terrain.minH/maxH: angka dan minH <= maxH")
        h = t.get("heights")
        if not isinstance(h, str) or not re.fullmatch(r"[A-Za-z0-9+/]*={0,2}", h) or len(h) % 4:
            e.append("terrain.heights: base64 tidak valid")
        elif len(base64.b64decode(h)) != TERRAIN_RES * TERRAIN_RES * 2:
            e.append("terrain.heights: panjang byte salah")
    for key in ("roads", "buildings", "landcover", "pois"):
        if not isinstance(c.get(key), list):
            e.append(f"{key}: harus array")
    for n, r in enumerate(c.get("roads") or []):
        p = f"roads[{n}]"
        if not isinstance(r.get("id"), str): e.append(f"{p}.id")
        if r.get("cls") not in ROAD_CLASSES: e.append(f"{p}.cls")
        if not (_int(r.get("lanes")) and r["lanes"] >= 1): e.append(f"{p}.lanes")
        for k in ("oneway", "toll", "bridge", "tunnel"):
            if not isinstance(r.get(k), bool): e.append(f"{p}.{k}")
        if not isinstance(r.get("name"), str): e.append(f"{p}.name")
        if not _pts(r.get("pts"), 2): e.append(f"{p}.pts")
    for n, b in enumerate(c.get("buildings") or []):
        p = f"buildings[{n}]"
        if not isinstance(b.get("id"), str): e.append(f"{p}.id")
        if not (_num(b.get("h")) and b["h"] > 0): e.append(f"{p}.h")
        if not (_int(b.get("levels")) and b["levels"] >= 1): e.append(f"{p}.levels")
        if b.get("roof") not in ROOFS: e.append(f"{p}.roof")
        if b.get("use") not in USES: e.append(f"{p}.use")
        if not isinstance(b.get("addr"), str): e.append(f"{p}.addr")
        if not _pts(b.get("ring"), 3): e.append(f"{p}.ring")
    for n, l in enumerate(c.get("landcover") or []):
        p = f"landcover[{n}]"
        if l.get("cls") not in LANDCOVER: e.append(f"{p}.cls")
        if not _pts(l.get("ring"), 3): e.append(f"{p}.ring")
    for n, o in enumerate(c.get("pois") or []):
        p = f"pois[{n}]"
        if not isinstance(o.get("id"), str): e.append(f"{p}.id")
        if o.get("kind") not in POI_KINDS: e.append(f"{p}.kind")
        if not isinstance(o.get("name"), str): e.append(f"{p}.name")
        if not (_num(o.get("x")) and _num(o.get("y"))): e.append(f"{p}.x/y")
    ids = [b["id"] for b in c.get("buildings") or [] if isinstance(b, dict) and "id" in b]
    if len(ids) != len(set(ids)):
        e.append("buildings: id ganda dalam satu chunk")
    return e


def iter_chunks(out: Path):
    for f in sorted((out / "chunks").glob("*/*/*.json.gz")):
        yield f, json.loads(gzip.decompress(f.read_bytes()))


def run_validate(out: Path, report_path: Path | None = None) -> dict:
    n = bad = 0
    errors = []
    st: Counter = Counter()
    nonflat = 0
    ids_seen: dict[str, str] = {}
    dup = 0
    size = 0
    for f, c in iter_chunks(out):
        n += 1
        size += f.stat().st_size
        errs = validate_chunk(c)
        # nama berkas harus cocok dengan id
        if not errs and f"{c['id']['x']}/{c['id']['y']}" != f"{f.parent.name}/{f.name[:-8]}":
            errs.append("id tidak cocok dengan jalur berkas")
        if errs:
            bad += 1
            errors.append({"file": str(f), "errors": errs[:5]})
            continue
        t = c["terrain"]
        nonflat += t["maxH"] > t["minH"]
        st["terrain:min"] = min(st["terrain:min"], t["minH"]) if n > 1 else t["minH"]
        st["terrain:max"] = max(st["terrain:max"], t["maxH"])
        for r in c["roads"]:
            st[f"roads:{r['cls']}"] += 1
            st["roads:total"] += 1
            st["roads:toll"] += r["toll"]
            st["roads:bridge"] += r["bridge"]
            st["roads:tunnel"] += r["tunnel"]
        for b in c["buildings"]:
            st["buildings:total"] += 1
            st["buildings:with_addr"] += bool(b["addr"])
            st[f"buildings:use:{b['use']}"] += 1
            if b["id"] in ids_seen:
                dup += 1
            ids_seen[b["id"]] = f.name
        for l in c["landcover"]:
            st[f"landcover:{l['cls']}"] += 1
        for p in c["pois"]:
            st["pois:total"] += 1
            st[f"pois:{p['kind']}"] += 1
    est = total_b = 0
    log = out / "build_log.jsonl"
    if log.exists():
        latest = {}
        for line in log.read_text(encoding="utf-8").splitlines():
            d = json.loads(line)
            latest[(d["x"], d["y"])] = d["stats"]
        for s in latest.values():
            est += s.get("bld:h_estimated", 0)
            total_b += s.get("bld", 0)
            st["terrain:clamped_samples"] += s.get("terrain:clamped", 0)
            st["buildings:src:osm"] += s.get("bld_src:osm", 0)
            st["buildings:src:overture"] += s.get("bld_src:overture", 0)
            st["excluded:sensitive"] += s.get("excluded:building", 0) + s.get("excluded:poi", 0)
    report = {
        "chunks": n, "invalid": bad, "total_gz_bytes": size, "nonflat_chunks": nonflat,
        "duplicate_building_ids_across_chunks": dup,
        "buildings_height_estimated": est, "buildings_in_build_log": total_b,
        "stats": dict(sorted(st.items())),
        "criteria": {
            "validate_passes": n > 0 and bad == 0,
            "has_spbu": st["pois:spbu"] > 0, "has_pasar": st["pois:pasar"] > 0,
            "has_toll_road": st["roads:toll"] > 0, "terrain_not_flat": nonflat > 0,
        },
        "errors": errors[:20],
    }
    if report_path:
        report_path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    return report
