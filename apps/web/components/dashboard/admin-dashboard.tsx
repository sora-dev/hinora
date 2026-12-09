"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  BadgeCheck,
  Bot,
  CalendarDays,
  CircleCheckBig,
  ClipboardList,
  Database,
  Files,
  HardDrive,
  MessageSquareText,
  SquareStack,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { API_BASE_URL } from "../../lib/api-base-url";
import { relativeTime } from "../inbox/inbox-data";
import DashboardShell from "./dashboard-shell";
import { DashboardPanel, DashboardStatCard } from "./primitives";

type HealthBadge = "Healthy" | "Warning" | "Not configured" | "Success" | "Running" | "Failed" | "None";

type AdminOverview = {
  generatedAt: string;
  stats: {
    policies: { total: number; published: number; trendPct: number };
    users: { total: number; active: number; trendPct: number };
    acknowledgement: {
      ratePct: number;
      completed: number;
      pending: number;
      assigned: number;
      trendPct: number;
    };
    reads: { today: number; last30Days: number; trendPct: number };
  };
  policyStatus: Array<{ status: string; label: string; count: number; percent: number }>;
  mostRead: Array<{ policyId: string; title: string; readers: number }>;
  readTrend: Array<{ date: string; label: string; count: number }>;
  activity: Array<{ id: string; at: string; action: string; text: string }>;
  approvals: Array<{ id: string; title: string; meta: string; at: string; status: string }>;
  health: {
    database: { label: string; meta: string; badge: HealthBadge };
    ai: { label: string; meta: string; badge: HealthBadge };
    storage: { label: string; meta: string; badge: HealthBadge };
    backup: { label: string; meta: string; badge: HealthBadge };
    uptime: { label: string; meta: string; badge: HealthBadge };
  };
};

const STATUS_COLOR: Record<string, string> = {
  PUBLISHED: "#2563EB",
  UNDER_REVIEW: "#F59E0B",
  DRAFT: "#7C3AED",
  ARCHIVED: "#CBD5E1",
};

const numberFormat = new Intl.NumberFormat("en-US");

export default function AdminDashboard() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch(`${API_BASE_URL}/dashboard/admin`);
        const payload = (await response.json().catch(() => null)) as { data?: AdminOverview; message?: string } | null;
        if (!response.ok || !payload?.data) {
          throw new Error(payload?.message || "Unable to load the admin dashboard.");
        }
        if (!cancelled) setOverview(payload.data);
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Unable to load the admin dashboard.");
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

  const todayLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(overview ? new Date(overview.generatedAt) : new Date());

  return (
    <DashboardShell
      variant="admin"
      searchPlaceholder="Search policies, users, documents, or ask Hinora..."
    >
      <div className="px-4 py-5 md:px-5">
        <div className="mb-4 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h1 className="text-[2rem] font-extrabold leading-tight text-slate-900">Admin Dashboard</h1>
            <p className="mt-1 text-slate-500">Overview of system, users, policies, and activity.</p>
          </div>
          <div className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 font-semibold text-slate-700">
            <CalendarDays className="h-4 w-4" />
            <span>{todayLabel}</span>
          </div>
        </div>

        {loading ? <p className="text-sm text-slate-500">Loading live totals…</p> : null}
        {error ? (
          <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-[var(--color-error)]">
            {error}
          </p>
        ) : null}

        {overview ? <OverviewBody overview={overview} /> : null}

        <footer className="flex flex-col gap-2 px-1 pt-5 text-[0.82rem] text-slate-400 md:flex-row md:items-center md:justify-between">
          <span>© {new Date().getFullYear()} Hinora. All rights reserved.</span>
          <span>Hinora v1.0.0</span>
        </footer>
      </div>
    </DashboardShell>
  );
}

