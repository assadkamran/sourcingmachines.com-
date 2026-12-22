#!/usr/bin/env bash
# For an administrator who lost their phone. Removes the authenticator app from the
# account and signs it out everywhere. The next sign-in sets up a new app.
# Usage: pnpm admin:reset-code person@example.com
# Make sure who is asking first: this removes the second step.
set -euo pipefail
email="${1:?Usage: pnpm admin:reset-code person@example.com}"
result="$(docker exec -i supabase_db_sourcingmachines psql -U postgres -qAt -v ON_ERROR_STOP=1 -v email="$email" <<'SQL'
begin;
create temp table target on commit drop as
  select u.id from auth.users u join private.admins a on a.user_id = u.id where lower(u.email) = lower(:'email');
delete from auth.mfa_factors where user_id in (select id from target);
delete from auth.sessions where user_id in (select id from target);
select 'done' from (select private.log_event('admin', id, 'code_reset', '{}') from target) logged;
commit;
SQL
)"
if [ "$result" = "done" ]; then
  echo "$email must set up an authenticator app at the next sign-in."
else
  echo "Nothing changed. No administrator has this address." >&2
  exit 1
fi
