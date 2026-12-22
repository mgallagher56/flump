import { defineConfig } from "@pandacss/dev";
import { appLookTheme, colorSchemeConditions, flumpColoursOnly, flumpPreset } from "./panda.preset";

export default defineConfig({
  // File extension for generated javascript files
  outExtension: "js",

  // Whether to use css reset
  preflight: true,

  // Where to look for your css declarations
  include: ["./src/**/*.{js,jsx,ts,tsx}"],

  // Files to exclude: tests ship no styles, and a recipe built from variants picked at run time
  // cannot be extracted, which Panda warns about.
  exclude: ["./src/**/*.test.{ts,tsx}"],

  // Utilize the shared preset
  presets: ["@pandacss/preset-base", "@pandacss/preset-panda", flumpPreset],
  plugins: [flumpColoursOnly],

  // Useful for theme customization
  conditions: {
    extend: {
      // Dark from the theme script, or from the system setting with JavaScript off (D30).
      ...colorSchemeConditions,
      // Also declared in panda.preset.ts so consumers of the preset get it; kept here for clarity.
      compact: "[data-density=compact] &",
    },
  },
  theme: {
    // The web app's look's tokens, so this package's generated types and spec know every token.
    extend: appLookTheme,
  },

  // The output directory for your css system
  outdir: "styled-system",

  // Clean output directory on build
  clean: true,

  // Use a JSX framework
  jsxFramework: "react",

  // Global styles
  globalCss: {
    body: {
      bg: "surface.canvas",
      color: "text.primary",
    },
  },
});
