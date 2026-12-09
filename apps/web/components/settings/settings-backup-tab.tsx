"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  Cloud,
  CloudUpload,
  Database,
  Download,
  FileText,
  Info,
  MoreVertical,
  RotateCcw,
  ShieldCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import BackupExportPanel from "./settings-backup-export";
import BackupHistoryPanel, {
  type BackupRecord,
  type BackupType,
} from "./settings-backup-history";
import BackupRestorePanel from "./settings-backup-restore";
import BackupRetentionPanel from "./settings-backup-retention";
import BackupSchedulePanel from "./settings-backup-schedule";
import {
  downloadBackup,
  fetchBackupOverview,
  fetchBackups,
  runBackupNow as createPersistedBackup,
  type BackupOverview,
} from "../../lib/backup-recovery";

type BackupSubTab =
  | "overview"
  | "history"
  | "restore"
  | "schedule"
  | "retention"
  | "export";

type ScheduleSettings = {
  frequency: string;
  time: string;
  timezone: string;
};

const subTabs: Array<{ id: BackupSubTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "history", label: "Backup History" },
  { id: "restore", label: "Restore" },
  { id: "schedule", label: "Backup Schedule" },
  { id: "retention", label: "Retention Policy" },
  { id: "export", label: "Export Data" },
];

const tabDescriptions: Record<BackupSubTab, string> = {
  overview:
    "Manage system backups, configure backup schedules, and restore data when needed to ensure business continuity.",
  history: "View and manage all system backup records. You can download, verify, or delete backups.",
  restore: "Restore your system data from a previous backup. Please review the backup details before proceeding.",
  schedule: "Manage system backups, configure backup schedules, and restore data when needed.",
  retention: "Configure how long backups are kept before they are automatically deleted.",
  export: "Export system data for offline storage, migration, or analysis.",
};

const defaultSchedule: ScheduleSettings = {
  frequency: "daily",
  time: "02:00",
  timezone: "asia-manila",
};

