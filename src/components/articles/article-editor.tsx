"use client";

import { useId, useRef, useState } from "react";
import { buttonStyles } from "@/components/ui/button-styles";
import {
  type ArticleBody,
  bodyToHtml,
  htmlToBody,
  isArticleLink,
} from "@/lib/utils/article-body";

const tools = [
  { label: "Text", command: "formatBlock", value: "p" },
  { label: "Heading", command: "formatBlock", value: "h2" },
  { label: "Small heading", command: "formatBlock", value: "h3" },
  { label: "Quote", command: "formatBlock", value: "blockquote" },
  { label: "Bold", command: "bold" },
  { label: "Italic", command: "italic" },
  { label: "Bulleted list", command: "insertUnorderedList" },
  { label: "Numbered list", command: "insertOrderedList" },
  { label: "Remove link", command: "unlink" },
];

const toolStyles =
  "min-h-10 cursor-pointer rounded-sm border border-line bg-white px-3 text-sm font-semibold hover:border-ink-soft";

// Writes in place, or as HTML. Both views fill the same hidden field while someone
// types, so saving works from either.
export function ArticleEditor({
  name,
  label,
  defaultValue,
}: {
  name: string;
  label: string;
  defaultValue: ArticleBody;
}) {
  const id = useId();
  const editorRef = useRef<HTMLDivElement>(null);
  const [body, setBody] = useState(defaultValue);
  // What the visual view starts from. It changes only when that view opens again,
  // so React never replaces what is being typed.
  const [start, setStart] = useState(() => bodyToHtml(defaultValue));
  const [html, setHtml] = useState<string>();
  const [linkProblem, setLinkProblem] = useState(false);

  const read = () => setBody(htmlToBody(editorRef.current!.innerHTML));
  const run = (command: string, value?: string) => {
    editorRef.current?.focus();
    // Old, but still the only editing commands every browser has, with undo.
    document.execCommand("defaultParagraphSeparator", false, "p");
    document.execCommand(command, false, value);
    read();
  };
  const addLink = () => {
    const href = window.prompt(
      "Link to a page: https://… or, on this site, /machines/…",
    );
    if (!href) return;
    const isValid = isArticleLink(href.trim());
    setLinkProblem(!isValid);
    if (isValid) run("createLink", href.trim());
  };

  return (
    <div>
      <input type="hidden" name={name} value={JSON.stringify(body)} />
      <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
        <p id={`${id}-label`} className="font-semibold">
          {label}
        </p>
        <button
          type="button"
          className={buttonStyles("outline")}
          onClick={() => {
            if (html === undefined) setHtml(bodyToHtml(body));
            else {
              setStart(bodyToHtml(body));
              setHtml(undefined);
            }
          }}
        >
          {html === undefined ? "Edit HTML" : "Back to the editor"}
        </button>
      </div>
      {html === undefined ? (
        <>
          <div
            role="group"
            aria-label="Format"
            className="flex flex-wrap gap-1.5 rounded-t-sm border border-b-0 border-ink-soft/60 bg-shop p-2"
            // Keeps the selected words selected.
            onMouseDown={(event) => event.preventDefault()}
          >
            {tools.map(({ label: tool, command, value }) => (
              <button
                key={tool}
                type="button"
                className={toolStyles}
                onClick={() => run(command, value)}
              >
                {tool}
              </button>
            ))}
            <button type="button" className={toolStyles} onClick={addLink}>
              Add link
            </button>
          </div>
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-labelledby={`${id}-label`}
            aria-describedby={`${id}-hint`}
            className="article-text min-h-96 rounded-b-sm border border-ink-soft/60 bg-white p-4 sm:p-6"
            onInput={read}
            onPaste={(event) => {
              event.preventDefault();
              const pasted = event.clipboardData.getData("text/html");
              const text = event.clipboardData.getData("text/plain");
              const blocks = pasted ? htmlToBody(pasted) : [];
              // One line goes into the sentence. Longer text keeps its form.
              if (!blocks.length || (blocks.length === 1 && !/\n/.test(text)))
                document.execCommand("insertText", false, text);
              else
                document.execCommand("insertHTML", false, bodyToHtml(blocks));
              read();
            }}
            dangerouslySetInnerHTML={{ __html: start || "<p><br></p>" }}
          />
        </>
      ) : (
        <textarea
          value={html}
          onChange={(event) => {
            setHtml(event.target.value);
            setBody(htmlToBody(event.target.value));
          }}
          aria-labelledby={`${id}-label`}
          aria-describedby={`${id}-hint`}
          rows={24}
          spellCheck={false}
          className="w-full rounded-sm border border-ink-soft/60 bg-white p-3 font-mono text-sm leading-relaxed"
        />
      )}
      {linkProblem && (
        <p role="alert" className="mt-2 text-red-900">
          The link was not added. It must start with https:// or, for a page on
          this site, with /.
        </p>
      )}
      <p id={`${id}-hint`} className="mt-1 text-sm text-ink-soft">
        Keeps headings, paragraphs, lists, tables, quotes, bold, italic and
        links. Colors, pictures and code are left out, also when you paste.
      </p>
    </div>
  );
}
