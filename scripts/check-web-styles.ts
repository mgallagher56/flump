/**
 * Nothing the web app needs is missing from its stylesheet. The app's Panda config leaves out three
 * kinds of style to keep the sheet every page loads light, and each can go wrong without an error:
 * a colour falls back to nothing, or a component is drawn unstyled. Runs after the apps/web build
 * and reads what was built:
 *
 * - every design token the scripts or stylesheets name (`--colors-primary`) has its value in the
 *   token layer (`optimize.removeUnusedTokens`; the ones Panda cannot see used are named in
 *   apps/web/panda.kept-tokens.ts). A name put together as it runs, `--colors-chart-${role}`,
 *   counts as every token it could be;
 * - no page renders a component whose styles are left out (apps/web/panda.scope.ts), by the list of
 *   modules the visualizer plugin writes beside each build (`stats.html`);
 * - no page renders one of Panda's own elements, by the same list: they are styled by their props,
 *   which are not read (`jsxStyleProps` in apps/web/panda.config.ts).
 *
 *   bun scripts/check-web-styles.ts apps/web/build
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { NOT_IN_WEB_APP } from "../apps/web/panda.scope";

const REPO = resolve(import.meta.dirname, "..");
const UI_SOURCE = "packages/ui/src/";

/** Token CSS variables as the generated `tokens/index.js` names them, without CSS escapes. */
export function tokenVariables(tokensSource: string, toVariable: (path: string) => string) {
  const names = new Set<string>();
  for (const [, path = ""] of tokensSource.matchAll(/"([^"\\]+)":/g)) {
    const name = /^var\((.+)\)$/.exec(toVariable(path))?.[1];
    if (name) {
      names.add(unescapeCss(name));
    }
  }
  return names;
}

const unescapeCss = (name: string) => name.replaceAll("\\", "");

/** The body of `@layer tokens { ... }`, where Panda gives every token it keeps its value. */
export function tokenLayer(css: string): string {
  const start = css.indexOf("@layer tokens{");
  if (start === -1) {
    return "";
  }
  let depth = 0;
  for (let i = css.indexOf("{", start); i < css.length; i++) {
    if (css[i] === "{") {
      depth++;
    } else if (css[i] === "}" && --depth === 0) {
      return css.slice(start, i);
    }
  }
  return css.slice(start);
}

