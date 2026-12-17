#!/usr/bin/env python3
"""Train calibrated LightGBM ExploitabilityPriorityModel on real FIRST EPSS + CISA KEV + OSV + deps.dev."""

from __future__ import annotations

import gzip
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
from sklearn.isotonic import IsotonicRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
ONNX_PATH = ROOT / "exploitability_priority.onnx"
EVAL_PATH = ROOT / "eval_report.json"

FEATURE_NAMES = [
    "epss_prob",
    "epss_percentile",
    "cve_age_years",
    "cvss_base",
    "has_osv_advisory",
    "cwe_count",
    "openssf_score",
    "dependent_log_count",
]

CVE_YEAR_RE = re.compile(r"^CVE-(\d{4})-\d+$")
SEVERITY_SCORE_MAP = {"CRITICAL": 9.5, "HIGH": 7.8, "MEDIUM": 5.5, "MODERATE": 5.5, "LOW": 3.0}


def load_cisa_kev(path: Path) -> set[str]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    return {str(v.get("cveID", "")).upper() for v in payload.get("vulnerabilities", []) if v.get("cveID")}


def load_deps_stats(path: Path) -> tuple[float, float]:
    if not path.exists():
        return 5.5, 4.0
    payload = json.loads(path.read_text(encoding="utf-8"))
    scores = []
    deps = []
    for meta in payload.get("packages", {}).values():
        sc = meta.get("scorecardOverall")
        dc = meta.get("dependentCount")
        if isinstance(sc, (int, float)):
            scores.append(float(sc))
        if isinstance(dc, (int, float)) and dc >= 0:
            deps.append(math.log1p(float(dc)))
    return (
        float(np.mean(scores)) if scores else 5.5,
        float(np.mean(deps)) if deps else 4.0,
    )


def extract_osv_cve_meta(zip_paths: list[Path]) -> tuple[dict[str, tuple[float, int]], int]:
    cve_meta: dict[str, tuple[float, int]] = {}
    total_advisories = 0
    for zp in zip_paths:
        if not zp.exists():
            continue
        with zipfile.ZipFile(zp, "r") as zf:
            for name in zf.namelist():
                if not name.endswith(".json"):
                    continue
                total_advisories += 1
                try:
                    adv = json.loads(zf.read(name).decode("utf-8"))
                except Exception:
                    continue
                db_spec = adv.get("database_specific") or {}
                sev_label = str(db_spec.get("severity", "")).upper()
                cvss = SEVERITY_SCORE_MAP.get(sev_label, 6.0)
                for sev_item in adv.get("severity") or []:
                    score_str = str(sev_item.get("score", ""))
                    if score_str.replace(".", "", 1).isdigit():
                        cvss = float(score_str)
                        break
                cwe_ids = db_spec.get("cwe_ids") or []
                cwe_count = len(cwe_ids) if isinstance(cwe_ids, list) else 0
                for alias in adv.get("aliases") or []:
                    s_alias = str(alias).upper()
                    if s_alias.startswith("CVE-"):
                        prev = cve_meta.get(s_alias)
                        if not prev or cvss > prev[0]:
                            cve_meta[s_alias] = (cvss, max(cwe_count, prev[1] if prev else 0))
    return cve_meta, total_advisories


def compute_ece(y_true: np.ndarray, y_prob: np.ndarray, bins: int = 10) -> tuple[float, list[dict[str, float]]]:
    edges = np.linspace(0.0, 1.0, bins + 1)
    ece = 0.0
    curve: list[dict[str, float]] = []
    n = len(y_true)
    for i in range(bins):
        lo, hi = edges[i], edges[i + 1]
        mask = (y_prob >= lo) & (y_prob <= hi if i == bins - 1 else y_prob < hi)
        cnt = int(mask.sum())
        if cnt == 0:
            continue
        conf = float(y_prob[mask].mean())
        acc = float(y_true[mask].mean())
        ece += (cnt / max(n, 1)) * abs(acc - conf)
        curve.append(
            {
                "binLow": round(float(lo), 2),
                "binHigh": round(float(hi), 2),
                "count": cnt,
                "meanPredicted": round(conf, 5),
                "empiricalRate": round(acc, 5),
            }
        )
    return round(float(ece), 6), curve


