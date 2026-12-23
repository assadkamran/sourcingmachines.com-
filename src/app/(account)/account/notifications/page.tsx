import Link from "next/link";
import { ActionForm } from "@/components/forms/action-form";
import { MarkReadLink, SyncUnread } from "@/components/notifications/read";
import {
  formatDate,
  linkStyles,
  PageHeading,
  Pager,
  pageFrom,
  PAGE_SIZE,
} from "@/components/ui/panels";
import { markAllRead } from "@/features/notifications/actions";
import { listNotifications } from "@/features/notifications/queries";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage({
  searchParams,
}: PageProps<"/account/notifications">) {
  const { supabase } = await requireUser("/account/notifications");
  const page = pageFrom((await searchParams).page);
  const { items, total, unread } = await listNotifications(supabase, page);

  return (
    <>
      <SyncUnread unread={unread} />
      <PageHeading title="Notifications">
        {unread > 0 && (
          <ActionForm
            action={markAllRead}
            submitLabel="Mark all as read"
            variant="outline"
          />
        )}
      </PageHeading>
      <div className="max-w-3xl">
        {items.length === 0 ? (
          <div className="rounded-plate border border-line bg-white p-5 sm:p-6">
            <p>
              {total > 0
                ? "Nothing on this page."
                : "No notifications yet. Replies to quote requests, review decisions and new products of suppliers you follow appear here."}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line rounded-plate border border-line bg-white">
            {items.map((item) => (
              <li key={item.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1">
                  <p
                    className={`min-w-0 break-words ${item.isUnread ? "font-bold" : ""}`}
                  >
                    {item.title}
                    {item.isUnread && (
                      <span className="ml-2 inline-block rounded-full bg-signal px-2 text-sm font-semibold text-ink">
                        New
                      </span>
                    )}
                  </p>
                  <time dateTime={item.createdAt} className="text-ink-soft">
                    {formatDate(item.createdAt)} UTC
                  </time>
                </div>
                <p className="mt-1 break-words">
                  {!item.href ? (
                    <span className="text-ink-soft">
                      This is not available to you now.
                    </span>
                  ) : item.isPublicPage ? (
                    <MarkReadLink
                      {...item.record}
                      href={item.href}
                      className={linkStyles}
                    >
                      {item.detail}
                    </MarkReadLink>
                  ) : (
                    <Link href={item.href} className={linkStyles}>
                      {item.detail}
                    </Link>
                  )}
                </p>
              </li>
            ))}
          </ul>
        )}
        {(total > PAGE_SIZE || page > 1) && (
          <Pager page={page} total={total} path="/account/notifications" />
        )}
      </div>
    </>
  );
}
