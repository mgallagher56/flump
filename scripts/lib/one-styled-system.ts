import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite-plus";

const RELATIVE_IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*)["'](\.{1,2}\/[^"']+)["']/g;
const readOrNull = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null);
/** A relative specifier as a file, trying the extensions Panda's output uses. */
const resolveRelative = (from: string, specifier: string) => {
  const base = path.resolve(path.dirname(from), specifier);
  const candidates = [base, `${base}.mjs`, `${base}.js`, path.join(base, "index.mjs")];
  return candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile()) ?? null;
};

/**
 * One Panda runtime in an app's bundle. `@repo/ui` source imports its own generated `styled-system`
 * by a relative path, and the app's code imports the app's copy, so the browser got two copies of
 * the same `css()`, `cva` and helpers (about 7.5 KB gzip on every page, 21 Dec 2026). A file under
 * the package's `styled-system` resolves to the app's file at the same path only when it and every
 * file it imports by a relative path, followed all the way down, are byte for byte the same in both
 * copies. So an identical file whose import differs (the token values, as the marketing preset adds
 * tokens) keeps the package's own copy and its own imports, and behaviour cannot change. In dev the
 * answers are forgotten, and the page reloads, whenever codegen rewrites either copy.
 */
export function oneStyledSystem(appDir: string): Plugin {
  const uiStyledSystem = path.resolve(import.meta.dirname, "../../packages/ui/styled-system");
  const appStyledSystem = path.resolve(appDir, "styled-system");
  const sameTree = new Map<string, boolean>();
  /** True when `file` and its whole relative-import closure match the app's copy, path for path. */
  const isSameTree = (file: string) => {
    let same = sameTree.get(file);
    if (same !== undefined) {
      return same;
    }
    same = true;
    const seen = new Set<string>();
    const queue = [file];
    let ui = queue.pop();
    for (; same && ui !== undefined; ui = queue.pop()) {
      if (seen.has(ui)) {
        continue;
      }
      seen.add(ui);
      const relative = path.relative(uiStyledSystem, ui);
      const uiText = readOrNull(ui);
      if (relative.startsWith("..") || uiText === null) {
        same = false;
        break;
      }
      if (uiText !== readOrNull(path.join(appStyledSystem, relative))) {
        same = false;
        break;
      }
      for (const match of uiText.matchAll(RELATIVE_IMPORT)) {
        const next = match[1] === undefined ? null : resolveRelative(ui, match[1]);
        if (next === null) {
          same = false;
          break;
        }
        queue.push(next);
      }
    }
    sameTree.set(file, same);
    return same;
  };
  return {
    name: "flump-one-styled-system",
    enforce: "pre",
    configureServer(server) {
      server.watcher.add([uiStyledSystem, appStyledSystem]);
      const onCodegen = (file: string) => {
        if (
          sameTree.size > 0 &&
          (file.startsWith(`${uiStyledSystem}${path.sep}`) ||
            file.startsWith(`${appStyledSystem}${path.sep}`))
        ) {
          sameTree.clear();
          server.moduleGraph.invalidateAll();
          server.ws.send({ type: "full-reload" });
        }
      };
      server.watcher.on("change", onCodegen);
      server.watcher.on("add", onCodegen);
      server.watcher.on("unlink", onCodegen);
    },
    async resolveId(source, importer, options) {
      if (!source.includes("styled-system")) {
        return null;
      }
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (!resolved || !resolved.id.startsWith(`${uiStyledSystem}${path.sep}`)) {
        return null;
      }
      const app = path.join(appStyledSystem, path.relative(uiStyledSystem, resolved.id));
      return isSameTree(resolved.id) ? app : null;
    },
  };
}
