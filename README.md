# SourcingMachines.com

Worldwide B2B machinery sourcing marketplace. Suppliers from any country can join. Buyers discover machinery and send quote requests; approved suppliers manage company profiles and listings; administrators review suppliers, listings, and enquiries.

## MVP scope

- Public category, search, listing, and supplier pages
- Buyer and supplier registration with role-aware dashboards
- Supplier onboarding and admin approval
- Supplier-managed machinery listings, images, and availability
- Buyer requests for quotation (RFQs), supplier responses, and status tracking
- Admin moderation and basic audit trail
- Local-first development with a local Supabase stack

The first release is a lead-generation marketplace. A checkout for chosen fixed-price products is being built in stages and works only with pretend payments or test cards on a local copy; see `docs/CHECKOUT_PLAN.md`. The site takes no payment and does not calculate shipping or promise supplier verification beyond the checks explicitly recorded by the admin.

## Recommended stack

- Next.js App Router + React + TypeScript
- Tailwind CSS for responsive styling
- Supabase: local PostgreSQL, Auth, and Storage; SQL migrations and Row Level Security (RLS)
- Zod for validating form and API input
- React Hook Form for longer forms
- Playwright for key browser flows, pgTAP for database rules
- pnpm, ESLint, Prettier, Git

Use the current stable releases when scaffolding. Keep Supabase schema and policies in versioned migrations. Never put a service-role key in browser code.

## Start here

1. Read `CLAUDE.md`, `docs/PRODUCT_SPEC.md`, and the newer brief in `docs/BLUEPRINT.md` with `docs/GAP_ANALYSIS.md`.
2. Follow `docs/BUILD_PLAN.md` one phase at a time.
3. Start Claude Code in this project directory and paste the prompt at the end of `docs/BUILD_PLAN.md`.
4. Build and verify locally before considering any hosted deployment.

## Local setup

Prerequisites: Node.js 24 or later, pnpm, Git, and Docker.

```bash
pnpm install
pnpm supabase start
cp .env.example .env.local   # then fill in the values from `pnpm supabase status`
pnpm dev                     # http://127.0.0.1:3400
```

On this server the app and Supabase listen on localhost only. To open them from your computer, use an SSH tunnel:

```bash
ssh -L 3400:127.0.0.1:3400 -L 54321:127.0.0.1:54321 -L 54323:127.0.0.1:54323 -L 54324:127.0.0.1:54324 root@SERVER
```

Then open http://localhost:3400 (app) or http://localhost:54323 (Supabase Studio).

### Accounts and email

Create an account at http://localhost:3400/auth/sign-up. Local Supabase sends no real email: open http://localhost:54324 to read the confirmation and password messages.

Notifications about listing decisions and supplier replies wait in the database until a small program delivers them to the same local inbox. Keep it running in a second terminal:

```bash
pnpm mail:local          # add --once to deliver what is waiting and stop
```

It cannot send real email. Changes to the auth settings or email templates need `pnpm supabase stop` and `pnpm supabase start`, which keep the data.

| Page | For |
| --- | --- |
| `/account` | Profile, password, company invitations |
| `/suppliers` | Approved suppliers in alphabetical order, with the number of published machines |
| `/insights` | Published articles. Write them at `/admin/articles` |
| `/account/notifications` | What happened to your requests, listings and followed suppliers |
| `/buyer/dashboard` | Your latest quote requests |
| `/buyer/rfqs`, `/buyer/rfqs/[id]` | All requests you sent; read, reply, mark as negotiating, close or cancel |
| `/supplier/rfqs`, `/supplier/rfqs/[id]` | Requests your approved companies received; reply and send quotes |
| `/buyer/suppliers` | Suppliers you saved or follow, and their newest machinery |
| `/supplier/onboarding` | Start a supplier application |
| `/supplier/claim` | Take over a company an administrator prepared, with a claim link |
| `/supplier/dashboard` | Your companies and requests received |
| `/supplier/company/[id]` | The application, photos, documents, links and people of a company, with a preview |
| `/supplier/listings` | Add, edit and submit listings of your approved companies |

### Admin area

`/admin` works only when `ADMIN_ENABLED=true` is set for the running app; otherwise it returns 404. The preview site has it on since 2026-12-23.

