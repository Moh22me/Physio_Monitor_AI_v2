import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Brain, ChevronLeft, ChevronRight, Droplets, Gauge, HeartPulse, Info, Pause, Play, PlugZap, Save, ShieldAlert, Table2, Thermometer, Unplug, Usb, UserRound, Wifi,
} from "lucide-react";
import { useI18n } from "../../i18n";
import Panel from "../../components/clinical/Panel";
import MetricCard from "../../components/clinical/MetricCard";
import StatusPill from "../../components/clinical/StatusPill";
import EcgDisplay from "../../components/clinical/EcgDisplay";
import StatusBanner from "../../components/clinical/StatusBanner";
import Ring from "../../components/ui/Ring";
import Segmented from "../../components/ui/Segmented";
import Heart3D from "../../components/medical/Heart3D";
import { EmptyState, LoadingBlock } from "../../components/clinical/States";
import { FormField, SelectInput, TextArea } from "../../components/ui/FormControls";
import Button from "../../components/common/Button";
import ServerWakeNotice from "../../components/common/ServerWakeNotice";
import { useToast } from "../../context/ToastContext";
import { useClinical } from "../../context/ClinicalContext";
import { assessVitals, overallSeverity } from "../../data/dataset";
import type { Dataset, VitalsInput } from "../../data/dataset";
import { getDataset } from "../../services/datasetService";
import { latestReading } from "../../services/readingService";
import { predictReading } from "../../services/analysisService";
import type { Analysis } from "../../services/analysisService";
import { openVitalStream, parseSerialLine, SERIAL_BAUD_RATES } from "../../services/vitalsService";
import type { SerialHandle } from "../../services/vitalsService";
import { API_MODE, ApiUnavailableError } from "../../services/api";
import type { ApiReading } from "../../services/types";
import { shortPatientId } from "../../utils/format";
import { cn } from "../../utils/cn";

type Source = "patient" | "device" | "dataset";
type SerialState = "idle" | "requesting" | "connected" | "unsupported" | "error";

const PLAY_INTERVAL_MS = 1800;
const HISTORY_POINTS = 18;
const POLL_MS = 5000;

/** One vitals sample, whichever source produced it. `null` means not measured. */
interface LiveReading {
  hr: number | null;
  spo2: number | null;
  sys: number | null;
  dia: number | null;
  temp: number | null;
  fall?: boolean | null;
  at?: string;
  id?: string;
  sourceLabel?: string;
}

const toVitals = (reading: LiveReading): VitalsInput => ({
  hr: reading.hr ?? Number.NaN,
  spo2: reading.spo2 ?? Number.NaN,
  sys: reading.sys ?? Number.NaN,
  dia: reading.dia ?? Number.NaN,
  temp: reading.temp ?? Number.NaN,
});

const fromApiReading = (reading: ApiReading): LiveReading => ({
  hr: reading.heart_rate,
  spo2: reading.spo2,
  sys: reading.systolic_bp,
  dia: reading.diastolic_bp,
  temp: reading.temperature_c,
  fall: reading.fall_detected,
  at: reading.recorded_at,
  id: reading.id,
  sourceLabel: reading.source,
});

