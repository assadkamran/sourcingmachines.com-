import Image from "next/image";
import { ActionForm } from "@/components/forms/action-form";
import { CheckField, SelectField, TextField } from "@/components/forms/fields";
import { linkStyles, Panel, Status } from "@/components/ui/panels";
import {
  addCompanyFile,
  addCompanyLink,
  removeCompanyFile,
  removeCompanyLink,
  setFilePublic,
  setLinkPublic,
} from "@/features/suppliers/company-actions";
import {
  type FileKind,
  fileKinds,
  isFileKind,
  platformLabel,
  platforms,
  privateKinds,
  publicKinds,
} from "@/lib/validation/company";
import type { Database } from "@/types/database";

export type CompanyFile =
  Database["public"]["Tables"]["organization_files"]["Row"];
export type CompanyLink =
  Database["public"]["Tables"]["organization_links"]["Row"];

type FilesProps = {
  companyId: string;
  files: CompanyFile[];
  urls: Map<string, string>;
  canEdit: boolean;
};

export function CompanyFiles({
  isLicenseRequired,
  ...props
}: FilesProps & { isLicenseRequired: boolean }) {
  return (
    <>
      <FilePanel
        {...props}
        title="Photos, certificates and awards"
        intro="Optional. These stay private unless you ask to show them and an administrator approves them."
        kinds={publicKinds}
      />
      <FilePanel
        {...props}
        title="Business license and supporting documents"
        intro={`${isLicenseRequired ? "A business license is required for your application." : "Optional."} Only you, other owners of this company and administrators can open these. They are never shown publicly.`}
        kinds={privateKinds}
      />
    </>
  );
}

