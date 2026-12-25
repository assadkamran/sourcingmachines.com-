# SourcingMachines.com — Claude Code Project Blueprint

> Text copy of the owner's `SourcingMachines-Claude-Project-Blueprint.docx`, received 2026-12-23. Do not edit it here. What is built and what is missing: `docs/GAP_ANALYSIS.md`.

## How to use this file

This is the product and implementation brief for SourcingMachines.com. Read the whole file before changing the project. Treat it as requirements and product direction; do not assume that every described feature already exists.

The user has reported that the existing local project has completed supplier onboarding, supplier listings, and RFQ/quote flows, with Phase 6 still remaining. Verify the actual repository and running app before relying on that report. Continue the existing project; do not recreate it or overwrite working work.

## First task for Claude Code

1.  Inspect the repository, current database migrations/schema, RLS policies, app routes, tests, and local services.

2.  Map the current implementation to this brief. Report what is complete, incomplete, and inconsistent. Do not reset or reseed the database.

3.  Keep work local. Do not connect a hosted/production database, deploy, commit, or push unless the user explicitly asks.

4.  Recommend the next smallest phase. Preserve existing IDs, local demo data, accounts, listings, suppliers, quotes, and history.

5.  Before any data model changes, show the additive migration plan and explain how existing records remain intact.

## 1. Product

SourcingMachines.com is a worldwide B2B industrial machinery marketplace. Buyers discover machinery offered by suppliers, compare clear product details, and request quotes. Admins operate the marketplace. Suppliers can manage their company account and products after receiving access. Suppliers from any country can join (owner, 2026-12-24; earlier only China was the sourcing market). Product visibility in Google Search and Google Merchant Center (including free product listings, where eligible) is a business requirement, but placement is controlled by Google's eligibility and ranking systems and cannot be guaranteed.

MVP language: the interface, public pages, supplier profiles, articles, product listings, and buyer/supplier messages are English only. Do not build Chinese listings, translations, bilingual fields, or language switching now. Keep implementation reasonably translation-ready for a later phase, but do not add localization UI or workflows to the MVP.

Initial machine categories include SMT/electronics, CNC/metalworking, construction, packaging/processing, plastics/rubber, textile/printing, material handling, power/energy, agriculture/forestry, and other industrial machinery. Categories and subcategories must be editable in the admin system. A product is assigned a category based on its machine type.

The first business model is lead generation: buyers and suppliers negotiate directly. No checkout, escrow, shipping booking, or payment processing is required in the MVP.

## 2. Roles and access

### Visitor

- Browse/search published approved listings, active categories, published articles, and public supplier information.
- Cannot access dashboards, private contact details, RFQs, quotes, or drafts.

### Buyer

- Manage their own buyer profile.
- Save approved suppliers to a private favorites list and remove them later.
- Follow/unfollow approved suppliers to receive in-app updates when they publish new products or company articles. Email notifications can be added later as an optional preference after email delivery is configured.
- View saved and followed suppliers in a buyer dashboard. Favorite lists and individual follow relationships are private to that buyer; suppliers and other buyers cannot inspect them. Admin may access aggregate counts for marketplace analytics, not expose private buyer lists in supplier-facing screens.
- Create RFQs and see/reply to conversations on their own RFQs only.
- Track, close, or cancel their own requests.
- Cannot manage supplier listings or access another buyer's requests.

### Supplier member / owner

- Supplier users are members of one or more supplier organizations.
- A member can manage listings and respond to RFQs only for organizations where they have active membership.
- An owner can also manage their organization's profile and members.
- Suppliers cannot approve their own supplier account or publish their own listings without the required admin approval.
- A person may have both buyer and supplier capabilities. They can request a quote from another company but never from a listing owned by an organization they belong to.

### Admin

- Admin is a trusted platform role assigned through secure provisioning, never selected during public sign-up.
- Admin can create and manage supplier company accounts, create/upload/edit/publish/archive/restore products for any supplier, assign products to suppliers, manage categories/subcategories, review quote requests, moderate suppliers/listings, manage memberships, publish company articles, and inspect marketplace analytics.
- Admin can read all RFQs, quotes, and conversations for support/oversight, but cannot impersonate either side or send messages as a buyer/supplier. Admin RFQ status changes require a reason.
- Admin retains global visibility and management over every supplier and its activity even after the supplier claims its account.
- Admin changes to supplier lifecycle, listing ownership/publication, membership, and RFQ status are recorded in an audit log with actor, timestamp, action, and reason where required.
- Internal admin notes and global audit details are not visible to suppliers.

