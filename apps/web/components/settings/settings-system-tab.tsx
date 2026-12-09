"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Bot,
  Check,
  CircleHelp,
  Mail,
  Monitor,
  RotateCcw,
  Save,
  ScrollText,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import { DropdownSelect } from "../ui/dropdown-select";
import {
  defaultSystemSettings,
  fetchSystemSettings,
  isValidSystemEmail,
  normalizeSystemSettings,
  persistSystemSettings,
  type SystemSettings,
} from "../../lib/system-settings";

const retentionOptions = [
  { value: "12", label: "12 months" },
  { value: "24", label: "24 months" },
  { value: "36", label: "36 months" },
  { value: "60", label: "60 months" },
];

const environmentOptions = [
  { value: "production", label: "Production" },
  { value: "staging", label: "Staging" },
  { value: "development", label: "Development" },
];

const smtpPortOptions = [
  { value: "465", label: "465 (SSL)" },
  { value: "587", label: "587 (STARTTLS)" },
  { value: "2525", label: "2525" },
  { value: "25", label: "25" },
];

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function HelpTip({ text }: { text: string }) {
  return (
    <span className="inline-flex" title={text}>
      <CircleHelp className="h-3.5 w-3.5 text-slate-400" />
    </span>
  );
}

function FieldLabel({ label, hint }: { label: string; hint: string }) {
  return (
    <div className="mb-1.5 flex items-center gap-1.5">
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      <HelpTip text={hint} />
    </div>
  );
}

function SettingToggle({
  label,
  hint,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      className={cx(
        "flex min-h-[88px] flex-col justify-between rounded-xl border px-3.5 py-3",
        disabled ? "cursor-default border-slate-200 bg-slate-50/70" : "cursor-pointer border-slate-200 bg-white",
      )}
    >
      <span>
        <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
          {label}
          <HelpTip text={hint} />
        </span>
        <span className="mt-1 block text-xs leading-5 text-slate-500">{description}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-3 h-4 w-4 rounded border-slate-300 accent-[var(--color-active-menu)] disabled:opacity-70"
      />
    </label>
  );
}

function CardHeading({
  icon,
  title,
  description,
}: {
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
        {icon}
      </span>
      <div className="min-w-0">
        <h3 className="text-base font-bold text-slate-900">{title}</h3>
        <p className="mt-0.5 text-sm text-slate-500">{description}</p>
      </div>
    </div>
  );
}

