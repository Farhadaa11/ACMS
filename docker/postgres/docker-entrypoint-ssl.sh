#!/usr/bin/env bash
set -Eeuo pipefail
TLS_DIR=/var/lib/postgresql/tls
install -d -o postgres -g postgres -m 0700 "$TLS_DIR"
if [[ ! -s "$TLS_DIR/server.crt" || ! -s "$TLS_DIR/server.key" ]]; then
  rm -f "$TLS_DIR/server.crt" "$TLS_DIR/server.key"
  openssl req -new -x509 -nodes -days 825 -subj '/CN=acms-postgres' \
    -addext 'subjectAltName=DNS:db,DNS:localhost,IP:127.0.0.1' \
    -keyout "$TLS_DIR/server.key" -out "$TLS_DIR/server.crt"
  chown postgres:postgres "$TLS_DIR/server.crt" "$TLS_DIR/server.key"
  chmod 0644 "$TLS_DIR/server.crt"
  chmod 0600 "$TLS_DIR/server.key"
fi
exec /usr/local/bin/docker-entrypoint.sh "$@"
