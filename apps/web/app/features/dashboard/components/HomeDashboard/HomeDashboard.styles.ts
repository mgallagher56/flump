import { cva } from "@repo/ui/styled-system/css";

/** Home alone is wider than other pages, from where three columns fit (owner, 25 December 2026). */
export const dashboardPage = cva({ base: { "2xl": { maxWidth: "110rem" } } });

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
