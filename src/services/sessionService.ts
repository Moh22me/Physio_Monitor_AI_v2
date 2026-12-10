/**
 * Rehabilitation session domain.
 *
 * API mode: POST /sessions, PATCH /sessions/{id}, GET /patients/{id}/sessions.
 * Local mode: the "rehab" rows saved in this browser.
 */
import type { ClinicalRecord } from "../data/clinical";
import { API_MODE, apiRequest } from "./api";
import type { ApiList, ApiSession } from "./types";

export function sessionToRecord(session: ApiSession, patientName: string): ClinicalRecord {
  return {
    sessionId: session.id,
    timestamp: session.started_at,
    patientId: session.patient_id,
    patientName,
    hr: null,
    spo2: null,
    sys: null,
    dia: null,
    temp: null,
    disease: null,
    confidence: null,
    reps: session.reps,
    targetReps: null,
    pain: session.pain_score,
    angle: null,
    exercise: session.exercise ?? "Rehabilitation session",
    notes: session.notes ?? "",
    origin: "rehab",
    source: "Camera session",
    endedAt: session.ended_at,
  };
}

export async function listSessions(patientId: string, limit = 100): Promise<ApiSession[]> {
  if (!API_MODE) return [];
  const page = await apiRequest<ApiList<ApiSession>>(`/patients/${patientId}/sessions?limit=${limit}`);
  return page.items;
}

export async function startSession(input: { patientId: string; exercise: string; notes?: string; startedAt?: string }): Promise<ApiSession> {
  return apiRequest<ApiSession>("/sessions", {
    method: "POST",
    body: {
      patient_id: input.patientId,
      exercise: input.exercise,
      started_at: input.startedAt ?? new Date().toISOString(),
      notes: input.notes ?? null,
    },
  });
}

export async function closeSession(
  sessionId: string,
  input: { reps: number | null; painScore: number | null; notes?: string; endedAt?: string },
): Promise<ApiSession> {
  return apiRequest<ApiSession>(`/sessions/${sessionId}`, {
    method: "PATCH",
    body: {
      ended_at: input.endedAt ?? new Date().toISOString(),
      reps: input.reps,
      pain_score: input.painScore,
      notes: input.notes ?? null,
    },
  });
}
