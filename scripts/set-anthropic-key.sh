#!/usr/bin/env bash
# Stores the Anthropic API key as a secret of the production dashboard
# (themejs-app), for theme suggestions. The key is typed here, hidden, and
# goes only to Anthropic (to check it) and to Cloudflare. It is never printed,
# written to a file, put on a command line or saved in shell history.
#
#   npm run secret:anthropic
#
# Or paste it from the clipboard instead of typing it (macOS):
#   pbpaste | npm run secret:anthropic
#
# This only stores the key. Suggestions stay off until SUGGEST_MODE is set to
# "claude" in apps/web/wrangler.jsonc (env.production) and the dashboard is
# deployed again.

set -euo pipefail
set +x

MODEL="claude-opus-5-5"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [ -t 0 ]; then
  printf "Anthropic API key (hidden as you type or paste): "
  IFS= read -rs KEY
  printf "\n"
else
  IFS= read -r KEY || true
fi
# Drop spaces and line breaks picked up when copying.
KEY="$(printf '%s' "$KEY" | tr -d '[:space:]')"

if [[ ! "$KEY" =~ ^sk-ant-[A-Za-z0-9_-]{20,}$ ]]; then
  echo "That does not look like an Anthropic API key (they start with sk-ant-). Nothing was stored." >&2
  exit 1
fi

# Checks the key by looking up the model. This reads model details only:
# no tokens are used and nothing is charged.
echo "Checking the key with Anthropic..."
STATUS="$(printf 'x-api-key: %s\n' "$KEY" | curl -sS -o /dev/null -w '%{http_code}' --max-time 30 \
  -H @- -H 'anthropic-version: 2023-06-01' "https://api.anthropic.com/v1/models/$MODEL" || echo "000")"
case "$STATUS" in
  200) echo "The key works, and $MODEL is available to it." ;;
  401) echo "Anthropic refused the key. Check you copied all of it, and that it has not been revoked. Nothing was stored." >&2; exit 1 ;;
  403) echo "The key is valid but not allowed to use the API (check the workspace and billing in the Claude Console). Nothing was stored." >&2; exit 1 ;;
  404) echo "The key works, but $MODEL is not available to it. Nothing was stored." >&2; exit 1 ;;
  000) echo "Anthropic could not be reached. Check your connection and try again. Nothing was stored." >&2; exit 1 ;;
  *) echo "Anthropic answered $STATUS. Nothing was stored." >&2; exit 1 ;;
esac

if [ -t 0 ]; then
  printf "Store it as ANTHROPIC_API_KEY on the production dashboard (themejs-app)? [y/N] "
  read -r OK
  [[ "$OK" =~ ^[Yy]$ ]] || { echo "Nothing was stored."; exit 0; }
fi

cd "$ROOT/apps/web"
printf '%s' "$KEY" | npx --yes wrangler secret put ANTHROPIC_API_KEY --env production
unset KEY

cat <<'EOF'

Stored. Suggestions are still off. To switch them on, tell Claude the key is
set: it changes SUGGEST_MODE to "claude" for production and deploys the
dashboard again. Each account gets 20 suggestions a month (placeholder).
EOF
