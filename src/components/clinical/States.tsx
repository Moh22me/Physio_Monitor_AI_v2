import { useI18n, trNode } from "../../i18n";
import type { ReactNode } from "react";
import { AlertTriangle, Inbox, Loader2 } from "lucide-react";
import Button from "../common/Button";
import { cn } from "../../utils/cn";

/** Empty state: a framed icon, one line of what is missing, one way forward. */
export function EmptyState({ title, children, action, className }: { title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  const { t } = useI18n();
  return (
    <div className={cn("dot-backdrop flex flex-col items-center justify-center gap-2.5 rounded-card-sm border border-dashed border-white/10 px-4 py-9 text-center", className)}>
      <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-muted">
        <Inbox aria-hidden="true" className="h-5 w-5" />
      </span>
      <p className="text-[13px] font-semibold text-ink">{t(title)}</p>
      {children && <p className="max-w-sm text-[12.5px] leading-relaxed text-muted">{trNode(t, children)}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function ErrorState({ title, children, onRetry }: { title: string; children?: ReactNode; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div role="alert" className="flex flex-col items-center justify-center gap-2.5 px-4 py-9 text-center">
      <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-danger/35 bg-danger/10 text-danger">
        <AlertTriangle aria-hidden="true" className="h-5 w-5" />
      </span>
      <p className="text-[13px] font-semibold text-ink">{t(title)}</p>
      {children && <p className="max-w-sm text-[12.5px] leading-relaxed text-muted">{trNode(t, children)}</p>}
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          {t("Try again")}
        </Button>
      )}
    </div>
  );
}

export function LoadingBlock({ label, className }: { label?: string; className?: string }) {
  const { t } = useI18n();
  return (
    <div role="status" aria-live="polite" className={cn("flex min-h-[160px] flex-col items-center justify-center gap-3 text-[13px] text-muted", className)}>
      <span className="relative inline-flex h-9 w-9 items-center justify-center">
        <span aria-hidden="true" className="absolute inset-0 rounded-full border border-cyan-bright/20" />
        <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-cyan-bright" />
      </span>
      {label ?? t("Loading")}
    </div>
  );
}

/** Grey blocks in the shape of the content that is loading. */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("shimmer block rounded-md bg-white/[0.04]", className)} />;
}

export function SkeletonRows({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-2", className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
    </div>
  );
}
