import type { DiseaseClass, Severity } from "./dataset";

export type { Severity };

export interface Patient {
  id: string;
  name: string;
  age: number | null;
  sex: "Female" | "Male" | null;
  condition: string;
  createdAt: string;
}

/** One saved clinical session: a monitor snapshot or a rehabilitation session. */
export interface ClinicalRecord {
  sessionId: string;
  timestamp: string;
  patientId: string;
  patientName: string;
  hr: number | null;
  spo2: number | null;
  sys: number | null;
  dia: number | null;
  temp: number | null;
  disease: DiseaseClass | null;
  confidence: number | null;
  reps: number | null;
  targetReps: number | null;
  pain: number | null;
  angle: number | null;
  exercise: string;
  notes: string;
  origin: "monitor" | "rehab";
  /** Where the reading came from: the sensor device or a dataset record. */
  source: string;
  /** Threshold flags raised by the API for this reading (codes, not labels). */
  flags?: string[];
  /** Measurements the hardware could not take, so the UI never implies a value. */
  notMeasured?: string[];
  /** True when the record comes from the synthetic research dataset. */
  synthetic?: boolean;
  /** Rehabilitation sessions only: when the session was closed. */
  endedAt?: string | null;
}

export interface AppNotification {
  id: string;
  title: string;
  detail: string;
  tone: Severity;
}

/* ---------------- Exercises ---------------- */

export type ExerciseId = "elbow" | "shoulder-abd" | "shoulder-flex" | "knee" | "squat" | "posture";

export interface Exercise {
  id: ExerciseId;
  name: string;
  region: "Shoulder" | "Elbow" | "Knee" | "Full body" | "Neck";
  joint: string;
}

export const EXERCISES: Exercise[] = [
  { id: "elbow", name: "Elbow Flexion (Bicep Curl)", region: "Elbow", joint: "Elbow" },
  { id: "shoulder-abd", name: "Shoulder Abduction (Lateral Raise)", region: "Shoulder", joint: "Shoulder" },
  { id: "shoulder-flex", name: "Shoulder Forward Flexion", region: "Shoulder", joint: "Shoulder" },
  { id: "knee", name: "Knee Extension (Seated Quad)", region: "Knee", joint: "Knee" },
  { id: "squat", name: "Squat / Sit-to-Stand", region: "Full body", joint: "Knee" },
  { id: "posture", name: "Posture & Cervical Symmetry Check", region: "Neck", joint: "Cervical" },
];

export const getExercise = (id: ExerciseId): Exercise => EXERCISES.find((e) => e.id === id) ?? EXERCISES[1];

/** Builds the next free patient number, e.g. PT-001, PT-002. */
export function nextPatientId(patients: Patient[]): string {
  let highest = 0;
  patients.forEach((p) => {
    const match = p.id.match(/(\d+)$/);
    if (match) highest = Math.max(highest, Number(match[1]));
  });
  return `PT-${String(highest + 1).padStart(3, "0")}`;
}
