#!/usr/bin/env bash
# Starts the preview site's own Supabase in Docker, apart from the development one.
# Run as root on the server. The first run creates it with the fictional demo data;
# later runs apply new migrations and keep the data.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
home=/opt/sourcingmachines-preview-db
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

# The development settings, with another name, other ports and own keys. New
# accounts are closed: there is no email service to confirm them.
python3 - "$home/supabase/config.jsonc" <<'PY'
import re, sys
text = open("supabase/config.jsonc").read()
def change(old, new):
    global text
    if text.count(old) != 1:
        sys.exit(f"Expected exactly one: {old}")
    text = text.replace(old, new)
change('"project_id": "sourcingmachines"', '"project_id": "sourcingmachines-preview"')
change('"site_url": "http://localhost:3400"', '"site_url": "https://preview.sourcingmachines.com",\n    "jwt_secret": "env(PREVIEW_JWT_SECRET)",\n    "publishable_key": "env(PREVIEW_PUBLISHABLE_KEY)",\n    "secret_key": "env(PREVIEW_SECRET_KEY)"')
change('"additional_redirect_urls": ["http://127.0.0.1:3400"]', '"additional_redirect_urls": []')
change('"enable_signup": true', '"enable_signup": false')
for port in (54320, 54321, 54322, 54323, 54324, 54327, 54329):
    text = re.sub(rf'^(\s*"[a-z_]*port": ){port}\b', rf"\g<1>{port + 1000}", text, flags=re.M)
text = text.replace('"inspector_port": 8083', '"inspector_port": 8093')
for part in ("realtime", "studio", "local_smtp", "edge_runtime", "analytics"):
    text, n = re.subn(rf'(\n  "{part}": \{{\n(?:\s*//.*\n)*\s*"enabled": )true', r"\1false", text)
    if n != 1:
        sys.exit(f"Could not switch off {part}")
open(sys.argv[1], "w").write(text)
PY

pnpm -s supabase --workdir "$home" start >"$home/start.log" 2>&1 || {
  echo "The preview database did not start. See $home/start.log" >&2
  exit 1
}
pnpm -s supabase --workdir "$home" migration up >>"$home/start.log" 2>&1
{
  echo "NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:55321"
  echo "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$PREVIEW_PUBLISHABLE_KEY"
  echo "NEXT_PUBLIC_SIGN_UP_CLOSED=true"
} >"$home/site.env"
echo "The preview database is running on 127.0.0.1:55321."
