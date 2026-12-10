/** Wire shapes of the FastAPI backend (v0.1.0), kept in one place. */

export interface ApiUser {
  id: string;
  email: string;
  full_name: string;
  role: "admin" | "physio" | "patient";
  is_active: boolean;
  created_at: string;
}

export interface LoginResponse {
  token: string;
  expires_in_minutes: number;
  user: ApiUser;
}

export interface ApiPatient {
  id: string;
  user_id: string | null;
  full_name: string;
  date_of_birth: string | null;
  sex: "male" | "female" | "other" | null;
  height_cm: number | null;
  weight_kg: number | null;
  primary_condition: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export interface ApiList<T> {
  items: T[];
  count: number;
  total?: number;
  limit: number;
  offset: number;
}

export interface ApiTriageFlag {
  code: string;
  severity: "info" | "warn" | "critical";
  value: number | Record<string, number> | null;
  unit: string | null;
  message: string;
}

export interface ApiTriage {
  flags: ApiTriageFlag[];
  not_measured: string[];
  basis: string;
}

export interface ApiReading {
  id: string;
  patient_id: string;
  device_id: string | null;
  source: "device" | "manual";
  client_ref: string | null;
  recorded_at: string;
  received_at: string;
  heart_rate: number | null;
  spo2: number | null;
  systolic_bp: number | null;
  diastolic_bp: number | null;
  temperature_c: number | null;
  temperature_source: string | null;
  sensor_accuracy_pct: number | null;
  fall_detected: boolean | null;
  finger_detected: boolean | null;
  quality_flags: string[];
  is_synthetic: boolean;
  triage: ApiTriage | null;
  not_measured_notes: { field: string; note: string }[];
}

export interface ApiModelOutput {
  available: boolean;
  reason: string;
  missing_features: string[];
  name?: string;
  version?: string;
  method?: string;
  label?: string;
  confidence?: number;
  probabilities?: Record<string, number>;
  label_meaning?: string;
  assumptions?: { field: string; value: number; reason: string; flag: string }[];
  measured?: Record<string, unknown>;
  message?: string;
  not_a_diagnosis?: boolean;
  disclaimer?: string;
}

export interface ApiPrediction {
  reading_id?: string | null;
  triage: ApiTriage;
  model: ApiModelOutput;
  prediction_id: string | null;
}

export interface ApiSession {
  id: string;
  patient_id: string;
  therapist_id: string | null;
  started_at: string;
  ended_at: string | null;
  exercise: string | null;
  reps: number | null;
  pain_score: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApiReport {
  id: string;
  patient_id: string;
  session_id: string | null;
  created_at: string;
  summary: Record<string, unknown>;
}