function OverviewBody({ overview }: { overview: AdminOverview }) {
  const { stats } = overview;
  const cards = [
    {
      title: "Total Policies",
      value: numberFormat.format(stats.policies.total),
      detail: `Published: ${numberFormat.format(stats.policies.published)}`,
      trend: stats.policies.trendPct,
      tone: "bg-[var(--color-active-menu)] text-white",
      Icon: Files,
    },
    {
      title: "Total Users",
      value: numberFormat.format(stats.users.total),
      detail: `Active: ${numberFormat.format(stats.users.active)}`,
      trend: stats.users.trendPct,
      tone: "bg-[var(--color-success)] text-white",
      Icon: Users,
    },
    {
      title: "Acknowledgment Rate",
      value: formatPercent(stats.acknowledgement.ratePct),
      detail:
        stats.acknowledgement.assigned === 0
          ? "No active assignments"
          : `Completed: ${numberFormat.format(stats.acknowledgement.completed)}`,
      trend: stats.acknowledgement.trendPct,
      tone: "bg-[var(--color-warning)] text-white",
      Icon: CircleCheckBig,
    },
    {
      title: "Policies Opened Today",
      value: numberFormat.format(stats.reads.today),
      detail: `Last 30 days: ${numberFormat.format(stats.reads.last30Days)}`,
      trend: stats.reads.trendPct,
      tone: "bg-[var(--color-ai-accent)] text-white",
      Icon: MessageSquareText,
    },
  ];

  return (
    <>
      <section className="mb-4 grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
        {cards.map((card) => (
          <DashboardStatCard
            key={card.title}
            title={card.title}
            value={card.value}
            detail={card.detail}
            detailSecondary="vs prior 30 days"
            Icon={card.Icon}
            iconClassName={card.tone}
            valueMeta={<Trend value={card.trend} />}
          />
        ))}
      </section>

      <section className="mb-4 grid gap-4 2xl:grid-cols-[1.08fr_1.08fr_1.35fr]">
        <PolicyStatusPanel overview={overview} />
        <CompliancePanel overview={overview} />
        <ReadingPanel overview={overview} />
      </section>

      <section className="grid gap-4 2xl:grid-cols-[1.08fr_1fr_0.82fr]">
        <ActivityPanel overview={overview} />
        <ApprovalsPanel overview={overview} />
        <HealthPanel overview={overview} />
      </section>
    </>
  );
}

function PolicyStatusPanel({ overview }: { overview: AdminOverview }) {
  const total = overview.stats.policies.total;
  return (
    <DashboardPanel title="Policy Status Overview" action="View all policies →" href="/admin/policy-management">
      <div className="grid items-center gap-4 md:grid-cols-[160px_minmax(0,1fr)]">
        <div className="flex justify-center">
          <div
            className="grid h-[150px] w-[150px] place-items-center rounded-full"
            style={{ background: donutBackground(overview.policyStatus) }}
          >
            <div className="flex h-[84px] w-[84px] flex-col items-center justify-center rounded-full bg-white text-center shadow-[inset_0_0_0_1px_#edf2f7]">
              <strong className="text-[2rem] leading-none text-slate-900">{numberFormat.format(total)}</strong>
              <span className="text-[0.76rem] text-slate-500">Total Policies</span>
            </div>
          </div>
        </div>
        <ul className="space-y-3 text-[0.9rem]">
          {overview.policyStatus.map((item) => (
            <li key={item.status} className="flex items-center justify-between gap-3 text-slate-500">
              <span className="flex items-center gap-2 font-semibold text-slate-800">
                <i
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: STATUS_COLOR[item.status] ?? "#CBD5E1" }}
                />
                {item.label}
              </span>
              <span>
                {numberFormat.format(item.count)} ({formatPercent(item.percent)})
              </span>
            </li>
          ))}
        </ul>
      </div>
    </DashboardPanel>
  );
}

function CompliancePanel({ overview }: { overview: AdminOverview }) {
  const { acknowledgement } = overview.stats;
  const rate = Math.max(0, Math.min(100, acknowledgement.ratePct));
  return (
    <DashboardPanel title="User Compliance Overview" action="View compliance report →" href="/admin/compliance">
      <div className="space-y-3.5">
        <div className="relative min-h-[170px]">
          <svg viewBox="0 0 240 130" aria-hidden="true" className="w-full">
            <path d="M30 110a90 90 0 0 1 180 0" fill="none" stroke="#e6ebf3" strokeWidth="16" strokeLinecap="round" />
            <path
              d="M30 110a90 90 0 0 1 180 0"
              fill="none"
              stroke="#22C55E"
              strokeWidth="16"
              strokeLinecap="round"
              pathLength="100"
              strokeDasharray={`${rate} 100`}
            />
          </svg>
          <div className="absolute inset-x-0 top-[52px] text-center">
            <strong className="block text-[2.2rem] leading-none text-slate-900">{formatPercent(rate)}</strong>
            <span className="text-[0.82rem] text-slate-500">Overall Compliance</span>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
            <span className="text-[0.82rem] text-slate-500">Completed</span>
            <strong className="mt-1.5 block text-[1.9rem] leading-none text-[var(--color-success)]">
              {numberFormat.format(acknowledgement.completed)}
            </strong>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
            <span className="text-[0.82rem] text-slate-500">Pending</span>
            <strong className="mt-1.5 block text-[1.9rem] leading-none text-[var(--color-warning)]">
              {numberFormat.format(acknowledgement.pending)}
            </strong>
          </div>
        </div>
      </div>
    </DashboardPanel>
  );
}

