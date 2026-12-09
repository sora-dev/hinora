"use client";

import { SendHorizontal, Sparkles } from "lucide-react";
import { useHinoraAiAssistantEnabled } from "../../lib/system-settings";

const examples = [
  "What is our leave policy?",
  "Explain BSP Circular 1160.",
  "Summarize our IT Security Policy.",
  "What is our data privacy policy?",
] as const;

function AskIllustration() {
  return (
    <svg viewBox="0 0 260 160" aria-hidden="true" className="h-auto w-full max-w-[250px]">
      <defs>
        <linearGradient id="employee-glow" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7C3AED" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <ellipse cx="145" cy="130" rx="92" ry="12" fill="#EDE9FE" />
      <path
        d="M97 40c0-7 6-13 13-13h55c7 0 13 6 13 13v62c0 7-6 13-13 13h-37l-16 11 2-11h-4c-7 0-13-6-13-13V40Z"
        fill="#fff"
        stroke="url(#employee-glow)"
        strokeWidth="5"
      />
      <path d="M116 52h45M116 68h38M116 84h28" fill="none" stroke="#C4B5FD" strokeWidth="6" strokeLinecap="round" />
      <path d="m157 65 19 20" fill="none" stroke="#DDD6FE" strokeWidth="10" strokeLinecap="round" />
      <rect x="175" y="30" width="56" height="42" rx="12" fill="url(#employee-glow)" />
      <circle cx="192" cy="51" r="5" fill="#fff" />
      <circle cx="203" cy="51" r="5" fill="#fff" />
      <circle cx="214" cy="51" r="5" fill="#fff" />
      <path
        d="M94 105c15 10 32 20 52 20s38-10 54-20"
        fill="none"
        stroke="#DDD6FE"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path d="M68 60 74 68 82 62 76 74 83 82 72 80 66 90 65 78 54 75 64 69 68 60Z" fill="#DDD6FE" />
      <path d="M35 78 38 84 44 86 38 89 36 95 33 89 27 87 33 84 35 78Z" fill="#DDD6FE" />
    </svg>
  );
}

export default function EmployeeAskHinoraHero() {
  const enabled = useHinoraAiAssistantEnabled();

  if (!enabled) {
    return null;
  }

  return (
    <section className="mb-3 grid items-center gap-4 rounded-[18px] border border-slate-200 bg-gradient-to-b from-[var(--color-hero-from)] to-[var(--color-hero-via)] px-5 py-[18px] xl:grid-cols-[minmax(0,1.5fr)_280px]">
      <div>
        <h2 className="text-[1.55rem] font-bold text-slate-900">Ask Hinora anything about our policies.</h2>

        <label className="mt-4 flex h-[54px] items-center gap-3 rounded-xl border border-slate-200 bg-white/95 px-3 text-slate-400">
          <Sparkles className="h-[18px] w-[18px] text-[var(--color-ai-accent)]" />
          <input
            type="text"
            placeholder="Ask a question or search for policies..."
            className="min-w-0 flex-1 border-0 bg-transparent text-slate-800 outline-none"
          />
          <button
            type="button"
            aria-label="Submit question"
            className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-[10px] bg-[var(--color-active-menu)] text-white"
          >
            <SendHorizontal className="h-4 w-4" />
          </button>
        </label>

        <div className="mt-4">
          <span className="block text-[0.84rem] font-bold text-slate-500">Try these examples:</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {examples.map((example) => (
              <button
                key={example}
                type="button"
                className="rounded-[10px] border border-slate-200 bg-white px-2.5 py-2 text-[0.82rem] font-bold text-slate-600"
              >
                {example}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex justify-center">
        <AskIllustration />
      </div>
    </section>
  );
}