export default function LiveMonitorPage() {
  const { t } = useI18n();
  const { patient, addRecord, setMonitorStatus, pushNotification, server, dataState, refresh } = useClinical();
  const toast = useToast();

  const [source, setSource] = useState<Source>(server && patient ? "patient" : "dataset");
  const [baud, setBaud] = useState(115200);
  const [serialState, setSerialState] = useState<SerialState>("idle");
  const [serialError, setSerialError] = useState("");
  const [deviceReading, setDeviceReading] = useState<LiveReading | null>(null);
  const [lastLine, setLastLine] = useState("");
  const [deviceHistory, setDeviceHistory] = useState<number[]>([]);

  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [datasetError, setDatasetError] = useState("");
  const [recordNumber, setRecordNumber] = useState(1);
  const [recordText, setRecordText] = useState("1");
  const [playing, setPlaying] = useState(false);

  const [serverReading, setServerReading] = useState<LiveReading | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [pollError, setPollError] = useState("");
  const [polling, setPolling] = useState(false);

  const [ecgOn, setEcgOn] = useState(true);
  const [paused, setPaused] = useState(false);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const streamRef = useRef<SerialHandle | null>(null);

  /* ---------------- dataset ---------------- */
  const ensureDataset = useCallback(async () => {
    if (dataset) return dataset;
    try {
      const loaded = await getDataset();
      setDataset(loaded);
      setDatasetError("");
      setRecordNumber(loaded.minNumber);
      setRecordText(String(loaded.minNumber));
      return loaded;
    } catch (error) {
      setDatasetError(error instanceof Error ? error.message : String(error));
      return null;
    }
  }, [dataset]);

  useEffect(() => {
    if (source === "dataset") void ensureDataset();
  }, [source, ensureDataset]);

  const datasetIndex = dataset ? dataset.indexOfNumber(recordNumber) : -1;
  const datasetRecord = dataset && datasetIndex >= 0 ? dataset.record(datasetIndex) : null;

  useEffect(() => {
    if (!playing || !dataset) return;
    const id = window.setInterval(() => {
      setRecordNumber((current) => {
        const next = current + 1 > dataset.maxNumber ? dataset.minNumber : current + 1;
        setRecordText(String(next));
        return next;
      });
    }, PLAY_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [playing, dataset]);

  /* ---------------- server polling ---------------- */
  const pullLatest = useCallback(async () => {
    if (!patient || !API_MODE) return;
    setPolling(true);
    try {
      const reading = await latestReading(patient.id);
      setPollError("");
      if (!reading) {
        setServerReading(null);
        setAnalysis(null);
        return;
      }
      setServerReading(fromApiReading(reading));
      const result = await predictReading(reading.id).catch(() => null);
      setAnalysis(result);
    } catch (error) {
      if (error instanceof ApiUnavailableError) setPollError(t("The clinical server is not answering. Retrying."));
      else setPollError(error instanceof Error ? error.message : String(error));
    } finally {
      setPolling(false);
    }
  }, [patient, t]);

  useEffect(() => {
    if (source !== "patient" || !patient) return;
    void pullLatest();
    const id = window.setInterval(() => void pullLatest(), POLL_MS);
    return () => window.clearInterval(id);
  }, [source, patient, pullLatest]);

  /* ---------------- reading ---------------- */
  const reading: LiveReading | null =
    source === "device" ? deviceReading : source === "dataset" ? (datasetRecord ? { ...datasetRecord, sourceLabel: "dataset" } : null) : serverReading;

  const history = useMemo(() => {
    if (source === "dataset" && dataset && datasetIndex >= 0) {
      const values: number[] = [];
      for (let i = Math.max(0, datasetIndex - HISTORY_POINTS + 1); i <= datasetIndex; i += 1) values.push(dataset.hr[i]);
      return values;
    }
    return deviceHistory;
  }, [source, dataset, datasetIndex, deviceHistory]);

  const localFindings = useMemo(
    () => (source !== "patient" && reading && reading.hr !== null ? assessVitals(toVitals(reading)) : []),
    [reading, source],
  );
  const severity =
    source === "patient"
      ? analysis?.severity ?? (analysis?.flags.some((f) => f.severity === "critical") ? "critical" : analysis?.flags.length ? "warning" : undefined)
      : localFindings.length
        ? overallSeverity(localFindings)
        : undefined;

  const hasSignal = !!reading && (reading.hr !== null || reading.spo2 !== null);
  const status = !hasSignal ? "idle" : paused ? "paused" : "live";

  useEffect(() => {
    setMonitorStatus(status);
    return () => setMonitorStatus("idle");
  }, [status, setMonitorStatus]);

  /* ---------------- serial port ---------------- */
  const stopReading = useCallback(async () => {
    const handle = streamRef.current;
    streamRef.current = null;
    await handle?.close();
  }, []);

  const handleLine = useCallback((line: string) => {
    const parsed = parseSerialLine(line);
    if (!parsed) return;
    setLastLine(line.trim());
    setDeviceReading((current) => {
      const merged: LiveReading = {
        hr: parsed.hr ?? current?.hr ?? null,
        spo2: parsed.spo2 ?? current?.spo2 ?? null,
        sys: parsed.sys ?? current?.sys ?? null,
        dia: parsed.dia ?? current?.dia ?? null,
        temp: parsed.temp ?? current?.temp ?? null,
        fall: parsed.fall ?? current?.fall ?? null,
        sourceLabel: "serial",
      };
      const complete = [merged.hr, merged.spo2, merged.sys, merged.dia, merged.temp].every((v) => v !== null && Number.isFinite(v));
      if (!complete) return current;
      if (merged.hr !== null) setDeviceHistory((values) => [...values, merged.hr as number].slice(-HISTORY_POINTS));
      return merged;
    });
  }, []);

  const connect = async () => {
    if (typeof navigator === "undefined" || !navigator.serial) {
      setSerialState("unsupported");
      return;
    }
    setSerialState("requesting");
    setSerialError("");
    try {
      const handle = await openVitalStream({ baudRate: baud, onLine: handleLine });
      streamRef.current = handle;
      setSerialState("connected");
      void handle.done.then(() => {
        if (streamRef.current === handle) {
          streamRef.current = null;
          setSerialState("idle");
        }
      });
    } catch (error) {
      setSerialState(error instanceof DOMException && error.name === "NotFoundError" ? "idle" : "error");
      setSerialError(error instanceof Error ? `${error.name}: ${error.message}` : String(error));
    }
  };

  const disconnect = async () => {
    await stopReading();
    setSerialState("idle");
    setDeviceReading(null);
    setDeviceHistory([]);
    setLastLine("");
    toast.info(t("Device disconnected"));
  };

  useEffect(() => {
    return () => {
      void stopReading();
    };
  }, [stopReading]);

  /* ---------------- record actions ---------------- */
  const stepRecord = (delta: number) => {
    if (!dataset) return;
    const next = Math.min(dataset.maxNumber, Math.max(dataset.minNumber, recordNumber + delta));
    setRecordNumber(next);
    setRecordText(String(next));
  };

  const applyRecordText = (text: string) => {
    setRecordText(text);
    const value = Number(text);
    if (dataset && Number.isFinite(value)) {
      const index = dataset.indexOfNumber(Math.trunc(value));
      if (index >= 0) setRecordNumber(Math.trunc(value));
    }
  };

  const saveSnapshot = async () => {
    if (!reading || !hasSignal) {
      toast.warning(t("Nothing to save"), t("Wait for a reading before saving a snapshot."));
      return;
    }
    if (!patient) {
      toast.warning(t("No patient selected"), t("Add a patient in Patient Records, then save the snapshot."));
      return;
    }
    setSaving(true);
    const id = `LM-${String(Date.now()).slice(-6)}`;
    try {
      await addRecord({
        sessionId: id,
        timestamp: reading.at ?? new Date().toISOString(),
        patientId: patient.id,
        patientName: patient.name,
        hr: reading.hr,
        spo2: reading.spo2,
        sys: reading.sys,
        dia: reading.dia,
        temp: reading.temp,
        disease: null,
        confidence: null,
        reps: null,
        targetReps: null,
        pain: null,
        angle: null,
        exercise:
          source === "device"
            ? t("Sensor device reading")
            : source === "dataset"
              ? t("Dataset record {n}", { n: recordNumber })
              : t("Clinical reading"),
        notes: notes.trim(),
        origin: "monitor",
        source: source === "device" ? t("USB sensor") : source === "dataset" ? t("Dataset record {n}", { n: recordNumber }) : t("Manual entry"),
      });
      setNotes("");
      toast.success(t("Snapshot {id} saved", { id }), t("It is now in Patient Records for {patient}.", { patient: patient.name }));
      pushNotification({
        title: t("Snapshot {id} saved", { id }),
        detail: t("{patient}: heart rate {hr} bpm.", { patient: patient.name, hr: (reading.hr ?? 0).toFixed(0) }),
        tone: severity === "critical" ? "critical" : severity === "warning" ? "warning" : "normal",
      });
      if (server) void refresh();
    } catch (error) {
      if (error instanceof ApiUnavailableError) {
        toast.warning(t("The clinical server is waking up"), t("Nothing was saved. Try again in a moment."));
      } else {
        toast.error(t("Could not save the snapshot"), error instanceof Error ? error.message : String(error));
      }
    } finally {
      setSaving(false);
    }
  };

  const hrValue = reading?.hr !== null && reading?.hr !== undefined ? reading.hr.toFixed(1) : "--";
  const spo2Value = reading?.spo2 !== null && reading?.spo2 !== undefined ? reading.spo2.toFixed(1) : "--";
  const tempValue = reading?.temp !== null && reading?.temp !== undefined ? reading.temp.toFixed(1) : "--";
  const sysValue = reading?.sys !== null && reading?.sys !== undefined ? String(Math.round(reading.sys)) : "--";
  const diaValue = reading?.dia !== null && reading?.dia !== undefined ? String(Math.round(reading.dia)) : "--";
  const fallValue = reading?.fall === true ? t("Detected") : reading?.fall === false ? t("No") : "--";
  const ecgBpm = reading?.hr ?? 0;

  const sourceOptions = [
    ...(server ? [{ value: "patient" as const, label: t("Patient stream"), icon: <Wifi aria-hidden="true" className="h-3.5 w-3.5" /> }] : []),
    { value: "device" as const, label: t("USB sensor"), icon: <Usb aria-hidden="true" className="h-3.5 w-3.5" /> },
    { value: "dataset" as const, label: t("Dataset demo"), icon: <Table2 aria-hidden="true" className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-3.5">
      {/* Patient strip: one line, never a third of the page. */}
      <section className="surface-card flex flex-wrap items-center gap-x-5 gap-y-2 rounded-card px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-bright/25 bg-cyan-bright/[0.08] text-cyan-bright">
            <UserRound aria-hidden="true" className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="type-overline !text-[9px] leading-none">{t("Patient in context")}</p>
            <p className="mt-1 truncate text-[13.5px] font-semibold text-ink">
              {patient ? patient.name : t("No patient selected")}
              {patient && <span className="ms-2 font-mono text-[10.5px] font-normal text-muted">{shortPatientId(patient.id)}</span>}
            </p>
          </div>
        </div>

        {patient ? (
          <>
            <span aria-hidden="true" className="hidden h-8 w-px bg-white/[0.08] sm:block" />
            <dl className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px]">
              <div className="flex items-baseline gap-1.5">
                <dt className="text-muted">{t("Age and sex")}</dt>
                <dd className="font-medium text-ink">{[patient.age !== null ? String(patient.age) : null, patient.sex].filter(Boolean).join(" · ") || "--"}</dd>
              </div>
              <div className="flex items-baseline gap-1.5">
                <dt className="text-muted">{t("Condition")}</dt>
                <dd className="max-w-[240px] truncate font-medium text-ink">{patient.condition || "--"}</dd>
              </div>
            </dl>
          </>
        ) : (
          <Link to="/app/patient-records" className="text-[12.5px] font-medium text-cyan-bright hover:underline">
            {t("Add a patient")}
          </Link>
        )}

        <div className="ms-auto flex items-center gap-2">
          <Segmented label={t("Data source")} value={source} options={sourceOptions} onChange={(value) => { setSource(value); setPaused(false); }} />
        </div>
      </section>

      {dataState === "waking" && <ServerWakeNotice attempt={1} total={5} onRetry={() => void refresh()} />}
      {pollError && source === "patient" && <StatusBanner tone="warning" icon={Info}>{pollError}</StatusBanner>}

      <div className="grid gap-3.5 xl:grid-cols-[minmax(0,1fr)_336px]">
        {/* Readout board */}
        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
          <MetricCard label={t("Heart Rate")} value={hrValue} unit={t("bpm")} icon={HeartPulse} accent="pink" sparkline={hasSignal && !paused ? history : undefined} severity={source === "patient" ? undefined : localFindings[0]?.severity} />
          <MetricCard label={t("SpO2")} value={spo2Value} unit="%" icon={Droplets} accent="cyan" sparkline={hasSignal && !paused ? history.map((v) => Math.min(100, Math.max(0, v))) : undefined} severity={source === "patient" ? undefined : localFindings[1]?.severity} />
          <MetricCard label={t("Body Temperature")} value={tempValue} unit="°C" icon={Thermometer} accent="teal" hint={reading && reading.temp === null ? t("Not measured by this device") : undefined} severity={source === "patient" ? undefined : localFindings[4]?.severity} />
          <MetricCard label={t("Systolic BP")} value={sysValue} unit={t("mmHg")} icon={Gauge} accent="purple" hint={reading && reading.sys === null ? t("Cuff reading only") : undefined} severity={source === "patient" ? undefined : localFindings[2]?.severity} />
          <MetricCard label={t("Diastolic BP")} value={diaValue} unit={t("mmHg")} icon={Gauge} accent="purple" severity={source === "patient" ? undefined : localFindings[3]?.severity} />
          <MetricCard label={t("Fall Detection")} value={fallValue} icon={ShieldAlert} accent={reading?.fall ? "danger" : "success"} severity={reading?.fall ? "critical" : undefined} />
        </div>

        {/* Source + result column */}
        <div className="flex flex-col gap-3.5">
          {source === "device" && (
            <Panel title={t("Sensor device")} icon={Usb}>
              <div className="space-y-2.5">
                <FormField id="baud" label={t("Baud rate")}>
                  <SelectInput id="baud" value={baud} onChange={(event) => setBaud(Number(event.target.value))} disabled={serialState === "connected"}>
                    {SERIAL_BAUD_RATES.map((rate) => <option key={rate} value={rate}>{rate}</option>)}
                  </SelectInput>
                </FormField>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => void connect()} loading={serialState === "requesting"} disabled={serialState === "connected"} iconLeft={<PlugZap aria-hidden="true" className="h-3.5 w-3.5" />}>
                    {serialState === "requesting" ? t("Waiting for the port") : t("Connect")}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => void disconnect()} disabled={serialState !== "connected"} iconLeft={<Unplug aria-hidden="true" className="h-3.5 w-3.5" />}>
                    {t("Disconnect")}
                  </Button>
                </div>
                <StatusPill tone={serialState === "connected" ? "normal" : serialState === "error" ? "critical" : "neutral"} dot={serialState === "connected"}>
                  {serialState === "connected" ? t("Connected at {baud} baud", { baud }) : serialState === "unsupported" ? t("No USB serial in this browser") : serialState === "error" ? t("Could not open the port") : t("Not connected")}
                </StatusPill>
                {serialState === "unsupported" && <p className="text-[11px] leading-relaxed text-warning">{t("USB serial needs Chrome or Edge on a secure page.")}</p>}
                {serialState === "error" && serialError && <p className="font-mono text-[10.5px] leading-relaxed text-muted">{serialError}</p>}
                {lastLine && (
                  <div className="rounded-lg border border-white/[0.08] bg-navy-950/60 px-2.5 py-1.5">
                    <p className="type-overline !text-[9px]">{t("Last line from the device")}</p>
                    <p className="mt-1 truncate font-mono text-[11px] text-ink" dir="ltr">{lastLine}</p>
                  </div>
                )}
                <p className="text-[11px] leading-relaxed text-muted">{t("The device sends one line per reading: HR:98 SpO2:96 SYS:120 DIA:80 TEMP:36.8.")}</p>
              </div>
            </Panel>
          )}

          {source === "dataset" && (
            <Panel title={t("Dataset record")} icon={Table2}>
              {datasetError ? (
                <div className="space-y-2">
                  <p className="text-[12px] text-danger">{datasetError}</p>
                  <Button size="sm" variant="secondary" onClick={() => { setDataset(null); void ensureDataset(); }}>{t("Try again")}</Button>
                </div>
              ) : !dataset ? (
                <LoadingBlock label={t("Reading 60,000 records")} className="min-h-[120px]" />
              ) : (
                <div className="space-y-2.5">
                  <FormField id="record-number" label={t("Patient number in the dataset")} hint={`${dataset.minNumber} – ${dataset.maxNumber}`}>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => stepRecord(-1)} aria-label={t("Previous record")} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 text-ink transition-colors hover:border-cyan-bright/40">
                        <ChevronLeft aria-hidden="true" className="h-4 w-4 rtl:rotate-180" />
                      </button>
                      <input
                        id="record-number"
                        inputMode="numeric"
                        value={recordText}
                        onChange={(event) => applyRecordText(event.target.value)}
                        className="field-control h-9 min-w-0 flex-1 text-center"
                      />
                      <button type="button" onClick={() => stepRecord(1)} aria-label={t("Next record")} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 text-ink transition-colors hover:border-cyan-bright/40">
                        <ChevronRight aria-hidden="true" className="h-4 w-4 rtl:rotate-180" />
                      </button>
                    </div>
                  </FormField>
                  <Button size="sm" variant="outline" fullWidth onClick={() => setPlaying((value) => !value)} iconLeft={playing ? <Pause aria-hidden="true" className="h-3.5 w-3.5" /> : <Play aria-hidden="true" className="h-3.5 w-3.5" />}>
                    {playing ? t("Pause") : t("Step through records")}
                  </Button>
                  {datasetIndex < 0 && <p className="text-[11.5px] text-warning">{t("That patient number is not in the dataset.")}</p>}
                  {datasetRecord && (
                    <dl className="space-y-1 border-t border-white/[0.07] pt-2 text-[11.5px]">
                      <div className="flex justify-between gap-2"><dt className="text-muted">{t("Record")}</dt><dd className="num text-ink">{datasetRecord.n} / {dataset.size.toLocaleString()}</dd></div>
                      <div className="flex justify-between gap-2"><dt className="text-muted">{t("Sheet label")}</dt><dd className="text-ink">{t(datasetRecord.disease)}</dd></div>
                      <div className="flex justify-between gap-2"><dt className="text-muted">{t("Data accuracy")}</dt><dd className="num text-ink">{datasetRecord.accuracy.toFixed(0)}%</dd></div>
                    </dl>
                  )}
                </div>
              )}
            </Panel>
          )}

          {source === "patient" && (
            <Panel title={t("Stream")} icon={Wifi} action={<StatusPill tone={polling ? "info" : hasSignal ? "normal" : "neutral"} dot={hasSignal && !polling}>{polling ? t("Checking") : hasSignal ? t("Live") : t("Idle")}</StatusPill>}>
              <div className="space-y-2 text-[12px]">
                <p className="leading-relaxed text-muted">
                  {t("Readings arrive from the clinical server every few seconds. Blood pressure and temperature appear only when a clinician enters them.")}
                </p>
                {serverReading?.at && (
                  <p className="flex items-center justify-between gap-2 border-t border-white/[0.07] pt-2">
                    <span className="text-muted">{t("Last reading")}</span>
                    <span className="num text-ink">{new Date(serverReading.at).toLocaleTimeString("en-GB")}</span>
                  </p>
                )}
                <Button size="sm" variant="secondary" fullWidth onClick={() => void pullLatest()} loading={polling}>{t("Refresh now")}</Button>
              </div>
            </Panel>
          )}

          <ResultPanel source={source} analysis={analysis} localFindings={localFindings} severity={severity} hasSignal={hasSignal} />
        </div>
      </div>

      <EcgDisplay
        enabled={ecgOn}
        onToggle={() => setEcgOn((value) => !value)}
        running={ecgOn && hasSignal && !paused}
        bpm={ecgBpm}
        controlsDisabled={!hasSignal}
        blockedMessage={!hasSignal ? t("No signal yet.") : undefined}
      />

      <div className="grid gap-3.5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Panel
          title={t("3D Heart")}
          icon={HeartPulse}
          eyebrow={t("Anatomy")}
          action={<StatusPill tone={hasSignal && !paused ? "normal" : "neutral"} dot={hasSignal && !paused}>{hasSignal ? `${Math.round(ecgBpm)} ${t("bpm")}` : t("Idle")}</StatusPill>}
        >
          <div className="relative h-[330px] overflow-hidden rounded-card-sm border border-white/[0.08] bg-[radial-gradient(circle_at_50%_58%,rgba(46,217,195,0.16),transparent_62%)] sm:h-[420px]">
            <div aria-hidden="true" className="absolute inset-0 dot-backdrop opacity-40" />
            <Heart3D className="absolute inset-0 h-full w-full" bpm={hasSignal && !paused ? ecgBpm : 72} />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-navy-950/90 to-transparent p-3">
              <p className="text-[11px] leading-snug text-muted">{t("Drag to rotate. The heart beats at the measured rate.")}</p>
              <p className="num font-display text-[22px] font-semibold text-ink">
                {Math.round(hasSignal && !paused ? ecgBpm : 72)}
                <span className="ms-1 type-unit">{t("bpm")}</span>
              </p>
            </div>
          </div>
        </Panel>

        <Panel title={t("Clinical Snapshot")} icon={Save} eyebrow={t("Record")}>
          <div className="flex h-full flex-col gap-3">
            <FormField id="snap-notes" label={t("Clinical notes")} hint={`${notes.length}/400`}>
              <TextArea id="snap-notes" rows={4} maxLength={400} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder={t("Add a note for this snapshot")} />
            </FormField>
            <div className="mt-auto space-y-2">
              <Button onClick={() => void saveSnapshot()} disabled={!hasSignal} loading={saving} fullWidth iconLeft={<Save aria-hidden="true" className="h-4 w-4" />}>
                {t("Save Snapshot")}
              </Button>
              <p className="text-[11px] leading-relaxed text-muted">
                {patient ? t("Saved to Patient Records for {patient}.", { patient: patient.name }) : t("Select a patient to save this snapshot.")}
              </p>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

/** The interpretation column: model output, threshold flags and what was not measured. */
function ResultPanel({
  source,
  analysis,
  localFindings,
  severity,
  hasSignal,
}: {
  source: Source;
  analysis: Analysis | null;
  localFindings: ReturnType<typeof assessVitals>;
  severity: "normal" | "warning" | "critical" | undefined;
  hasSignal: boolean;
}) {
  const { t } = useI18n();

  const label = source === "patient" ? analysis?.label ?? null : null;
  const votes = source === "patient" ? analysis?.probabilities ?? [] : [];
  const flags = source === "patient" ? analysis?.flags ?? [] : [];
  const notMeasured = source === "patient" ? analysis?.notMeasured ?? [] : [];
  const confidence = source === "patient" ? analysis?.confidence ?? null : null;
  const unavailable = source === "patient" && analysis && !analysis.available ? analysis : null;

  return (
    <Panel title={t("Triage and model")} icon={Brain} eyebrow={t("Interpretation")} className="flex-1" accent={severity === "critical"}>
      {!hasSignal ? (
        <EmptyState title={t("Waiting for a reading")} className="min-h-[220px]">
          {t("The triage rules and the stored model run as soon as a reading arrives.")}
        </EmptyState>
      ) : (
        <div className="flex h-full flex-col gap-3">
          {source === "patient" ? (
            <>
              {label ? (
                <div className="flex items-center gap-3">
                  <Ring
                    value={(confidence ?? 0) * 100}
                    size={76}
                    thickness={6}
                    color={severity === "critical" ? "var(--color-danger)" : "var(--color-cyan-bright)"}
                    label={t("Model confidence")}
                  >
                    <span className="num font-display text-[17px] font-semibold text-ink">{((confidence ?? 0) * 100).toFixed(0)}%</span>
                  </Ring>
                  <div className="min-w-0">
                    <p className="type-overline !text-[9px]">{t("Predicted class")}</p>
                    <p className={cn("font-display text-[19px] font-semibold leading-tight", severity === "critical" ? "text-danger" : "text-ink")}>{t(label)}</p>
                    <p className="mt-0.5 text-[10.5px] leading-snug text-muted">{t("Dataset vocabulary match, not a diagnosis")}</p>
                  </div>
                </div>
              ) : unavailable ? (
                <div className="rounded-lg border border-white/[0.08] bg-white/[0.025] p-2.5">
                  <p className="text-[12px] font-semibold text-ink">{t("No model output for this reading")}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">
                    {unavailable.reason === "incomplete_measurements"
                      ? t("The model needs heart rate, SpO2, blood pressure and temperature. Missing values are not filled with defaults.")
                      : unavailable.message ?? t("The server did not serve a model output for this reading.")}
                  </p>
                  {unavailable.missingFeatures.length > 0 && (
                    <p className="mt-1.5 flex flex-wrap gap-1">
                      {unavailable.missingFeatures.map((feature) => (
                        <span key={feature} className="rounded border border-warning/30 bg-warning/10 px-1.5 py-0.5 text-[10px] font-medium text-warning">
                          {feature.replace(/_/g, " ")}
                        </span>
                      ))}
                    </p>
                  )}
                </div>
              ) : null}

              {votes.length > 0 && (
                <ul className="space-y-1.5">
                  {votes.map((vote) => (
                    <li key={vote.label} className="flex items-center gap-2 text-[11.5px]">
                      <span className="w-[104px] shrink-0 truncate text-muted">{t(vote.label)}</span>
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                        <span className="block h-full rounded-full bg-cyan-bright/70 transition-all duration-500" style={{ width: `${Math.max(1.5, vote.share)}%` }} />
                      </span>
                      <span className="num w-9 shrink-0 text-end text-ink">{vote.share.toFixed(0)}%</span>
                    </li>
                  ))}
                </ul>
              )}

              {flags.length > 0 && (
                <ul className="space-y-1.5 border-t border-white/[0.07] pt-2.5">
                  {flags.map((flag) => (
                    <li key={flag.code} className="flex items-start gap-2 text-[11.5px] leading-snug">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
                          flag.severity === "critical" ? "bg-danger" : flag.severity === "warn" ? "bg-warning" : "bg-cyan-bright",
                        )}
                      />
                      <span className="text-muted">{t(flag.message)}</span>
                    </li>
                  ))}
                </ul>
              )}

              {flags.length === 0 && label && (
                <p className="flex items-center gap-1.5 text-[11.5px] text-success">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-success" />
                  {t("No threshold flag raised for the measured values.")}
                </p>
              )}

              {notMeasured.length > 0 && (
                <p className="mt-auto border-t border-white/[0.07] pt-2 text-[10.5px] leading-relaxed text-muted/85">
                  {t("Not measured")}: {notMeasured.map((n) => n.replace(/_/g, " ")).join(", ")}
                </p>
              )}
            </>
          ) : (
            <ul className="space-y-1.5">
              {localFindings.map((finding) => (
                <li key={finding.key} className="flex items-center justify-between gap-2 border-b border-white/[0.05] pb-1.5 text-[12px] last:border-0">
                  <span className="text-muted">{t(finding.label)}</span>
                  <span className={cn("num font-medium", finding.severity === "critical" ? "text-danger" : finding.severity === "warning" ? "text-warning" : "text-ink")}>
                    {t(finding.value)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Panel>
  );
}
