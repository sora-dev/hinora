"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  Bot,
  BookOpenText,
  CircleHelp,
  Search,
  UserPlus,
  X,
} from "lucide-react";
import { useHinoraAiAssistantEnabled } from "../../lib/system-settings";
import { ItSupportDialog } from "./it-support-dialog";
import { getAskHinoraHref, isNavItemActive, type NavItem } from "./navigation";
import { useResolvedNavVariant, useSidebarPermissions } from "./use-sidebar-permissions";

type CommandItem = {
  id: string;
  title: string;
  description: string;
  href?: string;
  action?: "support";
  section: "Navigation" | "Quick Actions";
  keywords: string[];
  Icon: LucideIcon;
};

const NAV_DESCRIPTIONS: Record<string, string> = {
  "/admin/dashboard": "Open the admin overview, insights, and approvals.",
  "/employee/dashboard": "Open your dashboard and personal policy workspace.",
  "/admin/policy-library": "Browse and read policies in the admin library.",
  "/employee/policy-library": "Browse and read policies assigned to you.",
  "/admin/policy-management": "Upload and organize policy documents.",
  "/admin/policy-assignments": "Assign policies to people, roles, and departments.",
  "/admin/categories": "Manage the category tree and policy groups.",
  "/admin/compliance": "Review organization-wide acknowledgement and assessment status.",
  "/employee/compliance": "See your tasks, acknowledgements, and certificates.",
  "/admin/assessments": "Build and edit policy assessments.",
  "/admin/reports": "Open live reports and catalog charts.",
  "/admin/users": "Create, edit, or lock user accounts.",
  "/admin/departments": "Manage departments.",
  "/employee/departments": "Browse organization departments.",
  "/admin/locations": "Manage locations.",
  "/employee/locations": "Browse organization locations.",
  "/admin/roles-permissions": "Open the roles design screen and permission matrix.",
  "/admin/audit-logs": "Review signed-in activity and system events.",
  "/admin/profile": "Manage your personal information and appearance.",
  "/employee/profile": "Manage your personal information and appearance.",
  "/admin/settings": "Open organization settings.",
  "/employee/bookmarks": "Open policies you saved for later.",
  "/employee/notifications": "Open your inbox.",
  "/admin/notifications": "Open your inbox.",
};

function matchesCommand(item: CommandItem, query: string) {
  if (!query) {
    return true;
  }

  const normalizedQuery = query.trim().toLowerCase();
  const haystack = [item.title, item.description, ...item.keywords].join(" ").toLowerCase();
  return haystack.includes(normalizedQuery);
}

function navCommand(item: NavItem): CommandItem {
  return {
    id: `nav:${item.href}`,
    title: item.label,
    description: NAV_DESCRIPTIONS[item.href] ?? `Open ${item.label}.`,
    href: item.href,
    section: "Navigation",
    keywords: [item.label, item.moduleKey ?? "", item.href.replaceAll("/", " ")],
    Icon: item.Icon,
  };
}

