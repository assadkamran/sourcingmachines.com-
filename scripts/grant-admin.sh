#!/usr/bin/env bash
# Makes an existing account an administrator of the LOCAL database.
# Usage: pnpm admin:grant person@example.com
# Run on the server. The website has no way to do this.
set -euo pipefail
email="${1:?Usage: pnpm admin:grant person@example.com}"
result="$(docker exec -i supabase_db_sourcingmachines psql -U postgres -qAt -v ON_ERROR_STOP=1 -v email="$email" <<'SQL'
insert into private.admins (user_id)
select id from auth.users u where lower(u.email) = lower(:'email')
  and not exists (select 1 from public.organization_members m where m.user_id = u.id)
returning 'granted';
SQL
)"
if [ "$result" = "granted" ]; then
  echo "$email is now an administrator."
else
  echo "Nothing changed. The account must exist and must not belong to a supplier company." >&2
  exit 1
fi
