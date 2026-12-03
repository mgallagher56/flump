import { definePreset } from "@pandacss/dev";
import { areaInkGlobalCss } from "./src/primitives/IconTile/IconTile.areaInk";
import {
  colorSchemeConditions,
  colors,
  durations,
  easings,
  fontSizes,
  fonts,
  fontWeights,
  letterSpacings,
  lineHeights,
  MEDIUM_DEPTH_KEYS,
  marketingDurations,
  marketingEasings,
  materialGradients,
  motionKeyframes,
  navConditions,
  radii,
  semanticTokens,
  shadows,
  sizes,
  spacing,
  stampShadows,
  textStyles,
  withSystemDark,
  zIndex,
} from "./src/tokens";

// Re-exported so each app's panda.config.ts declares the same dark conditions (D30).
export { colorSchemeConditions };

type TokenTree = Record<string, unknown>;
const omit = (tree: TokenTree, keys: readonly string[]): TokenTree =>
  Object.fromEntries(Object.entries(tree).filter(([key]) => !keys.includes(key)));
const pick = (tree: TokenTree, keys: readonly string[]): TokenTree =>
  Object.fromEntries(Object.entries(tree).filter(([key]) => keys.includes(key)));

const colours = semanticTokens.colors as TokenTree;
const materialColours = colours.material as TokenTree;
const textColours = colours.text as TokenTree;
const semanticShadows = semanticTokens.shadows as TokenTree;
const { drift: driftKeyframes, ...sharedKeyframes } = motionKeyframes as TokenTree;
const { drift: driftDuration, ...sharedDurations } = durations as TokenTree;
const { drift: driftEasing, ...sharedEasings } = easings as TokenTree;

/**
 * The tokens only the web app's look uses (app redesign W1): the stamp and grain colours, the
 * secondary text on a grained card, the medium depth shadows, the orbs' drift, and the material
 * gradients and stamp shadows that `@repo/ui/app-look.css` reads. The shared preset leaves them
 * out, so the marketing site's stylesheet never carries them (G11); the web app's Panda config and
 * packages/ui's own add them back with `appLookTheme`.
 */
export const appLookTheme = {
  tokens: { durations: { drift: driftDuration }, easings: { drift: driftEasing } },
  semanticTokens: withSystemDark({
    colors: {
      material: pick(materialColours, ["stamp", "grain"]),
      text: pick(textColours, ["onCard"]),
    },
    shadows: { ...pick(semanticShadows, MEDIUM_DEPTH_KEYS), ...stampShadows },
    gradients: materialGradients,
  }),
  keyframes: { drift: driftKeyframes },
} as const;

/** Every semantic token but the web app's look's own (see `appLookTheme`). */
const sharedSemanticTokens = {
  ...semanticTokens,
  colors: {
    ...colours,
    material: omit(materialColours, ["stamp", "grain"]),
    text: omit(textColours, ["onCard"]),
  },
  shadows: omit(semanticShadows, MEDIUM_DEPTH_KEYS),
};

export const flumpPreset = definePreset({
  // The page's area ink for neutral stamps (`[data-area]` on the app shell sets `--area-ink`).
  globalCss: areaInkGlobalCss,
  // `compact` density: set data-density="compact" on any ancestor (see layout.ts in @flump/tokens).
  conditions: {
    extend: {
      compact: "[data-density=compact] &",
      // The web app's look (app redesign W1): apps/web sets data-look="app" on <html>, so the
      // redesign's materials (grain, lit edges, stamps, depth shadows) reach the app only and the
      // marketing site keeps its approved look. `:where` adds no specificity, so a rule under this
      // condition overrides the base rule it follows and loses to every state (hover, disabled,
      // dark, forced colours) exactly as a base rule would.
      appLook: "&:where([data-look=app] *)",
      // Dark mode: the theme script's class or data-theme, and the system setting when JavaScript is
      // off (D30). Semantic tokens carry both through withSystemDark.
      ...colorSchemeConditions,
      // Top nav switch (inline links vs menu button + drawer), shared by web and marketing.
      ...navConditions,
    },
  },
  theme: {
    extend: {
      tokens: {
        colors,
        fonts,
        fontSizes,
        fontWeights,
        lineHeights,
        letterSpacings,
        spacing,
        sizes,
        radii,
        shadows,
        durations: sharedDurations,
        easings: sharedEasings,
        zIndex,
      },
      semanticTokens: withSystemDark(sharedSemanticTokens),
      textStyles,
      keyframes: sharedKeyframes,
    },
  },
});
/**
 * The marketing site's calm motion scale (STYLE-GUIDE 11), as `durations.marketing.*` and
 * `easings.marketing.*`. Only `apps/marketing` adds this preset: the web app never gets the calm
 * scale (UX-GUIDELINES M2), so its generated token types and CSS variables never include it.
 */
export const flumpMarketingPreset = definePreset({
  theme: {
    extend: {
      tokens: {
        durations: { marketing: marketingDurations },
        easings: { marketing: marketingEasings },
      },
    },
  },
});

export default flumpPreset;
