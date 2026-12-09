"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Headphones, Ticket, X } from "lucide-react";
import { getTicketingUrl } from "../../lib/support-links";

export function ItSupportDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const ticketingUrl = getTicketingUrl();

  useEffect(() => {
    if (!open) {
      return;
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/45 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="it-support-title"
        className="w-full max-w-[440px] rounded-[22px] border border-slate-200 bg-white p-5 shadow-[0_24px_80px_rgba(15,23,42,0.28)] sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--color-active-menu)_12%,white)] text-[var(--color-active-menu)]">
            <Headphones className="h-6 w-6" />
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-50"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h2 id="it-support-title" className="mt-4 text-xl font-bold text-slate-900">
          Contact your IT Support
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Hinora does not handle IT tickets. Reach your IT Support team if you need help with
          access, devices, or an issue in the system.
        </p>

        <div className="mt-5 flex flex-col gap-2.5">
          {ticketingUrl ? (
            <a
              href={ticketingUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--color-active-menu)] px-4 text-sm font-semibold text-white transition hover:brightness-110"
            >
              <Ticket className="h-4 w-4" />
              Open ticketing system
            </a>
          ) : (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm font-medium text-amber-800">
              The ticketing system link has not been set yet. IT can add it so this button opens your portal.
            </p>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export function ItSupportButton({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {children}
      </button>
      <ItSupportDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
