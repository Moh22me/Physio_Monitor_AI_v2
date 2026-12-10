/**
 * Clinical interpretation domain.
 *
 * API mode: POST /predict (values) and POST /readings/{id}/predict.
 * Local mode: the kNN match against the bundled 60,000-row dataset.
 *
 * Both return the same `Analysis` view, so the result panels never branch on
 * where the numbers came from. The API's honesty rules are preserved: flags are
 * threshold rules, the model label is a dataset-vocabulary match, and the
 * confidence is the model's own probability.
 */
import { assessVitals, overallSeverity } from "../data/dataset";
import type { Severity, VitalsInput } from "../data/dataset";
import { API_MODE, apiRequest } from "./api";
import { getDataset } from "./datasetService";
import type { ApiPrediction } from "./types";

export interface AnalysisFlag {
  code: string;
  severity: "info" | "warn" | "critical";
  message: string;
}

export interface Analysis {
  /** Where the answer came from, shown in the UI so the demo is honest. */
  source: "api" | "local";
  flags: AnalysisFlag[];
  notMeasured: string[];
  basis: string;
  /** Model output. `available: false` means the API refused to guess. */
  available: boolean;
  reason: string;
  label: string | null;
  confidence: number | null;
  probabilities: { label: string; share: number }[];
  missingFeatures: string[];
  message: string | null;
  assumptions: { field: string; value: number; reason: string }[];
  disclaimer: string;
  /** Local-mode only: the band findings the tables already render. */
  findings: ReturnType<typeof assessVitals>;
  severity: Severity | undefined;
}

const EMPTY = {
  flags: [] as AnalysisFlag[],
  notMeasured: [] as string[],
  basis: "Threshold rules applied to the values that were actually measured. Not a diagnosis.",
  available: false,
  reason: "not_run",
  label: null,
  confidence: null,
  probabilities: [] as { label: string; share: number }[],
  missingFeatures: [] as string[],
  message: null,
  assumptions: [] as { field: string; value: number; reason: string }[],
  disclaimer: "Output is not a diagnosis and must not be used for clinical decisions.",
};

const fromApi = (result: ApiPrediction): Analysis => ({
  ...EMPTY,
  source: "api",
  flags: (result.triage?.flags ?? []).map((f) => ({ code: f.code, severity: f.severity, message: f.message })),
  notMeasured: result.triage?.not_measured ?? [],
  basis: result.triage?.basis ?? EMPTY.basis,
  available: !!result.model?.available,
  reason: result.model?.reason ?? "not_served",
  label: result.model?.label ?? null,
  confidence: result.model?.confidence ?? null,
  probabilities: Object.entries(result.model?.probabilities ?? {})
    .map(([label, share]) => ({ label, share: share * 100 }))
    .sort((a, b) => b.share - a.share),
  missingFeatures: result.model?.missing_features ?? [],
  message: result.model?.message ?? null,
  assumptions: (result.model?.assumptions ?? []).map((a) => ({ field: a.field, value: a.value, reason: a.reason })),
  disclaimer: result.model?.disclaimer ?? EMPTY.disclaimer,
  findings: [],
  severity: undefined,
});

/** Local kNN answer, presented with the same honesty labels as the API. */
async function fromLocal(vitals: VitalsInput & { fall?: boolean }): Promise<Analysis> {
  const findings = assessVitals(vitals);
  const severity = findings.length ? overallSeverity(findings) : undefined;
  const dataset = await getDataset();
  const prediction = dataset.predict(vitals);
  return {
    ...EMPTY,
    source: "local",
    basis: "Nearest-neighbour match against the bundled 60,000-row dataset. Rules, not a diagnosis.",
    available: true,
    reason: "local_knn",
    label: prediction.disease,
    confidence: prediction.confidence,
    probabilities: prediction.votes.map((v) => ({ label: v.cls, share: v.share })),
    findings,
    severity,
    disclaimer: "The bundled dataset is synthetic and its labels were generated from the same vitals, so this is a match to the data, not a finding about the patient.",
  };
}

/** Prediction for values typed in by hand (Manual Predictor). */
export async function predictValues(vitals: VitalsInput & { fall?: boolean; temperatureSource?: "external_thermometer" }): Promise<Analysis> {
  if (!API_MODE) return fromLocal(vitals);
  const result = await apiRequest<ApiPrediction>("/predict", {
    method: "POST",
    body: {
      heart_rate: vitals.hr,
      spo2: vitals.spo2,
      systolic_bp: vitals.sys === null ? null : Math.round(vitals.sys),
      diastolic_bp: vitals.dia === null ? null : Math.round(vitals.dia),
      temperature_c: vitals.temp,
      temperature_source: vitals.temp === null ? null : "external_thermometer",
    },
  });
  return { ...fromApi(result), findings: assessVitals(vitals), severity: overallSeverity(assessVitals(vitals)) };
}

/** Prediction for a reading the API already stored (Live Monitor). */
export async function predictReading(readingId: string): Promise<Analysis> {
  const result = await apiRequest<ApiPrediction>(`/readings/${readingId}/predict`, { method: "POST" });
  return fromApi(result);
}
