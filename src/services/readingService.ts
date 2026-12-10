/**
 * Reading domain: the vitals a device or a clinician recorded for a patient.
 *
 * API mode: /patients/{id}/readings, /patients/{id}/readings/latest.
 * Local mode: readings are the "monitor" rows saved in this browser.
 */
import type { ClinicalRecord } from "../data/clinical";
import { API_MODE, apiRequest } from "./api";
import type { ApiList, ApiReading } from "./types";

export interface ReadingInput {
  hr: number | null;
  spo2: number | null;
  sys: number | null;
  dia: number | null;
  temp: number | null;
  fall?: boolean;
  recordedAt?: string;
  /** Required by the API whenever a temperature is sent. */
  temperatureSource?: "external_thermometer" | "device";
  isSynthetic?: boolean;
}

/** Flattens an API reading into the row shape the tables and PDFs already use. */
export function readingToRecord(reading: ApiReading, patientName: string): ClinicalRecord {
  return {
    sessionId: reading.id,
    timestamp: reading.recorded_at,
    patientId: reading.patient_id,
    patientName,
    hr: reading.heart_rate,
    spo2: reading.spo2,
    sys: reading.systolic_bp,
    dia: reading.diastolic_bp,
    temp: reading.temperature_c,
    // The API serves measured values and threshold flags, never a diagnosis.
    disease: null,
    confidence: null,
    reps: null,
    targetReps: null,
    pain: null,
    angle: null,
    exercise: reading.source === "device" ? "Device reading" : "Manual entry",
    notes: "",
    origin: "monitor",
    source: reading.source === "device" ? "Device (ESP32)" : "Manual entry",
    flags: (reading.triage?.flags ?? []).map((f) => f.code),
    notMeasured: reading.triage?.not_measured ?? [],
    synthetic: reading.is_synthetic,
  };
}

export async function listReadings(patientId: string, limit = 100): Promise<ApiReading[]> {
  if (!API_MODE) return [];
  const page = await apiRequest<ApiList<ApiReading>>(`/patients/${patientId}/readings?limit=${limit}`);
  return page.items;
}

export async function latestReading(patientId: string): Promise<ApiReading | null> {
  if (!API_MODE) return null;
  const result = await apiRequest<{ reading: ApiReading | null }>(`/patients/${patientId}/readings/latest`);
  return result.reading;
}

export async function createManualReading(patientId: string, input: ReadingInput): Promise<ApiReading> {
  const body: Record<string, unknown> = {
    recorded_at: input.recordedAt ?? new Date().toISOString(),
    heart_rate: input.hr,
    spo2: input.spo2,
    systolic_bp: input.sys === null ? null : Math.round(input.sys),
    diastolic_bp: input.dia === null ? null : Math.round(input.dia),
    temperature_c: input.temp,
    temperature_source: input.temp === null ? null : (input.temperatureSource ?? "external_thermometer"),
    is_synthetic: input.isSynthetic ?? false,
  };
  return apiRequest<ApiReading>(`/patients/${patientId}/readings`, { method: "POST", body });
}

export async function getReading(readingId: string): Promise<ApiReading> {
  return apiRequest<ApiReading>(`/readings/${readingId}`);
}
