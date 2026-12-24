import type { IconProps } from "./Icon";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const iconStates = {
  home: { name: "house" },
  more: { name: "ellipsis" },
  selected: { name: "scale", color: "accent" },
  small: { name: "settings", size: "sm" },
  strong: { name: "menu", color: "primary" },
  /** The redesign's small stamp (spec 3.4). */
  stamped: { name: "building-2", stamp: "small" },
  stampedSmall: { name: "settings", size: "sm", stamp: "small" },
  heroStamp: { name: "info", size: "sm", color: "onHero", stamp: "hero" },
  /** A direction glyph asked for a stamp: it stays plain (spec 3.5). */
  directionUnstamped: { name: "chevron-right", stamp: "small" },
  debt: { name: "trending-down", color: "apricot" },
  /** The Pay tab's Banknote (take B, owner approved 4 December 2026). */
  pay: { name: "banknote" },
  /** A glyph with a slash, inked over its own cut. */
  slashed: { name: "eye-off" },
} satisfies Record<string, IconProps>;
