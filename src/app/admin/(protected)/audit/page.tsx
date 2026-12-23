import Link from "next/link";
import { z } from "zod";
import {
  actorName,
  describeEvent,
  getEmails,
  getItems,
} from "@/components/admin/audit-list";
import {
  activeFilters,
  contains,
  Filters,
  quietLabel,
  searchBox,
  textParam,
} from "@/components/admin/filters";
import { ListCard } from "@/components/admin/workspace";
import { SelectField, TextField } from "@/components/forms/fields";
import {
  formatDate,
  linkStyles,
  PageHeading,
  Pager,
  pageFrom,
  PAGE_SIZE,
  Table,
} from "@/components/ui/panels";
import { requireAdmin } from "@/lib/auth/admin";

export const metadata = { title: "Audit log" };

const kinds = [
  { value: "listing", label: "Listings" },
  { value: "organization", label: "Suppliers" },
  { value: "category", label: "Categories" },
  { value: "article", label: "Articles" },
  { value: "order", label: "Orders" },
  { value: "rfq", label: "Quote requests" },
  { value: "admin", label: "Admin accounts" },
];

const dateParam = (value: unknown) => {
  const date = z.iso.date().safeParse(value);
  return date.success ? date.data : undefined;
};

export default async function AdminAuditPage({
  searchParams,
}: PageProps<"/admin/audit">) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const page = pageFrom(params.page);
  const q = textParam(params.q);
  const kind = kinds.find(({ value }) => value === params.kind)?.value;
  const [from, to] = [dateParam(params.from), dateParam(params.to)];
  const filters = activeFilters({ q, kind, from, to });
  let query = supabase
    .from("admin_audit_events")
    .select("*", { count: "exact" })
    .order("id", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (kind) query = query.eq("entity_type", kind);
  if (from) query = query.gte("created_at", `${from}T00:00:00Z`);
  if (to) query = query.lte("created_at", `${to}T23:59:59.999999Z`);
  // Actions are stored with underscores: "owner_invited".
  if (q)
    query = query.or(
      `${contains(["action"], q.replace(/\s+/g, "_"))},${contains(["reason"], q)}`,
    );
  const { data, error, count } = await query;
  if (error) throw error;
  const [emails, items] = await Promise.all([
    getEmails(
      supabase,
      data.map(({ actor_id }) => actor_id),
    ),
    getItems(supabase, data),
  ]);

  return (
    <>
      <PageHeading title="Audit log" />
      <ListCard>
        <Filters path="/admin/audit" isActive={Object.keys(filters).length > 0}>
          <TextField
            name="q"
            label="Action or reason"
            placeholder="Action or reason"
            className={searchBox}
            type="search"
            defaultValue={q}
          />
          <SelectField
            className={quietLabel}
            name="kind"
            label="About"
            defaultValue={kind ?? ""}
          >
            <option value="">Everything</option>
            {kinds.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
          <TextField
            name="from"
            label="From (UTC)"
            type="date"
            defaultValue={from}
          />
          <TextField name="to" label="To (UTC)" type="date" defaultValue={to} />
        </Filters>
        <Table
          label="Audit log"
          columns={["When (UTC)", "Who", "Item", "Action", "Reason"]}
          isEmpty={data.length === 0}
          emptyText="Nothing recorded matches."
        >
          {data.map((event) => {
            const item = items.get(event.entity_id);
            return (
              <tr key={event.id}>
                <td className="whitespace-nowrap">
                  {formatDate(event.created_at)}
                </td>
                <td className="break-all">{actorName(event, emails)}</td>
                <td>
                  {item?.href ? (
                    <Link href={item.href} className={linkStyles}>
                      {item.name}
                    </Link>
                  ) : (
                    item?.name
                  )}
                </td>
                <td>{describeEvent(event)}</td>
                <td className="break-words">{event.reason}</td>
              </tr>
            );
          })}
        </Table>
        <Pager
          page={page}
          total={count ?? 0}
          path="/admin/audit"
          params={filters}
        />
      </ListCard>
    </>
  );
}
