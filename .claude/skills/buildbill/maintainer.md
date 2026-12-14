# buildbill maintainer workflow (owner's machine and agents)

## Who builds (owner's limits; rewrite when the owner changes the plan)
- Codex builds every task, including installs, benchmarks and CI watching. Claude (Opus) plans, briefs, checks and
  merges, and saves its own limit: no hands-on work an agent can do.
- Which agent: run `~/.local/bin/agent-usage` before each launch and obey it, never assume. `codex: AVAILABLE` means
  Codex builds. Sonnet subagents only when it reports Codex at its 5-hour or weekly limit. `has_credits:false` is
  normal (no paid top-up), not a limit.

## Work loop
- Next work: roadmap.md and `openspec list`. Per task: brief one fresh agent, check, PR with auto-merge
  (`gh pr create --title "<conventional commit>" --body ...` + `gh pr merge --auto --squash --delete-branch`; `--fill`
  titles a branch with a merge commit by its name, and that title becomes the squash commit on main). main is protected: no direct pushes, even for admins.
  The four required [CI](../../../CONTRIBUTING.md#ci) checks are `ci (ubuntu-latest, node 22)`,
  `ci (ubuntu-latest, node 24)`, `ci (ubuntu-latest, node 26)` and
  `ci (windows-latest, node 24)`. Ubuntu Node 24 runs shared checks. Coordinate context changes with the lead.
- Strict checks are off. Branches can merge without being up to date with main. Resolve conflicts before merging.
- Hosted macOS runners can queue for 15 minutes, and personal accounts have five concurrent macOS slots.
  Keep macOS off PRs. Pushes to main, weekly runs and manual runs test Ubuntu and Windows on Node 22, 24
  and 26 plus macOS on Node 24. Fix macOS failures on main in a follow-up PR.
- Pass PR bodies with `--body-file`: backticks in an inline body run as shell commands. gh prints a "hint:" block on
  stdout after some commands; read state with `gh api repos/marwanvx/buildbill/pulls/<n> -q ...`. Two PRs ticking adjacent tasks.md lines conflict: merge and tick both.
- Stacked PRs: auto-merge only on a PR whose base is already on main, else the top PR merges first and swallows its
  bases. After a squash merge, merge origin/main into a branch whose base predates it with a plain merge (`-X ours`
  reverts main's newer hunks), then check `git diff origin/main --stat` shows only the task's files.
- Force-push is denied by the permission system: never rebase a pushed branch. Merge origin/main into it, or push
  the rebased work to a new branch and close the old PR. Briefs say so.
- Two agents in parallel slots conflict on tasks.md, AGENTS.md, docs/ARCHITECTURE.md and the lockfile: the lead merges
  origin/main into the later PR, resolves, runs `pnpm install --frozen-lockfile` and `pnpm ci:all`, then pushes.
- A PR that turns conflicting loses its auto-merge and gets no CI run: after pushing the merge, re-run
  `gh pr merge <n> --auto --squash --delete-branch` (slot detached first); if checks still do not start, push an empty commit.
- Parallel agents on one OpenSpec change write the same delta spec files, README demo and tasks.md: after the first
  PR lands, one integrator agent merges main into the rest one PR at a time (combine deltas, regenerate the demo, ci:all).
- Headless sessions (`claude -p`) cannot edit files under `.claude/`: the next interactive session applies any
  roadmap/maintainer edits they report.
- Brief: task id and text, spec scenario(s), files to read, the oracle source to port (docs/ORACLE.md row), done
  criteria, verification command, a cap ("at most ~60 tool calls, batch commands"). Report: at most 15 lines plus
  every deviation, surprising oracle behaviour and open risk in full.
- Check depth: read in full what no test reaches (auth file handling, secret paths, money math, contract script);
  for the rest read the diff stat, public API and deviations.
- Commits: Conventional Commits, one task each, no AI attribution. Git identity: marwanvx, GitHub noreply email.

## Codex
- Model: GPT-6.3 Astra, effort medium. Id: `gpt-6.3-astra` (probe OK on codex-cli 0.177.4, 2026-12-13).
- Codex reads AGENTS.md and the skills in .agents/skills automatically.
- Launch (owner's rule: no sandbox, full access and internet, its own slot):
  `codex exec -m gpt-6.3-astra -c model_reasoning_effort="medium" --dangerously-bypass-approvals-and-sandbox -C ~/buildbill-wN -o <last.md> - < brief.md`.
  Codex installs, runs `pnpm ci:all`, commits and pushes its branch itself (never force-push, never touch another slot
  or ~/buildbill); the lead reviews the diff and opens the PR with auto-merge. A sandboxed Codex has no DNS and no localhost
  bind (msw tests fail with EPERM): never run it sandboxed.

## Machine rules
- typescript-language-server (bun global) needs a TypeScript 6 next to it (`bun add -g typescript@6`): the project's
  TypeScript 7 has no tsserver.js.
- `gh pr merge --delete-branch` that merges at once deletes a branch checked out in a slot and the slot's worktree with it: detach the slot first (`git switch --detach`), or recreate it with `git worktree add --detach`.
- Agent slots: `~/buildbill-w1`…`w5` git worktrees, reused per task (`git clean -fd && git switch -c <branch> main`);
  pnpm's shared store keeps node_modules cheap. Never two agents in one slot. Parallel agents share one taskset, so vitest timing tests need explicit timeouts.
- Builds and tests on 3 of 4 cores (`taskset -c 0-2,4-6`) so the desktop stays usable.
- Slow home internet: run `pnpm install` and oracle fetches once per slot, not per task; never re-download in a loop.
- Long jobs (cross-OS matrix, drift job) run on GitHub Actions once the repo exists.
