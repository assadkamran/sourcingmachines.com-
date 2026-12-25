# Claude Code project instructions

## Product
Build SourcingMachines.com: a responsive, worldwide B2B marketplace that connects machinery buyers with suppliers from any country. It discovers products and creates RFQs. Since 2026-12-23 the owner also wants a checkout for chosen fixed-price products, with SourcingMachines as the seller: follow `docs/CHECKOUT_PLAN.md` and its stages.

## How to work
- Read `README.md`, `docs/PRODUCT_SPEC.md`, and `docs/BUILD_PLAN.md` before editing.
- Work only on the phase the user asked for. If asked to continue, implement the next incomplete phase.
- Before each phase, summarize intended files and decisions. After it, report changed files, local commands run, results, and blockers.
- Ask before adding paid services, sending messages, using real supplier/buyer data, or connecting a hosted production database.
- Keep the app runnable locally at each milestone. Do not claim a feature works unless you ran its relevant check.
- Use small, reviewable changes. Update docs when behavior or setup changes.

## Technical rules
- Use Next.js App Router, TypeScript, Tailwind CSS, Supabase, and Zod. Follow current official docs where APIs have changed.
- Keep server-only secrets on the server. Never expose a Supabase secret/service-role key in client code or commit environment files.
- Treat all browser input as untrusted. Validate server-side with Zod.
- Enable RLS on every exposed table. Add least-privilege policies and verify buyer, supplier, and admin access separately. Do not rely on hiding UI controls for authorization.
- Follow the role matrix in `docs/PRODUCT_SPEC.md`. Visitors read only approved listings and public supplier fields. Supplier members manage listings and RFQs only for their own organizations; only supplier owners manage the company profile and members. Buyers access only their own profile, RFQs and conversations. Admin actions require a trusted server-side role check.
- Admins are provisioned on the server, never through sign-up or the website. Nobody may approve a company they belong to, or its listings.
- Admin changes to listing ownership, listing status, supplier status, membership or RFQ status must record the admin, time, action and reason. Keep the audit log append-only.
- A listing's supplier (owner) is separate from the user who created or last edited it.
- Do not run `pnpm db:reset` unless the user asks. It erases local data. Apply new migrations with `pnpm supabase migration up`.
- Leave `ADMIN_ENABLED` unset on public servers until the user asks to open the admin area there.
- Store image files in Supabase Storage; validate type and size. Keep listing image metadata in PostgreSQL.
- Use migrations for schema and RLS changes. Seed only clearly fictional demo data.
- Support loading, empty, error, and success states. Make forms keyboard accessible and responsive.
- Take no real payment, and connect no payment service, before the owner approves that stage of `docs/CHECKOUT_PLAN.md`. Only a signed message of the payment service makes an order paid or refunded. Admin changes to selling details and orders need a reason in the audit log.
- Do not add escrow, supplier ranking claims, fake certifications, or fabricated trust badges.
- Use semantic HTML and clear labels. Prefer server components; use client components only for interaction that needs them.

## Definition of done for a phase
- Phase acceptance criteria are met.
- Typecheck, lint, and tests relevant to the change pass (create the scripts if absent).
- No secrets or real personal data are committed.
- The local setup and the phase status in `docs/BUILD_PLAN.md` are updated.