Enforce permissions server-side and with database RLS. UI hiding is not authorization.

## 3. Supplier company account lifecycle

The company/supplier organization is the durable account and owner of the catalog. It is not the same thing as an authentication user/login.

1.  Admin-managed: Admin creates a supplier organization/account, enters the company profile, and can create/upload products under it. No supplier login is needed yet.

2.  Invitation pending: Admin invites a named supplier owner to claim the existing account.

3.  Supplier active: The invited user signs in, verifies the invitation, and accepts. The system attaches owner membership to the existing organization.

4.  Ongoing oversight: Supplier manages its own products and sees its own quotes/activity. Admin continues seeing/managing all supplier accounts and activity.

Claiming an account must preserve the same organization ID, product ownership, category assignments, listings, RFQs, quotes, conversations, and history. Never create a duplicate company or transfer an account based only on email similarity. Use an explicit expiring invitation/claim flow and audit acceptance/revocation.

### Required supplier application fields

- Company name — required.
- Company/business registration number — required and distinct from phone number.
- Company email — required and verified through an email link before approval.
- Contact details — required: contact person's full name, role, phone number, and business address/location.
- Company/profile photos — optional.
- Business license photos/documents — optional initially. Add an admin-controlled setting to require them for future applications. Keep license files private to the supplier and authorized admins.
- approved_at — automatically set by the server on admin approval. Display this as Joined SourcingMachines or Approved on. It is the marketplace approval date, not legal incorporation date, and supplier cannot edit it. Claiming an existing account does not reset it.

### Public supplier profile

Every approved supplier has a public /suppliers/[slug] page linked from each product detail via View supplier profile. Show approved public company name, description/location, optional approved company photos, marketplace join/approval date, represented categories, and published products. Signed-in buyers get separate Add to favorites and Follow supplier controls with clear saved/following states and the ability to undo each action. Drafts and business license files remain private. Provide an RFQ/contact-via-platform action; do not expose company email/phone publicly unless an explicit public-contact setting is enabled.

## 4. Core data model blueprint

This is the target relational blueprint, not permission to replace the existing database. First inspect migrations and map these concepts to existing tables. Keep existing IDs and data; implement changes as additive migrations with explicit backfills and rollback notes. Supabase Auth owns credentials; auth.users.id is the identity key referenced below. Use UUID primary keys, timestamptz in UTC, foreign keys, and database constraints. Use enums or checked text values consistently.

### Relationship map

auth.users 1—1 profiles; users N—N supplier organizations through organization_members; buyer users N—N organizations through buyer_supplier_favorites and independently through supplier_follows; organizations 1—N listings; categories 1—N child categories and 1—N listings; listings 1—N listing_images; a buyer and a listing each relate to an rfqs row, which also stores the receiving organization; each RFQ 1—N quotes and 1—N rfq_messages; organizations 1—N organization_invitations, organization_images, and private organization_documents. Admin-authored articles can be linked to categories through article_categories. Analytics events optionally reference the relevant entities. admin_audit_events records privileged changes.

### Tables and key columns

