"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Wrench } from "lucide-react";
import { getApiBaseUrl } from "../../lib/api-base-url";
import { useMaintenanceModeEnabled } from "../../lib/system-settings";
import { getHinoraSession } from "./session";

const sessionStorageKey = "hinora_session";

function sessionIsAdmin() {
  return getHinoraSession()?.role === "ADMIN";
}

export default function EmployeeMaintenanceGate({ children }: { children: ReactNode }) {
  const maintenanceOn = useMaintenanceModeEnabled();
  const [ready, setReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    setIsAdmin(sessionIsAdmin());
    setReady(true);
  }, []);

  if (!ready) {
    return null;
  }

  if (!maintenanceOn || isAdmin) {
    return <>{children}</>;
  }

  return <EmployeeMaintenanceScreen />;
}

function EmployeeMaintenanceScreen() {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    const session = getHinoraSession();
    const apiBaseUrl = getApiBaseUrl();
    if (session?.userId && apiBaseUrl) {
      try {
        await fetch(`${apiBaseUrl}/auth/logout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: session.userId,
            sessionId: session.sessionId,
          }),
          keepalive: true,
        });
      } catch {
        // Local sign-out should still continue.
      }
    }

    window.localStorage.removeItem(sessionStorageKey);
    router.push("/");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f7fb] px-6 py-12">
      <section className="w-full max-w-lg rounded-[28px] border border-slate-200 bg-white p-8 text-center shadow-[0_24px_80px_-48px_rgba(15,23,42,0.45)] sm:p-10">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
          <Wrench className="h-7 w-7" />
        </span>
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900">
          Hinora is under maintenance
        </h1>
        <p className="mt-3 text-[0.95rem] leading-6 text-slate-500">
          Employee access is paused while administrators update the platform. Please check back
          shortly.
        </p>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          disabled={signingOut}
          className="mt-8 inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
        >
          <LogOut className="h-4 w-4" />
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </section>
    </main>
  );
}
