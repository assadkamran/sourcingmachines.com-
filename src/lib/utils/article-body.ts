import { z } from "zod";

// The text of an article as blocks. HTML is only how people edit it: it is read into
// these blocks in the browser, and pages draw the blocks. No code from a paste is kept.

// This site, or a full web address. Anything else, such as javascript:, is refused.
export const isArticleLink = (href: string) =>
  href.length <= 500 &&
  (/^\/(?!\/)[^\s\\]*$/.test(href) ||
    /^https?:\/\/[^\s/@\\]+\.[^\s@\\]+$/.test(href));

const run = z.object({
  text: z.string().max(20000),
  bold: z.literal(true).optional(),
  italic: z.literal(true).optional(),
  href: z
    .string()
    .refine(isArticleLink, "A link in the text is not a web address")
    .optional(),
});
const line = z.array(run).max(500);
export const articleBodySchema = z
  .array(
    z.discriminatedUnion("type", [
      z.object({ type: z.enum(["p", "h2", "h3", "quote"]), text: line }),
      z.object({ type: z.enum(["ul", "ol"]), items: z.array(line).max(300) }),
      z.object({
        type: z.literal("table"),
        hasHeader: z.boolean(),
        rows: z.array(z.array(line).max(12)).max(200),
      }),
    ]),
  )
  .max(1000, "The text is too long");

export type ArticleBody = z.infer<typeof articleBodySchema>;
export type Line = z.infer<typeof line>;
type Style = Omit<Line[number], "text">;

const escapeHtml = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const lineToHtml = (runs: Line) =>
  runs
    .map(({ text, bold, italic, href }) => {
      let html = escapeHtml(text).replace(/\n/g, "<br>");
      if (italic) html = `<em>${html}</em>`;
      if (bold) html = `<strong>${html}</strong>`;
      return href ? `<a href="${escapeHtml(href)}">${html}</a>` : html;
    })
    .join("");

export function bodyToHtml(body: ArticleBody): string {
  return body
    .map((block) => {
      if ("items" in block)
        return `<${block.type}>\n${block.items.map((item) => `  <li>${lineToHtml(item)}</li>`).join("\n")}\n</${block.type}>`;
      if (block.type === "table")
        return `<table>\n${block.rows
          .map((cells, index) => {
            const tag = block.hasHeader && index === 0 ? "th" : "td";
            return `  <tr>${cells.map((cell) => `<${tag}>${lineToHtml(cell)}</${tag}>`).join("")}</tr>`;
          })
          .join("\n")}\n</table>`;
      const tag = block.type === "quote" ? "blockquote" : block.type;
      return `<${tag}>${lineToHtml(block.text)}</${tag}>`;
    })
    .join("\n");
}

const blockTags =
  "address,article,aside,blockquote,dd,div,dl,dt,figure,footer,h1,h2,h3,h4,h5,h6,header,hr,li,main,ol,p,pre,section,table,ul";
const ignored = new Set(["SCRIPT", "STYLE", "TEMPLATE", "TITLE", "NOSCRIPT"]);

// Joins neighbours with the same style and drops the spaces around the line.
function tidy(runs: Line): Line {
  const joined: Line = [];
  for (const item of runs) {
    const last = joined.at(-1);
    if (
      last &&
      last.bold === item.bold &&
      last.italic === item.italic &&
      last.href === item.href
    )
      last.text += item.text;
    else joined.push({ ...item });
  }
  for (const item of joined)
    item.text = item.text.replace(/ +/g, " ").replace(/ ?\n ?/g, "\n");
  while (joined.length && !joined[0]!.text.trim()) joined.shift();
  while (joined.length && !joined.at(-1)!.text.trim()) joined.pop();
  if (joined.length) {
    joined[0]!.text = joined[0]!.text.trimStart();
    const last = joined.at(-1)!;
    last.text = last.text.trimEnd();
  }
  return joined;
}

function readLine(node: Node, style: Style = {}, skip = ""): Line {
  if (node.nodeType === Node.TEXT_NODE)
    return [{ ...style, text: node.textContent!.replace(/\s+/g, " ") }];
  if (!(node instanceof Element) || ignored.has(node.tagName)) return [];
  if (skip && node.matches(skip)) return [];
  if (node.tagName === "BR") return [{ ...style, text: "\n" }];
  const next = { ...style };
  const css = (node as HTMLElement).style;
  if (["B", "STRONG", "TH"].includes(node.tagName)) next.bold = true;
  if (css?.fontWeight) {
    if (/^(bold|bolder|[6-9]00)$/.test(css.fontWeight)) next.bold = true;
    else delete next.bold;
  }
  if (["I", "EM"].includes(node.tagName) || css?.fontStyle === "italic")
    next.italic = true;
  if (node.tagName === "A") {
    const href = node.getAttribute("href")?.trim() ?? "";
    if (isArticleLink(href)) next.href = href;
  }
  const runs = [...node.childNodes].flatMap((child) =>
    readLine(child, next, skip),
  );
  // Two paragraphs inside one cell or list item stay apart.
  return node.matches("p,div") && node.nextElementSibling
    ? [...runs, { ...style, text: "\n" }]
    : runs;
}

// Runs in the browser.
export function htmlToBody(html: string): ArticleBody {
  const { body } = new DOMParser().parseFromString(html, "text/html");
  const blocks: ArticleBody = [];
  let loose: Line = [];
  const addText = (type: "p" | "h2" | "h3" | "quote", runs: Line) => {
    const text = tidy(runs);
    if (!text.length) return;
    // A heading is bold already.
    if (type === "h2" || type === "h3")
      text.forEach((item) => delete item.bold);
    blocks.push({ type, text: type === "p" ? text : tidy(text) });
  };
  const endLoose = () => {
    addText("p", loose);
    loose = [];
  };

  const read = (parent: Element) => {
    for (const node of parent.childNodes) {
      if (!(node instanceof Element)) {
        loose.push(...readLine(node));
        continue;
      }
      const { tagName: tag } = node;
      if (ignored.has(tag)) continue;
      if (!node.matches(blockTags) && !node.querySelector(blockTags)) {
        loose.push(...readLine(node));
        continue;
      }
      endLoose();
      if (tag === "UL" || tag === "OL") {
        // Lists inside lists become one list.
        const items = [...node.querySelectorAll("li")]
          .map((item) =>
            tidy(
              [...item.childNodes].flatMap((child) =>
                readLine(child, {}, "ul,ol"),
              ),
            ),
          )
          .filter((item) => item.length);
        if (items.length)
          blocks.push({ type: tag === "UL" ? "ul" : "ol", items });
      } else if (tag === "TABLE") {
        const all = [...(node as HTMLTableElement).rows];
        const hasHeader =
          all.length > 1 &&
          [...all[0]!.cells].every(({ tagName }) => tagName === "TH");
        const rows = all
          .map((row, index) =>
            [...row.cells].map((cell) => {
              const text = tidy(readLine(cell));
              if (hasHeader && index === 0)
                text.forEach((item) => delete item.bold);
              return tidy(text);
            }),
          )
          .filter((cells) => cells.some((cell) => cell.length));
        if (rows.length) blocks.push({ type: "table", hasHeader, rows });
      } else if (/^H[1-6]$/.test(tag))
        addText(tag < "H3" ? "h2" : "h3", readLine(node));
      else if (tag === "BLOCKQUOTE") addText("quote", readLine(node));
      else if (node.querySelector(blockTags)) read(node);
      else addText("p", readLine(node));
      endLoose();
    }
  };
  read(body);
  endLoose();
  return blocks;
}
