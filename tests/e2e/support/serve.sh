#!/usr/bin/env bash
# Production build on 3410, and the same build without a database on 3411.
set -euo pipefail
cd "$(dirname "$0")/../../.."
set -a
. ./.env.local
set +a
# The tests never talk to Stripe. See support/payments.ts for the database side.
export PAYMENTS_PROVIDER=pretend STRIPE_SECRET_KEY=
export ADMIN_ENABLED=true HOSTNAME=127.0.0.1
pnpm build
for name in normal no-database; do
  target=".next/e2e/$name"
  rm -rf "$target"
  mkdir -p "$target"
  cp -a .next/standalone/. "$target/"
  cp -a .next/static "$target/.next/"
  cp -a public "$target/"
done
# The address is fixed into the build, so replace it in this copy. Nothing listens on port 3499.
grep -rlF "$NEXT_PUBLIC_SUPABASE_URL" .next/e2e/no-database --include=*.js --include=*.env* --include=.env* --exclude-dir=node_modules |
  xargs sed -i "s#$NEXT_PUBLIC_SUPABASE_URL#http://127.0.0.1:3499#g"
trap 'kill $(jobs -p) 2>/dev/null' EXIT TERM INT
(cd .next/e2e/no-database && NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3499 PORT=3411 exec node server.js) &
(cd .next/e2e/normal && PORT=3410 exec node server.js) &
wait
