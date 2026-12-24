import { cva } from "@repo/ui/styled-system/css";

/**
 * The sections block: the net worth card first, full width, then the section cards, the "Choose
 * what shows here" control and the one notice (H2, 20 December 2026).
 */
export const sectionsRegion = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: { base: "3", md: "5" },
    minWidth: 0,
  },
});

/**
 * The section cards, two columns at every width, phones included, so more show at once (H2). The
 * cards fit a 320px screen: each card steps its padding and figure down by its own width.
 */
export const widgetGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    alignItems: "stretch",
    containerType: "inline-size",
    containerName: "sections",
    // 12px apart on a phone, stacked or side by side (the control gap check), 20px from md.
    gap: { base: "3", md: "5" },
    minWidth: 0,
  },
  variants: {
    // An odd last card spans both columns, so the grid never leaves a hole (R2-4).
    odd: {
      true: { "& > :last-child": { gridColumn: "1 / -1" } },
      false: {},
    },
  },
  defaultVariants: { odd: false },
});

/** The row under the cards that holds "Choose what shows here", at its end. */
export const sectionsFoot = cva({
  base: { display: "flex", justifyContent: "flex-end", minWidth: 0 },
});

/** "Choose what shows here": a small quiet control with its icon and words at every width. */
export const showHideButton = cva({
  base: { gap: "2" },
});

/** The page header: the h1 with the page's help button. */
export const dashboardHeader = cva({
  base: {
    // The page's section gap (spacing.page.section) is the only space before the hero; PageHeader's
    // own bottom margin doubled it to about 56px at 1280. `:is(header)` outranks that margin.
    "&:is(header)": { marginBottom: "0" },
  },
});

/** The setup checklist's group, gone when it has nothing to show. */
export const housekeepingGroup = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
    minWidth: 0,
    _empty: { display: "none" },
  },
});