- `profiles` — id PK/FK → auth.users.id; full_name; email (synced from Auth, not public); phone; platform_role (user/admin); created_at; updated_at. Never accept platform_role=admin from sign-up. Provision admin using a protected server operation and record it in the audit log.
- `organizations` — id; name; unique normalized company_number; unique slug; company_email; company_email_verified_at; contact_name; contact_role; contact_phone; business_address; country_code; description; optional seo_title/seo_description; status (pending, active, rejected, suspended, archived); approved_at; approved_by; created_by; created_at; updated_at; archived_at. Organization is the durable supplier account; it exists before a login can claim it.
- `organization_members` — id; organization_id FK; user_id FK; role (owner/member); status (invited, active, removed); joined_at; created_at; updated_at. Unique active membership per (organization_id,user_id); enforce at least one active owner for a claimed active organization.
- `organization_invitations` — id; organization_id; normalized invited_email; intended_role; token_hash (never raw token); status; expires_at; invited_by; accepted_by; accepted_at; revoked_at; timestamps. Tokens are single-use, expiring, and scoped to this organization and email.
- `organization_images` — id; organization_id; private storage object key; alt_text; sort_order; review_status; created_by; created_at. Only approved images are public.
- `organization_documents` — id; organization_id; private storage object key; document_type (initially business license); review_status; reviewed_by; reviewed_at; created_at. Storage bucket and signed access are private to authorized supplier members/admins.
- `buyer_supplier_favorites` — buyer_user_id; organization_id; created_at; composite primary key (buyer_user_id, organization_id). This is a private bookmark/shortlist, not a notification subscription. Only the buyer can list, add, or remove their own favorites.
- `supplier_follows` — buyer_user_id; organization_id; created_at; notification_preference (initially in_app); composite primary key (buyer_user_id, organization_id). Following subscribes the buyer to in-app events for newly published supplier products and articles. Only the buyer can manage/read their own follows. Do not create duplicate follow records when the buyer also favorites the same supplier.
- `user_notifications` — id; recipient_user_id; type (for example followed_supplier_listing_published or followed_supplier_article_published); organization_id; nullable listing_id or article_id; created_at; read_at. Create only for active followers at the time of publication and deduplicate by recipient/type/source entity. Users can read/mark read only their own notifications. Follow deletion stops future notifications but does not erase already delivered history.
- `supplier_onboarding_settings` — singleton/config row with business_license_required (default false), actor and update timestamp. Applies to new applications only unless admin deliberately changes a pending application.
- `categories` — id; nullable parent_id self-FK; name; unique slug; description; optional seo_title/seo_description; sort_order; is_active; created_by; timestamps. Parent is null for a main category; child category points to its parent. Reject cycles and prevent deactivating/deleting a category still needed by active listings without an explicit reassignment.
- `listings` — id; organization_id; category_id; nullable subcategory_id; title; unique slug; manufacturer; model; description; optional seo_title/seo_description; structured specifications JSON; condition; availability_status and availability_last_verified_at; manufacture_year; country_of_origin; location; price_visibility; nullable price_amount and price_currency (both absent for quote-only); status (draft, pending_review, published, rejected, suspended, archived); submitted_at; approved_at; approved_by; created_by; updated_by; timestamps; archived_at. Category must be active, subcategory must belong to category, and approved supplier ownership is required for public publication. Keep organization ownership separate from creator/editor IDs.
- `listing_images` — id; listing_id; object key; alt_text; sort_order; created_by; created_at. Validate MIME/type, size/count, strip EXIF GPS, and keep draft images private until listing publication.
- `rfqs` — id; buyer_user_id; listing_id; immutable receiving_organization_id captured from the listing when submitted; quantity; destination_country; destination_city; target_timeline; buyer_message; status (open, quoted, closed, cancelled, under_review); created_at; updated_at; closed_at. Never change historical receiving organization when an admin reassigns a listing. Reject requests to organizations the buyer belongs to.
- `quotes` — id; rfq_id; supplier_user_id; amount; currency; valid_until; lead_time; notes; status (sent, revised, withdrawn, accepted, declined); timestamps. Supplier user must have active membership in the RFQ receiving organization. Buyers see the company response; avoid exposing an individual employee identity unless product policy explicitly requires it.
- `rfq_messages` — id; rfq_id; sender_user_id; body; created_at; edited_at. Only RFQ participants may read/write. Admin can read for support but cannot send as either side. No attachments in MVP.
- `articles` — id; title; unique current slug; excerpt; body; nullable cover image key; byline; seo_title; seo_description; status (draft, published, archived); author_user_id; published_at; timestamps. Add article_slug_history(article_id, slug, created_at) so prior public slugs can redirect after edits. Add article_categories(article_id, category_id) if category assignment is enabled.
- `site_metadata_settings` — singleton platform defaults: site name, default meta description, default social image key, title suffix, and updated actor/time. Public page metadata uses entity override first, then generated page-specific fallback, then platform defaults.
- `analytics_events` — id; event_version; event_name; occurred_at; safe session_id; nullable user_id, organization_id, listing_id, category_id, article_id, and rfq_id; validated allow-listed properties JSON. Do not put email, raw IP, auth tokens, message bodies, or unrestricted form values here. Admin-only read access; insertion through a validated server/database function.
- `analytics_daily_rollups` — optional derived table keyed by date, metric, and allowed dimensions; include source window and calculation version. Rebuildable from retained events; do not treat rollups as source of truth.
- `merchant_feed_items` (optional materialized/export log) — listing ID; target country/currency; feed status (eligible, excluded, submitted, approved, limited, disapproved, error); safe issue code/message; last generated/submitted/checked timestamps. Rebuild the feed from current listing data; never treat this as an independent source of price/availability truth. Do not store access tokens here.
- `admin_audit_events` — append-only id; actor_user_id; action; entity_type; entity_id; safe before/after summary; reason; occurred_at; request/correlation ID. No update/delete policy for normal app roles. Require reason for approval/rejection, suspension/reactivation, ownership/membership, reassignment, and RFQ status changes.

