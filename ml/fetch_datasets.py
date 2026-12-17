#!/usr/bin/env python3
"""Download real vulnerability corpora (FIRST EPSS, CISA KEV, OSV npm+PyPI, Google deps.dev)."""

from __future__ import annotations

import hashlib
import json
import os
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent / "data"
MANIFEST_PATH = Path(__file__).resolve().parent / "datasets_manifest.json"

HEADERS = {"User-Agent": "NightProof-ML-Pipeline/1.0 (+https://github.com/devprashant19/NightProof)"}

DATASETS = [
    {
        "id": "first_epss",
        "source": "https://epss.empiricalsecurity.com/epss_scores-current.csv.gz",
        "filename": "epss_scores-current.csv.gz",
    },
    {
        "id": "cisa_kev",
        "source": "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json",
        "filename": "cisa_kev.json",
    },
    {
        "id": "osv_npm",
        "source": "https://osv-vulnerabilities.storage.googleapis.com/npm/all.zip",
        "filename": "osv_npm_all.zip",
    },
    {
        "id": "osv_pypi",
        "source": "https://osv-vulnerabilities.storage.googleapis.com/PyPI/all.zip",
        "filename": "osv_pypi_all.zip",
    },
]

NPM_SAMPLE_PACKAGES = [
    "axios",
    "express",
    "fastify",
    "lodash",
    "ws",
    "next",
    "minimatch",
    "semver",
    "tar",
    "path-to-regexp",
    "qs",
    "ms",
    "jsonwebtoken",
    "follow-redirects",
    "ip",
    "braces",
    "micromatch",
    "undici",
    "postcss",
    "webpack",
]


def download_with_sha256(url: str, dest: Path) -> dict[str, object]:
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers=HEADERS)
    h = hashlib.sha256()
    total_bytes = 0
    with urllib.request.urlopen(req, timeout=180) as resp, open(dest, "wb") as out:
        while True:
            chunk = resp.read(1024 * 256)
            if not chunk:
                break
            out.write(chunk)
            h.update(chunk)
            total_bytes += len(chunk)
    return {
        "bytes": total_bytes,
        "sha256": h.hexdigest(),
    }


def fetch_deps_dev_scores(dest: Path) -> dict[str, object]:
    records: dict[str, dict[str, object]] = {}
    for pkg in NPM_SAMPLE_PACKAGES:
        encoded = urllib.request.quote(pkg, safe="")
        pkg_url = f"https://api.deps.dev/v3/systems/npm/packages/{encoded}"
        try:
            with urllib.request.urlopen(urllib.request.Request(pkg_url, headers=HEADERS), timeout=15) as r:
                pkg_meta = json.loads(r.read().decode("utf-8"))
            versions = pkg_meta.get("versions", [])
            latest = versions[-1]["versionKey"]["version"] if versions else None
            scorecard_overall = None
            dependents_count = None
            if latest:
                ver_url = f"https://api.deps.dev/v3/systems/npm/packages/{encoded}/versions/{urllib.request.quote(latest, safe='')}"
                with urllib.request.urlopen(urllib.request.Request(ver_url, headers=HEADERS), timeout=15) as vr:
                    ver_meta = json.loads(vr.read().decode("utf-8"))
                for link in ver_meta.get("links", []):
                    if link.get("label") == "SOURCE_REPO":
                        repo_url = link.get("url", "")
                        if "github.com/" in repo_url:
                            slug = repo_url.split("github.com/")[-1].removesuffix(".git").strip("/")
                            proj_url = f"https://api.deps.dev/v3/projects/{urllib.request.quote('github.com/' + slug, safe='')}"
                            try:
                                with urllib.request.urlopen(urllib.request.Request(proj_url, headers=HEADERS), timeout=15) as pr:
                                    proj_meta = json.loads(pr.read().decode("utf-8"))
                                scorecard_overall = proj_meta.get("scorecard", {}).get("overallScore")
                            except Exception:
                                pass
                dep_url = f"https://api.deps.dev/v3/systems/npm/packages/{encoded}/versions/{urllib.request.quote(latest, safe='')}:dependents"
                try:
                    with urllib.request.urlopen(urllib.request.Request(dep_url, headers=HEADERS), timeout=15) as dr:
                        dep_meta = json.loads(dr.read().decode("utf-8"))
                    dependents_count = dep_meta.get("dependentCount")
                except Exception:
                    pass
            records[pkg] = {
                "latestVersion": latest,
                "versionCount": len(versions),
                "scorecardOverall": scorecard_overall,
                "dependentCount": dependents_count,
            }
        except Exception as err:
            records[pkg] = {"error": str(err)}

    payload = {
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "packageCount": len(records),
        "packages": records,
    }
    dest.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    raw = dest.read_bytes()
    return {
        "bytes": len(raw),
        "sha256": hashlib.sha256(raw).hexdigest(),
        "packageCount": len(records),
    }


def main() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    entries = []
    for ds in DATASETS:
        dest = DATA_DIR / ds["filename"]
        if dest.exists() and os.environ.get("NIGHTPROOF_REFETCH_ML") != "1":
            raw_hash = hashlib.sha256()
            with open(dest, "rb") as f:
                while chunk := f.read(1024 * 512):
                    raw_hash.update(chunk)
            info = {"bytes": dest.stat().st_size, "sha256": raw_hash.hexdigest()}
        else:
            info = download_with_sha256(ds["source"], dest)
        entries.append({"id": ds["id"], "source": ds["source"], "filename": ds["filename"], **info})

    deps_dest = DATA_DIR / "deps_dev_scores.json"
    deps_info = fetch_deps_dev_scores(deps_dest)
    entries.append(
        {
            "id": "deps_dev",
            "source": "https://api.deps.dev/v3",
            "filename": "deps_dev_scores.json",
            **deps_info,
        }
    )

    manifest = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "datasets": entries,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
