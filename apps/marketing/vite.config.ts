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
// package's `styled-system` that is byte for byte the same as the site's file at the same path
// resolves to the site's file, so only one is bundled. A file that differs (the token values, as the
// site's preset adds tokens) keeps the package's own copy, so behaviour cannot change.
const uiStyledSystem = path.resolve(__dirname, "../../packages/ui/styled-system");
const siteStyledSystem = path.resolve(__dirname, "./styled-system");
const sameFile = new Map<string, boolean>();
const isSameFile = (a: string, b: string) => {
  const key = `${a}\0${b}`;
  let same = sameFile.get(key);
  if (same === undefined) {
    same = fs.existsSync(b) && fs.readFileSync(a, "utf8") === fs.readFileSync(b, "utf8");
    sameFile.set(key, same);
  }
  return same;
};
const oneStyledSystem = (): Plugin => ({
  name: "flump-one-styled-system",
  enforce: "pre",
  async resolveId(source, importer, options) {
    if (!source.includes("styled-system")) {
      return null;
    }
    const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
    if (!resolved || !resolved.id.startsWith(`${uiStyledSystem}${path.sep}`)) {
      return null;
    }
    const site = path.join(siteStyledSystem, path.relative(uiStyledSystem, resolved.id));
    return isSameFile(resolved.id, site) ? site : null;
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
