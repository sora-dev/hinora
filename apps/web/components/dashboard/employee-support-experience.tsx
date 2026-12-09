"use client";

import { useRouter } from "next/navigation";
import { Headphones } from "lucide-react";
import DashboardShell from "./dashboard-shell";
import { ItSupportDialog } from "./it-support-dialog";

export default function EmployeeSupportExperience() {
  const router = useRouter();

  function close() {
    router.push("/employee/dashboard");
  }

  return (
    <DashboardShell variant="employee">
      <div className="px-4 py-5 md:px-5">
        <div className="mb-5">
          <h1 className="text-[2rem] font-extrabold leading-tight text-slate-900">Help &amp; Support</h1>
          <p className="mt-1 text-sm text-slate-500">Contact your IT Support team for help with Hinora.</p>
        </div>

        <div className="rounded-[20px] border border-slate-200 bg-white px-6 py-14 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--color-active-menu)_12%,white)] text-[var(--color-active-menu)]">
            <Headphones className="h-7 w-7" />
          </div>
          <h2 className="mt-5 text-xl font-bold text-slate-900">Contact your IT Support</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-500">
            Use the ticketing system for access, devices, or issues that Hinora cannot resolve in-app.
          </p>
        </div>
      </div>
      <ItSupportDialog open onClose={close} />
    </DashboardShell>
  );
}