/** The tokens the built files name that the token layer gives no value. */
export function missingTokens(
  tokens: ReadonlySet<string>,
  files: { css: string; js: string },
): Array<string> {
  const declared = new Set(
    [...tokenLayer(files.css).matchAll(/[{;](--(?:[\w-]|\\.)+):/g)].map(([, name = ""]) =>
      unescapeCss(name),
    ),
  );
  const used = new Set(
    [...files.css.matchAll(/var\(\s*(--(?:[\w-]|\\.)+)/g)].map(([, name = ""]) =>
      unescapeCss(name),
    ),
  );
  for (const [name] of files.js.matchAll(/--[a-zA-Z](?:[\w-]|\\{1,2}\.)*/g)) {
    used.add(unescapeCss(name));
  }
  const prefixes = [...files.js.matchAll(/(--[a-zA-Z][\w-]*-)(?:\$\{|["'`]\s*\+)/g)].map(
    ([, prefix = ""]) => prefix,
  );
  return [...tokens]
    .filter((name) => !declared.has(name))
    .filter((name) => used.has(name) || prefixes.some((prefix) => name.startsWith(prefix)))
    .sort();
}

/** The part of the visualizer's data read here. */
interface ModuleData {
  nodeParts: Record<string, { renderedLength: number }>;
  nodeMetas: Record<string, { id: string; moduleParts: Record<string, string> }>;
}

const isModuleData = (data: unknown): data is ModuleData =>
  typeof data === "object" && data !== null && "nodeParts" in data && "nodeMetas" in data;

/** The modules whose code is in a build, from the visualizer's `stats.html`. */
export function renderedModules(statsHtml: string): Array<string> {
  const json = /const data = (\{.*\});?\s*\n/.exec(statsHtml)?.[1];
  if (!json) {
    throw new Error("No module data in stats.html: has rollup-plugin-visualizer changed?");
  }
  const data: unknown = JSON.parse(json);
  if (!isModuleData(data)) {
    throw new Error("Unknown module data in stats.html: has rollup-plugin-visualizer changed?");
  }
  return Object.values(data.nodeMetas)
    .filter((meta) =>
      Object.values(meta.moduleParts).some((part) => data.nodeParts[part]?.renderedLength),
    )
    .map((meta) => meta.id);
}

/** The modules in the build that `leftOut`'s globs (from packages/ui/src) keep out of the styles. */
export function unstyledModules(
  modules: ReadonlyArray<string>,
  leftOut: ReadonlyArray<string>,
): Array<string> {
  const globs = leftOut.map((glob) => new Bun.Glob(glob));
  const found = modules.flatMap((id) => {
    const at = id.indexOf(UI_SOURCE);
    const file = at === -1 ? "" : (id.slice(at + UI_SOURCE.length).split("?")[0] ?? "");
    return file && globs.some((glob) => glob.match(file)) ? [UI_SOURCE + file] : [];
  });
  return [...new Set(found)].sort();
}

/** Panda's own elements (`Box`, `styled.div`) in the build, whose props are not read as styles. */
export const propStyledModules = (modules: ReadonlyArray<string>): Array<string> => [
  ...new Set(
    modules.flatMap(
      (id) => /(?:^|\/)((?:[^/]+\/)?styled-system\/jsx\/[^?]+)/.exec(id)?.slice(1, 2) ?? [],
    ),
  ),
];

/** Panda's generated tokens module. */
interface GeneratedTokens {
  token: { var: (path: string) => string | undefined };
}

const hasTokenVar = (module: unknown): module is GeneratedTokens =>
  typeof module === "object" && module !== null && "token" in module;

if (import.meta.main) {
  const dir = process.argv[2];
  if (!dir) {
    console.error("Usage: bun scripts/check-web-styles.ts <web build dir>");
    process.exit(2);
  }
  const build = resolve(dir);
  const read = (pattern: string) =>
    [...new Bun.Glob(pattern).scanSync(build)]
      .map((file) => readFileSync(join(build, file), "utf8"))
      .join("\n");
  const generated = join(REPO, "apps/web/styled-system/tokens/index.js");
  const generatedTokens: unknown = await import(generated);
  if (!hasTokenVar(generatedTokens)) {
    throw new Error(`No token.var() in ${generated}: run panda codegen`);
  }
  const { token } = generatedTokens;
  const tokens = tokenVariables(readFileSync(generated, "utf8"), (path) => token.var(path) ?? "");
  const files = { css: read("client/**/*.css"), js: read("**/*.js") };
  if (tokens.size === 0 || !tokenLayer(files.css) || !files.js) {
    console.error(`FAIL web styles: no tokens, stylesheet or scripts to check in ${build}`);
    process.exit(1);
  }
  const missing = missingTokens(tokens, files);
  const modules = ["client", "server"].flatMap((side) => {
    const rendered = renderedModules(readFileSync(join(build, side, "stats.html"), "utf8"));
    if (!rendered.some((id) => id.includes(UI_SOURCE))) {
      console.error(
        `FAIL web styles: no ${UI_SOURCE} modules listed in ${build}/${side}/stats.html`,
      );
      process.exit(1);
    }
    return rendered;
  });
  const unstyled = unstyledModules(modules, NOT_IN_WEB_APP);
  for (const name of missing) {
    console.error(`FAIL ${name} is used but has no value: add it to apps/web/panda.kept-tokens.ts`);
  }
  for (const file of unstyled) {
    console.error(
      `FAIL ${file} is on a page but its styles are left out: take it off apps/web/panda.scope.ts`,
    );
  }
  const propStyled = propStyledModules(modules);
  for (const file of propStyled) {
    console.error(
      `FAIL ${file} is on a page but its props are not read as styles: use cva or css (jsxStyleProps in apps/web/panda.config.ts)`,
    );
  }
  if (missing.length > 0 || unstyled.length > 0 || propStyled.length > 0) {
    process.exit(1);
  }
  console.log(`Web styles: ${tokens.size} tokens and ${modules.length} modules checked.`);
}
