import { css } from "../../../styled-system/css";

/** Colour roles for document pictures, mapped to the tokens in `documentRoleTokens`. */
export const documentClasses = {
  surface: {
    paper: css({ fill: "material.paper.fill" }),
    charcoal: css({ fill: "surface.contrast" }),
    mint: css({ fill: "primary.subtle" }),
    soft: css({ fill: "primary.subtle" }),
    band: css({ fill: "primary.solid" }),
    mark: css({ fill: "primary" }),
  },
  ink: {
    ink: css({ fill: "text.primary" }),
    inkSecondary: css({ fill: "text.secondary" }),
    primary: css({ fill: "primary" }),
    onCharcoal: css({ fill: "text.onContrast" }),
    onBand: css({ fill: "primary.foreground" }),
  },
  fill: {
    paper: css({ fill: "material.paper.fill" }),
    charcoal: css({ fill: "surface.contrast" }),
    mint: css({ fill: "primary.subtle" }),
    soft: css({ fill: "primary.subtle" }),
    band: css({ fill: "primary.solid" }),
    mark: css({ fill: "primary" }),
    line: css({ fill: "border" }),
    primary: css({ fill: "primary" }),
    tag: css({ fill: "surface.sunken" }),
    markOnCharcoal: css({ fill: "text.onContrast" }),
  },
  stroke: {
    edge: css({ stroke: "material.paper.edge", strokeWidth: "1" }),
    rule: css({ stroke: "border" }),
    slot: css({ stroke: "border.strong" }),
    primary: css({ stroke: "primary" }),
    onBand: css({ stroke: "primary.foreground" }),
    onCharcoal: css({ stroke: "text.onContrast", strokeOpacity: "0.5" }),
  },
  noFill: css({ fill: "none", strokeLinecap: "round", strokeLinejoin: "round" }),
  dashed: css({ strokeDasharray: "3 3" }),
  edge: css({ stroke: "material.paper.edge", strokeWidth: "1" }),
  tornEdge: css({ stroke: "none" }),
  // A soft drop under each piece: the charcoal, faint and blurred (darker in dark, where a faint
  // shadow would vanish on the Midnight canvas).
  shadow: css({
    fill: "surface.contrast",
    fillOpacity: { base: "0.14", _dark: "0.6", _systemDark: "0.6" },
    filter: "blur(8px)",
  }),
  tagPaper: css({ fill: "surface.sunken", stroke: "border", strokeWidth: "1" }),
  tagOnCharcoal: css({ fill: "none", stroke: "text.onContrast", strokeOpacity: "0.6" }),
  display: css({ fontFamily: "display" }),
  body: css({ fontFamily: "sans" }),
  numeric: css({ fontVariantNumeric: "tabular-nums" }),
};

/**
 * The opt-in orb look (`palette="orb"`, marketing home page only): prototype 11's colours on the
 * shapes marked with a `DocumentOrbAccent`. This file is the one place in `Illustration` allowed
 * the violet and rose orb tokens (`scripts/lib/orbColours.ts`); the default look never reads it.
 * The teal is `orb.skyTeal.shade`, the prototype's teal band: the sky `core` fails 4.5:1 under
 * `primary.foreground` in light (4.35:1), so the band takes the shade (6.2:1 light, 9.7:1 dark).
 */
export const documentOrbRoleTokens = {
  violet: "orb.violetRose.core",
  rose: "orb.violetRose.shade",
  teal: "orb.skyTeal.shade",
  violetTint: "orb.violetRose.bubble",
  tealTint: "orb.skyTeal.bubbleShade",
} as const;

/** Classes for `documentOrbRoleTokens`: a fill (also a piece's body) and a line in each colour. */
export const documentOrbClasses = {
  fill: {
    violet: css({ fill: "orb.violetRose.core" }),
    rose: css({ fill: "orb.violetRose.shade" }),
    teal: css({ fill: "orb.skyTeal.shade" }),
    violetTint: css({ fill: "orb.violetRose.bubble" }),
    tealTint: css({ fill: "orb.skyTeal.bubbleShade" }),
  },
  stroke: {
    violet: css({ stroke: "orb.violetRose.core" }),
    rose: css({ stroke: "orb.violetRose.shade" }),
    teal: css({ stroke: "orb.skyTeal.shade" }),
    violetTint: css({ stroke: "orb.violetRose.bubble" }),
    tealTint: css({ stroke: "orb.skyTeal.bubbleShade" }),
  },
};
