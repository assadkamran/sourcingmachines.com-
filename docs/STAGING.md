# Staging setup

Not started. Nothing here has been run. The preview site has its own private database on this server with demo data (see `docs/DECISIONS.md`), and the local database is for development only. This page is for a hosted project.

## Decide first

1. **Plan and region.** The Supabase free plan allows two active projects, pauses a project after one week without activity, and includes no automatic backups (checked 2026-12-22). That is enough for testing. Check current prices before choosing a paid plan.
2. **Email sender.** Supabase's built-in sender only delivers to members of your Supabase team, at two messages an hour. Anyone else needs a custom SMTP service, with a sending domain verified through DNS records in Cloudflare. This may be a paid service.
3. **Who may open staging.** Sign-up is open to anyone who can reach the site. Put a password or Cloudflare Access in front of it.
4. **Data.** Use fictional records only. Privacy and Terms are still placeholders, so do not collect real people's details.

## What to have ready

| Item | Where it goes |
| --- | --- |
| Project reference and database password | Used by the CLI only. Keep in a password manager |
| Project URL and publishable key | Build environment: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| SMTP host, user and password | Supabase dashboard only |
| Staging address, such as `https://staging.sourcingmachines.com` | Supabase Auth site URL, DNS and nginx |

The app does not use the secret (service-role) key. Do not put it on the server.

## Steps

1. Create a new, empty Supabase project for staging. Keep production separate.
2. `pnpm supabase login`, then `pnpm supabase link --project-ref REF`.
3. `pnpm supabase db push --remote --dry-run`. Read the list, then run it without `--dry-run`. This applies the migrations: tables, access rules and the private image bucket. Commands without `--remote` only touch the local database.
4. Demo records: `pnpm supabase db push --remote --include-seed`, on the empty project only.
5. Auth settings, matching `supabase/config.jsonc`: authenticator app (TOTP) codes on, email confirmation on, 10-character passwords, secure password change on, and the staging address as site URL. `pnpm supabase config diff` shows differences. **Do not push the file unchanged**: its site URL is `localhost`.
6. Copy `supabase/templates/*.html` and their subjects into the dashboard's email templates. The default templates do not work with this app's confirmation page.
7. Set up SMTP and its hourly limit, then test sign-up and password reset with an outside address.
8. Create the first admin account through the site, confirm it, then add it in the dashboard's SQL editor: `insert into private.admins (user_id) select id from auth.users where email = '...';`
9. Build with both `NEXT_PUBLIC_` values set for that command. They are fixed into the build, and any value left out is taken from `.env.local`. Leave `ADMIN_ENABLED` unset until the owner decides to open the admin area there.
10. Check as a visitor, buyer, supplier and admin before sharing the address.

`scripts/deploy-preview.sh` uses the preview database on this server and stops if a build would use the development one.

## Before real users

- **Sign-in limits:** our own limits per visitor are in `src/lib/rate-limit.ts`. Supabase still sees one IP address for everyone, so raise its shared limits in the dashboard. Check that the last address in `X-Forwarded-For` is the visitor's behind the real proxy.
- **Email notifications:** `scripts/send-local-mail.mjs` only reaches the local inbox. Staging needs a sender that reads `private.email_outbox` with the chosen email service.
- **Backups:** the local scripts do not work on a hosted project. Choose a plan with backups and test a restore.
- Final Privacy and Terms, and a rule for how long data is kept.
