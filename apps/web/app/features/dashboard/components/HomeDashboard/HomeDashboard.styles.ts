import { cva } from "@repo/ui/styled-system/css";

export const sectionsRegion = cva({
  base: {
    // Places the section cards so the first-view fold falls between cards or through a card's
    // padding, never between a card's label and its figure, for both seeded households at
    // 1280x800, 1440x900 and 390x844 (checked 2026-11-14; ruling on the first-view count).
    marginTop: "3.5",
  },
});

export const widgetGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" },
    alignItems: "stretch",
    gap: { base: "12px", md: "20px" },
    minWidth: 0,
  },
  variants: {
    // An odd last card spans both columns from md, so the grid never leaves a hole (R2-4).
    odd: {
      true: { "& > :last-child": { gridColumn: { md: "1 / -1" } } },
      false: {},
    },
  },
  defaultVariants: { odd: false },
});

/** A 44px square below md (icon only, `sizes.touch`); from md the button is unchanged. */
export const showHideButton = cva({
  base: {
    gap: "8px",
    mdDown: {
      width: "touch",
      height: "touch",
      minWidth: "touch",
      minHeight: "touch",
      paddingX: "0",
      flexShrink: 0,
    },
  },
});

/** The page header: the h1 alone, since "Choose what shows here" moved to the sections heading. */
export const dashboardHeader = cva({
  base: {
    // The page's section gap (spacing.page.section) is the only space before the hero; PageHeader's
    // own bottom margin doubled it to about 56px at 1280. `:is(header)` outranks that margin.
    "&:is(header)": { marginBottom: "0" },
  },
});

/** The button's words, hidden below md where the icon stands alone. */
export const showHideText = cva({
  base: { display: { base: "none", md: "inline" } },
});

/** Setup and check-in rows sit close together so they read as one group (law of proximity). */
export const housekeepingGroup = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
    minWidth: 0,
    _empty: { display: "none" },
  },
});

/** The "Unverified estimate" sentence on its own line inside the one notice. */
export const noticeLeadLine = cva({
  base: { display: "block", marginBottom: "1" },
});

/** Your accounts and Net worth history, one line under the cards: 16px below them (12px + 4px). */
export const accountsLinks = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: "5",
    marginTop: "1",
  },
});

/** A small text link in that line: Your accounts or Net worth history. */
export const homeTextLink = cva({
  base: {
    textStyle: "label.sm",
    color: "primary",
    textDecoration: "underline",
    textUnderlineOffset: "2px",
    borderRadius: "sm",
    display: "inline-flex",
    alignItems: "center",
    "@media (pointer: coarse)": { minHeight: "touch" },
    _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
  },
});
