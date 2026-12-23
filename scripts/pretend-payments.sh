#!/usr/bin/env bash
# Turns buying with pretend payments on or off in the LOCAL copy. No money is involved.
# Usage: pnpm payments:pretend on|off     Restart the app afterwards.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
choice="${1:-}"
case "$choice" in on | off) ;; *)
  echo "Usage: pnpm payments:pretend on|off" >&2
  exit 1
  ;;
esac
name=PAYMENTS_PRETEND_SECRET
secret="$(sed -n "s/^$name=//p" .env.local)"
if [ "$choice" = on ] && [ -z "$secret" ]; then
  secret="$(openssl rand -hex 32)"
  printf '\n# Server-only. Signs pretend payments. Made by scripts/pretend-payments.sh.\n%s=%s\n' "$name" "$secret" >>.env.local
fi
# The name of the container is fixed: this never reaches the public site's database.
# The secret goes through standard input, so it is not in the list of processes.
if [ "$choice" = on ]; then
  echo "update private.payment_settings set provider = 'pretend', secret = '$secret';"
else
  sed -i "/^$name=/d; /Made by scripts\/pretend-payments.sh/d" .env.local
  echo "update private.payment_settings set provider = 'off', secret = null;"
fi | docker exec -i supabase_db_sourcingmachines psql -U postgres -q -v ON_ERROR_STOP=1
echo "Pretend payments are $choice. Restart the app to use the change."
