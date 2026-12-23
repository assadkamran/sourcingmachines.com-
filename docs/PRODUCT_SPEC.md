# Product specification

## Product goal
Help international buyers find machinery offered by China-based suppliers and initiate a structured quote conversation. The marketplace earns trust through clear product details, supplier review, and traceable enquiries.

## Roles
- **Visitor:** browse published listings and public supplier information; search and filter; start registration. No dashboards, private data or RFQs.
- **Buyer:** manage their own profile and RFQs; read and write only in conversations on their own RFQs.
- **Supplier member:** manage listings and respond to RFQs, only for organizations they belong to.
- **Supplier owner:** everything a member can do, plus manage their own company profile and members.
- **Admin:** set up on the server, never through sign-up. Signs in with a password and an authenticator code. Manages every listing, supplier, membership and category, and reads RFQs for support.

### Role matrix

"Own" means the user's own records, or those of an organization they belong to. A supplier must be approved to work with listings and RFQs.

| Action | Visitor | Buyer | Supplier member | Supplier owner | Admin |
|---|---|---|---|---|---|
| Read published listings and approved suppliers | Yes | Yes | Yes | Yes | Yes |
| Read unpublished listings | No | No | Own | Own | All |
| Create and edit listings and images | No | No | Own, in draft or rejected | Own, in draft or rejected | All, for any supplier |
| Submit, withdraw or archive a listing | No | No | Own | Own | All |
| Publish, reject, suspend or reactivate a listing | No | No | No | No | Yes, with reason |
| Change the supplier that owns a listing | No | No | No | No | Yes, with reason |
| Edit a company profile | No | No | No | Own, not while in review or suspended | All, public fields only |
| Read application details, licenses and private files | No | No | No | Own | All |
| Submit or withdraw a company for review | No | No | No | Own | No |
| Add files and links, and ask to show them publicly | No | No | No | Own | No |
| Allow a file or link on the public page | No | No | No | No | Yes, a refusal needs a reason |
| Require a business license for new applications | No | No | No | No | Yes, with reason |
| Favorite or follow an approved supplier | No | Own list | Own list, except a company they belong to | Same | Not part of the role |
| Manage company members | No | No | No | Own | All, with reason |
| Invite the first owner with a claim link | No | No | No | No | Yes, with reason |
| Approve, request changes from, reject, suspend or reactivate a supplier | No | No | No | No | Yes, with reason |
| Manage categories | No | No | No | No | Yes |
| Send an RFQ | No | Yes | Yes, except to a company they belong to | Yes, except to a company they belong to | Not part of the role |
| Read an RFQ and its conversation | No | Own | Sent to own company | Sent to own company | All, read only |
| Reply to an RFQ | No | Own | Sent to own company | Sent to own company | No |
| Change RFQ status | No | Own | No (first reply marks it replied) | No (same) | Yes, with reason |
| Set a fixed price, stock and shipping | No | No | No | No | Yes, with reason |
| Buy a product that is for sale | No | Yes | Yes, except from a company they belong to | Same | Not blocked, own account only |
| Read an order | No | Own | Own as a buyer, never as the supplier | Same | All |
| Prepare, ship, refund or cancel an order | No | Cancel before payment | Same | Same | Yes, with reason |
| Read published articles | Yes | Yes | Yes | Yes | Yes |
| Write articles and search text | No | No | No | No | Yes |
| Read and mark notifications | No | Own | Own | Own | Own |
| Read the audit log | No | No | No | No | Yes |
| Make someone an admin | No | No | No | No | No, server only |

An admin who belongs to a supplier has no admin powers over that supplier or its listings.

### One person, both roles
Buyer and supplier are capabilities, not account types. Any signed-in account can buy. Belonging to a company adds the supplier side for that company.

- A supplier user may send an RFQ to a listing of a different company, never to a listing of any company they belong to, whatever their role in it or that company's status.
- The supplier sees the buyer's name, company and country on an RFQ, never their email address. The buyer sees the supplier's company name, not which member replied.
- On each RFQ a person has one side. The buyer who sent it stays the buyer, even if they later join that supplier.
- Buyer and supplier dashboards are separate pages with separate queries. "Requests I sent" and "requests my company received" are never mixed.

## Marketplace model
Suppliers are organizations. A user can belong to an organization with a role. Listings are owned by exactly one supplier organization. An RFQ references a listing and buyer, and is routed to that listing's supplier. A supplier reply is private to the buyer, supplier, and authorized admin. Public listing pages expose approved listing data only.

## Initial categories
Create editable top-level categories and subcategories, not hard-coded category logic:

- SMT & electronics assembly (pick-and-place, printers, reflow, AOI, conveyors)
- CNC & metalworking (mills, lathes, routers, laser/plasma, presses)
- Construction & earthmoving (excavators, loaders, cranes, concrete equipment)
- Packaging & processing (filling, labeling, food/pharma processing)
- Plastics & rubber (injection molding, extrusion, blow molding)
- Textile & printing
- Material handling & logistics (forklifts, conveyors, warehouse equipment)
- Power & energy (generators, compressors, industrial power equipment)
- Agriculture & forestry
- Other industrial machinery

Admin can add, rename, reorder, and deactivate categories. Seed these as examples, then validate with the business owner before launch.

## Listing fields
Required: title, category, supplier organization, condition (new/used/refurbished), short description, country/region, publication status. Recommended: manufacturer, model, year, price visibility (quote-only/indicative), currency and indicative price, quantity, features (one per line), machine specifications (structured key/value pairs in named sections), images, video URL, lead time, warranty text, origin, and last-updated date. Never infer condition, origin, price, certifications, or availability; supplier must provide them and admin can request evidence.

## Main flows
1. Visitor browses/searches, opens a listing, and views supplier profile.
2. Buyer registers, submits an RFQ with quantity, destination country, target timeline, and message; show confirmation and assign a reference number.
3. Supplier sees an eligible RFQ, asks a follow-up or sends a quote with price/currency, validity, lead time, and notes.
4. Buyer compares the response and updates RFQ status (open, replied, negotiating, closed, cancelled).
5. Admin reviews supplier/listing submissions and can approve, reject, suspend or reactivate, always with a reason. Admin can also create a listing for a supplier, which that supplier then owns.

## Supplier application
- **Before applying:** an account with a confirmed email address. That address becomes the company email.
- **Required to submit:** company name, registration number, country, contact person's full name and phone number, and a business license when the administrator's setting asked for one at the time the application was started. A draft needs only the name and country.
- **Optional:** city, region, business address, job title, description, links, factory photos, certificates, awards and supporting documents.
- **States:** draft, pending (shown as "pending review"), changes requested, approved, rejected, suspended. A pending company is locked; the owner can withdraw it to a draft. After changes requested or a rejection the owner can edit and submit again.
- **After approval:** the server sets the approval date and the owner can create listings. Name, country and registration number no longer change.
- **Public page:** name, description, city, region and country, approval date, categories and published listings. Photos, certificates, awards and links appear only when the supplier asked and an administrator approved each one. Email and phone appear only if the owner switches them on. Licenses, supporting documents, the address, the registration number and the contact person are never public.

## MVP pages
- `/` home with category discovery, featured approved listings, and clear buyer/supplier CTAs
- `/machines` search/filter results; `/machines/[slug]` listing detail
- `/categories/[slug]`; `/suppliers` directory of approved suppliers; `/suppliers/[slug]`
- `/auth/sign-up`, `/auth/sign-in`, password reset
- `/buyer/dashboard`, `/buyer/rfqs`, `/buyer/rfqs/[id]`
- `/supplier/onboarding`, `/supplier/dashboard`, `/supplier/listings`, `/supplier/rfqs`, `/supplier/rfqs/[id]`
- `/supplier/company/[id]` application and company settings, with `/preview`; `/buyer/suppliers` favorites and follows; `/account/notifications`
- `/insights`, `/insights/[slug]`; `/admin/articles` with `/new`, `/[id]` and `/[id]/preview`
- `/admin/suppliers/[id]?tab=application`, `/admin/suppliers/settings`
- `/admin` moderation dashboard and review queues
- `/about`, `/contact`, `/privacy`, `/terms`

## Data entities
`profiles`, `organizations`, `organization_members`, `categories`, `listings`, `listing_images`, `rfqs`, `rfq_messages_or_quotes`, `organization_details` (private), `organization_files`, `organization_links`, `supplier_settings`, `supplier_favorites`, `supplier_follows`, `notifications`, `articles`, `article_categories`, `admin_audit_events`. Keep role membership and supplier ownership explicit. Use UUIDs, timestamps, slugs, foreign keys, and status enums/check constraints.

## Non-functional requirements
- Mobile-first, accessible, clear B2B visual design; English first, leave a path for Chinese/other languages later.
- Search and filters work on category, condition, manufacturer, location, and price visibility.
- RLS prevents cross-supplier and cross-buyer data access. Admin authorization is checked server-side.
- SEO metadata on public category/listing/supplier pages; no private dashboards indexed.
- Validate uploads and user input; rate-limit or otherwise protect RFQ submission before public launch.
- Email people about decisions on their listings and replies to their quote requests, without message text, prices or reasons. Local inbox only for now.
- Record moderation and important status changes. Do not display private RFQs in public search.

## Out of scope for first release
File attachments in conversations (a later feature: they need malware scanning, private storage rules per conversation and a retention rule). Escrow, payments to suppliers, logistics booking, customs brokerage, supplier subscriptions, public ratings, automated translation, AI matching, and native apps. Revisit after buyer/supplier interviews and MVP usage.

