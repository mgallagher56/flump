/** Writes a colour's values as the web app's CSS: the named ones when built, a person's own when asked. */
import { colourTokens } from "./appColours.js";
import type { ColourTokens } from "./appColours.js";
import { ownColourValues } from "./ownColour.js";

/**
 * Panda's name for the CSS variable of each token a colour replaces. Written out in full, because
 * `scripts/check-web-styles.ts` reads the names in the built app and cannot follow one put together.
 */
export const COLOUR_VARIABLES: Readonly<Record<string, string>> = {
  primary: "--colors-primary",
  "primary.emphasis": "--colors-primary-emphasis",
  "primary.subtle": "--colors-primary-subtle",
  "primary.subtleHover": "--colors-primary-subtle-hover",
  "primary.border": "--colors-primary-border",
  surface: "--colors-surface",
  "surface.canvas": "--colors-surface-canvas",
  "surface.card": "--colors-surface-card",
  "surface.sunken": "--colors-surface-sunken",
  "surface.subtle": "--colors-surface-subtle",
  "surface.hero": "--colors-surface-hero",
  "surface.mintCard": "--colors-surface-mint-card",
  "surface.slip": "--colors-surface-slip",
  "surface.hover": "--colors-surface-hover",
  "surface.wash.soft": "--colors-surface-wash-soft",
  "surface.wash": "--colors-surface-wash",
  "surface.wash.strong": "--colors-surface-wash-strong",
  "surface.cardTranslucent": "--colors-surface-card-translucent",
  "text.onHero": "--colors-text-on-hero",
  "text.heroFigure": "--colors-text-hero-figure",
  border: "--colors-border",
  "border.section": "--colors-border-section",
  "border.subtle": "--colors-border-subtle",
  "border.strong": "--colors-border-strong",
  "border.input": "--colors-border-input",
  "border.focusRing": "--colors-border-focus-ring",
  "border.hero": "--colors-border-hero",
  "material.glass.fill": "--colors-material-glass-fill",
  "material.glass.border": "--colors-material-glass-border",
  "material.paper.fill": "--colors-material-paper-fill",
  "material.paper.edge": "--colors-material-paper-edge",
  "material.stamp.paper": "--colors-material-stamp-paper",
  "material.pointerLight": "--colors-material-pointer-light",
  "primary.solid": "--colors-primary-solid",
  "primary.hover": "--colors-primary-hover",
  "primary.foreground": "--colors-primary-foreground",
};

function cssVariable(path: string): string {
  const name = COLOUR_VARIABLES[path];
  if (name === undefined) {
    throw new Error(`no CSS variable for ${path}`);
  }
  return name;
}

const declarations = (tokens: Readonly<Record<string, string>>, indent: string): string =>
  Object.entries(tokens)
    .map(([path, value]) => `${indent}${cssVariable(path)}: ${value};`)
    .join("\n");

/**
 * What the page shows while `<html data-colour>` holds `colour`. A contrast theme brings the
 * person's own colours, and these selectors would beat the app's reset.
 */
export const colourRules = (colour: string, { light, dark }: ColourTokens): string => {
  const root = `:root[data-colour="${colour}"]`;
  return `@media not (forced-colors: active) {
  ${root}[data-theme="light"] {
${declarations(light, "    ")}
  }

  ${root}:is(.dark, [data-theme="dark"]) {
${declarations(dark, "    ")}
  }
}
`;
};

/** The stylesheet of a person's own colour, "#rrggbb". */
export const ownColourSheet = (hex: string): string =>
  colourRules(hex, colourTokens(ownColourValues(hex)));
