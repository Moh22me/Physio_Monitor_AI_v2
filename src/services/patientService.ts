/**
 * Patient domain.
 *
 * API mode: GET/POST/PATCH/DELETE /patients.
 * Local mode: the localStorage list the browser-only build has always used.
 */
import type { ClinicalRecord, Patient } from "../data/clinical";
import { API_MODE, apiRequest } from "./api";
import type { ApiList, ApiPatient } from "./types";

const PATIENTS_KEY = "physio.patients.v1";
const RECORDS_KEY = "physio.records.v1";
const MAX_RECORDS = 1000;

export interface PatientDraft {
  name: string;
  age: number | null;
  sex: "Female" | "Male" | null;
  condition: string;
}

/* ---------------- Mapping ---------------- */

const ageFromDob = (dob: string | null): number | null => {
  if (!dob) return null;
  const born = new Date(`${dob}T00:00:00Z`);
  if (Number.isNaN(born.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - born.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - born.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < born.getUTCDate())) age -= 1;
  return age >= 0 && age < 130 ? age : null;
};

const dobFromAge = (age: number | null): string | null => {
  if (age === null || !Number.isFinite(age)) return null;
  const year = new Date().getUTCFullYear() - Math.round(age);
  return `${year}-01-01`;
};

const SEX_FROM_API = { female: "Female", male: "Male", other: null } as const;
const sexToApi = (sex: "Female" | "Male" | null): "female" | "male" | null => (sex === "Female" ? "female" : sex === "Male" ? "male" : null);

export const patientFromApi = (p: ApiPatient): Patient => ({
  id: p.id,
  name: p.full_name,
  age: ageFromDob(p.date_of_birth),
  sex: p.sex ? SEX_FROM_API[p.sex] : null,
  condition: p.primary_condition ?? "",
  createdAt: p.created_at,
});

/* ---------------- Local storage (local mode) ---------------- */

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable or full: the session keeps working in memory */
  }
}

export const readLocalPatients = (): Patient[] => readJson<Patient[]>(PATIENTS_KEY, []);
export const writeLocalPatients = (patients: Patient[]): void => writeJson(PATIENTS_KEY, patients);
export const readLocalRecords = (): ClinicalRecord[] => readJson<ClinicalRecord[]>(RECORDS_KEY, []);
export const writeLocalRecords = (records: ClinicalRecord[]): void => writeJson(RECORDS_KEY, records);
export const withRecord = (records: ClinicalRecord[], record: ClinicalRecord): ClinicalRecord[] =>
  [record, ...records].slice(0, MAX_RECORDS);

/** Builds the next free PT-### number from a list of ids. */
export function nextPatientNumber(patients: Patient[]): string {
  let highest = 0;
  patients.forEach((p) => {
    const match = p.id.match(/(\d+)$/);
    if (match) highest = Math.max(highest, Number(match[1]));
  });
  return `PT-${String(highest + 1).padStart(3, "0")}`;
}

/* ---------------- Domain API ---------------- */

export async function listPatients(): Promise<Patient[]> {
  if (!API_MODE) return readLocalPatients();
  const page = await apiRequest<ApiList<ApiPatient>>("/patients?limit=200");
  return page.items.filter((p) => !p.archived_at).map(patientFromApi);
}

export async function createPatient(draft: PatientDraft): Promise<Patient> {
  if (!API_MODE) {
    const patients = readLocalPatients();
    const created: Patient = {
      id: nextPatientNumber(patients),
      name: draft.name.trim(),
      age: draft.age,
      sex: draft.sex,
      condition: draft.condition.trim(),
      createdAt: new Date().toISOString(),
    };
    writeLocalPatients([...patients, created]);
    return created;
  }
  const created = await apiRequest<ApiPatient>("/patients", {
    method: "POST",
    body: {
      full_name: draft.name.trim(),
      date_of_birth: dobFromAge(draft.age),
      sex: sexToApi(draft.sex),
      primary_condition: draft.condition.trim() || null,
    },
  });
  return patientFromApi(created);
}

export async function updatePatient(id: string, draft: PatientDraft): Promise<void> {
  if (!API_MODE) {
    writeLocalPatients(readLocalPatients().map((p) => (p.id === id ? { ...p, name: draft.name.trim(), age: draft.age, sex: draft.sex, condition: draft.condition.trim() } : p)));
    return;
  }
  await apiRequest<ApiPatient>(`/patients/${id}`, {
    method: "PATCH",
    body: {
      full_name: draft.name.trim(),
      date_of_birth: dobFromAge(draft.age),
      sex: sexToApi(draft.sex),
      primary_condition: draft.condition.trim() || null,
    },
  });
}

export async function archivePatient(id: string): Promise<void> {
  if (!API_MODE) {
    writeLocalPatients(readLocalPatients().filter((p) => p.id !== id));
    writeLocalRecords(readLocalRecords().filter((r) => r.patientId !== id));
    return;
  }
  await apiRequest<void>(`/patients/${id}`, { method: "DELETE" });
}
