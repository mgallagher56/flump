import { defineConfig } from "@pandacss/dev";
import {
  appLookTheme,
  colorSchemeConditions,
  flumpColoursOnly,
  flumpMarketingPreset,
  flumpPreset,
} from "@repo/ui/preset";
import { chartDrawInGlobalCss } from "../../packages/ui/src/patterns/ChartFigure/ChartFigure.drawIn";
import {
  orbGroupGlobalCss,
  PAGE_WITH_STILL_ORBS,
} from "../../packages/ui/src/patterns/OrbGroup/OrbGroup.styles";
import { areaInkGlobalCss } from "../../packages/ui/src/primitives/IconTile/IconTile.areaInk";
import { orbImageGlobalCss } from "../../packages/ui/src/primitives/OrbImage/OrbImage.styles";
import { pauseMotionGlobalCss } from "./app/components/structure/header/PauseMotionButton/PauseMotionButton.styles";
import { NOT_IN_WEB_APP } from "./panda.scope";

export default defineConfig({
  // File extension for generated javascript files
  outExtension: "js",

  // Whether to use css reset
  preflight: true,

  // Where to look for your css declarations
  // Storybook (STORYBOOK=true) also renders the marketing stories, so it extracts the marketing
  // styles too; the web app build does not ship them.
  include: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./panda.kept-tokens.ts",
    "../../packages/ui/src/**/*.{js,jsx,ts,tsx}",
    ...(process.env.STORYBOOK === "true" ? ["../marketing/src/**/*.{js,jsx,ts,tsx}"] : []),
  ],

  // Files to exclude: tests ship no styles, and a test that builds a recipe from variants it
  // picks at run time (`buttonRecipe.raw(...)`) cannot be extracted, which Panda warns about.
  // Stories and the foundations pages exist only in Storybook, so the app never ships their styles.
  exclude: [
    ...(process.env.STORYBOOK === "true"
      ? []
      : [
          "./app/**/*.stories.tsx",
          "../../packages/ui/src/**/*.stories.tsx",
          "../../packages/ui/src/foundations/**",
          ...NOT_IN_WEB_APP.map((glob) => `../../packages/ui/src/${glob}`),
        ]),
    "./app/**/*.test.{ts,tsx}",
    "../../packages/ui/src/**/*.test.{ts,tsx}",
    "../marketing/src/**/*.test.{ts,tsx}",
  ],

  // Utilize the shared preset. Storybook also gets the marketing preset, so the marketing stories
  // it renders find their own tokens (the calm motion scale, the phone's colours and shadow); the
  // web app build never carries them (UX-GUIDELINES M2).
  presets: [
    "@pandacss/preset-base",
    "@pandacss/preset-panda",
    flumpPreset,
    ...(process.env.STORYBOOK === "true" ? [flumpMarketingPreset] : []),
  ],
  plugins: [flumpColoursOnly],

  // Useful for theme customization
  conditions: {
    extend: {
      // Dark from the theme script, or from the system setting with JavaScript off (D30).
      ...colorSchemeConditions,
    },
  },
  theme: {
    // The web app's look's tokens (stamp, grain, depth, drift, the material gradients), read by
    // `@repo/ui/app-look.css` and the orbs; never in the marketing site's stylesheet (G11).
    extend: appLookTheme,
  },

  // The web app's header orbs and Pause motion button, keyed on their data attributes, so
  // their styles ship as CSS only, never in a page's script (app redesign G11). Orbs first, then
  // the group that places them. Also the page's area ink for neutral stamps (`data-area` on the
  // app shell sets `--area-ink`), which the marketing site never uses.
  globalCss: {
    ...areaInkGlobalCss,
    ...chartDrawInGlobalCss,
    ...orbImageGlobalCss,
    ...orbGroupGlobalCss,
    ...pauseMotionGlobalCss,
    // No orb moves there, so there is nothing to pause (UX-GUIDELINES AT8).
    [`${PAGE_WITH_STILL_ORBS} [data-pause-motion]`]: { md: { display: "none" } },
    // A heading only code can focus (a new step, so a screen reader reads its name): it is not a
    // control, so the browser's box around it says nothing. A heading with a ring of its own keeps it.
    ":where(h1, h2, h3, h4)[tabindex='-1']:focus-visible": { outline: "none" },
  },

  // Leaves out token variables nothing uses, about 1.7 KB gzip on every page
  // (24 Dec 2026). Panda sees tokens in styles and literal `token.var()` calls only: the rest are
  // named in panda.kept-tokens.ts, and scripts/check-web-styles.ts finds one that is missing.
  // Storybook draws every token, so it keeps them all.
  optimize: {
    removeUnusedTokens: process.env.STORYBOOK !== "true",
    removeUnusedKeyframes: process.env.STORYBOOK !== "true",
  },

  // Use a JSX framework
  jsxFramework: "react",

  // Only a `css` prop is read as styles. By default Panda also reads any component's prop that
  // shares a name with a CSS property, so `<Card padding="lg">` and a page's `page="budget"` each put a
  // rule nothing uses in the stylesheet every page loads. Panda's own elements (`Box`, `styled.div`)
  // are styled by such props, so scripts/check-web-styles.ts fails the build if a page renders one.
  jsxStyleProps: "minimal",

  // The output directory for your css system
  outdir: "styled-system",
});
