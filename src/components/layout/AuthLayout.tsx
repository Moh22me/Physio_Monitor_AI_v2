import PreferenceToggles from "../common/PreferenceToggles";
import { useI18n } from "../../i18n";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Lock, Server, ShieldCheck } from "lucide-react";
import Logo from "../common/Logo";
import EcgLine from "../medical/EcgLine";
import SafeImage from "../ui/SafeImage";
import { API_MODE } from "../../services/api";

interface AuthLayoutProps {
  children: ReactNode;
  image: string;
  imageAlt: string;
  panelTitle: string;
  panelPoints: string[];
}

/** Split-screen shell shared by login, registration and password screens. */
export default function AuthLayout({ children, image, imageAlt, panelTitle, panelPoints }: AuthLayoutProps) {
  const { t } = useI18n();
  return (
    <div className="relative min-h-screen bg-navy-950">
      <a href="#auth-form" className="skip-link">
        {t("Skip to form")}
      </a>

      <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,0.94fr)]">
        <div className="relative flex flex-col px-4 py-8 sm:px-8 lg:px-14 lg:py-9">
          <div className="flex items-center justify-between gap-4">
            <Logo size="md" />
            <div className="flex items-center gap-2">
              <PreferenceToggles />
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-white/10 px-2.5 py-2 text-[12.5px] text-muted transition-colors hover:border-cyan-bright/35 hover:text-ink"
              >
                <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
                {t("Back to site")}
              </Link>
            </div>
          </div>

          <div className="flex flex-1 items-center justify-center py-10">
            <div id="auth-form" className="w-full max-w-[420px]">
              {children}
            </div>
          </div>

          <p className="mx-auto flex max-w-[420px] items-center justify-center gap-2 text-center text-[11px] leading-relaxed text-muted/70">
            {API_MODE ? <Server aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> : <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}
            {API_MODE
              ? t("Connected to the clinical server over HTTPS. Access is role-based.")
              : t("Local mode: your account and clinical data stay in this browser on this device.")}
          </p>
        </div>

        <aside className="relative hidden overflow-hidden border-s border-white/[0.07] lg:block">
          <div className="absolute inset-0">
            <SafeImage src={image} alt={imageAlt} className="h-full w-full object-cover opacity-50" />
            <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/88 to-navy-950/50" />
            <div className="absolute inset-0 dot-backdrop opacity-30" />
          </div>

          <div className="relative flex h-full flex-col justify-between p-10">
            <div>
              <EcgLine className="mb-7 h-12 text-cyan-bright/70" beats={5} />
              <h2 className="max-w-sm font-display text-[26px] font-semibold leading-snug tracking-tight text-ink">{panelTitle}</h2>
              <ul className="mt-6 space-y-3">
                {panelPoints.map((point) => (
                  <li key={point} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-muted">
                    <span aria-hidden="true" className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-cyan-bright" />
                    {point}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-between border-t border-white/[0.08] pt-4">
              <p className="text-[10px] uppercase tracking-[0.2em] text-muted/60">{t("Physio Monitor AI - Clinical Platform")}</p>
              <p className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-muted/60">
                <Lock aria-hidden="true" className="h-3 w-3" />
                {API_MODE ? t("JWT session") : t("On-device")}
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