export default function SettingsSystemTab() {
  const [settings, setSettings] = useState<SystemSettings>(defaultSystemSettings);
  const [savedSettings, setSavedSettings] = useState<SystemSettings>(defaultSystemSettings);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadSettings() {
      try {
        const stored = await fetchSystemSettings();
        if (cancelled) {
          return;
        }
        setSettings(stored);
        setSavedSettings(stored);
      } catch (error) {
        if (!cancelled) {
          setBanner({
            type: "error",
            text: error instanceof Error ? error.message : "Unable to load system settings.",
          });
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadSettings();
    return () => {
      cancelled = true;
    };
  }, []);

  const isDirty = useMemo(
    () => JSON.stringify(settings) !== JSON.stringify(savedSettings),
    [settings, savedSettings],
  );

  function update<K extends keyof SystemSettings>(key: K, value: SystemSettings[K]) {
    setSettings((current) => normalizeSystemSettings({ ...current, [key]: value }));
    setBanner(null);
  }

  async function saveChanges() {
    if (!isValidSystemEmail(settings.systemEmailSender)) {
      setBanner({ type: "error", text: "Enter a valid system email sender." });
      return;
    }

    setIsSaving(true);
    setBanner(null);

    try {
      const saved = await persistSystemSettings(settings);
      setSettings(saved);
      setSavedSettings(saved);
      setBanner({ type: "success", text: "System settings saved to the database." });
    } catch (error) {
      setBanner({
        type: "error",
        text: error instanceof Error ? error.message : "Unable to save system settings.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  async function resetToDefault() {
    setIsSaving(true);
    setBanner(null);

    try {
      const saved = await persistSystemSettings(defaultSystemSettings);
      setSettings(saved);
      setSavedSettings(saved);
      setBanner({ type: "success", text: "System settings reset to default." });
    } catch (error) {
      setBanner({
        type: "error",
        text: error instanceof Error ? error.message : "Unable to reset system settings.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  const controlsDisabled = isLoading || isSaving;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-slate-900">System Settings</h2>
        <p className="mt-1 text-sm text-slate-500">
          Manage platform behavior, AI features, and maintenance windows.
        </p>
      </div>

      {banner ? (
        <div
          className={cx(
            "flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium",
            banner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-[var(--color-success)]"
              : "border-red-200 bg-red-50 text-[var(--color-error)]",
          )}
        >
          <span className="inline-flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" />
            {banner.text}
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

      <div className="grid gap-4 xl:grid-cols-3">
        <section className="rounded-[22px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <CardHeading
            icon={<Wrench className="h-5 w-5" />}
            title="Maintenance"
            description="Temporarily pause employee access while you update the platform."
          />
          <div className="mt-5">
            <SettingToggle
              label="Maintenance mode"
              hint="When on, employees see a maintenance notice instead of the app."
              description={settings.maintenanceMode ? "On — access is paused." : "Off — the platform is available."}
              checked={settings.maintenanceMode}
              disabled={controlsDisabled}
              onChange={(checked) => update("maintenanceMode", checked)}
            />
          </div>
        </section>

        <section className="rounded-[22px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <CardHeading
            icon={<Bot className="h-5 w-5" />}
            title="Hinora AI assistant"
            description="Control Ask Hinora across the organization."
          />
          <div className="mt-5">
            <SettingToggle
              label="Hinora AI assistant"
              hint="Show Ask Hinora in admin and employee navigation."
              description={settings.hinoraAiAssistant ? "Enabled" : "Disabled"}
              checked={settings.hinoraAiAssistant}
              disabled={controlsDisabled}
              onChange={(checked) => update("hinoraAiAssistant", checked)}
            />
          </div>
        </section>

        <section className="rounded-[22px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <CardHeading
            icon={<Sparkles className="h-5 w-5" />}
            title="AI policy analysis"
            description="Generate summaries and key points after a policy is uploaded."
          />
          <div className="mt-5">
            <SettingToggle
              label="AI policy analysis"
              hint="Run analysis when a new policy file is stored."
              description={settings.aiPolicyAnalysis ? "Enabled" : "Disabled"}
              checked={settings.aiPolicyAnalysis}
              disabled={controlsDisabled}
              onChange={(checked) => update("aiPolicyAnalysis", checked)}
            />
          </div>
        </section>
      </div>

      <section className="rounded-[22px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
        <CardHeading
          icon={<Mail className="h-5 w-5" />}
          title="System email"
          description="OTP codes and account mail are sent from this mailbox through your mail server."
        />
        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <div>
            <FieldLabel
              label="From address"
              hint="Shown as the sender. Use a mailbox that is allowed to send on this domain, such as it@rbitogon.com."
            />
            <input
              type="email"
              value={settings.systemEmailSender}
              disabled={controlsDisabled}
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  systemEmailSender: event.target.value,
                }))
              }
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-[var(--color-active-menu)] disabled:bg-slate-50 disabled:text-slate-500"
              aria-label="From address"
            />
          </div>
          <div>
            <FieldLabel
              label="SMTP host"
              hint="Your mail server hostname. For rbitogon.com this is mail.rbitogon.com on Bluehost."
            />
            <input
              type="text"
              value={settings.smtpHost}
              disabled={controlsDisabled}
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  smtpHost: event.target.value,
                }))
              }
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-[var(--color-active-menu)] disabled:bg-slate-50 disabled:text-slate-500"
              aria-label="SMTP host"
            />
          </div>
          <div>
            <FieldLabel label="SMTP port" hint="Bluehost typically uses 465 with SSL." />
            <DropdownSelect
              value={settings.smtpPort}
              disabled={controlsDisabled}
              options={smtpPortOptions}
              onChange={(value) => {
                if (!value) return;
                setSettings((current) =>
                  normalizeSystemSettings({
                    ...current,
                    smtpPort: value as SystemSettings["smtpPort"],
                    smtpSecure: value === "465",
                  }),
                );
              }}
              aria-label="SMTP port"
            />
          </div>
          <div>
            <FieldLabel
              label="SMTP username"
              hint="Usually the full mailbox address, such as it@rbitogon.com."
            />
            <input
              type="text"
              value={settings.smtpUser}
              disabled={controlsDisabled}
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  smtpUser: event.target.value,
                }))
              }
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-[var(--color-active-menu)] disabled:bg-slate-50 disabled:text-slate-500"
              aria-label="SMTP username"
            />
          </div>
          <div className="md:col-span-2 xl:col-span-2">
            <FieldLabel
              label="SMTP password"
              hint="Mailbox password for it@rbitogon.com. Leave blank to keep the password already saved."
            />
            <input
              type="password"
              autoComplete="new-password"
              value={settings.smtpPass}
              disabled={controlsDisabled}
              placeholder={
                settings.smtpPassSet ? "Password saved — enter a new one to replace it" : "Enter the mailbox password"
              }
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  smtpPass: event.target.value,
                }))
              }
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-[var(--color-active-menu)] disabled:bg-slate-50 disabled:text-slate-500"
              aria-label="SMTP password"
            />
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-3">

        <section className="rounded-[22px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <CardHeading
            icon={<ScrollText className="h-5 w-5" />}
            title="Audit log retention"
            description="How long audit events stay available in Audit Logs."
          />
          <div className="mt-5">
            <FieldLabel
              label="Retention period"
              hint="Older audit events can be archived after this window."
            />
            <DropdownSelect
              value={settings.auditLogRetention}
              onChange={(value) => update("auditLogRetention", (value || "24") as SystemSettings["auditLogRetention"])}
              options={retentionOptions}
              disabled={controlsDisabled}
              aria-label="Audit log retention"
            />
          </div>
        </section>

        <section className="rounded-[22px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <CardHeading
            icon={<Monitor className="h-5 w-5" />}
            title="Environment"
            description="Label used in backups, exports, and restore confirmations."
          />
          <div className="mt-5">
            <FieldLabel
              label="Environment"
              hint="Does not change how the app runs. It is stored for operators."
            />
            <DropdownSelect
              value={settings.environment}
              onChange={(value) => update("environment", (value || "production") as SystemSettings["environment"])}
              options={environmentOptions}
              disabled={controlsDisabled}
              aria-label="Environment"
            />
          </div>
        </section>
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={() => void resetToDefault()}
          disabled={controlsDisabled}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RotateCcw className="h-4 w-4" />
          Reset to Default
        </button>
        <button
          type="button"
          onClick={() => void saveChanges()}
          disabled={!isDirty || controlsDisabled}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--color-active-menu)] px-4 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {isSaving ? "Saving..." : "Save Changes"}
        </button>
      </div>
    </div>
  );
}
