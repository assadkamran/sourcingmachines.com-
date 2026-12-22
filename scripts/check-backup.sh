#!/usr/bin/env bash
# Proves that a backup can be restored, in a separate throwaway database.
# The real local database is only read, for its version.
# Usage: pnpm db:backup:check FOLDER
set -euo pipefail
folder="$(cd "${1:?Usage: pnpm db:backup:check FOLDER}" && pwd)"
(cd "$folder" && sha256sum --check --quiet checksums.txt) && echo "Files are intact."
image="$(docker inspect -f '{{.Config.Image}}' supabase_db_sourcingmachines)"
name="sourcingmachines_backup_check_$$"
trap 'docker rm -f -v "$name" >/dev/null 2>&1 || true' EXIT
# No network and no published port.
docker run -d --name "$name" --network none -e POSTGRES_PASSWORD=check "$image" >/dev/null
for _ in $(seq 60); do
  docker exec "$name" pg_isready -q -h 127.0.0.1 -U supabase_admin && break
  sleep 1
done
docker exec -e PGPASSWORD=check "$name" psql -q -h 127.0.0.1 -U supabase_admin -d postgres -c "create database restored" >/dev/null
# Most roles exist already in a new database, so "already exists" is expected here.
# A role that is really missing makes the next step fail.
docker exec -i -e PGPASSWORD=check "$name" psql -q -h 127.0.0.1 -U supabase_admin -d postgres <"$folder/roles.sql" >/dev/null 2>&1
docker exec -i -e PGPASSWORD=check "$name" pg_restore -h 127.0.0.1 -U supabase_admin -d restored --exit-on-error <"$folder/database.dump"
docker exec -i -e PGPASSWORD=check "$name" psql -h 127.0.0.1 -U supabase_admin -d restored -At -v ON_ERROR_STOP=1 <<'SQL'
select 'accounts ' || (select count(*) from auth.users) || ', suppliers ' || (select count(*) from public.organizations)
  || ', listings ' || (select count(*) from public.listings) || ', quote requests ' || (select count(*) from public.rfqs)
  || ', messages ' || (select count(*) from public.rfq_messages) || ', audit entries ' || (select count(*) from public.admin_audit_events)
  || ', access rules ' || (select count(*) from pg_policies where schemaname in ('public', 'storage'));
SQL
echo "Photo files: $(tar -tzf "$folder/files.tar.gz" | grep -vc '/$' || true)"
echo "The backup can be restored."
