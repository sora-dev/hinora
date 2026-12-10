"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BookOpenText, Clock3, Search, Shield, X } from "lucide-react";
import {
  articlePath,
  searchArticles,
  sectionLabels,
  type DocArticle,
  type DocSectionId,
} from "../../lib/help-docs";

const sectionIcon: Record<DocSectionId, typeof BookOpenText> = {
  "quick-start": Clock3,
  "user-guide": BookOpenText,
  "admin-guide": Shield,
  faq: Clock3,
  "how-to": BookOpenText,
  "release-notes": Clock3,
};

function isMac() {
  if (typeof navigator === "undefined") return false;
  return /Mac|iPhone|iPad/.test(navigator.platform) || navigator.userAgent.includes("Mac");
}

export function shortcutLabel() {
  return isMac() ? "⌘K" : "Ctrl K";
}

function Highlight({ text, query }: { text: string; query: string }) {
  const needle = query.trim();
  if (!needle) return <>{text}</>;
  const lower = text.toLowerCase();
  const index = lower.indexOf(needle.toLowerCase());
  if (index < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded-sm bg-violet-100 px-0.5 text-inherit">{text.slice(index, index + needle.length)}</mark>
      {text.slice(index + needle.length)}
    </>
  );
}

export function HelpSearchBox({
  size = "hero",
  placeholder = "Search for a topic or question",
}: {
  size?: "hero" | "header";
  placeholder?: string;
}) {
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const results = useMemo(() => searchArticles(query).slice(0, 8), [query]);
  const shortcut = shortcutLabel();

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const meta = event.metaKey || event.ctrlKey;
      if (meta && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    function onPointer(event: MouseEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    window.addEventListener("mousedown", onPointer);
    return () => window.removeEventListener("mousedown", onPointer);
  }, []);

  useEffect(() => {
    setActive(0);
  }, [query]);

  function go(article: DocArticle) {
    setOpen(false);
    router.push(articlePath(article));
  }

  const hero = size === "hero";

  return (
    <div ref={wrapRef} className={`relative ${hero ? "w-full max-w-[720px]" : "w-full max-w-[280px] sm:max-w-[340px]"}`}>
      <div
        className={
          hero
            ? "flex h-14 items-center gap-3 rounded-[18px] border border-violet-200 bg-white px-4 shadow-[0_10px_40px_rgba(99,102,241,0.08)] focus-within:border-violet-400 focus-within:ring-4 focus-within:ring-violet-100"
            : "flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 focus-within:border-violet-300"
        }
      >
        <Search className={`shrink-0 text-slate-400 ${hero ? "h-5 w-5" : "h-4 w-4"}`} />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive((current) => Math.min(results.length - 1, current + 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((current) => Math.max(0, current - 1));
            } else if (event.key === "Enter" && results[active]) {
              event.preventDefault();
              go(results[active]);
            } else if (event.key === "Escape") {
              setOpen(false);
              inputRef.current?.blur();
            }
          }}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent text-[15px] text-slate-900 outline-none placeholder:text-slate-400"
          aria-label="Search documentation"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className="text-slate-400 hover:text-slate-600"
            aria-label="Clear search"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
        <kbd className="hidden shrink-0 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-500 sm:inline">
          {shortcut.replace(" ", "")}
        </kbd>
      </div>

      {open && query.trim() ? (
        <div className="absolute left-0 right-0 z-30 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_24px_60px_rgba(15,23,42,0.16)]">
          {results.length === 0 ? (
            <p className="px-4 py-6 text-sm text-slate-500">No matching articles yet. Try a different word.</p>
          ) : (
            <ul className="py-2">
              {results.map((article, index) => {
                const Icon = sectionIcon[article.section];
                return (
                  <li key={articlePath(article)}>
                    <button
                      type="button"
                      onMouseEnter={() => setActive(index)}
                      onClick={() => go(article)}
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left ${
                        index === active ? "bg-violet-50" : "hover:bg-slate-50"
                      }`}
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-900">
                          <Highlight text={article.title} query={query} />
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-400">
                          Hinora › {sectionLabels[article.section]}
                        </span>
                        <span className="mt-1 block truncate text-sm text-slate-500">
                          <Highlight
                            text={article.searchBlurb ?? article.summary}
                            query={query}
                          />
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="flex items-center gap-3 border-t border-slate-100 px-4 py-2 text-[11px] text-slate-400">
            <span>↑↓ to move</span>
            <span>
              <Kbd>Enter</Kbd> to open
            </span>
            <span>
              <Kbd>Esc</Kbd> to close
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-slate-200 bg-slate-50 px-1 py-px font-sans text-[10px] font-semibold text-slate-500">
      {children}
    </kbd>
  );
}
