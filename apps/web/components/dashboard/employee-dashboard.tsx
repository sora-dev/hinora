"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  BookMarked,
  BookOpenText,
  Bot,
  Bookmark,
  ChevronRight,
  Download,
  Headphones,
  Home,
  Megaphone,
  Search,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { API_BASE_URL } from "../../lib/api-base-url";
import { useHinoraAiAssistantEnabled } from "../../lib/system-settings";
import { relativeTime } from "../inbox/inbox-data";
import { ContinueReadingPanel } from "./continue-reading-panel";
import DashboardShell from "./dashboard-shell";
import EmployeeAskHinoraHero from "./employee-ask-hinora-hero";
import { ItSupportButton } from "./it-support-dialog";
import { DashboardPanel, DashboardStatCard } from "./primitives";

type PendingTone = "overdue" | "soon" | "open";

type EmployeeOverview = {
  generatedAt: string;
  user: { firstName: string; fullName: string; roleTitle: string };
  stats: {
    policiesAvailable: number;
    pendingAcknowledgments: number;
    bookmarks: number;
    openedThisMonth: number;
  };
  recentlyUpdated: Array<{ policyId: string; title: string; updatedAt: string }>;
  pendingAcknowledgments: Array<{
    policyId: string;
    title: string;
    dueAt: string;
    dueLabel: string;
    badge: string;
    tone: PendingTone;
  }>;
  announcements: Array<{
    id: string;
    title: string;
    body: string;
    createdAt: string;
    policyId: string | null;
    postedBy: string;
  }>;
};

const numberFormat = new Intl.NumberFormat("en-US");
const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
});

const TONE: Record<PendingTone, { icon: string; badge: string; Icon: LucideIcon }> = {
  overdue: {
    icon: "bg-red-50 text-[var(--color-error)]",
    badge: "bg-red-50 text-[var(--color-error)]",
    Icon: ShieldCheck,
  },
  soon: {
    icon: "bg-amber-50 text-[var(--color-warning)]",
    badge: "bg-amber-50 text-[var(--color-warning)]",
    Icon: BookOpenText,
  },
  open: {
    icon: "bg-blue-50 text-[var(--color-active-menu)]",
    badge: "bg-blue-50 text-[var(--color-active-menu)]",
    Icon: Home,
  },
};

function greetingFor(name: string) {
  const hour = new Date().getHours();
  const part = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return `${part}, ${name}`;
}

function EmptyRow({ children }: { children: string }) {
  return <p className="m-0 py-6 text-center text-sm text-slate-500">{children}</p>;
}

