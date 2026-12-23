export type Specification = { section?: string; label: string; value: string };
export type SpecificationRow = { label: string; value: string };
export type SpecificationSection = { name: string; rows: SpecificationRow[] };

export const SPECIFICATION_LIMITS = {
  rows: 200,
  section: 120,
  label: 120,
  value: 500,
};

// Neighbouring rows with the same section name belong together.
export function groupSpecifications(
  items: Specification[],
): SpecificationSection[] {
  const sections: SpecificationSection[] = [];
  for (const { section: name = "", label, value } of items) {
    const last = sections.at(-1);
    if (last?.name === name) last.rows.push({ label, value });
    else sections.push({ name, rows: [{ label, value }] });
  }
  return sections;
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function rowsToHtml(rows: SpecificationRow[]): string {
  const lines = rows.map(
    ({ label, value }) =>
      `  <tr>\n    <td>${escapeHtml(label)}</td>\n    <td>${escapeHtml(value)}</td>\n  </tr>`,
  );
  return `<table>\n${lines.join("\n")}${lines.length ? "\n" : ""}</table>`;
}

const clean = (text: string | null) =>
  (text ?? "")
    .replace(/\s+/g, " ")
    .replace(/^[\s;]+|[\s;]+$/g, "")
    .trim();

export const stripBullet = (line: string) =>
  line.trim().replace(/^(?:[•●▪◦‣·*]|[-–—](?=\s))\s*/, "");

const isHeaderRow = ([first = "", second = ""]: string[]) =>
  /^(specifications?|parameters?|items?|names?|property|description)$/i.test(
    first,
  ) &&
  /^(values?|details?|specifications?|parameters?|data|description)$/i.test(
    second,
  );

// Reads a pasted table (HTML, or copied from a spreadsheet) or "Name: value" lines.
// Only text is taken, so no code from the paste is kept. Runs in the browser.
// The first section has no name unless the paste gives one.
export function parseSpecifications(text: string): {
  sections: SpecificationSection[];
  problems: string[];
} {
  const sections: SpecificationSection[] = [{ name: "", rows: [] }];
  const problems: string[] = [];
  const short = (value: string) =>
    value.length > 70 ? `${value.slice(0, 70)}…` : value;

  const startSection = (name: string) => {
    if (!name) return;
    const last = sections.at(-1)!;
    if (last.rows.length || last.name) sections.push({ name, rows: [] });
    else last.name = name;
  };
  const addRow = (label: string, value: string) => {
    if (!label && !value) return;
    if (!label || !value)
      problems.push(`Needs both a name and a value: ${short(label || value)}`);
    else if (label.length > SPECIFICATION_LIMITS.label)
      problems.push(`The name is too long: ${short(label)}`);
    else if (value.length > SPECIFICATION_LIMITS.value)
      problems.push(`The value is too long: ${short(value)}`);
    else sections.at(-1)!.rows.push({ label, value });
  };
  const addLine = (raw: string) => {
    const line = stripBullet(raw);
    if (!line) return;
    const cells = line.split("\t").map(clean);
    if (cells.length > 1) {
      if (!isHeaderRow(cells))
        addRow(cells[0]!, cells.slice(1).filter(Boolean).join(" / "));
      return;
    }
    const colon = line.search(/[:\uff1a]/);
    if (colon < 1) problems.push(`No "Name: value" here: ${short(line)}`);
    else addRow(clean(line.slice(0, colon)), clean(line.slice(colon + 1)));
  };

  if (/<\/?[a-z][^>]*>/i.test(text)) {
    const { body } = new DOMParser().parseFromString(text, "text/html");
    body.querySelectorAll("script, style").forEach((item) => item.remove());
    body.querySelectorAll("br").forEach((item) => item.replaceWith("; "));
    // Cells that reach down into later rows, by column.
    let reaching: { text: string; left: number }[] = [];
    const parts = body.querySelectorAll<HTMLElement>(
      "table, caption, h1, h2, h3, h4, h5, h6, tr, dt, li, p",
    );
    for (const part of parts) {
      const tag = part.tagName;
      if (tag === "TABLE") reaching = [];
      else if (tag === "TR") {
        const own = [...(part as HTMLTableRowElement).cells];
        const cells: string[] = [];
        const next: typeof reaching = [];
        for (let column = 0; own.length || reaching[column]; column++) {
          const above = reaching[column];
          if (above && above.left > 0) {
            cells.push(above.text);
            next[column] = { ...above, left: above.left - 1 };
            continue;
          }
          const cell = own.shift();
          if (!cell) {
            if (column >= reaching.length) break;
            continue;
          }
          const value = clean(cell.textContent);
          cells.push(value);
          next[column] = { text: value, left: cell.rowSpan - 1 };
        }
        reaching = next;
        if (cells.length === 1) startSection(cells[0]!);
        else if (!isHeaderRow(cells))
          addRow(cells[0] ?? "", cells.slice(1).filter(Boolean).join(" / "));
      } else if (part.closest("td, th")) continue;
      else if (tag === "DT")
        addRow(
          clean(part.textContent),
          clean(part.nextElementSibling?.textContent ?? ""),
        );
      else if (tag === "LI" || tag === "P") {
        if (!part.querySelector("li, p") && !part.closest("dd"))
          addLine(clean(part.textContent));
      } else startSection(clean(part.textContent));
    }
    if (parts.length === 0)
      (body.textContent ?? "").split("\n").forEach(addLine);
  } else text.split("\n").forEach(addLine);

  return { sections, problems };
}
