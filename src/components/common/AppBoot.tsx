import { useI18n } from "../../i18n";
import { cn } from "../../utils/cn";

/**
 * First paint. The app splits every route, and on a cold start the chunk can
 * take a moment to arrive, so the loading frame is built to look like the
 * workspace that is about to appear rather than a line of text.
 */
export default function AppBoot({ label, compact = false }: { label?: string; compact?: boolean }) {
  const { t } = useI18n();
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("flex w-full flex-col gap-4", compact ? "py-4" : "min-h-screen justify-center px-6 py-10")}
    >
      <div className={cn("mx-auto w-full", compact ? "max-w-none" : "max-w-[1240px]")}>
        {!compact && (
          <div className="mb-8 flex items-center gap-3">
            <span className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-bright/25 bg-cyan-bright/10">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-cyan-bright pulse-soft" />
            </span>
            <div className="space-y-2">
              <p className="font-display text-[15px] font-semibold tracking-tight text-ink">
                {t("Physio Monitor")} <span className="text-cyan-bright">{t("AI")}</span>
              </p>
              <p className="text-[11px] text-muted">{label ?? t("Preparing the clinical workspace")}</p>
            </div>
          </div>
        )}

        {/* Row of readout tiles. */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="surface-card h-[92px] rounded-card p-3">
              <div className="shimmer h-2 w-14 rounded-full" />
              <div className="shimmer mt-4 h-6 w-20 rounded-md" />
            </div>
          ))}
        </div>

        <div className="mt-3 grid gap-3 lg:grid-cols-3">
          <div className="surface-card h-[260px] rounded-panel p-4 lg:col-span-2">
            <div className="shimmer h-2.5 w-24 rounded-full" />
            <div className="shimmer mt-4 h-[190px] w-full rounded-lg" />
          </div>
          <div className="surface-card h-[260px] rounded-panel p-4">
            <div className="shimmer h-2.5 w-20 rounded-full" />
            <div className="mt-4 space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="shimmer h-8 w-full rounded-md" />
              ))}
            </div>
          </div>
        </div>

        {compact && <p className="mt-4 text-center text-[12px] text-muted">{label ?? t("Loading")}</p>}
      </div>
    </div>
  );
}
