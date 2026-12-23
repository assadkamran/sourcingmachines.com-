import Link from "next/link";
import { notFound } from "next/navigation";
import { SupplierProfile } from "@/components/suppliers/supplier-profile";
import { linkStyles } from "@/components/ui/panels";
import { getMemberships, requireUser } from "@/lib/auth/session";
import { signedFiles } from "@/lib/stored-files";
import { countryName } from "@/lib/utils/format-listing";

export const metadata = { title: "Preview" };

// What buyers will see if the company and everything it asks to show is approved.
export default async function CompanyPreviewPage({
  params,
}: PageProps<"/supplier/company/[id]/preview">) {
  const { id } = await params;
  const { supabase } = await requireUser("/supplier/dashboard");
  const isOwner = (await getMemberships()).some(
    (company) => company.id === id && company.role === "owner",
  );
  if (!isOwner) notFound();

  const [company, details, files, links] = await Promise.all([
    supabase.from("organizations").select("*").eq("id", id).single(),
    supabase
      .from("organization_details")
      .select("company_email, contact_phone, show_email, show_phone")
      .eq("organization_id", id)
      .maybeSingle(),
    supabase
      .from("organization_files")
      .select("id, kind, path, title")
      .eq("organization_id", id)
      .eq("wants_public", true)
      .neq("review_status", "rejected")
      .order("created_at"),
    supabase
      .from("organization_links")
      .select("id, platform, url")
      .eq("organization_id", id)
      .eq("wants_public", true)
      .neq("review_status", "rejected")
      .order("created_at"),
  ]);
  const error = company.error ?? details.error ?? files.error ?? links.error;
  if (error) throw error;
  const urls = await signedFiles(
    supabase,
    files.data!.map(({ path }) => path),
  );
  const shown = files.data!.flatMap(({ path, ...file }) => {
    const url = urls.get(path);
    return url ? [{ ...file, url }] : [];
  });
  const supplier = company.data!;

  return (
    <>
      <p className="mb-5 border-l-4 border-signal bg-white px-4 py-3">
        <strong className="font-semibold">Preview.</strong> Only you see this.
        Buyers will see it after the company, and each file and link, is
        approved.{" "}
        <Link href={`/supplier/company/${id}`} className={linkStyles}>
          Back to your company
        </Link>
      </p>
      <div className="overflow-hidden rounded-plate border border-line bg-white">
        <SupplierProfile
          supplier={{
            name: supplier.name,
            summary: supplier.summary,
            location: {
              city: supplier.city,
              province: supplier.province,
              country: countryName(supplier.country_code),
            },
            approvedAt: supplier.approved_at,
            isDemo: supplier.is_demo,
          }}
          extras={{
            photos: shown.filter(({ kind }) => kind === "photo"),
            credentials: shown.filter(({ kind }) => kind !== "photo"),
            links: links.data!,
            contact: details.data && {
              email: details.data.show_email
                ? details.data.company_email
                : null,
              phone: details.data.show_phone
                ? details.data.contact_phone
                : null,
            },
            categories: [],
          }}
        >
          <h2 className="mb-3 text-2xl font-bold tracking-tight">Machinery</h2>
          <p className="text-ink-soft">
            Your categories and approved listings appear here. You can add
            listings after the company is approved.
          </p>
        </SupplierProfile>
      </div>
    </>
  );
}
