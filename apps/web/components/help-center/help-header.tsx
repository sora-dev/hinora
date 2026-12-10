"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, Moon, Sun, X } from "lucide-react";
import { helpProducts } from "../../lib/help-docs";
import { useTheme } from "../theme/theme-provider";
import { HelpSearchBox } from "./help-search";

export function HelpHeader({ showSearch }: { showSearch: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, toggleTheme } = useTheme();
  const [productOpen, setProductOpen] = useState(false);
  const productRef = useRef<HTMLDivElement | null>(null);
  const current =
    helpProducts.find((product) => pathname?.startsWith(`/help/${product.id}`)) ?? helpProducts[0];

  useEffect(() => {
    function onPointer(event: MouseEvent) {
      if (!productRef.current?.contains(event.target as Node)) {
        setProductOpen(false);
      }
    }
    window.addEventListener("mousedown", onPointer);
    return () => window.removeEventListener("mousedown", onPointer);
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-100/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/help" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#6d5efc] text-white">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden>
                <path
                  d="M7 5.5h7.5A3.5 3.5 0 0 1 18 9v10.5H9.5A2.5 2.5 0 0 1 7 17V5.5Z"
                  stroke="currentColor"
                  strokeWidth="1.8"
                />
                <path d="M7 17a2.5 2.5 0 0 1 2.5-2.5H18" stroke="currentColor" strokeWidth="1.8" />
              </svg>
            </span>
            <span className="text-[15px] font-semibold tracking-tight text-slate-900">Help Center</span>
          </Link>
          <span className="hidden h-5 w-px bg-slate-200 sm:block" />
          <div ref={productRef} className="relative">
            <button
              type="button"
              onClick={() => setProductOpen((open) => !open)}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-700"
            >
              {current.name}
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>
            {productOpen ? (
              <div className="absolute left-0 top-full z-50 mt-1.5 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                {helpProducts.map((product) => (
                  <Link
                    key={product.id}
                    href={product.status === "available" ? product.href : "/help"}
                    onClick={() => setProductOpen(false)}
                    className="flex items-center justify-between px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <span>{product.name}</span>
                    {product.status === "coming-soon" ? (
                      <span className="text-[11px] font-semibold text-slate-400">Coming soon</span>
                    ) : null}
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {showSearch ? <HelpSearchBox size="header" placeholder="Search docs" /> : null}
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100"
            aria-label="Toggle theme"
          >
            {resolvedTheme === "dark" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
          {!showSearch ? (
            <button
              type="button"
              onClick={() => {
                if (window.history.length > 1) {
                  router.back();
                  return;
                }
                router.push("/");
              }}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100"
              aria-label="Close Help Center"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
