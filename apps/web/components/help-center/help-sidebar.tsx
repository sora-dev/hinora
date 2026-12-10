"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpenText,
  ChevronRight,
  CircleHelp,
  FileText,
  Megaphone,
  Rocket,
  Shield,
} from "lucide-react";
import {
  articlePath,
  articlesForSection,
  helpSections,
  type DocSectionId,
} from "../../lib/help-docs";

const icons = {
  "quick-start": Rocket,
  "user-guide": BookOpenText,
  "admin-guide": Shield,
  faq: CircleHelp,
  "how-to": FileText,
  "release-notes": Megaphone,
} as const;

export function HelpSidebar({
  product,
  activeSection,
}: {
  product: "hinora" | "itrack";
  activeSection?: DocSectionId;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(helpSections.map((section) => [section.id, section.id === activeSection])),
  );

  return (
    <aside className="hidden w-[240px] shrink-0 border-r border-slate-100 lg:block">
      <div className="sticky top-16 max-h-[calc(100vh-4rem)] overflow-y-auto px-3 py-6">
        <Link
          href={`/help/${product}`}
          className="mb-4 flex items-center gap-2 px-2 text-sm font-semibold text-slate-800"
        >
          <FileText className="h-4 w-4 text-slate-400" />
          {product === "hinora" ? "Hinora" : "ITrack"}
        </Link>
        <nav className="space-y-1">
          {helpSections.map((section) => {
            const Icon = icons[section.id];
            const articles = articlesForSection(product, section.id);
            const expanded = open[section.id];
            const sectionActive = pathname === section.href || pathname?.startsWith(`${section.href}/`);
            return (
              <div key={section.id}>
                <button
                  type="button"
                  onClick={() =>
                    setOpen((current) => ({ ...current, [section.id]: !current[section.id] }))
                  }
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm font-medium ${
                    sectionActive ? "text-slate-900" : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="flex-1">{section.title}</span>
                  <ChevronRight
                    className={`h-3.5 w-3.5 text-slate-400 transition ${expanded ? "rotate-90" : ""}`}
                  />
                </button>
                {expanded ? (
                  <ul className="mb-2 ml-4 border-l border-slate-100 pl-3">
                    {articles.map((article) => {
                      const href = articlePath(article);
                      const active = pathname === href;
                      return (
                        <li key={href}>
                          <Link
                            href={href}
                            className={`block rounded-r-lg px-2 py-1.5 text-[13px] leading-5 ${
                              active
                                ? "bg-violet-50 font-semibold text-violet-700"
                                : "text-slate-500 hover:text-slate-800"
                            }`}
                          >
                            {article.title}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
