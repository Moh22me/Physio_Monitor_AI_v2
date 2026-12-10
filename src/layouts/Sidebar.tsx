import { useI18n, tx } from "../i18n";
import { NavLink } from "react-router-dom";
import { Database, PanelLeftClose, PanelLeftOpen, ShieldCheck } from "lucide-react";
import Logo from "../components/common/Logo";
import Tooltip from "../components/ui/Tooltip";
import { APP_NAV } from "../data/appNav";
import { cn } from "../utils/cn";

export default function Sidebar({ collapsed, onToggle, onNavigate, mobile }: { collapsed: boolean; onToggle: () => void; onNavigate?: () => void; mobile?: boolean }) {
  const { t } = useI18n();
  const slim = collapsed && !mobile;

  return (
    <div className="flex h-full flex-col border-e border-white/[0.06] bg-navy-900 px-2.5 py-4">
      <div className={cn("flex items-center", slim ? "justify-center" : "justify-between ps-1")}>
        {slim ? <Logo size="md" showWordmark={false} to="/app/live-monitor" /> : <Logo size="md" to="/app/live-monitor" />}
        {!slim && !mobile && (
          <Tooltip text={collapsed ? t("Expand sidebar") : t("Collapse sidebar")} side="bottom">
            <button
              type="button"
              onClick={onToggle}
              aria-label={collapsed ? t("Expand sidebar") : t("Collapse sidebar")}
              aria-pressed={collapsed}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-white/5 hover:text-ink"
            >
              <PanelLeftClose aria-hidden="true" className="icon-md" />
            </button>
          </Tooltip>
        )}
      </div>

      <nav aria-label={t("Clinical navigation")} className="mt-6 flex-1">
        {!slim && <p className="type-overline px-2 pb-2 !text-[9px]">{t("Workspace")}</p>}
        <ul className="space-y-1">
          {tx(t, APP_NAV).map((item, index) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                onClick={onNavigate}
                title={slim ? item.label : undefined}
                aria-label={slim ? item.label : undefined}
                className={({ isActive }) =>
                  cn(
                    "group relative flex items-center gap-3 rounded-[10px] px-2.5 py-2.5 text-[13px] font-medium transition-colors duration-200",
                    slim && "justify-center px-0",
                    isActive ? "bg-cyan-bright/[0.09] text-ink" : "text-muted hover:bg-white/[0.045] hover:text-ink",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      aria-hidden="true"
                      className={cn("absolute inset-y-2 start-0 w-[2px] rounded-full bg-cyan-bright transition-all duration-200", isActive ? "opacity-100" : "opacity-0")}
                    />
                    <item.icon aria-hidden="true" className={cn("icon-lg shrink-0 transition-colors", isActive ? "text-cyan-bright" : "text-muted/80 group-hover:text-ink")} />
                    {!slim && <span className="truncate">{item.short}</span>}
                    {!slim && (
                      <span aria-hidden="true" className={cn("ms-auto font-display text-[10px] tabular-nums transition-opacity", isActive ? "text-cyan-bright/60" : "text-muted/25")}>
                        {String(index + 1).padStart(2, "0")}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {!slim && (
        <div className="mb-3 rounded-card-sm border border-white/[0.07] bg-white/[0.022] p-3">
          <div className="flex items-center gap-2">
            <Database aria-hidden="true" className="h-3.5 w-3.5 text-cyan-bright" />
            <p className="type-overline !text-[9px]">{t("Dataset")}</p>
          </div>
          <dl className="mt-2 space-y-1.5">
            {[
              { label: t("Records"), value: "60,000" },
              { label: t("Classes"), value: "5" },
              { label: t("kNN"), value: "25" },
            ].map((row) => (
              <div key={row.label} className="flex items-baseline justify-between gap-2">
                <dt className="text-[11px] text-muted">{row.label}</dt>
                <dd className="num text-[11.5px] font-semibold text-ink">{row.value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 flex items-center gap-1.5 border-t border-white/[0.06] pt-2 text-[10px] leading-snug text-muted/80">
            <ShieldCheck aria-hidden="true" className="h-3 w-3 shrink-0 text-teal-glow" />
            {t("Synthetic research data")}
          </p>
        </div>
      )}

      <div className={cn("flex items-center border-t border-white/[0.06] pt-3", slim ? "flex-col gap-2" : "justify-between px-1")}>
        {!slim && <span className="text-[11px] text-muted/70">v1.0.0</span>}
        {slim && !mobile && (
          <Tooltip text={t("Expand sidebar")} side="right">
            <button
              type="button"
              onClick={onToggle}
              aria-label={t("Expand sidebar")}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-white/5 hover:text-ink"
            >
              <PanelLeftOpen aria-hidden="true" className="icon-md" />
            </button>
          </Tooltip>
        )}
      </div>
    </div>
  );
}
