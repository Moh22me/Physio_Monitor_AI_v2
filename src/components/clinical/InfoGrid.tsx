import { useI18n, trNode } from "../../i18n";
import type { ReactNode } from "react";
import { cn } from "../../utils/cn";

export interface InfoItem {
  label: string;
  value: ReactNode;
  /** Tailwind text colour class for the value (metric variant). */
  tone?: string;
  span?: boolean;
}

interface InfoGridProps {
  items: InfoItem[];
  /** "details" is a compact label/value tile; "metric" shows a large value. */
  variant?: "details" | "metric";
  className?: string;
}

/** Label/value tiles shared by patient information, session details and analysis metrics. */
export default function InfoGrid({ items, variant = "details", className }: InfoGridProps) {
  const { t } = useI18n();
  return (
    <dl className={cn(className)}>
      {items.map((item) => (
        <div
          key={item.label}
          className={cn(
            "min-w-0 rounded-[10px] border border-white/[0.06] bg-white/[0.022] px-3 py-2 transition-colors hover:border-white/12",
            item.span && "col-span-2",
          )}
        >
          <dt className="type-overline !text-[9.5px] leading-none">{t(item.label)}</dt>
          <dd
            className={cn(
              "mt-1.5 break-words",
              variant === "metric"
                ? cn("type-readout text-[20px]", item.tone ?? "text-ink")
                : "text-[13px] font-medium leading-snug text-ink",
            )}
          >
            {trNode(t, item.value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