export default function EmployeeDashboard() {
  const [overview, setOverview] = useState<EmployeeOverview | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const assistantEnabled = useHinoraAiAssistantEnabled();

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch(`${API_BASE_URL}/dashboard/employee`);
        const payload = (await response.json().catch(() => null)) as
          | { data?: EmployeeOverview; message?: string }
          | null;
        if (!response.ok || !payload?.data) {
          throw new Error(payload?.message || "Unable to load the employee dashboard.");
        }
        if (!cancelled) setOverview(payload.data);
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Unable to load the employee dashboard.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const greeting = greetingFor(overview?.user.firstName || "there");
  const stats = overview?.stats;
  const quickActions = useMemo(
    () =>
      [
        { label: "Browse Policies", href: "/employee/policy-library", Icon: Search },
        assistantEnabled
          ? { label: "Ask AI", href: "/employee/ask-hinora", Icon: Bot }
          : null,
        { label: "Listen to Policy", href: "/employee/policy-library", Icon: Headphones },
        { label: "Download PDF", href: "/employee/policy-library", Icon: Download },
        { label: "My Bookmarks", href: "/employee/bookmarks", Icon: Bookmark },
      ].filter((item): item is { label: string; href: string; Icon: LucideIcon } => item !== null),
    [assistantEnabled],
  );

  return (
    <DashboardShell
      variant="employee"
      searchPlaceholder="Search policies, manuals, or ask Hinora..."
    >
      <div className="px-4 py-4 md:px-5">
        <section className="mb-3">
          <h1 className="text-[2rem] font-extrabold leading-tight text-slate-900">{greeting} 👋</h1>
          <p className="mt-1 text-slate-500">Welcome back to Hinora. Ask, read, learn.</p>
        </section>

        {loading ? <p className="mb-3 text-sm text-slate-500">Loading your dashboard…</p> : null}
        {error ? (
          <p className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-[var(--color-error)]">
            {error}
          </p>
        ) : null}

        <EmployeeAskHinoraHero />

        <section className="mb-3 grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
          <StatLink
            href="/employee/policy-library"
            title="Policies Available"
            value={stats ? numberFormat.format(stats.policiesAvailable) : "—"}
            detail="Assigned published policies"
            tone="bg-blue-50 text-[var(--color-active-menu)]"
            Icon={BookOpenText}
          />
          <StatLink
            href="/employee/compliance"
            title="Pending Acknowledgments"
            value={stats ? numberFormat.format(stats.pendingAcknowledgments) : "—"}
            detail="Policies to acknowledge"
            tone="bg-amber-50 text-[var(--color-warning)]"
            Icon={ShieldCheck}
          />
          <StatLink
            href="/employee/bookmarks"
            title="Bookmarked Policies"
            value={stats ? numberFormat.format(stats.bookmarks) : "—"}
            detail="Saved for later"
            tone="bg-emerald-50 text-[var(--color-success)]"
            Icon={BookMarked}
          />
          <StatLink
            href="/employee/policy-library"
            title="Opened This Month"
            value={stats ? numberFormat.format(stats.openedThisMonth) : "—"}
            detail="Policies you opened"
            tone="bg-violet-50 text-[var(--color-ai-accent)]"
            Icon={Headphones}
          />
        </section>

        <section className="mb-3 grid gap-3 2xl:grid-cols-3">
          <ContinueReadingPanel />

          <DashboardPanel
            title="Recently Updated Policies"
            action="View all"
            href="/employee/policy-library"
            className="rounded-2xl"
          >
            {overview && overview.recentlyUpdated.length === 0 ? (
              <EmptyRow>No assigned policies yet.</EmptyRow>
            ) : (
              <ul className="space-y-3.5">
                {(overview?.recentlyUpdated ?? []).map((item) => (
                  <li key={item.policyId}>
                    <Link
                      href={`/employee/policy-library/${item.policyId}`}
                      className="flex items-start gap-3"
                    >
                      <span className="inline-flex rounded-full bg-emerald-50 px-2 py-1 text-[0.7rem] font-extrabold text-[var(--color-success)]">
                        NEW
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="m-0 text-[0.95rem] font-semibold text-slate-900">{item.title}</h3>
                        <p className="m-0 text-[0.8rem] text-slate-500">
                          Updated on {dateFormat.format(new Date(item.updatedAt))}
                        </p>
                      </div>
                      <ChevronRight className="h-5 w-5 text-slate-400" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </DashboardPanel>

          <DashboardPanel
            title="My Pending Acknowledgments"
            action="View all"
            href="/employee/compliance"
            className="rounded-2xl"
          >
            {overview && overview.pendingAcknowledgments.length === 0 ? (
              <EmptyRow>You are caught up on acknowledgments.</EmptyRow>
            ) : (
              <ul className="space-y-3.5">
                {(overview?.pendingAcknowledgments ?? []).map((item) => {
                  const presentation = TONE[item.tone] ?? TONE.open;
                  const Icon = presentation.Icon;
                  return (
                    <li key={item.policyId}>
                      <Link
                        href={`/employee/policy-library/${item.policyId}`}
                        className="flex items-start gap-3"
                      >
                        <span
                          className={`mt-0.5 flex h-11 w-11 items-center justify-center rounded-xl ${presentation.icon}`}
                        >
                          <Icon className="h-5 w-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="m-0 text-[0.95rem] font-semibold text-slate-900">{item.title}</h3>
                          <p className="m-0 text-[0.8rem] text-slate-500">{item.dueLabel}</p>
                        </div>
                        <span
                          className={`inline-flex shrink-0 rounded-full px-2 py-1 text-[0.7rem] font-extrabold ${presentation.badge}`}
                        >
                          {item.badge}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </DashboardPanel>
        </section>

        <section className="grid gap-3 2xl:grid-cols-[1.12fr_1.3fr_0.9fr]">
          <DashboardPanel
            title="Recent Announcements"
            action="View all"
            href="/employee/notifications"
            className="rounded-2xl"
          >
            {overview && overview.announcements.length === 0 ? (
              <EmptyRow>No announcements in your inbox yet.</EmptyRow>
            ) : (
              <ul className="space-y-4">
                {(overview?.announcements ?? []).map((item) => (
                  <li key={item.id}>
                    <Link
                      href={
                        item.policyId
                          ? `/employee/policy-library/${item.policyId}`
                          : "/employee/notifications"
                      }
                      className="flex items-start gap-3"
                    >
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                        <Megaphone className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="m-0 text-[0.95rem] font-semibold text-slate-900">{item.title}</h3>
                        {item.body ? (
                          <p className="m-0 line-clamp-2 text-[0.8rem] text-slate-500">{item.body}</p>
                        ) : null}
                        <span className="mt-2.5 block text-[0.78rem] text-slate-400">
                          {relativeTime(item.createdAt)} · Posted by {item.postedBy}
                        </span>
                      </div>
                      <ChevronRight className="h-5 w-5 text-slate-400" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </DashboardPanel>

          <DashboardPanel title="Quick Actions" className="rounded-2xl">
            <div className="grid gap-2.5 sm:grid-cols-3 xl:grid-cols-5">
              {quickActions.map((action) => {
                const Icon = action.Icon;
                return (
                  <Link
                    key={action.label}
                    href={action.href}
                    className="flex flex-col items-center gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3.5 text-center text-[0.8rem] font-bold text-slate-700"
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 text-[var(--color-ai-accent)]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span>{action.label}</span>
                  </Link>
                );
              })}
            </div>
          </DashboardPanel>

          <article className="rounded-2xl border border-slate-200 bg-white p-[18px] shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h2 className="text-[1.2rem] font-bold text-slate-900">Need Help?</h2>
            <p className="mt-2 text-slate-500">
              Can&apos;t find what you&apos;re looking for? Our support team is here to help.
            </p>
            <ItSupportButton className="mt-4 inline-flex h-[46px] w-full items-center justify-center rounded-xl bg-gradient-to-r from-[var(--color-active-menu)] to-[var(--color-hover)] font-extrabold text-white">
              Contact Support
            </ItSupportButton>
          </article>
        </section>

        <footer className="flex flex-col gap-2 px-1 pt-4 text-[0.8rem] text-slate-400 md:flex-row md:items-center md:justify-between">
          <span>© {new Date().getFullYear()} Hinora. All rights reserved.</span>
          <span>Hinora AI Policy Library &amp; Knowledge Management System</span>
        </footer>
      </div>
    </DashboardShell>
  );
}

function StatLink({
  href,
  title,
  value,
  detail,
  tone,
  Icon,
}: {
  href: string;
  title: string;
  value: string;
  detail: string;
  tone: string;
  Icon: LucideIcon;
}) {
  return (
    <Link href={href} className="block">
      <DashboardStatCard
        title={title}
        value={value}
        detail={detail}
        Icon={Icon}
        iconClassName={tone}
        trailing={<ChevronRight className="h-5 w-5 text-slate-400" />}
        className="rounded-2xl"
      />
    </Link>
  );
}
