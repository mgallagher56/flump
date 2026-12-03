/**
 * The material layers (app redesign W1, prototype-spec 2 and 3; STYLE-GUIDE 2.7): the sheens, lit
 * corners and stamp faces the web app's surfaces draw, as semantic `gradients` tokens. Web only:
 * the web app's Panda config declares them (with `stampShadows`) and `@repo/ui/app-look.css`
 * reads them, so they ship once as CSS variables, never in a page's script or on the marketing
 * site (G11), and each switches with the theme the way the colours do.
 *
 * Every value has `_dark`, even where the text is the same in both themes: a token's colour
 * references are resolved where it is declared, so it must be declared again wherever the theme
 * changes (the dark root, a dark pane). Only colour tokens are referenced, and `currentColor`,
 * which stays as written until the element that draws the layer resolves it.
 *
 * The grain tile is not part of any token: components draw `var(--grain-standard, none)` or
 * `var(--grain-figure, none)` as the top layer above these (grain.css).
 */

/** A light ink at an alpha, fading downwards: the lit face of raised controls. */
const litFace = (alpha: string, angle = "180deg", stop = "transparent") =>
  `linear-gradient(${angle}, color-mix(in oklab, {colors.text.onContrast} ${alpha}, transparent), ${stop})`;

/** The card colour at an alpha, fading downwards: the top bar's and outline buttons' face. */
const cardFace = (alpha: string) =>
  `linear-gradient(180deg, color-mix(in oklab, {colors.surface.card} ${alpha}, transparent), transparent)`;

/** The stamp's paper: its lit point 40% across and 30% down, the paper from `stop`. */
const stampPaper = (stop: string) =>
  `radial-gradient(circle at 40% 30%, {colors.material.stamp.highlight}, {colors.material.stamp.paper} ${stop})`;

/** The stamp's pressed ring: the glyph's ink (currentColor) at an alpha, 60 to 64% out. */
const stampRing = (alpha: string) =>
  `radial-gradient(circle, transparent 0 60%, color-mix(in oklab, currentColor ${alpha}, transparent) 61% 63%, transparent 64%)`;

/** The same value in both themes, declared in each (see above). */
const both = (value: string) => ({ value: { base: value, _dark: value } });

export const materialGradients = {
  /** The figure and control card's sheen: off-white at 5% in light, 2% in Midnight. */
  sheen: {
    value: {
      base: litFace("5%", "160deg", "transparent 50%"),
      _dark: litFace("2%", "160deg", "transparent 50%"),
    },
  },
  /**
   * The hero block's corners: a lit top-left corner and a deeper far corner in light; a primary
   * corner light over the card sheen in Midnight.
   */
  hero: {
    value: {
      base: "radial-gradient(120% 160% at 0% 0%, color-mix(in oklab, {colors.surface.card} 30%, transparent), transparent 55%), radial-gradient(90% 140% at 100% 100%, color-mix(in oklab, {colors.primary} 10%, transparent), transparent 60%)",
      _dark: `radial-gradient(120% 160% at 0% 0%, color-mix(in oklab, {colors.primary} 12%, transparent), transparent 55%), ${litFace("2%", "160deg", "transparent 50%")}`,
    },
  },
  /** The top bar's face: the card colour at 60%. */
  topBar: both(cardFace("60%")),
  /** Outline and secondary buttons' face: the card colour at 70%. */
  buttonOutline: both(cardFace("70%")),
  /** The filled primary button's face: off-white at 12%, gone by 60%. */
  buttonPrimary: both(litFace("12%", "180deg", "transparent 60%")),
  /** The current page's nav pill in the top bar: off-white at 36% in light, 4.5% in Midnight. */
  navPill: { value: { base: litFace("36%"), _dark: litFace("4.5%") } },
  /** The current page's pill in the bottom bar: the stamp's lit rim at 45%. */
  bottomBarPill: both(
    "linear-gradient(180deg, color-mix(in srgb, {colors.material.stamp.edge} 45%, transparent), transparent)",
  ),
  /** The current tab: off-white at 32% in light, 4% in Midnight. */
  tabCurrent: { value: { base: litFace("32%"), _dark: litFace("4%") } },
  /**
   * The full stamp's face: the pressed ring in the glyph's ink (40% in light, 50% in Midnight)
   * over the paper. The ring scales with the stamp from 16 to 40px.
   */
  stampSeal: {
    value: {
      base: `${stampRing("40%")}, ${stampPaper("70%")}`,
      _dark: `${stampRing("50%")}, ${stampPaper("70%")}`,
    },
  },
  /** The small stamp's disc behind an inline glyph. */
  stampDisc: both(stampPaper("72%")),
  /**
   * The pointer light (G14, app redesign W2): a 320px radial highlight centred at --light-x /
   * --light-y on Home's section cards and monthly check-in card only.
   */
  pointerLight: both(
    "radial-gradient(320px circle at var(--light-x, 50%) var(--light-y, 0%), {colors.material.pointerLight}, color-mix(in oklab, {colors.material.pointerLight} 37%, transparent) 40%, transparent 72%)",
  ),
};

