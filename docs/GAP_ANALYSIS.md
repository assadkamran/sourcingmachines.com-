# Blueprint compared with the project

Checked on 2026-12-23 against the code, migrations and local database. The brief is in `docs/BLUEPRINT.md`. Where it asks for more than `docs/PRODUCT_SPEC.md`, the brief is the newer direction.

## Summary

| Section of the brief | State |
| --- | --- |
| 1 Product, English only, no payments | Done |
| 2 Roles and access | Done, except aggregate counts of favorites and follows |
| 3 Supplier account lifecycle | Done in Phases 8 and 9, except archived companies |
| 4 Data model | Partly, see below |
| 5 Admin workspace | Mostly. The workspace was added in Phase 12, analytics in Phase 13. Articles are missing |
| 6 Articles | Missing |
| 7 Analytics | Added in Phase 13, except articles, favorites, filter use and click-through by placement |
| 8 Customer flows | Done. Favorites and follows were added in Phase 9 |
| 9 Local development and security | Done locally. Launch items are in `docs/SECURITY.md` |
| 10 SEO | Basics done in Phase 7, old addresses in Phase 8. Custom SEO text and Merchant Center are missing |
| 12 Guided decisions | See the table at the end |

## Already in place

- Buyer, supplier member, supplier owner and admin rights, enforced by the server and by row level security, with tests for refusals.
- Nobody can ask their own company for a quote or approve their own company.
- Admins sign in with an authenticator code. They read conversations but cannot write in them. Status, ownership and membership changes need a reason and are logged.
- Listings with private drafts, review, photos without location data, and suspension that takes effect at once.
- A quote request keeps the company it was sent to when a listing changes owner.
- Limits on sign-in, sign-up, requests, messages, listings and uploads. Local backup and restore.

## Different names, same meaning

Keep the existing names. Renaming would touch every rule and test for no gain.

| Brief | Project |
| --- | --- |
| `active` organization | `approved` |
| `pending_review`, `published` listing | `submitted`, `approved` |
| `quoted` request | `replied`, with `negotiating` as an extra step |
| `quotes` table | `rfq_messages` rows with `kind = 'quote'` |
| `organization_members.status` | A row means active. Invitations are separate, and removals are in the audit log |
| `profiles.platform_role` | `private.admins`, which the API cannot reach. Safer, so keep it |
| `created_by`, `updated_by` on listings | `listing_authorship`, readable by admins only |
| `category_id` plus `subcategory_id` | One `category_id`, which may be a subcategory |

## Missing or inconsistent

- **Archived companies:** there is no `archived` status for a company.
- **In-app notifications:** missing, also for new machinery of followed suppliers. The page of followed suppliers lists it.
- **Articles, `/insights`, Merchant Center feed:** missing.
- **Availability** and custom SEO text on listings: missing.
- **Quote withdrawal, acceptance and decline:** missing. A changed offer is a new quote.
- **Public search has no sorting choice.** Newest is always first.

## Order of work

Each phase is small and leaves existing records, ids and addresses as they are.

| Phase | Content | Database change |
| --- | --- | --- |
| 7 | Search engine basics | None. Done |
| 8 | Claim invitations, approval date, redirects from old addresses | Yes. Done |
| 9 | Supplier application details, private files, public profile, favorites and follows | Yes. Done |
| 10 | In-app notifications | Yes |
| 11 | Articles at `/insights`, custom SEO text | Yes |
| 12 | Done, before 9 to 11: admin workspace with sidebar, needs attention, recent activity, better filters, accounts | Little |
| 13 | Done: first-party analytics, details kept for 90 days | Yes |
| 14 | Merchant Center preview | Yes. Only for listings with a real public price |
| 15 | Reports, quote acceptance, CSV import | Yes |

## Guided decisions (section 12)

| Topic | Today | Rule until changed |
| --- | --- | --- |
| Buyer details | Supplier sees name, company and country, and the form says so | Keep |
| Product data per category | Free label and value pairs | Suggest labels per category, no form builder |
| Quotes | Final once sent; a new quote replaces it | If acceptance is added, it records interest and is not a contract |
| Notifications | Local email only | In-app first, in Phase 10 |
| Trust | Approval means "reviewed", and the site says so | Keep. No badges |
| Lost owner | Admin can add and remove members with a reason | Write down what proof is needed before launch |
| Reports and blocking | Admin can suspend listings and companies | Report button in Phase 15 |
| Data retention | Analytics: 90 days, then daily totals. Others not decided | **Owner decides the others before launch** |
| Catalog import | One listing at a time | CSV with preview when volume needs it |
| Search | Filters and pages, no sorting | Add sorting later; Phase 12 added filters only |
| Merchant Center | None | Real prices only. Most listings are quote-only and do not qualify |
| Analytics | Visits, searches, views and requests, with the counting rules on the page | Privacy text needs review before launch |
| Operations | Local backup only | See `docs/SECURITY.md` and `docs/STAGING.md` |
