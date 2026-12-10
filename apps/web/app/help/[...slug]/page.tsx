import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  HelpArticlePage,
  HelpProductPage,
  HelpSectionPage,
} from "../../../components/help-center/help-article";
import {
  allArticleParams,
  articlesForSection,
  getArticle,
  getProduct,
  getSection,
  helpSections,
} from "../../../lib/help-docs";

type PageProps = {
  params: Promise<{ slug: string[] }>;
};

export function generateStaticParams() {
  return [
    ...allArticleParams(),
    { slug: ["hinora"] },
    { slug: ["itrack"] },
    ...helpSections.map((section) => ({ slug: ["hinora", section.id] })),
  ];
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const title = resolveTitle(slug);
  return {
    title: title ? `${title} | Help Center` : "Help Center | Hinora",
  };
}

export default async function HelpSlugPage({ params }: PageProps) {
  const { slug } = await params;
  const [productId, sectionId, ...rest] = slug;
  const product = getProduct(productId);
  if (!product) {
    notFound();
  }

  if (!sectionId) {
    return (
      <HelpProductPage
        productId={product.id}
        productName={product.name}
        description={product.description}
      />
    );
  }

  const section = getSection(sectionId);
  if (!section) {
    notFound();
  }

  const articleSlug = rest.join("/");
  if (!articleSlug) {
    return (
      <HelpSectionPage
        product={product.id}
        section={section.id}
        title={section.title}
        description={section.description}
        articles={articlesForSection(product.id, section.id)}
      />
    );
  }

  const article = getArticle(product.id, section.id, articleSlug);
  if (!article) {
    notFound();
  }

  return <HelpArticlePage article={article} />;
}

function resolveTitle(slug: string[]) {
  const [productId, sectionId, ...rest] = slug;
  const product = getProduct(productId);
  if (!product) return null;
  if (!sectionId) return product.name;
  const section = getSection(sectionId);
  if (!section) return product.name;
  const article = rest.length ? getArticle(product.id, section.id, rest.join("/")) : undefined;
  return article?.title ?? section.title;
}
