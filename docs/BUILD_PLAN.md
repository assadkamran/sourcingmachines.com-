# Build plan for Claude Code

## Status

| Phase | Status |
|---|---|
| 0 | Complete (2026-12-22) |
| 1 | Complete (2026-12-22), with fictional demo data |
| 2 | Complete (2026-12-22), local database only |
| 2A | Complete (2026-12-22), admin management, local only |
| 2B | Complete (2026-12-22), public pages read the local database |
| 3 | Complete (2026-12-22), accounts, onboarding and company members, local only |
| 4 | Complete (2026-12-22), supplier listings, photos and review, local only |
| 5 | Complete (2026-12-22), quote requests, conversations and quotes, local only |
| 6 | Hardening and browser tests complete (2026-12-22), local only. Open launch items are listed in `docs/SECURITY.md` |
| 7 | Complete (2026-12-23), search engine basics |
| 8 | Complete (2026-12-23), claim links, approval date and old addresses |
| 9 | Complete (2026-12-23), supplier applications, profiles, favorites and follows |
| 10 | Complete (2026-12-23), in-app notifications. Favorites and follows came with Phase 9 |
| 11 | Complete (2026-12-23), articles and search text |
| 12 | Complete (2026-12-23), admin workspace, built before 9 to 11, then redesigned |
| 13 | Complete (2026-12-23), analytics |
| 14 | On hold (2026-12-23). Google requires that a product can be bought online |
| Checkout | Stages 1 and 2 of 5 built (2026-12-23), local copy only. Stage 2 waits for a Stripe test key to be tried for real. The code of stage 1 is on the public site, switched off. See `docs/CHECKOUT_PLAN.md` |

Phases 7 to 13 and the product editor were published to the public demo site on 2026-12-23. Brevo is connected for account emails since 2026-12-24. The owner opened sign-up there on 2026-12-25. Payments stay off: only test payments are built. Next: try stage 2 with a Stripe test key, then stage 3 or Phase 15. The owner's newer brief is `docs/BLUEPRINT.md`; `docs/GAP_ANALYSIS.md` compares it with the project and holds the order of phases 9 to 15. Before launch: the owner's decisions in `docs/SECURITY.md`, then staging, which is not started; see `docs/STAGING.md`. Technical choices are recorded in `docs/DECISIONS.md`.

Build in small phases. Do not ask Claude to generate the whole marketplace in one prompt. Keep every phase local and reviewable.

## Proposed file structure

```text
sourcingmachines/
├── CLAUDE.md
├── README.md
├── .env.example
├── .gitignore
├── package.json
├── pnpm-lock.yaml
├── next.config.ts
├── tsconfig.json
├── eslint.config.mjs
├── postcss.config.mjs
├── public/
│   ├── images/
│   └── icons/
├── src/
│   ├── app/
│   │   ├── (public)/
│   │   ├── (auth)/
│   │   ├── buyer/
│   │   ├── supplier/
│   │   ├── admin/
│   │   ├── api/                 # only where a route handler is appropriate
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── components/
│   │   ├── ui/
│   │   ├── navigation/
│   │   ├── listings/
│   │   └── forms/
│   ├── features/
│   │   ├── auth/
│   │   ├── categories/
│   │   ├── listings/
│   │   ├── organizations/
│   │   └── rfqs/
│   ├── lib/
│   │   ├── supabase/client.ts
│   │   ├── supabase/server.ts
│   │   ├── auth/permissions.ts
│   │   ├── validation/
│   │   └── utils/
│   └── types/
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   ├── seed.sql
│   └── tests/                   # database/RLS checks
├── tests/
│   ├── e2e/
│   └── fixtures/
└── docs/
    ├── PRODUCT_SPEC.md
    └── BUILD_PLAN.md
```

## Phase 0 — Confirm local tools and create app
Ask Claude to check installed Node, pnpm, Git, and Docker. If missing, give the user exact OS-specific install steps and wait; do not make global/system changes. Scaffold Next.js with TypeScript, App Router, ESLint, Tailwind, and `src/`. Add scripts, formatting, `.env.example`, `.gitignore`, and a minimal landing page. Initialize Supabase CLI in the project. Confirm the app runs locally.

**Accept when:** `pnpm dev` serves the landing page; `pnpm lint` and `pnpm typecheck` work; no secrets exist in Git.

