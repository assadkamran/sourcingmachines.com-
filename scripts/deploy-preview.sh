#!/usr/bin/env bash
# Builds the app and publishes it to the public preview site.
# Run as root on the server. Earlier releases are kept for rollback.
set -euo pipefail
cd "$(dirname "$0")/.."
base=/opt/sourcingmachines-preview
release="$base/releases/$(date -u +%Y%m%d%H%M%S)"

# The address is baked in at build time, and .env.local points at the development
# database on this server. The preview must not use it. It has its own database, made
# by scripts/preview-database.sh.
set -a
. /opt/sourcingmachines-preview-db/site.env
set +a
# Payments are for the development copy only. Empty wins over .env.local.
export PAYMENTS_PROVIDER= PAYMENTS_PRETEND_SECRET= STRIPE_SECRET_KEY=
case "${NEXT_PUBLIC_SUPABASE_URL:-}" in
  http://127.0.0.1:55321) ;;
  "" | *127.0.0.1* | *localhost*)
    echo "Stopped: this would connect the public preview to the local development database." >&2
    echo "Run scripts/preview-database.sh first." >&2
    exit 1
    ;;
esac

pnpm build
mkdir -p "$release"
cp -a .next/standalone/. "$release/"
find "$release" -maxdepth 1 -name '.env*' -delete
mkdir -p "$release/.next"
cp -a .next/static "$release/.next/static"
cp -a public "$release/public"
chown -R root:root "$release"
chmod -R u=rwX,go=rX "$release"

# The app cannot write to its release. It keeps resized photos and page shells in
# /var/cache, in a folder per release so nothing old is shown after an update.
# The service may write there because of CacheDirectory= in its cache.conf.
cache=/var/cache/sourcingmachines-preview
id="$(basename "$release")"
install -d -o smpreview -g smpreview -m 750 \
  "$cache" "$cache/$id" "$cache/$id/cache" "$cache/$id/route-cache"
rm -rf "$release/.next/cache" "$release/.next/server/route-cache"
ln -s "$cache/$id/cache" "$release/.next/cache"
ln -s "$cache/$id/route-cache" "$release/.next/server/route-cache"

old="$(readlink "$base/current" || true)"
ln -sfn "$release" "$base/current"
systemctl restart sourcingmachines-preview
for _ in $(seq 20); do
  if curl -fs -o /dev/null http://127.0.0.1:3402/; then
    # Saved copies are remade when needed. Keep this release's and the previous one's.
    find "$cache" -mindepth 1 -maxdepth 1 -type d -name '20*' \
      ! -name "$id" ! -name "$(basename "${old:-none}")" -exec rm -rf {} +
    echo "Preview updated: $release"
    exit 0
  fi
  sleep 1
done
echo "The new release did not start." >&2
if [ -n "$old" ]; then
  ln -sfn "$old" "$base/current"
  systemctl restart sourcingmachines-preview
  echo "Rolled back to $old" >&2
fi
exit 1
