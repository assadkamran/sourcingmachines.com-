"use client";

import { useState } from "react";

type Day = { day: string; visits: number; pages: number };

const dayName = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const format = (day: string) => dayName.format(new Date(`${day}T00:00Z`));

// A round number at or above the highest day, that halves evenly.
function ceiling(value: number) {
  const step = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  return [2, 4, 6, 8, 10, 20].map((n) => n * step).find((n) => n >= value)!;
}

export function DailyChart({ days }: { days: Day[] }) {
  const [active, setActive] = useState<number>();
  const top = ceiling(Math.max(...days.map(({ visits }) => visits)));
  const day = active === undefined ? undefined : days[active];
  const labels = [0, Math.floor((days.length - 1) / 2), days.length - 1];

  return (
    <figure>
      <p aria-hidden="true" className="mb-3 min-h-6 text-ink-soft">
        {day ? (
          <>
            <strong className="text-ink">{format(day.day)}</strong>:{" "}
            {day.visits} {day.visits === 1 ? "visit" : "visits"}, {day.pages}{" "}
            {day.pages === 1 ? "page" : "pages"} opened
          </>
        ) : (
          "Point at a day to see its figures"
        )}
      </p>
      <div aria-hidden="true" className="flex gap-3">
        <div className="flex h-44 flex-col justify-between text-right text-sm leading-none text-ink-soft tabular-nums">
          {[top, top / 2, 0].map((value) => (
            <span key={value}>{value}</span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div
            className="relative flex h-44 border-b border-ink-soft/60 bg-[linear-gradient(var(--color-line)_1px,transparent_1px)] bg-[length:100%_50%]"
            onPointerLeave={() => setActive(undefined)}
          >
            {days.map(({ day: date, visits }, index) => (
              <div
                key={date}
                onPointerEnter={() => setActive(index)}
                onPointerDown={() => setActive(index)}
                className="flex h-full min-w-0 flex-1 items-end justify-center px-px hover:bg-shop"
              >
                <div
                  className={`w-full max-w-6 rounded-t-[4px] ${index === active ? "bg-machine-deep" : "bg-machine-line"}`}
                  style={{ height: `${(visits / top) * 100}%` }}
                />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-sm text-ink-soft">
            {[...new Set(labels)].map((index) => (
              <span key={index}>{format(days[index].day)}</span>
            ))}
          </div>
        </div>
      </div>
      <details className="mt-4">
        <summary className="min-h-6 w-fit cursor-pointer font-semibold">
          Show the figures as a table
        </summary>
        <div
          role="region"
          aria-label="Visits per day"
          tabIndex={0}
          className="mt-2 max-h-72 overflow-auto"
        >
          <table className="w-full max-w-md text-left tabular-nums [&_td]:py-1 [&_th]:py-1">
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col">Visits</th>
                <th scope="col">Pages opened</th>
              </tr>
            </thead>
            <tbody>
              {days.map(({ day: date, visits, pages }) => (
                <tr key={date} className="border-t border-line">
                  <td>{format(date)}</td>
                  <td>{visits}</td>
                  <td>{pages}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
