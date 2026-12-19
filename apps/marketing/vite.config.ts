import fs from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins } from "vite-plus";
import type { Plugin } from "vite-plus";
import { BUSINESS_DETAILS } from "../../packages/business-details/src/index";
import { MOTION_INIT_SCRIPT } from "../../packages/ui/src/hooks/motionScript";
import { THEME_INIT_SCRIPT } from "../../packages/ui/src/hooks/themeScript";

// A public launch is ALLOW_INDEXING or FLUMP_LAUNCH exactly "true" (packages/business-details).
// Build-time constants so a launch build drops the placeholder price code (E24-T4).
const isLaunch = process.env.ALLOW_INDEXING === "true" || process.env.FLUMP_LAUNCH === "true";

// The paid plan card and billing toggle ship only outside a launch build, or once the price is set.
const showPaidPlan = !isLaunch || !BUSINESS_DETAILS.price.isPlaceholder;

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

export default defineConfig(({ command }) => ({
  plugins: lazyPlugins(() => [react(), themeInitScript()]),
  define: {
    // The site never shows a working ("How this is worked out"), so the build drops the engine's
    // working builders and the FigureWorking trigger (packages/finance-engine
    // figure-workings-switch.ts, HeroFigure and KpiCard in packages/ui).
    "globalThis.__FLUMP_OMIT_FIGURE_WORKINGS__": "true",
    // Nor does it link to a tax rule's GOV.UK or legislation page, so the engine's rule sources
    // registry drops its URLs (RULE_SOURCE_LINKS_BUILT in figure-workings-switch.ts).
    "globalThis.__FLUMP_OMIT_RULE_SOURCE_LINKS__": "true",
    "import.meta.env.VITE_SHOW_PAID_PLAN": JSON.stringify(showPaidPlan ? "true" : "false"),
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
