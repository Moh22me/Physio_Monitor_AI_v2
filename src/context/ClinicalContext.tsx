import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { AppNotification, ClinicalRecord, Patient } from "../data/clinical";
import { API_MODE, ApiUnavailableError } from "../services/api";
import {
  archivePatient as archivePatientApi,
  createPatient as createPatientApi,
  listPatients,
  readLocalPatients,
  readLocalRecords,
  updatePatient as updatePatientApi,
  withRecord,
  writeLocalPatients,
  writeLocalRecords,
} from "../services/patientService";
import type { PatientDraft } from "../services/patientService";
import { createManualReading, listReadings, readingToRecord } from "../services/readingService";
import { closeSession, listSessions, sessionToRecord, startSession } from "../services/sessionService";

export type MonitorStatus = "idle" | "live" | "waiting" | "paused";
export type { PatientDraft };

/** What the server is doing, so pages can say it out loud instead of guessing. */
export type DataState = "loading" | "ready" | "waking" | "error";

interface ClinicalContextValue {
  patients: Patient[];
  patient: Patient | null;
  patientId: string | null;
  setPatientId: (id: string | null) => void;
  addPatient: (draft: PatientDraft) => Promise<Patient>;
  updatePatient: (id: string, draft: PatientDraft) => Promise<void>;
  deletePatient: (id: string) => Promise<void>;
  records: ClinicalRecord[];
  addRecord: (record: ClinicalRecord) => Promise<void>;
  deleteRecords: (ids: string[]) => void;
  clearRecords: () => void;
  monitorStatus: MonitorStatus;
  setMonitorStatus: (status: MonitorStatus) => void;
  notifications: AppNotification[];
  unreadCount: number;
  markAllRead: () => void;
  pushNotification: (n: Omit<AppNotification, "id">) => void;
  /** Load state of the patient and record lists. */
  dataState: DataState;
  dataError: string;
  refresh: () => Promise<void>;
  /** True when the app is talking to the clinical server. */
  server: boolean;
  /** Rows from the server cannot be deleted through the API in v1. */
  canDeleteRecords: boolean;
}

const ClinicalContext = createContext<ClinicalContextValue | null>(null);

