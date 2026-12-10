import { extractMarkdownSection, parseHelpMarkdown, stripFrontmatter } from "./parse-markdown";
import { markdown as administratorsMarkdown } from "./source/administrators";
import { markdown as staffMarkdown } from "./source/staff";
import type { DocArticle, DocAudience, DocProduct, DocSection, DocSectionId } from "./types";

const UPDATED = "10 Dec 2026";
const VERSION = "Hinora 1.0";

const staffMeta = stripFrontmatter(staffMarkdown).meta;
const adminMeta = stripFrontmatter(administratorsMarkdown).meta;

function fromMarkdown(
  markdown: string,
  partial: Omit<DocArticle, "product" | "version" | "updatedAt" | "body" | "minutes" | "audience"> &
    Partial<Pick<DocArticle, "product" | "version" | "updatedAt" | "minutes" | "audience">>,
  sectionIds?: string[],
): DocArticle {
  const source =
    sectionIds?.length
      ? sectionIds
          .map((id) => extractMarkdownSection(markdown, id))
          .filter(Boolean)
          .join("\n\n")
      : markdown;
  return {
    product: "hinora",
    version: VERSION,
    updatedAt: UPDATED,
    minutes: 4,
    audience: "all",
    body: parseHelpMarkdown(source),
    ...partial,
  };
}

export const helpProducts: DocProduct[] = [
  {
    id: "hinora",
    name: "Hinora",
    status: "available",
    description:
      "AI Policy and Acknowledgement Monitoring System. Share policies with staff and track who has read and acknowledged them.",
    href: "/help/hinora",
  },
  {
    id: "itrack",
    name: "ITrack",
    status: "coming-soon",
    description: "Helpdesk and ticketing. Raise requests and follow them until they are resolved.",
    href: "/help/itrack",
  },
];

export const helpSections: DocSection[] = [
  {
    id: "quick-start",
    title: "Quick Start",
    description: "The basics for staff and administrators. In one short guide.",
    href: "/help/hinora/quick-start",
    badge: "Start here",
  },
  {
    id: "user-guide",
    title: "User Guide",
    description: "Read policies, take assessments, acknowledge, and track your progress.",
    href: "/help/hinora/user-guide",
  },
  {
    id: "admin-guide",
    title: "Admin Guide",
    description: "Publish policies, assign them, set up assessments, and run reports.",
    href: "/help/hinora/admin-guide",
  },
  {
    id: "faq",
    title: "FAQ",
    description: "Quick answers to common questions about sign in, access, and status.",
    href: "/help/hinora/faq",
  },
  {
    id: "how-to",
    title: "How-to articles",
    description: "Short, focused steps for one task, such as acknowledging a policy.",
    href: "/help/hinora/how-to",
  },
  {
    id: "release-notes",
    title: "Release Notes",
    description: "See what is new or changed in each version of Hinora.",
    href: "/help/hinora/release-notes",
  },
];

const staffAudience = (staffMeta.audience || "staff") as DocAudience;
const adminAudience: DocAudience = "admin";

