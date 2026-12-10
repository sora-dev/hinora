import Link from "next/link";
import {
  ArrowRight,
  BookOpenText,
  CircleHelp,
  FileText,
  Mail,
  Megaphone,
  Rocket,
  Shield,
  UserRound,
} from "lucide-react";
import {
  articlePath,
  articlesForSection,
  helpProducts,
  helpSections,
  latestReleaseNotes,
  popularChips,
  popularHowToArticles,
} from "../../lib/help-docs";
import { HelpSearchBox } from "./help-search";

const browseIcons = {
  "quick-start": Rocket,
  "user-guide": BookOpenText,
  "admin-guide": Shield,
  faq: CircleHelp,
  "how-to": FileText,
  "release-notes": Megaphone,
} as const;

const mailto = `mailto:?subject=${encodeURIComponent("Hinora help")}&body=${encodeURIComponent(
  "1. My name and the email address I use for Hinora:\n2. What I was trying to do:\n3. What I see on screen:\n",
)}`;

export function HelpHome() {
  const howTos = popularHowToArticles();
  const notes = latestReleaseNotes();

  return (
    <div className="bg-[radial-gradient(circle_at_top,#eef2ff_0%,transparent_42%)]">
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(#c7d2fe_1px,transparent_1px)] bg-[size:22px_22px] opacity-50" />
        <div className="relative mx-auto max-w-[760px] px-4 pb-14 pt-12 text-center sm:px-6 sm:pt-16">
          <span className="inline-flex items-center gap-2 rounded-full border border-violet-100 bg-white px-3 py-1 text-xs font-semibold text-violet-600 shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />
            Hinora documentation
          </span>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl">
            How can we help?
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-[16px] leading-7 text-slate-500">
            Guides for reading policies, taking assessments, and acknowledging them, plus help for
            administrators.
          </p>
          <div className="mx-auto mt-8 flex justify-center">
            <HelpSearchBox />
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-sm">
            <span className="text-slate-400">Popular:</span>
            {popularChips.map((chip) => (
              <Link
                key={chip.href}
                href={chip.href}
                className="rounded-full border border-slate-200 bg-white px-3 py-1 text-slate-600 transition hover:border-violet-200 hover:text-violet-700"
              >
                {chip.label}
              </Link>
            ))}
          </div>
          <p className="mt-6 text-sm text-slate-500">
            New to Hinora?{" "}
            <Link href="/help/hinora/quick-start" className="font-semibold text-violet-600 hover:underline">
              Getting started
            </Link>
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-[1080px] space-y-14 px-4 pb-20 sm:px-6">
        <section>
          <h2 className="text-xl font-bold text-slate-900">Start with your role</h2>
          <p className="mt-1 text-sm text-slate-500">Pick the one that matches how you use Hinora.</p>
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <RoleCard
              title="I'm a staff member"
              description="Sign in, read the policies assigned to you, take assessments, and acknowledge them."
              Icon={UserRound}
              iconClass="bg-violet-50 text-violet-600"
              links={[
                {
                  title: "Quick Start for staff",
                  description: "Sign in and find your way around, about 5 minutes",
                  href: "/help/hinora/quick-start/staff",
                },
                {
                  title: "User Guide",
                  description: "Step by step for every staff task",
                  href: "/help/hinora/user-guide",
                },
              ]}
            />
            <RoleCard
              title="I'm an administrator"
              description="Upload and publish policies, assign them to staff, and check who has completed them."
              Icon={Shield}
              iconClass="bg-slate-900 text-white"
              links={[
                {
                  title: "Quick Start for administrators",
                  description: "Publish and assign your first policy",
                  href: "/help/hinora/quick-start/administrators",
                },
                {
                  title: "Admin Guide",
                  description: "Assessments, reports, and organization settings",
                  href: "/help/hinora/admin-guide",
                },
              ]}
            />
          </div>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">Browse Hinora documentation</h2>
          <p className="mt-1 text-sm text-slate-500">Every guide, FAQ, and release note in one place.</p>
          <BrowseGrid />
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Popular how-to articles</h3>
              <Link href="/help/hinora/how-to" className="text-sm font-semibold text-violet-600">
                View all →
              </Link>
            </div>
            <ol className="mt-4 divide-y divide-slate-100">
              {howTos.map((article, index) => (
                <li key={articlePath(article)}>
                  <Link href={articlePath(article)} className="flex items-start gap-3 py-3">
                    <span className="w-5 text-sm font-bold text-slate-400">{index + 1}</span>
                    <span>
                      <span className="block text-sm font-semibold text-slate-800">{article.title}</span>
                      <span className="mt-0.5 block text-xs text-slate-400">Staff · 3 min</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Latest release notes</h3>
              <Link href="/help/hinora/release-notes" className="text-sm font-semibold text-violet-600">
                All releases →
              </Link>
            </div>
            <ul className="mt-4 divide-y divide-slate-100">
              {notes.map((article, index) => (
                <li key={articlePath(article)}>
                  <Link href={articlePath(article)} className="block py-3">
                    <span className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-800">{article.title}</span>
                      {index === 0 ? (
                        <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-700">
                          Latest
                        </span>
                      ) : null}
                      <span className="ml-auto text-xs text-slate-400">{article.updatedAt}</span>
                    </span>
                    <span className="mt-1 block text-sm text-slate-500">{article.summary}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">Products</h2>
          <p className="mt-1 text-sm text-slate-500">Documentation for each product lives in its own section.</p>
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            {helpProducts.map((product) => (
              <div
                key={product.id}
                className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500">
                      <FileText className="h-4 w-4" />
                    </span>
                    <span className="font-bold text-slate-900">{product.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        product.status === "available"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {product.status === "available" ? "Available" : "Coming soon"}
                    </span>
                  </div>
                  <p className="mt-3 max-w-md text-sm leading-6 text-slate-500">{product.description}</p>
                  {product.status === "available" ? (
                    <Link
                      href={product.href}
                      className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-violet-600"
                    >
                      Open Hinora docs <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  ) : (
                    <p className="mt-4 text-sm font-medium text-slate-400">Documentation coming soon</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="overflow-hidden rounded-[28px] bg-[#0b1b33] px-6 py-8 text-white sm:px-10 sm:py-10">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
            <div>
              <h2 className="text-2xl font-bold">Still need help? Contact your administrator.</h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-white/70">
                Your organization&apos;s administrator manages your account and the policies assigned to you.
                They are the best person to help with sign-in problems, access, and missing policies.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href={mailto}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-slate-900"
                >
                  <Mail className="h-4 w-4" />
                  Email your administrator
                </a>
                <a
                  href="#what-to-include"
                  className="inline-flex h-11 items-center rounded-xl border border-white/20 px-4 text-sm font-semibold text-white"
                >
                  What to include in your message
                </a>
              </div>
            </div>
            <div id="what-to-include" className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <p className="text-sm font-semibold">When you contact them, include:</p>
              <ol className="mt-3 space-y-2 text-sm leading-6 text-white/75">
                <li>1. Your name and the email address you use for Hinora.</li>
                <li>2. What you were trying to do, for example &quot;open a policy&quot;.</li>
                <li>3. What you see on screen, including any message, if a screenshot helps.</li>
              </ol>
              <p className="mt-4 text-xs leading-5 text-white/45">
                Hinora documentation is provided for your organization. Support for access sits with your
                administrator, not with a public help desk.
              </p>
            </div>
          </div>
        </section>
      </div>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-[1080px] gap-8 px-4 py-10 sm:grid-cols-3 sm:px-6">
          <div>
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6d5efc] text-[11px] text-white">
                H
              </span>
              Help Center
            </div>
            <p className="mt-3 max-w-xs text-sm leading-6 text-slate-500">
              Guides for staff and administrators. Your organization&apos;s administrator can help with anything
              you cannot find here.
            </p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Documentation</p>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                <Link href="/help/hinora">Hinora</Link>
              </li>
              <li>
                <Link href="/help/hinora/quick-start">Quick Start</Link>
              </li>
              <li>
                <Link href="/help/hinora/release-notes">Release notes</Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Help</p>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                <a href={mailto}>Contact your administrator</a>
              </li>
              <li>
                <Link href="/help/hinora/quick-start">Getting started</Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-100 py-4 text-center text-xs text-slate-400">
          © Organization named. All rights reserved. · Documentation version Hinora 1.0 (sample)
        </div>
      </footer>
    </div>
  );
}

function BrowseGrid() {
  return (
    <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {helpSections.map((section) => {
        const Icon = browseIcons[section.id];
        const count = articlesForSection("hinora", section.id).length;
        return (
          <Link
            key={section.id}
            href={section.href}
            className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-violet-200 hover:shadow-sm"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <Icon className="h-5 w-5" />
            </span>
            <span className="mt-4 flex items-center gap-2">
              <span className="font-bold text-slate-900">{section.title}</span>
              {section.badge ? (
                <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold uppercase text-violet-700">
                  {section.badge}
                </span>
              ) : null}
            </span>
            <span className="mt-2 block text-sm leading-6 text-slate-500">{section.description}</span>
            <span className="mt-4 block text-sm font-medium text-slate-400">
              {count} {count === 1 ? "article" : "articles"} →
            </span>
          </Link>
        );
      })}
    </div>
  );
}

function RoleCard({
  title,
  description,
  Icon,
  iconClass,
  links,
}: {
  title: string;
  description: string;
  Icon: typeof UserRound;
  iconClass: string;
  links: Array<{ title: string; description: string; href: string }>;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6">
      <div className="flex items-start gap-3">
        <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${iconClass}`}>
          <Icon className="h-5 w-5" />
        </span>
        <div>
          <h3 className="text-lg font-bold text-slate-900">{title}</h3>
          <p className="mt-1 text-sm leading-6 text-slate-500">{description}</p>
        </div>
      </div>
      <div className="mt-5 space-y-2">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="flex items-center justify-between rounded-xl px-1 py-2 hover:bg-slate-50"
          >
            <span>
              <span className="block text-sm font-semibold text-slate-800">{link.title}</span>
              <span className="text-xs text-slate-500">{link.description}</span>
            </span>
            <ArrowRight className="h-4 w-4 text-slate-300" />
          </Link>
        ))}
      </div>
    </div>
  );
}
