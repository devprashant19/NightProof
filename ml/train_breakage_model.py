#!/usr/bin/env python3
"""Train MigrationBreakagePredictor on real OSV.dev advisory SemVer ranges and fix commit deltas."""

from __future__ import annotations

import json
import math
import re
import zipfile
from pathlib import Path

import numpy as np
import onnxruntime as ort
from lightgbm import LGBMClassifier
from onnxmltools import convert_lightgbm
from onnxmltools.convert.common.data_types import FloatTensorType
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
ONNX_PATH = ROOT / "migration_breakage.onnx"
EVAL_PATH = ROOT / "eval_report.json"

FEATURE_NAMES = [
    "severity_score",
    "intro_major",
    "range_count",
    "affected_pkg_count",
    "cwe_count",
    "ref_count",
    "has_fix_ref",
    "is_npm",
    "summary_log_len",
]

SEMVER_RE = re.compile(r"^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?")
SEVERITY_MAP = {"CRITICAL": 9.5, "HIGH": 7.8, "MEDIUM": 5.5, "MODERATE": 5.5, "LOW": 3.0}


def parse_major(ver: str | None) -> int | None:
    if not ver:
        return None
    s = ver.strip()
    if s == "0":
        return 0
    # Exclude 40-char git SHAs
    if len(s) >= 20 and all(c in "0123456789abcdefABCDEF" for c in s):
        return None
    m = SEMVER_RE.match(s)
    return int(m.group(1)) if m else None


def load_osv_breakage_rows(zip_specs: list[tuple[Path, float]]) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    rows: list[list[float]] = []
    labels: list[int] = []
    years: list[int] = []

    for zp, is_npm in zip_specs:
        if not zp.exists():
            continue
        with zipfile.ZipFile(zp, "r") as zf:
            for name in zf.namelist():
                if not name.endswith(".json"):
                    continue
                try:
                    adv = json.loads(zf.read(name).decode("utf-8"))
                except Exception:
                    continue

                pub = str(adv.get("published") or "2023-01-01")[:4]
                year = int(pub) if pub.isdigit() else 2023
                if year < 2015 or year > 2026:
                    continue

                affected = adv.get("affected") or []
                if not affected:
                    continue

                range_count = 0
                is_major_break = 0
                has_semver_pair = False
                sample_intro_major = 0
                for aff in affected:
                    ranges = aff.get("ranges") or []
                    range_count += len(ranges)
                    intro_major = None
                    fixed_major = None
                    for rng in ranges:
                        for ev in rng.get("events") or []:
                            if "introduced" in ev:
                                pm = parse_major(str(ev["introduced"]))
                                if pm is not None:
                                    intro_major = pm
                            if "fixed" in ev:
                                pm = parse_major(str(ev["fixed"]))
                                if pm is not None:
                                    fixed_major = pm
                    if intro_major is not None and fixed_major is not None:
                        has_semver_pair = True
                        sample_intro_major = intro_major
                        if fixed_major > intro_major and not (intro_major == 0 and fixed_major == 0):
                            is_major_break = 1

                if not has_semver_pair:
                    continue

                db_spec = adv.get("database_specific") or {}
                sev_score = SEVERITY_MAP.get(str(db_spec.get("severity", "")).upper(), 6.0)
                cwe_ids = db_spec.get("cwe_ids") or []
                cwe_count = len(cwe_ids) if isinstance(cwe_ids, list) else 0
                refs = adv.get("references") or []
                has_fix_ref = 1.0 if any(r.get("type") == "FIX" for r in refs if isinstance(r, dict)) else 0.0
                summary_text = str(adv.get("summary") or adv.get("details") or "")

                # Predict strict major SemVer upgrade jump (zero leakage: fixed_major never in features)
                target_label = is_major_break

                rows.append(
                    [
                        float(sev_score),
                        float(min(sample_intro_major, 50)),
                        float(range_count),
                        float(len(affected)),
                        float(cwe_count),
                        float(math.log1p(len(refs))),
                        has_fix_ref,
                        is_npm,
                        float(math.log1p(len(summary_text))),
                    ]
                )
                labels.append(target_label)
                years.append(year)

    return np.asarray(rows, dtype=np.float32), np.asarray(labels, dtype=np.int32), np.asarray(years, dtype=np.int32)


def main() -> None:
    x_all, y_all, years_arr = load_osv_breakage_rows(
        [(DATA_DIR / "osv_npm_all.zip", 1.0), (DATA_DIR / "osv_pypi_all.zip", 0.0)]
    )

    train_mask = years_arr <= 2024
    test_mask = years_arr >= 2025
    x_train, y_train = x_all[train_mask], y_all[train_mask]
    x_test, y_test = x_all[test_mask], y_all[test_mask]

    clf = LGBMClassifier(
        n_estimators=150,
        learning_rate=0.05,
        num_leaves=31,
        random_state=42,
        n_jobs=-1,
        verbose=-1,
    )
    clf.fit(x_train, y_train)

    onnx_model = convert_lightgbm(
        clf,
        initial_types=[("float_input", FloatTensorType([None, len(FEATURE_NAMES)]))],
        target_opset=15,
        zipmap=False,
    )
    ONNX_PATH.write_bytes(onnx_model.SerializeToString())

    sess = ort.InferenceSession(str(ONNX_PATH), providers=["CPUExecutionProvider"])
    input_name = sess.get_inputs()[0].name
    ort_probs = np.asarray(sess.run(None, {input_name: x_test})[1])[:, 1]
    sk_probs = clf.predict_proba(x_test)[:, 1]
    parity_max_diff = float(np.max(np.abs(ort_probs - sk_probs)))

    roc_auc = round(float(roc_auc_score(y_test, ort_probs)), 6)
    pr_auc = round(float(average_precision_score(y_test, ort_probs)), 6)
    brier = round(float(brier_score_loss(y_test, ort_probs)), 6)

    total_imp = float(np.sum(clf.feature_importances_)) or 1.0
    feat_importances = {
        name: round(float(imp / total_imp), 4)
        for name, imp in sorted(zip(FEATURE_NAMES, clf.feature_importances_), key=lambda kv: -kv[1])
    }

    report = {
        "breakageModel": {
            "name": "MigrationBreakagePredictor",
            "algorithm": "LightGBM Binary Risk Classifier (ONNX opset 15)",
            "temporalSplit": "Train <= 2024 OSV Advisories | Strictly Held-Out 2025-2026 Advisories",
            "totalRecords": int(len(x_all)),
            "trainRows": int(len(x_train)),
            "heldOutTestRows": int(len(x_test)),
            "heldOutBreakingRate": round(float(y_test.mean()), 5),
            "metrics": {
                "rocAuc": roc_auc,
                "prAuc": pr_auc,
                "brierScore": brier,
                "onnxParityMaxDiff": round(parity_max_diff, 8),
            },
            "featureNames": FEATURE_NAMES,
            "featureImportances": feat_importances,
        }
    }

    existing = {}
    if EVAL_PATH.exists():
        try:
            existing = json.loads(EVAL_PATH.read_text(encoding="utf-8"))
        except Exception:
            existing = {}
    existing.update(report)
    EVAL_PATH.write_text(json.dumps(existing, indent=2), encoding="utf-8")
    print(json.dumps(report["breakageModel"]["metrics"], indent=2))


if __name__ == "__main__":
    main()
