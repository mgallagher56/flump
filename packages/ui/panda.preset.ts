import {
  borderWidths,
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
  marketingDeviceColors,
  marketingDurations,
  marketingEasings,
  marketingPhoneShadow,
  materialGradients,
  motionKeyframes,
  navConditions,
  sharedConditions,
  radii,
  semanticTokens,
  shadows,
  sizes,
  spacing,
  stampShadows,
  textStyles,
  withSystemDark,
  zIndex,
} from "@flump/tokens";
import { definePlugin } from "@pandacss/dev";
import type { Preset } from "@pandacss/dev";

// Re-exported so each app's panda.config.ts declares the same dark conditions (D30).
export { colorSchemeConditions };

// Generic over the leaf type, so each subtree keeps the token type Panda checks it against.
const omit = <V>(
  tree: Readonly<Record<string, V>>,
  keys: ReadonlyArray<string>,
): Record<string, V> =>
  Object.fromEntries(Object.entries(tree).filter(([key]) => !keys.includes(key)));
const pick = <V>(
  tree: Readonly<Record<string, V>>,
  keys: ReadonlyArray<string>,
): Record<string, V> =>
  Object.fromEntries(Object.entries(tree).filter(([key]) => keys.includes(key)));

const colours = semanticTokens.colors;
const materialColours = colours.material;
const textColours = colours.text;
const semanticShadows = semanticTokens.shadows;
const {
  drift: driftKeyframes,
  driftCross: driftCrossKeyframes,
  ...sharedKeyframes
} = motionKeyframes;
const { drift: driftDuration, ...sharedDurations } = durations;
const { drift: driftEasing, ...sharedEasings } = easings;

/**
 * The tokens only the web app's look uses (app redesign W1): the stamp and grain colours, the
 * printed document's paper and ink, the secondary text on a grained card, the medium depth
 * shadows, the orbs' drift, and the material
 * gradients and stamp shadows that `@repo/ui/app-look.css` reads. The shared preset leaves them
 * out, so the marketing site's stylesheet never carries them (G11); the web app's Panda config and
 * packages/ui's own add them back with `appLookTheme`.
 */
export const appLookTheme = {
  tokens: { durations: { drift: driftDuration }, easings: { drift: driftEasing } },
  semanticTokens: withSystemDark({
    colors: {
      material: pick(materialColours, ["stamp", "grain", "pointerLight", "document"]),
      text: pick(textColours, ["onCard"]),
    },
    shadows: { ...pick(semanticShadows, MEDIUM_DEPTH_KEYS), ...stampShadows },
    gradients: materialGradients,
  }),
  keyframes: { drift: driftKeyframes, driftCross: driftCrossKeyframes },
} as const;

/** Every semantic token but the web app's look's own (see `appLookTheme`). */
const sharedSemanticTokens = {
  ...semanticTokens,
  colors: {
    ...colours,
    material: omit(materialColours, ["stamp", "grain", "pointerLight", "document"]),
    text: omit(textColours, ["onCard"]),
  },
  shadows: omit(semanticShadows, MEDIUM_DEPTH_KEYS),
};

export const flumpPreset = {
  // Panda reads a preset's name only to label it in hooks and debug output.
  name: "@flump/ui",
  // `compact` density: set data-density="compact" on any ancestor (see layout.ts in @flump/tokens).
  conditions: {
    extend: {
      compact: "[data-density=compact] &",
      // Dark mode: the theme script's class or data-theme, and the system setting when JavaScript is
      // off (D30). Semantic tokens carry both through withSystemDark.
      ...colorSchemeConditions,
      // Top nav switch (inline links vs menu button + drawer), shared by web and marketing.
      ...navConditions,
      ...sharedConditions,
    },
  },
  theme: {
    extend: {
      tokens: {
        borderWidths,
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
} satisfies Preset;
/**
 * The marketing site's calm motion scale (STYLE-GUIDE 11), as `durations.marketing.*` and
 * `easings.marketing.*`, and the phone drawn round the app's captures, as `colors.device.*` and
 * `shadows.phone` (owner, 11 Dec 2026). Only `apps/marketing` adds this preset: the web app never
 * gets the calm scale (UX-GUIDELINES M2) or the phone, so its generated token types and CSS
 * variables never include them.
 */
export const flumpMarketingPreset = {
  name: "@flump/ui/marketing",
  theme: {
    extend: {
      tokens: {
        durations: { marketing: marketingDurations },
        easings: { marketing: marketingEasings },
      },
      semanticTokens: withSystemDark({
        colors: { device: marketingDeviceColors },
        shadows: { phone: marketingPhoneShadow },
      }),
    },
  },
} satisfies Preset;

/** The stock colours Flump uses by name. */
const PLAIN_COLOURS = new Set(["current", "transparent", "black", "white"]);

/**
 * Takes the stock Panda preset's palettes (zinc, amber, rose and 20 more) out of a config. Flump's
 * colours are its own tokens, and Panda writes every token it knows into the stylesheet, so the
 * unused palettes cost each page about 3 KB gzipped. With them gone from the types too, a stock
 * colour no longer type checks.
 */
export const flumpColoursOnly = definePlugin({
  name: "flump-colours-only",
  hooks: {
    "preset:resolved": ({ name, preset }) => {
      const colors = preset.theme?.tokens?.colors;
      if (name !== "@pandacss/preset-panda" || !colors) {
        return preset;
      }
      const kept = Object.fromEntries(
        Object.entries(colors).filter(([key]) => PLAIN_COLOURS.has(key)),
      );
      return {
        ...preset,
        theme: {
          ...preset.theme,
          tokens: { ...preset.theme?.tokens, colors: kept },
        },
      };
    },
  },
});

export default flumpPreset;
