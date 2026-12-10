/**
 * Renders the server's report snapshot (docs/api-contract.md §4) as a clinical
 * PDF in the browser. Every measured value is listed; anything the hardware did
 * not measure is printed as "not measured" rather than left blank.
 */
import type { ReportSummary } from "../services/reportService";

const INK = [13, 31, 56] as const;
const MUTED = [90, 108, 130] as const;
const ACCENT = [13, 143, 131] as const;
const RULE = [222, 230, 240] as const;

const fmt = (v: number | null | undefined, digits = 1, suffix = "") =>
  v === null || v === undefined || Number.isNaN(v) ? "not measured" : `${v.toFixed(digits)}${suffix}`;

const when = (iso?: string) => {
  if (!iso) return "-";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

export async function renderSummaryPdf(summary: ReportSummary, patientName: string): Promise<string> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 42;
  let page = 1;

  const header = () => {
    doc.setFillColor(...INK);
    doc.rect(0, 0, W, 84, "F");
    doc.setFillColor(...ACCENT);
    doc.rect(0, 84, W, 3, "F");
    doc.setTextColor(238, 244, 251);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.text("Physio Monitor AI", M, 38);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(160, 190, 205);
    doc.text("Clinical session report - measured values and threshold flags", M, 55);
    doc.setTextColor(238, 244, 251);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(patientName || summary.patient?.full_name || "Patient", W - M, 38, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(160, 190, 205);
    doc.text(`Generated ${when(new Date().toISOString())}`, W - M, 55, { align: "right" });
    doc.setTextColor(...INK);
  };

  const footer = () => {
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.7);
    doc.line(M, H - 52, W - M, H - 52);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.6);
    doc.setTextColor(...MUTED);
    const note = "Not a medical diagnosis. Values are reported as measured; anything the hardware cannot measure is marked as such.";
    doc.text(doc.splitTextToSize(note, W - M * 2 - 40)[0], M, H - 38);
    doc.text(`Page ${page}`, W - M, H - 38, { align: "right" });
  };

  const sectionTitle = (text: string, y: number) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...ACCENT);
    doc.text(text.toUpperCase(), M, y);
    doc.setDrawColor(...RULE);
    doc.line(M, y + 6, W - M, y + 6);
    doc.setTextColor(...INK);
    return y + 22;
  };

  header();
  let y = 118;

  /* Patient and period */
  const period = summary.period;
  const rows: [string, string][] = [
    ["Patient", patientName || summary.patient?.full_name || "-"],
    ["Patient ID", summary.patient?.id ?? "-"],
    ["Period", period ? `${when(period.start)} - ${when(period.end)}` : "-"],
    ["Report version", String(summary.report_version ?? 1)],
  ];
  doc.setFontSize(9.5);
  rows.forEach(([label, value]) => {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MUTED);
    doc.text(label, M, y);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...INK);
    doc.text(value, M + 110, y);
    y += 15;
  });

  /* Session */
  y += 6;
  y = sectionTitle("Rehabilitation session", y);
  const s = summary.session;
  doc.setFontSize(9.5);
  [
    ["Exercise", s?.exercise ?? "not recorded"],
    ["Repetitions", s?.reps === null || s?.reps === undefined ? "not recorded" : String(s.reps)],
    ["Pain score", s?.pain_score === null || s?.pain_score === undefined ? "not recorded" : `${s.pain_score}/10`],
    ["Notes", s?.notes || "-"],
  ].forEach(([label, value]) => {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MUTED);
    doc.text(label as string, M, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...INK);
    const lines = doc.splitTextToSize(String(value), W - M * 2 - 110);
    doc.text(lines.slice(0, 3), M + 110, y);
    y += 13 * Math.min(3, lines.length) + 2;
  });

  /* Vitals summary */
  y += 4;
  y = sectionTitle("Vitals summary", y);
  const stats = summary.readings?.summary_stats ?? {};
  const coverage = summary.readings?.measurement_coverage ?? {};
  const order: [string, string, string][] = [
    ["heart_rate", "Heart rate", " bpm"],
    ["spo2", "SpO2", " %"],
    ["blood_pressure", "Blood pressure", ""],
    ["temperature", "Temperature", " C"],
  ];
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...MUTED);
  ["Measure", "Readings", "Min", "Max", "Mean", "Coverage"].forEach((h, i) => {
    doc.text(h, M + [0, 150, 240, 310, 380, 450][i], y);
  });
  y += 13;
  doc.setFont("helvetica", "normal");
  order.forEach(([key, label, unit]) => {
    const stat = stats[key];
    const cov = coverage[key];
    doc.setTextColor(...INK);
    doc.text(label, M, y);
    doc.setTextColor(...MUTED);
    doc.text(stat ? String(stat.count) : "not measured", M + 150, y);
    doc.text(stat ? fmt(stat.min, 1, unit) : "-", M + 240, y);
    doc.text(stat ? fmt(stat.max, 1, unit) : "-", M + 310, y);
    doc.text(stat ? fmt(stat.mean, 1, unit) : "-", M + 380, y);
    doc.text(cov === undefined ? "-" : `${Math.round(cov * 100)}%`, M + 450, y);
    y += 14;
  });

  /* Triage flags */
  const flags = summary.triage_summary?.flag_counts ?? {};
  y += 6;
  y = sectionTitle("Threshold flags", y);
  doc.setFontSize(9.5);
  doc.setTextColor(...INK);
  const flagEntries = Object.entries(flags);
  if (flagEntries.length === 0) {
    doc.text("No threshold flags were raised in this period.", M, y);
    y += 16;
  } else {
    flagEntries.forEach(([code, count]) => {
      doc.text(`${code.replace(/_/g, " ")}: ${count}`, M, y);
      y += 14;
    });
  }
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  const basis = doc.splitTextToSize(summary.triage_summary?.basis ?? "Threshold rules applied to the measured values. Not a diagnosis.", W - M * 2);
  doc.text(basis, M, y);
  y += basis.length * 10 + 8;

  /* Readings table */
  const series = summary.readings?.series ?? [];
  if (series.length > 0) {
    y = sectionTitle("Readings", y);
    const cols = [0, 120, 190, 250, 330, 410];
    doc.setFontSize(8.6);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...MUTED);
    ["Recorded at", "HR", "SpO2", "Blood pressure", "Temp", "Source"].forEach((h, i) => doc.text(h, M + cols[i], y));
    y += 12;
    doc.setFont("helvetica", "normal");
    series.forEach((r) => {
      if (y > H - 90) {
        footer();
        doc.addPage();
        page += 1;
        header();
        y = 118;
        doc.setFontSize(8.6);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(...MUTED);
        ["Recorded at", "HR", "SpO2", "Blood pressure", "Temp", "Source"].forEach((h, i) => doc.text(h, M + cols[i], y));
        y += 12;
        doc.setFont("helvetica", "normal");
      }
      doc.setTextColor(...INK);
      doc.text(when(r.recorded_at), M + cols[0], y);
      doc.text(fmt(r.heart_rate, 1), M + cols[1], y);
      doc.text(fmt(r.spo2, 1), M + cols[2], y);
      doc.text(r.systolic_bp !== null && r.diastolic_bp !== null ? `${r.systolic_bp}/${r.diastolic_bp}` : "not measured", M + cols[3], y);
      doc.text(fmt(r.temperature_c, 1), M + cols[4], y);
      doc.text(r.source ?? "device", M + cols[5], y);
      y += 12;
    });
  }

  /* Integrity + disclaimer */
  if (y > H - 150) {
    footer();
    doc.addPage();
    page += 1;
    header();
    y = 118;
  }
  y += 8;
  y = sectionTitle("Data integrity", y);
  doc.setFontSize(8.6);
  doc.setTextColor(...MUTED);
  const integrity = [
    `Not measured in this period: ${(summary.data_integrity?.not_measured ?? []).join(", ") || "none"}.`,
    `Synthetic data present: ${summary.data_integrity?.synthetic_data_present ? "yes" : "no"}.`,
    `Model output included: ${summary.model_output_included ? "yes" : "no"}.`,
    ...(summary.data_integrity?.notes ?? []),
    summary.disclaimer ?? "This report lists measured values and threshold flags only. It is not a medical diagnosis.",
  ];
  integrity.forEach((line) => {
    const lines = doc.splitTextToSize(line, W - M * 2);
    doc.text(lines, M, y);
    y += lines.length * 10 + 4;
  });

  footer();
  return doc.output("bloburl").toString();
}
