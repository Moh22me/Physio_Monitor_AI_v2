import type { ReactNode } from "react";
import { useI18n } from "../../i18n";
import { cn } from "../../utils/cn";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  className?: string;
  /** Stretches the options to fill the container. */
  full?: boolean;
}

/** Segmented control for small exclusive choices (data source, side, filter). */
export default function Segmented<T extends string>({ label, value, options, onChange, className, full }: SegmentedProps<T>) {
  const { t } = useI18n();
  return (
    <div role="group" aria-label={t(label)} className={cn("segmented", full && "flex w-full", className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn("segmented-item", full && "flex-1 justify-center")}
        >
          {option.icon}
          <span className="truncate">{t(option.label)}</span>
        </button>
      ))}
    </div>
  );
}
