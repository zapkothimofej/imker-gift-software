#!/bin/sh
# Use the production Clerk instance only for account provisioning on this Mac.
set -eu
cd "$(dirname "$0")/.."
if [ "${1:-}" = provision ]; then
  key=$(security find-generic-password -s "Imkerjournal Clerk Production" -a imker.thimofej.de -w)
  case "$key" in
    sk_live_*) export CLERK_SECRET_KEY="$key" ;;
    *) echo "Clerk-Produktionsschlüssel fehlt" >&2; exit 1 ;;
  esac
fi
exec node --env-file=.env.local scripts/beta-seats.mjs "$@"