function ReadingPanel({ overview }: { overview: AdminOverview }) {
  const points = trendPoints(overview.readTrend.map((point) => point.count));
  const labels = overview.readTrend.filter((_, index) => index % 2 === 0 || index === overview.readTrend.length - 1);
  return (
    <DashboardPanel title="Reading Activity" action="View policies" href="/admin/policy-management">
      <div className="grid gap-3.5 xl:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
          <h3 className="mb-3 text-[0.92rem] font-bold text-slate-900">Most opened, last 30 days</h3>
          {overview.mostRead.length === 0 ? (
            <p className="text-sm text-slate-500">No policies were opened in the last 30 days.</p>
          ) : (
            <ol className="space-y-2.5">
              {overview.mostRead.map((item) => (
                <li key={item.policyId} className="flex items-center justify-between gap-3 text-[0.9rem]">
                  <span className="min-w-0 truncate text-slate-700">{item.title}</span>
                  <strong className="text-slate-900">{numberFormat.format(item.readers)}</strong>
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
          <h3 className="mb-3 text-[0.92rem] font-bold text-slate-900">Opens, last 7 days</h3>
          <svg className="w-full" viewBox="0 0 282 120" aria-hidden="true">
            <line x1="8" y1="96" x2="274" y2="96" stroke="#e1e7f0" strokeWidth="1.5" />
            <polyline points={points} fill="none" stroke="#2563EB" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            {points.split(" ").map((point) => {
              const [cx, cy] = point.split(",");
              return <circle key={point} cx={cx} cy={cy} r="4.5" fill="#2563EB" />;
            })}
          </svg>
          <div className="mt-2 flex justify-between text-[0.76rem] text-slate-400">
            {labels.map((point) => (
              <span key={point.date}>{point.label}</span>
            ))}
          </div>
        </div>
      </div>
    </DashboardPanel>
  );
}

function ActivityPanel({ overview }: { overview: AdminOverview }) {
  return (
    <DashboardPanel title="Recent Activity" action="View all →" href="/admin/audit-logs">
      {overview.activity.length === 0 ? (
        <p className="text-sm text-slate-500">No audit events yet.</p>
      ) : (
        <ul className="space-y-3">
          {overview.activity.map((item, index) => {
            const Icon = activityIcon(item.action);
            return (
              <li
                key={item.id}
                className={`flex items-start gap-3 ${index === 0 ? "" : "border-t border-slate-100 pt-3"}`}
              >
                <span className={`mt-0.5 flex h-[34px] w-[34px] items-center justify-center rounded-[10px] ${activityTone(item.action)}`}>
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-[0.92rem] font-semibold text-slate-900">{item.text}</p>
                  <span className="text-[0.8rem] text-slate-500">{relativeTime(item.at)}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardPanel>
  );
}

function ApprovalsPanel({ overview }: { overview: AdminOverview }) {
  return (
    <DashboardPanel title="Pending Approvals" action="View all →" href="/admin/policy-management">
      {overview.approvals.length === 0 ? (
        <p className="text-sm text-slate-500">No policies are under review.</p>
      ) : (
        <ul className="space-y-3">
          {overview.approvals.map((item, index) => (
            <li
              key={item.id}
              className={`flex items-start justify-between gap-3 ${index === 0 ? "" : "border-t border-slate-100 pt-3"}`}
            >
              <div className="min-w-0 flex-1">
                <p className="m-0 text-[0.92rem] font-semibold text-slate-900">{item.title}</p>
                <span className="block text-[0.8rem] text-slate-500">{item.meta}</span>
                <small className="mt-1 block text-[0.8rem] text-slate-500">{relativeTime(item.at)}</small>
              </div>
              <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-amber-50 px-2.5 py-1 text-[0.74rem] font-bold text-amber-700">
                For Review
              </span>
            </li>
          ))}
        </ul>
      )}
    </DashboardPanel>
  );
}

function HealthPanel({ overview }: { overview: AdminOverview }) {
  const rows = [
    { ...overview.health.database, Icon: Database },
    { ...overview.health.ai, Icon: Bot },
    { ...overview.health.storage, Icon: HardDrive },
    { ...overview.health.backup, Icon: Workflow },
    { ...overview.health.uptime, Icon: Activity },
  ];
  return (
    <DashboardPanel title="System Health" action="View details →" href="/admin/settings">
      <ul className="space-y-3">
        {rows.map((item, index) => {
          const Icon = item.Icon;
          return (
            <li
              key={item.label}
              className={`flex items-start justify-between gap-3 ${index === 0 ? "" : "border-t border-slate-100 pt-3"}`}
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <p className="m-0 text-[0.92rem] font-semibold text-slate-900">{item.label}</p>
                  <span className="text-[0.8rem] text-slate-500">{item.meta}</span>
                </div>
              </div>
              <span className={`inline-flex shrink-0 items-center justify-center rounded-full px-2.5 py-1 text-[0.74rem] font-bold ${badgeTone(item.badge)}`}>
                {item.badge}
              </span>
            </li>
          );
        })}
      </ul>
    </DashboardPanel>
  );
}

function Trend({ value }: { value: number }) {
  const up = value > 0;
  const down = value < 0;
  const color = up ? "text-[var(--color-success)]" : down ? "text-[var(--color-error)]" : "text-slate-400";
  const arrow = up ? "↑" : down ? "↓" : "–";
  return (
    <span className={`whitespace-nowrap text-[0.86rem] font-bold ${color}`}>
      {arrow} {Math.abs(value)}%
    </span>
  );
}

function formatPercent(value: number) {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

function donutBackground(segments: AdminOverview["policyStatus"]) {
  const total = segments.reduce((sum, item) => sum + item.count, 0);
  if (total === 0) {
    return "radial-gradient(circle at center, #fff 43%, transparent 44%), conic-gradient(#e2e8f0 0 100%)";
  }
  let cursor = 0;
  const stops = segments.map((item) => {
    const start = cursor;
    cursor += (item.count / total) * 100;
    return `${STATUS_COLOR[item.status] ?? "#CBD5E1"} ${start}% ${cursor}%`;
  });
  return `radial-gradient(circle at center, #fff 43%, transparent 44%), conic-gradient(${stops.join(", ")})`;
}

function trendPoints(values: number[]) {
  const max = Math.max(...values, 1);
  const width = 266;
  const left = 8;
  const top = 16;
  const height = 80;
  return values
    .map((value, index) => {
      const x = left + (index * width) / Math.max(values.length - 1, 1);
      const y = top + height - (value / max) * height;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

function activityIcon(action: string): LucideIcon {
  if (action === "CREATE") return Files;
  if (action === "DELETE") return SquareStack;
  if (action === "LOGIN" || action === "LOGOUT" || action === "FAILED_LOGIN") return Users;
  if (action === "EXPORT") return ClipboardList;
  return BadgeCheck;
}

function activityTone(action: string) {
  if (action === "CREATE") return "bg-emerald-50 text-emerald-600";
  if (action === "DELETE" || action === "FAILED_LOGIN") return "bg-amber-50 text-amber-600";
  if (action === "LOGIN" || action === "LOGOUT") return "bg-teal-50 text-teal-600";
  return "bg-blue-50 text-blue-600";
}

function badgeTone(badge: HealthBadge) {
  if (badge === "Healthy" || badge === "Success") return "bg-emerald-50 text-emerald-700";
  if (badge === "Warning" || badge === "Running") return "bg-amber-50 text-amber-700";
  if (badge === "Failed") return "bg-red-50 text-red-700";
  return "bg-slate-100 text-slate-600";
}
