import { branchLabel } from "../analysis/attributes.ts";
import type { BreakdownName } from "../analysis/breakdown.ts";
import type { Report } from "./report.ts";

function placeholders(prefix: "project" | "branch" | "login") {
  const names = new Map<string, string>();
  return (name: string) => {
    const existing = names.get(name);
    if (existing) return existing;
    const label = `${prefix}-${names.size + 1}`;
    names.set(name, label);
    return label;
  };
}

export function redact(report: Report): Report {
  const projectNumber = placeholders("project");
  const project = (label: string) => projectNumber(report.projectAliases.get(label) ?? label);
  const branch = placeholders("branch");
  const branchNumber = (label: string, ref: string) => branch(branchLabel(label, ref));
  const author = placeholders("login");
  // Branch rows come first, but project numbers follow the project totals.
  for (const row of report.breakdowns.find((b) => b.name === "project")?.rows ?? []) {
    if (row.kind === "key") project(row.label);
  }
  const labels: Record<
    BreakdownName,
    ((key: string, missingProject?: boolean) => string) | undefined
  > = {
    project,
    branch: (key, missingProject) => {
      const slash = key.indexOf("/");
      const prefix = key.slice(0, slash);
      const label = missingProject ? prefix : project(prefix);
      return branchLabel(label, branchNumber(label, key.slice(slash + 1)));
    },
    author,
    actor: undefined,
    target: undefined,
    machine: undefined,
  };

  // Allocate in descending CPU order before visiting switches and fixes.
  const breakdowns = report.breakdowns.map(({ name, rows }) => {
    const label = labels[name];
    return {
      name,
      rows: rows.map((row) =>
        label && row.kind === "key" ? { ...row, label: label(row.label, row.missingProject) } : row,
      ),
    };
  });

  return {
    ...report,
    projectAliases: new Map<string, string>(),
    scope: report.scope === undefined ? undefined : "team",
    breakdowns,
    failedOrCanceled: { ...report.failedOrCanceled, uids: [] },
    superseded: { ...report.superseded, uids: [] },
    machineSwitches: report.machineSwitches.map((move) => ({
      ...move,
      project: project(move.project),
      projectKey: project(move.projectKey),
      uid: "",
    })),
    fixes: report.fixes.map((fix) => {
      switch (fix.kind) {
        case "pullRequestOnly":
          return fix;
        case "ignoreCommand":
          return { ...fix, config: { logins: fix.config.logins.map(author) } };
        case "deploymentEnabled":
          return {
            ...fix,
            config: {
              project: project(fix.config.project),
              branches: fix.config.branches.map((ref) =>
                branchNumber(project(fix.config.project), ref),
              ),
            },
          };
        case "buildMachine":
          return { ...fix, config: { ...fix.config, project: project(fix.config.project) } };
        default: {
          const _exhaustive: never = fix;
          return _exhaustive;
        }
      }
    }),
  };
}
