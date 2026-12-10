"""Train the v3 AI layer: a threshold-alert screening model and an anomaly reference.

Both are fitted on real charted vitals from the eICU-CRD Demo v2.0.1, not on the
synthetic CSV. The target is the app's own threshold rule, so no disease label is
invented anywhere.

Usage:
    python train_v3.py --eicu-dir /path/to/eicu-csvs

The directory must contain patient.csv.gz, vitalPeriodic.csv.gz and
vitalAperiodic.csv.gz from https://physionet.org/content/eicu-crd-demo/2.0.1/ .
The script refuses to run without them: falling back to the synthetic CSV would
produce exactly the numbers this project is trying to stop quoting.
"""
import argparse
import datetime
import json
import os

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import (accuracy_score, balanced_accuracy_score, confusion_matrix,
                             matthews_corrcoef, precision_score, recall_score, f1_score, roc_auc_score)
from sklearn.model_selection import GroupShuffleSplit

FEATURES = ["hr", "spo2", "sbp", "dbp", "temp"]
ALERTS = {"Hypoxia / Low SpO2", "Hypertension", "Fever / Elevated Temp",
          "Tachycardia", "Bradycardia", "Critical Fall Alert"}


def threshold_verdict(hr, spo2, sbp, dbp, temp, fall=False):
    """The app's rule, unchanged. Kept here so the training labels are provably the
    same function the dashboard runs."""
    if hr <= 0 or spo2 <= 0:
        return "Waiting for Finger"
    if fall:
        return "Critical Fall Alert"
    if spo2 < 92.0:
        return "Hypoxia / Low SpO2"
    if sbp >= 140.0 or dbp >= 90.0:
        return "Hypertension"
    if temp >= 38.0:
        return "Fever / Elevated Temp"
    if hr > 110.0:
        return "Tachycardia"
    if hr < 50.0:
        return "Bradycardia"
    borderline = (100.0 < hr <= 110.0 or 50.0 <= hr < 60.0 or 92.0 <= spo2 < 95.0
                  or 129.0 < sbp < 140.0 or 84.0 < dbp < 90.0 or sbp < 90.0
                  or dbp < 60.0 or 37.5 < temp < 38.0 or temp < 36.1)
    return "Borderline readings" if borderline else "Healthy"


