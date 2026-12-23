"use client";

import { useId, useState } from "react";
import { buttonStyles } from "@/components/ui/button-styles";
import {
  groupSpecifications,
  parseSpecifications,
  rowsToHtml,
  SPECIFICATION_LIMITS,
  type Specification,
  type SpecificationRow,
} from "@/lib/utils/specifications";

type Row = SpecificationRow & { id: string };
type Section = { id: string; name: string; rows: Row[] };
// The HTML view of one section. Nothing changes until it is applied.
type Draft = { original: string; text: string; problems: string[] };

const input =
  "h-11 w-full min-w-0 rounded-sm border border-ink-soft/60 bg-white px-3 text-base text-ink";
const iconButton =
  "inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-sm border border-line bg-white hover:border-ink-soft disabled:cursor-default disabled:opacity-40 disabled:hover:border-line";

const newId = () => crypto.randomUUID();
const withIds = (rows: SpecificationRow[]): Row[] =>
  rows.map((row) => ({ ...row, id: newId() }));

function swap<Item>(items: Item[], from: number, to: number): Item[] {
  const result = [...items];
  [result[from], result[to]] = [result[to]!, result[from]!];
  return result;
}

export function SpecificationEditor({
  name,
  defaultValue,
}: {
  name: string;
  defaultValue: Specification[];
}) {
  const [sections, setSections] = useState<Section[]>(() => {
    const saved = groupSpecifications(defaultValue);
    return (saved.length ? saved : [{ name: "", rows: [] }]).map(
      (section, index) => ({
        id: `s${index}`,
        name: section.name,
        rows: section.rows.map((row, place) => ({
          ...row,
          id: `s${index}r${place}`,
        })),
      }),
    );
  });
  const [drafts, setDrafts] = useState<Record<string, Draft | undefined>>({});
  const [added, setAdded] = useState<string>();

  const change = (id: string, values: Partial<Section>) =>
    setSections((all) =>
      all.map((section) =>
        section.id === id ? { ...section, ...values } : section,
      ),
    );
  const setDraft = (id: string, draft?: Draft) =>
    setDrafts((all) => ({ ...all, [id]: draft }));

  const openHtml = ({ id, rows }: Section) => {
    const text = rowsToHtml(rows.filter(({ label, value }) => label || value));
    setDraft(id, { original: text, text, problems: [] });
  };
  const apply = (section: Section, draft: Draft) => {
    const { sections: found, problems } = parseSpecifications(draft.text);
    if (problems.length) return setDraft(section.id, { ...draft, problems });
    const [first = { name: "", rows: [] }, ...others] = found.filter(
      ({ rows }) => rows.length,
    );
    setSections((all) =>
      all.flatMap((item) =>
        item.id === section.id
          ? [
              {
                ...item,
                name: first.name || item.name,
                rows: withIds(first.rows),
              },
              ...others.map((other) => ({
                id: newId(),
                name: other.name,
                rows: withIds(other.rows),
              })),
            ]
          : [item],
      ),
    );
    setDraft(section.id);
  };

  const value: Specification[] = sections.flatMap(({ name: section, rows }) =>
    rows
      .filter(({ label, value }) => label.trim() || value.trim())
      .map(({ label, value }) => ({ section, label, value })),
  );

  return (
    <div className="grid gap-6">
      <input type="hidden" name={name} value={JSON.stringify(value)} />
      <p className="max-w-[65ch] text-ink-soft">
        Group the values into sections, such as Optics or Power. To paste a
        whole table from a website or a spreadsheet, use Edit HTML.
      </p>
      {sections.map((section, index) => {
        const draft = drafts[section.id];
        const title = section.name || `section ${index + 1}`;
        return (
          <div
            key={section.id}
            role="group"
            aria-label={`Specifications, ${title}`}
            className="rounded-plate border border-line"
          >
            <div className="flex flex-wrap items-center gap-2 border-b border-line bg-drawing p-3">
              <input
                aria-label={`Name of section ${index + 1}`}
                placeholder="Section name (optional)"
                maxLength={SPECIFICATION_LIMITS.section}
                value={section.name}
                onChange={(event) =>
                  change(section.id, { name: event.target.value })
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.preventDefault();
                }}
                className={`${input} flex-[1_1_12rem] font-semibold`}
              />
              <span className="flex gap-1">
                <button
                  type="button"
                  aria-label={`Move ${title} up`}
                  disabled={index === 0}
                  onClick={() =>
                    setSections((all) => swap(all, index, index - 1))
                  }
                  className={iconButton}
                >
                  <Icon name="up" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${title} down`}
                  disabled={index === sections.length - 1}
                  onClick={() =>
                    setSections((all) => swap(all, index, index + 1))
                  }
                  className={iconButton}
                >
                  <Icon name="down" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    draft ? setDraft(section.id) : openHtml(section)
                  }
                  className={`${iconButton} w-auto px-3 font-semibold`}
                >
                  {draft ? "Visual" : "Edit HTML"}
                  <span className="sr-only"> for {title}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${title}`}
                  onClick={() => {
                    if (
                      section.rows.length &&
                      !window.confirm(
                        `Delete ${title} and its ${section.rows.length} rows?`,
                      )
                    )
                      return;
                    setSections((all) =>
                      all.filter(({ id }) => id !== section.id),
                    );
                  }}
                  className={iconButton}
                >
                  <Icon name="remove" />
                </button>
              </span>
            </div>
            {draft ? (
              <HtmlView
                title={title}
                draft={draft}
                onChange={(text) =>
                  setDraft(section.id, { ...draft, text, problems: [] })
                }
                onApply={() => apply(section, draft)}
                onCancel={() => setDraft(section.id)}
              />
            ) : (
              <Rows
                rows={section.rows}
                added={added}
                onChange={(rows) => change(section.id, { rows })}
                onAdd={() => {
                  const row = { id: newId(), label: "", value: "" };
                  setAdded(row.id);
                  change(section.id, { rows: [...section.rows, row] });
                }}
              />
            )}
          </div>
        );
      })}
      <div>
        <button
          type="button"
          onClick={() =>
            setSections((all) => [...all, { id: newId(), name: "", rows: [] }])
          }
          className={buttonStyles("outline", "cursor-pointer")}
        >
          Add section
        </button>
      </div>
    </div>
  );
}

