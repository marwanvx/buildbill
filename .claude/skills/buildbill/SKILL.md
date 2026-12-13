---
name: buildbill
description: Start or continue building buildbill, the read-only CLI that shows where a team's Vercel Build CPU bill went (repo ~/buildbill). Use when the owner runs /buildbill, says "continue buildbill", "build buildbill", "next milestone", or asks about the Vercel bill project.
---

# buildbill: start or continue

The project lives in `~/buildbill`. Everything an agent needs is in the repo; this skill is the entry point.
The owner wants results, not questions: decide what follows from the plan, ask only for taste, money, or anything
public or irreversible (creating the GitHub repo, making it public, publishing to npm, launch posts).

## 1. Preflight (fix silently what is missing)
One script, repair what fails:
- `cd ~/buildbill && git status -sb` && git pull --ff-only (github.com/marwanvx/buildbill, public); `git config user.email` is the GitHub noreply address.
- Node >= 22 (`node --version`), pnpm, `typescript-language-server --version`; Claude Code plugin
  `typescript-lsp@claude-plugins-official` enabled (`claude plugin list`).
- Project skills restored: `npx skills install` (skills-lock.json); OpenSpec CLI: `npx -y @fission-ai/openspec@latest --version`.
- After m0 task 1.1: `pnpm install --frozen-lockfile`; after 2.1: `pnpm oracle:fetch`.
- Agents: see maintainer.md "Who builds" for which agent takes work today; check `~/.local/bin/agent-usage` for Codex limits.

## 2. Orient and work
Read AGENTS.md, CONTRIBUTING.md, docs/ORACLE.md, then this skill's `maintainer.md` (agents, briefs, machine rules) and
`roadmap.md` (done, next). `openspec list` shows the active change; work its next unchecked task through agents,
one PR per task, `pnpm ci:all` before each merge. Skills: openspec-* (plan and apply), tdd, vitest, tsdown,
typescript-best-practices.

## 3. Keep the docs true (every session, not only at the end)
When anything you touch shows a doc is stale or wrong (a version, a command, a field, a rule, a number), rewrite that
doc in place in the same PR. Docs state only what is true now: delete superseded text, no "previously", no dated
history, no changelog in docs (CHANGELOG.md holds released changes only). One home per fact; elsewhere link to it.
A lesson that would have saved time becomes one line in AGENTS.md "Rules learned" (project) or maintainer.md
(machine and workflow); rewrite an existing line rather than adding a near-duplicate.

## 4. Stop (the owner never has to ask)
When a task group closes, a change archives, or this chat was compacted: finish or cleanly stop the current task,
update roadmap.md (done, next; delete finished detail), apply section 3, commit, push. Report in a few lines (done,
numbers, next; no menus). The last line is exactly:
**Next: open a new chat and type `/buildbill`.**
