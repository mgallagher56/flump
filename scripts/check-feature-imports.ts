import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "@typescript/typescript6";

export type FeatureMap = Readonly<Record<string, ReadonlyArray<string>>>;

export const WEB_FEATURES: FeatureMap = {
  accounts: ["feedback", "mortgage"],
  "ai-connections": ["plus", "sign-in"],
  "ai-set-up": ["ai-connections", "imports", "intro", "onboarding", "plus", "sign-in"],
  "app-colours": [],
  "auto-sign-out": [],
  ask: ["plus"],
  budget: ["housing"],
  business: ["invites", "plus", "sign-in"],
  charts: [],
  "clear-view": [],
  dashboard: [
    "accounts",
    "ai-connections",
    "ai-set-up",
    "home-charts",
    "household",
    "intro",
    "plans",
    "plus",
    "savings",
    "settings",
    "snapshot",
    "tax",
  ],
  debt: ["accounts", "charts", "feedback"],
  email: [],
  example: ["signed-out"],
  feedback: [],
  "home-charts": ["savings", "take-home"],
  household: ["accounts", "invites", "sign-in"],
  housing: [],
  imports: ["accounts", "budget", "settings", "tax"],
  intro: ["ask", "clear-view"],
  invites: [],
  invoicing: ["intro", "plus"],
  legal: ["settings", "sign-in"],
  mortgage: ["charts"],
  onboarding: ["intro", "mortgage", "settings"],
  pension: ["accounts", "feedback"],
  plans: ["budget", "plus"],
  plus: ["home-charts", "invites", "sign-in"],
  retirement: ["charts", "household", "intro"],
  "rollout-admin": [],
  savings: ["accounts", "charts", "feedback"],
  "send-feedback": ["feedback", "invites", "tax"],
  settings: [
    "ai-connections",
    "app-colours",
    "ask",
    "auto-sign-out",
    "feedback",
    "household",
    "intro",
    "plus",
    "sign-in",
    "tax",
    "view-access",
  ],
  "sign-in": ["auto-sign-out", "split-costs"],
  "signed-out": [],
  snapshot: ["accounts", "charts", "household"],
  "split-costs": [],
  "take-home": [],
  tax: ["ask", "feedback", "plus"],
  "view-access": ["clear-view", "household", "invites", "sign-in"],
  "year-plan": ["plans", "plus"],
  "your-year": ["charts", "snapshot"],
};

export const PHONE_FEATURES: FeatureMap = {
  "account-data": [],
  accounts: ["check-in"],
  "ai-connections": [],
  "ai-set-up": ["plus"],
  "app-update": [],
  budget: ["accounts", "check-in"],
  "check-in": ["intro"],
  "clear-view": [],
  debt: ["accounts", "check-in"],
  home: ["check-in"],
  intro: [],
  invoicing: ["tax"],
  mortgage: ["accounts", "check-in"],
  offline: [],
  onboarding: [],
  pay: ["intro"],
  pension: ["accounts", "check-in"],
  plus: [],
  receipts: [],
  reminders: [],
  retirement: ["check-in"],
  savings: ["accounts", "check-in"],
  settings: [],
  support: [],
  tax: ["intro"],
};

const APPS = [
  { name: "WEB_FEATURES", dir: "apps/web/app/features", alias: "~/features/", map: WEB_FEATURES },
  { name: "PHONE_FEATURES", dir: "apps/mobile/src/features", alias: null, map: PHONE_FEATURES },
] as const;

