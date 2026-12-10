"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  Eye,
  EyeOff,
  Fingerprint,
  Globe2,
  History,
  Info,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Monitor,
  MonitorSmartphone,
  Moon,
  PanelLeft,
  Palette,
  Pencil,
  Phone,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  SlidersHorizontal,
  Sun,
  Tablet,
  Type,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import DashboardShell from "../dashboard/dashboard-shell";
import { ModuleGuide } from "../dashboard/module-guide";
import { getHinoraSession, patchHinoraSession } from "../dashboard/session";
import type { NavVariant } from "../dashboard/navigation";
import { DropdownSelect } from "../ui/dropdown-select";
import {
  ProfileActivityPanel,
  ProfileActivitySidebar,
  useAccountActivity,
} from "./profile-activity";
import { getApiBaseUrl } from "../../lib/api-base-url";
import { collectDeviceClientInfo } from "../../lib/device-info";
import {
  loadProfileAvatar,
  resolveAvatarSrc,
  saveProfileAvatar,
  uploadProfileAvatar,
} from "../../lib/profile-avatar";
import {
  accentSwatch,
  applyDisplayPreferences,
  defaultProfilePreferences as defaultPreferences,
  isLightSwatch,
  loadProfilePreferences,
  parseProfilePreferences,
  persistProfilePreferences,
  profilePrimaryColors as primaryColors,
  saveProfilePreferences,
  type SidebarStyle,
} from "../../lib/profile-preferences";
import { useTheme } from "../theme/theme-provider";
import { fetchSecuritySettings, type MfaPolicy } from "../../lib/security-settings";

type ProfileTab =
  | "personal"
  | "security"
  | "devices"
  | "preferences"
  | "activity";

const profileTabs: ProfileTab[] = [
  "personal",
  "security",
  "devices",
  "preferences",
  "activity",
];

function parseProfileTab(value: string | null): ProfileTab {
  return profileTabs.includes(value as ProfileTab) ? (value as ProfileTab) : "personal";
}

type SessionRecord = {
  id: string;
  deviceName: string;
  deviceType: string;
  browser: string;
  os: string;
  ipAddress: string;
  location: string;
  firstLoginAt: string;
  lastActiveAt: string;
  isCurrent: boolean;
};

const tabs: Array<{ id: ProfileTab; label: string; Icon: typeof UserRound }> = [
  { id: "personal", label: "Personal Information", Icon: UserRound },
  { id: "security", label: "Security", Icon: ShieldCheck },
  { id: "devices", label: "Devices & Sessions", Icon: MonitorSmartphone },
  { id: "preferences", label: "Preferences", Icon: SlidersHorizontal },
  { id: "activity", label: "Activity", Icon: Activity },
];

function devicePresentation(deviceType: string) {
  if (deviceType === "mobile") {
    return { Icon: Smartphone, iconTone: "bg-violet-50 text-violet-600" };
  }
  if (deviceType === "tablet") {
    return { Icon: Tablet, iconTone: "bg-orange-50 text-orange-600" };
  }
  if (deviceType === "laptop") {
    return { Icon: Laptop, iconTone: "bg-emerald-50 text-[var(--color-success)]" };
  }
  if (deviceType === "desktop") {
    return { Icon: Monitor, iconTone: "bg-blue-50 text-[var(--color-active-menu)]" };
  }
  return { Icon: Globe2, iconTone: "bg-slate-100 text-slate-600" };
}

function formatSessionClock(value: string) {
  return new Date(value).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatFirstLogin(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) {
    return `Today, ${formatSessionClock(value)}`;
  }
  if (date.toDateString() === yesterday.toDateString()) {
    return `Yesterday, ${formatSessionClock(value)}`;
  }
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatLastActive(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const diff = Date.now() - date.getTime();
  if (diff < 60_000) return "Just now";
  if (diff < 3_600_000) {
    const minutes = Math.max(1, Math.round(diff / 60_000));
    return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  }
  if (diff < 86_400_000) {
    const hours = Math.max(1, Math.round(diff / 3_600_000));
    return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  }
  const days = Math.max(1, Math.round(diff / 86_400_000));
  if (days === 1) return "1 day ago";
  if (days < 7) return `${days} days ago`;
  return formatFirstLogin(value);
}

function isActiveNow(value: string) {
  return Date.now() - new Date(value).getTime() < 5 * 60_000;
}

const staySecureTips: Array<{ title: string; Icon: LucideIcon }> = [
  { title: "Use a strong password", Icon: KeyRound },
  { title: "Enable MFA", Icon: Fingerprint },
  { title: "Review your devices", Icon: MonitorSmartphone },
];

type ThemeOption = "light" | "dark" | "system";

const themeOptions: Array<{
  id: ThemeOption;
  label: string;
  hint: string;
  Icon: LucideIcon;
}> = [
  { id: "light", label: "Light", hint: "Bright and clean", Icon: Sun },
  { id: "dark", label: "Dark", hint: "Easier on the eyes", Icon: Moon },
  { id: "system", label: "System", hint: "Match your device", Icon: Monitor },
];

const employeePreferenceTips = [
  {
    title: "Customize your experience",
    description: "Theme and color settings apply across Hinora once saved.",
    Icon: Palette,
  },
  {
    title: "Dark mode",
    description: "Dark theme can reduce eye strain in low-light environments.",
    Icon: Moon,
  },
  {
    title: "Reading comfort",
    description: "Use compact mode and reduce motion if you want a simpler, denser screen.",
    Icon: Type,
  },
];

type ProfileExperienceProps = {
  variant: NavVariant;
};

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function Field({
  label,
  value,
  locked = false,
  editing = false,
  onChange,
  type = "text",
  className,
}: {
  label: string;
  value: string;
  locked?: boolean;
  editing?: boolean;
  onChange?: (value: string) => void;
  type?: "text" | "email" | "tel";
  className?: string;
}) {
  const canEdit = editing && !locked && Boolean(onChange);

  return (
    <label className={cx("block", className)}>
      <span className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-500">
        {label}
        {locked ? <Lock className="h-3 w-3 text-slate-400" /> : null}
      </span>
      <input
        type={type}
        value={value}
        readOnly={!canEdit}
        onChange={(event) => onChange?.(event.target.value)}
        className={cx(
          "h-11 w-full rounded-xl border px-3 text-sm font-semibold outline-none",
          locked
            ? "border-slate-200 bg-slate-50 text-slate-600"
            : canEdit
              ? "border-[var(--color-active-menu)] bg-white text-slate-800 ring-4 ring-blue-100"
              : "border-slate-200 bg-white text-slate-800",
        )}
      />
    </label>
  );
}

type ProfileUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  preferredName: string | null;
  phone: string | null;
  employeeId: string | null;
  fullName: string;
  department: string;
  location: string | null;
  jobTitle: string | null;
  reportsTo: { fullName: string } | null;
  dateHired: string | null;
  role: string;
  roleTitle: string;
  status: string;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt?: string;
  avatarUrl?: string | null;
  preferences?: unknown;
  mfaEmailEnabled?: boolean;
};

const SESSION_STORAGE_KEY = "hinora_session";

function formatProfileDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatLastLogin(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function accountTypeLabel(role: string) {
  if (role === "ADMIN") return "Administrator";
  if (role === "MANAGER") return "Manager";
  return "Employee";
}

function statusLabel(status: string) {
  if (status === "ACTIVE") return "Active";
  if (status === "LOCKED") return "Locked";
  return "Inactive";
}

function PasswordField({
  label,
  value,
  visible,
  onToggle,
  onChange,
}: {
  label: string;
  value: string;
  visible: boolean;
  onToggle: () => void;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold text-slate-500">{label}</span>
      <div className="relative">
        <input
          type={visible ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 pr-11 text-sm font-semibold text-slate-800 outline-none transition focus:border-[var(--color-active-menu)]"
        />
        <button
          type="button"
          onClick={onToggle}
          className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center text-slate-400 transition hover:text-slate-600"
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </label>
  );
}

function ThemePreview({
  option,
  selected,
}: {
  option: (typeof themeOptions)[number];
  selected: boolean;
}) {
  const Icon = option.Icon;
  return (
    <span
      className={cx(
        "block overflow-hidden rounded-2xl border bg-white text-left transition",
        selected
          ? "border-[var(--color-active-menu)] ring-4 ring-blue-100"
          : "border-slate-200 hover:border-slate-300",
      )}
    >
      <span className="block h-[72px] overflow-hidden p-2">
        {option.id === "light" ? (
          <span className="flex h-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            <span className="w-8 bg-slate-900" />
            <span className="flex flex-1 flex-col gap-1.5 p-2">
              <span className="h-1.5 w-10 rounded bg-slate-300" />
              <span className="h-1.5 w-16 rounded bg-slate-200" />
            </span>
          </span>
        ) : null}
        {option.id === "dark" ? (
          <span className="flex h-full flex-col justify-center gap-1.5 rounded-xl bg-[#0b1220] px-3">
            <span className="h-1.5 w-14 rounded bg-slate-500" />
            <span className="h-1.5 w-20 rounded bg-slate-700" />
          </span>
        ) : null}
        {option.id === "system" ? (
          <span className="relative flex h-full overflow-hidden rounded-xl bg-[#0b1220]">
            <span className="w-8 bg-[#1d4ed8]" />
            <span
              className="absolute inset-y-0 right-0 w-1/2 bg-white"
              style={{ clipPath: "polygon(28% 0, 100% 0, 100% 100%, 0 100%)" }}
            />
            <span className="relative z-[1] flex flex-1 flex-col justify-center gap-1.5 px-3">
              <span className="h-1.5 w-10 rounded bg-slate-400" />
              <span className="h-1.5 w-16 rounded bg-slate-600" />
            </span>
          </span>
        ) : null}
      </span>
      <span className="flex items-start gap-2 px-3 pb-3 pt-1">
        <Icon className="mt-0.5 h-4 w-4 text-slate-400" />
        <span>
          <span className="block text-sm font-bold text-slate-900">{option.label}</span>
          <span className="block text-xs text-slate-500">{option.hint}</span>
        </span>
      </span>
    </span>
  );
}

function PreferenceToggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-4 text-left"
    >
      <span className="min-w-0">
        <span className="block text-sm font-bold text-slate-800">{label}</span>
        <span className="mt-0.5 block text-xs leading-5 text-slate-500">{description}</span>
      </span>
      <span
        className={cx(
          "relative h-6 w-11 shrink-0 rounded-full transition",
          checked ? "bg-[var(--color-active-menu)]" : "bg-slate-300",
        )}
      >
        <span
          className={cx(
            "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-all",
            checked ? "left-[22px]" : "left-0.5",
          )}
        />
      </span>
    </button>
  );
}

function evaluatePassword(password: string) {
  return [
    { label: "At least 8 characters", met: password.length >= 8 },
    { label: "Uppercase and lowercase letters", met: /[a-z]/.test(password) && /[A-Z]/.test(password) },
    { label: "At least one number", met: /\d/.test(password) },
    { label: "At least one special character", met: /[^A-Za-z0-9]/.test(password) },
  ];
}

