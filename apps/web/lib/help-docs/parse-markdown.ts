import type { DocBlock, DocCalloutTone } from "./types";

function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/^\d+\.\s+/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function rewriteHelpLinks(text: string) {
  return text
    .replace(/\]\(\/hinora\/quick-start\/administrators\/?\)/g, "](/help/hinora/quick-start/administrators)")
    .replace(
      /\]\(\/hinora\/quick-start\/staff\/?(#[^)]*)?\)/g,
      (_match, hash: string | undefined) => `](/help/hinora/quick-start/staff${hash ?? ""})`,
    );
}

export function stripFrontmatter(markdown: string) {
  if (!markdown.startsWith("---")) {
    return { meta: {} as Record<string, string>, body: markdown };
  }
  const end = markdown.indexOf("\n---", 3);
  if (end < 0) {
    return { meta: {} as Record<string, string>, body: markdown };
  }
  const raw = markdown.slice(4, end);
  const body = markdown.slice(end + 4).replace(/^\s+/, "");
  const meta: Record<string, string> = {};
  for (const line of raw.split("\n")) {
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    meta[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
  return { meta, body };
}

export function extractMarkdownSection(markdown: string, headingId: string) {
  const { body } = stripFrontmatter(markdown);
  const escapedId = headingId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const heading = new RegExp(`^#{2,3}\\s+.+\\{#${escapedId}\\}\\s*$`);
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const start = lines.findIndex((line) => heading.test(line));
  if (start < 0) {
    return "";
  }
  const depth = (lines[start].match(/^#+/) ?? ["##"])[0].length;
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    const next = lines[index].match(/^(#{2,3})\s+/);
    if (next && next[1].length <= depth) {
      end = index;
      break;
    }
  }
  return lines.slice(start, end).join("\n").trim();
}

function splitTableRow(line: string) {
  return line
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

export function parseHelpMarkdown(markdown: string): DocBlock[] {
  const { body } = stripFrontmatter(markdown);
  const lines = rewriteHelpLinks(body).replace(/\r\n/g, "\n").split("\n");
  const blocks: DocBlock[] = [];
  let index = 0;

  function flushParagraph(buffer: string[]) {
    const text = buffer.join(" ").trim();
    buffer.length = 0;
    if (text) {
      blocks.push({ type: "paragraph", text });
    }
  }

  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trim();

    if (!trimmed || trimmed === "---") {
      index += 1;
      continue;
    }

    if (/^## Pending decisions/i.test(trimmed)) {
      break;
    }

    const screenshot = trimmed.match(/^\[Screenshot:\s*(.+)\]$/i);
    if (screenshot) {
      blocks.push({ type: "screenshot", caption: screenshot[1] });
      index += 1;
      continue;
    }

    const heading = trimmed.match(/^(#{2,3})\s+(.+?)(?:\s+\{#([^}]+)\})?\s*$/);
    if (heading) {
      const text = heading[2].trim();
      blocks.push({
        type: "heading",
        id: heading[3] || slugify(text),
        text,
        level: heading[1].length === 3 ? 3 : 2,
      });
      index += 1;
      continue;
    }

    if (trimmed.startsWith(":::")) {
      const open = trimmed.match(/^:::(note|tip|caution)(?:\[([^\]]+)\])?\s*$/i);
      if (open) {
        const tone = open[1].toLowerCase() as DocCalloutTone;
        const title = open[2]?.trim() || (tone === "caution" ? "Important" : tone === "tip" ? "Tip" : "Note");
        const content: string[] = [];
        index += 1;
        while (index < lines.length && !lines[index].trim().startsWith(":::")) {
          content.push(lines[index].trim());
          index += 1;
        }
        if (lines[index]?.trim().startsWith(":::")) {
          index += 1;
        }
        blocks.push({
          type: "callout",
          tone,
          title: `${title}:`,
          text: content.filter(Boolean).join(" "),
        });
        continue;
      }
    }

    if (trimmed.includes("|") && /^\s*\|/.test(line) && /^\s*\|?\s*:?-{3,}/.test(lines[index + 1] ?? "")) {
      const headers = splitTableRow(trimmed);
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length && /^\s*\|/.test(lines[index]) && lines[index].includes("|")) {
        rows.push(splitTableRow(lines[index].trim()));
        index += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      const startMatch = trimmed.match(/^(\d+)\./);
      const start = startMatch ? Number(startMatch[1]) : 1;
      while (index < lines.length) {
        const current = lines[index];
        const currentTrim = current.trim();
        if (!currentTrim) {
          const next = lines[index + 1]?.trim() ?? "";
          if (/^\d+\.\s+/.test(next) || /^\[Screenshot:/i.test(next) || next.startsWith(":::") || next.startsWith("#") || next.startsWith("|")) {
            index += 1;
            if (/^\[Screenshot:/i.test(next) || next.startsWith(":::") || next.startsWith("#") || next.startsWith("|")) {
              break;
            }
            continue;
          }
          index += 1;
          continue;
        }
        if (/^\d+\.\s+/.test(currentTrim)) {
          items.push(currentTrim.replace(/^\d+\.\s+/, ""));
          index += 1;
          continue;
        }
        if (/^\s{2,}\S/.test(current) && !currentTrim.startsWith("[Screenshot") && !currentTrim.startsWith(":::")) {
          items[items.length - 1] = `${items[items.length - 1]} ${currentTrim}`;
          index += 1;
          continue;
        }
        break;
      }
      if (items.length) {
        blocks.push({ type: "steps", items, start: start === 1 ? undefined : start });
      }
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (index < lines.length && /^[-*]\s+/.test(lines[index].trim())) {
        items.push(lines[index].trim().replace(/^[-*]\s+/, ""));
        index += 1;
      }
      blocks.push({ type: "list", items });
      continue;
    }

    const paragraph: string[] = [trimmed];
    index += 1;
    while (
      index < lines.length &&
      lines[index].trim() &&
      !lines[index].trim().startsWith("#") &&
      !lines[index].trim().startsWith(":::") &&
      !lines[index].trim().startsWith("|") &&
      !/^\d+\.\s+/.test(lines[index].trim()) &&
      !/^[-*]\s+/.test(lines[index].trim()) &&
      !/^\[Screenshot:/i.test(lines[index].trim()) &&
      lines[index].trim() !== "---"
    ) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    flushParagraph(paragraph);
  }

  return blocks;
}