const GLOB = /\bimport\.meta\.glob\b[^"'`]*(["'`])([^"'`]+)\1/g;
const SOURCE = /\.tsx?$/;
const TEST = /(?:TestData|\.(?:test|spec|stories|states))\.tsx?$/;

export function importedFeatures(
  file: string,
  source: string,
  alias: string | null,
): Array<{ feature: string; line: number }> {
  const own = file.split("/")[0];
  const imports = ts.preProcessFile(source, true, true).importedFiles;
  const globs = [...source.matchAll(GLOB)].map((match) => ({
    pos: match.index,
    fileName: match[2] ?? "",
  }));
  return [...imports, ...globs].flatMap(({ pos, fileName }) => {
    const target =
      alias !== null && fileName.startsWith(alias)
        ? join("features", fileName.slice(alias.length))
        : fileName.startsWith(".")
          ? join("features", dirname(file), fileName)
          : "";
    const [folder, feature] = target.split("/");
    return folder !== "features" || !feature || feature === own
      ? []
      : [{ feature, line: source.slice(0, pos).split("\n").length }];
  });
}

export function findCycle(map: FeatureMap): Array<string> | null {
  const done = new Set<string>();
  const visit = (name: string, path: ReadonlyArray<string>): Array<string> | null => {
    if (path.includes(name)) {
      return [...path.slice(path.indexOf(name)), name];
    }
    if (done.has(name)) {
      return null;
    }
    for (const next of map[name] ?? []) {
      const cycle = visit(next, [...path, name]);
      if (cycle) {
        return cycle;
      }
    }
    done.add(name);
    return null;
  };
  for (const name of Object.keys(map)) {
    const cycle = visit(name, []);
    if (cycle) {
      return cycle;
    }
  }
  return null;
}

export function checkFeatures(
  mapName: string,
  map: FeatureMap,
  folders: ReadonlyArray<string>,
  files: ReadonlyArray<{ file: string; source: string }>,
  alias: string | null,
): Array<string> {
  const problems: Array<string> = [];
  const used = new Set<string>();
  for (const folder of folders) {
    if (!map[folder]) {
      problems.push(`${folder} has no line in ${mapName}: add it with the features it may import.`);
    }
  }
  for (const { file, source } of files) {
    const own = file.split("/")[0] ?? "";
    for (const { feature, line } of importedFeatures(file, source, alias)) {
      used.add(`${own} ${feature}`);
      if (map[own] && !map[own].includes(feature)) {
        problems.push(
          `${file}:${line} imports ${feature}, which ${mapName} does not allow for ${own}. Move what both need to a shared folder, or add ${feature} to ${own}'s line and say why in the pull request.`,
        );
      }
    }
  }
  for (const [name, allowed] of Object.entries(map)) {
    if (!folders.includes(name)) {
      problems.push(`${mapName} names ${name}, which has no folder: take its line out.`);
    }
    for (const feature of allowed) {
      if (!used.has(`${name} ${feature}`)) {
        problems.push(
          `${mapName} lets ${name} import ${feature}, which it no longer does: remove it.`,
        );
      }
    }
  }
  const cycle = findCycle(map);
  if (cycle) {
    problems.push(
      `${mapName} goes in a circle: ${cycle.join(" > ")}. Break it by moving what is shared.`,
    );
  }
  return problems;
}

export function checkApps(root: string): Array<string> {
  return APPS.flatMap(({ name, dir, alias, map }) => {
    const base = resolve(root, dir);
    if (!existsSync(base)) {
      return [`${dir} is missing: point check-feature-imports at the features folder.`];
    }
    const entries = readdirSync(base, { recursive: true, withFileTypes: true });
    const folders = entries
      .filter((entry) => entry.isDirectory() && entry.parentPath === base)
      .map((entry) => entry.name);
    const files = entries
      .filter((entry) => entry.isFile() && SOURCE.test(entry.name) && !TEST.test(entry.name))
      .map((entry) => join(entry.parentPath, entry.name))
      .map((path) => ({ file: relative(base, path), source: readFileSync(path, "utf8") }))
      .filter(({ file }) => file.includes("/"));
    return checkFeatures(name, map, folders, files, alias).map((problem) => `${dir}: ${problem}`);
  });
}

if (import.meta.main) {
  const problems = checkApps(resolve(import.meta.dir, ".."));
  for (const problem of problems) {
    console.error(`FAIL ${problem}`);
  }
  if (problems.length > 0) {
    process.exit(1);
  }
  console.log("check-feature-imports: OK");
}