export default function ProfileExperience({ variant }: ProfileExperienceProps) {
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabFromUrl = parseProfileTab(searchParams.get("tab"));
  const [activeTab, setActiveTab] = useState<ProfileTab>(tabFromUrl);
  const [profileName, setProfileName] = useState("");
  const [profileRole, setProfileRole] = useState(
    variant === "admin" ? "System Administrator" : "Employee",
  );
  const [profileEmail, setProfileEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [preferences, setPreferences] = useState(defaultPreferences);
  const [profileUser, setProfileUser] = useState<ProfileUser | null>(null);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [profileMessage, setProfileMessage] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );
  const [preferencesMessage, setPreferencesMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isSavingPreferences, setIsSavingPreferences] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [currentSession, setCurrentSession] = useState<SessionRecord | null>(null);
  const [otherSessions, setOtherSessions] = useState<SessionRecord[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionActionId, setSessionActionId] = useState<string | null>(null);
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);
  const activityState = useAccountActivity(true);
  const lastSavedPreferences = useRef("");
  const preferencesReady = useRef(false);
  const [profileForm, setProfileForm] = useState({
    firstName: "",
    lastName: "",
    preferredName: "",
    jobTitle: "",
    email: "",
    phone: "",
  });
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [mfaPolicy, setMfaPolicy] = useState<MfaPolicy>("optional");
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaMessage, setMfaMessage] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );
  const [mfaToken, setMfaToken] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaDebug, setMfaDebug] = useState("");
  const [mfaDisablePassword, setMfaDisablePassword] = useState("");
  const [showMfaDisablePassword, setShowMfaDisablePassword] = useState(false);

  useEffect(() => {
    setActiveTab(tabFromUrl);
  }, [tabFromUrl]);

  function openTab(tab: ProfileTab) {
    setActiveTab(tab);
    const href = tab === "personal" ? pathname : `${pathname}?tab=${tab}`;
    router.replace(href, { scroll: false });
  }

  useEffect(() => {
    setPreferences((prev) => (prev.theme === theme ? prev : { ...prev, theme }));
  }, [theme]);

  const updatePreference = <K extends keyof typeof defaultPreferences>(
    key: K,
    value: (typeof defaultPreferences)[K],
  ) => {
    setPreferences((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "primaryColor" && value !== "hinora") {
        next.sidebarStyle = "light";
      }
      applyDisplayPreferences(next);
      return next;
    });
    if (key === "theme") {
      setTheme(value as ThemeOption);
    }
  };

  const selectedPrimaryColor =
    primaryColors.find((color) => color.id === preferences.primaryColor) ?? primaryColors[0];

  function applyUserToForm(user: ProfileUser) {
    setProfileForm({
      firstName: user.firstName,
      lastName: user.lastName,
      preferredName: user.preferredName ?? user.firstName,
      jobTitle: user.jobTitle ?? "",
      email: user.email,
      phone: user.phone ?? "",
    });
    setProfileName(user.fullName);
    setProfileRole(user.roleTitle || user.jobTitle || profileRole);
    setProfileEmail(user.email);
  }

  useEffect(() => {
    const session = getHinoraSession();
    if (!session) {
      return;
    }

    if (session.name?.trim()) {
      setProfileName(session.name.trim());
    }
    if (session.roleTitle?.trim()) {
      setProfileRole(session.roleTitle.trim());
    } else if (session.role === "ADMIN") {
      setProfileRole("System Administrator");
    } else if (session.role === "MANAGER") {
      setProfileRole("Compliance Officer");
    } else if (session.role === "EMPLOYEE") {
      setProfileRole("Employee");
    }
    if (session.email?.trim()) {
      setProfileEmail(session.email.trim());
    }

    const userId = session.userId?.trim();
    if (userId) {
      const cachedPreferences = loadProfilePreferences(userId);
      if (cachedPreferences) {
        setPreferences(cachedPreferences);
        applyDisplayPreferences(cachedPreferences);
      }
      const storedAvatar = loadProfileAvatar(userId);
      if (storedAvatar) {
        setAvatarUrl(resolveAvatarSrc(storedAvatar));
      }
    }

    if (!userId) {
      return;
    }

    const profileUserId = userId;
    let cancelled = false;

    async function loadProfile() {
      try {
        const apiBaseUrl = getApiBaseUrl();
        const response = await fetch(`${apiBaseUrl}/users/${profileUserId}`);
        if (!response.ok) {
          throw new Error("Unable to load profile.");
        }
        const user = (await response.json()) as ProfileUser;
        if (cancelled) return;
        setProfileUser(user);
        applyUserToForm(user);
        const nextPreferences = parseProfilePreferences(user.preferences);
        lastSavedPreferences.current = JSON.stringify(nextPreferences);
        preferencesReady.current = true;
        setPreferences(nextPreferences);
        saveProfilePreferences(profileUserId, nextPreferences);
        applyDisplayPreferences(nextPreferences);
        if (nextPreferences.theme !== theme) {
          setTheme(nextPreferences.theme);
        }

        if (user.avatarUrl) {
          const stored = user.updatedAt
            ? `${user.avatarUrl}?v=${encodeURIComponent(user.updatedAt)}`
            : user.avatarUrl;
          saveProfileAvatar(profileUserId, stored);
          setAvatarUrl(resolveAvatarSrc(stored));
        } else {
          const storedAvatar = loadProfileAvatar(profileUserId);
          if (storedAvatar?.startsWith("data:")) {
            try {
              const blob = await fetch(storedAvatar).then((response) => response.blob());
              const file = new File([blob], "avatar.png", {
                type: blob.type || "image/png",
              });
              const uploaded = await uploadProfileAvatar(profileUserId, file);
              if (!cancelled && uploaded) {
                setAvatarUrl(resolveAvatarSrc(uploaded));
              }
            } catch {
              setAvatarUrl(resolveAvatarSrc(storedAvatar));
            }
          }
        }
      } catch {
        if (!cancelled) {
          preferencesReady.current = true;
          setProfileMessage({ type: "error", text: "Unable to load your profile details." });
        }
      }
    }

    void loadProfile();
    void fetchSecuritySettings()
      .then((settings) => {
        if (!cancelled) setMfaPolicy(settings.mfaPolicy);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  async function fetchSessions() {
    const session = getHinoraSession();
    const userId = session?.userId?.trim();
    const apiBaseUrl = getApiBaseUrl();
    if (!userId || !apiBaseUrl) {
      return;
    }

    const params = new URLSearchParams({ userId });
    const currentSessionId = session?.sessionId;
    if (currentSessionId) {
      params.set("sessionId", currentSessionId);
    }

    const response = await fetch(`${apiBaseUrl}/auth/sessions?${params.toString()}`);
    if (!response.ok) {
      throw new Error("Unable to load sessions.");
    }

    const payload = (await response.json()) as {
      currentSession: SessionRecord | null;
      otherSessions: SessionRecord[];
    };
    setCurrentSession(payload.currentSession);
    setOtherSessions(payload.otherSessions ?? []);
  }

  async function syncCurrentDeviceSession() {
    const session = getHinoraSession();
    const userId = session?.userId?.trim();
    const apiBaseUrl = getApiBaseUrl();
    if (!userId || !apiBaseUrl) {
      return;
    }

    setSessionsLoading(true);
    setSessionMessage(null);
    try {
      const touchResponse = await fetch(`${apiBaseUrl}/auth/sessions/touch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          sessionId: session?.sessionId,
          ...collectDeviceClientInfo(),
        }),
      });
      const touched = (await touchResponse.json().catch(() => null)) as { id?: string } | null;
      if (touchResponse.ok && touched?.id) {
        patchHinoraSession({ sessionId: touched.id });
      }
      await fetchSessions();
    } catch {
      setSessionMessage("Unable to load your devices and sessions.");
    } finally {
      setSessionsLoading(false);
    }
  }

  useEffect(() => {
    void syncCurrentDeviceSession();
  }, []);

  async function revokeRemoteSession(sessionId: string) {
    const session = getHinoraSession();
    const userId = session?.userId?.trim();
    const apiBaseUrl = getApiBaseUrl();
    if (!userId || !apiBaseUrl) {
      return;
    }

    setSessionActionId(sessionId);
    setSessionMessage(null);
    try {
      const response = await fetch(`${apiBaseUrl}/auth/sessions/${sessionId}/revoke`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, sessionId: session?.sessionId }),
      });
      if (!response.ok) {
        throw new Error("Unable to sign out that device.");
      }
      setOtherSessions((current) => current.filter((item) => item.id !== sessionId));
    } catch (error: unknown) {
      setSessionMessage(
        error instanceof Error ? error.message : "Unable to sign out that device.",
      );
    } finally {
      setSessionActionId(null);
    }
  }

  async function revokeAllOtherSessions() {
    const session = getHinoraSession();
    const userId = session?.userId?.trim();
    const currentSessionId = session?.sessionId;
    const apiBaseUrl = getApiBaseUrl();
    if (!userId || !currentSessionId || !apiBaseUrl) {
      setSessionMessage("Sign in again to manage other devices.");
      return;
    }

    setSessionActionId("all");
    setSessionMessage(null);
    try {
      const response = await fetch(`${apiBaseUrl}/auth/sessions/revoke-others`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, sessionId: currentSessionId }),
      });
      if (!response.ok) {
        throw new Error("Unable to sign out other devices.");
      }
      setOtherSessions([]);
    } catch (error: unknown) {
      setSessionMessage(
        error instanceof Error ? error.message : "Unable to sign out other devices.",
      );
    } finally {
      setSessionActionId(null);
    }
  }

  const nameParts = useMemo(() => {
    const firstName = profileForm.firstName.trim() || profileName.trim().split(/\s+/)[0] || "";
    const lastName =
      profileForm.lastName.trim() ||
      profileName.trim().split(/\s+/).slice(1).join(" ") ||
      "";
    const initials = `${firstName[0] ?? ""}${lastName[0] ?? ""}`.toUpperCase() || "U";
    return {
      firstName,
      lastName,
      initials,
    };
  }, [profileForm.firstName, profileForm.lastName, profileName]);

  const securityActivity = useMemo(() => {
    const fromActivity = activityState.activities.slice(0, 6).map((item) => ({
      id: item.id,
      title: item.title,
      when: formatFirstLogin(item.dateValue),
    }));
    if (fromActivity.length > 0) {
      return fromActivity;
    }

    return [currentSession, ...otherSessions]
      .filter((session): session is SessionRecord => Boolean(session))
      .sort(
        (left, right) =>
          new Date(right.firstLoginAt).getTime() - new Date(left.firstLoginAt).getTime(),
      )
      .slice(0, 4)
      .map((session) => ({
        id: session.id,
        title: `New sign-in on ${session.deviceName}`,
        when: formatFirstLogin(session.firstLoginAt),
      }));
  }, [activityState.activities, currentSession, otherSessions]);

  function updateProfileField<K extends keyof typeof profileForm>(key: K, value: (typeof profileForm)[K]) {
    setProfileForm((current) => ({ ...current, [key]: value }));
  }

  function cancelEditProfile() {
    if (profileUser) {
      applyUserToForm(profileUser);
    }
    setIsEditingProfile(false);
    setProfileMessage(null);
  }

  async function saveProfile() {
    const session = getHinoraSession();
    const userId = session?.userId?.trim() ?? profileUser?.id;
    if (!userId) {
      setProfileMessage({ type: "error", text: "You need to sign in again to update your profile." });
      return;
    }

    if (!profileForm.firstName.trim() || !profileForm.lastName.trim() || !profileForm.email.trim()) {
      setProfileMessage({ type: "error", text: "First name, last name, and email are required." });
      return;
    }

    setIsSavingProfile(true);
    setProfileMessage(null);

    try {
      const apiBaseUrl = getApiBaseUrl();
      const response = await fetch(`${apiBaseUrl}/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: profileForm.firstName.trim(),
          lastName: profileForm.lastName.trim(),
          preferredName: profileForm.preferredName.trim() || null,
          jobTitle: profileForm.jobTitle.trim() || null,
          phone: profileForm.phone.trim() || null,
        }),
      });

      const payload = (await response.json().catch(() => null)) as ProfileUser | { message?: string } | null;
      if (!response.ok) {
        const message =
          payload && "message" in payload && typeof payload.message === "string"
            ? payload.message
            : "Unable to save profile.";
        throw new Error(message);
      }

      const saved = payload as ProfileUser;
      setProfileUser(saved);
      applyUserToForm(saved);
      setIsEditingProfile(false);

      const nextSession = {
        ...(session ?? {}),
        userId,
        email: saved.email,
        name: saved.fullName,
        roleTitle: saved.roleTitle,
        role: saved.role,
      };
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextSession));
      setProfileMessage({ type: "success", text: "Profile updated successfully." });
    } catch (error: unknown) {
      setProfileMessage({
        type: "error",
        text: error instanceof Error ? error.message : "Unable to save profile.",
      });
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function updatePassword() {
    const session = getHinoraSession();
    const userId = session?.userId?.trim() ?? profileUser?.id;
    if (!userId) {
      setPasswordMessage({ type: "error", text: "You need to sign in again to change your password." });
      return;
    }
    if (!currentPassword.trim() || !newPassword.trim() || !confirmPassword.trim()) {
      setPasswordMessage({ type: "error", text: "Enter your current password and a new password." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: "error", text: "New password and confirmation do not match." });
      return;
    }
    if (evaluatePassword(newPassword).some((requirement) => !requirement.met)) {
      setPasswordMessage({ type: "error", text: "New password does not meet the security requirements." });
      return;
    }

    setIsSavingPassword(true);
    setPasswordMessage(null);
    try {
      const apiBaseUrl = getApiBaseUrl();
      const response = await fetch(`${apiBaseUrl}/users/${userId}/password`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          password: newPassword,
          mustChangePassword: false,
        }),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        throw new Error(payload?.message || "Unable to update password.");
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage({ type: "success", text: "Password updated successfully." });
    } catch (error: unknown) {
      setPasswordMessage({
        type: "error",
        text: error instanceof Error ? error.message : "Unable to update password.",
      });
    } finally {
      setIsSavingPassword(false);
    }
  }

  async function startEmailMfa() {
    const userId = getHinoraSession()?.userId?.trim() ?? profileUser?.id;
    const apiBaseUrl = getApiBaseUrl();
    if (!userId || !apiBaseUrl) {
      setMfaMessage({ type: "error", text: "Sign in again to turn on email codes." });
      return;
    }
    setMfaBusy(true);
    setMfaMessage(null);
    try {
      const response = await fetch(`${apiBaseUrl}/auth/mfa/email/enroll`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const payload = (await response.json().catch(() => null)) as {
        message?: string;
        mfaToken?: string;
        debugCode?: string;
        mfaEmailEnabled?: boolean;
      } | null;
      if (!response.ok) {
        throw new Error(payload?.message ?? "Unable to send a confirmation code.");
      }
      if (payload?.mfaEmailEnabled) {
        setProfileUser((current) => (current ? { ...current, mfaEmailEnabled: true } : current));
        setMfaMessage({ type: "success", text: "Email codes are already on." });
        return;
      }
      setMfaToken(payload?.mfaToken ?? "");
      setMfaDebug(payload?.debugCode ?? "");
      setMfaCode("");
      setMfaMessage({ type: "success", text: "We sent a confirmation code to your email." });
    } catch (error: unknown) {
      setMfaMessage({
        type: "error",
        text: error instanceof Error ? error.message : "Unable to send a confirmation code.",
      });
    } finally {
      setMfaBusy(false);
    }
  }

  async function confirmEmailMfa() {
    const apiBaseUrl = getApiBaseUrl();
    if (!apiBaseUrl) {
      setMfaMessage({ type: "error", text: "API is not configured." });
      return;
    }
    setMfaBusy(true);
    setMfaMessage(null);
    try {
      const response = await fetch(`${apiBaseUrl}/auth/mfa/email/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mfaToken, code: mfaCode }),
      });
      const payload = (await response.json().catch(() => null)) as {
        message?: string;
        mfaEmailEnabled?: boolean;
      } | null;
      if (!response.ok) {
        throw new Error(payload?.message ?? "Unable to confirm that code.");
      }
      const enabled = Boolean(payload?.mfaEmailEnabled);
      setProfileUser((current) => (current ? { ...current, mfaEmailEnabled: enabled } : current));
      setMfaToken("");
      setMfaCode("");
      setMfaDebug("");
      setMfaDisablePassword("");
      setMfaMessage({
        type: "success",
        text: enabled
          ? "Email codes are on. You’ll need a code at the next sign-in."
          : "Email codes are off.",
      });
    } catch (error: unknown) {
      setMfaMessage({
        type: "error",
        text: error instanceof Error ? error.message : "Unable to confirm that code.",
      });
    } finally {
      setMfaBusy(false);
    }
  }

  async function disableEmailMfa() {
    const userId = getHinoraSession()?.userId?.trim() ?? profileUser?.id;
    const apiBaseUrl = getApiBaseUrl();
    if (!userId || !apiBaseUrl) {
      setMfaMessage({ type: "error", text: "Sign in again to turn off email codes." });
      return;
    }
    setMfaBusy(true);
    setMfaMessage(null);
    try {
      const response = await fetch(`${apiBaseUrl}/auth/mfa/email/disable`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, password: mfaDisablePassword }),
      });
      const payload = (await response.json().catch(() => null)) as {
        message?: string;
        mfaToken?: string;
        debugCode?: string;
        mfaEmailEnabled?: boolean;
      } | null;
      if (!response.ok) {
        throw new Error(payload?.message ?? "Unable to turn off email codes.");
      }
      if (payload?.mfaToken) {
        setMfaToken(payload.mfaToken);
        setMfaDebug(payload.debugCode ?? "");
        setMfaCode("");
        setMfaMessage({
          type: "success",
          text: "Enter the code we emailed you to finish turning off email codes.",
        });
        return;
      }
      setProfileUser((current) => (current ? { ...current, mfaEmailEnabled: false } : current));
      setMfaDisablePassword("");
      setMfaMessage({ type: "success", text: "Email codes are off." });
    } catch (error: unknown) {
      setMfaMessage({
        type: "error",
        text: error instanceof Error ? error.message : "Unable to turn off email codes.",
      });
    } finally {
      setMfaBusy(false);
    }
  }

  function handlePhotoSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setProfileMessage({ type: "error", text: "Please choose an image file." });
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setProfileMessage({ type: "error", text: "Photo must be 2 MB or smaller." });
      return;
    }

    const userId = profileUser?.id ?? getHinoraSession()?.userId;
    if (!userId) {
      setProfileMessage({ type: "error", text: "Sign in again to update your photo." });
      return;
    }

    const preview = URL.createObjectURL(file);
    setAvatarUrl(preview);

    void (async () => {
      try {
        const uploaded = await uploadProfileAvatar(userId, file);
        setAvatarUrl(resolveAvatarSrc(uploaded) ?? preview);
        setProfileMessage({ type: "success", text: "Profile photo updated." });
      } catch (error: unknown) {
        URL.revokeObjectURL(preview);
        setAvatarUrl(resolveAvatarSrc(loadProfileAvatar(userId)));
        setProfileMessage({
          type: "error",
          text: error instanceof Error ? error.message : "Unable to update profile photo.",
        });
      }
    })();
  }

  async function savePreferences(
    next = preferences,
    options?: { silent?: boolean },
  ) {
    const userId = getHinoraSession()?.userId?.trim() ?? profileUser?.id;
    if (!userId) {
      if (!options?.silent) {
        setPreferencesMessage({
          type: "error",
          text: "Sign in again to save preferences.",
        });
      }
      return;
    }

    const serialized = JSON.stringify(next);
    if (serialized === lastSavedPreferences.current) {
      return;
    }

    if (!options?.silent) {
      setIsSavingPreferences(true);
      setPreferencesMessage(null);
    }

    try {
      const saved = await persistProfilePreferences(userId, next);
      lastSavedPreferences.current = JSON.stringify(saved);
      setPreferences(saved);
      applyDisplayPreferences(saved);
      if (saved.theme !== theme) {
        setTheme(saved.theme);
      }
      if (!options?.silent) {
        setPreferencesMessage({ type: "success", text: "Preferences saved." });
      }
    } catch (error: unknown) {
      if (!options?.silent) {
        setPreferencesMessage({
          type: "error",
          text: error instanceof Error ? error.message : "Unable to save preferences.",
        });
      }
    } finally {
      if (!options?.silent) {
        setIsSavingPreferences(false);
      }
    }
  }

  const isPreferencesDirty =
    Boolean(lastSavedPreferences.current) &&
    JSON.stringify(preferences) !== lastSavedPreferences.current;

  const personalComplete = Boolean(
    profileForm.firstName.trim() &&
      profileForm.lastName.trim() &&
      profileForm.email.trim() &&
      profileForm.phone.trim(),
  );

  const completionItems = [
    { label: "Personal Information", done: personalComplete },
    { label: "Security Setup", done: true },
    { label: "Preferences", done: true },
  ];
  const completionPercent = Math.round(
    (completionItems.filter((item) => item.done).length / completionItems.length) * 100,
  );

  const passwordRequirements = evaluatePassword(newPassword);
  const mfaForced =
    mfaPolicy === "all" || (mfaPolicy === "admins" && profileUser?.role === "ADMIN");
  const mfaEnabled = Boolean(mfaForced || profileUser?.mfaEmailEnabled);
  const securityChecklist = [
    "Strong password",
    mfaEnabled ? "Email sign-in codes enabled" : "Email sign-in codes off",
    profileEmail ? "Account email on file" : "Account email missing",
    profileForm.phone.trim() ? "Phone on file" : "Phone not set",
    "No active security alerts",
  ];
  const securityTips = [
    {
      title: "Use a strong password",
      description: "Avoid using personal information in your password.",
    },
    {
      title: "Keep your recovery options updated",
      description: "This helps you regain access if needed.",
    },
    {
      title: "Review your active sessions",
      description: "Sign out of devices you no longer use.",
    },
  ];

  return (
    <DashboardShell
      variant={variant}
      profileName={profileName}
      profileRole={profileRole}
      avatarText={nameParts.initials}
      notificationCount={3}
    >
      <div className="px-4 py-5 md:px-5 xl:px-6">
        <div className="mb-5">
          <h1 className="text-[2rem] font-extrabold leading-tight text-slate-900">Profile</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage your personal information, security, and preferences.
          </p>
        </div>

        <div className="mb-5 overflow-x-auto border-b border-slate-200">
          <div className="flex min-w-max gap-1">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              const Icon = tab.Icon;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => openTab(tab.id)}
                  className={cx(
                    "relative inline-flex items-center gap-2 px-3.5 py-3 text-sm font-semibold transition",
                    active
                      ? "text-[var(--color-active-menu)]"
                      : "text-slate-500 hover:text-slate-700",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{tab.label}</span>
                  {active ? (
                    <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[var(--color-active-menu)]" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-4">
            {activeTab === "personal" ? (
              <>
                <section className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)] sm:p-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">Personal Information</h2>
                      <p className="mt-1 text-sm text-slate-500">
                        View and manage your personal details.
                      </p>
                    </div>
                    {isEditingProfile ? (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={cancelEditProfile}
                          disabled={isSavingProfile}
                          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                        >
                          <X className="h-4 w-4" />
                          <span>Cancel</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void saveProfile()}
                          disabled={isSavingProfile}
                          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--color-active-menu)] px-4 text-sm font-semibold text-white disabled:opacity-60"
                        >
                          <Check className="h-4 w-4" />
                          <span>{isSavingProfile ? "Saving..." : "Save Changes"}</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMessage(null);
                          setIsEditingProfile(true);
                        }}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--color-active-menu)] px-4 text-sm font-semibold text-white"
                      >
                        <Pencil className="h-4 w-4" />
                        <span>Edit Profile</span>
                      </button>
                    )}
                  </div>

                  {profileMessage ? (
                    <div
                      className={cx(
                        "mt-4 rounded-xl border px-4 py-3 text-sm font-medium",
                        profileMessage.type === "success"
                          ? "border-emerald-200 bg-emerald-50 text-[var(--color-success)]"
                          : "border-red-200 bg-red-50 text-[var(--color-error)]",
                      )}
                    >
                      {profileMessage.text}
                    </div>
                  ) : null}

                  <div className="mt-6 flex flex-col gap-6 lg:flex-row">
                    <div className="relative mx-auto h-28 w-28 shrink-0 lg:mx-0">
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={profileName}
                          className="h-full w-full rounded-full object-cover shadow-[0_12px_30px_rgba(37,99,235,0.28)]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-[var(--color-active-menu)] to-[var(--color-hover)] text-3xl font-bold text-white shadow-[0_12px_30px_rgba(37,99,235,0.28)]">
                          {nameParts.initials}
                        </div>
                      )}
                      <input
                        ref={photoInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handlePhotoSelected}
                      />
                      <button
                        type="button"
                        aria-label="Update profile photo"
                        onClick={() => photoInputRef.current?.click()}
                        className="absolute bottom-1 right-1 inline-flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[var(--color-active-menu)] text-white shadow"
                      >
                        <Camera className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="min-w-0 flex-1 space-y-4">
                      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                        <Field
                          label="First Name"
                          value={profileForm.firstName || nameParts.firstName}
                          editing={isEditingProfile}
                          onChange={(value) => updateProfileField("firstName", value)}
                        />
                        <Field
                          label="Last Name"
                          value={profileForm.lastName || nameParts.lastName}
                          editing={isEditingProfile}
                          onChange={(value) => updateProfileField("lastName", value)}
                        />
                        <Field
                          label="Preferred Name"
                          value={profileForm.preferredName || nameParts.firstName}
                          editing={isEditingProfile}
                          onChange={(value) => updateProfileField("preferredName", value)}
                        />
                        <Field
                          label="Position / Job Title"
                          value={profileForm.jobTitle || profileUser?.jobTitle || profileRole}
                          editing={isEditingProfile}
                          onChange={(value) => updateProfileField("jobTitle", value)}
                        />
                        <Field
                          label="Department"
                          value={profileUser?.department || "—"}
                          locked
                        />
                        <Field
                          label="Location"
                          value={profileUser?.location || "—"}
                          locked
                        />
                        <Field
                          label="Employee ID"
                          value={profileUser?.employeeId || "—"}
                          locked
                        />
                        <Field
                          label="Email Address"
                          value={profileForm.email || profileEmail}
                          type="email"
                          locked
                        />
                        <Field
                          label="Phone Number"
                          value={profileForm.phone}
                          type="tel"
                          editing={isEditingProfile}
                          onChange={(value) => updateProfileField("phone", value)}
                        />
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500">
                        Some information is managed by your administrator and cannot be changed.
                      </div>
                    </div>
                  </div>
                </section>

                <section className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)] sm:p-6">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Work Information</h2>
                    <p className="mt-1 text-sm text-slate-500">View your work-related details.</p>
                  </div>
                  <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                    <Field
                      label="Account Type"
                      value={accountTypeLabel(profileUser?.role ?? (variant === "admin" ? "ADMIN" : "EMPLOYEE"))}
                      locked
                    />
                    <Field label="Role" value={profileUser?.roleTitle || profileRole} locked />
                    <Field
                      label="Reporting To"
                      value={profileUser?.reportsTo?.fullName || "—"}
                      locked
                    />
                    <Field
                      label="Date Hired"
                      value={formatProfileDate(profileUser?.dateHired)}
                      locked
                    />
                  </div>
                </section>
              </>
            ) : null}

            {activeTab === "security" ? (
              <>
                <section className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)] sm:p-6">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Change Password</h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Keep your password strong and secure.
                    </p>
                  </div>

                  <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
                    <div className="space-y-3">
                      <PasswordField
                        label="Current Password"
                        value={currentPassword}
                        visible={showCurrentPassword}
                        onToggle={() => setShowCurrentPassword((current) => !current)}
                        onChange={setCurrentPassword}
                      />
                      <PasswordField
                        label="New Password"
                        value={newPassword}
                        visible={showNewPassword}
                        onToggle={() => setShowNewPassword((current) => !current)}
                        onChange={setNewPassword}
                      />
                      <PasswordField
                        label="Confirm New Password"
                        value={confirmPassword}
                        visible={showConfirmPassword}
                        onToggle={() => setShowConfirmPassword((current) => !current)}
                        onChange={setConfirmPassword}
                      />
                    </div>

                    <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4">
                      <div className="flex items-start gap-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[var(--color-active-menu)]">
                          <ShieldCheck className="h-4.5 w-4.5" />
                        </span>
                        <div>
                          <div className="text-sm font-bold text-slate-900">Password must contain:</div>
                          <ul className="mt-3 space-y-2">
                            {passwordRequirements.map((requirement) => (
                              <li
                                key={requirement.label}
                                className="flex items-start gap-2 text-sm font-medium text-slate-600"
                              >
                                <CheckCircle2
                                  className={cx(
                                    "mt-0.5 h-4 w-4 shrink-0",
                                    requirement.met
                                      ? "text-[var(--color-success)]"
                                      : "text-slate-300",
                                  )}
                                />
                                <span>{requirement.label}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>

                  {passwordMessage ? (
                    <div
                      className={cx(
                        "mt-4 rounded-xl border px-4 py-3 text-sm font-medium",
                        passwordMessage.type === "success"
                          ? "border-emerald-200 bg-emerald-50 text-[var(--color-success)]"
                          : "border-red-200 bg-red-50 text-[var(--color-error)]",
                      )}
                    >
                      {passwordMessage.text}
                    </div>
                  ) : null}

                  <div className="mt-5 flex justify-end">
                    <button
                      type="button"
                      onClick={() => void updatePassword()}
                      disabled={isSavingPassword}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--color-active-menu)] px-4 text-sm font-semibold text-white disabled:opacity-60"
                    >
                      <Lock className="h-4 w-4" />
                      <span>{isSavingPassword ? "Updating..." : "Update Password"}</span>
                    </button>
                  </div>
                </section>

                <section className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)] sm:p-6">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Multi-Factor Authentication (MFA)
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      After your password, Hinora emails a 6-digit code to {profileEmail || "your account email"}.
                    </p>
                  </div>

                  {(() => {
                    const forced =
                      mfaPolicy === "all" ||
                      (mfaPolicy === "admins" && profileUser?.role === "ADMIN");
                    const enabled = Boolean(forced || profileUser?.mfaEmailEnabled);
                    return (
                      <>
                  <div
                    className={cx(
                      "mt-5 flex flex-col gap-3 rounded-2xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between",
                      enabled
                        ? "border-emerald-100 bg-emerald-50/80"
                        : "border-slate-200 bg-slate-50/80",
                    )}
                  >
                    <div
                      className={cx(
                        "flex items-center gap-2.5 text-sm font-semibold",
                        enabled ? "text-emerald-700" : "text-slate-600",
                      )}
                    >
                      {enabled ? <ShieldCheck className="h-4.5 w-4.5" /> : <ShieldAlert className="h-4.5 w-4.5" />}
                      <span>
                        {forced
                          ? "Required by your organization"
                          : enabled
                            ? "Email codes are on"
                            : "Email codes are off"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-4">
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[var(--color-active-menu)] shadow-sm">
                        <Mail className="h-4.5 w-4.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-slate-900">Email one-time code</div>
                        <div className="mt-1 text-xs text-slate-500">
                          Codes are sent from your mail server to {profileEmail || "your email"}.
                        </div>
                      </div>
                      {enabled ? (
                        <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-[0.7rem] font-bold text-[var(--color-success)]">
                          {forced ? "Required" : "On"}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {mfaToken ? (
                    <div className="mt-4 space-y-3">
                      <label className="text-sm font-semibold text-slate-800" htmlFor="mfa-enroll-code">
                        Enter the code we emailed you
                      </label>
                      <input
                        id="mfa-enroll-code"
                        inputMode="numeric"
                        maxLength={6}
                        value={mfaCode}
                        onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                        className="h-11 w-full rounded-xl border border-slate-200 px-3 text-center text-lg tracking-[0.35em] outline-none focus:border-[var(--color-active-menu)]"
                      />
                      {mfaDebug ? (
                        <p className="text-sm font-semibold text-amber-700">
                          Mail server is not configured yet. Dev code: {mfaDebug}
                        </p>
                      ) : null}
                      <button
                        type="button"
                        disabled={mfaBusy || mfaCode.length !== 6}
                        onClick={() => void confirmEmailMfa()}
                        className="inline-flex h-11 items-center justify-center rounded-xl bg-[var(--color-active-menu)] px-4 text-sm font-semibold text-white disabled:opacity-60"
                      >
                        {mfaBusy ? "Confirming..." : "Confirm code"}
                      </button>
                    </div>
                  ) : !enabled ? (
                    <div className="mt-4 flex justify-end">
                      <button
                        type="button"
                        disabled={mfaBusy}
                        onClick={() => void startEmailMfa()}
                        className="inline-flex h-11 items-center justify-center rounded-xl bg-[var(--color-active-menu)] px-4 text-sm font-semibold text-white disabled:opacity-60"
                      >
                        {mfaBusy ? "Sending..." : "Turn on email codes"}
                      </button>
                    </div>
                  ) : !forced ? (
                    <div className="mt-4 space-y-3">
                      <label className="text-sm font-semibold text-slate-800" htmlFor="mfa-disable-password">
                        Current password to turn off
                      </label>
                      <div className="relative">
                        <input
                          id="mfa-disable-password"
                          type={showMfaDisablePassword ? "text" : "password"}
                          value={mfaDisablePassword}
                          onChange={(event) => setMfaDisablePassword(event.target.value)}
                          className="h-11 w-full rounded-xl border border-slate-200 px-3 pr-11 text-sm outline-none focus:border-[var(--color-active-menu)]"
                        />
                        <button
                          type="button"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                          onClick={() => setShowMfaDisablePassword((current) => !current)}
                        >
                          {showMfaDisablePassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={mfaBusy || !mfaDisablePassword.trim()}
                          onClick={() => void disableEmailMfa()}
                          className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 disabled:opacity-60"
                        >
                          {mfaBusy ? "Turning off..." : "Turn off email codes"}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {mfaMessage ? (
                    <div
                      className={cx(
                        "mt-4 rounded-xl border px-4 py-3 text-sm font-medium",
                        mfaMessage.type === "success"
                          ? "border-emerald-200 bg-emerald-50 text-[var(--color-success)]"
                          : "border-red-200 bg-red-50 text-[var(--color-error)]",
                      )}
                    >
                      {mfaMessage.text}
                    </div>
                  ) : null}

                  <div className="mt-4 flex items-start gap-2 text-sm text-slate-500">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <span>
                      You do not need an authenticator app. Check the inbox for the address on this account.
                    </span>
                  </div>
                      </>
                    );
                  })()}
                </section>

                <section className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)] sm:p-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">Recovery Options</h2>
                      <p className="mt-1 text-sm text-slate-500">
                        Sign-in codes go to your account email. Update email or phone on Personal.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openTab("personal")}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700"
                    >
                      <Pencil className="h-4 w-4" />
                      <span>Edit on Personal</span>
                    </button>
                  </div>

                  <div className="mt-5 space-y-3">
                    <button
                      type="button"
                      onClick={() => openTab("personal")}
                      className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-left transition hover:bg-slate-50"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[var(--color-active-menu)] shadow-sm">
                        <Mail className="h-4.5 w-4.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-slate-900">Account email</div>
                        <div className="mt-0.5 truncate text-sm text-slate-500">
                          {profileEmail || "No email on this account"}
                        </div>
                      </div>
                      {profileEmail ? (
                        <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-[0.7rem] font-bold text-[var(--color-success)]">
                          Used for codes
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[0.7rem] font-bold text-slate-500">
                          Missing
                        </span>
                      )}
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    </button>

                    <button
                      type="button"
                      onClick={() => openTab("personal")}
                      className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-left transition hover:bg-slate-50"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[var(--color-active-menu)] shadow-sm">
                        <Phone className="h-4.5 w-4.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-slate-900">Phone</div>
                        <div className="mt-0.5 truncate text-sm text-slate-500">
                          {profileForm.phone.trim() || "Not set"}
                        </div>
                      </div>
                      {profileForm.phone.trim() ? (
                        <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-[0.7rem] font-bold text-[var(--color-success)]">
                          On file
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[0.7rem] font-bold text-slate-500">
                          Optional
                        </span>
                      )}
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    </button>
                  </div>
                </section>
              </>
            ) : null}

            {activeTab === "devices" ? (
              <section className="rounded-[22px] border border-slate-200 bg-white p-6 shadow-[0_10px_30px_rgba(15,23,42,0.04)] sm:p-7">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Devices & Active Sessions</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Manage devices currently signed in to your Hinora account.
                  </p>
                </div>

                {sessionMessage ? (
                  <p className="mt-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                    {sessionMessage}
                  </p>
                ) : null}

                <div className="mt-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">Current Session</h3>
                    <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-[0.7rem] font-bold text-[var(--color-success)]">
                      This device
                    </span>
                  </div>

                  {sessionsLoading && !currentSession ? (
                    <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-6 text-sm font-medium text-slate-500">
                      Capturing this device...
                    </div>
                  ) : currentSession ? (
                    <div className="mt-3 rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4 sm:p-5">
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="flex min-w-0 items-start gap-3.5">
                          {(() => {
                            const presentation = devicePresentation(currentSession.deviceType);
                            const CurrentIcon = presentation.Icon;
                            return (
                              <span
                                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${presentation.iconTone}`}
                              >
                                <CurrentIcon className="h-5 w-5" aria-hidden />
                              </span>
                            );
                          })()}
                          <div className="min-w-0">
                            <div className="text-base font-bold text-slate-900">
                              {currentSession.deviceName}
                            </div>
                            <div className="mt-1 text-sm text-slate-500">
                              {[currentSession.browser, currentSession.os].filter(Boolean).join(" • ")}
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
                              <span className="inline-flex items-center gap-1.5">
                                <MapPin className="h-3.5 w-3.5" />
                                {currentSession.location}
                              </span>
                              <span>
                                IP: {currentSession.ipAddress || "Unavailable"}
                              </span>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-[var(--color-success)]">
                                <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-success)]" />
                                {isActiveNow(currentSession.lastActiveAt)
                                  ? "Active now"
                                  : formatLastActive(currentSession.lastActiveAt)}
                              </span>
                              <span className="text-xs font-medium text-slate-500">
                                First login: {formatFirstLogin(currentSession.firstLoginAt)}
                              </span>
                              <span className="text-xs font-medium text-slate-500">
                                Last active: {formatLastActive(currentSession.lastActiveAt)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-white px-3.5 py-3 lg:max-w-[220px]">
                          <ShieldCheck className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[var(--color-success)]" />
                          <p className="text-sm font-medium leading-5 text-slate-600">
                            This is your current session. You&apos;re all set!
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-6 text-sm font-medium text-slate-500">
                      Sign in again to start tracking this device.
                    </div>
                  )}
                </div>

                <div className="mt-7">
                  <h3 className="text-sm font-bold text-slate-900">Other Active Sessions</h3>
                  <div className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-200">
                    {otherSessions.length === 0 ? (
                      <div className="px-4 py-6 text-sm font-medium text-slate-500 sm:px-5">
                        You&apos;re only signed in on this device.
                      </div>
                    ) : (
                      otherSessions.map((session) => {
                        const presentation = devicePresentation(session.deviceType);
                        const SessionIcon = presentation.Icon;
                        return (
                          <div
                            key={session.id}
                            className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                          >
                            <div className="flex min-w-0 items-start gap-3.5">
                              <span
                                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${presentation.iconTone}`}
                              >
                                <SessionIcon className="h-5 w-5" />
                              </span>
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-slate-900">
                                  {session.deviceName}
                                </div>
                                <div className="mt-0.5 text-sm text-slate-500">
                                  {[session.browser, session.os].filter(Boolean).join(" • ")}
                                </div>
                                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin className="h-3 w-3" />
                                    {session.location}
                                  </span>
                                  <span>IP: {session.ipAddress || "Unavailable"}</span>
                                </div>
                                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                                  <span>Last active: {formatLastActive(session.lastActiveAt)}</span>
                                  <span>First login: {formatFirstLogin(session.firstLoginAt)}</span>
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => void revokeRemoteSession(session.id)}
                              disabled={sessionActionId === session.id}
                              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              <LogOut className="h-3.5 w-3.5" />
                              {sessionActionId === session.id ? "Signing out..." : "Sign out"}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-red-100 bg-red-50/70 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
                      <ShieldAlert className="h-4.5 w-4.5" />
                    </span>
                    <p className="text-sm font-medium leading-5 text-slate-700">
                      Don&apos;t recognize a device? Sign out from all other devices to keep your account secure.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void revokeAllOtherSessions()}
                    disabled={otherSessions.length === 0 || sessionActionId === "all"}
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <LogOut className="h-4 w-4" />
                    {sessionActionId === "all" ? "Signing out..." : "Sign out all other devices"}
                  </button>
                </div>
              </section>
            ) : null}

            {activeTab === "preferences" ? (
              <div className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Appearance & display</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Make Hinora comfortable to read and work in. Changes preview instantly and are saved from the bar at the bottom.
                  </p>
                </div>

                <section className="rounded-[22px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)] sm:p-6">
                  <h3 className="text-base font-bold text-slate-900">Theme</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Also available from the moon button in the top bar, which applies immediately.
                  </p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    {themeOptions.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => updatePreference("theme", option.id)}
                        className="text-left"
                      >
                        <ThemePreview option={option} selected={preferences.theme === option.id} />
                      </button>
                    ))}
                  </div>
                </section>

                <section className="rounded-[22px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)] sm:p-6">
                  <h3 className="text-base font-bold text-slate-900">Sidebar style</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Light uses a soft tint of the accent you pick. In dark theme the sidebar stays dark.
                  </p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {([
                      { id: "dark", label: "Dark", hint: "Navy, current" },
                      { id: "light", label: "Light", hint: "Soft tint of the accent" },
                    ] as Array<{ id: SidebarStyle; label: string; hint: string }>).map((option) => {
                      const selected = preferences.sidebarStyle === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => updatePreference("sidebarStyle", option.id)}
                          className={cx(
                            "flex items-center gap-3 rounded-2xl border px-4 py-3.5 text-left transition",
                            selected
                              ? "border-[var(--color-active-menu)] ring-4 ring-[color-mix(in_srgb,var(--color-active-menu)_18%,transparent)]"
                              : "border-slate-200 hover:border-slate-300",
                          )}
                        >
                          <span
                            className="h-10 w-10 shrink-0 rounded-xl border border-black/5"
                            style={{
                              background:
                                option.id === "dark"
                                  ? "linear-gradient(180deg,#0d1c33,#091423)"
                                  : selectedPrimaryColor.value,
                              opacity: option.id === "light" ? 0.22 : 1,
                            }}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold text-slate-900">{option.label}</span>
                            <span className="block text-xs text-slate-500">{option.hint}</span>
                          </span>
                          <span
                            className={cx(
                              "flex h-5 w-5 items-center justify-center rounded-full border-2",
                              selected
                                ? "border-[var(--color-active-menu)]"
                                : "border-slate-300 bg-white",
                            )}
                          >
                            {selected ? (
                              <span className="h-2.5 w-2.5 rounded-full bg-[var(--color-active-menu)]" />
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="rounded-[22px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)] sm:p-6">
                  <h3 className="text-base font-bold text-slate-900">Accent colour</h3>
                  <p className="mt-1 text-sm text-slate-500">Used for buttons, switches, focus rings, and the light sidebar tint.</p>
                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    {primaryColors.map((color) => {
                      const selected = preferences.primaryColor === color.id;
                      const swatch = color.id === "pink" ? accentSwatch(color.value) : color.value;
                      return (
                        <button
                          key={color.id}
                          type="button"
                          aria-label={color.label}
                          onClick={() => updatePreference("primaryColor", color.id)}
                          className={cx(
                            "flex h-9 w-9 items-center justify-center rounded-full transition",
                            selected ? "ring-2 ring-offset-2" : "hover:scale-105",
                          )}
                          style={{
                            backgroundColor: swatch,
                            ...(selected ? { boxShadow: `0 0 0 2px ${color.value}` } : {}),
                          }}
                        >
                          {selected ? (
                            <Check
                              className={cx(
                                "h-4 w-4",
                                isLightSwatch(swatch) ? "text-slate-800" : "text-white",
                              )}
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="rounded-[22px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)] sm:p-6">
                  <h3 className="text-base font-bold text-slate-900">Reading & motion</h3>
                  <div className="mt-4 max-w-md">
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">Font size</label>
                    <DropdownSelect
                      value={preferences.fontSize}
                      onChange={(value) => {
                        if (value) updatePreference("fontSize", value);
                      }}
                      options={[
                        { value: "Small", label: "Small" },
                        { value: "Medium (Default)", label: "Medium (Default)" },
                        { value: "Large", label: "Large" },
                        { value: "Extra Large", label: "Extra Large" },
                      ]}
                      allowClear={false}
                      aria-label="Font size"
                    />
                  </div>
                  <div className="mt-4 space-y-3">
                    <PreferenceToggle
                      label="Compact mode"
                      description="Tighter spacing so more fits on screen."
                      checked={preferences.compactMode}
                      onChange={(checked) => updatePreference("compactMode", checked)}
                    />
                    <PreferenceToggle
                      label="Reduce motion"
                      description="Turn off animations and transitions."
                      checked={preferences.reduceMotion}
                      onChange={(checked) => updatePreference("reduceMotion", checked)}
                    />
                  </div>
                </section>
              </div>
            ) : null}

            {activeTab === "activity" ? <ProfileActivityPanel {...activityState} /> : null}
          </div>

          <aside className="space-y-4">
            {activeTab === "security" ? (
              <>
                <section className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
                  <div className="flex flex-col items-center text-center">
                    <div className="relative flex h-28 w-28 items-center justify-center">
                      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                        <circle
                          cx="60"
                          cy="60"
                          r="50"
                          fill="none"
                          stroke="#e2e8f0"
                          strokeWidth="10"
                        />
                        <circle
                          cx="60"
                          cy="60"
                          r="50"
                          fill="none"
                          stroke="var(--color-success)"
                          strokeWidth="10"
                          strokeLinecap="round"
                          strokeDasharray={`${2 * Math.PI * 50}`}
                          strokeDashoffset={`${2 * Math.PI * 50 * (1 - 0.92)}`}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <ShieldCheck className="h-6 w-6 text-[var(--color-success)]" />
                      </div>
                    </div>
                    <h3 className="mt-3 text-base font-bold text-slate-900">Strong Security Score</h3>
                    <p className="mt-1 text-sm text-slate-500">
                      Your account meets Hinora&apos;s recommended security baseline.
                    </p>
                  </div>

                  <ul className="mt-5 space-y-3">
                    {securityChecklist.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-sm font-semibold text-slate-700">
                        <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[var(--color-success)]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
                  <h3 className="text-base font-bold text-slate-900">Security Tips</h3>
                  <ul className="mt-4 space-y-4">
                    {securityTips.map((tip) => (
                      <li key={tip.title} className="flex items-start gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[var(--color-active-menu)]">
                          <Shield className="h-4 w-4" />
                        </span>
                        <div>
                          <div className="text-sm font-bold text-slate-900">{tip.title}</div>
                          <p className="mt-1 text-sm leading-5 text-slate-500">{tip.description}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-active-menu)]"
                  >
                    <span>Learn more about account security</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </section>
              </>
            ) : null}

            {activeTab === "devices" ? (
              <>
                <section className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
                  <h3 className="text-base font-bold text-slate-900">Session Summary</h3>
                  <ul className="mt-4 space-y-3">
                    <li className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[var(--color-success)]">
                          <Laptop className="h-4 w-4" />
                        </span>
                        <span className="text-sm font-semibold text-slate-700">Current Session</span>
                      </div>
                      <span className="text-lg font-extrabold text-slate-900">{currentSession ? 1 : 0}</span>
                    </li>
                    <li className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[var(--color-active-menu)]">
                          <Monitor className="h-4 w-4" />
                        </span>
                        <span className="text-sm font-semibold text-slate-700">Other Active Sessions</span>
                      </div>
                      <span className="text-lg font-extrabold text-slate-900">{otherSessions.length}</span>
                    </li>
                    <li className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                          <Shield className="h-4 w-4" />
                        </span>
                        <span className="text-sm font-semibold text-slate-700">Total Devices Used</span>
                      </div>
                      <span className="text-lg font-extrabold text-slate-900">
                        {(currentSession ? 1 : 0) + otherSessions.length}
                      </span>
                    </li>
                  </ul>
                </section>

                <section className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
                  <h3 className="text-base font-bold text-slate-900">Recent Security Activity</h3>
                  {securityActivity.length > 0 ? (
                    <ol className="relative mt-5 space-y-4 border-l border-slate-200 pl-4">
                      {securityActivity.map((item) => (
                        <li key={item.id} className="relative">
                          <span className="absolute -left-[1.35rem] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[var(--color-active-menu)] shadow" />
                          <div className="text-sm font-semibold text-slate-800">{item.title}</div>
                          <div className="mt-0.5 text-xs font-medium text-slate-500">{item.when}</div>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="mt-4 text-sm leading-6 text-slate-500">
                      {activityState.loading
                        ? "Loading recent sign-ins and security events..."
                        : "No recent security activity yet. Sign-ins, password changes, and device updates will appear here."}
                    </p>
                  )}
                </section>

                <section className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
                  <h3 className="text-base font-bold text-slate-900">Stay Secure</h3>
                  <ul className="mt-4 space-y-3">
                    {staySecureTips.map((tip) => {
                      const TipIcon = tip.Icon;
                      return (
                      <li key={tip.title} className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[var(--color-active-menu)]">
                          <TipIcon className="h-4 w-4" />
                        </span>
                        <span className="text-sm font-semibold text-slate-700">{tip.title}</span>
                      </li>
                      );
                    })}
                  </ul>
                  <button
                    type="button"
                    className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-active-menu)]"
                  >
                    <span>Learn more about account security</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </section>
              </>
            ) : null}

            {activeTab === "preferences" ? (
              <>
                <section className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
                  <h3 className="text-base font-bold text-slate-900">Preferences Summary</h3>
                  <dl className="mt-4 space-y-3 text-sm">
                    {(
                      [
                      {
                        label: "Theme",
                        value: preferences.theme.charAt(0).toUpperCase() + preferences.theme.slice(1),
                        Icon: Sun,
                      },
                      {
                        label: "Accent colour",
                        value: selectedPrimaryColor.label,
                        Icon: Palette,
                      },
                      { label: "Font Size", value: preferences.fontSize.replace(" (Default)", ""), Icon: Type },
                      {
                        label: "Compact Mode",
                        value: preferences.compactMode ? "On" : "Off",
                        Icon: SlidersHorizontal,
                      },
                      {
                        label: "Sidebar",
                        value: preferences.sidebarStyle === "light" ? "Light" : "Dark",
                        Icon: PanelLeft,
                      },
                    ] as Array<{ label: string; value: string; Icon: LucideIcon }>
                    ).map((item) => {
                      const ItemIcon = item.Icon;
                      return (
                        <div key={item.label} className="flex items-center justify-between gap-3">
                          <dt className="inline-flex items-center gap-2 text-slate-500">
                            <ItemIcon className="h-3.5 w-3.5" />
                            {item.label}
                          </dt>
                          <dd className="font-semibold text-slate-800">{item.value}</dd>
                        </div>
                      );
                    })}
                  </dl>
                </section>

                <section className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
                  <h3 className="text-base font-bold text-slate-900">Quick Tips</h3>
                  <ul className="mt-4 space-y-3">
                    {employeePreferenceTips.map((tip) => {
                      const TipIcon = tip.Icon;
                      return (
                        <li
                          key={tip.title}
                          className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-3"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[var(--color-active-menu)]">
                            <TipIcon className="h-4 w-4" />
                          </span>
                          <div>
                            <div className="text-sm font-bold text-slate-900">{tip.title}</div>
                            <p className="mt-0.5 text-xs leading-5 text-slate-500">{tip.description}</p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>

                <section className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
                  <h3 className="text-base font-bold text-slate-900">Reset Preferences</h3>
                  <p className="mt-2 text-sm leading-5 text-slate-500">
                    Restore all preferences to their defaults.
                  </p>
                  {preferencesMessage ? (
                    <p
                      className={cx(
                        "mt-3 text-sm font-semibold",
                        preferencesMessage.type === "success" ? "text-emerald-600" : "text-red-600",
                      )}
                    >
                      {preferencesMessage.text}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      void savePreferences(preferences);
                    }}
                    disabled={isSavingPreferences}
                    className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-active-menu)] text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
                  >
                    {isSavingPreferences ? "Saving..." : "Save Preferences"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      applyDisplayPreferences(defaultPreferences);
                      setTheme(defaultPreferences.theme);
                      setPreferences(defaultPreferences);
                      void savePreferences(defaultPreferences);
                    }}
                    className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-white text-sm font-semibold text-red-600 transition hover:bg-red-50"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Reset to Defaults
                  </button>
                </section>
              </>
            ) : null}

            {activeTab === "activity" ? (
              <ProfileActivitySidebar
                activities={activityState.activities}
                devices={[currentSession, ...otherSessions]
                  .filter((session): session is SessionRecord => Boolean(session))
                  .map((session) => ({
                    id: session.id,
                    deviceName: session.deviceName,
                    deviceType: session.deviceType,
                    browser: session.browser,
                    os: session.os,
                    location: session.location,
                    isCurrent: session.isCurrent,
                  }))}
                onViewDevices={() => openTab("devices")}
                onOpenSecurity={() => openTab("security")}
              />
            ) : null}

            {activeTab !== "security" &&
            activeTab !== "devices" &&
            activeTab !== "preferences" &&
            activeTab !== "activity" ? (
              <>
                <section className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
                  <div className="flex flex-col items-center text-center">
                    <div className="relative flex h-28 w-28 items-center justify-center">
                      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                        <circle
                          cx="60"
                          cy="60"
                          r="50"
                          fill="none"
                          stroke="#e2e8f0"
                          strokeWidth="10"
                        />
                        <circle
                          cx="60"
                          cy="60"
                          r="50"
                          fill="none"
                          stroke="var(--color-active-menu)"
                          strokeWidth="10"
                          strokeLinecap="round"
                          strokeDasharray={`${2 * Math.PI * 50}`}
                          strokeDashoffset={`${2 * Math.PI * 50 * (1 - completionPercent / 100)}`}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <div className="text-2xl font-extrabold text-slate-900">{completionPercent}%</div>
                        <div className="text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-slate-400">
                          Complete
                        </div>
                      </div>
                    </div>
                    <h3 className="mt-3 text-base font-bold text-slate-900">Profile Completion</h3>
                    <p className="mt-1 text-sm text-slate-500">
                      Finish the remaining items to complete your profile.
                    </p>
                  </div>

                  <ul className="mt-5 space-y-3">
                    {completionItems.map((item) => (
                      <li key={item.label} className="flex items-center gap-2.5 text-sm font-semibold">
                        {item.done ? (
                          <CheckCircle2 className="h-4.5 w-4.5 text-[var(--color-success)]" />
                        ) : (
                          <Circle className="h-4.5 w-4.5 text-[var(--color-active-menu)]" />
                        )}
                        <span className={item.done ? "text-slate-700" : "text-slate-500"}>
                          {item.label}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
                  <div className="flex items-center gap-2">
                    <UserRound className="h-4.5 w-4.5 text-[var(--color-active-menu)]" />
                    <h3 className="text-base font-bold text-slate-900">Account Status</h3>
                  </div>

                  <dl className="mt-4 space-y-3 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Status</dt>
                      <dd
                        className={cx(
                          "inline-flex rounded-full px-2.5 py-1 text-xs font-bold",
                          profileUser?.status === "ACTIVE"
                            ? "bg-emerald-50 text-[var(--color-success)]"
                            : profileUser?.status === "LOCKED"
                              ? "bg-red-50 text-[var(--color-error)]"
                              : "bg-amber-50 text-[var(--color-warning)]",
                        )}
                      >
                        {statusLabel(profileUser?.status ?? "ACTIVE")}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Last Login</dt>
                      <dd className="font-semibold text-slate-800">
                        {formatLastLogin(profileUser?.lastLoginAt)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Member Since</dt>
                      <dd className="font-semibold text-slate-800">
                        {formatProfileDate(profileUser?.dateHired || profileUser?.createdAt)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Password Changed</dt>
                      <dd className="font-semibold text-slate-800">Jun 20, 2026</dd>
                    </div>
                  </dl>

                  <button
                    type="button"
                    onClick={() => openTab("activity")}
                    className="mt-5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    <History className="h-4 w-4" />
                    <span>View Account Activity</span>
                  </button>
                </section>
              </>
            ) : null}
          </aside>
        </div>

        {activeTab === "preferences" && isPreferencesDirty ? (
          <div className="sticky bottom-4 z-20 mt-5 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-[0_12px_40px_rgba(15,23,42,0.12)] backdrop-blur sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-semibold text-slate-700">You have unsaved appearance changes.</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!lastSavedPreferences.current) return;
                  const saved = JSON.parse(lastSavedPreferences.current) as typeof defaultPreferences;
                  setPreferences(saved);
                  applyDisplayPreferences(saved);
                  setTheme(saved.theme);
                }}
                className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={() => void savePreferences(preferences)}
                disabled={isSavingPreferences}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--color-active-menu)] px-4 text-sm font-semibold text-white disabled:opacity-60"
              >
                {isSavingPreferences ? "Saving..." : "Save changes"}
              </button>
            </div>
          </div>
        ) : null}

        <ModuleGuide guideKey="Profile" />
      </div>
    </DashboardShell>
  );
}
