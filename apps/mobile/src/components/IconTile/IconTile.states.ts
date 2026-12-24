import type { IconTileProps } from "./IconTile";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const iconTileStates = {
  debt: { name: "trending-down", tone: "apricot" },
  mortgage: { name: "building-2", tone: "teal" },
  savings: { name: "piggy-bank", tone: "sage" },
  /** Violet and rose draw in the neutral ink until the orb colour check allows them here. */
  violet: { name: "coins", tone: "violet" },
  rose: { name: "briefcase", tone: "rose" },
  sky: { name: "wallet", tone: "sky" },
  slate: { name: "folder", tone: "slate" },
  accent: { name: "scale", tone: "accent" },
  neutral: { name: "file-text", tone: "neutral" },
  small: { name: "trending-down", tone: "apricot", size: 24 },
  seal: { name: "house", tone: "neutral", size: 32 },
  /** A tab bar seal at rest: the label's text.secondary ink. */
  restingSeal: { name: "wallet", tone: "secondary", size: 32 },
  smallest: { name: "building-2", tone: "teal", size: 16 },
  /** Your details on the mortgage page (web's MortgageSummary tile). */
  details: { name: "clipboard-list", tone: "teal" },
  /** The Pay tab's seal. */
  pay: { name: "banknote", tone: "secondary", size: 32 },
} satisfies Record<string, IconTileProps>;
