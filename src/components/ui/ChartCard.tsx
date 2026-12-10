import { useI18n, trNode } from "../../i18n";
import type { ReactNode } from "react";
import { cn } from "../../utils/cn";
import { EmptyState, ErrorState, LoadingBlock } from "../clinical/States";

interface ChartCardProps {
  title: string;
  /** Small line under the title: what the chart is measuring. */
  subtitle?: string;
  children: ReactNode;
  height?: number;
  loading?: boolean;
  error?: string;
  empty?: boolean;
  emptyText?: string;
  caption?: ReactNode;
  className?: string;
  action?: ReactNode;
}

/**
 * Titled chart tile with built-in loading, empty and error states.
 * The chart itself goes in as children and fills the fixed-height box.
 */
export default function ChartCard({ title, subtitle, children, height = 210, loading, error, empty, emptyText, caption, className, action }: ChartCardProps) {
  const { t } = useI18n();
  return (
    <figure className={cn("min-w-0 rounded-card-sm border border-white/[0.07] bg-white/[0.022] p-3.5 transition-colors duration-300 hover:border-white/12", className)}>
      <figcaption className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[12.5px] font-semibold leading-tight text-ink">{t(title)}</p>
          {subtitle && <p className="mt-1 text-[11px] leading-snug text-muted/85">{t(subtitle)}</p>}
        </div>
        {action}
      </figcaption>
      <div className="w-full min-w-0" style={{ height }}>
        {loading ? (
          <LoadingBlock label={t("Loading chart")} className="h-full min-h-0" />
        ) : error ? (
          <ErrorState title={t("Chart unavailable")}>{t(error)}</ErrorState>
        ) : empty ? (
          <EmptyState title={emptyText ?? t("No values for this patient yet.")} className="h-full justify-center py-4" />
        ) : (
          children
        )}
      </div>
      {caption && <p className="mt-2.5 text-[11.5px] leading-snug text-muted">{trNode(t, caption)}</p>}
    </figure>
  );
}
