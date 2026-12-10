import { useI18n, trNode } from "../../i18n";
import type { ReactNode } from "react";
import { cn } from "../../utils/cn";
import type { Severity } from "../../data/clinical";

const TONES: Record<Severity | "info" | "neutral", string> = {
  normal: "border-success/30 bg-success/[0.09] text-success",
  warning: "border-warning/30 bg-warning/[0.09] text-warning",
  critical: "border-danger/35 bg-danger/[0.1] text-danger",
  info: "border-cyan-bright/30 bg-cyan-bright/[0.09] text-cyan-bright",
  neutral: "border-white/12 bg-white/[0.05] text-muted",
};

export default function StatusPill({
  tone = "neutral",
  children,
  dot = false,
  className,
}: {
  tone?: Severity | "info" | "neutral";
  children: ReactNode;
  dot?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-[3px] text-[10.5px] font-semibold uppercase tracking-[0.08em]",
        TONES[tone],
        className,
      )}
    >
      {dot && <span aria-hidden="true" className="led" />}
      {trNode(t, children)}
    </span>
  );
}
