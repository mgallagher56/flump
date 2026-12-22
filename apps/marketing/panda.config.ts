import { defineConfig } from "@pandacss/dev";
import {
  colorSchemeConditions,
  flumpColoursOnly,
  flumpMarketingPreset,
  flumpPreset,
} from "@repo/ui/preset";

export default defineConfig({
  // File extension for generated javascript files
  outExtension: "js",

  // Whether to use css reset
  preflight: true,

  // Where to look for your css declarations
  include: ["./src/**/*.{js,jsx,ts,tsx}", "../../packages/ui/src/**/*.{js,jsx,ts,tsx}"],

  // Files to exclude: the web app's own components, which the marketing site never imports, so
  // their styles (the web app's look among them, app redesign G11) stay out of its stylesheet.
  // Tests ship no styles either, and a recipe built from variants picked at run time cannot be
  // extracted, which Panda warns about.
  // Stories are drawn by the web app's Storybook, with its own stylesheet.
  exclude: [
    "./src/**/*.stories.tsx",
    "../../packages/ui/src/**/*.stories.tsx",
    "../../packages/ui/src/foundations/**",
    "./src/**/*.test.{ts,tsx}",
    "../../packages/ui/src/**/*.test.{ts,tsx}",
    "../../packages/ui/src/patterns/{MobileBottomBar,OrbGroup,PageHeader,SectionHeader}/**",
    "../../packages/ui/src/primitives/{OrbImage,RadioCardGroup,Select,Sheet,Tabs}/**",
    "../../packages/ui/src/templates/PageTemplates/**",
  ],

  // Utilize the shared preset
  // flumpMarketingPreset adds the calm motion scale, for the marketing site only (STYLE-GUIDE 11).
  presets: ["@pandacss/preset-base", "@pandacss/preset-panda", flumpPreset, flumpMarketingPreset],
  plugins: [flumpColoursOnly],

  // Useful for theme customization
  conditions: {
    extend: {
      // Dark from the theme script, or from the system setting with JavaScript off (D30).
      ...colorSchemeConditions,
      // Reduced motion from the system setting or the header's "Reduce motion" button, which sets
      // data-motion="reduce" on <html> (UX-GUIDELINES MK14). With JavaScript off only the system
      // setting applies, as before.
      motionReduce: {
        "@media (prefers-reduced-motion: reduce)": "@slot",
        ":where([data-motion=reduce]) &": "@slot",
      },
      motionSafe: {
        "@media (prefers-reduced-motion: no-preference)": {
          ":where(:root:not([data-motion=reduce])) &": "@slot",
        },
      },
    },
  },
  theme: {
    extend: {
      // Marketing-only keyframes (UX-GUIDELINES 12.2). Reference them only under `_motionSafe`.
      keyframes: {
        // A bubble's slow drift between --drift-from and --drift-to (BubbleField; MK14).
        marketingDrift: {
          from: { transform: "translate3d(0, var(--drift-from, 0px), 0)" },
          to: { transform: "translate3d(0, var(--drift-to, 0px), 0)" },
        },
      },
    },
  },

  // Use a JSX framework
  jsxFramework: "react",

  // The output directory for your css system
  outdir: "styled-system",
});