def build_timepoints(eicu_dir):
    """One row per (stay, 30-minute bucket) that has all five vitals charted."""
    vp = pd.read_csv(os.path.join(eicu_dir, "vitalPeriodic.csv.gz"),
                     usecols=["patientunitstayid", "observationoffset", "temperature", "sao2",
                              "heartrate", "systemicsystolic", "systemicdiastolic"])
    va = pd.read_csv(os.path.join(eicu_dir, "vitalAperiodic.csv.gz"),
                     usecols=["patientunitstayid", "observationoffset",
                              "noninvasivesystolic", "noninvasivediastolic"])
    vp = vp[(vp.observationoffset >= 0) & (vp.observationoffset <= 1440)].copy()
    va = va[(va.observationoffset >= 0) & (va.observationoffset <= 1440)].copy()
    vp["b"] = (vp.observationoffset // 30).astype(int)
    va["b"] = (va.observationoffset // 30).astype(int)

    t = vp[["patientunitstayid", "b", "temperature"]].dropna()
    # some sites chart Fahrenheit into the Celsius column
    t["temp"] = np.where(t.temperature > 45, (t.temperature - 32) * 5 / 9, t.temperature)
    t = t[t.temp.between(30, 43)]

    bp = pd.concat([
        va.rename(columns={"noninvasivesystolic": "sbp", "noninvasivediastolic": "dbp"})[["patientunitstayid", "b", "sbp", "dbp"]],
        vp.rename(columns={"systemicsystolic": "sbp", "systemicdiastolic": "dbp"})[["patientunitstayid", "b", "sbp", "dbp"]],
    ])
    bp = bp[bp.sbp.between(40, 300) & bp.dbp.between(10, 200)]

    v = vp[["patientunitstayid", "b", "heartrate", "sao2"]].rename(columns={"heartrate": "hr", "sao2": "spo2"})
    v = v[v.hr.between(20, 300) & v.spo2.between(50, 100)]

    med = lambda d: d.groupby(["patientunitstayid", "b"]).median().reset_index()
    m = (med(v).merge(med(bp), on=["patientunitstayid", "b"], how="inner")
                .merge(med(t)[["patientunitstayid", "b", "temp"]], on=["patientunitstayid", "b"], how="inner"))
    m = m.dropna(subset=FEATURES)

    pat = pd.read_csv(os.path.join(eicu_dir, "patient.csv.gz"),
                      usecols=["patientunitstayid", "uniquepid", "unitdischargestatus"])
    return m.merge(pat, on="patientunitstayid", how="left")


def robust(values):
    arr = np.asarray(values, dtype=float)
    arr = arr[~np.isnan(arr)]
    median = float(np.median(arr))
    mad = float(np.median(np.abs(arr - median)))
    return median, (1.4826 * mad if mad > 0 else float(arr.std()))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--eicu-dir", default=os.environ.get("EICU_DIR", "eicu"))
    ap.add_argument("--models-dir", default="models")
    args = ap.parse_args()

    needed = ["patient.csv.gz", "vitalPeriodic.csv.gz", "vitalAperiodic.csv.gz"]
    missing = [f for f in needed if not os.path.exists(os.path.join(args.eicu_dir, f))]
    if missing:
        raise SystemExit(
            f"Missing {missing} in {args.eicu_dir}. Download the eICU-CRD Demo v2.0.1 CSVs from "
            "https://physionet.org/content/eicu-crd-demo/2.0.1/ and pass --eicu-dir. "
            "This script will not train on the synthetic CSV."
        )

    print("Building complete-vitals timepoints from the eICU demo...")
    data = build_timepoints(args.eicu_dir)
    data["verdict"] = [threshold_verdict(*row) for row in data[FEATURES].to_numpy()]
    data["y_alert"] = data.verdict.isin(ALERTS).astype(int)
    print(f"  {len(data):,} timepoints, {data.patientunitstayid.nunique()} stays, "
          f"{data.y_alert.mean() * 100:.1f}% with a threshold alert")

    split = GroupShuffleSplit(n_splits=1, test_size=0.3, random_state=42)
    tr, te = next(split.split(data, groups=data.uniquepid))
    train, test = data.iloc[tr], data.iloc[te]

    def fit(X, y):
        X = X.to_numpy(dtype=float) if hasattr(X, "to_numpy") else X
        return HistGradientBoostingClassifier(max_iter=200, learning_rate=0.08, max_leaf_nodes=15,
                                              min_samples_leaf=20, l2_regularization=1.0,
                                              random_state=42).fit(X, y)

    def evaluate(y, p):
        pred = (p >= 0.5).astype(int)
        return {"accuracy": float(accuracy_score(y, pred)),
                "balanced_accuracy": float(balanced_accuracy_score(y, pred)),
                "mcc": float(matthews_corrcoef(y, pred)),
                "precision": float(precision_score(y, pred, zero_division=0)),
                "recall": float(recall_score(y, pred, zero_division=0)),
                "f1": float(f1_score(y, pred, zero_division=0)),
                "auroc": float(roc_auc_score(y, p)),
                "base_rate": float(np.mean(y)), "n": int(len(y)),
                "confusion": confusion_matrix(y, pred, labels=[0, 1]).tolist()}

    modes = {"all5": [], "no_bp": ["sbp", "dbp"], "no_temp": ["temp"],
             "device_hr_spo2": ["sbp", "dbp", "temp"]}
    metrics = {}
    for name, drop in modes.items():
        Xtr, Xte = train[FEATURES].copy(), test[FEATURES].copy()
        if drop:
            Xtr[drop] = np.nan
            Xte[drop] = np.nan
        model = fit(Xtr, train.y_alert)
        metrics[name] = evaluate(test.y_alert.values, model.predict_proba(Xte)[:, 1])
        print(f"  {name:16s} AUROC {metrics[name]['auroc']:.3f}  "
              f"balanced accuracy {metrics[name]['balanced_accuracy']:.3f}")

    final = fit(train[FEATURES], train.y_alert)
    os.makedirs(args.models_dir, exist_ok=True)
    joblib.dump(final, os.path.join(args.models_dir, "screening_model.pkl"))

    stats = {f: robust(train[f]) for f in FEATURES}

    def score(df, feats=FEATURES):
        z = np.zeros(len(df))
        for f in feats:
            median, scale = stats[f]
            zi = np.abs(df[f].to_numpy(dtype=float) - median) / scale
            z = np.maximum(z, np.where(np.isnan(zi), 0.0, zi))
        return z

    threshold = float(np.quantile(score(train), 0.95))
    anomaly = {
        "reference_population": "eICU-CRD demo v2.0.1, first 24h, training patients only",
        "fitted_on_rows": int(len(train)), "fitted_on_stays": int(train.patientunitstayid.nunique()),
        "vitals": {f: {"median": stats[f][0], "scale_1.4826mad": stats[f][1]} for f in FEATURES},
        "flag_threshold": threshold,
        "threshold_definition": "95th percentile of the max robust-z score on the reference rows",
        "min_vitals_required": 2,
        "note": "Hospitalised adults, not healthy adults at home. The app uses a personal "
                "baseline instead once 30 saved sessions exist.",
    }
    with open(os.path.join(args.models_dir, "anomaly_reference.json"), "w", encoding="utf-8") as fh:
        json.dump(anomaly, fh, indent=2)

    holdout_z = score(test)
    stays = (test.assign(z=holdout_z)
                 .groupby("patientunitstayid")
                 .agg(z=("z", "max"), expired=("unitdischargestatus", lambda s: (s == "Expired").any())))
    flagged = stays.z > threshold
    card = {
        "version": "3.0",
        "built_utc": datetime.datetime.utcnow().isoformat() + "Z",
        "target": "any app threshold alert. Not a disease label.",
        "features": FEATURES,
        "missing_values": "native in HistGradientBoostingClassifier; no imputation anywhere",
        "training_rows": int(len(train)),
        "training_source": "eICU-CRD demo v2.0.1 complete-vitals timepoints, rule-labelled",
        "evaluation": {"split": "GroupShuffleSplit by patient, 70/30, seed 42",
                       "test_rows": int(len(test)),
                       "test_stays": int(test.patientunitstayid.nunique()),
                       "metrics_by_mode": metrics},
        "anomaly": {**anomaly,
                    "holdout_flag_rate": float((holdout_z > threshold).mean()),
                    "stays_flagged": int(flagged.sum()), "stays_not_flagged": int((~flagged).sum()),
                    "mortality_flagged": float(stays.expired[flagged].mean()) if flagged.any() else None,
                    "mortality_not_flagged": float(stays.expired[~flagged].mean()) if (~flagged).any() else None},
        "not_a_diagnosis": "A probability that a threshold alert is present, and a deviation "
                           "score. Neither names a disease and neither replaces the verdict.",
    }
    with open(os.path.join(args.models_dir, "model_card.json"), "w", encoding="utf-8") as fh:
        json.dump(card, fh, indent=2)
    print(f"Wrote screening_model.pkl, anomaly_reference.json, model_card.json to {args.models_dir}")


if __name__ == "__main__":
    main()
