import Link from "next/link";
import {
  activeFilters,
  Filters,
  searchBox,
  textParam,
} from "@/components/admin/filters";
import { ListCard } from "@/components/admin/workspace";
import { TextField } from "@/components/forms/fields";
import {
  formatDay,
  linkStyles,
  PageHeading,
  Pager,
  pageFrom,
  Table,
} from "@/components/ui/panels";
import { requireAdmin } from "@/lib/auth/admin";
import { countryName } from "@/lib/utils/format-listing";

export const metadata = { title: "Accounts" };

type Company = { id: string; name: string; role: string };

export default async function AdminAccountsPage({
  searchParams,
}: PageProps<"/admin/accounts">) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const q = textParam(params.q);
  const page = pageFrom(params.page);
  const { data, error } = await supabase.rpc("admin_find_people", {
    search: q,
    page,
  });
  if (error) throw error;

  return (
    <>
      <PageHeading title="Accounts" />
      <p className="mb-5 max-w-[70ch] text-ink-soft">
        Everyone who can sign in. To change who belongs to a company, open the
        company. Administrators are added on the server only.
      </p>
      <ListCard>
        <Filters path="/admin/accounts" isActive={Boolean(q)}>
          <TextField
            name="q"
            label="Email, name or company"
            type="search"
            placeholder="Email, name or company"
            className={searchBox}
            defaultValue={q}
          />
        </Filters>
        <Table
          label="Accounts"
          columns={["Person", "Supplier companies", "Joined", "Last sign-in"]}
          isEmpty={data.length === 0}
          emptyText="No accounts match."
        >
          {data.map((person) => (
            <tr key={person.user_id}>
              <td className="break-words">
                <p className="font-semibold break-all">{person.email}</p>
                <p className="text-ink-soft">
                  {[
                    person.full_name,
                    person.company_name,
                    person.country_code && countryName(person.country_code),
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                {person.is_administrator && <p>Administrator</p>}
                {!person.is_confirmed && <p>Email not confirmed</p>}
              </td>
              <td>
                {(person.companies as Company[]).map(({ id, name, role }) => (
                  <p key={id}>
                    <Link
                      href={`/admin/suppliers/${id}`}
                      className={linkStyles}
                    >
                      {name}
                    </Link>
                    , {role}
                  </p>
                ))}
              </td>
              <td className="whitespace-nowrap">
                {formatDay(person.joined_at)}
              </td>
              <td>
                {person.last_sign_in_at
                  ? formatDay(person.last_sign_in_at)
                  : "Never"}
              </td>
            </tr>
          ))}
        </Table>
        <Pager
          page={page}
          total={data[0]?.total ?? 0}
          path="/admin/accounts"
          params={activeFilters({ q })}
        />
      </ListCard>
    </>
  );
}
