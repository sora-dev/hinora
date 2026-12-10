"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { API_BASE_URL } from "../../lib/api-base-url";
import { NotFoundScreen } from "../not-found-screen";
import { getHinoraSession } from "./session";

type PortalAccessGateProps = {
  children: ReactNode;
  requiredPortal: "admin" | "employee";
};

type GateState = "checking" | "signed-out" | "allowed" | "not-found";

export function PortalAccessGate({ children, requiredPortal }: PortalAccessGateProps) {
  const router = useRouter();
  const [state, setState] = useState<GateState>("checking");
  const [homeHref, setHomeHref] = useState("/employee/dashboard");

  useEffect(() => {
    const session = getHinoraSession();
    if (!session?.accessToken) {
      setState("signed-out");
      router.replace("/");
      return;
    }

    const employeeHome = session.redirectTo?.startsWith("/employee")
      ? session.redirectTo
      : "/employee/dashboard";
    const adminHome = session.redirectTo?.startsWith("/admin")
      ? session.redirectTo
      : "/admin/dashboard";

    if (requiredPortal === "employee") {
      setHomeHref(employeeHome);
      setState("allowed");
      return;
    }

    if (session.role === "ADMIN") {
      setHomeHref(adminHome);
      setState("allowed");
      return;
    }

    setHomeHref(employeeHome);
    let cancelled = false;

    async function resolvePortal() {
      try {
        const response = await fetch(`${API_BASE_URL}/roles-permissions/sidebar`);
        const payload = (await response.json().catch(() => null)) as {
          portal?: "admin" | "employee";
        } | null;
        if (cancelled) {
          return;
        }
        setState(response.ok && payload?.portal === "admin" ? "allowed" : "not-found");
      } catch {
        if (!cancelled) {
          setState("not-found");
        }
      }
    }

    void resolvePortal();
    return () => {
      cancelled = true;
    };
  }, [requiredPortal, router]);

  if (state === "signed-out" || state === "checking") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--color-background)] text-sm font-medium text-slate-500">
        {state === "signed-out" ? "Redirecting to sign in…" : "Checking access…"}
      </main>
    );
  }

  if (state === "not-found") {
    return (
      <NotFoundScreen
        homeHref={homeHref}
        homeLabel="Back to dashboard"
      />
    );
  }

  return <>{children}</>;
}