### Required indexes and integrity rules

- Unique indexes: normalized organization company number; category/listing/article slugs; one active membership per organization/user; one unexpired usable invitation token hash. Use case-insensitive normalization where appropriate.
- Browse indexes: listings (status, category_id, created_at), (organization_id, status), and searchable title/model text; categories (parent_id, is_active, sort_order); articles (status, published_at).
- Workflow indexes: RFQs (buyer_user_id, created_at), (receiving_organization_id, status, created_at), and (listing_id, created_at); quotes/messages by RFQ and creation time; audit by (entity_type, entity_id, occurred_at); analytics by (occurred_at, event_name) and commonly filtered entity/date dimensions.
- Favorites/follows indexes: (buyer_user_id, created_at) for buyer dashboards and (organization_id, created_at) only where aggregate supplier/admin counts are needed. Never expose buyer IDs or individual relationships through supplier-facing queries.
- Notification indexes: (recipient_user_id, read_at, created_at) for the buyer inbox and a unique deduplication key over recipient/type/source entity.
- Add created_at/updated_at consistently, check nonnegative prices/quantities, enforce currency/amount pairing, restrict status values, and use ON DELETE RESTRICT or soft archive for business records. Do not cascade-delete products, RFQs, quotes, audit, or analytics when a user account is removed.
- RLS: visitors select only active categories and published listings/articles/approved public supplier fields; buyer reads only their own RFQs/replies/favorites/follows; supplier members read/write only their organization's allowed records; owners alone manage membership/profile; admins manage globally through server-verified admin policies. Private company documents, drafts, raw analytics, and internal audit details are never publicly selectable. Suppliers must not be able to read the identity or favorite/follow list of buyers.

### Supplier account ownership transfer / claim

Transfer means attaching supplier login membership to the existing organization; it is not moving product rows to a new supplier record. Admin creates the organization and products, then issues a claim invitation. The invited company contact verifies email, signs in or creates a user, accepts the single-use invitation, and becomes the first owner membership on that same organization_id. Keep all listing IDs, RFQ/quote history, category links, approval date, and audit history unchanged. Admin remains platform-wide overseer. Record invite, acceptance, revocation, membership change, and actor in admin_audit_events. Never auto-transfer by matching email/domain, never expose invitation tokens in logs, and never permit a supplier to claim another company's organization.

## 5. Admin workspace information architecture

Prefer a professional B2B operations dashboard with persistent left sidebar on desktop, compact top bar, clear page title/breadcrumbs, admin identity, and responsive mobile navigation. Preserve working current routes where they differ from these suggestions.