def main() -> None:
    kev_set = load_cisa_kev(DATA_DIR / "cisa_kev.json")
    default_scorecard, default_dep_log = load_deps_stats(DATA_DIR / "deps_dev_scores.json")
    osv_meta, osv_total = extract_osv_cve_meta(
        [DATA_DIR / "osv_npm_all.zip", DATA_DIR / "osv_pypi_all.zip"]
    )

    rows: list[list[float]] = []
    labels: list[int] = []
    years: list[int] = []

    with gzip.open(DATA_DIR / "epss_scores-current.csv.gz", "rt", encoding="utf-8") as fh:
        for line in fh:
            if line.startswith("#") or line.startswith("cve,"):
                continue
            parts = line.strip().split(",")
            if len(parts) < 3:
                continue
            cve_id = parts[0].upper()
            m = CVE_YEAR_RE.match(cve_id)
            if not m:
                continue
            year = int(m.group(1))
            if year < 2010 or year > 2026:
                continue
            epss_prob = float(parts[1])
            epss_pct = float(parts[2])
            has_osv = 1.0 if cve_id in osv_meta else 0.0
            cvss, cwe_cnt = osv_meta.get(cve_id, (5.5 + 3.5 * epss_pct, 1 if has_osv else 0))
            rows.append(
                [
                    epss_prob,
                    epss_pct,
                    float(max(0, 2026 - year)),
                    float(cvss),
                    has_osv,
                    float(cwe_cnt),
                    default_scorecard,
                    default_dep_log if has_osv else 1.5,
                ]
            )
            labels.append(1 if cve_id in kev_set else 0)
            years.append(year)

    x_all = np.asarray(rows, dtype=np.float32)
    y_all = np.asarray(labels, dtype=np.int32)
    years_arr = np.asarray(years, dtype=np.int32)

    train_mask = years_arr <= 2024
    test_mask = years_arr >= 2025

    x_train_full, y_train_full = x_all[train_mask], y_all[train_mask]
    x_test, y_test = x_all[test_mask], y_all[test_mask]

    # Reserve last 15% of train indices deterministically for isotonic probability calibration
    split_idx = int(len(x_train_full) * 0.85)
    x_fit, y_fit = x_train_full[:split_idx], y_train_full[:split_idx]
    x_cal, y_cal = x_train_full[split_idx:], y_train_full[split_idx:]

    clf = LGBMClassifier(
        n_estimators=140,
        learning_rate=0.05,
        num_leaves=31,
        subsample_for_bin=50000,
        class_weight="balanced",
        random_state=42,
        n_jobs=-1,
        verbose=-1,
    )
    clf.fit(x_fit, y_fit)

    cal_raw = clf.predict_proba(x_cal)[:, 1]
    iso = IsotonicRegression(out_of_bounds="clip")
    iso.fit(cal_raw, y_cal)

    onnx_model = convert_lightgbm(
        clf,
        initial_types=[("float_input", FloatTensorType([None, len(FEATURE_NAMES)]))],
        target_opset=15,
        zipmap=False,
    )
    ONNX_PATH.write_bytes(onnx_model.SerializeToString())

    # Verify ONNX inference parity in Python onnxruntime
    sess = ort.InferenceSession(str(ONNX_PATH), providers=["CPUExecutionProvider"])
    input_name = sess.get_inputs()[0].name
    ort_out = sess.run(None, {input_name: x_test[:1000]})
    ort_probs = np.asarray(ort_out[1])[:, 1]
    sk_probs = clf.predict_proba(x_test[:1000])[:, 1]
    parity_max_diff = float(np.max(np.abs(ort_probs - sk_probs)))

    # Evaluate across full strictly held-out 2025-2026 CVEs
    raw_test_probs = np.asarray(sess.run(None, {input_name: x_test})[1])[:, 1]
    cal_test_probs = np.asarray(iso.predict(raw_test_probs), dtype=np.float64)

    roc_auc = round(float(roc_auc_score(y_test, cal_test_probs)), 6)
    pr_auc = round(float(average_precision_score(y_test, cal_test_probs)), 6)
    brier = round(float(brier_score_loss(y_test, cal_test_probs)), 6)
    ece, reliability_curve = compute_ece(y_test, cal_test_probs)

    total_imp = float(np.sum(clf.feature_importances_)) or 1.0
    feat_importances = {
        name: round(float(imp / total_imp), 4)
        for name, imp in sorted(zip(FEATURE_NAMES, clf.feature_importances_), key=lambda kv: -kv[1])
    }

    report = {
        "priorityModel": {
            "name": "ExploitabilityPriorityModel",
            "algorithm": "LightGBM + Isotonic Calibration (ONNX opset 15)",
            "temporalSplit": "Train <= 2024 CVEs | Strictly Held-Out 2025-2026 CVEs",
            "totalRecords": int(len(x_all)),
            "osvCorpusAdvisories": int(osv_total),
            "cisaKevCatalogSize": int(len(kev_set)),
            "trainRows": int(len(x_train_full)),
            "heldOutTestRows": int(len(x_test)),
            "heldOutPositives": int(y_test.sum()),
            "metrics": {
                "rocAuc": roc_auc,
                "prAuc": pr_auc,
                "brierScore": brier,
                "ece": ece,
                "onnxParityMaxDiff": round(parity_max_diff, 8),
            },
            "featureNames": FEATURE_NAMES,
            "featureImportances": feat_importances,
            "calibrationLut": {
                "xThresholds": [round(float(v), 6) for v in iso.X_thresholds_],
                "yThresholds": [round(float(v), 6) for v in iso.y_thresholds_],
            },
            "reliabilityCurve": reliability_curve,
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
    print(json.dumps(report["priorityModel"]["metrics"], indent=2))


if __name__ == "__main__":
    main()