function FilePanel({
  companyId,
  files,
  urls,
  canEdit,
  title,
  intro,
  kinds,
}: FilesProps & { title: string; intro: string; kinds: FileKind[] }) {
  const shown = files.filter(
    ({ kind }) => isFileKind(kind) && kinds.includes(kind),
  );
  const mayBePublic = kinds === publicKinds;
  return (
    <Panel title={title} intro={intro}>
      {shown.length === 0 ? (
        <p>No files yet.</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {shown.map((file) => (
            <li
              key={file.id}
              className="grid gap-4 py-4 sm:grid-cols-[8rem_1fr]"
            >
              <FilePreview file={file} url={urls.get(file.path)} />
              <div className="min-w-0">
                <p className="font-semibold break-words">{file.title}</p>
                <p className="text-ink-soft">
                  {isFileKind(file.kind) && fileKinds[file.kind]}
                </p>
                <Display item={file} mayBePublic={mayBePublic} />
                {canEdit && (
                  <div className="mt-3 flex flex-wrap gap-3">
                    {mayBePublic && (
                      <ActionForm
                        action={setFilePublic.bind(
                          null,
                          companyId,
                          file.id,
                          !file.wants_public,
                        )}
                        submitLabel={
                          file.wants_public ? "Keep private" : "Ask to show"
                        }
                        variant="outline"
                      />
                    )}
                    <ActionForm
                      action={removeCompanyFile.bind(null, companyId, file.id)}
                      submitLabel="Delete"
                      variant="outline"
                      confirmMessage="Delete this file?"
                    />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <div className="mt-6">
          <h3 className="mb-3 text-lg font-bold">Add a file</h3>
          <ActionForm
            action={addCompanyFile.bind(null, companyId)}
            submitLabel="Upload file"
            pendingLabel="Uploading"
            variant="outline"
            resetOnSuccess
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField name="kind" label="What is it?" required>
                {kinds.map((kind) => (
                  <option key={kind} value={kind}>
                    {fileKinds[kind]}
                  </option>
                ))}
              </SelectField>
              <TextField
                name="title"
                label="Description"
                required
                maxLength={200}
                hint={
                  mayBePublic
                    ? "What it shows. Buyers may see this text"
                    : undefined
                }
              />
            </div>
            <TextField
              name="file"
              label="File"
              type="file"
              required
              accept="image/jpeg,image/png,image/webp,application/pdf"
              hint={
                mayBePublic
                  ? "JPEG, PNG or WebP, or PDF for certificates and awards. Up to 10 MB"
                  : "PDF, JPEG, PNG or WebP. Up to 10 MB"
              }
            />
            {mayBePublic && (
              <CheckField
                name="wants_public"
                label="Show this on our public page after approval"
              />
            )}
          </ActionForm>
        </div>
      )}
    </Panel>
  );
}

export function FilePreview({
  file,
  url,
}: {
  file: Pick<CompanyFile, "path" | "title">;
  url?: string;
}) {
  if (!url) return <p className="text-ink-soft">File missing</p>;
  if (file.path.endsWith(".pdf"))
    return (
      <p>
        <a href={url} className={linkStyles}>
          Download PDF<span className="sr-only">: {file.title}</span>
        </a>
      </p>
    );
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener"
      className="relative block aspect-[4/3] w-32 bg-drawing"
    >
      <Image
        src={url}
        alt={`Open ${file.title}`}
        fill
        unoptimized
        className="object-contain"
      />
    </a>
  );
}

// Who can see an item now, in words.
function Display({
  item,
  mayBePublic = true,
}: {
  item: Pick<CompanyFile, "wants_public" | "review_status" | "review_note">;
  mayBePublic?: boolean;
}) {
  if (!mayBePublic || !item.wants_public)
    return <p className="mt-1">Private</p>;
  const text =
    item.review_status === "approved"
      ? "Approved for your public page"
      : item.review_status === "rejected"
        ? "Not approved for your public page"
        : "Waiting for an administrator before it is public";
  return (
    <>
      <p className="mt-1">{text}</p>
      {item.review_status === "rejected" && item.review_note && (
        <p className="break-words">Reason: {item.review_note}</p>
      )}
    </>
  );
}

export function CompanyLinks({
  companyId,
  links,
  canEdit,
}: {
  companyId: string;
  links: CompanyLink[];
  canEdit: boolean;
}) {
  return (
    <Panel
      title="Website and social media"
      intro="Optional. A link is public only if you ask to show it and an administrator approves it."
    >
      {links.length === 0 ? (
        <p>No links yet.</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {links.map((link) => (
            <li key={link.id} className="py-4">
              <p className="break-all">
                <strong className="font-semibold">
                  {platformLabel(link.platform)}
                </strong>{" "}
                {link.url}
              </p>
              <Display item={link} />
              {canEdit && (
                <div className="mt-3 flex flex-wrap gap-3">
                  <ActionForm
                    action={setLinkPublic.bind(
                      null,
                      companyId,
                      link.id,
                      !link.wants_public,
                    )}
                    submitLabel={
                      link.wants_public ? "Keep private" : "Ask to show"
                    }
                    variant="outline"
                  />
                  <ActionForm
                    action={removeCompanyLink.bind(null, companyId, link.id)}
                    submitLabel="Delete"
                    variant="outline"
                    confirmMessage="Delete this link?"
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <div className="mt-6">
          <h3 className="mb-3 text-lg font-bold">Add a link</h3>
          <ActionForm
            action={addCompanyLink.bind(null, companyId)}
            submitLabel="Add link"
            variant="outline"
            resetOnSuccess
          >
            <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
              <SelectField name="platform" label="Site" required>
                {Object.entries(platforms).map(([value, { label }]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </SelectField>
              <TextField
                name="url"
                label="Link"
                type="url"
                required
                maxLength={300}
                placeholder="https://"
              />
            </div>
            <CheckField
              name="wants_public"
              label="Show this on our public page after approval"
            />
          </ActionForm>
        </div>
      )}
    </Panel>
  );
}

export const ItemStatus = ({ value }: { value: string }) => (
  <Status value={value === "pending" ? "to review" : value} />
);
