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

old="$(readlink "$base/current" || true)"
ln -sfn "$release" "$base/current"
systemctl restart sourcingmachines-preview
for _ in $(seq 20); do
  if curl -fs -o /dev/null http://127.0.0.1:3402/; then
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
