#!/usr/bin/env bash
set -euo pipefail

# Respaldo en caliente de SQLite (modo WAL) con verificación PRAGMA quick_check
DB_PATH="${DB_PATH:-/var/www/atennto/data/atennto.db}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/atennto}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

if ! command -v sqlite3 >/dev/null 2>&1; then
  echo "[ATENNTO BACKUP] Error: sqlite3 no está instalado (sudo apt install -y sqlite3)." >&2
  exit 1
fi

if [ ! -f "$DB_PATH" ]; then
  echo "[ATENNTO BACKUP] Error: No se encontró la base de datos en $DB_PATH." >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"

TIMESTAMP="$(date +%F_%H%M%S)"
BACKUP_FILE="${BACKUP_DIR}/atennto_${TIMESTAMP}.db"
TMP_FILE="${BACKUP_FILE}.tmp"

rm -f "$TMP_FILE"

# Copia consistente en caliente sin detener PM2 ni bloquear lecturas/escrituras WAL
sqlite3 "$DB_PATH" ".timeout 10000" ".backup '${TMP_FILE}'"

# Verificación de integridad sobre la copia recién generada
INTEGRITY="$(sqlite3 "$TMP_FILE" "PRAGMA quick_check;")"
if [ "$INTEGRITY" != "ok" ]; then
  echo "[ATENNTO BACKUP] Error: PRAGMA quick_check falló en ${TMP_FILE}: ${INTEGRITY}" >&2
  rm -f "$TMP_FILE"
  exit 1
fi

mv "$TMP_FILE" "$BACKUP_FILE"
chmod 600 "$BACKUP_FILE"

# Compactar y truncar el archivo -wal en vivo tras el respaldo verificado para evitar crecimiento indefinido en disco
sqlite3 "$DB_PATH" ".timeout 10000" "PRAGMA wal_checkpoint(TRUNCATE);" >/dev/null || true

# Limpieza de respaldos antiguos según política de retención
find "$BACKUP_DIR" -maxdepth 1 -type f -name "atennto_*.db" -mtime "+${RETENTION_DAYS}" -delete

echo "[ATENNTO BACKUP] OK: ${BACKUP_FILE} verificado (PRAGMA quick_check = ok) y WAL truncado."