export function ClinicalProvider({ children }: { children: ReactNode }) {
  const [patients, setPatients] = useState<Patient[]>(() => (API_MODE ? [] : readLocalPatients()));
  const [records, setRecords] = useState<ClinicalRecord[]>(() => (API_MODE ? [] : readLocalRecords()));
  const [patientId, setPatientId] = useState<string | null>(null);
  const [monitorStatus, setMonitorStatus] = useState<MonitorStatus>("idle");
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [dataState, setDataState] = useState<DataState>(API_MODE ? "loading" : "ready");
  const [dataError, setDataError] = useState("");
  const retryTimer = useRef(0);

  useEffect(() => {
    if (!API_MODE) writeLocalPatients(patients);
  }, [patients]);

  useEffect(() => {
    if (!API_MODE) writeLocalRecords(records);
  }, [records]);

  const patient = patients.find((p) => p.id === patientId) ?? patients[0] ?? null;

  /** Pulls patients, then their readings and sessions, and flattens both into records. */
  const refresh = useCallback(async () => {
    if (!API_MODE) return;
    setDataState("loading");
    setDataError("");
    try {
      const list = await listPatients();
      setPatients(list);
      const perPatient = await Promise.all(
        list.map(async (p) => {
          const [readings, sessions] = await Promise.all([listReadings(p.id, 100), listSessions(p.id, 100)]);
          return [...readings.map((r) => readingToRecord(r, p.name)), ...sessions.map((s) => sessionToRecord(s, p.name))];
        }),
      );
      const flat = perPatient.flat().sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
      setRecords(flat);
      setDataState("ready");
    } catch (error) {
      if (error instanceof ApiUnavailableError) {
        setDataState("waking");
        setDataError(error.message);
        window.clearTimeout(retryTimer.current);
        retryTimer.current = window.setTimeout(() => void refresh(), 12000);
        return;
      }
      setDataState("error");
      setDataError(error instanceof Error ? error.message : String(error));
    }
  }, []);

  useEffect(() => {
    if (API_MODE) void refresh();
    return () => window.clearTimeout(retryTimer.current);
  }, [refresh]);

  const addPatient = useCallback(async (draft: PatientDraft) => {
    const created = await createPatientApi(draft);
    setPatients((current) => [...current.filter((p) => p.id !== created.id), created]);
    setPatientId(created.id);
    return created;
  }, []);

  const updatePatient = useCallback(async (id: string, draft: PatientDraft) => {
    await updatePatientApi(id, draft);
    setPatients((current) => current.map((p) => (p.id === id ? { ...p, name: draft.name.trim(), age: draft.age, sex: draft.sex, condition: draft.condition.trim() } : p)));
    setRecords((current) => current.map((r) => (r.patientId === id ? { ...r, patientName: draft.name.trim() } : r)));
  }, []);

  const deletePatient = useCallback(async (id: string) => {
    await archivePatientApi(id);
    setPatients((current) => current.filter((p) => p.id !== id));
    setRecords((current) => current.filter((r) => r.patientId !== id));
    setPatientId((current) => (current === id ? null : current));
  }, []);

  const addRecord = useCallback(async (record: ClinicalRecord) => {
    if (!API_MODE) {
      setRecords((current) => withRecord(current, record));
      return;
    }
    if (record.origin === "rehab") {
      const session = await startSession({ patientId: record.patientId, exercise: record.exercise, startedAt: record.timestamp });
      const closed = await closeSession(session.id, { reps: record.reps, painScore: record.pain, notes: record.notes });
      setRecords((current) => [sessionToRecord(closed, record.patientName), ...current]);
      return;
    }
    const reading = await createManualReading(record.patientId, {
      hr: record.hr,
      spo2: record.spo2,
      sys: record.sys,
      dia: record.dia,
      temp: record.temp,
      recordedAt: record.timestamp,
    });
    setRecords((current) => [readingToRecord(reading, record.patientName), ...current]);
  }, []);

  const deleteRecords = useCallback((ids: string[]) => {
    if (API_MODE) return;
    setRecords((current) => current.filter((r) => !ids.includes(r.sessionId)));
  }, []);

  const clearRecords = useCallback(() => {
    if (API_MODE) return;
    setRecords([]);
  }, []);

  const markAllRead = useCallback(() => setUnreadCount(0), []);

  const pushNotification = useCallback((n: Omit<AppNotification, "id">) => {
    setNotifications((current) => [{ ...n, id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }, ...current].slice(0, 12));
    setUnreadCount((count) => count + 1);
  }, []);

  const value = useMemo<ClinicalContextValue>(
    () => ({
      patients,
      patient,
      patientId: patient?.id ?? null,
      setPatientId,
      addPatient,
      updatePatient,
      deletePatient,
      records,
      addRecord,
      deleteRecords,
      clearRecords,
      monitorStatus,
      setMonitorStatus,
      notifications,
      unreadCount,
      markAllRead,
      pushNotification,
      dataState,
      dataError,
      refresh,
      server: API_MODE,
      canDeleteRecords: !API_MODE,
    }),
    [
      patients,
      patient,
      addPatient,
      updatePatient,
      deletePatient,
      records,
      addRecord,
      deleteRecords,
      clearRecords,
      monitorStatus,
      notifications,
      unreadCount,
      markAllRead,
      pushNotification,
      dataState,
      dataError,
      refresh,
    ],
  );

  return <ClinicalContext.Provider value={value}>{children}</ClinicalContext.Provider>;
}

export function useClinical(): ClinicalContextValue {
  const ctx = useContext(ClinicalContext);
  if (!ctx) throw new Error("useClinical must be used inside ClinicalProvider");
  return ctx;
}
