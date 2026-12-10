import { useI18n } from "../i18n";
import { useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, CheckCircle2, Lock, Mail } from "lucide-react";
import AuthLayout from "../components/layout/AuthLayout";
import Button from "../components/common/Button";
import Input from "../components/common/Input";
import PasswordInput from "../components/common/PasswordInput";
import Checkbox from "../components/common/Checkbox";
import Alert from "../components/common/Alert";
import ServerWakeNotice from "../components/common/ServerWakeNotice";
import { useAuth } from "../context/AuthContext";
import { loginWithApi, verifyAccount } from "../services/authService";
import { API_MODE, ApiError, ApiUnavailableError } from "../services/api";
import { waitForBackend } from "../services/backendStatus";
import { validateEmail } from "../utils/validators";
import type { FieldErrors } from "../types";

type LoginField = "email" | "password";
type Status = "idle" | "submitting" | "success" | "error" | "waking";

export default function LoginPage() {
  const { t } = useI18n();
  const { user, signIn, signOut } = useAuth();
  const location = useLocation();
  const presetEmail = (location.state as { email?: string } | null)?.email ?? "";
  const [email, setEmail] = useState(presetEmail);
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [errors, setErrors] = useState<FieldErrors<LoginField>>({});
  const [status, setStatus] = useState<Status>(user ? "success" : "idle");
  const [signedInName, setSignedInName] = useState(user?.name ?? "");
  const [attempt, setAttempt] = useState(0);
  const [errorText, setErrorText] = useState("");
  const busy = useRef(false);

  const submit = async (retrying = false) => {
    if (busy.current) return;
    const nextErrors: FieldErrors<LoginField> = {
      email: validateEmail(email),
      password: password ? undefined : t("Enter your password."),
    };
    setErrors(nextErrors);
    if (nextErrors.email || nextErrors.password) {
      setStatus("idle");
      return;
    }

    busy.current = true;
    setStatus("submitting");
    setErrorText("");
    try {
      if (API_MODE) {
        const account = await loginWithApi(email, password);
        signIn({ name: account.name, email: account.email }, remember);
        setSignedInName(account.name);
        setStatus("success");
      } else {
        const account = await verifyAccount(email, password);
        if (!account) {
          setStatus("error");
          setErrorText(t("That email and password do not match an account in this browser."));
          return;
        }
        signIn({ name: account.name, email: account.email }, remember);
        setSignedInName(account.name);
        setStatus("success");
      }
    } catch (error) {
      if (error instanceof ApiUnavailableError) {
        setStatus("waking");
        const ok = await waitForBackend((n) => setAttempt(n));
        if (ok && !retrying) {
          busy.current = false;
          await submit(true);
          return;
        }
        return;
      }
      setStatus("error");
      if (error instanceof ApiError && error.status === 401) {
        setErrorText(t("That email and password did not match an account on the clinical server. Check the spelling, or ask an administrator for access."));
      } else {
        setErrorText(error instanceof Error ? error.message : t("Sign-in failed. Try again."));
      }
    } finally {
      busy.current = false;
    }
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit();
  };

  const resetView = () => {
    signOut();
    setStatus("idle");
    setPassword("");
    setSignedInName("");
    setErrorText("");
  };

  return (
    <AuthLayout
      image="/media/anatomy-heart-lungs.webp"
      imageAlt={t("3D medical illustration of a glowing heart inside translucent lungs")}
      panelTitle={t("Every signal in one clinical workspace.")}
      panelPoints={[
        t("Live vitals and ECG in a single monitoring view"),
        t("Camera-based rehabilitation tracking with joint angles"),
        t("Patient records, PDF reports and dataset analytics"),
      ]}
    >
      {status === "success" ? (
        <div className="surface-card p-7">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-success/35 bg-success/10 text-success">
            <CheckCircle2 aria-hidden="true" className="h-6 w-6" />
          </span>
          <h1 className="mt-5 font-display text-[24px] font-semibold text-ink">{t("Signed in")}</h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
            {t("Welcome, {name}. Your workspace is ready.", { name: signedInName || user?.name || "" })}
          </p>

          <Button to="/app/live-monitor" size="lg" fullWidth className="mt-6" iconRight={<ArrowRight aria-hidden="true" className="h-4 w-4" />}>
            {t("Open clinical platform")}
          </Button>

          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <Button to="/" variant="secondary" fullWidth>
              {t("Back to home")}
            </Button>
            <Button variant="ghost" fullWidth onClick={resetView}>
              {t("Sign out")}
            </Button>
          </div>
        </div>
      ) : (
        <div>
          <p className="type-overline mb-3">{t("Clinical access")}</p>
          <h1 className="font-display text-[28px] font-semibold leading-tight tracking-tight text-ink">{t("Welcome Back")}</h1>
          <p className="mt-2 text-[13.5px] text-muted">{t("Sign in to your clinical workspace.")}</p>

          {status === "waking" && <ServerWakeNotice className="mt-5" attempt={attempt || undefined} total={5} onRetry={() => void submit()} />}

          {status === "error" && (
            <Alert variant="error" title={t("Could not sign in")} className="mt-5">
              {errorText}
            </Alert>
          )}

          <form className="mt-6 space-y-4" onSubmit={handleSubmit} noValidate>
            <Input
              id="login-email"
              label={t("Email")}
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder={t("name@hospital.com")}
              icon={Mail}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (errors.email) setErrors((current) => ({ ...current, email: undefined }));
                if (status === "error") setStatus("idle");
              }}
              error={errors.email}
              required
            />

            <PasswordInput
              id="login-password"
              label={t("Password")}
              autoComplete="current-password"
              placeholder={t("Enter your password")}
              icon={Lock}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (errors.password) setErrors((current) => ({ ...current, password: undefined }));
                if (status === "error") setStatus("idle");
              }}
              error={errors.password}
              required
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Checkbox id="login-remember" checked={remember} onChange={setRemember} label={t("Remember me on this device")} />
              <Link to="/forgot-password" className="text-[12.5px] font-medium text-cyan-bright underline-offset-2 hover:underline">
                {t("Forgot password?")}
              </Link>
            </div>

            <Button type="submit" size="lg" fullWidth loading={status === "submitting"} iconRight={status === "submitting" ? undefined : <ArrowRight aria-hidden="true" className="h-4 w-4" />}>
              {status === "submitting" ? t("Signing in") : t("Login")}
            </Button>
          </form>

          {API_MODE && (
            <p className="mt-4 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-[11.5px] leading-relaxed text-muted">
              {t("Accounts are created by the clinical administrator. Ask for an account if you do not have one.")}
            </p>
          )}

          <p className="mt-6 text-center text-[13px] text-muted">
            {t("New to Physio Monitor AI?")}{" "}
            <Link to="/register" className="font-semibold text-cyan-bright underline-offset-2 hover:underline">
              {t("Create an account")}
            </Link>
          </p>
        </div>
      )}
    </AuthLayout>
  );
}
