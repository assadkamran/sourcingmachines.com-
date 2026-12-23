"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const KEY = "visit";

// A visit is a random number that this tab forgets when it closes. There is no cookie,
// and nothing is sent for people whose browser asks not to be tracked.
function send(event: Record<string, unknown>) {
  const { doNotTrack, globalPrivacyControl } = navigator as Navigator & {
    globalPrivacyControl?: boolean;
  };
  if (doNotTrack === "1" || globalPrivacyControl) return;
  try {
    let visit = sessionStorage.getItem(KEY);
    if (!visit) {
      visit = crypto.randomUUID();
      sessionStorage.setItem(KEY, visit);
    }
    void fetch("/api/visit", {
      method: "POST",
      keepalive: true,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...event, visit }),
    }).catch(() => {});
  } catch {
    // Storage is blocked, so this visit is not counted.
  }
}

function cameFrom(): string | undefined {
  try {
    const { host, hostname } = new URL(document.referrer);
    return host === location.host ? undefined : hostname;
  } catch {
    return undefined;
  }
}

export function RecordPageView() {
  const pathname = usePathname();
  useEffect(() => {
    const width = window.innerWidth;
    send({
      kind: "page",
      path: pathname,
      from: cameFrom(),
      device: width < 640 ? "phone" : width < 1024 ? "tablet" : "computer",
    });
  }, [pathname]);
  return null;
}

// The machines on a results page and, on the first page of a search, the search itself.
export function RecordResults({
  shown,
  search,
  total,
}: {
  shown: string[];
  search: string;
  total: number;
}) {
  const slugs = shown.join(",");
  useEffect(() => {
    if (slugs || search)
      send({
        kind: "results",
        shown: slugs ? slugs.split(",") : [],
        search,
        total,
      });
  }, [slugs, search, total]);
  return null;
}
