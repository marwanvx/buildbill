import type { Fix } from "../analysis/fixes.ts";
import { count, formatCpuMinutes, formatDollars } from "./text.ts";

export function renderFixSnippet(fix: Fix): string {
  switch (fix.kind) {
    case "ignoreCommand": {
      const matches = fix.config.logins
        .map((login) => `[ "$VERCEL_GIT_COMMIT_AUTHOR_LOGIN" = ${shellWord(login)} ]`)
        .join(" || ");
      const ignoreCommand = `[ "$VERCEL_ENV" != "production" ] && { ${matches}; }`;
      return jsonText({ ignoreCommand });
    }
    case "deploymentEnabled": {
      const deploymentEnabled = Object.fromEntries(
        fix.config.branches.map((name) => [name, false]),
      );
      return jsonText({ git: { deploymentEnabled } });
    }
    case "buildMachine":
      return jsonText({
        resourceConfig: { buildMachineSelection: "fixed", buildMachineType: fix.config.machine },
      });
  }
}

function shellWord(login: string): string {
  return `'${login.replaceAll("'", `'"'"'`)}'`;
}

function instruction(fix: Fix): string {
  switch (fix.kind) {
    case "ignoreCommand":
      return "Add to vercel.json, or combine with your existing ignoreCommand";
    case "deploymentEnabled":
      return "Add to vercel.json";
    case "buildMachine":
      return `Project ${jsonText(fix.config.project)} (project settings)`;
  }
}

export function renderFixes(fixes: readonly Fix[]): string[] {
  if (!fixes.length) return ["  none"];
  const lines = fixes.map((fix) => {
    const amount = `${count(fix.builds, "build", "builds")}, ${formatCpuMinutes(fix.cpuMs)} CPU minutes, ${formatDollars(fix.microUsd)}`;
    return `  ${instruction(fix)}: ${renderFixSnippet(fix)} — addresses ${amount}`;
  });
  return [...lines, "  Fixes may overlap. buildbill changes nothing."];
}

function jsonText(value: object | string): string {
  return JSON.stringify(value).replace(
    /\p{Cc}/gu,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}
