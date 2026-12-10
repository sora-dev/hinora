import {
  helpArticles,
  helpProducts,
  helpSections,
  sectionLabels,
} from "./catalog";
import type { DocArticle, DocProduct, DocProductId, DocSection, DocSectionId } from "./types";

export {
  helpArticles,
  helpProducts,
  helpSections,
  popularChips,
  sectionLabels,
} from "./catalog";
export type {
  DocArticle,
  DocAudience,
  DocBlock,
  DocCalloutTone,
  DocProduct,
  DocProductId,
  DocSection,
  DocSectionId,
} from "./types";

export function articlePath(article: Pick<DocArticle, "product" | "section" | "slug">) {
  return `/help/${article.product}/${article.section}/${article.slug}`;
}

export function sectionPath(product: DocProductId, section: DocSectionId) {
  return `/help/${product}/${section}`;
}

export function productPath(product: DocProductId) {
  return `/help/${product}`;
}

export function getProduct(id: string | undefined): DocProduct | undefined {
  return helpProducts.find((product) => product.id === id);
}

export function getSection(id: string | undefined): DocSection | undefined {
  return helpSections.find((section) => section.id === id);
}

export function getArticle(
  product: string,
  section: string,
  slug: string,
): DocArticle | undefined {
  return helpArticles.find(
    (article) =>
      article.product === product && article.section === section && article.slug === slug,
  );
}

export function articlesForSection(product: string, section: string) {
  return helpArticles.filter(
    (article) => article.product === product && article.section === section,
  );
}

export function articlesForProduct(product: string) {
  return helpArticles.filter((article) => article.product === product);
}

export function popularHowToArticles() {
  const ranked = helpArticles
    .filter((article) => article.howToRank)
    .sort((a, b) => (a.howToRank ?? 99) - (b.howToRank ?? 99));

  const seen = new Set<number>();
  const unique: DocArticle[] = [];
  for (const article of ranked) {
    const rank = article.howToRank ?? 0;
    if (seen.has(rank)) continue;
    const preferred =
      ranked.find((item) => item.howToRank === rank && item.section === "how-to") ?? article;
    seen.add(rank);
    unique.push(preferred);
  }
  return unique.slice(0, 5);
}

export function latestReleaseNotes() {
  return articlesForSection("hinora", "release-notes");
}

export function searchArticles(query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return [] as DocArticle[];
  }

  const scored = helpArticles
    .map((article) => {
      const fields = [
        article.title,
        article.summary,
        article.searchBlurb ?? "",
        sectionLabels[article.section],
        ...article.body.flatMap((block) => {
          if (block.type === "paragraph" || block.type === "heading" || block.type === "callout") {
            return [block.text];
          }
          if (block.type === "steps" || block.type === "list") {
            return block.items;
          }
          if (block.type === "table") {
            return [...block.headers, ...block.rows.flat()];
          }
          return [];
        }),
      ];
      const titleHit = tokenMatch(article.title, needle);
      const bodyHit = fields.some((field) => tokenMatch(field, needle));
      if (!titleHit && !bodyHit) {
        return null;
      }
      return { article, score: titleHit ? 0 : 1 };
    })
    .filter((row): row is { article: DocArticle; score: number } => row !== null)
    .sort((a, b) => a.score - b.score || a.article.title.localeCompare(b.article.title));

  return scored.map((row) => row.article);
}

function tokenMatch(text: string, needle: string) {
  const words = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return words.some(
    (word) => word.startsWith(needle) || (needle.length >= 4 && word.includes(needle)),
  );
}

export function headingIdFromText(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function articleToc(article: DocArticle) {
  return article.body
    .filter((block): block is Extract<DocArticle["body"][number], { type: "heading" }> => {
      return block.type === "heading";
    })
    .map((block) => ({ id: block.id, text: block.text }));
}

export function allArticleParams() {
  return helpArticles.map((article) => ({
    slug: [article.product, article.section, article.slug],
  }));
}

export function crumbTrail(parts: string[]) {
  const [productId, sectionId, ...rest] = parts;
  const product = getProduct(productId);
  const section = getSection(sectionId);
  const crumbs: Array<{ label: string; href: string }> = [
    { label: "Help Center", href: "/help" },
  ];
  if (product) {
    crumbs.push({ label: product.name, href: productPath(product.id) });
  }
  if (section && product) {
    crumbs.push({ label: section.title, href: sectionPath(product.id, section.id) });
  }
  if (rest.length && product && section) {
    const article = getArticle(product.id, section.id, rest.join("/"));
    if (article) {
      crumbs.push({ label: article.title, href: articlePath(article) });
    }
  }
  return crumbs;
}