- Overview: real counts for published listings, listings pending review, active/pending suppliers, RFQs awaiting response; a needs-attention queue; recent activity; shortcuts to Add Listing and Add Supplier.
- Listings: searchable/filterable table (title/model, supplier, category, condition, status, updated time); create/edit/upload; supplier assignment; preview; approve/reject with reason; publish/unpublish/suspend/archive/restore. Show Google Merchant Center eligibility, exclusion reason, feed status, and diagnostics for each listing.
- Suppliers: searchable/filterable company table; create company account without a user login; edit profile; view owned listings and RFQ activity; approve/reject/suspend/reactivate/archive; invite owner to claim; manage memberships; audit lifecycle changes.
- Categories: manage parent/child categories, slug, order, and active state. Prevent orphaning products.
- Articles: write, edit, preview, publish/unpublish, archive/restore company articles and sourcing guides. Only published articles are public. Article creation/publication is audited.
- Quote Requests: support queue and details; admin may read request/conversation and change status with a recorded reason, but cannot impersonate/write for either side.
- Accounts: search users and organization memberships; never allow self-granting admin.
- Buyer activity: admins can see aggregate favorite/follow counts as supplier interest signals, with no supplier-facing access to buyer identities or private lists.
- Notifications: buyer dashboard has an in-app notification list for followed supplier product/article publications, with read/unread state and a link to the public item.
- Analytics: see search, traffic, clicks, conversion, supplier performance, and content activity (see section 7).
- Audit Log: searchable, paginated, read-only history. Logs are not editable/deletable through the UI.

Use real database values only. No fake counts, made-up supplier verification, decorative charts with fabricated values, or empty oversized page canvases. Show loading/error/empty states and clear action buttons. Use consistent spacing, typography, status badges, accessible contrast, keyboard focus, and responsive tables.

## 6. Company articles

Admins need a dedicated article publishing workflow for company news, sourcing guides, industry updates, and marketplace announcements.

- Admin editor fields: title, unique slug, excerpt, body, optional cover image, category/tags, byline, SEO title/description.
- Admin can save draft, preview, publish, unpublish, edit, archive, and restore.
- Public routes: /insights and /insights/[slug]; expose only published articles.
- Keep prior slugs redirected/preserved if a published URL changes.
- Do not invent authors, credentials, claims, or testimonials.

## 7. Business analytics

Add an admin-only /admin/analytics area with date range (7/30/90 days/custom), comparison period, and useful filters. Show metric definitions and real data only.

### Track these areas

- Traffic: page views, approximate unique visitors/sessions, landing pages, referring domains, device class.
- Supplier interest: aggregate favorite and follow counts per supplier over time; count follow-to-new-product/article engagement without revealing a buyer's private saved list.
- Search demand: normalized search keywords, search count, result count, zero-result terms, filters/categories used, searches leading to listing views or RFQs.
- Discovery: category/subcategory views, listing impressions, listing detail clicks/views, supplier profile views, click-through rate by placement.
- Buyer funnel: listing detail → RFQ start → RFQ submit → supplier response → buyer follow-up/closed.
- Supplier performance: active suppliers, listing views, RFQs received, response rate, median first-response time, unanswered backlog.
- Content: article views and downstream clicks to categories/listings/RFQs.
- Operations: applications, listing submissions, approvals/rejections, moderation turnaround, quote backlog.

### Event model and privacy

- Use first-party, versioned events: page view, search submitted/zero results, category viewed, listing impression/viewed, supplier viewed, RFQ started/submitted, quote submitted, RFQ status changed, sign-up completed, supplier claimed, listing submitted/published/rejected, article viewed/clicked.
- Use safe IDs/dimensions and normalized query text with strict length/control-character validation. Never store passwords, tokens, emails, raw IP addresses, message bodies, or arbitrary form text in analytics.
- Analytics and raw search history are admin-only. Suppliers do not see individual buyer journeys or other suppliers' data. Suppliers see their own operational products/RFQs in their normal dashboard.
- Avoid third-party ad trackers by default; don't fingerprint users. Keep raw-event retention configurable. Proposed starting policy for review: 90 days raw, then delete or aggregate; no indefinite retention silently.
- Privacy notice and applicable consent/retention decisions must be reviewed before real-user launch; this brief is not a legal determination.
- Calculate metrics transparently: listing CTR = detail views / impressions; zero-result rate = zero-result searches / searches; supplier response rate = RFQs with a supplier response / eligible RFQs; median first response excludes unanswered requests while showing their count separately.
- For the local MVP, a first-party PostgreSQL events table with indexes and SQL aggregation is enough. Add rollups when necessary.

