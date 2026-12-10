import { useI18n } from "../../i18n";
import { RefreshCw, ServerCrash } from "lucide-react";
import Button from "./Button";
import { cn } from "../../utils/cn";

interface ServerWakeNoticeProps {
  /** Which attempt the automatic retry is on, when one is running. */
  attempt?: number;
  total?: number;
  onRetry?: () => void;
  retrying?: boolean;
  variant?: "waking" | "down";
  className?: string;
}

/**
 * Render's free tier sleeps. When the API does not answer, this says so and
 * offers a retry, instead of letting the app imply the user typed something wrong.
 */
export default function ServerWakeNotice({ attempt, total, onRetry, retrying, variant = "waking", className }: ServerWakeNoticeProps) {
  const { t } = useI18n();
  const waking = variant === "waking";
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col gap-3 rounded-card border px-4 py-3.5 sm:flex-row sm:items-center",
        waking ? "border-warning/35 bg-warning/[0.07]" : "border-danger/35 bg-danger/[0.07]",
        className,
      )}
    >
      <span className={cn("inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border", waking ? "border-warning/40 bg-warning/10 text-warning" : "border-danger/40 bg-danger/10 text-danger")}>
        <ServerCrash aria-hidden="true" className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold text-ink">
          {waking ? t("The clinical server is waking up") : t("The clinical server is not answering")}
        </p>
        <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
          {waking
            ? attempt
              ? t("Free hosting sleeps when idle. Retrying automatically, attempt {attempt} of {total}.", { attempt, total: total ?? 0 })
              : t("Free hosting sleeps when idle. The first request can take up to a minute; nothing is lost.")
            : t("It may be offline or restarting. Try again in a moment.")}
        </p>
      </div>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry} loading={retrying} iconLeft={<RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />}>
          {t("Try again")}
        </Button>
      )}
    </div>
  );
}
