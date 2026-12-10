import Link from "next/link";
import { Clock3 } from "lucide-react";
import {
  articlePath,
  articleToc,
  crumbTrail,
  helpSections,
  type DocArticle,
  type DocSectionId,
} from "../../lib/help-docs";
import { DocBlocks } from "./doc-blocks";
import { HelpSidebar } from "./help-sidebar";

export function HelpArticlePage({ article }: { article: DocArticle }) {
  const crumbs = crumbTrail([article.product, article.section, article.slug]);
  const toc = articleToc(article);
  const audience =
    article.audience === "admin" ? "For admins" : article.audience === "staff" ? "For staff" : "For everyone";

  return (
    <div className="mx-auto flex max-w-[1200px]">
      <HelpSidebar product={article.product} activeSection={article.section} />
      <article className="min-w-0 flex-1 px-4 py-8 sm:px-8 lg:px-10">
        <nav className="text-[13px] text-slate-400">
          {crumbs.map((crumb, index) => (
            <span key={crumb.href}>
              {index > 0 ? <span className="px-1.5">›</span> : null}
              {index === crumbs.length - 1 ? (
                <span className="text-slate-500">{crumb.label}</span>
              ) : (
                <Link href={crumb.href} className="hover:text-slate-700">
                  {crumb.label}
                </Link>
              )}
            </span>
          ))}
        </nav>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-slate-950">{article.title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-400">
          <span className="rounded-full bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700">
            {audience}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock3 className="h-3.5 w-3.5" />
            {article.minutes} min read
          </span>
          <span>{article.version}</span>
          <span>Last updated {article.updatedAt}</span>
        </div>
        <div className="mt-10 grid gap-12 xl:grid-cols-[minmax(0,1fr)_200px]">
          <DocBlocks blocks={article.body} />
          {toc.length > 0 ? (
            <aside className="hidden xl:block">
              <div className="sticky top-24">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">On this page</p>
                <ul className="mt-3 space-y-2 border-l border-slate-200">
                  {toc.map((item, index) => (
                    <li key={item.id}>
                      <a
                        href={`#${item.id}`}
                        className={`block border-l-2 py-0.5 pl-3 text-[13px] leading-5 ${
                          index === 0
                            ? "-ml-px border-violet-500 font-semibold text-violet-700"
                            : "-ml-px border-transparent text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        {item.text}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          ) : null}
        </div>
      </article>
    </div>
  );
}

export function HelpSectionPage({
  product,
  section,
  title,
  description,
  articles,
}: {
  product: "hinora" | "itrack";
  section: DocSectionId;
  title: string;
  description: string;
  articles: DocArticle[];
}) {
  const crumbs = crumbTrail([product, section]);
  return (
    <div className="mx-auto flex max-w-[1200px]">
      <HelpSidebar product={product} activeSection={section} />
      <div className="min-w-0 flex-1 px-4 py-8 sm:px-8 lg:px-10">
        <nav className="text-[13px] text-slate-400">
          {crumbs.map((crumb, index) => (
            <span key={crumb.href}>
              {index > 0 ? <span className="px-1.5">›</span> : null}
              {index === crumbs.length - 1 ? (
                <span className="text-slate-500">{crumb.label}</span>
              ) : (
                <Link href={crumb.href} className="hover:text-slate-700">
                  {crumb.label}
                </Link>
              )}
            </span>
          ))}
        </nav>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-slate-950">{title}</h1>
        <p className="mt-3 max-w-2xl text-slate-500">{description}</p>
        <ul className="mt-8 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {articles.map((article) => (
            <li key={articlePath(article)}>
              <Link href={articlePath(article)} className="block px-5 py-4 hover:bg-slate-50">
                <span className="block font-semibold text-slate-900">{article.title}</span>
                <span className="mt-1 block text-sm text-slate-500">{article.summary}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function HelpProductPage({
  productName,
  productId,
  description,
}: {
  productName: string;
  productId: "hinora" | "itrack";
  description: string;
}) {
  return (
    <div className="mx-auto flex max-w-[1200px]">
      <HelpSidebar product={productId} />
      <div className="min-w-0 flex-1 px-4 py-8 sm:px-8 lg:px-10">
        <p className="text-[13px] text-slate-400">
          <Link href="/help" className="hover:text-slate-700">
            Help Center
          </Link>
          <span className="px-1.5">›</span>
          {productName}
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-slate-950">{productName}</h1>
        <p className="mt-3 max-w-2xl text-slate-500">{description}</p>
        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          {helpSections.map((section) => (
            <Link
              key={section.id}
              href={`/help/${productId}/${section.id}`}
              className="rounded-2xl border border-slate-200 bg-white px-5 py-4 font-semibold text-slate-800 hover:border-violet-200"
            >
              {section.title}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
