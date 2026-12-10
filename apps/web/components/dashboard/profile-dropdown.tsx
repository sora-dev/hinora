"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  BookOpenText,
  ChevronDown,
  Globe,
  HelpCircle,
  KeyRound,
  LogOut,
  Palette,
  Shield,
  User,
} from "lucide-react";
import { getProfileHrefFromPathname } from "./navigation";
import { getApiBaseUrl } from "../../lib/api-base-url";
import { getDocumentationUrl, getHelpUrl } from "../../lib/support-links";
import { useLightSidebar } from "../../lib/use-light-sidebar";
import { getHinoraSession } from "./session";

type ProfileDropdownProps = {
  profileName: string;
  profileRole: string;
  avatarText: string;
  avatarClassName: string;
  avatarUrl?: string | null;
};

type MenuItem = {
  label: string;
  Icon: LucideIcon;
  href?: string;
  external?: boolean;
  onSelect?: () => void;
  toneClassName?: string;
};

function profileTabHref(profileHref: string, tab?: string) {
  return tab ? `${profileHref}?tab=${tab}` : profileHref;
}

function MenuRow({
  item,
  onNavigate,
  light,
}: {
  item: MenuItem;
  onNavigate: () => void;
  light: boolean;
}) {
  const className = light
    ? "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[0.95rem] font-medium text-[#1e293b] transition hover:bg-slate-100"
    : "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[0.95rem] font-medium text-white/90 transition hover:bg-white/10";
  const icon = (
    <item.Icon
      className={`h-4.5 w-4.5 ${item.toneClassName ?? (light ? "text-[#64748b]" : "text-white/80")}`}
    />
  );

  const isExternal = item.external ?? Boolean(item.href?.startsWith("http"));

  if (item.href && isExternal) {
    return (
      <a
        href={item.href}
        target="_blank"
        rel="noreferrer"
        onClick={onNavigate}
        className={className}
      >
        {icon}
        <span>{item.label}</span>
      </a>
    );
  }

  if (item.href) {
    return (
      <Link href={item.href} onClick={onNavigate} className={className}>
        {icon}
        <span>{item.label}</span>
      </Link>
    );
  }

  return (
    <button type="button" onClick={item.onSelect ?? onNavigate} className={className}>
      {icon}
      <span>{item.label}</span>
    </button>
  );
}

const sessionStorageKey = "hinora_session";

function ProfileAvatar({
  profileName,
  avatarText,
  avatarClassName,
  avatarUrl,
  sizeClassName,
}: {
  profileName: string;
  avatarText: string;
  avatarClassName: string;
  avatarUrl?: string | null;
  sizeClassName: string;
}) {
  if (avatarUrl) {
    return (
      <span className={`${sizeClassName} overflow-hidden rounded-full`}>
        <img src={avatarUrl} alt={profileName} className="h-full w-full object-cover" />
      </span>
    );
  }

  return (
    <div
      className={`flex items-center justify-center rounded-full bg-gradient-to-br text-sm font-extrabold text-white ${sizeClassName} ${avatarClassName}`}
    >
      {avatarText}
    </div>
  );
}