/**
 * The stamp's shadows (G5; STYLE-GUIDE 7), from the material.stamp colours: the lit rim, the
 * pressed-in shade at the foot and the drop shadow under the seal. The Panda preset adds them to the
 * semantic shadows; the native theme carries `stamp` and `stampSmall` too (M1), and mobile also
 * gets `buttonPrimary`, `stampDisc` and `tabCurrent` above as gradient data (scripts/native-theme.ts).
 */
export const stampShadows = {
  /** The full stamp: icon tiles and the bottom bar's seals. */
  stamp: {
    value: {
      base: "inset 0 1px 0 0 {colors.material.stamp.edge}, inset 0 -2px 3px 0 {colors.material.stamp.press}, 0 1px 2px 0 {colors.material.stamp.shade}",
      _dark:
        "inset 0 1px 0 0 {colors.material.stamp.edge}, inset 0 -2px 3px 0 {colors.material.stamp.press}, 0 1px 2px 0 {colors.material.stamp.shade}",
    },
  },
  /** The small stamp behind an inline glyph: the glint as its rim, a soft press and drop. */
  stampSmall: {
    value: {
      base: "inset 0 1px 0 0 {colors.material.stamp.glint}, inset 0 -1px 2px 0 {colors.material.stamp.shade}, 0 1px 1px 0 {colors.material.stamp.shade}",
      _dark:
        "inset 0 1px 0 0 {colors.material.stamp.glint}, inset 0 -1px 2px 0 {colors.material.stamp.shade}, 0 1px 1px 0 {colors.material.stamp.shade}",
    },
  },
  /** The current page's pill in the bottom bar: the lit rim, a faint primary edge, a soft drop. */
  bottomBarPill: {
    value: {
      base: `inset 0 1px 0 0 {colors.material.stamp.edge}, inset 0 0 0 1px color-mix(in oklab, {colors.primary} 18%, transparent), 0 2px 6px -2px {colors.material.stamp.shade}`,
      _dark: `inset 0 1px 0 0 {colors.material.stamp.edge}, inset 0 0 0 1px color-mix(in oklab, {colors.primary} 18%, transparent), 0 2px 6px -2px color-mix(in srgb, {colors.material.stamp.shade} 45%, transparent)`,
    },
  },
  /** Deepened card shadow while pointer-lit or keyboard-focused on Home cards (A14, W2). */
  depthHover: {
    value: {
      base: "inset 0 1px 0 0 rgba(255, 255, 255, 0.8), 0 2px 4px 0 rgba(15, 42, 42, 0.07), 0 14px 28px -14px rgba(15, 42, 42, 0.24)",
      _dark:
        "inset 0 1px 0 0 rgba(255, 255, 255, 0.1), 0 2px 4px 0 rgba(0, 0, 0, 0.35), 0 18px 34px -16px rgba(0, 0, 0, 0.7)",
    },
  },
};
