"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Copy,
  ExternalLink,
  FileText,
  Lightbulb,
  Lock,
  MessageCircle,
  RotateCw,
  Send,
  Settings,
  Shield,
  SlidersHorizontal,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import DashboardShell from "../dashboard/dashboard-shell";
import type { NavVariant } from "../dashboard/navigation";
import { useHinoraAiAssistantEnabled } from "../../lib/system-settings";
import {
  getHinoraSession,
  getSessionProfileDisplay,
  getSessionUserIdentity,
} from "../dashboard/session";
import { getApiBaseUrl } from "../../lib/api-base-url";
import {
  addAskHistoryItem,
  buildFollowUpQuestions,
  buildLibraryAnswer,
  defaultPopularTopics,
  firstName,
  formatAskClock,
  formatRelativeAskTime,
  inquiryCategories,
  loadAskHistory,
  starterQuestions,
  topicIcon,
  type AskHistoryItem,
  type AskPolicy,
} from "./ask-hinora-data";

type AskHinoraExperienceProps = {
  variant: NavVariant;
};

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  lead?: string;
  emphasis?: string;
  rest?: string;
  bullets?: string[];
  policyId?: string;
  policyTitle?: string;
  sourceDetail?: string;
};

function toAskPolicies(records: unknown): AskPolicy[] {
  if (!Array.isArray(records)) {
    return [];
  }

  return records.flatMap((record) => {
    if (!record || typeof record !== "object") {
      return [];
    }
    const item = record as Partial<AskPolicy>;
    if (typeof item.id !== "string" || typeof item.title !== "string") {
      return [];
    }
    return [
      {
        id: item.id,
        title: item.title,
        description: item.description ?? null,
        summaryShort: item.summaryShort ?? null,
        summaryLong: item.summaryLong ?? null,
        keyPoints: Array.isArray(item.keyPoints) ? item.keyPoints.filter((value) => typeof value === "string") : [],
        suggestedQuestions: Array.isArray(item.suggestedQuestions)
          ? item.suggestedQuestions.filter((value) => typeof value === "string")
          : [],
        department: item.department ?? "",
        version: typeof item.version === "number" ? item.version : 1,
        status: item.status ?? "PUBLISHED",
        category: item.category ?? null,
      },
    ];
  });
}

const categoryIcons = {
  policies: FileText,
  compliance: Shield,
  processes: Settings,
  general: MessageCircle,
} as const;

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function readerHref(variant: NavVariant, policyId: string) {
  return `/${variant}/policy-library/${policyId}`;
}

