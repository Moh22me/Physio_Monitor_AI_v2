import { useI18n, trNode } from "../../i18n";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "../../utils/cn";
import type { Severity } from "../../data/clinical";
import Sparkline from "../ui/Sparkline";

/** Colour of the readout, its icon and its trend line. */
const ACCENT: Record<string, { text: string; stroke: string; chip: string }> = {
  pink: { text: "text-pink-hot", stroke: "var(--color-pink-hot)", chip: "border-pink-hot/25 bg-pink-hot/10 text-pink-hot" },
  cyan: { text: "text-cyan-bright", stroke: "var(--color-cyan-bright)", chip: "border-cyan-bright/25 bg-cyan-bright/10 text-cyan-bright" },
  teal: { text: "text-teal-glow", stroke: "var(--color-teal-glow)", chip: "border-teal-glow/25 bg-teal-glow/10 text-teal-glow" },
  purple: { text: "text-purple-soft", stroke: "var(--color-purple-soft)", chip: "border-purple-soft/25 bg-purple-soft/10 text-purple-soft" },
  danger: { text: "text-danger", stroke: "var(--color-danger)", chip: "border-danger/30 bg-danger/10 text-danger" },
  success: { text: "text-success", stroke: "var(--color-success)", chip: "border-success/25 bg-success/10 text-success" },
};

interface MetricCardProps {
  label: string;
  value: string;
  unit?: string;
  icon: LucideIcon;
  accent?: keyof typeof ACCENT;
  severity?: Severity;
  badge?: ReactNode;
  hint?: string;
  sparkline?: number[];
}

/**
 * Vitals readout. The number is the subject: large, tabular and the
 * brightest thing in the tile; the trend sits under it as a thin line.
 */
export default function MetricCard({ label, value, unit, icon: Icon, accent = "cyan", severity, badge, hint, sparkline }: MetricCardProps) {
  const { t } = useI18n();
  const tone = severity === "critical" ? "danger" : severity === "warning" ? "pink" : accent;
  const colors = ACCENT[tone] ?? ACCENT.cyan;
  const hasValue = value !== "--" && value !== "";

  // A short flash whenever the reading changes, so movement is visible on camera.
  const [flash, setFlash] = useState(0);
  const previous = useRef(value);
  useEffect(() => {
    if (previous.current !== value) {
      previous.current = value;
      setFlash((n) => n + 1);
    }
  }, [value]);

  return (
    <article
      className={cn(
        "surface-card surface-card-hover group relative flex min-h-[124px] flex-col justify-between overflow-hidden rounded-card px-4 pb-0 pt-3.5",
        severity === "critical" && "!border-danger/45",
        severity === "warning" && "!border-warning/35",
      )}
    >
      <span
        aria-hidden="true"
        className={cn("absolute inset-x-0 top-0 h-px opacity-0 transition-opacity duration-300 group-hover:opacity-100", severity === "critical" ? "bg-danger/70" : "bg-cyan-bright/50")}
      />

      <header className="flex items-start justify-between gap-2">
        <p className="type-overline !text-[9.5px] leading-tight">{t(label)}</p>
        <span className={cn("inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border", colors.chip)}>
          <Icon aria-hidden="true" className="h-3.5 w-3.5" />
        </span>
      </header>

      <div className="mt-1 flex items-baseline gap-1.5">
        <span
          key={flash}
          className={cn(
            "type-readout text-[30px] transition-colors duration-500",
            hasValue ? colors.text : "text-muted/45",
            severity === "critical" && "rise-in",
          )}
          style={hasValue && severity !== "critical" ? { textShadow: "var(--readout-glow)" } : undefined}
        >
          {value}
        </span>
        {unit && <span className="type-unit !text-[10px]">{t(unit)}</span>}
      </div>

      {badge && <div className="mt-1">{badge}</div>}
      {hint && <p className="mt-1 text-[11px] leading-snug text-muted/85">{trNode(t, hint)}</p>}

      <div className="relative -mx-4 mt-2 h-[30px]">
        {sparkline && sparkline.length > 1 ? (
          <Sparkline data={sparkline} color={colors.stroke} height={30} strokeWidth={1.5} />
        ) : (
          <span aria-hidden="true" className="absolute inset-x-4 bottom-[10px] h-px bg-gradient-to-r from-white/12 via-white/5 to-transparent" />
        )}
      </div>
    </article>
  );
}
