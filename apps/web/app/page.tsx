"use client";

import type { ComponentProps } from "react";
import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Bot,
  Building2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  UserCog,
  UserRound,
} from "lucide-react";
import { getApiBaseUrl } from "../lib/api-base-url";
import { collectDeviceClientInfo } from "../lib/device-info";
import {
  applyDisplayPreferences,
  loadLastProfilePreferences,
  loadProfilePreferences,
  rememberPrefsUser,
} from "../lib/profile-preferences";
import { useLightSidebar } from "../lib/use-light-sidebar";
import { getHinoraSession } from "../components/dashboard/session";

const testAccounts = [
  {
    label: "Admin",
    email: "admin@hinora.com",
    password: "admin123",
    Icon: UserCog,
  },
  {
    label: "Employee",
    email: "employee@hinora.com",
    password: "employe123",
    Icon: UserRound,
  },
  {
    label: "Manager",
    email: "maria.santos@hinora.com",
    password: "TempPass123!",
    Icon: UserRound,
  },
] as const;

const sessionStorageKey = "hinora_session";

type LoginPayload = {
  message?: string;
  mfaRequired?: boolean;
  mfaToken?: string;
  emailHint?: string;
  debugCode?: string;
  accessToken?: string;
  sessionId?: string;
  redirectTo?: string;
  user?: {
    id: string;
    email: string;
    role: string;
    roleTitle: string;
    fullName: string;
  };
};

function finishSignedIn(
  payload: LoginPayload | null,
  rememberMe: boolean,
  router: ReturnType<typeof useRouter>,
) {
  if (!payload?.accessToken || !payload.user || !payload.redirectTo) {
    throw new Error(payload?.message ?? "Unable to finish sign-in.");
  }

  window.localStorage.setItem(
    sessionStorageKey,
    JSON.stringify({
      accessToken: payload.accessToken,
      sessionId: payload.sessionId,
      userId: payload.user.id,
      email: payload.user.email,
      role: payload.user.role,
      roleTitle: payload.user.roleTitle,
      name: payload.user.fullName,
      redirectTo: payload.redirectTo,
      rememberMe,
    }),
  );
  rememberPrefsUser(payload.user.id);
  const cached = loadProfilePreferences(payload.user.id);
  if (cached) {
    applyDisplayPreferences(cached);
  }
  router.push(payload.redirectTo);
}
type LoginFormSubmitEvent = Parameters<NonNullable<ComponentProps<"form">["onSubmit"]>>[0];

function BrandLockup() {
  return (
    <div className="flex items-center gap-4 text-slate-900">
      <div className="relative h-14 w-[214px]">
        <Image
          src="/branding/hinora-logo-colored.png"
          alt="Hinora AI Policy Library"
          fill
          sizes="214px"
          className="object-contain object-left"
          priority
        />
      </div>
    </div>
  );
}

function StatPill({
  icon: Icon,
  label,
  light,
}: {
  icon: typeof ShieldCheck;
  label: string;
  light: boolean;
}) {
  return (
    <li
      className={`flex items-center gap-2 text-sm font-semibold ${light ? "text-slate-800" : "text-white/90"}`}
    >
      <span
        className={`flex h-9 w-9 items-center justify-center rounded-full ${
          light ? "border border-slate-900/10 bg-white/70" : "border border-white/15 bg-white/10"
        }`}
      >
        <Icon className="h-4.5 w-4.5" />
      </span>
      <span>{label}</span>
    </li>
  );
}

