#!/usr/bin/env bash
# Saves the LOCAL database and the uploaded photos. Changes nothing.
# Usage: pnpm db:backup [folder]     default: ~/sourcingmachines-backups
# The result holds accounts, addresses and conversations: keep it private.
set -euo pipefail
umask 077
target="${1:-$HOME/sourcingmachines-backups}/$(date -u +%Y%m%d-%H%M%S)"
mkdir -p "$target"
trap 'echo "The backup failed. Do not rely on $target" >&2' ERR
docker exec supabase_db_sourcingmachines pg_dump -U supabase_admin -Fc postgres >"$target/database.dump"
# The roles the access rules refer to, without their passwords.
docker exec supabase_db_sourcingmachines pg_dumpall -U supabase_admin --roles-only --no-role-passwords >"$target/roles.sql"
docker exec supabase_storage_sourcingmachines tar -C /mnt -cf - . | gzip >"$target/files.tar.gz"
(cd "$target" && sha256sum database.dump roles.sql files.tar.gz >checksums.txt)
trap - ERR
du -sh "$target"
echo "Check it with: pnpm db:backup:check $target"
