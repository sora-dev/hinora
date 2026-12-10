export type DocProductId = "hinora" | "itrack";

export type DocSectionId =
  | "quick-start"
  | "user-guide"
  | "admin-guide"
  | "faq"
  | "how-to"
  | "release-notes";

export type DocAudience = "staff" | "admin" | "all";

export type DocCalloutTone = "note" | "tip" | "caution";

export type DocBlock =
  | { type: "paragraph"; text: string }
  | { type: "heading"; id: string; text: string; level?: 2 | 3 }
  | { type: "callout"; title: string; text: string; tone?: DocCalloutTone }
  | { type: "steps"; items: string[]; start?: number }
  | { type: "list"; items: string[] }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "screenshot"; caption?: string };

export type DocArticle = {
  product: DocProductId;
  section: DocSectionId;
  slug: string;
  title: string;
  summary: string;
  audience: DocAudience;
  minutes: number;
  version: string;
  updatedAt: string;
  popular?: boolean;
  howToRank?: number;
  searchBlurb?: string;
  body: DocBlock[];
};

export type DocProduct = {
  id: DocProductId;
  name: string;
  status: "available" | "coming-soon";
  description: string;
  href: string;
};

export type DocSection = {
  id: DocSectionId;
  title: string;
  description: string;
  href: string;
  badge?: string;
};
