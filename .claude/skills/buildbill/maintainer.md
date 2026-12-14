# buildbill maintainer workflow (owner's machine and agents)

## Who builds (owner's limits; rewrite when the owner changes the plan)
- Codex builds: `codex exec -m gpt-6.3-astra -c model_reasoning_effort="medium"` (exact id in "Codex" below). Claude
  (Opus) plans, briefs, checks and merges, and saves its own limit: no hands-on work an agent can do. When Codex hits
  its limit, Claude continues with Sonnet subagents.

## Work loop
- Next work: roadmap.md and `openspec list`. Per task: brief one fresh agent, check, PR with auto-merge
  (`gh pr create --title "<conventional commit>" --body ...` + `gh pr merge --auto --squash --delete-branch`; `--fill`
  titles a branch with a merge commit by its name, and that title becomes the squash commit on main). main is protected: no direct pushes, even for admins.
  Required checks: the 9 `ci (<os>, node <n>)` jobs. A PR touching only root *.md, openspec/, .claude/ or .agents/
  passes them in seconds (ci.yml skips the steps, never the job); docs/ always runs the full CI. Add each new CI job with
  `gh api -X PUT repos/marwanvx/buildbill/branches/main/protection` (keep the existing settings in the payload).
- main requires branches up to date: parallel PRs turn BEHIND after each merge; `gh pr update-branch <n>` (a merge
  commit, no force-push) and the auto-merge proceeds. Two PRs ticking adjacent tasks.md lines conflict: merge and tick both.
- Stacked PRs: auto-merge only on a PR whose base is already on main, else the top PR merges first and swallows its
  bases. After a squash merge, merge origin/main into a branch whose base predates it with a plain merge (`-X ours`
  reverts main's newer hunks), then check `git diff origin/main --stat` shows only the task's files.
- Force-push is denied by the permission system: never rebase a pushed branch. Merge origin/main into it, or push
  the rebased work to a new branch and close the old PR. Briefs say so.
- Two agents in parallel slots conflict on tasks.md, AGENTS.md, docs/ARCHITECTURE.md and the lockfile: the lead merges
  origin/main into the later PR, resolves, runs `pnpm install --frozen-lockfile` and `pnpm ci:all`, then pushes.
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
- Codex reads AGENTS.md and the skills in .agents/skills automatically. Codex worktrees need the main repo's .git
  in `writable_roots` to commit.
- Check `~/.local/bin/agent-usage` before launching; "out of credits" needs a top-up, not a wait.
- Codex's workspace-write sandbox blocks localhost (msw-backed tests fail there) and cannot write a slot's git index even
  with writable_roots: brief Codex to neither commit nor push; the lead commits, runs `pnpm ci:all` outside the sandbox, pushes.

## Machine rules
- typescript-language-server (bun global) needs a TypeScript 6 next to it (`bun add -g typescript@6`): the project's
  TypeScript 7 has no tsserver.js.
- Agent slots: `~/buildbill-w1`…`w4` git worktrees, reused per task (`git clean -fd && git switch -c <branch> main`);
  pnpm's shared store keeps node_modules cheap. Never two agents in one slot. Parallel agents share one taskset, so vitest timing tests need explicit timeouts.
- Builds and tests on 3 of 4 cores (`taskset -c 0-2,4-6`) so the desktop stays usable.
- Slow home internet: run `pnpm install` and oracle fetches once per slot, not per task; never re-download in a loop.
- Long jobs (cross-OS matrix, drift job) run on GitHub Actions once the repo exists.
