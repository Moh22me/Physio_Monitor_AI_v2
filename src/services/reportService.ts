/**
 * Report domain.
 *
 * API mode: POST /sessions/{id}/report returns the frozen JSON snapshot, and
 * the PDF is rendered from it in the browser with jsPDF.
 * Local mode: the session record is rendered directly.
 */
import type { ClinicalRecord, Patient } from "../data/clinical";
import { API_MODE, apiRequest } from "./api";
import { generateReport } from "../utils/pdfReport";
import { renderSummaryPdf } from "../utils/summaryPdf";
import type { ApiReport } from "./types";

export { generateReport };

const save = (url: string, filename: string) => {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
};

/** Generates (or reuses) the server-side report for a session and downloads the PDF. */
export async function downloadSessionReport(sessionId: string, patientName: string, filename: string): Promise<void> {
  if (!API_MODE) throw new Error("Reports need the clinical server.");
  const report = await apiRequest<ApiReport>(`/sessions/${sessionId}/report`, { method: "POST" });
  const url = await renderSummaryPdf(report.summary as ReportSummary, patientName);
  save(url, filename);
}

/** Local-mode PDF from a session record. */
export async function downloadLocalReport(record: ClinicalRecord, patient: Patient | undefined, filename: string): Promise<void> {
  save(await generateReport(record, patient), filename);
}

/** The report snapshot as the API freezes it (docs/api-contract.md §4). */
export interface ReportSummary {
  report_version?: number;
  patient?: { id: string; full_name: string };
  period?: { start: string; end: string; basis?: string };
  session?: { exercise?: string | null; reps?: number | null; pain_score?: number | null; notes?: string | null };
  readings?: {
    count?: number;
    measurement_coverage?: Record<string, number>;
    summary_stats?: Record<string, { count: number; min: number; max: number; mean: number }>;
    series?: { recorded_at: string; heart_rate: number | null; spo2: number | null; systolic_bp: number | null; diastolic_bp: number | null; temperature_c: number | null; source?: string }[];
  };
  triage_summary?: { flag_counts?: Record<string, number>; basis?: string };
  data_integrity?: { not_measured?: string[]; notes?: string[]; synthetic_data_present?: boolean };
  clinician_notes?: string | null;
  model_output_included?: boolean;
  disclaimer?: string;
}
