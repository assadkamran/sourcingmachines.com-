#!/usr/bin/env bash
# Puts a backup in place of the LOCAL database. The current database is not deleted:
# it stays on the server under another name, so this can be undone.
# Usage: pnpm db:restore FOLDER
set -euo pipefail
folder="$(cd "${1:?Usage: pnpm db:restore FOLDER}" && pwd)"
db="${RESTORE_CONTAINER:-supabase_db_sourcingmachines}" # changed only to test this script
stamp="$(date -u +%Y%m%d_%H%M%S)"
old="before_restore_$stamp"

(cd "$folder" && sha256sum --check --quiet checksums.txt)
echo "This replaces the local database with the backup in $folder."
echo "Everything added since that backup will no longer show on the site."
read -r -p 'Type "restore" to continue: ' answer
[ "$answer" = "restore" ] || { echo "Nothing changed."; exit 1; }

run() { docker exec -i "$db" psql -q -U supabase_admin -d template1 -v ON_ERROR_STOP=1 "$@"; }

# Restore next to the current database first. If this fails, nothing has changed.
docker exec -i "$db" psql -q -U supabase_admin -d template1 <"$folder/roles.sql" >/dev/null 2>&1
run -c "create database restoring_$stamp owner postgres"
docker exec -i "$db" pg_restore -U supabase_admin -d "restoring_$stamp" --exit-on-error <"$folder/database.dump"

services=()
if [ -z "${RESTORE_CONTAINER:-}" ]; then
  while read -r name; do services+=("$name"); done < <(docker ps --format '{{.Names}}' | grep '_sourcingmachines$' | grep -v "^$db$")
  # Files are only added. Extra ones do no harm.
  gunzip -c "$folder/files.tar.gz" | docker exec -i supabase_storage_sourcingmachines tar -C /mnt -xf -
  docker stop "${services[@]}" >/dev/null
fi
run <<SQL
select pg_terminate_backend(pid) from pg_stat_activity where datname = 'postgres' \g /dev/null
-- Settings kept per database, which a dump leaves out.
select format('alter database restoring_$stamp set %I = %L', split_part(x, '=', 1), substr(x, strpos(x, '=') + 1))
from pg_db_role_setting s join pg_database d on d.oid = s.setdatabase, unnest(s.setconfig) x
where d.datname = 'postgres' and s.setrole = 0 \gexec
alter database postgres rename to $old;
alter database restoring_$stamp rename to postgres;
-- Rights on the database itself, also left out of a dump. Same as a new Supabase one.
select format('grant create on database postgres to %I', rolname) from pg_roles
where rolname in ('supabase_storage_admin', 'supabase_etl_admin', 'dashboard_user') \gexec
SQL
[ "${#services[@]}" -eq 0 ] || docker start "${services[@]}" >/dev/null
echo "Restored. The previous database is kept as $old."
