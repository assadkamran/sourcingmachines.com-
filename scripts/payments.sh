#!/usr/bin/env bash
# Chooses how people pay in the LOCAL copy: not at all, with pretend payments, or with
# Stripe's test cards. No real money is possible: a live key is refused here, in the app
# and in the database.
# Usage: pnpm payments off|pretend|stripe     Restart the app afterwards.
#        pnpm payments listen                 Brings Stripe's messages to the local app.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
choice="${1:-}"
image=stripe/stripe-cli:v1.57.0
value() { sed -n "s/^$1=//p" .env.local | tail -1 | tr -d "\"' \r"; }
database() { docker exec -i supabase_db_sourcingmachines psql -U postgres -q -v ON_ERROR_STOP=1; }

stripe_key() {
  STRIPE_API_KEY="$(value STRIPE_SECRET_KEY)"
  export STRIPE_API_KEY
  case "$STRIPE_API_KEY" in
    sk_test_* | rk_test_*) ;;
    "")
      echo "Stopped: there is no STRIPE_SECRET_KEY in .env.local." >&2
      exit 1
      ;;
    *)
      echo "Stopped: the Stripe key is not a test key. It must start with sk_test_." >&2
      exit 1
      ;;
  esac
}

case "$choice" in
  off)
    provider=off secret=
    ;;
  pretend)
    provider=pretend secret="$(value PAYMENTS_PRETEND_SECRET)"
    if [ -z "$secret" ]; then
      secret="$(openssl rand -hex 32)"
      printf '\n# Server-only. Signs pretend payments. Made by scripts/payments.sh.\nPAYMENTS_PRETEND_SECRET=%s\n' "$secret" >>.env.local
    fi
    ;;
  stripe)
    stripe_key
    provider=stripe_test
    # The secret that signs the messages of "listen". It stays the same.
    secret="$(docker run --rm -e STRIPE_API_KEY "$image" listen --print-secret 2>/dev/null | grep -oE 'whsec_[A-Za-z0-9]+' | head -1 || true)"
    if [ -z "$secret" ]; then
      echo "Stopped: Stripe did not accept the key." >&2
      exit 1
    fi
    ;;
  listen)
    stripe_key
    exec docker run --rm --init --network host -e STRIPE_API_KEY "$image" listen \
      --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,charge.refunded,refund.failed \
      --forward-to "http://127.0.0.1:${PORT:-3400}/api/payments/events"
    ;;
  *)
    echo "Usage: pnpm payments off|pretend|stripe|listen" >&2
    exit 1
    ;;
esac

# The name of the container is fixed: this never reaches the public site's database.
# The secret goes through standard input, so it is not in the list of processes.
echo "update private.payment_settings set provider = '$provider', secret = nullif('$secret', '');" | database
sed -i '/^PAYMENTS_PROVIDER=/d' .env.local
[ "$choice" = off ] || echo "PAYMENTS_PROVIDER=$choice" >>.env.local
echo "Payments are now: $choice. Restart the app to use the change."
[ "$choice" != stripe ] || echo "Also keep this running while you test: pnpm payments listen"
