"""Physio Monitor AI - v3 AI layer.

Two models, neither of which names a disease:

1. Screening model (`screening_model.pkl`): a gradient-boosted classifier that
   estimates the probability that one of the app's threshold alerts is present
   (Hypoxia, Hypertension, Fever, Tachycardia, Bradycardia). It is a second
   opinion next to the rule-based verdict, never a replacement for it. It accepts
   missing vitals natively, so a reading with no cuff and no thermometer still
   gets an honest answer instead of a silent default of 120/80/36.8.

2. Anomaly reference (`anomaly_reference.json`): per-vital medians and robust
   scales fitted on real charted vitals, plus a threshold. A reading is flagged
   when one vital sits far outside the reference distribution. This layer learns
   "normal" and flags deviation; it has no class labels at all.

Both were fitted on real eICU-CRD demo data, not on the synthetic CSV. The model
card next to them (`model_card.json`) carries the metrics and the caveats.
"""
import json
import os

import numpy as np

VITALS = ["hr", "spo2", "sbp", "dbp", "temp"]
APP_KEYS = {"hr": "hr", "spo2": "spo2", "sbp": "sys_bp", "dbp": "dia_bp", "temp": "temp"}
DISPLAY = {"hr": "Heart rate", "spo2": "SpO2", "sbp": "Systolic BP", "dbp": "Diastolic BP", "temp": "Temperature"}


_HERE = os.path.dirname(os.path.abspath(__file__))


def _resolve(filename):
    for path in [filename, os.path.join("models", filename),
                 os.path.join(_HERE, filename), os.path.join(_HERE, "models", filename)]:
        if os.path.exists(path):
            return path
    return None


def load_ai_artifacts():
    """Load the screening model and the anomaly reference. Returns None on failure."""
    try:
        import joblib

        model_path = _resolve("screening_model.pkl")
        anomaly_path = _resolve("anomaly_reference.json")
        card_path = _resolve("model_card.json")
        if model_path is None or anomaly_path is None:
            return None
        with open(anomaly_path, "r", encoding="utf-8") as fh:
            anomaly = json.load(fh)
        card = None
        if card_path:
            with open(card_path, "r", encoding="utf-8") as fh:
                card = json.load(fh)
        return {"model": joblib.load(model_path), "anomaly": anomaly, "card": card}
    except Exception:
        return None


def _features(vitals, drop=()):
    row = []
    for v in VITALS:
        if v in drop:
            row.append(np.nan)
            continue
        value = vitals.get(APP_KEYS[v], np.nan)
        try:
            value = float(value)
        except (TypeError, ValueError):
            value = np.nan
        row.append(value if np.isfinite(value) and value > 0 else np.nan)
    return np.array([row], dtype=float)


def screen_vitals(vitals, artifacts):
    """P(threshold alert) with every vital given, and with BP/temperature withheld.

    Returns a dict. `p_alert` is the probability when the hand-entered blood
    pressure and temperature are taken at face value; `p_alert_device_only` is the
    probability when they are ignored, which is what the hardware can actually
    support. Both are probabilities that a threshold alert is present. Neither is
    a diagnosis.
    """
    out = {
        "available": False,
        "p_alert": None,
        "p_alert_device_only": None,
        "vitals_used": 0,
        "missing": [],
        "level": "unavailable",
    }
    if artifacts is None or artifacts.get("model") is None:
        return out

    row = _features(vitals)
    present = [v for v, x in zip(VITALS, row[0]) if np.isfinite(x)]
    out["vitals_used"] = len(present)
    out["missing"] = [DISPLAY[v] for v in VITALS if v not in present]
    if "hr" not in present or "spo2" not in present:
        return out

    model = artifacts["model"]
    try:
        out["p_alert"] = float(model.predict_proba(row)[0, 1])
        dev = _features(vitals, drop=("sbp", "dbp", "temp"))
        out["p_alert_device_only"] = float(model.predict_proba(dev)[0, 1])
    except Exception:
        return out

    out["available"] = True
    p = out["p_alert"]
    out["level"] = "raised" if p >= 0.5 else ("borderline" if p >= 0.25 else "quiet")
    return out


def anomaly_check(vitals, artifacts, reference=None):
    """Max robust z across the vitals that were actually measured.

    `reference` may be a dict of the same shape as the packaged one, used to score
    against a personal baseline instead of the hospital reference.
    """
    out = {"available": False, "score": None, "flagged": False, "top_vital": None,
           "per_vital": {}, "vitals_used": [], "missing": [], "threshold": None,
           "reference": "packaged"}
    if artifacts is None:
        return out
    ref = reference or (artifacts.get("anomaly") if artifacts else None)
    if not ref or "vitals" not in ref:
        return out

    row = _features(vitals)
    scores = {}
    for v, x in zip(VITALS, row[0]):
        if not np.isfinite(x) or v not in ref["vitals"]:
            continue
        median = float(ref["vitals"][v]["median"])
        scale = float(ref["vitals"][v]["scale_1.4826mad"])
        if scale <= 0:
            continue
        scores[v] = abs(x - median) / scale

    out["vitals_used"] = list(scores)
    out["missing"] = [DISPLAY[v] for v in VITALS if v not in scores]
    out["threshold"] = float(ref.get("flag_threshold", 4.0))
    out["reference"] = ref.get("label", "packaged")
    if len(scores) < int(ref.get("min_vitals_required", 2)):
        return out

    out["available"] = True
    out["per_vital"] = {DISPLAY[v]: round(float(z), 2) for v, z in scores.items()}
    top = max(scores, key=scores.get)
    out["top_vital"] = DISPLAY[top]
    out["score"] = round(float(scores[top]), 2)
    out["flagged"] = bool(scores[top] > out["threshold"])
    return out


def personal_reference(rows):
    """Build a personal baseline from a list of past readings.

    Returns None until there are enough readings to estimate a scale. A home
    monitor should eventually compare a person with themselves; until then the
    packaged hospital reference is the only honest option, and it is labelled as
    such in the dashboard.
    """
    if not rows or len(rows) < 30:
        return None
    vitals = {}
    for v in VITALS:
        values = []
        for r in rows:
            try:
                x = float(r.get(APP_KEYS[v]))
            except (TypeError, ValueError):
                continue
            if np.isfinite(x) and x > 0:
                values.append(x)
        if len(values) < 20:
            continue
        arr = np.array(values)
        median = float(np.median(arr))
        mad = float(np.median(np.abs(arr - median)))
        scale = 1.4826 * mad if mad > 0 else float(arr.std())
        if scale > 0:
            vitals[v] = {"median": median, "scale_1.4826mad": scale}
    if len(vitals) < 2:
        return None
    return {"vitals": vitals, "flag_threshold": 4.0, "min_vitals_required": 2,
            "label": "personal baseline", "fitted_on_rows": len(rows)}
