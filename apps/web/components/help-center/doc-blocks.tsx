import type { ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, Info, Lightbulb } from "lucide-react";
import type { DocBlock, DocCalloutTone } from "../../lib/help-docs";

function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g);
  return (
    <>
      {parts.map((part, index) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return (
            <strong key={index} className="font-semibold text-slate-900">
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.startsWith("`") && part.endsWith("`")) {
          return (
            <code
              key={index}
              className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.9em] text-slate-800"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (link) {
          const href = link[2];
          const label = link[1];
          if (href.startsWith("/")) {
            return (
              <Link key={index} href={href} className="font-semibold text-violet-700 hover:underline">
                {label}
              </Link>
            );
          }
          return (
            <a
              key={index}
              href={href}
              className="font-semibold text-violet-700 hover:underline"
              target="_blank"
              rel="noreferrer"
            >
              {label}
            </a>
          );
        }
        return <span key={index}>{part}</span>;
      })}
    </>
  );
}

const calloutStyles: Record<
  DocCalloutTone,
  { wrap: string; icon: string; title: string; Icon: typeof Info }
> = {
  note: {
    wrap: "border-violet-200 bg-violet-50/70",
    icon: "text-violet-500",
    title: "text-violet-700",
    Icon: Info,
  },
  tip: {
    wrap: "border-sky-200 bg-sky-50/70",
    icon: "text-sky-500",
    title: "text-sky-800",
    Icon: Lightbulb,
  },
  caution: {
    wrap: "border-amber-200 bg-amber-50/80",
    icon: "text-amber-600",
    title: "text-amber-800",
    Icon: AlertTriangle,
  },
};

export function DocBlocks({ blocks }: { blocks: DocBlock[] }) {
  return (
    <div className="space-y-8">
      {blocks.map((block, index) => {
        if (block.type === "paragraph") {
          return (
            <p key={index} className="text-[16px] leading-7 text-slate-600">
              <RichText text={block.text} />
            </p>
          );
        }
        if (block.type === "heading") {
          const Tag = block.level === 3 ? "h3" : "h2";
          return (
            <Tag
              key={block.id}
              id={block.id}
              className={
                block.level === 3
                  ? "scroll-mt-28 text-[18px] font-bold tracking-tight text-slate-900"
                  : "scroll-mt-28 text-[22px] font-bold tracking-tight text-slate-900"
              }
            >
              {block.text}
            </Tag>
          );
        }
        if (block.type === "callout") {
          const tone = block.tone ?? "note";
          const styles = calloutStyles[tone];
          const Icon = styles.Icon;
          return (
            <div key={index} className={`rounded-2xl border px-4 py-4 sm:px-5 ${styles.wrap}`}>
              <div className="flex gap-3">
                <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${styles.icon}`} />
                <p className="text-[15px] leading-6 text-slate-700">
                  <span className={`font-semibold ${styles.title}`}>{block.title} </span>
                  <RichText text={block.text} />
                </p>
              </div>
            </div>
          );
        }
        if (block.type === "steps") {
          const start = block.start ?? 1;
          return (
            <ol key={index} className="space-y-4" start={start}>
              {block.items.map((item, stepIndex) => (
                <li key={`${index}-${stepIndex}`} className="flex gap-3.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-100 text-sm font-bold text-violet-700">
                    {start + stepIndex}
                  </span>
                  <p className="pt-0.5 text-[15.5px] leading-7 text-slate-700">
                    <RichText text={item} />
                  </p>
                </li>
              ))}
            </ol>
          );
        }
        if (block.type === "list") {
          return (
            <ul key={index} className="list-disc space-y-2 pl-5 text-[15.5px] leading-7 text-slate-600">
              {block.items.map((item, itemIndex) => (
                <li key={`${index}-${itemIndex}`}>
                  <RichText text={item} />
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === "table") {
          return (
            <div key={index} className="overflow-hidden rounded-2xl border border-slate-200">
              <table className="w-full text-left text-[14.5px]">
                <thead className="bg-slate-50 text-slate-700">
                  <tr>
                    {block.headers.map((header) => (
                      <th key={header} className="px-4 py-3 font-semibold">
                        <RichText text={header} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {block.rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      {row.map((cell, cellIndex) => (
                        <td key={cellIndex} className="px-4 py-3 align-top text-slate-600">
                          <RichText text={cell} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return (
          <figure
            key={index}
            className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50"
          >
            <div className="border-b border-slate-200 px-4 py-2 text-xs font-medium text-slate-400">
              {block.caption ?? "Screenshot placeholder"}
            </div>
            <div className="flex min-h-[160px] items-center justify-center bg-gradient-to-b from-white to-slate-50 px-8 py-10">
              <div className="w-full max-w-md rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center">
                <p className="text-sm font-semibold text-slate-700">{block.caption ?? "Screenshot"}</p>
                <p className="mt-2 text-sm text-slate-400">Image will be added here.</p>
              </div>
            </div>
          </figure>
        );
      })}
    </div>
  );
}

export function HelpPageShell({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-[1200px] px-4 py-10 sm:px-6">{children}</div>;
}
