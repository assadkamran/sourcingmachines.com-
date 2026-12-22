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

Next: the owner's decisions in `docs/SECURITY.md`, then staging, which is not started; see `docs/STAGING.md`. Technical choices are recorded in `docs/DECISIONS.md`.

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