const frequencyOptions = [
  { value: "hourly", label: "Hourly" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
];

const timeOptions = [
  { value: "00:00", label: "12:00 AM" },
  { value: "02:00", label: "02:00 AM" },
  { value: "04:00", label: "04:00 AM" },
  { value: "22:00", label: "10:00 PM" },
];

const timezoneOptions = [
  { value: "asia-manila", label: "(UTC+08:00) Asia/Manila" },
  { value: "utc", label: "(UTC+00:00) UTC" },
  { value: "asia-singapore", label: "(UTC+08:00) Asia/Singapore" },
];

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function typeBadge(type: BackupType) {
  return type === "Full"
    ? "bg-violet-50 text-violet-600"
    : "bg-blue-50 text-[var(--color-active-menu)]";
}

function SummaryCard({
  Icon,
  iconClassName,
  title,
  value,
  valueClassName,
  detail,
  meta,
}: {
  Icon: LucideIcon;
  iconClassName: string;
  title: string;
  value: string;
  valueClassName?: string;
  detail: string;
  meta?: string;
}) {
  return (
    <article className="rounded-[22px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
      <div className="flex items-start gap-3">
        <span
          className={cx(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl",
            iconClassName,
          )}
        >
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <div className="text-xs font-bold uppercase tracking-[0.08em] text-slate-400">
            {title}
          </div>
          <div className={cx("mt-1 text-lg font-extrabold text-slate-900", valueClassName)}>
            {value}
          </div>
          <p className="mt-1 text-sm text-slate-500">{detail}</p>
          {meta ? <p className="mt-1 text-xs font-semibold text-slate-400">{meta}</p> : null}
        </div>
      </div>
    </article>
  );
}

function BackupTable({
  records,
  onLoadMore,
  canLoadMore,
  onBanner,
}: {
  records: BackupRecord[];
  onLoadMore?: () => void;
  canLoadMore?: boolean;
  onBanner: (message: string) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-xs font-bold uppercase tracking-[0.08em] text-slate-400">
            <th className="px-4 py-3">Backup Name</th>
            <th className="px-4 py-3">Type</th>
            <th className="px-4 py-3">Date & Time</th>
            <th className="px-4 py-3">Size</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {records.map((backup) => {
            const NameIcon = backup.type === "Full" ? Database : FileText;
            return (
            <tr key={backup.id} className="border-b border-slate-100 last:border-0">
              <td className="px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <span
                    className={cx(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                      backup.type === "Full"
                        ? "bg-emerald-50 text-[var(--color-success)]"
                        : "bg-blue-50 text-[var(--color-active-menu)]",
                    )}
                  >
                    <NameIcon className="h-4 w-4" />
                  </span>
                  <span>
                    <span className="block font-semibold text-slate-900">{backup.name}</span>
                    <span className="mt-0.5 block text-xs text-slate-400">
                      {backup.type === "Full" ? "Full Backup" : "Incremental Backup"}
                    </span>
                  </span>
                </div>
              </td>
              <td className="px-4 py-3.5">
                <span
                  className={cx(
                    "inline-flex rounded-full px-2.5 py-1 text-xs font-bold",
                    typeBadge(backup.type),
                  )}
                >
                  {backup.type}
                </span>
              </td>
              <td className="px-4 py-3.5 text-slate-600">
                <div>{backup.dateLabel}</div>
                <div className="text-xs text-slate-400">by {backup.createdBy}</div>
              </td>
              <td className="px-4 py-3.5 font-semibold text-slate-700">{backup.size}</td>
              <td className="px-4 py-3.5">
                <span
                  className={cx(
                    "inline-flex flex-col",
                    backup.status === "Failed"
                      ? "text-red-600"
                      : backup.status === "Running"
                        ? "text-amber-600"
                        : "text-[var(--color-success)]",
                  )}
                >
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                    <span
                      className={cx(
                        "h-1.5 w-1.5 rounded-full",
                        backup.status === "Failed"
                          ? "bg-red-500"
                          : backup.status === "Running"
                            ? "bg-amber-500"
                            : "bg-[var(--color-success)]",
                      )}
                    />
                    {backup.status}
                  </span>
                </span>
              </td>
              <td className="px-4 py-3.5">
                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await downloadBackup(backup.id);
                        onBanner(`Download started for ${backup.name}.`);
                      } catch (error) {
                        onBanner(error instanceof Error ? error.message : "Unable to download backup.");
                      }
                    }}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-50 hover:text-slate-700"
                    aria-label={`Download ${backup.name}`}
                  >
                    <Download className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-50 hover:text-slate-700"
                    aria-label={`More actions for ${backup.name}`}
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>
                </div>
              </td>
            </tr>
            );
          })}
        </tbody>
      </table>
      {onLoadMore && canLoadMore ? (
        <button
          type="button"
          onClick={onLoadMore}
          className="inline-flex w-full items-center justify-center gap-1.5 py-3 text-sm font-semibold text-[var(--color-active-menu)]"
        >
          Load more
          <ChevronDown className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}

export default function SettingsBackupTab() {
  const [subTab, setSubTab] = useState<BackupSubTab>("overview");
  const [banner, setBanner] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState(false);
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [overview, setOverview] = useState<BackupOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadedMore, setLoadedMore] = useState(false);
  const [schedule, setSchedule] = useState(defaultSchedule);
  const [isRunningBackup, setIsRunningBackup] = useState(false);

  const recentStatus = useMemo(() => {
    const recent = backups.slice(0, 7);
    if (recent.length === 0) {
      return "No backups yet. Run a backup to protect your data.";
    }
    const failed = recent.filter((item) => item.status === "Failed").length;
    if (failed > 0) {
      return `${failed} of your last ${recent.length} backups failed. Review Backup History.`;
    }
    return `Your last ${recent.length} backup${recent.length === 1 ? " was" : "s were"} successful. Keep your retention policy up to date.`;
  }, [backups]);

  const nextRunMeta = useMemo(() => {
    const next = overview?.nextScheduledBackup?.nextRunValue;
    if (!next) return undefined;
    const ms = new Date(next).getTime() - Date.now();
    if (Number.isNaN(ms)) return undefined;
    if (ms <= 0) return "due now";
    const hours = Math.floor(ms / 3_600_000);
    const minutes = Math.floor((ms % 3_600_000) / 60_000);
    return `in ${hours}h ${minutes}m`;
  }, [overview]);

  function notify(message: string) {
    setBanner(message);
    setBannerError(/unable|failed|not found|required|invalid|error/i.test(message));
  }

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    Promise.all([fetchBackups(), fetchBackupOverview()])
      .then(([records, summary]) => {
        if (!active) return;
        setBackups(records);
        setOverview(summary);
        if (summary.nextScheduledBackup) {
          const next = summary.nextScheduledBackup;
          setSchedule({
            frequency: next.frequency,
            time: next.time,
            timezone: "asia-manila",
          });
        }
      })
      .catch((error: unknown) => {
        if (active) notify(error instanceof Error ? error.message : "Unable to load backups.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function runBackupNow() {
    setIsRunningBackup(true);
    try {
      const next = await createPersistedBackup();
      setBackups((current) => [next, ...current]);
      setOverview(await fetchBackupOverview());
      notify("Manual backup completed successfully.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to run backup.");
    } finally {
      setIsRunningBackup(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Backup & Recovery</h2>
        <p className="mt-1 text-sm text-slate-500">{tabDescriptions[subTab]}</p>
      </div>

      {banner ? (
        <div className={cx(
          "flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium",
          bannerError
            ? "border-red-200 bg-red-50 text-red-700"
            : "border-emerald-200 bg-emerald-50 text-[var(--color-success)]",
        )}>
          <span className="inline-flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" />
            {banner}
          </span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="rounded-md p-0.5 opacity-70 transition hover:bg-black/5 hover:opacity-100"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <div className="overflow-x-auto border-b border-slate-200">
        <div className="flex min-w-max gap-1">
          {subTabs.map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={cx(
                  "relative inline-flex items-center px-3.5 py-2.5 text-sm font-semibold transition",
                  active
                    ? "text-[var(--color-active-menu)]"
                    : "text-slate-500 hover:text-slate-700",
                )}
              >
                {tab.label}
                {active ? (
                  <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[var(--color-active-menu)]" />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {subTab === "overview" ? (
        <>
          {isLoading ? (
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-500">
              Loading backup data...
            </div>
          ) : null}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <SummaryCard
              Icon={ShieldCheck}
              iconClassName="bg-emerald-50 text-[var(--color-success)]"
              title="Backup Status"
              value={overview?.lastSuccessfulBackup ? "Healthy" : "Not backed up"}
              valueClassName={overview?.lastSuccessfulBackup ? "text-[var(--color-success)]" : "text-amber-600"}
              detail={
                overview?.lastSuccessfulBackup
                  ? "The latest database backup completed successfully."
                  : "Run the first backup to protect your data."
              }
            />
            <SummaryCard
              Icon={Database}
              iconClassName="bg-violet-50 text-violet-600"
              title="Last Successful Backup"
              value={overview?.lastSuccessfulBackup?.dateLabel ?? "No backup yet"}
              detail={overview?.lastSuccessfulBackup?.name ?? "No successful backups"}
              meta={overview?.lastSuccessfulBackup ? `Size: ${overview.lastSuccessfulBackup.size}` : undefined}
            />
            <SummaryCard
              Icon={CalendarDays}
              iconClassName="bg-blue-50 text-[var(--color-active-menu)]"
              title="Next Scheduled Backup"
              value={overview?.nextScheduledBackup?.nextRun ?? "Not scheduled"}
              detail={overview?.nextScheduledBackup?.name ?? "Create or enable a schedule"}
              meta={nextRunMeta}
            />
            <SummaryCard
              Icon={Clock3}
              iconClassName="bg-amber-50 text-amber-600"
              title="Restore Points"
              value={String(overview?.restorePoints ?? 0)}
              detail={`Available restore points (${overview?.activeRetentionPolicy?.keepLast ?? 30} backup retention)`}
            />
          </div>

          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
            <section className="rounded-[22px] border border-slate-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <h3 className="text-base font-bold text-slate-900">Recent Backups</h3>
                <button
                  type="button"
                  onClick={() => setSubTab("history")}
                  className="text-sm font-semibold text-[var(--color-active-menu)]"
                >
                  View All Backups
                </button>
              </div>
              <BackupTable
                records={backups.filter((backup) => backup.status === "Success").slice(0, loadedMore ? 7 : 5)}
                canLoadMore={!loadedMore && backups.filter((backup) => backup.status === "Success").length > 5}
                onLoadMore={() => setLoadedMore(true)}
                onBanner={notify}
              />
            </section>

            <div className="space-y-4">
              <section className="rounded-[22px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[var(--color-active-menu)]">
                      <CalendarDays className="h-4 w-4" />
                    </span>
                    <h3 className="text-base font-bold text-slate-900">Backup Schedule</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubTab("schedule")}
                    className="text-sm font-semibold text-[var(--color-active-menu)]"
                  >
                    Edit
                  </button>
                </div>
                <dl className="mt-4 space-y-2.5 text-sm">
                  {[
                    ["Frequency", frequencyOptions.find((item) => item.value === schedule.frequency)?.label],
                    ["Time", timeOptions.find((item) => item.value === schedule.time)?.label],
                    ["Timezone", timezoneOptions.find((item) => item.value === schedule.timezone)?.label],
                    ["Backup Type", "Full Backup"],
                    ["Scope", "Entire database"],
                    ["Next Run", overview?.nextScheduledBackup?.nextRun ?? "Not scheduled"],
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-start justify-between gap-3">
                      <dt className="text-slate-500">{label}</dt>
                      <dd className="text-right font-semibold text-slate-800">{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              <section className="rounded-[22px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[var(--color-active-menu)]">
                      <Cloud className="h-4 w-4" />
                    </span>
                    <h3 className="text-base font-bold text-slate-900">Storage Location</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubTab("schedule")}
                    className="text-sm font-semibold text-[var(--color-active-menu)]"
                  >
                    Edit
                  </button>
                </div>
                <dl className="mt-4 space-y-3 text-sm">
                  <div>
                    <dt className="text-slate-500">Primary Storage</dt>
                    <dd className="mt-1 flex items-center justify-between gap-3 font-semibold text-slate-800">
                      <span>Hinora Database</span>
                      <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-[var(--color-success)]">
                        Connected
                      </span>
                    </dd>
                    <dd className="mt-0.5 text-xs text-slate-400">Primary database region</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Secondary Storage (Optional)</dt>
                    <dd className="mt-1 flex items-center justify-between gap-3 font-semibold text-slate-800">
                      <span>External Object Storage</span>
                      <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-500">
                        Not configured
                      </span>
                    </dd>
                    <dd className="mt-0.5 text-xs text-slate-400">Backups are stored securely in the database</dd>
                  </div>
                </dl>
              </section>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50 px-3.5 py-3 text-sm text-[var(--color-active-menu)]">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                {recentStatus}
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => setSubTab("restore")}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[var(--color-active-menu)] bg-white px-4 text-sm font-semibold text-[var(--color-active-menu)]"
              >
                <RotateCcw className="h-4 w-4" />
                Restore Data
              </button>
              <button
                type="button"
                onClick={runBackupNow}
                disabled={isRunningBackup}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--color-active-menu)] px-4 text-sm font-semibold text-white disabled:opacity-60"
              >
                <CloudUpload className="h-4 w-4" />
                {isRunningBackup ? "Running..." : "Run Backup Now"}
              </button>
            </div>
          </div>
        </>
      ) : null}

      {subTab === "history" ? (
        <BackupHistoryPanel
          backups={backups}
          onChangeBackups={setBackups}
          onRunBackupNow={runBackupNow}
          isRunningBackup={isRunningBackup}
          onBanner={notify}
        />
      ) : null}

      {subTab === "restore" ? <BackupRestorePanel backups={backups} onBanner={notify} /> : null}

      {subTab === "schedule" ? <BackupSchedulePanel onBanner={notify} /> : null}

      {subTab === "retention" ? <BackupRetentionPanel onBanner={notify} /> : null}

      {subTab === "export" ? <BackupExportPanel onBanner={notify} /> : null}
    </div>
  );
}