## Phase 1 — Visual shell and public browse experience
Build responsive navigation/footer, home, categories, listing cards, listing detail, supplier profile, and search/filter UI using fictional seed content. Implement no fake trust claims. Use accessible forms and empty/loading/error states. Start with a clearly labeled demo-data adapter if DB is not ready.

**Accept when:** pages are navigable on mobile/desktop; category and filters change results; metadata and not-found states exist.

## Phase 2 — Database foundation and permissions
Create migrations for profiles, organizations, membership, categories, listings, images, RFQs, quotes/messages, and audit events. Add constraints, indexes, seeded categories and fictional demo records. Enable RLS and implement/test policies for anonymous, buyer, supplier, and admin access. Add generated TypeScript DB types.

**Accept when:** the migrations and seed recreate the local schema/data; RLS tests prove users cannot read or modify another buyer/supplier's private records.

## Phase 2A — Admin management
Added at the owner's request before Phase 3. Admin area at `/admin` with its own sign-in: listings and images, suppliers and members, categories, RFQ support and the audit log. Permissions are enforced in server actions and in the database.

**Accept when:** an admin can do everything in the admin column of the role matrix; other roles are refused by the server and the database; status, ownership and membership changes record who, when, what and why.

## Phase 2B — Public pages from the database, and combined buyer/supplier users
Added at the owner's request. Home, search, category, listing and supplier pages read published records from the local database. One person can buy and supply, but never send an RFQ to their own company.

**Accept when:** an admin change to a published listing shows publicly at once; unpublished and suspended content, including pictures, is not reachable; combined-role tests pass.

## Phase 3 — Authentication and role onboarding
Sign-up intent (buyer or supplier) only decides the first page shown. Let a person use both dashboards, with a clear switch between them.

Also: let supplier owners manage their members by invitation, with confirmed email addresses. Replace the admin-only sign-in with the shared one.

Implement sign up, sign in, sign out, password reset, session refresh, profiles, buyer onboarding, supplier organization onboarding, and pending admin review. A user selects buyer or supplier intent; supplier approval is separate from account creation. Do not let users self-assign admin.

**Accept when:** sessions survive refresh; role-specific routes redirect correctly; unauthorized access is denied server-side and by RLS.

## Phase 4 — Supplier listings and moderation
Build supplier listing CRUD, image upload to local Supabase Storage, draft/submitted/approved/rejected/archived states, and admin review with reason. Only approved listings are public. Check ownership on every server mutation.

**Accept when:** supplier A cannot edit supplier B's listing; public pages hide non-approved listings; invalid uploads and fields are rejected.

## Phase 5 — Buyer RFQs and supplier quotes
Build RFQ form and separate buyer and supplier dashboards on top of `src/features/rfqs/service.ts`. Store destination, requested quantity, target timeline, buyer message, status, and timestamps. Route only to the listing owner. Add quote response details and a private conversation timeline with authorization checks.

**Accept when:** a buyer can create and track an RFQ; only intended supplier and authorized buyer/admin can see it; supplier response updates the buyer view.

## Phase 6 — Quality, security, and launch readiness (still local)
Add unit/component and Playwright flows for browse, auth, supplier submission/approval, listing publication, RFQ, and permission denial. Add validation, rate limiting strategy, accessibility review, SEO, error boundaries, logs, backup/export notes, privacy/terms draft placeholders for human/legal review, and production environment guide. Do not deploy until the user explicitly asks.

**Accept when:** lint, typecheck, tests, and production build pass; documented local setup works from a clean checkout; secrets and private data checks pass.

## Phase 7 — Search engine basics
From section 10 of `docs/BLUEPRINT.md`, without a database change: titles, descriptions, canonical links and sharing previews, `sitemap.xml`, `robots.txt`, breadcrumbs, links to subcategories, structured data, and rules for what is indexed.

**Accept when:** representative pages have their own title, description, heading and canonical link; the sitemap holds only eligible public addresses; searches and filters are not indexed; structured data matches the page.

## Phase 8 — Claim links, approval date and old addresses
An admin invites the owner of a company that has none, with a single-use link. Supplier profiles show when the company was approved. A changed address of a listing, category or company redirects to the present one.

**Accept when:** only the invited, confirmed address can claim, once, and the company keeps its id, listings, requests and date; the link is stored only as a hash and appears in no log; redirects never reveal a page that is not public.

## Phase 9 — Supplier applications and public profiles
From the owner's brief of 2026-12-23. It includes favorites and follows from Phase 10.

