"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";

type EditorTab = { value: string; label: string; count?: number };

const CurrentTab = createContext({ current: "", baseId: "" });

// Every panel stays on the page, so what was typed in one tab is kept while
// another is open, and one button saves them all.
export function EditorTabs({
  label,
  tabs,
  initial,
  isWide = false,
  children,
}: {
  label: string;
  tabs: EditorTab[];
  initial?: string;
  // Spreads the tabs over the full width.
  isWide?: boolean;
  children: React.ReactNode;
}) {
  const first = tabs[0]!.value;
  const [current, setCurrent] = useState(
    tabs.some(({ value }) => value === initial) ? initial! : first,
  );
  const baseId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  const open = (value: string) => {
    setCurrent(value);
    const url = new URL(window.location.href);
    if (value === first) url.searchParams.delete("tab");
    else url.searchParams.set("tab", value);
    window.history.replaceState(null, "", url);
  };

  // A browser cannot point at a wrong field in a hidden tab, so open that tab.
  useEffect(() => {
    const root = rootRef.current;
    let isHandled = false;
    const onInvalid = (event: Event) => {
      if (isHandled) return;
      isHandled = true;
      setTimeout(() => (isHandled = false));
      const panel = (event.target as Element).closest<HTMLElement>(
        "[data-tab]",
      );
      if (panel?.hidden) flushSync(() => setCurrent(panel.dataset.tab!));
    };
    root?.addEventListener("invalid", onInvalid, true);
    return () => root?.removeEventListener("invalid", onInvalid, true);
  }, []);

  return (
    <div ref={rootRef} className="grid min-w-0 gap-5">
      <div
        role="tablist"
        aria-label={label}
        className={`flex gap-x-6 overflow-x-auto border-b border-line ${isWide ? "text-lg md:*:flex-1 md:*:justify-center" : "lg:flex-wrap"}`}
        onKeyDown={(event) => {
          const index = tabs.findIndex(({ value }) => value === current);
          const target = {
            ArrowRight: (index + 1) % tabs.length,
            ArrowLeft: (index - 1 + tabs.length) % tabs.length,
            Home: 0,
            End: tabs.length - 1,
          }[event.key];
          if (target === undefined) return;
          event.preventDefault();
          open(tabs[target]!.value);
          event.currentTarget
            .querySelectorAll<HTMLElement>("[role=tab]")
            [target]?.focus();
        }}
      >
        {tabs.map(({ value, label: name, count }) => (
          <button
            key={value}
            type="button"
            role="tab"
            id={`${baseId}-tab-${value}`}
            aria-selected={value === current}
            aria-controls={`${baseId}-panel-${value}`}
            tabIndex={value === current ? 0 : -1}
            onClick={() => open(value)}
            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 border-b-2 border-transparent whitespace-nowrap text-ink-soft -outline-offset-3 hover:text-ink aria-selected:border-machine aria-selected:font-semibold aria-selected:text-ink"
          >
            {name}
            {count !== undefined && (
              <span className="rounded-full bg-shop px-2 text-sm font-normal text-ink-soft tabular-nums">
                {count}
              </span>
            )}
          </button>
        ))}
      </div>
      <CurrentTab value={{ current, baseId }}>{children}</CurrentTab>
    </div>
  );
}

export function TabPanel({
  value,
  children,
}: {
  value: string;
  children: React.ReactNode;
}) {
  const { current, baseId } = useContext(CurrentTab);
  return (
    <div
      role="tabpanel"
      id={`${baseId}-panel-${value}`}
      aria-labelledby={`${baseId}-tab-${value}`}
      data-tab={value}
      hidden={value !== current}
    >
      {children}
    </div>
  );
}

// Holds what several tabs share, such as the form and its save button.
export function TabGroup({
  values,
  children,
}: {
  values: readonly string[];
  children: React.ReactNode;
}) {
  const { current } = useContext(CurrentTab);
  return <div hidden={!values.includes(current)}>{children}</div>;
}
