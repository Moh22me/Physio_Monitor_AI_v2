import { useMemo, useState } from "react";
import { Area, AreaChart, Bar, CartesianGrid, ComposedChart, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { FileDown, FileText, Filter, Pencil, Plus, Search, Trash2, TrendingUp, Users } from "lucide-react";
import { useI18n } from "../../i18n";
import Panel from "../../components/clinical/Panel";
import StatusPill from "../../components/clinical/StatusPill";
import ConfirmDialog from "../../components/clinical/ConfirmDialog";
import PatientDialog from "../../components/clinical/PatientDialog";
import { EmptyState } from "../../components/clinical/States";
import Button from "../../components/common/Button";
import InfoGrid from "../../components/clinical/InfoGrid";
import ChartCard from "../../components/ui/ChartCard";
import DataTable from "../../components/ui/DataTable";
import type { Column } from "../../components/ui/DataTable";
import { FilterGrid } from "../../components/ui/FilterBar";
import { FormField, SelectInput, TextInput } from "../../components/ui/FormControls";
import { CHART_AXIS, CHART_COLORS, CHART_GRID, CHART_LEGEND, CHART_TOOLTIP } from "../../components/ui/chartTheme";
import { useToast } from "../../context/ToastContext";
import type { ClinicalRecord, Patient } from "../../data/clinical";
import { DISEASE_CLASSES } from "../../data/dataset";
import { shortPatientId } from "../../utils/format";
import { useClinical } from "../../context/ClinicalContext";
import type { PatientDraft } from "../../context/ClinicalContext";
import { generateReport } from "../../utils/pdfReport";
import { dash, formatShortDate, formatTimestamp } from "../../utils/format";

export default function PatientRecordsPage() {
  const { t } = useI18n();
  const { records, patients, patient: activePatient, setPatientId, addPatient, updatePatient, deletePatient, deleteRecords, clearRecords } = useClinical();
  const toast = useToast();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [deletePatientTarget, setDeletePatientTarget] = useState<Patient | null>(null);

  const [patientSel, setPatientSel] = useState("");
  const [sessionSel, setSessionSel] = useState("");
  const [diseaseSel, setDiseaseSel] = useState("");
  const [search, setSearch] = useState("");
  const [checked, setChecked] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  const sessionOptions = useMemo(() => records.filter((record) => !patientSel || record.patientId === patientSel), [records, patientSel]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return records.filter((record) => {
      if (patientSel && record.patientId !== patientSel) return false;
      if (sessionSel && record.sessionId !== sessionSel) return false;
      if (diseaseSel && record.disease !== diseaseSel) return false;
      if (query && !`${record.sessionId} ${record.patientId} ${record.patientName} ${record.disease ?? ""} ${record.notes} ${record.exercise}`.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [records, patientSel, sessionSel, diseaseSel, search]);

  const filtersActive = !!(patientSel || sessionSel || diseaseSel || search);
  const clearFilters = () => {
    setPatientSel("");
    setSessionSel("");
    setDiseaseSel("");
    setSearch("");
  };

  const selected = filtered.find((record) => record.sessionId === selectedId) ?? filtered[0] ?? null;
  const visibleChecked = checked.filter((id) => records.some((record) => record.sessionId === id));
  const allChecked = filtered.length > 0 && filtered.every((record) => visibleChecked.includes(record.sessionId));

  const toggle = (id: string) => setChecked((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]));
  const toggleAll = () => setChecked(allChecked ? [] : filtered.map((record) => record.sessionId));

  const doDelete = () => {
    const count = visibleChecked.length;
    deleteRecords(visibleChecked);
    setChecked([]);
    setConfirmOpen(false);
    setSessionSel("");
    toast.success(t("Records deleted"), t("{count} removed.", { count }));
  };

  const savePatient = async (draft: PatientDraft) => {
    try {
      if (editing) {
        await updatePatient(editing.id, draft);
        toast.success(t("Patient updated"), draft.name);
      } else {
        const created = await addPatient(draft);
        toast.success(t("Patient added"), `${created.name} · ${shortPatientId(created.id)}`);
      }
      setEditing(null);
    } catch (error) {
      toast.error(t("Could not save the patient"), error instanceof Error ? error.message : String(error));
    }
  };

  const removePatient = async () => {
    if (!deletePatientTarget) return;
    const name = deletePatientTarget.name;
    try {
      await deletePatient(deletePatientTarget.id);
      toast.success(t("Patient removed"), t("{name} and their sessions were removed.", { name }));
    } catch (error) {
      toast.error(t("Could not remove the patient"), error instanceof Error ? error.message : String(error));
    }
    setDeletePatientTarget(null);
  };

  const chartPatientId = patientSel || activePatient?.id || patients[0]?.id || "";
  const chartPatient = patients.find((patient) => patient.id === chartPatientId);
  const series = useMemo(
    () =>
      records
        .filter((record) => record.patientId === chartPatientId)
        .slice()
        .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
        .map((record) => ({
          date: formatShortDate(record.timestamp),
          hr: record.hr,
          pain: record.pain,
          angle: record.angle,
          completion: record.reps !== null && record.targetReps ? Math.round((record.reps / record.targetReps) * 100) : null,
        })),
    [records, chartPatientId],
  );
  const has = (key: "hr" | "pain" | "angle" | "completion") => series.some((point) => point[key] !== null);

  const makePdf = async () => {
    if (!selected) return;
    setPdfBusy(true);
    try {
      const name = await generateReport(selected, patients.find((patient) => patient.id === selected.patientId));
      toast.success(t("Report exported"), name);
    } catch (error) {
      toast.error(t("PDF export failed"), error instanceof Error ? error.message : t("Unknown error. Try again."));
    } finally {
      setPdfBusy(false);
    }
  };

  const patientColumns: Column<Patient>[] = [
    { key: "id", header: t("Patient ID"), cell: (row) => <span className="font-semibold text-cyan-bright">{row.id}</span> },
    { key: "name", header: t("Name"), cell: (row) => row.name },
    { key: "age", header: t("Age"), cell: (row) => (row.age === null ? "--" : String(row.age)) },
    { key: "sex", header: t("Sex"), cell: (row) => (row.sex ? t(row.sex) : "--") },
    { key: "condition", header: t("Condition"), cell: (row) => row.condition || "--" },
    { key: "sessions", header: t("Sessions"), cell: (row) => String(records.filter((record) => record.patientId === row.id).length) },
    {
      key: "actions",
      header: "",
      cell: (row) => (
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => { setPatientId(row.id); toast.info(t("Active patient set to {name}", { name: row.name })); }} className="rounded-md px-2 py-1 text-[11.5px] font-medium text-cyan-bright hover:bg-cyan-bright/10">
            {row.id === activePatient?.id ? t("Active") : t("Select")}
          </button>
          <button type="button" aria-label={t("Edit {name}", { name: row.name })} onClick={() => { setEditing(row); setDialogOpen(true); }} className="rounded-md p-1.5 text-muted hover:text-ink">
            <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
          <button type="button" aria-label={t("Delete {name}", { name: row.name })} onClick={() => setDeletePatientTarget(row)} className="rounded-md p-1.5 text-muted hover:text-danger">
            <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ];

  const columns: Column<ClinicalRecord>[] = [
    { key: "check", header: <input type="checkbox" aria-label={t("Select all visible records")} checked={allChecked} onChange={toggleAll} className="accent-cyan-400" />, cell: (row) => <input type="checkbox" aria-label={t("Select {sessionId}", { sessionId: row.sessionId })} checked={visibleChecked.includes(row.sessionId)} onChange={() => toggle(row.sessionId)} className="accent-cyan-400" /> },
    { key: "session", header: t("Session ID"), className: "whitespace-nowrap", cell: (row) => <button type="button" onClick={() => setSelectedId(row.sessionId)} aria-pressed={selected?.sessionId === row.sessionId} className="font-semibold text-cyan-bright underline-offset-2 hover:underline">{row.sessionId}</button> },
    { key: "ts", header: t("Timestamp"), className: "whitespace-nowrap text-muted", cell: (row) => formatTimestamp(row.timestamp) },
    { key: "pname", header: t("Patient Name"), className: "whitespace-nowrap", cell: (row) => row.patientName },
    { key: "hr", header: "HR", cell: (row) => dash(row.hr, 1) },
    { key: "spo2", header: "SpO2", cell: (row) => dash(row.spo2, 1, "%") },
    { key: "bp", header: t("Blood pressure"), className: "whitespace-nowrap", cell: (row) => (row.sys === null || row.dia === null ? "--" : `${Math.round(row.sys)}/${Math.round(row.dia)}`) },
    { key: "temp", header: t("Temp"), cell: (row) => dash(row.temp, 1, "°C") },
    { key: "disease", header: t("Predicted class"), className: "whitespace-nowrap", cell: (row) => (row.disease ? <StatusPill tone="info">{t(row.disease)}</StatusPill> : <span className="text-muted">--</span>) },
    { key: "conf", header: t("Agreement"), cell: (row) => dash(row.confidence, 1, "%") },
    { key: "reps", header: t("Reps"), cell: (row) => (row.reps === null ? "--" : row.targetReps ? `${row.reps}/${row.targetReps}` : row.reps) },
    { key: "pain", header: t("Pain"), cell: (row) => dash(row.pain, 1, "%") },
  ];

  return (
    <div className="space-y-4">
      <Panel
        title={t("Patients")}
        icon={Users}
        action={
          <Button size="sm" onClick={() => { setEditing(null); setDialogOpen(true); }} iconLeft={<Plus aria-hidden="true" className="h-4 w-4" />}>
            {t("Add patient")}
          </Button>
        }
      >
        {patients.length === 0 ? (
          <EmptyState
            title={t("No patients yet")}
            action={<Button size="sm" onClick={() => { setEditing(null); setDialogOpen(true); }} iconLeft={<Plus aria-hidden="true" className="h-4 w-4" />}>{t("Add the first patient")}</Button>}
          >
            {t("Patients you add appear here and in the patient selector of every clinical page.")}
          </EmptyState>
        ) : (
          <DataTable caption={t("Patient list")} columns={patientColumns} rows={patients} rowKey={(row) => row.id} minWidth={720} compact />
        )}
      </Panel>

      <Panel
        title={t("Filters")}
        icon={Filter}
        action={filtersActive ? <button type="button" onClick={clearFilters} className="text-[12px] font-medium text-cyan-bright hover:underline">{t("Clear filters")}</button> : undefined}
      >
        <FilterGrid columns={4}>
          <FormField id="f-patient" label={t("Patient")}>
            <SelectInput id="f-patient" value={patientSel} onChange={(event) => { setPatientSel(event.target.value); setSessionSel(""); }}>
              <option value="">{t("All patients")}</option>
              {patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.name} ({patient.id})</option>)}
            </SelectInput>
          </FormField>
          <FormField id="f-session" label={t("Session")}>
            <SelectInput id="f-session" value={sessionSel} onChange={(event) => { setSessionSel(event.target.value); if (event.target.value) setSelectedId(event.target.value); }}>
              <option value="">{t("All sessions")}</option>
              {sessionOptions.map((record) => <option key={record.sessionId} value={record.sessionId}>{record.sessionId} · {formatShortDate(record.timestamp)}</option>)}
            </SelectInput>
          </FormField>
          <FormField id="f-disease" label={t("Predicted class")}>
            <SelectInput id="f-disease" value={diseaseSel} onChange={(event) => setDiseaseSel(event.target.value)}>
              <option value="">{t("All")}</option>
              {DISEASE_CLASSES.map((disease) => <option key={disease} value={disease}>{t(disease)}</option>)}
            </SelectInput>
          </FormField>
          <FormField id="f-search" label={t("Search")}>
            <div className="relative">
              <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 icon-sm -translate-y-1/2 text-muted/60" />
              <TextInput id="f-search" type="search" className="ps-9" placeholder={t("Name, notes, session")} value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
          </FormField>
        </FilterGrid>
      </Panel>

      <Panel
        title={t("Patient Records")}
        icon={FileText}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] text-muted">{t("{a} of {b}", { a: filtered.length, b: records.length })}</span>
            <Button size="sm" variant="secondary" disabled={visibleChecked.length === 0} onClick={() => setConfirmOpen(true)} iconLeft={<Trash2 aria-hidden="true" className="h-4 w-4" />}>
              {t("Delete selected")}{visibleChecked.length ? ` (${visibleChecked.length})` : ""}
            </Button>
            <Button size="sm" variant="ghost" disabled={records.length === 0} onClick={() => { clearRecords(); setChecked([]); clearFilters(); toast.success(t("Records cleared")); }}>{t("Clear all")}</Button>
          </div>
        }
      >
        {filtered.length === 0 ? (
          <EmptyState title={records.length === 0 ? t("No sessions saved yet") : t("No records match these filters")}>
            {records.length === 0 ? t("Save a snapshot in Live Monitor or a session in AI Vision and it appears here.") : t("Try a different patient, session or search term.")}
          </EmptyState>
        ) : (
          <DataTable
            caption={t("Patient records")}
            columns={columns}
            rows={filtered}
            rowKey={(row) => row.sessionId}
            minWidth={980}
            maxHeight={420}
            compact
            rowClassName={(row) => (selected?.sessionId === row.sessionId ? "bg-cyan-bright/[0.08]" : undefined)}
          />
        )}
      </Panel>

      <div className="grid gap-4 xl:grid-cols-12">
        <Panel title={t("Session Details")} icon={FileText} className="xl:col-span-5">
          {!selected ? (
            <EmptyState title={t("No session selected")}>{t("Choose a record from the table to see its details.")}</EmptyState>
          ) : (
            <div className="space-y-3">
              <InfoGrid
                className="grid grid-cols-2 gap-2.5"
                items={[
                  { label: t("Patient"), value: `${selected.patientName} (${selected.patientId})` },
                  { label: t("Session"), value: selected.sessionId },
                  { label: t("Session date"), value: formatTimestamp(selected.timestamp) },
                  { label: t("Source"), value: selected.source },
                  { label: t("Heart rate"), value: dash(selected.hr, 1, " bpm") },
                  { label: "SpO2", value: dash(selected.spo2, 1, " %") },
                  { label: t("Blood pressure"), value: selected.sys === null || selected.dia === null ? "--" : `${Math.round(selected.sys)}/${Math.round(selected.dia)} mmHg` },
                  { label: t("Temperature"), value: dash(selected.temp, 1, " °C") },
                  { label: t("Predicted class"), value: selected.disease ? t(selected.disease) : "--" },
                  { label: t("Agreement"), value: dash(selected.confidence, 1, "%") },
                  { label: t("Reps"), value: selected.reps === null ? "--" : `${selected.reps}${selected.targetReps ? ` / ${selected.targetReps}` : ""}` },
                  { label: t("Joint angle"), value: dash(selected.angle, 1, "°") },
                  { label: t("Facial pain index"), value: dash(selected.pain, 1, "%") },
                ]}
              />
              <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
                <p className="text-[11px] text-muted">{t("Clinical notes")}</p>
                <p className="mt-0.5 text-[13px] text-ink">{selected.notes || "--"}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={makePdf} loading={pdfBusy} iconLeft={<FileDown aria-hidden="true" className="h-4 w-4" />}>{t("Generate PDF Report")}</Button>
                <Button size="sm" variant="secondary" onClick={() => { setChecked([selected.sessionId]); setConfirmOpen(true); }} iconLeft={<Trash2 aria-hidden="true" className="h-4 w-4" />}>{t("Delete record")}</Button>
              </div>
            </div>
          )}
        </Panel>

        <Panel title={t("Patient Progress{id}", { id: chartPatient ? `: ${chartPatient.name} (${chartPatient.id})` : "" })} icon={TrendingUp} className="xl:col-span-7">
          {series.length === 0 ? (
            <EmptyState title={t("No sessions for this patient yet")}>{t("Saved sessions for the selected patient are charted here.")}</EmptyState>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              <ChartCard title={t("Heart Rate (bpm)")} empty={!has("hr")}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={series} margin={{ top: 6, right: 8, bottom: 0, left: -18 }}>
                    <CartesianGrid stroke={CHART_GRID} vertical={false} />
                    <XAxis dataKey="date" tick={CHART_AXIS} tickLine={false} axisLine={false} />
                    <YAxis tick={CHART_AXIS} tickLine={false} axisLine={false} domain={["dataMin - 5", "dataMax + 5"]} />
                    <Tooltip contentStyle={CHART_TOOLTIP} />
                    <Line type="monotone" dataKey="hr" name={t("HR")} stroke={CHART_COLORS.pink} strokeWidth={2.2} dot={{ r: 3 }} connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>
              <ChartCard title={t("Facial Pain Index (%)")} empty={!has("pain")}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={series} margin={{ top: 6, right: 8, bottom: 0, left: -18 }}>
                    <defs><linearGradient id="painFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#A855F7" stopOpacity={0.5} /><stop offset="1" stopColor="#A855F7" stopOpacity={0} /></linearGradient></defs>
                    <CartesianGrid stroke={CHART_GRID} vertical={false} />
                    <XAxis dataKey="date" tick={CHART_AXIS} tickLine={false} axisLine={false} />
                    <YAxis tick={CHART_AXIS} tickLine={false} axisLine={false} domain={[0, 100]} />
                    <Tooltip contentStyle={CHART_TOOLTIP} />
                    <Area type="monotone" dataKey="pain" name={t("Pain")} stroke={CHART_COLORS.purple} strokeWidth={2.2} fill="url(#painFill)" connectNulls />
                  </AreaChart>
                </ResponsiveContainer>
              </ChartCard>
              <ChartCard title={t("Joint Angle (degrees)")} empty={!has("angle")}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={series} margin={{ top: 6, right: 8, bottom: 0, left: -18 }}>
                    <CartesianGrid stroke={CHART_GRID} vertical={false} />
                    <XAxis dataKey="date" tick={CHART_AXIS} tickLine={false} axisLine={false} />
                    <YAxis tick={CHART_AXIS} tickLine={false} axisLine={false} domain={["dataMin - 10", "dataMax + 10"]} />
                    <Tooltip contentStyle={CHART_TOOLTIP} />
                    <Line type="monotone" dataKey="angle" name={t("Angle")} stroke={CHART_COLORS.cyan} strokeWidth={2.2} dot={{ r: 3 }} connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>
              <ChartCard title={t("Progress Over Time (reps, % of target)")} empty={!has("completion")}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={series} margin={{ top: 6, right: 8, bottom: 0, left: -18 }}>
                    <CartesianGrid stroke={CHART_GRID} vertical={false} />
                    <XAxis dataKey="date" tick={CHART_AXIS} tickLine={false} axisLine={false} />
                    <YAxis tick={CHART_AXIS} tickLine={false} axisLine={false} domain={[0, 100]} />
                    <Tooltip contentStyle={CHART_TOOLTIP} />
                    <Legend wrapperStyle={CHART_LEGEND} />
                    <Bar dataKey="completion" name={t("Completion %")} fill={CHART_COLORS.electric} fillOpacity={0.55} radius={[4, 4, 0, 0]} />
                    <Line type="monotone" dataKey="completion" name={t("Trend")} stroke={CHART_COLORS.teal} strokeWidth={2} dot={false} legendType="none" connectNulls />
                  </ComposedChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>
          )}
        </Panel>
      </div>

      <PatientDialog open={dialogOpen} patient={editing} onClose={() => { setDialogOpen(false); setEditing(null); }} onSave={savePatient} />

      <ConfirmDialog
        open={confirmOpen}
        title={t("Delete records?")}
        message={visibleChecked.length === 1 ? t("This removes 1 record permanently.") : t("This removes {length} records permanently.", { length: visibleChecked.length })}
        confirmLabel={t("Delete")}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={doDelete}
      />

      <ConfirmDialog
        open={!!deletePatientTarget}
        title={t("Delete this patient?")}
        message={deletePatientTarget ? t("{name} and every session saved for them will be removed.", { name: deletePatientTarget.name }) : ""}
        confirmLabel={t("Delete")}
        onCancel={() => setDeletePatientTarget(null)}
        onConfirm={removePatient}
      />
    </div>
  );
}