- A supplier signs up with the company email, confirms it, and fills in a private draft: company, registration number, country, contact person and phone, with optional address, description, links, photos, certificates, awards, license and documents.
- Draft, pending review, changes requested, approved, rejected and suspended states, with a preview, a list of what is missing, and a message from the administrator.
- Approval sets the date and opens the seller tools. Each listing still needs its own approval.
- Public supplier page with what the supplier asked to show and an administrator approved. Buyers can save, follow and ask for a quote.
- An administrator can require a business license for new applications.

**Accept when:** an unconfirmed email cannot apply; drafts, pending companies, licenses, contact details and unapproved files are private in the pages and in the API; the license rule leaves open applications alone; an approved company cannot publish a listing by itself; a company an administrator prepared is claimed without a second company or moved records.

## Phase 10 — In-app notifications
A Notifications page with an unread count. Followers hear about a supplier's new product. Buyers hear about replies, quotes and status changes by an administrator. Suppliers hear about requests, buyer messages, status changes and decisions on listings. Owners also hear about decisions on the company, its files and links.

**Accept when:** a product is announced to a follower once; nobody can read, create or change another person's notifications, administrators included; no message text, price or reason is in a notification; opening the record marks it as read; someone who leaves a company loses its notifications.

## Phase 11 — Articles and search text
Articles at `/insights` that administrators write, preview, publish, unpublish, archive and restore, with a cover, byline, categories and an optional supplier. Optional search titles and descriptions for articles, products, suppliers and categories.

**Accept when:** only published articles and their covers can be read, in the pages and in the API; pasted code never reaches a page; an old address of a published article leads to the new one; only an administrator with a code can write articles or search text; an article about a supplier is announced to a follower once.

## Phase 12 — Admin workspace
Built before phases 9 to 11 at the owner's request. A sidebar and phone menu, an overview with real figures, what is waiting and recent activity, search and filters on every list, each company's listings and quote requests on its page, and a read-only page of accounts.

**Accept when:** every figure is counted from the database; lists can be searched and filtered; only an administrator with a code can search people; the pages work on a phone and with a keyboard.

## Phase 13 — Analytics
First-party counts at `/admin/analytics`: visits, searches, machine and supplier views, the way to a quote request, and supplier replies, for a chosen period.

**Accept when:** every figure comes from the database and its rule is on the page; no personal data is stored; only an administrator with a code can read it; details older than 90 days become daily totals.

### Product editor (after Phase 13)
Built 2026-12-23 at the owner's request: tabs in the listing form, features, and specifications in sections with an HTML view.

### Supplier directory
Built 2026-12-23, public since 2026-12-25. `/suppliers` lists the approved companies. Before, that address was a 404: only `/suppliers/[slug]` existed and nothing linked to the list.

### Same-product warning
Built 2026-12-23, public since 2026-12-25. A supplier, or an administrator adding for that supplier, is warned before saving a product the company already has, and can save it anyway.

### Suppliers worldwide
Built 2026-12-24 at the owner's request. Companies from any country can join, no country is preselected, and search knows every country name. See `docs/DECISIONS.md`.

### Account emails through Brevo
Connected 2026-12-24 with `scripts/connect-email.sh`. Still open: a password-reset test from the live site.

## Instructions for Claude Code sessions
- Start each phase by inspecting the current project and restating scope. Do not overwrite existing work.
- Do not run `pnpm db:reset` without the owner's agreement; add a migration and run `pnpm supabase migration up`.
- Implement only one phase per session unless the user explicitly requests several.
- If a product detail is missing, use the spec's assumptions and record it in `docs/DECISIONS.md`; ask only when it blocks a safe/correct implementation.
- At phase end, run relevant checks and show results. Update this plan with status and next phase.
- Never connect a production project, publish, or send supplier/buyer communications without explicit instruction.

## First prompt to paste into Claude Code

```text
Read CLAUDE.md, README.md, docs/PRODUCT_SPEC.md, and docs/BUILD_PLAN.md. We are starting Phase 0 only. First inspect the project folder and local tool versions. Do not install global tools or change system settings. If a prerequisite is missing, tell me exactly what to install for my OS and stop before changing the machine. Otherwise scaffold the local Next.js + TypeScript + App Router + Tailwind application, add Supabase CLI project configuration for local development, environment example, lint/typecheck scripts, and a minimal accessible SourcingMachines landing page. Do not create hosted services or deploy. Use current official documentation for setup. Then run the Phase 0 checks, list files changed, give me exact commands to start the app and local Supabase, and update the phase status in docs/BUILD_PLAN.md. Do not begin Phase 1.
```

