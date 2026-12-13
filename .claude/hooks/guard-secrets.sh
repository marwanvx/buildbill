#!/usr/bin/env bash
# PreToolUse: block secrets (env files, Vercel CLI auth file) and hand edits of the lockfile; exit 2 = refuse.
in=$(cat)
p=$(jq -r '.tool_input.file_path // .tool_input.command // empty' <<<"$in")
if grep -qE '(^|/)\.env($|\.)|com\.vercel\.cli|/auth\.json' <<<"$p"; then
  echo "blocked: secrets file (use fixtures or VERCEL_TOKEN in tests)" >&2; exit 2
fi
t=$(jq -r '.tool_name // empty' <<<"$in")
if [[ "$t" =~ ^(Edit|Write|MultiEdit)$ && "$p" == *pnpm-lock.yaml ]]; then
  echo "blocked: change dependencies with pnpm, never edit the lockfile by hand" >&2; exit 2
fi
exit 0