## 8. Core customer flows

1.  Visitor browses/searches published products and supplier pages.

2.  Signed-in buyer can add a supplier to Favorites or Follow from its public profile, later view/manage those lists in the buyer dashboard, and receives in-app updates for followed supplier products/articles.

3.  Buyer signs up or signs in, requests a quote on a listing, and is returned to the intended listing/request flow.

4.  RFQ routes to the listing's supplier organization. Supplier owner/member sees only that organization's requests and sends a quote or message.

5.  Buyer sees only their request and supplier response, and can reply/close.

6.  Admin sees all marketplace RFQs for audited support, manages supplier/product lifecycle, and sees aggregate analytics.

7.  Supplier account is created by admin first or registered by supplier. Admin can invite supplier owner to claim an existing admin-created organization without moving/recreating products or quotes.

## 9. Local development, security, and acceptance

- Keep local app and local Supabase reproducible from migrations and fictional seed data.
- Preserve data; do not use destructive reset commands on a database containing wanted data.
- Validate all input server-side; enforce RLS for every exposed table; keep service/secret keys server-only.
- Protect image uploads by type/size and strip hidden image location metadata.
- Test visitor, buyer, supplier member, supplier owner, admin, and dual buyer/supplier behavior.
- Test favorite/follow add/remove, no duplicates, follow-triggered in-app notifications, and strict privacy: other buyers and suppliers cannot see a buyer's favorites/follows or recipient identity.
- Include negative permission tests: one supplier cannot access another's data; a dual-role user cannot RFQ own-company listings; supplier cannot publish/approve own products; public cannot see drafts/private data; admin provisioning cannot happen through sign-up.
- Before real users: admin two-step verification, sign-in/rate limits, tested backups/restore, configured retention, reviewed privacy/terms, and email delivery setup need to be addressed.
- Run lint, typecheck, production build, database permission tests, and browser flows relevant to each phase. Report actual command results; don't claim unrun checks passed.
- Do not add payment, escrow, logistics, customs, public ratings, or conversation file attachments unless the user later asks.

## 10. Search engine optimization (SEO)

SEO is a core product requirement. Build public marketplace pages so people and search engines can discover useful machinery, supplier, category, and article pages. Optimize for clear, accurate, useful English content; do not promise rankings or add keyword-stuffed boilerplate.

### Public URL and page structure

- Inspect the existing routes before changing them. Preserve working routes or add permanent redirects when a URL must change. Use stable, readable, lowercase slugs, one canonical URL per public entity, and store prior listing/supplier/article slugs so old links can redirect.
- Use a consistent hierarchy: homepage; category pages; subcategory pages; listing detail pages; supplier profiles; article index and article details. Example route pattern, adapted to existing routes: /categories/[category-slug], /categories/[category-slug]/[subcategory-slug], /machines/[listing-slug], /suppliers/[supplier-slug], /insights, /insights/[article-slug].
- Add crawlable internal links among category → subcategory → listing, listing → supplier, supplier → published listings, and articles → relevant categories/listings. Use descriptive link labels and breadcrumbs.
- Only English content is in scope. Do not add Chinese pages, translated routes, or hreflang until the product supports translated content.

### Metadata, content, and sharing

- Render unique, accurate <title> and meta description values per indexable page. Use sensible templates with the entity name and SourcingMachines branding, with optional admin overrides for categories, listings, supplier profiles, and articles. Avoid duplicate titles/descriptions and fabricated claims.
- Each public page has one clear H1, logical heading levels, useful visible copy, and a canonical link. Add Open Graph/social sharing metadata using the real page title, description, canonical URL, and approved image.
- Listing titles and descriptions should describe the actual machine (manufacturer/model/type/condition where available); supplier and category pages need useful descriptions, not thin pages generated only to target a phrase. Articles must be original, accurate, dated when appropriate, and maintained when information changes.
- Images need descriptive alt text, responsive sizing, compression, and stable URLs. Alt text should describe the image for accessibility, not stuff keywords.

### Crawling and indexing rules

