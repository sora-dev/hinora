"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { HelpHeader } from "../../components/help-center/help-header";

export default function HelpLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isHome = pathname === "/help";

  return (
    <div className="min-h-screen bg-[#fbfcff] text-slate-900">
      <HelpHeader showSearch={!isHome} />
      {children}
    </div>
  );
}