export default function GlobalCommandBar({
  placeholder,
  className,
}: {
  placeholder: string;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const assistantEnabled = useHinoraAiAssistantEnabled();
  const variant = useResolvedNavVariant(pathname?.startsWith("/admin") ? "admin" : "employee");
  const { sections, hasAdminPortalAccess } = useSidebarPermissions(
    undefined,
    pathname?.startsWith("/admin") ? "admin" : "employee",
  );
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const commandItems = useMemo(() => {
    const navigation = sections.flatMap((section) => section.items.map(navCommand));
    const libraryHref =
      navigation.find((item) => item.href?.includes("/policy-library"))?.href ??
      (hasAdminPortalAccess ? "/admin/policy-library" : "/employee/policy-library");
    const canCreateUsers = navigation.some((item) => item.href === "/admin/users");

    const quickActions: CommandItem[] = [];

    if (assistantEnabled) {
      quickActions.push({
        id: "ask-hinora",
        title: "Ask Hinora",
        description: "Search policies with the Hinora assistant.",
        href: getAskHinoraHref(variant),
        section: "Quick Actions",
        keywords: ["ask", "ai", "hinora", "assistant", "policy search"],
        Icon: Bot,
      });
    }

    quickActions.push({
      id: "browse-policies",
      title: "Browse Policies",
      description: "Open the policy library.",
      href: libraryHref,
      section: "Quick Actions",
      keywords: ["policies", "browse", "manuals", "documents", "library"],
      Icon: BookOpenText,
    });

    if (canCreateUsers) {
      quickActions.push({
        id: "create-user",
        title: "Create User",
        description: "Go to User Management and create a new account.",
        href: "/admin/users",
        section: "Quick Actions",
        keywords: ["create", "add", "new user", "invite"],
        Icon: UserPlus,
      });
    }

    quickActions.push({
      id: "help",
      title: "Help & Support",
      description: "Contact IT Support or open the ticketing system.",
      action: "support",
      section: "Quick Actions",
      keywords: ["help", "support", "guide", "assistance", "ticket", "it"],
      Icon: CircleHelp,
    });

    return [...navigation, ...quickActions];
  }, [assistantEnabled, hasAdminPortalAccess, sections, variant]);

  const filteredCommands = useMemo(() => {
    const filtered = commandItems.filter((item) => matchesCommand(item, query));

    return [...filtered].sort((left, right) => {
      const leftActive = left.href && isNavItemActive(left.href, pathname) ? -1 : 0;
      const rightActive = right.href && isNavItemActive(right.href, pathname) ? -1 : 0;
      return leftActive - rightActive;
    });
  }, [commandItems, pathname, query]);

  const activeCommand = filteredCommands[activeIndex];

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setIsOpen(true);
        return;
      }

      if (event.key === "Escape" && isOpen) {
        setIsOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    setActiveIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  function closeCommandBar() {
    setIsOpen(false);
    setQuery("");
    setActiveIndex(0);
  }

  function runCommand(command: CommandItem) {
    closeCommandBar();
    if (command.action === "support") {
      setSupportOpen(true);
      return;
    }
    if (command.href) {
      router.push(command.href);
    }
  }

  function handleInputKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (filteredCommands.length === 0) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) => Math.min(filteredCommands.length - 1, current + 1));
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) => Math.max(0, current - 1));
      return;
    }

    if (event.key === "Enter" && activeCommand) {
      event.preventDefault();
      runCommand(activeCommand);
    }
  }

  const groupedCommands = filteredCommands.reduce<Record<string, CommandItem[]>>((groups, item) => {
    groups[item.section] ??= [];
    groups[item.section].push(item);
    return groups;
  }, {});

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={[
          "flex h-[46px] min-w-0 w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 text-left text-slate-400 transition hover:border-[var(--color-active-menu)]/30 hover:bg-slate-50",
          className ?? "",
        ].join(" ")}
      >
        <Search className="h-[18px] w-[18px]" />
        <span className="truncate text-slate-500">{placeholder}</span>
        <span className="ml-auto hidden rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-500 sm:inline-flex">
          ⌘ K
        </span>
      </button>

      {mounted && isOpen
        ? createPortal(
            <div
              className="fixed inset-0 z-[80] bg-slate-950/50 p-4 sm:p-6"
              onClick={closeCommandBar}
            >
          <div
            className="mx-auto mt-[8vh] w-full max-w-2xl overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-[0_24px_80px_rgba(15,23,42,0.28)]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
              <Search className="h-5 w-5 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Search pages and quick actions..."
                className="h-11 min-w-0 flex-1 border-0 bg-transparent text-[0.98rem] text-slate-900 outline-none"
              />
              <button
                type="button"
                onClick={closeCommandBar}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50"
                aria-label="Close command bar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[70vh] overflow-y-auto px-3 py-3">
              {filteredCommands.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
                  <div className="text-sm font-semibold text-slate-700">No results found</div>
                  <p className="mt-1 text-sm text-slate-500">Try a page name like dashboard, users, or profile.</p>
                </div>
              ) : (
                Object.entries(groupedCommands).map(([section, items]) => (
                  <div key={section} className="mb-3 last:mb-0">
                    <div className="px-2 pb-2 text-[0.72rem] font-bold uppercase tracking-[0.16em] text-slate-400">
                      {section}
                    </div>

                    <div className="space-y-2">
                      {items.map((item) => {
                        const commandIndex = filteredCommands.findIndex((command) => command.id === item.id);
                        const isActive = commandIndex === activeIndex;
                        const isCurrent =
                          item.section === "Navigation" && item.href
                            ? isNavItemActive(item.href, pathname)
                            : false;

                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => runCommand(item)}
                            className={`flex w-full items-start gap-3 rounded-2xl border px-3 py-3 text-left transition ${
                              isActive
                                ? "border-blue-200 bg-blue-50"
                                : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                                isActive
                                  ? "bg-[var(--color-active-menu)] text-white"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              <item.Icon className="h-5 w-5" />
                            </span>

                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-2">
                                <span className="truncate text-sm font-bold text-slate-900">{item.title}</span>
                                {isCurrent ? (
                                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[0.68rem] font-bold text-emerald-700">
                                    Current
                                  </span>
                                ) : null}
                              </span>
                              <span className="mt-1 block text-sm text-slate-500">{item.description}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
              <span>Results match the pages in your sidebar.</span>
              <span className="hidden sm:inline">Enter to open · ↑ ↓ to move · Esc to close</span>
            </div>
          </div>
            </div>,
            document.body,
          )
        : null}

      {mounted
        ? createPortal(
            <ItSupportDialog open={supportOpen} onClose={() => setSupportOpen(false)} />,
            document.body,
          )
        : null}
    </>
  );
}
