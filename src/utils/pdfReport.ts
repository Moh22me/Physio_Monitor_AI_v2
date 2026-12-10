import type { ClinicalRecord, Patient } from "../data/clinical";
import { dash, formatTimestamp } from "./format";

/**
 * Builds the session PDF in the browser with jsPDF.
 * Nothing leaves the device: the document is generated and downloaded locally.
 */
export async function generateReport(record: ClinicalRecord, patient: Patient | undefined): Promise<string> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 44;
  let y = 0;

  const footer = (page: number) => {
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text("Physio Monitor AI · Session report", M, H - 26);
    doc.text(`Page ${page}`, W - M, H - 26, { align: "right" });
  };

  doc.setFillColor(5, 13, 28);
  doc.rect(0, 0, W, 86, "F");
  doc.setTextColor(244, 248, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("Physio Monitor AI", M, 40);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(0, 217, 255);
  doc.text("Clinical Platform | Session Report", M, 60);
  y = 108;

  const section = (title: string) => {
    if (y > H - 130) {
      footer(doc.getNumberOfPages());
      doc.addPage();
      y = M;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(8, 26, 53);
    doc.text(title, M, y);
    doc.setDrawColor(0, 170, 210);
    doc.setLineWidth(1);
    doc.line(M, y + 5, W - M, y + 5);
    y += 24;
  };

  const rows = (items: Array<[string, string]>) => {
    doc.setFontSize(10);
    items.forEach(([key, value]) => {
      if (y > H - 60) {
        footer(doc.getNumberOfPages());
        doc.addPage();
        y = M;
      }
      doc.setFont("helvetica", "bold");
      doc.setTextColor(70);
      doc.text(key, M, y);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(20);
      const lines = doc.splitTextToSize(value, W - M * 2 - 150) as string[];
      doc.text(lines, M + 150, y);
      y += Math.max(1, lines.length) * 14 + 2;
    });
    y += 8;
  };

  section("Patient Details");
  rows([
    ["Patient ID", record.patientId],
    ["Patient name", record.patientName],
    ["Age / Sex", patient ? `${patient.age ?? "--"} / ${patient.sex ?? "--"}` : "--"],
    ["Condition", patient?.condition || "--"],
  ]);

  section("Session Information");
  rows([
    ["Session ID", record.sessionId],
    ["Date and time", formatTimestamp(record.timestamp)],
    ["Session type", record.origin === "monitor" ? "Live monitor snapshot" : "Rehabilitation session"],
    ["Source", record.source],
  ]);

  section("Clinical Measurements");
  rows([
    ["Heart rate", dash(record.hr, 1, " bpm")],
    ["SpO2", dash(record.spo2, 1, " %")],
    ["Blood pressure", record.sys === null || record.dia === null ? "--" : `${Math.round(record.sys)} / ${Math.round(record.dia)} mmHg`],
    ["Body temperature", dash(record.temp, 1, " C")],
  ]);

  section("Prediction");
  rows([
    ["Predicted class", record.disease ?? "--"],
    ["Neighbour agreement", dash(record.confidence, 1, " %")],
    ["Method", "Nearest-neighbour match against the clinical dataset"],
  ]);

  section("Rehabilitation Metrics");
  rows([
    ["Repetitions", record.reps === null ? "--" : `${record.reps}${record.targetReps ? ` of ${record.targetReps}` : ""}`],
    ["Active joint angle", dash(record.angle, 1, " deg")],
    ["Facial pain index", dash(record.pain, 1, " %")],
  ]);

  section("Clinical Notes");
  rows([["Notes", record.notes || "No notes."]]);

  footer(doc.getNumberOfPages());
  const name = `physio-session-${record.sessionId}.pdf`;
  doc.save(name);
  return name;
}