function Rows({
  rows,
  added,
  onChange,
  onAdd,
}: {
  rows: Row[];
  added?: string;
  onChange: (rows: Row[]) => void;
  onAdd: () => void;
}) {
  const edit = (id: string, values: Partial<Row>) =>
    onChange(rows.map((row) => (row.id === id ? { ...row, ...values } : row)));
  // Enter would send the whole form.
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    onAdd();
  };
  return (
    <div className="p-3">
      {rows.length > 0 && (
        <div
          aria-hidden="true"
          className="mb-2 hidden gap-2 text-sm font-semibold text-ink-soft sm:grid sm:grid-cols-[2fr_3fr_8.75rem]"
        >
          <span>Specification</span>
          <span>Value</span>
        </div>
      )}
      <ul className="grid gap-4 sm:gap-2">
        {rows.map((row, index) => {
          const title = row.label || `row ${index + 1}`;
          return (
            <li
              key={row.id}
              className="grid gap-2 sm:grid-cols-[2fr_3fr_8.75rem]"
            >
              <input
                aria-label={`Specification ${index + 1}`}
                placeholder="Name"
                autoFocus={row.id === added}
                required={Boolean(row.value.trim())}
                maxLength={SPECIFICATION_LIMITS.label}
                value={row.label}
                onChange={(event) =>
                  edit(row.id, { label: event.target.value })
                }
                onKeyDown={onKeyDown}
                className={input}
              />
              <input
                aria-label={`Value ${index + 1}`}
                placeholder="Value"
                required={Boolean(row.label.trim())}
                maxLength={SPECIFICATION_LIMITS.value}
                value={row.value}
                onChange={(event) =>
                  edit(row.id, { value: event.target.value })
                }
                onKeyDown={onKeyDown}
                className={input}
              />
              <span className="flex gap-1">
                <button
                  type="button"
                  aria-label={`Move ${title} up`}
                  disabled={index === 0}
                  onClick={() => onChange(swap(rows, index, index - 1))}
                  className={iconButton}
                >
                  <Icon name="up" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${title} down`}
                  disabled={index === rows.length - 1}
                  onClick={() => onChange(swap(rows, index, index + 1))}
                  className={iconButton}
                >
                  <Icon name="down" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${title}`}
                  onClick={() =>
                    onChange(rows.filter(({ id }) => id !== row.id))
                  }
                  className={iconButton}
                >
                  <Icon name="remove" />
                </button>
              </span>
            </li>
          );
        })}
      </ul>
      {rows.length === 0 && <p className="text-ink-soft">No rows yet.</p>}
      <button
        type="button"
        onClick={onAdd}
        className="mt-2 inline-flex min-h-11 cursor-pointer items-center font-semibold underline decoration-line underline-offset-2 hover:decoration-ink"
      >
        Add row
      </button>
    </div>
  );
}

function HtmlView({
  title,
  draft,
  onChange,
  onApply,
  onCancel,
}: {
  title: string;
  draft: Draft;
  onChange: (text: string) => void;
  onApply: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-3 p-3">
      <textarea
        // Stops the form from being saved without these changes.
        ref={(element) =>
          element?.setCustomValidity(
            draft.text === draft.original
              ? ""
              : "Choose Apply to this section or Cancel first",
          )
        }
        aria-label={`HTML of ${title}`}
        aria-describedby={`${id}-hint`}
        rows={16}
        spellCheck={false}
        value={draft.text}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-sm border border-ink-soft/60 bg-white px-3 py-2 font-mono text-sm leading-relaxed"
      />
      {draft.problems.length > 0 && (
        <div
          role="alert"
          className="rounded-sm border-l-4 border-red-700 bg-red-50 px-4 py-3 text-red-900"
        >
          <p className="font-semibold">
            Nothing was changed yet. Correct or remove these lines. Whole
            sentences belong in the Features tab.
          </p>
          <ul className="mt-1 grid list-disc gap-1 pl-5 break-words">
            {draft.problems.map((problem, index) => (
              <li key={index}>{problem}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onApply}
          className={buttonStyles("machine", "cursor-pointer")}
        >
          Apply to this section
        </button>
        <button
          type="button"
          onClick={onCancel}
          className={buttonStyles("outline", "cursor-pointer")}
        >
          Cancel
        </button>
        <p id={`${id}-hint`} className="flex-[1_1_16rem] text-sm text-ink-soft">
          Replaces the rows of this section. Headings inside the table start new
          sections. Values are kept as plain text.
        </p>
      </div>
    </div>
  );
}

const shapes = {
  up: "M8 13V3M4 7l4-4 4 4",
  down: "M8 3v10M4 9l4 4 4-4",
  remove: "M4 4l8 8M12 4l-8 8",
};

function Icon({ name }: { name: keyof typeof shapes }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="size-4 fill-none stroke-current stroke-[1.5]"
    >
      <path d={shapes[name]} />
    </svg>
  );
}