- Generate an XML sitemap from active public categories, approved supplier profiles, published listings, and published articles. Include canonical URLs only, update it when public content changes, and exclude drafts, private pages, inactive categories, suspended/archived listings, and auth/dashboard/RFQ routes.
- Publish a valid robots.txt that points to the sitemap. Keep admin, authentication, buyer/supplier dashboard, RFQ, and private routes out of search results using correct access control and appropriate noindex behavior; never rely on robots.txt as access protection.
- Prevent search/filter/sort query combinations from creating an unbounded set of indexed URLs. Decide which curated category landing pages are indexable; keep arbitrary internal search and filter results out of the index with a consistent crawl/index/canonical strategy. Empty inventory combinations should return truthful empty/not-found behavior, not fabricated pages.
- Return correct HTTP status codes: 200 for live public pages, 301 for changed slugs, 404 for unknown pages, and an appropriate gone/not-found response for permanently removed content. Avoid soft 404s and redirect chains.
- Ensure public content and key links are present in crawlable server-rendered HTML. Make pages mobile-friendly, fast, accessible, and usable without relying on an interaction that search crawlers cannot execute.

### Structured data

- Add JSON-LD only when it accurately describes visible page content. Consider Organization/WebSite for the platform, BreadcrumbList for hierarchy, and appropriate Article/BlogPosting and Product markup for public pages.
- Do not emit Offer, price, availability, shipping/returns, ratings, or reviews unless those facts are real, visible, maintained, and the page qualifies under current search engine requirements. Most MVP products are quote-only; never invent an offer price or availability to gain a rich result. Structured data does not guarantee a rich search appearance.
- Validate markup using current official tools/documentation and keep structured data synchronized with the rendered page when supplier/admin updates or unpublishes content.

### Google Merchant Center product distribution

- Treat Merchant Center as a product data channel separate from ordinary organic indexing and on-page JSON-LD. Prepare a generated feed/data source for published listing pages, using stable listing IDs, canonical product URLs, real primary image URLs, accurate English titles/descriptions, condition, brand/manufacturer, identifiers when genuinely available, and the applicable Google product category. Use the marketplace category as product_type where useful, but do not fabricate GTINs, brands, inventory, or other feed attributes.
- Google requires price and availability for products in Merchant Center ads/free listings, and the landing page must clearly show a matching price. Therefore, quote-only listings with no real public price cannot be submitted to Merchant Center as eligible products. Keep them available for normal organic Search SEO and RFQs. Never submit a fake, placeholder, or misleading price to bypass this requirement.
- Export only listings with a truthful public price, supported currency, current Google-compatible availability, approved public content/images, and any applicable target-country shipping/return settings. Keep feed values synchronized with the public landing page. If prices/availability are unknown or change, mark the item ineligible until corrected.
- Add per-listing Merchant Center eligibility state and a reason, plus admin feed preview/export status, last sync time, and item issue/disapproval details. Do not expose API credentials in the app or client. Keep initial feed generation/export local or as a preview; connecting a real Merchant Center account, domain, feed/API, or external service requires the user's later explicit setup/authorization.
- Check current Google product data, landing page, free listing, and target-country rules before enabling a country. Shipping or return information can be required depending on destination; do not guess international freight cost for machinery. Configure only destinations and terms the business can honor.
- Set up the verified domain and Merchant Center account, then submit the feed and monitor diagnostics when the user is ready to connect it. Approval/eligibility means Google may display a listing; it does not guarantee an impression, position, or click.

### SEO controls and measurement

- Admin can preview/edit SEO title and description for articles and key public category/listing pages while the page title/content remains truthful. Provide generated fallbacks if fields are blank. Avoid exposing SEO controls for private pages.
- Track site search analytics separately from external organic search performance. When the public domain is available, set up Google Search Console and Bing Webmaster Tools; monitor sitemap processing, index coverage, impressions, clicks, CTR, and top landing pages. Do not claim external search impressions from the first-party events table.
- Acceptance checks: unique titles/H1/canonicals on representative pages; sitemap contains only eligible public URLs; drafts/private routes are absent and protected; slug changes redirect; removed content has correct status; structured data parses and matches visible facts; filter URLs do not create indexable URL explosions; page templates work on mobile.

