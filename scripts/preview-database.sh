#!/usr/bin/env bash
# Starts the preview site's own Supabase in Docker, apart from the development one.
# Run as root on the server. The first run creates it with the fictional demo data;
# later runs apply new migrations and keep the data.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
home=/opt/sourcingmachines-preview-db
# Whether people can create accounts. The owner opened this on 2026-12-25. To close it, set
# false, run this script and then scripts/deploy-preview.sh.
export SIGN_UP_OPEN=true
mkdir -p "$home/supabase"
if [ ! -f "$home/keys.env" ]; then
  {
    echo "PREVIEW_JWT_SECRET=$(openssl rand -hex 32)"
    echo "PREVIEW_PUBLISHABLE_KEY=sb_publishable_$(openssl rand -hex 16)"
    echo "PREVIEW_SECRET_KEY=sb_secret_$(openssl rand -hex 24)"
  } >"$home/keys.env"
fi
set -a
. "$home/keys.env"
set +a
rm -rf "$home/supabase/migrations" "$home/supabase/templates"
cp -r supabase/migrations supabase/templates supabase/seed.sql "$home/supabase/"
# Supabase reads the email texts as another user. They hold no secrets, and only root
# can open the folder above them.
chmod 644 "$home"/supabase/templates/*.html

# Written by scripts/connect-email.sh. Without it no email can be sent.
if [ -f "$home/smtp.env" ]; then
  set -a
  . "$home/smtp.env"
  set +a
fi
# The development settings, with another name, other ports and own keys.
python3 scripts/preview-config.py "$home/supabase/config.jsonc.new"
# A running Supabase keeps its old settings, so stop it when they changed. The data
# stays. The site cannot read its database for about a minute.
settings="$({ cat "$home/supabase/config.jsonc.new"; cat "$home/smtp.env" 2>/dev/null || true; } | sha256sum)"
if [ -f "$home/supabase/config.jsonc" ] && [ "$settings" != "$(cat "$home/settings.sha256" 2>/dev/null)" ]; then
  echo "The settings changed. Restarting the preview database."
  pnpm -s supabase --workdir "$home" stop >"$home/start.log" 2>&1
fi
mv "$home/supabase/config.jsonc.new" "$home/supabase/config.jsonc"

pnpm -s supabase --workdir "$home" start >"$home/start.log" 2>&1 || {
  echo "The preview database did not start. See $home/start.log" >&2
  exit 1
}
echo "$settings" >"$home/settings.sha256"
pnpm -s supabase --workdir "$home" migration up >>"$home/start.log" 2>&1
{
  echo "NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:55321"
  echo "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$PREVIEW_PUBLISHABLE_KEY"
  [ "$SIGN_UP_OPEN" = true ] || echo "NEXT_PUBLIC_SIGN_UP_CLOSED=true"
} >"$home/site.env"
echo "The preview database is running on 127.0.0.1:55321."
