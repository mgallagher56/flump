import type { IconProps } from "./Icon";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const iconStates = {
  home: { name: "house" },
  more: { name: "ellipsis" },
  selected: { name: "scale", color: "accent" },
  small: { name: "settings", size: "sm" },
  strong: { name: "menu", color: "primary" },
  /** The redesign's stamp: accepted, nothing drawn until its tokens land. */
  stamped: { name: "building-2", stamp: "small" },
  debt: { name: "trending-down", color: "apricot" },
} satisfies Record<string, IconProps>;