Use current primary guidance when implementing: Google SEO Starter Guide, Google URL structure guidance, Google faceted navigation guidance, Google product structured data, and Google sitemap guidance.

## 11. Development sequence

Phase 0: local app/tooling scaffold. Phase 1: professional public marketplace and browse experience. Phase 2: database model, seed data, and access policies. Phase 3: accounts, buyer/supplier onboarding, supplier account invitations/claiming. Phase 4: supplier listing tools and admin moderation. Phase 5: RFQ, quote, and conversation flows. Phase 6: analytics instrumentation, quality/security hardening, browser tests, admin MFA readiness, backups/retention notes, accessibility, and launch checklist. Verify actual phase completion in the current repository before continuing; stay local until the user explicitly requests hosted staging or production.

## 12. Claude gap analysis and guided decisions

Before declaring the product complete, compare the existing implementation and this blueprint against the topics below. For each topic, state what exists, identify the gap, recommend a simple MVP rule, and note later improvements separately. Build coherent, reversible MVP defaults where the blueprint gives enough direction; document assumptions in the project docs. Ask the user only when the answer materially changes business policy, creates an external cost/service dependency, or has a hard-to-reverse effect. Do not stop for routine implementation choices.

- Buyer identity and privacy: define buyer onboarding fields and the exact details shown to suppliers. Recommended initial rule: suppliers see the buyer contact name, company name, and country on their own RFQs, never the buyer's email or phone; explain this before submission. Keep buyer favorites/follows private.
- Category-specific product data: decide a small shared listing field set and practical per-category specifications/units for SMT, CNC, construction, and other categories. Keep category attributes admin-configurable where reasonable; avoid a sprawling custom form system before real usage.
- RFQ and quote rules: define allowed status transitions, quote revisions/expiry, buyer acceptance/decline, closing/reopening, and what “accept” means without checkout. Recommended wording: quote acceptance records buyer intent and does not create a payment or binding marketplace transaction unless later terms explicitly say so.
- Notifications: create an event/trigger matrix for verification, invitations, listing review, RFQ/message/quote activity, and followed supplier updates. In-app is the MVP channel; keep transactional email as a separate configured channel with preferences, delivery/error logging, and no sensitive message content in email by default.
- Supplier trust and ownership recovery: define what admin approval verifies, what public badges mean, and a secure procedure for replacing an owner, removing departed staff, resolving a disputed claim, or restoring access. Never imply legal or equipment verification that has not actually occurred.
- Abuse and moderation: add report/block or internal flagging for suspicious suppliers, listings, articles, and abusive messages; define admin queues, reasons, and the effects of suspension on public listings and open RFQs. Add practical signup, RFQ, message, and upload limits with a clear user-facing response.
- Data lifecycle and user rights: define account closure/deletion, retention of RFQs/quotes/audit records, analytics expiry, and user data export. Preserve records that must remain for business history; remove or anonymize personal data only under an explicit retention policy.
- Catalog operations: assess CSV import/export, duplicate detection, bulk edits, and image ordering. Recommend a safe admin bulk-import path with validation and preview when catalog volume makes one-at-a-time entry impractical; do not let imports bypass moderation or RLS.
- Public discovery: specify search filters, sorting, pagination, empty states, and accessible keyboard/mobile behavior. Follow section 10 for URLs, metadata, sitemap/robots behavior, structured data, and English-only SEO; do not ship translated SEO pages.
- Google Merchant Center scope: decide whether a real-price-only feed is sufficient or whether the business is willing to make genuine public pricing part of the product model for all listings it expects to submit. Recommended default is to export only honestly priced eligible products and keep quote-only products on ordinary organic Search/RFQ pages. Never invent prices to achieve feed eligibility.
- Analytics quality: define event names, deduplication, impression counting, attribution windows, and metric calculations before presenting dashboards. Show low-sample/empty states and avoid reporting supplier performance in a way that identifies individual buyers.
- Operations readiness: document health/error monitoring, local/staging/production environment separation, secret handling, database migration/restore procedure, email deliverability, and an incident contact path before public launch. Do not provision paid or hosted services without the user's instruction.
