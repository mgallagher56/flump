/**
 * E15 elevation (round 5). Light uses soft shadows tinted with the deep-green ink (rgb 15 42 42,
 * Midnight and Mint), so lift reads as mint-coloured depth rather than grey. Dark elevates by LIGHTER surface (see the
 * `surface.*` dark steps) plus a hairline: an inset top highlight and a 1px outer ring, with only a
 * modest black shadow (alpha at most 0.3), never heavy. Every key has `_dark`.
 * These are the semantic `shadows` tokens; `card`, `cardHover` and `floating` stay for existing consumers.
 */
const HAIRLINE_DARK = "inset 0 1px 0 rgba(255, 255, 255, 0.06)";
const RING_DARK = "0 0 0 1px rgba(255, 255, 255, 0.05)";

/** W1 medium depth inks: open rgba prefixes, closed with the layer's alpha. */
const INK_LIGHT = "rgba(15, 42, 42";
const INK_DARK = "rgba(0, 0, 0";
/** A lit top edge: white at the given alpha, drawn inside the element. */
const lit = (alpha: number) => `inset 0 1px 0 0 rgba(255, 255, 255, ${alpha})`;
const PRIMARY_RIM = "inset 0 0 0 1px color-mix(in oklab, {colors.primary} 18%, transparent)";
const PRIMARY_GLOW = "0 18px 36px -18px color-mix(in oklab, {colors.primary} 45%, transparent)";

/** The W1 medium depth shadows, which follow the prototype's rules rather than E15's. */
export const MEDIUM_DEPTH_KEYS = [
  "depth",
  "heroGlow",
  "buttonPrimary",
  "buttonOutline",
  "topBar",
  "navPill",
  "tabTrack",
  "tabCurrent",
  "radioChecked",
  "inputInset",
] as const;