1. Open Supabase Studio, then **Authentication > Users > Add user**, and create your account with a strong password and **Auto Confirm User** on.
2. On the server, run `pnpm admin:grant you@example.com`.
3. Sign in at http://localhost:3400/auth/sign-in. The first time, scan the picture with an authenticator app and enter its code; after that, every admin sign-in asks for a code. Then `/admin` opens. If the phone is lost, run `pnpm admin:reset-code you@example.com`. Uploaded images load through the site, so port 54321 is not needed for them.

Review an application under **Suppliers**: the **Application** tab has the private details and files, and the **Profile** tab the decision. **Application settings** on the list of suppliers can make a business license required.

To hand a prepared company to its supplier, open it under **Suppliers** and use **Invite the owner**. The link is shown once, lasts 14 days and works only for the email address you enter. The site does not email it, so send it yourself.

Database commands (local Supabase must be running):

| Command | What it does |
| --- | --- |
| `pnpm db:reset` | **Erase** the local database, then rebuild it from `supabase/migrations` and `supabase/seed.sql` |
| `pnpm supabase migration up` | Apply new migrations and keep the data |
| `pnpm admin:grant EMAIL` | Make an existing account an administrator |
| `pnpm admin:reset-code EMAIL` | Remove a lost authenticator app from an admin account |
| `pnpm payments pretend` | Buying in the local copy with pretend payments; `stripe` for test cards, `off` to stop. Restart the app after it |
| `pnpm payments listen` | Bring Stripe's test messages to the local app. Keep it running |
| `pnpm db:backup` | Save the database and photos to `~/sourcingmachines-backups` |
| `pnpm db:backup:check FOLDER` | Prove a backup can be restored, in a throwaway database |
| `pnpm db:restore FOLDER` | Replace the local database with a backup. Asks first and keeps the old one |
| `pnpm db:test` | Run the access tests in `supabase/tests` |
| `pnpm db:types` | Regenerate `src/types/database.ts` after a schema change |

### Browser tests

```bash
pnpm exec playwright install chromium   # once
pnpm test:e2e
```

This builds the site, starts it on ports 3410 and 3411, and tests sign-up, quote requests, onboarding, review, admin codes, accessibility, phone width and a missing database. It needs local Supabase and refuses any other address. Test records are marked `e2e-…@probe.test` and `e2e-probe-…`; only those are removed afterwards. It does not touch `pnpm dev`.

Checks: `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm build`. Stop Supabase with `pnpm supabase stop`.

Use only local Supabase credentials during local development. Never commit `.env.local`.

## Project layout

See `docs/BUILD_PLAN.md` for the proposed complete layout. Add folders as their phase begins; avoid empty abstractions and premature microservices.

## Public pages so far

The homepage, `/machines`, `/machines/[slug]`, `/categories/[slug]` and `/suppliers/[slug]` read published records from the local Supabase database, so `pnpm supabase start` must have run. Nothing is cached, so admin changes show at once. Search matches a keyword, and results can be filtered by category, condition, manufacturer, province and price visibility.

`/machines/[slug]/request-quote` is the quote request form; it needs a signed-in account. About, Contact, Privacy and Terms are short pages. Privacy and Terms are placeholders awaiting legal review.

`/sitemap.xml` and `/robots.txt` are made by the app. The sitemap leaves out demo records, so it holds only fixed pages and categories until real listings and articles exist. The public address is set in `src/lib/seo.ts`.

Product assumptions and technical choices are recorded in `docs/DECISIONS.md`.

## Public demo site

https://sourcingmachines.com and https://preview.sourcingmachines.com show the same app and database: a deploy or data change appears on both. `www` redirects to the main address. The site runs on this server with its own database and fictional demo data. On the server, as root:

```bash
bash scripts/preview-database.sh   # start it, or apply new migrations
bash scripts/deploy-preview.sh     # build and publish; rolls back if it does not start
bash scripts/connect-email.sh      # save the Brevo login after a test email; then run preview-database.sh
```

New accounts are open there since 2026-12-25, set by `SIGN_UP_OPEN` in `scripts/preview-database.sh`. Payments are off. Brevo is connected since 2026-12-24 and sends confirmation and password emails only. Changed settings restart the database, so the site has no data for about a minute. The two test accounts and the administrator are in `/root/.sourcingmachines-preview-accounts`.

`/admin` is on, set by `/etc/systemd/system/sourcingmachines-preview.service.d/admin.conf`. To close it, delete that file, then run `systemctl daemon-reload` and `systemctl restart sourcingmachines-preview`. `pnpm admin:grant` and `pnpm admin:reset-code` change only the local database, not the preview.
