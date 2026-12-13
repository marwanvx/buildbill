#!/usr/bin/env bash
# PostToolUse: after an edit to a .ts file, run Biome on it and typecheck; exit 2 feeds errors back to the agent.
f=$(jq -r '.tool_input.file_path // empty')
[[ "$f" == *.ts || "$f" == *.mts ]] || exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0
[ -x node_modules/.bin/biome ] || exit 0   # tooling not installed yet (before m0 task 1.2)
out=$(node_modules/.bin/biome check --write "$f" 2>&1) || { echo "$out" >&2; exit 2; }
out=$(node_modules/.bin/tsc --noEmit -p . 2>&1) || { echo "$out" | head -40 >&2; exit 2; }
exit 0