export const elevationShadows = {
  xs: {
    value: {
      base: "0 1px 2px rgba(15, 42, 42, 0.07)",
      _dark: `${HAIRLINE_DARK}, ${RING_DARK}`,
    },
  },
  card: {
    value: {
      base: "{shadows.cardLight}",
      _dark: `${HAIRLINE_DARK}, ${RING_DARK}, 0 1px 2px rgba(0, 0, 0, 0.2)`,
    },
  },
  raised: {
    value: {
      base: "0 2px 8px -2px rgba(15, 42, 42, 0.12), 0 1px 2px rgba(15, 42, 42, 0.06)",
      _dark: `inset 0 1px 0 rgba(255, 255, 255, 0.09), ${RING_DARK}, 0 4px 12px rgba(0, 0, 0, 0.24)`,
    },
  },
  overlay: {
    value: {
      base: "0 12px 32px -4px rgba(15, 42, 42, 0.16), 0 4px 8px -2px rgba(15, 42, 42, 0.08)",
      _dark: `inset 0 1px 0 rgba(255, 255, 255, 0.1), ${RING_DARK}, 0 8px 24px rgba(0, 0, 0, 0.3)`,
    },
  },
  // Two-ring focus halo: a gap in the surface colour, then the focus ring colour.
  focus: {
    value: {
      base: "0 0 0 2px {colors.surface.card}, 0 0 0 4px {colors.border.focusRing}",
      _dark: "0 0 0 2px {colors.surface.card}, 0 0 0 4px {colors.border.focusRing}",
    },
  },
  // Marketing card materials (STYLE-GUIDE 2.7, prototype 11). The glass card: the card shadow
  // under a faint inner top light. The paper document: a 1px edge and a soft drop below the sheet.
  glass: {
    value: {
      base: "inset 0 1px 0 {colors.material.glass.light}, {shadows.cardLight}",
      _dark: `inset 0 1px 0 rgba(255, 255, 255, 0.14), ${RING_DARK}, 0 1px 2px rgba(0, 0, 0, 0.2)`,
    },
  },
  paper: {
    value: {
      base: "inset 0 0 0 1px {colors.material.paper.edge}, 0 22px 35px -19px rgba(15, 42, 42, 0.45)",
      _dark: `${HAIRLINE_DARK}, inset 0 0 0 1px {colors.material.paper.edge}, ${RING_DARK}, 0 22px 35px -19px rgba(0, 0, 0, 0.3)`,
    },
  },
  // W1 medium depth (app redesign, prototype-spec 2.1 to 2.11, the approved prototype's
  // `data-proto-depth="2"`). Two inks: deep green in light, black in dark. The lit edge is white
  // at 0.8 in light and 0.1 in dark, scaled per control as the prototype scales it. These have
  // their own rules in tokens.foundations.test.ts (MEDIUM_DEPTH_KEYS): Midnight depth here is a
  // real drop shadow under the lit edge, not the E15 hairline ring.
  /** Figure and control cards, and KPI cards: lit top edge, contact shadow, clear lift (owner, 25 Dec 2026). */
  depth: {
    value: {
      base: `${lit(0.8)}, 0 2px 4px 0 ${INK_LIGHT}, 0.07), 0 20px 36px -14px ${INK_LIGHT}, 0.26)`,
      _dark: `${lit(0.1)}, 0 1px 2px 0 ${INK_DARK}, 0.3), 0 8px 20px -10px ${INK_DARK}, 0.55)`,
    },
  },
  /** The hero block: a lit edge at 0.8 of the card's, a primary rim and a soft primary glow. */
  heroGlow: {
    value: {
      base: `${lit(0.64)}, ${PRIMARY_RIM}, 0 2px 4px 0 ${INK_LIGHT}, 0.08), ${PRIMARY_GLOW}`,
      _dark: `${lit(0.08)}, ${PRIMARY_RIM}, 0 2px 4px 0 ${INK_DARK}, 0.08), ${PRIMARY_GLOW}`,
    },
  },
  /** The filled primary button: a faint lit edge over a firm drop shadow. */
  buttonPrimary: {
    value: {
      base: `${lit(0.2)}, 0 1px 2px 0 ${INK_LIGHT}, 0.18), 0 6px 14px -6px ${INK_LIGHT}, 0.35)`,
      _dark: `${lit(0.2)}, 0 1px 2px 0 ${INK_DARK}, 0.18), 0 6px 14px -6px ${INK_DARK}, 0.35)`,
    },
  },
  /** Outline and secondary buttons: the lit edge and a contact shadow. */
  buttonOutline: {
    value: {
      base: `${lit(0.8)}, 0 1px 2px 0 ${INK_LIGHT}, 0.08)`,
      _dark: `${lit(0.1)}, 0 1px 2px 0 ${INK_DARK}, 0.08)`,
    },
  },
  /** The top bar: a lit lower edge (0.5 of the card edge) and a long, faint shadow below. */
  topBar: {
    value: {
      base: `inset 0 -1px 0 0 rgba(255, 255, 255, 0.4), 0 10px 24px -20px ${INK_LIGHT}, 0.5)`,
      _dark: `inset 0 -1px 0 0 rgba(255, 255, 255, 0.05), 0 10px 24px -20px ${INK_DARK}, 0.5)`,
    },
  },
  /** The current page's nav pill: the lit edge, a primary rim and a small drop. */
  navPill: {
    value: {
      base: `${lit(0.8)}, ${PRIMARY_RIM}, 0 2px 6px -2px ${INK_LIGHT}, 0.18)`,
      _dark: `${lit(0.1)}, ${PRIMARY_RIM}, 0 2px 6px -2px ${INK_DARK}, 0.18)`,
    },
  },
  /** The sunken track of tabs and segmented controls. */
  tabTrack: {
    value: {
      base: `inset 0 1px 3px 0 ${INK_LIGHT}, 0.08)`,
      _dark: `inset 0 1px 3px 0 ${INK_DARK}, 0.08)`,
    },
  },
  /** The current tab, raised out of the track. */
  tabCurrent: {
    value: {
      base: `${lit(0.8)}, 0 1px 3px 0 ${INK_LIGHT}, 0.14)`,
      _dark: `${lit(0.1)}, 0 1px 3px 0 ${INK_DARK}, 0.14)`,
    },
  },
  /**
   * A checked radio card: the existing 1px selected ring kept (the selection cue), then the lit
   * edge and the prototype's lift.
   */
  radioChecked: {
    value: {
      base: `inset 0 0 0 1px {colors.primary.solid}, ${lit(0.8)}, 0 4px 12px -6px ${INK_LIGHT}, 0.25)`,
      _dark: `inset 0 0 0 1px {colors.primary.solid}, ${lit(0.1)}, 0 4px 12px -6px ${INK_DARK}, 0.25)`,
    },
  },
  /** Text fields and selects: pressed in at the top, a lit lower edge (0.6 of the card edge). */
  inputInset: {
    value: {
      base: `inset 0 1px 2px 0 ${INK_LIGHT}, 0.08), inset 0 -1px 0 0 rgba(255, 255, 255, 0.48)`,
      _dark: `inset 0 1px 2px 0 ${INK_DARK}, 0.08), inset 0 -1px 0 0 rgba(255, 255, 255, 0.06)`,
    },
  },
  // Legacy aliases (same elevation, lighter dark treatment)
  cardHover: {
    value: {
      base: "{shadows.cardHoverLight}",
      _dark: `inset 0 1px 0 rgba(255, 255, 255, 0.09), ${RING_DARK}, 0 4px 12px rgba(0, 0, 0, 0.24)`,
    },
  },
  floating: {
    value: {
      base: "{shadows.floatingLight}",
      _dark: `inset 0 1px 0 rgba(255, 255, 255, 0.1), ${RING_DARK}, 0 8px 24px rgba(0, 0, 0, 0.3)`,
    },
  },
} as const;
