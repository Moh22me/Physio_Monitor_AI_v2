import { useI18n } from "../../i18n";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "../../utils/cn";

interface PanelProps {
  title?: string;
  icon?: LucideIcon;
  /** Small uppercase line above the title. */
  eyebrow?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Removes body padding, for tables and canvases that run edge to edge. */
  flush?: boolean;
  /** Draws the accent line along the top edge (used for the active panel). */
  accent?: boolean;
}

/**
 * The one card shape in the clinical workspace: a hairline frame, a
 * quiet light source in the corner, a compact header, and a body.
 */
export default function Panel({ title, icon: Icon, eyebrow, action, children, className, bodyClassName, flush, accent }: PanelProps) {
  const { t } = useI18n();
  return (
    <section className={cn("surface-card flex min-w-0 flex-col rounded-panel", flush ? "p-0" : "p-4 sm:p-[18px]", className)}>
      {accent && <span aria-hidden="true" className="top-accent" />}
      {(title || action) && (
        <header className={cn("flex flex-wrap items-center justify-between gap-2", flush ? "px-4 pb-3 pt-4 sm:px-[18px]" : "mb-3.5")}>
          <div className="flex min-w-0 items-center gap-2.5">
            {Icon && (
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-cyan-bright/20 bg-cyan-bright/[0.08] text-cyan-bright">
                <Icon aria-hidden="true" className="h-[15px] w-[15px]" />
              </span>
            )}
            <div className="min-w-0">
              {eyebrow && <p className="type-overline !text-[9.5px] leading-none">{t(eyebrow)}</p>}
              {title && <h2 className={cn("type-section-title truncate", eyebrow && "mt-1")}>{t(title)}</h2>}
            </div>
          </div>
          {action}
        </header>
      )}
      <div className={cn("min-w-0 flex-1", bodyClassName)}>{children}</div>
    </section>
  );
}