export default function AskHinoraExperience({ variant }: AskHinoraExperienceProps) {
  const router = useRouter();
  const assistantEnabled = useHinoraAiAssistantEnabled();
  const [greetingName, setGreetingName] = useState<string | null>(null);
  const [policies, setPolicies] = useState<AskPolicy[]>([]);
  const [questionInput, setQuestionInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [history, setHistory] = useState<AskHistoryItem[]>([]);
  const [showAllTopics, setShowAllTopics] = useState(false);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [suggestionOffset, setSuggestionOffset] = useState(0);
  const [answerFeedback, setAnswerFeedback] = useState<Record<string, "up" | "down">>({});
  const [copiedAnswerId, setCopiedAnswerId] = useState<string | null>(null);
  const threadRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setGreetingName(firstName(getSessionProfileDisplay().name));
    setHistory(loadAskHistory(getHinoraSession()?.userId));
  }, []);

  useEffect(() => {
    if (!assistantEnabled) {
      router.replace(`/${variant}/dashboard`);
    }
  }, [assistantEnabled, router, variant]);

  useEffect(() => {
    let cancelled = false;

    async function loadPolicies() {
      const apiBaseUrl = getApiBaseUrl();
      if (!apiBaseUrl) {
        return;
      }

      const params = new URLSearchParams({
        pageSize: "80",
        status: "PUBLISHED",
      });
      if (variant === "employee") {
        params.set("assignedToMe", "1");
      }
      const identity = getSessionUserIdentity();
      if (identity?.userId) {
        params.set("userId", identity.userId);
      }

      try {
        const response = await fetch(`${apiBaseUrl}/policies?${params.toString()}`);
        if (!response.ok) {
          return;
        }
        const payload = (await response.json()) as { data?: unknown };
        if (!cancelled) {
          setPolicies(toAskPolicies(payload.data));
        }
      } catch {
        if (!cancelled) {
          setPolicies([]);
        }
      }
    }

    void loadPolicies();
    return () => {
      cancelled = true;
    };
  }, [variant]);

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: "smooth" });
  }, [chatMessages]);

  const topics = useMemo(() => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const policy of policies) {
      const name = policy.category?.name?.trim() || policy.department || "General";
      const current = counts.get(name);
      counts.set(name, { name, count: (current?.count ?? 0) + 1 });
    }
    const fromPolicies = [...counts.values()].sort((left, right) => right.count - left.count);
    if (fromPolicies.length > 0) {
      return fromPolicies;
    }
    return defaultPopularTopics.map((name) => ({ name, count: 0 }));
  }, [policies]);

  const visibleTopics = showAllTopics ? topics : topics.slice(0, 5);
  const visibleHistory = showAllHistory ? history : history.slice(0, 5);
  const askedQuestions = chatMessages.filter((message) => message.role === "user").map((message) => message.content);
  const lastUserQuestion = askedQuestions[askedQuestions.length - 1] ?? "";
  const lastAssistant = [...chatMessages].reverse().find((message) => message.role === "assistant");
  const lastMatchedPolicy =
    policies.find((policy) => policy.id === lastAssistant?.policyId) ??
    (lastAssistant?.policyTitle
      ? policies.find((policy) => policy.title === lastAssistant.policyTitle)
      : undefined);
  const conversationFollowUps = buildFollowUpQuestions(lastUserQuestion, lastMatchedPolicy, askedQuestions);
  const landingSuggestions = [
    ...starterQuestions.slice(suggestionOffset % starterQuestions.length),
    ...starterQuestions.slice(0, suggestionOffset % starterQuestions.length),
  ].slice(0, 4);
  const visibleFollowUps = conversationFollowUps.length
    ? conversationFollowUps.map((_, index, items) => items[(index + suggestionOffset) % items.length])
    : landingSuggestions;

  function askQuestion(question: string) {
    const trimmed = question.trim();
    if (!trimmed) {
      return;
    }

    const createdAt = new Date().toISOString();
    const answer = buildLibraryAnswer(policies, trimmed);
    setChatMessages((current) => [
      ...current,
      { id: `user-${Date.now()}`, role: "user", content: trimmed, createdAt },
      {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: answer.text,
        createdAt,
        lead: answer.lead,
        emphasis: answer.emphasis,
        rest: answer.rest,
        bullets: answer.bullets,
        policyId: answer.policy?.id,
        policyTitle: answer.policy?.title,
        sourceDetail: answer.sourceDetail,
      },
    ]);
    setHistory(addAskHistoryItem(getHinoraSession()?.userId, trimmed));
    setQuestionInput("");
  }

  function handleTopicClick(topicName: string) {
    const match = policies.find(
      (policy) => policy.category?.name === topicName || policy.department === topicName,
    );
    askQuestion(match ? `What is ${match.title}?` : `Tell me about ${topicName} policies`);
  }

  async function handleCopyAnswer(message: ChatMessage) {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedAnswerId(message.id);
      window.setTimeout(() => {
        setCopiedAnswerId((current) => (current === message.id ? null : current));
      }, 1600);
    } catch {
      setCopiedAnswerId(null);
    }
  }

  if (!assistantEnabled) {
    return null;
  }

  return (
    <DashboardShell
      variant={variant}
      searchPlaceholder="Search policies, documents, or ask Hinora..."
    >
      <div className="px-4 py-5 md:px-5 xl:px-6">
        <div className="mb-5 flex items-start gap-3">
          <Sparkles className="mt-1 h-6 w-6 shrink-0 text-[var(--color-active-menu)]" />
          <div>
            <h1 className="text-[1.85rem] font-extrabold leading-tight text-slate-900">Ask Hinora</h1>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">
              Your AI assistant for policies, procedures, and compliance. Ask anything or try a
              suggested question to get started.
            </p>
          </div>
        </div>

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
          <section className="flex min-h-[640px] flex-col">
            <div ref={threadRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
              {chatMessages.length === 0 ? (
                <>
                  <div className="rounded-[24px] border border-indigo-100 bg-[#eef2ff] p-5 sm:p-6">
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-active-menu)] text-white">
                        <Sparkles className="h-5 w-5" />
                      </span>
                      <div>
                        <div className="text-lg font-bold text-slate-900">
                          Hello{greetingName ? ` ${greetingName}` : ""}! <span aria-hidden>👋</span>
                        </div>
                        <p className="mt-1 text-sm leading-6 text-slate-600">
                          How can I help you today? Here are some things you can ask me about.
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                      {inquiryCategories.map((category) => {
                        const Icon = categoryIcons[category.id];
                        return (
                          <button
                            key={category.id}
                            type="button"
                            onClick={() => askQuestion(category.prompt)}
                            className="flex items-center gap-3 rounded-2xl border border-white bg-white px-4 py-3.5 text-left shadow-sm transition hover:border-[var(--color-active-menu)]/30"
                          >
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-[var(--color-active-menu)]">
                              <Icon className="h-5 w-5" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-bold text-slate-900">{category.title}</span>
                              <span className="mt-0.5 block text-xs leading-5 text-slate-500">
                                {category.description}
                              </span>
                            </span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="text-sm font-semibold text-slate-600">Try asking something like:</div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {landingSuggestions.map((question) => (
                        <button
                          key={question}
                          type="button"
                          onClick={() => askQuestion(question)}
                          className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-[var(--color-active-menu)] transition hover:bg-blue-100"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {question}
                        </button>
                      ))}
                      <button
                        type="button"
                        aria-label="Refresh suggestions"
                        onClick={() => setSuggestionOffset((current) => current + 2)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                chatMessages.map((message) =>
                  message.role === "user" ? (
                    <div key={message.id} className="flex justify-end">
                      <div className="max-w-[82%]">
                        <div className="rounded-2xl rounded-br-md bg-[#eef2ff] px-4 py-3 text-sm leading-6 text-slate-700">
                          {message.content}
                        </div>
                        <div className="mt-1 flex items-center justify-end gap-1 text-[0.7rem] font-medium text-slate-400">
                          <span>{formatAskClock(message.createdAt)}</span>
                          <CheckCheck className="h-3.5 w-3.5 text-[var(--color-active-menu)]" />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div key={message.id} className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-active-menu)] text-white">
                        <Sparkles className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm leading-7 text-slate-600">
                          {message.emphasis ? (
                            <p>
                              {message.lead ? `${message.lead} ` : ""}
                              <span className="font-semibold text-slate-800">{message.emphasis}</span>
                              {message.rest}
                            </p>
                          ) : (
                            <p className="whitespace-pre-wrap">{message.content}</p>
                          )}
                        </div>
                        {message.bullets && message.bullets.length > 0 ? (
                          <ul className="mt-3 space-y-2">
                            {message.bullets.map((bullet, index) => (
                              <li key={`${message.id}-${index}`} className="flex items-start gap-2.5 text-sm leading-6 text-slate-700">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-success)]" />
                                <span>{bullet}</span>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        {message.policyId ? (
                          <Link
                            href={readerHref(variant, message.policyId)}
                            className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-active-menu)]"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            View full {message.policyTitle}
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                        ) : null}
                        {message.policyTitle && message.sourceDetail ? (
                          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/80 px-3.5 py-3">
                            <div className="text-[0.7rem] font-bold uppercase tracking-[0.12em] text-slate-400">
                              Sources
                            </div>
                            <div className="mt-2 flex items-center justify-between gap-3">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[var(--color-active-menu)] shadow-sm">
                                  <FileText className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                  <div className="truncate text-sm font-semibold text-slate-800">
                                    {message.policyTitle}
                                  </div>
                                  <div className="text-xs text-slate-500">{message.sourceDetail}</div>
                                </div>
                              </div>
                              {message.policyId ? (
                                <Link
                                  href={readerHref(variant, message.policyId)}
                                  aria-label={`Open ${message.policyTitle}`}
                                  className="text-slate-400 transition hover:text-[var(--color-active-menu)]"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </Link>
                              ) : null}
                            </div>
                          </div>
                        ) : null}
                        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-500">
                          <button
                            type="button"
                            onClick={() =>
                              setAnswerFeedback((current) => ({ ...current, [message.id]: "up" }))
                            }
                            className={cx(
                              "inline-flex items-center gap-1.5 transition hover:text-slate-800",
                              answerFeedback[message.id] === "up" && "text-[var(--color-active-menu)]",
                            )}
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                            Helpful
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setAnswerFeedback((current) => ({ ...current, [message.id]: "down" }))
                            }
                            className={cx(
                              "inline-flex items-center gap-1.5 transition hover:text-slate-800",
                              answerFeedback[message.id] === "down" && "text-[var(--color-error)]",
                            )}
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                            Not helpful
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopyAnswer(message)}
                            className="inline-flex items-center gap-1.5 transition hover:text-slate-800"
                          >
                            {copiedAnswerId === message.id ? (
                              <Check className="h-3.5 w-3.5 text-[var(--color-success)]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            {copiedAnswerId === message.id ? "Copied" : "Copy"}
                          </button>
                        </div>
                      </div>
                    </div>
                  ),
                )
              )}
            </div>

            {chatMessages.length > 0 ? (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {visibleFollowUps.map((question) => (
                  <button
                    key={question}
                    type="button"
                    onClick={() => askQuestion(question)}
                    className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-[var(--color-active-menu)] transition hover:bg-blue-100"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {question}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label="Refresh suggestions"
                  onClick={() => setSuggestionOffset((current) => current + 1)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}

            <form
              onSubmit={(event) => {
                event.preventDefault();
                askQuestion(questionInput);
              }}
              className="relative mt-5"
            >
              <input
                type="text"
                value={questionInput}
                onChange={(event) => setQuestionInput(event.target.value)}
                placeholder="Ask anything about our policies, procedures, or compliance..."
                className="h-14 w-full rounded-2xl border border-slate-200 bg-white px-4 pr-28 text-sm text-slate-800 outline-none transition focus:border-[var(--color-active-menu)]"
              />
              <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Refresh suggestions"
                  onClick={() => setSuggestionOffset((current) => current + 2)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </button>
                <button
                  type="submit"
                  aria-label="Send question"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-active-menu)] text-white"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </form>
            <p className="mt-3 inline-flex w-full items-center justify-center gap-1.5 text-[0.7rem] text-slate-400">
              <Lock className="h-3 w-3" />
              Hinora uses AI to generate answers. Please review important information.
            </p>
          </section>

          <aside className="space-y-4">
            <section className="rounded-[20px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
              <div className="flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-amber-500" />
                <h2 className="text-sm font-bold text-slate-900">Popular topics</h2>
              </div>
              <div className="mt-3 space-y-2">
                {visibleTopics.map((topic) => {
                  const Icon = topicIcon(topic.name);
                  return (
                    <button
                      key={topic.name}
                      type="button"
                      onClick={() => handleTopicClick(topic.name)}
                      className="flex w-full items-center gap-3 rounded-xl px-1 py-2 text-left transition hover:bg-slate-50"
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-[var(--color-active-menu)]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1 text-sm font-semibold text-slate-700">
                        {topic.name}
                      </span>
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    </button>
                  );
                })}
              </div>
              {topics.length > 5 ? (
                <button
                  type="button"
                  onClick={() => setShowAllTopics((current) => !current)}
                  className="mt-3 text-xs font-semibold text-[var(--color-active-menu)]"
                >
                  {showAllTopics ? "Show fewer topics" : "View more topics"}
                </button>
              ) : null}
            </section>

            <section className="rounded-[20px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Clock3 className="h-4 w-4 text-slate-400" />
                  <h2 className="text-sm font-bold text-slate-900">Recent questions</h2>
                </div>
                {history.length > 5 ? (
                  <button
                    type="button"
                    onClick={() => setShowAllHistory((current) => !current)}
                    className="text-xs font-semibold text-[var(--color-active-menu)]"
                  >
                    {showAllHistory ? "Show less" : "View all"}
                  </button>
                ) : null}
              </div>
              <div className="mt-3 space-y-3">
                {visibleHistory.length > 0 ? (
                  visibleHistory.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => askQuestion(item.question)}
                      className="block w-full text-left transition hover:opacity-80"
                    >
                      <span className="block text-sm font-medium leading-5 text-slate-700">
                        {item.question}
                      </span>
                      <span className="mt-0.5 block text-[0.7rem] font-semibold text-slate-400">
                        {formatRelativeAskTime(item.askedAt)}
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="text-sm text-slate-500">Your recent questions will show up here.</p>
                )}
              </div>
            </section>
          </aside>
        </div>
      </div>
    </DashboardShell>
  );
}