export default function Home() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [mfaToken, setMfaToken] = useState("");
  const [emailHint, setEmailHint] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [debugCode, setDebugCode] = useState("");
  const [restoringSession, setRestoringSession] = useState(true);

  const showTestAccounts = process.env.NODE_ENV === "development";
  const helperText = testAccounts.map((account) => `${account.label}: ${account.email} / ${account.password}`);
  const lightHero = useLightSidebar();

  useEffect(() => {
    const cached = loadLastProfilePreferences();
    if (cached) {
      applyDisplayPreferences(cached);
    }

    const session = getHinoraSession();
    if (session?.accessToken) {
      const next =
        session.redirectTo?.trim() ||
        (session.role === "ADMIN" ? "/admin/dashboard" : "/employee/dashboard");
      router.replace(next);
      return;
    }

    setRestoringSession(false);
  }, [router]);

  const handleSubmit = async (event: LoginFormSubmitEvent) => {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMessage("");

    try {
      const apiBaseUrl = getApiBaseUrl();
      console.log("API BASE URL =", apiBaseUrl);
      if (!apiBaseUrl) {
        throw new Error(
          "API URL is not configured. Set NEXT_PUBLIC_API_BASE_URL in Vercel to your Railway URL, then redeploy.",
        );
      }

      const response = await fetch(`${apiBaseUrl}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          password,
          ...collectDeviceClientInfo(),
        }),
      });

      const payload = (await response.json().catch(() => null)) as LoginPayload | null;

      if (!response.ok) {
        throw new Error(payload?.message ?? "Invalid email or password.");
      }

      if (payload?.mfaRequired && payload.mfaToken) {
        setMfaToken(payload.mfaToken);
        setEmailHint(payload.emailHint ?? "");
        setOtpCode("");
        setDebugCode(payload.debugCode ?? "");
        setIsSubmitting(false);
        return;
      }

      finishSignedIn(payload, rememberMe, router);
      return;
    } catch (error: unknown) {
      setIsSubmitting(false);
      setErrorMessage(
        error instanceof Error ? error.message : "Unable to sign in right now.",
      );
    }
  };

  const fillDemoCredentials = (accountIndex: number) => {
    const account = testAccounts[accountIndex];
    setEmail(account.email);
    setPassword(account.password);
    setErrorMessage("");
    setMfaToken("");
    setOtpCode("");
    setDebugCode("");
  };

  const handleVerifyOtp = async (event: LoginFormSubmitEvent) => {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMessage("");

    try {
      const apiBaseUrl = getApiBaseUrl();
      if (!apiBaseUrl) {
        throw new Error("API URL is not configured.");
      }

      const response = await fetch(`${apiBaseUrl}/auth/mfa/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mfaToken,
          code: otpCode,
          ...collectDeviceClientInfo(),
        }),
      });

      const payload = (await response.json().catch(() => null)) as LoginPayload | null;
      if (!response.ok) {
        throw new Error(payload?.message ?? "Invalid verification code.");
      }

      finishSignedIn(payload, rememberMe, router);
    } catch (error: unknown) {
      setIsSubmitting(false);
      setErrorMessage(
        error instanceof Error ? error.message : "Unable to verify that code.",
      );
    }
  };

  const handleResendOtp = async () => {
    setIsSubmitting(true);
    setErrorMessage("");
    try {
      const apiBaseUrl = getApiBaseUrl();
      if (!apiBaseUrl) {
        throw new Error("API URL is not configured.");
      }
      const response = await fetch(`${apiBaseUrl}/auth/mfa/resend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mfaToken }),
      });
      const payload = (await response.json().catch(() => null)) as LoginPayload | null;
      if (!response.ok || !payload?.mfaToken) {
        throw new Error(payload?.message ?? "Unable to send another code.");
      }
      setMfaToken(payload.mfaToken);
      setEmailHint(payload.emailHint ?? emailHint);
      setDebugCode(payload.debugCode ?? "");
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : "Unable to send another code.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (restoringSession) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--color-background)] text-sm font-medium text-slate-500">
        Continuing your session…
      </main>
    );
  }

  return (
    <main className="grid min-h-screen bg-[var(--color-background)] xl:grid-cols-[minmax(360px,48%)_minmax(420px,52%)]">
      <section className="flex items-stretch justify-center bg-gradient-to-b from-slate-50 to-slate-100">
        <div className="flex w-full max-w-[540px] flex-col px-6 py-10 sm:px-10 lg:px-14 lg:py-14">
          <BrandLockup />

          <div className="mt-12 sm:mt-16">
            <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">Welcome back</h1>
            <p className="mt-3 text-base text-slate-500 sm:text-[1.04rem]">
              {mfaToken
                ? `Enter the 6-digit code sent to ${emailHint || "your email"}`
                : "Sign in to continue to your account"}
            </p>
          </div>

          {mfaToken ? (
          <form className="mt-8 flex flex-col gap-5" onSubmit={handleVerifyOtp}>
            <div className="space-y-2.5">
              <label htmlFor="otp" className="text-[0.94rem] font-bold text-slate-800">
                Email code
              </label>
              <input
                id="otp"
                name="otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="Enter 6-digit code"
                maxLength={6}
                value={otpCode}
                onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                className="h-14 w-full rounded-xl border border-slate-300 bg-white/95 px-4 text-center text-2xl tracking-[0.35em] text-slate-900 placeholder:text-base placeholder:tracking-normal placeholder:text-slate-400 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
              />
            </div>
            {debugCode ? (
              <p className="text-sm font-semibold text-amber-700">
                Mail server is not configured yet. Dev code: {debugCode}
              </p>
            ) : null}
            <button
              className="inline-flex h-14 items-center justify-center rounded-xl bg-gradient-to-r from-[var(--color-active-menu)] to-[var(--color-hover)] font-extrabold tracking-[0.04em] text-white shadow-[0_16px_32px_color-mix(in_srgb,var(--color-active-menu)_28%,transparent)] transition hover:-translate-y-0.5"
              type="submit"
            >
              {isSubmitting ? "VERIFYING..." : "VERIFY CODE"}
            </button>
            {errorMessage ? <p className="-mt-1 text-sm font-semibold text-red-600">{errorMessage}</p> : null}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                className="text-[0.94rem] font-semibold text-[var(--color-active-menu)]"
                onClick={() => void handleResendOtp()}
                disabled={isSubmitting}
              >
                Resend code
              </button>
              <button
                type="button"
                className="text-[0.94rem] font-semibold text-slate-500"
                onClick={() => {
                  setMfaToken("");
                  setOtpCode("");
                  setDebugCode("");
                  setErrorMessage("");
                }}
              >
                Back to sign in
              </button>
            </div>
          </form>
          ) : (
          <form className="mt-8 flex flex-col gap-5" onSubmit={handleSubmit}>
            <div className="space-y-2.5">
              <label htmlFor="email" className="text-[0.94rem] font-bold text-slate-800">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="Enter your email address"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  className="h-14 w-full rounded-xl border border-slate-300 bg-white/95 pl-11 pr-4 text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <label htmlFor="password" className="text-[0.94rem] font-bold text-slate-800">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  className="h-14 w-full rounded-xl border border-slate-300 bg-white/95 pl-11 pr-12 text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
                />
                <button
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-600"
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((current) => !current)}
                >
                  {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label htmlFor="remember-me" className="inline-flex cursor-pointer items-center gap-2.5 text-[0.96rem] font-semibold text-slate-700">
                <input
                  id="remember-me"
                  name="rememberMe"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(event) => setRememberMe(event.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[var(--color-active-menu)] focus:ring-[color-mix(in_srgb,var(--color-active-menu)_20%,transparent)]"
                />
                <span>Remember Me</span>
              </label>

              <a href="#forgot-password" className="text-[0.94rem] font-semibold text-[var(--color-active-menu)]">
                Forgot Password?
              </a>
            </div>

            <button
              className="inline-flex h-14 items-center justify-center rounded-xl bg-gradient-to-r from-[var(--color-active-menu)] to-[var(--color-hover)] font-extrabold tracking-[0.04em] text-white shadow-[0_16px_32px_color-mix(in_srgb,var(--color-active-menu)_28%,transparent)] transition hover:-translate-y-0.5"
              type="submit"
            >
              {isSubmitting ? "SIGNING IN..." : "SIGN IN"}
            </button>

            {errorMessage ? <p className="-mt-1 text-sm font-semibold text-red-600">{errorMessage}</p> : null}

            {showTestAccounts ? (
            <div className="rounded-2xl border border-slate-200 bg-white/80 p-4">
              <div className="mb-3 flex flex-col gap-1">
                <strong className="text-[0.98rem] text-slate-800">Test Access</strong>
                <span className="text-[0.82rem] leading-6 text-slate-500">Local development only. These accounts are not shown in production.</span>
              </div>

              <ul className="space-y-2.5">
                {testAccounts.map((account, index) => {
                  const Icon = account.Icon;

                  return (
                    <li
                      key={account.email}
                      className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-10 w-10 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--color-active-menu)_12%,white)] text-[var(--color-active-menu)]">
                          <Icon className="h-5 w-5" />
                        </span>
                        <div>
                          <strong className="block text-[0.92rem] text-slate-900">{account.label}</strong>
                          <span className="mt-1 block text-[0.82rem] text-slate-500">{account.email}</span>
                          <code className="mt-1.5 block text-[0.8rem] font-bold text-[var(--color-active-menu)]">{account.password}</code>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="inline-flex h-10 min-w-[76px] items-center justify-center rounded-xl border border-slate-200 bg-[color-mix(in_srgb,var(--color-active-menu)_10%,white)] px-4 font-semibold text-[var(--color-active-menu)] transition hover:brightness-95"
                        onClick={() => fillDemoCredentials(index)}
                      >
                        Use
                      </button>
                    </li>
                  );
                })}
              </ul>

              <p className="mt-3 text-[0.82rem] leading-6 text-slate-500">{helperText.join(" | ")}</p>
              <p className="mt-2 text-[0.8rem] leading-6 text-slate-400">
                Inactive and locked accounts remain blocked by the real login rules.
              </p>
            </div>
            ) : null}

            <div className="flex items-center gap-4 text-slate-300" aria-hidden="true">
              <span className="h-px flex-1 bg-current" />
              <strong className="text-sm tracking-[0.2em] text-slate-400">OR</strong>
              <span className="h-px flex-1 bg-current" />
            </div>

            <button
              className="inline-flex h-14 items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white/85 font-bold text-slate-700 transition hover:-translate-y-0.5 hover:bg-white"
              type="button"
            >
              <Building2 className="h-[18px] w-[18px]" />
              <span>Sign in with SSO</span>
            </button>
          </form>
          )}

          <p className="mt-8 text-sm text-slate-500">© 2026 Hinora. All rights reserved.</p>
        </div>
      </section>

      <section
        className={`relative hidden overflow-hidden xl:flex ${
          lightHero
            ? "bg-[linear-gradient(180deg,var(--color-sidebar)_0%,var(--color-sidebar-end)_100%)]"
            : "bg-[radial-gradient(circle_at_top_right,rgba(37,99,235,0.16),transparent_22%),linear-gradient(180deg,var(--color-sidebar)_0%,var(--color-sidebar-end)_100%)]"
        }`}
      >
        {lightHero ? null : (
          <>
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_15%,rgba(37,99,235,0.18),transparent_18%),radial-gradient(circle_at_88%_33%,rgba(29,78,216,0.18),transparent_8%),radial-gradient(circle_at_95%_68%,rgba(124,58,237,0.16),transparent_12%)]" />
            <div className="absolute -bottom-28 left-0 right-0 h-[340px] bg-[radial-gradient(ellipse_at_bottom,rgba(37,99,235,0.32),transparent_58%)]" />
          </>
        )}
        <div
          className={`absolute -bottom-8 left-[-8%] h-56 w-[78%] rounded-[100%] ${lightHero ? "border border-slate-900/10" : "border border-white/15"}`}
        />
        <div
          className={`absolute -bottom-16 right-[-5%] h-64 w-[72%] rounded-[100%] ${lightHero ? "border border-slate-900/8" : "border border-white/10"}`}
        />
        <div className="relative z-10 flex w-full flex-col items-center justify-center px-12 py-16 text-center">
          <div className="flex h-36 w-36 items-center justify-center rounded-[32px] border-4 border-white/85 bg-white/95 shadow-[0_30px_70px_rgba(2,12,45,0.18)]">
            <div className="relative h-24 w-24">
              <Image
                src="/branding/hinora-logo-icon.png"
                alt="Rural Bank of Hinora"
                fill
                sizes="96px"
                className="object-contain"
                priority
              />
            </div>
          </div>

          <div className="mt-7">
            <p className={`text-lg tracking-[0.35em] ${lightHero ? "text-slate-600" : "text-white/90"}`}>
              RURAL BANK OF
            </p>
            <h2
              className={`mt-2 text-7xl font-semibold tracking-wide ${lightHero ? "text-slate-900" : "text-white"}`}
            >
              HINORA
            </h2>
            <p className={`mt-6 text-xl ${lightHero ? "text-amber-700" : "text-amber-300"}`}>
              AI-powered policy compliance
            </p>
          </div>

          <div className={`mt-8 h-px w-full max-w-[420px] ${lightHero ? "bg-slate-900/15" : "bg-white/20"}`} />

          <div className="mt-8">
            <span
              className={`text-sm uppercase tracking-[0.28em] ${lightHero ? "text-slate-500" : "text-white/70"}`}
            >
              Powered by
            </span>
            <div className="mt-4 flex items-center justify-center">
              <div className="relative h-16 w-[260px]">
                <Image
                  src={lightHero ? "/branding/hinora-logo-colored-lockup.png" : "/branding/hinora-logo-white-lockup.png"}
                  alt="Hinora AI Policy Library"
                  fill
                  sizes="260px"
                  className="object-contain"
                  priority
                />
              </div>
            </div>
            <p className={`mt-4 text-lg ${lightHero ? "text-slate-700" : "text-white/85"}`}>
              AI Policy Library &amp; Knowledge Management System
            </p>
          </div>

          <ul className="mt-10 flex flex-wrap items-center justify-center gap-5">
            <StatPill icon={ShieldCheck} label="Secure" light={lightHero} />
            <StatPill icon={BadgeCheck} label="Compliant" light={lightHero} />
            <StatPill icon={Bot} label="Intelligent" light={lightHero} />
          </ul>
        </div>
      </section>
    </main>
  );
}