export default function ProfileDropdown({
  profileName,
  profileRole,
  avatarText,
  avatarClassName,
  avatarUrl,
}: ProfileDropdownProps) {
  const router = useRouter();
  const pathname = usePathname();
  const profileHref = getProfileHrefFromPathname(pathname);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [menuCoords, setMenuCoords] = useState({ top: 0, right: 0 });
  const lightMenu = useLightSidebar();

  useEffect(() => {
    function placeMenu() {
      const trigger = containerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      setMenuCoords({
        top: rect.bottom + 10,
        right: Math.max(12, window.innerWidth - rect.right),
      });
    }

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (containerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setIsOpen(false);
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      placeMenu();
      window.addEventListener("resize", placeMenu);
      window.addEventListener("scroll", placeMenu, true);
    }

    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("resize", placeMenu);
      window.removeEventListener("scroll", placeMenu, true);
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen]);

  async function handleSignOut() {
    const session = getHinoraSession();
    const apiBaseUrl = getApiBaseUrl();
    if (session?.userId && apiBaseUrl) {
      try {
        await fetch(`${apiBaseUrl}/auth/logout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: session.userId,
            sessionId: session.sessionId,
          }),
          keepalive: true,
        });
      } catch {
        // Local sign-out should still continue.
      }
    }

    window.localStorage.removeItem(sessionStorageKey);
    router.push("/");
  }

  const primaryItems: MenuItem[] = [
    { label: "My Profile", Icon: User, href: profileTabHref(profileHref) },
    { label: "Change Password", Icon: KeyRound, href: profileTabHref(profileHref, "security") },
    { label: "Appearance", Icon: Palette, href: profileTabHref(profileHref, "preferences") },
    { label: "MFA / Two-Factor Authentication", Icon: Shield, href: profileTabHref(profileHref, "security") },
    { label: "Active Sessions", Icon: Globe, href: profileTabHref(profileHref, "devices") },
  ];

  const helpUrl = getHelpUrl();
  const documentationUrl = getDocumentationUrl();
  const supportItems: MenuItem[] = [
    {
      label: "Help",
      Icon: HelpCircle,
      href: helpUrl || undefined,
      external: helpUrl.startsWith("http"),
      toneClassName: "text-[var(--color-error)]",
    },
    {
      label: "Documentation",
      Icon: BookOpenText,
      href: documentationUrl || undefined,
      external: documentationUrl.startsWith("http"),
    },
  ];

  return (
    <div ref={containerRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        className="flex min-w-0 items-center gap-3 rounded-2xl px-2 py-1.5 transition hover:bg-slate-50"
        aria-expanded={isOpen}
        aria-haspopup="menu"
      >
        <ProfileAvatar
          profileName={profileName}
          avatarText={avatarText}
          avatarClassName={avatarClassName}
          avatarUrl={avatarUrl}
          sizeClassName="h-10 w-10 shrink-0"
        />
        <div className="min-w-0 text-left">
          <div className="truncate text-[0.92rem] font-bold text-slate-900">{profileName}</div>
          <div className="truncate text-[0.8rem] text-slate-500">{profileRole}</div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {isOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              style={{ top: menuCoords.top, right: menuCoords.right }}
              className={
                lightMenu
                  ? "fixed z-[80] w-[320px] overflow-hidden rounded-[24px] border border-slate-200 bg-white p-3 text-[#0f172a] shadow-[0_28px_60px_rgba(15,23,42,0.18)]"
                  : "fixed z-[80] w-[320px] overflow-hidden rounded-[24px] border border-white/10 bg-[linear-gradient(180deg,#0b1f3a,#102a56)] p-3 text-white shadow-[0_28px_60px_rgba(15,23,42,0.38)]"
              }
            >
              <div className="flex items-center gap-3 px-3 pb-3">
                <ProfileAvatar
                  profileName={profileName}
                  avatarText={avatarText}
                  avatarClassName={avatarClassName}
                  avatarUrl={avatarUrl}
                  sizeClassName="h-10 w-10 shrink-0"
                />
                <div className="min-w-0">
                  <div className={`truncate text-sm font-bold ${lightMenu ? "text-[#0f172a]" : "text-white"}`}>
                    {profileName}
                  </div>
                  <div className={`truncate text-xs ${lightMenu ? "text-[#64748b]" : "text-white/55"}`}>
                    {profileRole}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                {primaryItems.map((item) => (
                  <MenuRow
                    key={item.label}
                    item={item}
                    light={lightMenu}
                    onNavigate={() => setIsOpen(false)}
                  />
                ))}
              </div>

              {supportItems.length > 0 ? (
                <>
                  <div className={`my-3 border-t ${lightMenu ? "border-slate-200" : "border-white/12"}`} />
                  <div className="space-y-1">
                    {supportItems.map((item) => (
                      <MenuRow
                        key={item.label}
                        item={item}
                        light={lightMenu}
                        onNavigate={() => setIsOpen(false)}
                      />
                    ))}
                  </div>
                </>
              ) : null}

              <div className={`my-3 border-t ${lightMenu ? "border-slate-200" : "border-white/12"}`} />

              <button
                type="button"
                onClick={handleSignOut}
                className={
                  lightMenu
                    ? "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[0.95rem] font-medium text-[#1e293b] transition hover:bg-slate-100"
                    : "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[0.95rem] font-medium text-white/90 transition hover:bg-white/10"
                }
              >
                <LogOut className="h-4.5 w-4.5 text-amber-400" />
                <span>Sign Out</span>
              </button>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