export const helpArticles: DocArticle[] = [
  fromMarkdown(staffMarkdown, {
    section: "quick-start",
    slug: "staff",
    title: staffMeta.title || "Quick Start for staff",
    summary:
      staffMeta.description ||
      "Sign in, find and read the policies assigned to you, take assessments, acknowledge policies, and set up email codes.",
    audience: staffAudience,
    minutes: 12,
  }),
  fromMarkdown(administratorsMarkdown, {
    section: "quick-start",
    slug: "administrators",
    title: adminMeta.title || "Quick Start for administrators",
    summary:
      adminMeta.description ||
      "Upload and publish policies, assign them to staff, set up assessments, monitor compliance, and manage settings.",
    audience: adminAudience,
    minutes: 12,
  }),
  fromMarkdown(
    staffMarkdown,
    {
      section: "user-guide",
      slug: "sign-in",
      title: "Sign in",
      summary: "Open Hinora, enter your work email and password, and complete the email code if it is required.",
      popular: true,
      howToRank: 1,
      audience: "staff",
    },
    ["sign-in"],
  ),
  fromMarkdown(
    staffMarkdown,
    {
      section: "user-guide",
      slug: "find-your-way-around",
      title: "Find your way around",
      summary: "Use the left menu to move between Dashboard, Policy Library, My Compliance, and Profile.",
      audience: "staff",
    },
    ["find-your-way-around"],
  ),
  fromMarkdown(
    staffMarkdown,
    {
      section: "user-guide",
      slug: "find-a-policy",
      title: "Find a policy",
      summary: "Search the Policy Library, filter by category, and open a policy assigned to you.",
      audience: "staff",
    },
    ["find-a-policy"],
  ),
  fromMarkdown(
    staffMarkdown,
    {
      section: "user-guide",
      slug: "read-a-policy",
      title: "Read a policy",
      summary: "Open the reader, follow the document, and reach 100% reading progress before you acknowledge.",
      audience: "staff",
    },
    ["read-a-policy"],
  ),
  fromMarkdown(
    staffMarkdown,
    {
      section: "user-guide",
      slug: "take-an-assessment",
      title: "Take an assessment",
      summary: "Answer the questions for a policy assessment and submit your score.",
      popular: true,
      howToRank: 3,
      audience: "staff",
    },
    ["take-an-assessment"],
  ),
  fromMarkdown(
    staffMarkdown,
    {
      section: "user-guide",
      slug: "acknowledge-a-policy",
      title: "Acknowledge a policy",
      summary: "Tick the statement and select I Acknowledge. The status changes to Acknowledged.",
      searchBlurb: "Tick the statement and select I Acknowledge. The status changes to Acknowledged.",
      audience: "staff",
      popular: true,
      howToRank: 2,
    },
    ["acknowledge-a-policy"],
  ),
  fromMarkdown(
    staffMarkdown,
    {
      section: "user-guide",
      slug: "check-your-progress-and-certificates",
      title: "Check your progress and certificates",
      summary: "See what is complete, what is overdue, and download certificates when they are issued.",
      audience: "staff",
    },
    ["check-your-progress-and-certificates"],
  ),
  fromMarkdown(
    staffMarkdown,
    {
      section: "user-guide",
      slug: "set-up-two-factor-authentication",
      title: "Set up two-factor authentication",
      summary: "Turn on email codes from Profile so sign-in asks for a one-time code.",
      popular: true,
      howToRank: 4,
      audience: "staff",
    },
    ["set-up-two-factor-authentication-mfa"],
  ),
  fromMarkdown(
    staffMarkdown,
    {
      section: "user-guide",
      slug: "sign-out",
      title: "Sign out",
      summary: "End your session from the profile menu when you are done.",
      audience: "staff",
      minutes: 1,
    },
    ["sign-out"],
  ),
  fromMarkdown(
    administratorsMarkdown,
    {
      section: "admin-guide",
      slug: "publish-and-assign-a-policy",
      title: "Upload and publish a policy",
      summary: "Add a document in Policy Management, review it, then publish.",
      audience: "admin",
      howToRank: 5,
    },
    ["upload-and-publish-a-policy"],
  ),
  fromMarkdown(
    administratorsMarkdown,
    {
      section: "admin-guide",
      slug: "assign-policies-to-staff",
      title: "Assign policies to staff",
      summary: "Choose people, departments, branches, or roles and set due dates.",
      audience: "admin",
    },
    ["assign-a-policy-to-staff"],
  ),
  fromMarkdown(
    administratorsMarkdown,
    {
      section: "admin-guide",
      slug: "monitor-acknowledgements-and-compliance",
      title: "Monitor acknowledgements and compliance",
      summary: "See who has completed a policy and who is overdue.",
      searchBlurb: "See who has completed a policy and who is overdue.",
      audience: "admin",
    },
    ["monitor-acknowledgements-and-compliance"],
  ),
  fromMarkdown(
    administratorsMarkdown,
    {
      section: "admin-guide",
      slug: "set-up-assessments-and-reports",
      title: "Set up assessments and reports",
      summary: "Build an assessment for a policy and run reports from the catalog.",
      audience: "admin",
    },
    ["set-up-an-assessment-optional", "run-reports"],
  ),
  fromMarkdown(
    administratorsMarkdown,
    {
      section: "admin-guide",
      slug: "organization-settings",
      title: "Organization settings",
      summary: "Set your organization name and logo, and choose who must use email codes.",
      audience: "admin",
    },
    ["set-your-organizations-name-and-logo", "require-email-codes-mfa-for-users"],
  ),
  fromMarkdown(
    staffMarkdown,
    {
      section: "faq",
      slug: "acknowledge-button-greyed-out",
      title: "Why is the Acknowledge button greyed out?",
      summary: "You may need to read the policy in full or pass the assessment first.",
      searchBlurb: "You may need to read the policy in full or pass the assessment first.",
      audience: "staff",
    },
    ["acknowledge-a-policy"],
  ),
  {
    product: "hinora",
    section: "faq",
    slug: "forgot-password",
    title: "I forgot my password",
    summary: "Ask an administrator to reset it. Hinora does not send a self-service reset email yet.",
    searchBlurb: "Ask an administrator to reset it.",
    audience: "all",
    minutes: 2,
    version: VERSION,
    updatedAt: UPDATED,
    popular: true,
    body: parseHelpMarkdown(`## I forgot my password {#forgot-password}

If you forgot your password, or you see "Your account is locked" or "Your account is inactive", contact your administrator.

There is no self-service password reset email in Hinora yet.
`),
  },
  {
    product: "hinora",
    section: "faq",
    slug: "locked-out-of-mfa",
    title: "I cannot receive my MFA email",
    summary: "Ask an administrator to reset MFA on your account so you can sign in with password only.",
    audience: "all",
    minutes: 2,
    version: VERSION,
    updatedAt: UPDATED,
    body: parseHelpMarkdown(`## I cannot receive my MFA email {#locked-out-of-mfa}

Email codes are sent to your account email. Make sure you can open that inbox.

If you cannot receive the code:

- Select **Resend code** on the sign-in page. You need to wait 45 seconds before you can ask for another code.
- After 5 wrong tries, you need to request a new code.
- If you still cannot get in, contact your administrator. They can reset MFA on your account so you can sign in with your password and then turn email codes on again from Profile.

:::caution[Important]
If your organization requires email codes, you cannot turn them off yourself.
:::
`),
  },
  fromMarkdown(
    staffMarkdown,
    {
      section: "faq",
      slug: "who-do-i-contact",
      title: "Who do I contact for help?",
      summary: "Your organization administrator can reset access and help with assigned policies.",
      audience: "all",
    },
    ["getting-help"],
  ),
  fromMarkdown(
    staffMarkdown,
    {
      section: "how-to",
      slug: "sign-in-to-hinora",
      title: "Sign in to Hinora",
      summary: "Use your work email, password, and email code if MFA is on.",
      howToRank: 1,
      audience: "staff",
    },
    ["sign-in"],
  ),
  fromMarkdown(
    staffMarkdown,
    {
      section: "how-to",
      slug: "acknowledge-a-policy",
      title: "Acknowledge a policy",
      summary: "Open My Compliance, finish reading, then confirm the acknowledgement statement.",
      howToRank: 2,
      audience: "staff",
    },
    ["acknowledge-a-policy"],
  ),
  fromMarkdown(
    staffMarkdown,
    {
      section: "how-to",
      slug: "take-an-assessment",
      title: "Take an assessment",
      summary: "Open the assigned assessment, answer each question, and submit.",
      howToRank: 3,
      audience: "staff",
    },
    ["take-an-assessment"],
  ),
  fromMarkdown(
    staffMarkdown,
    {
      section: "how-to",
      slug: "turn-on-email-codes-mfa",
      title: "Turn on email codes (MFA)",
      summary: "Enable email MFA from Profile so each sign-in asks for a code.",
      howToRank: 4,
      audience: "staff",
    },
    ["turn-on-email-codes"],
  ),
  fromMarkdown(
    administratorsMarkdown,
    {
      section: "how-to",
      slug: "upload-and-publish-a-policy",
      title: "Upload and publish a policy",
      summary: "Administrators upload a file, review the details, then publish.",
      audience: "admin",
      howToRank: 5,
    },
    ["upload-and-publish-a-policy"],
  ),
  {
    product: "hinora",
    section: "release-notes",
    slug: "version-1-0-0",
    title: "Version 1.0.0",
    summary: "First release for staff and administrators.",
    minutes: 2,
    version: "1.0.0",
    updatedAt: "10 Dec 2026",
    audience: "all",
    body: parseHelpMarkdown(`## First release {#first-release}

Hinora 1.0 includes sign-in for staff and administrators, policy reading and acknowledgement, assessments, compliance tracking, and organization settings.
`),
  },
];

export const popularChips = [
  { label: "Sign in", href: "/help/hinora/user-guide/sign-in" },
  { label: "Acknowledge a policy", href: "/help/hinora/user-guide/acknowledge-a-policy" },
  { label: "Take an assessment", href: "/help/hinora/user-guide/take-an-assessment" },
  { label: "Forgot password", href: "/help/hinora/faq/forgot-password" },
  { label: "Certificates", href: "/help/hinora/user-guide/check-your-progress-and-certificates" },
] as const;

export const sectionLabels: Record<DocSectionId, string> = {
  "quick-start": "Quick Start",
  "user-guide": "User Guide",
  "faq": "FAQ",
  "how-to": "How-to articles",
  "admin-guide": "Admin Guide",
  "release-notes": "Release Notes",
};
