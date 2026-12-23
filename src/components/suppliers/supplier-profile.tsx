import { ListingPicture } from "@/components/listings/listing-picture";
import { linkStyles } from "@/components/ui/panels";
import type { Supplier, SupplierExtras } from "@/features/organizations/types";
import { formatLocation } from "@/lib/utils/format-listing";
import { fileKinds, isFileKind, platformLabel } from "@/lib/validation/company";

const joined = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeZone: "UTC",
});

// The public page of a company. The owner's preview shows the same parts.
export function SupplierProfile({
  supplier,
  extras: { photos, credentials, links, contact, categories },
  breadcrumbs,
  actions,
  children,
}: {
  supplier: Omit<Supplier, "id" | "slug" | "seoTitle" | "seoDescription">;
  extras: SupplierExtras;
  breadcrumbs?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const hasContact = Boolean(contact?.email || contact?.phone);
  return (
    <>
      <div data-surface="machine" className="bg-machine text-white">
        <div className="page-width py-10 lg:py-12">
          {breadcrumbs}
          {supplier.isDemo && (
            <p className="mt-3 text-sm font-semibold text-signal">
              Demo supplier
            </p>
          )}
          <h1 className="mt-2 text-3xl leading-tight font-bold tracking-tight text-balance break-words sm:text-4xl">
            {supplier.name}
          </h1>
          <p className="mt-3 text-lg text-machine-soft">
            {formatLocation(supplier.location)}
          </p>
          {supplier.approvedAt && (
            <p className="mt-1 text-machine-soft">
              Joined SourcingMachines on{" "}
              <time dateTime={supplier.approvedAt}>
                {joined.format(new Date(supplier.approvedAt))}
              </time>
            </p>
          )}
          {supplier.summary && (
            <p className="mt-5 max-w-[60ch] text-lg leading-relaxed break-words whitespace-pre-line text-machine-soft">
              {supplier.summary}
            </p>
          )}
          {categories.length > 0 && (
            <p className="mt-5 max-w-[60ch] text-machine-soft">
              Supplies: {categories.join(", ")}
            </p>
          )}
        </div>
      </div>
      {actions && (
        <div className="border-b border-line bg-shop">
          <div className="page-width py-5">{actions}</div>
        </div>
      )}
      {(photos.length > 0 ||
        credentials.length > 0 ||
        links.length > 0 ||
        hasContact) && (
        <div className="page-width grid gap-10 pt-10 lg:pt-12">
          {photos.length > 0 && (
            <section>
              <h2 className="text-2xl font-bold tracking-tight">
                Company photos
              </h2>
              <ul className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
                {photos.map((photo) => (
                  <li key={photo.id}>
                    <div className="relative aspect-[4/3] overflow-hidden rounded-plate bg-drawing">
                      <ListingPicture
                        image={{ src: photo.url, alt: photo.title }}
                        sizes="(width >= 64rem) 25vw, 50vw"
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {credentials.length > 0 && (
            <section>
              <h2 className="text-2xl font-bold tracking-tight">
                Certificates and awards
              </h2>
              <p className="mt-2 max-w-[60ch] text-ink-soft">
                Provided by the supplier. We checked that they may be shown, not
                that they are valid. Ask the supplier or the issuer to confirm.
              </p>
              <ul className="mt-4 divide-y divide-line border-y border-line">
                {credentials.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3"
                  >
                    <a
                      href={item.url}
                      className={`${linkStyles} min-w-0 break-words`}
                    >
                      {item.title}
                      {item.url.includes(".pdf") && " (PDF)"}
                    </a>
                    <span className="text-ink-soft">
                      {isFileKind(item.kind) && fileKinds[item.kind]}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {(links.length > 0 || hasContact) && (
            <section>
              <h2 className="text-2xl font-bold tracking-tight">
                {hasContact ? "Contact and links" : "Links"}
              </h2>
              <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
                {contact?.email && (
                  <li className="break-all">
                    Email:{" "}
                    <a href={`mailto:${contact.email}`} className={linkStyles}>
                      {contact.email}
                    </a>
                  </li>
                )}
                {contact?.phone && (
                  <li>
                    Phone:{" "}
                    <a
                      href={`tel:${contact.phone.replace(/[^+0-9]/g, "")}`}
                      className={linkStyles}
                    >
                      {contact.phone}
                    </a>
                  </li>
                )}
                {links.map((link) => (
                  <li key={link.id}>
                    <a
                      href={link.url}
                      rel="nofollow ugc noopener noreferrer"
                      className={linkStyles}
                    >
                      {platformLabel(link.platform)}
                    </a>{" "}
                    <span className="text-ink-soft">
                      ({new URL(link.url).hostname.replace(/^www\./, "")})
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
      <div id="products" className="page-width py-10 lg:py-12">
        {children}
      </div>
    </>
  );
}
