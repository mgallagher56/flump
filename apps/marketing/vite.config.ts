import fs from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins } from "vite-plus";
import type { Plugin } from "vite-plus";
import { MOTION_INIT_SCRIPT } from "../../packages/ui/src/hooks/motionScript";
import { THEME_INIT_SCRIPT } from "../../packages/ui/src/hooks/themeScript";

// The pre-paint theme script is the same string the web app inlines (@repo/ui themeScript). The
// site's own "Reduce motion" script runs in the same tag, so it shares the theme script's CSP nonce.
const themeInitScript = (): Plugin => ({
  name: "flump-theme-init-script",
  transformIndexHtml: (html) =>
    html.replace("/* theme-init */", `${THEME_INIT_SCRIPT}${MOTION_INIT_SCRIPT}`),
});

// The rollout areas on for everyone, read by `bun run build:areas` (server/openAreas.ts) before the
// two bundles build, so both carry the same list. Builds only: the dev server never reads a file
// left by an earlier build. No file means "not known": every area shows as open.
const openAreasFile = path.resolve(__dirname, "dist/open-areas.json");
const openAreasFor = (command: string) =>
  command === "build" && fs.existsSync(openAreasFile)
    ? fs.readFileSync(openAreasFile, "utf8").trim()
    : "";

// One Panda runtime in the bundle. `@repo/ui` source imports its own generated `styled-system` by a
// relative path, and the site's code imports the site's copy, so the browser got two copies of the
// same `css()`, `cva` and helpers (about 7.5 KB gzip on every page, 21 Dec 2026). A file under the
// package's `styled-system` resolves to the site's file at the same path only when it and every file
// it imports by a relative path, followed all the way down, are byte for byte the same in both
// copies. So an identical file whose import differs (the token values, as the site's preset adds
// tokens) keeps the package's own copy and its own imports, and behaviour cannot change. In dev the
// answers are forgotten, and the page reloads, whenever codegen rewrites either copy.
const uiStyledSystem = path.resolve(__dirname, "../../packages/ui/styled-system");
const siteStyledSystem = path.resolve(__dirname, "./styled-system");
const RELATIVE_IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*)["'](\.{1,2}\/[^"']+)["']/g;
const readOrNull = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null);
/** A relative specifier as a file, trying the extensions Panda's output uses. */
const resolveRelative = (from: string, specifier: string) => {
  const base = path.resolve(path.dirname(from), specifier);
  const candidates = [base, `${base}.mjs`, `${base}.js`, path.join(base, "index.mjs")];
  return candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile()) ?? null;
};
const sameTree = new Map<string, boolean>();
/** True when `file` and its whole relative-import closure match the site's copy, path for path. */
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
    if (uiText !== readOrNull(path.join(siteStyledSystem, relative))) {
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
const oneStyledSystem = (): Plugin => ({
  name: "flump-one-styled-system",
  enforce: "pre",
  configureServer(server) {
    server.watcher.add([uiStyledSystem, siteStyledSystem]);
    const onCodegen = (file: string) => {
      if (
        sameTree.size > 0 &&
        (file.startsWith(`${uiStyledSystem}${path.sep}`) ||
          file.startsWith(`${siteStyledSystem}${path.sep}`))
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
    const site = path.join(siteStyledSystem, path.relative(uiStyledSystem, resolved.id));
    return isSameTree(resolved.id) ? site : null;
  },
});

export default defineConfig(({ command }) => ({
  plugins: lazyPlugins(() => [oneStyledSystem(), react(), themeInitScript()]),
  define: {
    // The site never shows a working ("How this is worked out"), so the build drops the engine's
    // working builders and the FigureWorking trigger (packages/finance-engine
    // figure-workings-switch.ts, HeroFigure and KpiCard in packages/ui).
    "globalThis.__FLUMP_OMIT_FIGURE_WORKINGS__": "true",
    // Nor does it link to a tax rule's GOV.UK or legislation page, so the engine's rule sources
    // registry drops its URLs (RULE_SOURCE_LINKS_BUILT in figure-workings-switch.ts).
    "globalThis.__FLUMP_OMIT_RULE_SOURCE_LINKS__": "true",
    // The areas on for everyone, as a JSON literal (src/utils/openAreas.ts); null when not read.
    "globalThis.__FLUMP_OPEN_AREAS__": openAreasFor(command) || "null",
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@repo/ui/styled-system": path.resolve(__dirname, "./styled-system"),
      "@repo/ui/calculators": path.resolve(__dirname, "../../packages/ui/src/calculators/index.ts"),
      // The calculator pages left the marketing site (E42 PR 2); the redirects still read the
      // shared catalogue's slugs.
      "@repo/ui/tools": path.resolve(__dirname, "../../packages/ui/src/tools/index.ts"),
      "@repo/ui/analytics": path.resolve(__dirname, "../../packages/ui/src/analytics/umami.ts"),
      "@repo/ui/fonts.css": path.resolve(__dirname, "../../packages/ui/src/fonts/fonts.css"),
      "@repo/ui": path.resolve(__dirname, "../../packages/ui/src/index.tsx"),
    },
    dedupe: ["react", "react-dom", "react-router-dom", "react-helmet-async"],
  },
  ssr: {
    external: ["react", "react-dom", "react-router-dom", "react-helmet-async"],
  },
  build: {
    // The server reads it to preload each page's chunk (server/pageChunks.ts), and the weight
    // check measures the home page from it (scripts/check-marketing-weight.ts).
    manifest: true,
    commonjsOptions: {
      include: [/node_modules/],
    },
  },
}));
