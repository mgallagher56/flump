import fs from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins } from "vite-plus";
import type { Plugin } from "vite-plus";
import { MOTION_INIT_SCRIPT } from "../../packages/ui/src/hooks/motionScript";
import { THEME_INIT_SCRIPT } from "../../packages/ui/src/hooks/themeScript";
import { oneStyledSystem } from "../../scripts/lib/one-styled-system";
import { APP_VIEW_INIT_SCRIPT } from "./src/utils/appView";

// The pre-paint theme script is the same string the web app inlines (@repo/ui themeScript). The
// site's own "Reduce motion" and app view scripts run in the same tag, so they share the theme
// script's CSP nonce.
const themeInitScript = (): Plugin => ({
  name: "flump-theme-init-script",
  transformIndexHtml: (html) =>
    html.replace(
      "/* theme-init */",
      `${THEME_INIT_SCRIPT}${MOTION_INIT_SCRIPT}${APP_VIEW_INIT_SCRIPT}`,
    ),
});

// The rollout areas on for everyone, read by `bun run build:areas` (server/openAreas.ts) before the
// two bundles build, so both carry the same list. Builds only: the dev server never reads a file
// left by an earlier build. No file means "not known": what has its own switch is left out.
const openAreasFile = path.resolve(__dirname, "dist/open-areas.json");
const openAreasFor = (command: string) =>
  command === "build" && fs.existsSync(openAreasFile)
    ? fs.readFileSync(openAreasFile, "utf8").trim()
    : "";

// Small parts nearly every page but the legal ones loads. Left alone, each becomes its own tiny
// chunk as soon as one more page shares it, and many small files compress worse than one: the
// "How we check our figures" page put the area pages over their first-load weight that way. Keep
// out anything that reaches three.js (TiltLight, PageHero): the still pages must never load it.
// check-marketing-weight.ts fails if grouping ever leaves two chunks importing each other.
const PAGE_PARTS = new RegExp(
  [
    "marketing/src/components/(SoftCard|StillHeroOrbs|HeroBand)/",
    "marketing/src/components/(MarketingPageShell|MarketingBand|MarketingSection|BubbleField)/",
    "marketing/src/motion/(moments/(arrive|bandMoments)|loadGsapKit|useGsapMoment)",
    "marketing/src/context/StillMotionContext",
    "marketing/src/utils/pounds",
    "lucide-react/dist/esm/icons/arrow-right[.]",
    "packages/format/(src|dist)/(currency|displayCurrency)",
    "packages/tokens/src/motion",
    "packages/ui/src/hooks/marketingTiming",
    "packages/ui/src/patterns/SectionBand/",
    "packages/ui/src/primitives/(Card|IconTile)/",
    "packages/ui/src/patterns/ProjectionNotice/",
    "packages/ui/src/patterns/TakeHomeDeltaPanel/copy",
  ].join("|"),
);

// What a feature page closes with, in one file. Left to itself the build cuts these into two files once
// a third page shares only some of them, and the area pages have almost no first-load budget left. The
// loader for the area charts sits here too; the charts themselves stay in their own late chunk.
const FEATURE_CLOSE =
  /marketing\/src\/(components\/(TicketClose|AreaPills)\/|components\/AreaCharts\/LateAreaCharts|utils\/(areaCharts|latePart)[.])|packages\/ui\/src\/primitives\/(CollapsibleDrawer|DisclosurePanel)\//;

// The small parts under every hero with orbs and buttons, in one file: apart, each costs the area pages
// a chunk of its own, and they have almost no first-load budget left. No part here may reach three.js,
// as pages with no live scene load it too.
const HERO_PARTS =
  /marketing\/src\/(components\/(LitCtas|SceneStage)\/|utils\/areaOrbTones)|packages\/ui\/src\/(primitives\/StatusBadge\/|hooks\/useScenePower)/;

// The bars and name marks the examples on Home, the feature pages and their area charts are drawn
// with, in one file: apart, each is a tiny chunk of its own, and Home has no first-load script budget left.
const EXAMPLE_BARS = /\/(PersonMark|BalanceBars|SplitBar)\//;

export default defineConfig(({ command, isSsrBuild }) => ({
  plugins: lazyPlugins(() => [oneStyledSystem(__dirname), react(), themeInitScript()]),
  define: {
    // The site never shows a working ("How this is worked out"), so the build drops the engine's
    // working builders and the FigureWorking trigger (packages/finance-engine
    // figure-workings-switch.ts, HeroFigure and KpiCard in packages/ui).
    "globalThis.__FLUMP_OMIT_FIGURE_WORKINGS__": "true",
    // Nor does any page read a link from the engine's rule sources registry ("How we check our
    // figures" writes its own GOV.UK links), so the registry drops its URLs (RULE_SOURCE_LINKS_BUILT in figure-workings-switch.ts).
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
      "@repo/ui/store-badges": path.resolve(
        __dirname,
        "../../packages/ui/src/patterns/StoreBadgeList/StoreBadgeList.tsx",
      ),
      "@repo/ui/fonts.css": path.resolve(__dirname, "../../packages/ui/src/fonts/fonts.css"),
      "@repo/ui": path.resolve(__dirname, "../../packages/ui/src/index.tsx"),
    },
    dedupe: ["react", "react-dom", "react-router", "react-helmet-async"],
  },
  ssr: {
    external: ["react", "react-dom", "react-router", "react-helmet-async"],
  },
  build: {
    // The server reads it to preload each page's chunk (server/pageChunks.ts), and the weight
    // check measures the home page from it (scripts/check-marketing-weight.ts).
    manifest: true,
    // The browser's build only: the server renders from one bundle and loads no chunks.
    rolldownOptions: isSsrBuild
      ? {}
      : {
          // Writes a constant's value where it is used, so the product's settings (packages/product)
          // cost a page only the names it reads. Shared as a module instead, they made the build cut
          // React's runtime out of the entry into a chunk of its own, 0.6 KB on every page.
          optimization: { inlineConst: { mode: "all" } },
          output: {
            codeSplitting: {
              includeDependenciesRecursively: false,
              groups: [
                { name: "page-parts", test: PAGE_PARTS },
                { name: "feature-close", test: FEATURE_CLOSE },
                { name: "hero-parts", test: HERO_PARTS },
                { name: "example-bars", test: EXAMPLE_BARS },
              ],
            },
          },
        },
    commonjsOptions: {
      include: [/node_modules/],
    },
  },
}));
