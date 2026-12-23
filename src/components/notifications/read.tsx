"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const CHANGED = "notifications-changed";

type RecordRef = { record: string; side: "buyer" | "supplier" };

async function markRead(target: RecordRef): Promise<boolean> {
  try {
    const response = await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(target),
      keepalive: true,
    });
    if (!response.ok || (await response.json()).changed === 0) return false;
    window.dispatchEvent(new Event(CHANGED));
    return true;
  } catch {
    // It stays unread. That is no reason to disturb the page.
    return false;
  }
}

// On the page of a record: opening it reads what is about it.
export function MarkRead({ record, side }: RecordRef) {
  const router = useRouter();
  useEffect(() => {
    let isOpen = true;
    void markRead({ record, side }).then((changed) => {
      // The list may be kept in the browser with the old state.
      if (changed && isOpen) router.refresh();
    });
    return () => {
      isOpen = false;
    };
  }, [record, side, router]);
  return null;
}

// For public pages, which do not know who is looking.
export function MarkReadLink({
  record,
  side,
  ...link
}: RecordRef & React.ComponentProps<typeof Link>) {
  return <Link {...link} onClick={() => void markRead({ record, side })} />;
}

// On the list: the number in the menu follows when the list shows another one.
export function SyncUnread({ unread }: { unread: number }) {
  useEffect(() => {
    window.dispatchEvent(new Event(CHANGED));
  }, [unread]);
  return null;
}

// The number of unread notifications, asked again on each page and on return to the tab.
export function UnreadCount() {
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let isOpen = true;
    const load = async () => {
      try {
        const response = await fetch("/api/notifications");
        if (!response.ok) return;
        const data: { unread: number } = await response.json();
        if (isOpen) setUnread(data.unread);
      } catch {
        // Keep the last number.
      }
    };
    void load();
    window.addEventListener(CHANGED, load);
    window.addEventListener("focus", load);
    return () => {
      isOpen = false;
      window.removeEventListener(CHANGED, load);
      window.removeEventListener("focus", load);
    };
  }, [pathname]);
  if (unread === 0) return null;
  return (
    <span className="ml-2 rounded-full bg-machine px-2 text-sm leading-6 font-semibold text-white">
      {unread > 99 ? "99+" : unread}
      <span className="sr-only"> unread</span>
    </span>
  );
}
