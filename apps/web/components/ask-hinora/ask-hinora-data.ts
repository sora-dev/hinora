import {
  Briefcase,
  Building2,
  HeartPulse,
  Lock,
  Scale,
  Shield,
  Users,
  type LucideIcon,
} from "lucide-react";

export type AskPolicy = {
  id: string;
  title: string;
  description: string | null;
  summaryShort: string | null;
  summaryLong: string | null;
  keyPoints: string[];
  suggestedQuestions: string[];
  department: string;
  version: number;
  status: string;
  category: { id: string; name: string; color: string } | null;
};

export type LibraryAnswer = {
  policy: AskPolicy | null;
  text: string;
  lead: string;
  emphasis: string;
  rest: string;
  bullets: string[];
  sourceDetail: string;
};

export type AskHistoryItem = {
  id: string;
  question: string;
  askedAt: string;
};

const HISTORY_PREFIX = "hinora_ask_history_";
const HISTORY_LIMIT = 20;

function historyKey(userId?: string | null) {
  return `${HISTORY_PREFIX}${userId?.trim() || "guest"}`;
}

export function loadAskHistory(userId?: string | null): AskHistoryItem[] {
  if (typeof window === "undefined") {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(historyKey(userId));
    const parsed = raw ? (JSON.parse(raw) as AskHistoryItem[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAskHistory(userId: string | null | undefined, items: AskHistoryItem[]) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(historyKey(userId), JSON.stringify(items.slice(0, HISTORY_LIMIT)));
}

export function addAskHistoryItem(userId: string | null | undefined, question: string) {
  const next: AskHistoryItem = {
    id: `q-${Date.now()}`,
    question,
    askedAt: new Date().toISOString(),
  };
  const items = [next, ...loadAskHistory(userId).filter((item) => item.question !== question)];
  saveAskHistory(userId, items);
  return items;
}

export function formatRelativeAskTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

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
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

export function formatAskClock(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export function firstName(fullName: string) {
  return fullName.trim().split(/\s+/)[0] || "there";
}

export function topicIcon(name: string): LucideIcon {
  const value = name.toLowerCase();
  if (value.includes("security") || value.includes("cyber")) return Shield;
  if (value.includes("privacy") || value.includes("password") || value.includes("access")) return Lock;
  if (value.includes("human") || value.includes("hr") || value.includes("people")) return Users;
  if (value.includes("legal") || value.includes("compliance") || value.includes("govern")) return Scale;
  if (value.includes("health") || value.includes("safety")) return HeartPulse;
  if (value.includes("finance") || value.includes("procure")) return Briefcase;
  if (value.includes("location") || value.includes("facility")) return Building2;
  return Briefcase;
}

const QUESTION_STOP_WORDS = new Set([
  "about",
  "company",
  "does",
  "explain",
  "from",
  "have",
  "into",
  "need",
  "organization",
  "our",
  "ours",
  "please",
  "that",
  "their",
  "them",
  "this",
  "what",
  "when",
  "where",
  "which",
  "will",
  "with",
  "your",
]);

function scorePolicy(policy: AskPolicy, question: string) {
  const words = question
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 3 && !QUESTION_STOP_WORDS.has(word));
  const haystack = [
    policy.title,
    policy.description ?? "",
    policy.summaryShort ?? "",
    policy.summaryLong ?? "",
    policy.department,
    policy.category?.name ?? "",
    ...policy.keyPoints,
  ]
    .join(" ")
    .toLowerCase();

  return words.reduce((score, word) => {
    if (word === "policy" || word === "policies") {
      return policy.title.toLowerCase().includes(word) ? score + 1 : score;
    }
    if (policy.title.toLowerCase().includes(word)) return score + 4;
    if (policy.category?.name.toLowerCase().includes(word)) return score + 3;
    if (haystack.includes(word)) return score + 1;
    return score;
  }, policy.keyPoints.length > 0 ? 0.5 : 0);
}

export function findMatchingPolicy(policies: AskPolicy[], question: string) {
  const topical = inferPolicyFromTopic(policies, question);
  const ranked = policies
    .map((policy) => ({ policy, score: scorePolicy(policy, question) }))
    .sort((left, right) => right.score - left.score);
  const value = question.toLowerCase();

  if (
    topical &&
    (value.includes("password") || value.includes("information security") || value.includes("security policy"))
  ) {
    return topical;
  }

  if (ranked[0] && ranked[0].score >= 2) {
    return ranked[0].policy;
  }

  return topical ?? (ranked[0] && ranked[0].score > 0 ? ranked[0].policy : null);
}

function inferPolicyFromTopic(policies: AskPolicy[], question: string) {
  const value = question.toLowerCase();
  if (value.includes("password") || value.includes("information security") || value.includes("security policy")) {
    const named = policies.find((policy) => policy.title.toLowerCase().includes("information security"));
    if (named) {
      return named;
    }
  }

  const topicHints = [
    ["password", "security", "mfa", "authentication"],
    ["privacy", "retention", "personal", "gdpr"],
    ["incident", "breach", "report"],
    ["acceptable", "use", "device"],
    ["leave", "time off", "vacation", "hr", "human"],
  ];

  for (const hints of topicHints) {
    if (!hints.some((hint) => value.includes(hint))) {
      continue;
    }
    const titleMatch = policies.find((policy) =>
      hints.some((hint) => policy.title.toLowerCase().includes(hint)),
    );
    if (titleMatch) {
      return titleMatch;
    }
    const match = policies.find((policy) => {
      const haystack = `${policy.category?.name ?? ""} ${policy.department}`.toLowerCase();
      return hints.some((hint) => haystack.includes(hint));
    });
    if (match) {
      return match;
    }
  }

  return null;
}

function answerBullets(policy: AskPolicy) {
  if (policy.keyPoints.length > 0) {
    return policy.keyPoints.slice(0, 5);
  }

  const summary = [policy.summaryLong, policy.summaryShort, policy.description]
    .map((item) => item?.trim() ?? "")
    .find(Boolean);

  if (!summary) {
    return [];
  }

  return summary
    .split(/(?<=[.!?])\s+/)
    .map((item) => item.trim())
    .filter((item) => item.length > 18)
    .slice(0, 4);
}

function sourceSection(policy: AskPolicy, question: string) {
  const value = question.toLowerCase();
  if (value.includes("password") || value.includes("mfa") || value.includes("authentication")) {
    return "Password Management";
  }
  if (value.includes("privacy") || value.includes("retention") || value.includes("personal")) {
    return "Data Protection";
  }
  if (value.includes("incident") || value.includes("breach")) {
    return "Incident Response";
  }
  if (value.includes("leave") || value.includes("time off")) {
    return "Leave & Time Off";
  }
  return policy.category?.name?.trim() || "Overview";
}

function answerRest(question: string, hasBullets: boolean) {
  const value = question.toLowerCase();
  if (!hasBullets) {
    return ".";
  }
  if (value.includes("password")) {
    return ", your password must meet these requirements:";
  }
  if (value.includes("step") || value.includes("how do") || value.includes("process")) {
    return ", here are the required steps:";
  }
  return ", here are the key requirements:";
}

function emptyAnswer(policies: AskPolicy[]): LibraryAnswer {
  const titles = policies
    .slice(0, 3)
    .map((policy) => policy.title)
    .filter(Boolean);
  const text =
    titles.length > 0
      ? `I could not find a close match for that yet. Try asking about ${titles.join(", ")}, or pick a suggested question.`
      : "No policies are available to search yet. Once documents are published, I can answer from them.";

  return {
    policy: null,
    text,
    lead: "",
    emphasis: "",
    rest: text,
    bullets: [],
    sourceDetail: "",
  };
}

export function buildLibraryAnswer(policies: AskPolicy[], question: string): LibraryAnswer {
  const match = findMatchingPolicy(policies, question);
  if (!match) {
    return emptyAnswer(policies);
  }

  const bullets = answerBullets(match);
  const emphasis = `${match.title}${match.version ? ` v${match.version}` : ""}`;
  const lead = "According to the";
  const rest = bullets.length > 0
    ? answerRest(question, true)
    : ", the published document is available to review for the complete details.";
  const intro = `${lead} ${emphasis}${rest}`;
  const text = [intro, ...bullets.map((item) => `• ${item}`)].join("\n");

  return {
    policy: match,
    text,
    lead,
    emphasis,
    rest,
    bullets,
    sourceDetail: `Version ${match.version} • ${sourceSection(match, question)}`,
  };
}

export function buildFollowUpQuestions(
  question: string,
  policy?: AskPolicy | null,
  asked: string[] = [],
) {
  const askedSet = new Set([question, ...asked].map((item) => item.trim().toLowerCase()).filter(Boolean));
  const passwordFollowUps = [
    "What are the steps for resetting my password?",
    "How often do I need to change my password?",
    "What happens if I forget my password?",
  ];
  const value = question.toLowerCase();
  const topical = value.includes("password") || value.includes("security") ? passwordFollowUps : followUpQuestions;
  const pool = [...(policy?.suggestedQuestions ?? []), ...topical, ...starterQuestions];
  const unique: string[] = [];

  for (const item of pool) {
    const key = item.trim().toLowerCase();
    if (!key || askedSet.has(key) || unique.some((existing) => existing.toLowerCase() === key)) {
      continue;
    }
    unique.push(item);
    if (unique.length === 3) {
      break;
    }
  }

  return unique;
}

export const starterQuestions = [
  "What is our information security policy?",
  "Explain our data retention policy.",
  "How do I request a policy exception?",
  "What is the password policy in our organization?",
  "Who needs to acknowledge security policies?",
  "What are the steps for requesting time off?",
];

export const defaultPopularTopics = [
  "Information Security",
  "Data Privacy",
  "Acceptable Use",
  "Incident Management",
  "Human Resources",
];

export const inquiryCategories = [
  {
    id: "policies",
    title: "Policies & Documents",
    description: "Questions about policies, procedures, and documents.",
    prompt: "What policies and documents are available?",
  },
  {
    id: "compliance",
    title: "Compliance & Requirements",
    description: "Compliance rules, assessments, and obligations.",
    prompt: "What compliance requirements do I need to complete?",
  },
  {
    id: "processes",
    title: "Processes & Procedures",
    description: "Steps, workflows, and process guidance.",
    prompt: "What are the steps for requesting a policy exception?",
  },
  {
    id: "general",
    title: "General Inquiries",
    description: "General questions and other information.",
    prompt: "What can you help me with in Hinora?",
  },
] as const;

export const followUpQuestions = [
  "What is the leave policy?",
  "Summarize our data privacy policy",
  "Who needs to acknowledge security policies?",
];
