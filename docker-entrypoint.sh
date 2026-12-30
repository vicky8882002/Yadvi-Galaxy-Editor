#!/bin/sh
set -e

DATA_DIR="${YADVI_DATA_DIR:-/app/data}"
VAULT_DIR="${YADVI_VAULT_DIR:-/app/tmp_vault}"

# Ensure required persistent directories and nested backup folders exist.
mkdir -p "$DATA_DIR" "$DATA_DIR/backups" "$DATA_DIR/backups/archive" "$VAULT_DIR" 2>/dev/null || true

# When running as root in Docker/Compose/Coolify/VPS, automatically repair ownership
# and permissions on mounted volumes/bind-mounts before dropping to non-root `node`.
if [ "$(id -u)" = "0" ]; then
  if command -v id >/dev/null 2>&1 && id node >/dev/null 2>&1; then
    for DIR in "$DATA_DIR" "$VAULT_DIR"; do
      if [ -d "$DIR" ]; then
        chown -R node:node "$DIR" 2>/dev/null || true
        chmod -R u+rwX,g+rwX "$DIR" 2>/dev/null || true
      fi
    done
    if command -v su-exec >/dev/null 2>&1; then
      exec su-exec node "$@"
    fi
  fi
fi

# Fallback if already running as non-root (e.g., restricted container platforms)
for DIR in "$DATA_DIR" "$DATA_DIR/backups" "$DATA_DIR/backups/archive" "$VAULT_DIR"; do
  if [ -d "$DIR" ] && [ ! -w "$DIR" ]; then
    chmod u+rwX,g+rwX "$DIR" 2>/dev/null || true
  fi
done

exec "$@"
