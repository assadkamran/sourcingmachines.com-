import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import { ActionForm } from "@/components/forms/action-form";
import { SelectField, TextField } from "@/components/forms/fields";
import { CompanyFacts } from "@/components/suppliers/company-facts";
import {
  type CompanyFile,
  type CompanyLink,
  FilePreview,
  ItemStatus,
} from "@/components/suppliers/company-items";
import { formatDate, linkStyles, Panel } from "@/components/ui/panels";
import { reviewItem } from "@/features/admin/actions";
import { signedFiles } from "@/lib/stored-files";
import { fileKinds, isFileKind, platformLabel } from "@/lib/validation/company";
import type { Database } from "@/types/database";

type Tables = Database["public"]["Tables"];

export async function Application({
  supabase,
  supplier,
  details,
  files,
  links,
}: {
  supabase: SupabaseClient<Database>;
  supplier: Tables["organizations"]["Row"];
  details: Tables["organization_details"]["Row"] | null;
  files: CompanyFile[];
  links: CompanyLink[];
}) {
  const [urls, same] = await Promise.all([
    signedFiles(
      supabase,
      files.map(({ path }) => path),
    ),
    details?.registration_key
      ? supabase
          .from("organization_details")
          .select("organizations!inner(id, name, country_code)")
          .eq("registration_key", details.registration_key)
          .eq("organizations.country_code", supplier.country_code)
          .neq("organization_id", supplier.id)
      : { data: [], error: null },
  ]);
  if (same.error) throw same.error;

  return (
    <>
      <Panel
        title="Application"
        intro={
          details?.submitted_at
            ? `Last submitted ${formatDate(details.submitted_at)} UTC.`
            : details
              ? "Not submitted."
              : "An administrator added this company, so there is no application."
        }
      >
        {same.data!.length > 0 && (
          <div className="mb-4 border-l-4 border-signal bg-drawing px-4 py-3">
            <p className="font-semibold">
              Other companies use the same registration number:
            </p>
            <ul>
              {same.data!.map(({ organizations: { id, name } }) => (
                <li key={id}>
                  <Link href={`/admin/suppliers/${id}`} className={linkStyles}>
                    {name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        {details && <CompanyFacts company={supplier} details={details} />}
      </Panel>
      <Panel
        title="Files"
        intro="Private unless the supplier asks to show a file and you approve it. Licenses and supporting documents are never public. Files are not scanned for viruses, so open PDFs with care."
      >
        {files.length === 0 ? (
          <p>No files.</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {files.map((file) => (
              <li
                key={file.id}
                className="grid gap-4 py-4 sm:grid-cols-[8rem_1fr]"
              >
                <FilePreview file={file} url={urls.get(file.path)} />
                <div className="min-w-0">
                  <p className="font-semibold break-words">{file.title}</p>
                  <p className="mb-2 text-ink-soft">
                    {isFileKind(file.kind) && fileKinds[file.kind]}
                  </p>
                  <Review type="file" item={file} name={file.title} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Links">
        {links.length === 0 ? (
          <p>No links.</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {links.map((link) => (
              <li key={link.id} className="py-4">
                <p className="mb-2 break-all">
                  {platformLabel(link.platform)}:{" "}
                  <a
                    href={link.url}
                    target="_blank"
                    rel="nofollow noopener noreferrer"
                    className={linkStyles}
                  >
                    {link.url}
                  </a>
                </p>
                <Review type="link" item={link} name={link.url} />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}

function Review({
  type,
  item,
  name,
}: {
  type: "file" | "link";
  item: Pick<
    CompanyFile,
    "id" | "wants_public" | "review_status" | "review_note"
  >;
  name: string;
}) {
  if (!item.wants_public) return <p>Private</p>;
  return (
    <>
      <p>
        <ItemStatus value={item.review_status} />
        <span className="ml-2">Asked to be public</span>
      </p>
      {item.review_note && (
        <p className="mt-1 break-words">Reason: {item.review_note}</p>
      )}
      <details className="mt-2" open={item.review_status === "pending"}>
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">
          {item.review_status === "pending" ? "Decide" : "Change the decision"}
          <span className="sr-only"> on {name}</span>
        </summary>
        <ActionForm
          action={reviewItem.bind(null, type, item.id)}
          submitLabel="Save decision"
          variant="outline"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField name="choice" label="Decision" required>
              <option value="">Choose</option>
              <option value="approve">Show publicly</option>
              <option value="refuse">Keep private</option>
            </SelectField>
            <TextField
              name="reason"
              label="Reason"
              maxLength={2000}
              hint="Needed to refuse. The supplier sees it"
            />
          </div>
        </ActionForm>
      </details>
    </>
  );
}
