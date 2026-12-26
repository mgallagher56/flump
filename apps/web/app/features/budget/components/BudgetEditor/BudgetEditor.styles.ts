import { cva, sva } from "@repo/ui/styled-system/css";

/** The editor card: a heading, a quiet "saves as you go" line and one section per category. */
export const budgetEditor = sva({
  slots: ["root", "header", "title", "hint", "paymentDates", "sections", "childCosts", "foot"],
  base: {
    // 16px on a phone so each entry fits two lines at 375; the card's usual 28px from md.
    root: { p: { base: "4", md: "7", _besideMenu: "4" } },
    header: { display: "flex", flexDirection: "column", gap: "1", mb: "4" },
    title: { margin: "0", textStyle: "heading.sm", color: "text.primary" },
    hint: { margin: "0", textStyle: "body.sm", color: "text.muted" },
    paymentDates: { alignSelf: "flex-start", mt: "2" },
    sections: { display: "flex", flexDirection: "column", gap: "6" },
    childCosts: { mt: "6" },
    foot: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "3",
      mt: "6",
      pt: "4",
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "border.subtle",
    },
  },
});

/** One category: its heading with the add row, then its entry rows. */
export const editorSection = sva({
  slots: ["root", "headingRow", "heading", "list", "empty"],
  base: {
    root: {
      display: "flex",
      flexDirection: "column",
      gap: "2",
      "&:not(:first-child)": {
        pt: "6",
        borderTopWidth: "1px",
        borderTopStyle: "solid",
        borderTopColor: "border.subtle",
      },
    },
    headingRow: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "3",
      flexWrap: "wrap",
    },
    heading: { margin: "0", mr: "auto", textStyle: "label.md", color: "text.primary" },
    list: { listStyle: "none", margin: "0", p: "0" },
    empty: { margin: "0", textStyle: "body.sm", color: "text.muted" },
  },
});

/**
 * An entry row in two lines on a phone and beside a tablet's open side menu (flex wrap): name and amount, then how often, the essential
 * switch and delete, each line sized on its own. One grid line from md: name, amount, how often,
 * essential, delete.
 */
export const entryRow = cva({
  base: {
    display: { base: "flex", md: "grid", _besideMenu: "flex" },
    flexWrap: "wrap",
    // Fixed columns from md (each row is its own grid), so rows with no essential switch, such
    // as money in and savings, line up with the rest.
    // The last column is the delete button's, fixed so the add row (which has none) keeps the
    // same widths as a saved row (owner item 26).
    gridTemplateColumns: { md: "minmax(0, 1fr) 140px 120px 136px 44px" },
    // 12px between bordered controls both ways: how often (about 100px), Essential (about 120px)
    // and delete (about 50px) still share the second line at 375. At 4px across and 8px down the
    // fields ran together.
    columnGap: "3",
    rowGap: "3",
    alignItems: "center",
    py: "3",
    fontVariantNumeric: "tabular-nums",
    // The name: fills the first line beside the amount (104px plus the 12px gap) on a phone.
    "& > :first-child": {
      order: { base: 1, md: 0, _besideMenu: 1 },
      flex: { base: "1 1 calc(100% - 116px)", md: "none", _besideMenu: "1 1 calc(100% - 116px)" },
      minWidth: 0,
    },
    "&:not(:last-child)": {
      borderBottomWidth: "1px",
      borderBottomStyle: "solid",
      borderBottomColor: "border.subtle",
    },
  },
});

/** The amount, frequency and essential controls take their own places in the row. */
export const rowControls = cva({
  base: { display: "contents" },
});

export const amountField = cva({
  base: {
    order: { base: 2, md: 0, _besideMenu: 2 },
    width: { base: "104px", md: "100%", _besideMenu: "104px" },
    fontVariantNumeric: "tabular-nums",
  },
});

export const frequencyField = cva({
  base: {
    order: { base: 3, md: 0, _besideMenu: 3 },
    // Its natural width on a phone, so "a month" and its arrow are never cut short.
    flexShrink: 0,
  },
});

export const essentialField = cva({
  // Its own width on a phone, so delete still fits at the end of the second line.
  base: {
    order: { base: 4, md: 0, _besideMenu: 4 },
    flex: { base: "0 0 auto", md: "none", _besideMenu: "0 0 auto" },
  },
});

export const removeCell = cva({
  base: {
    order: { base: 5, md: 0, _besideMenu: 5 },
    marginInlineStart: { base: "auto", md: "0", _besideMenu: "auto" },
    justifySelf: "end",
  },
});

/** Ownership and share (E34 C1): a line of its own under the row, on a phone and from md. */
export const ownershipCell = cva({
  base: {
    order: { base: 6, md: 0, _besideMenu: 6 },
    flex: { base: "1 1 100%", md: "none", _besideMenu: "1 1 100%" },
    gridColumn: { md: "1 / -1" },
  },
});

/**
 * The add row under each section's heading (owner item 26): the same columns, sizes and phone ordering
 * as a saved entry row (name, amount, how often, Essential, the delete column, sole or joint), so
 * the new entry's fields sit exactly under the saved ones. Its Add and Cancel take the last line.
 */
export const addRow = cva({
  base: {
    width: "100%",
    display: { base: "flex", md: "grid", _besideMenu: "flex" },
    flexWrap: "wrap",
    gridTemplateColumns: { md: "minmax(0, 1fr) 140px 120px 136px 44px" },
    columnGap: "3",
    rowGap: "3",
    alignItems: "center",
    py: "3",
    fontVariantNumeric: "tabular-nums",
    "& > :first-child": {
      order: { base: 1, md: 0, _besideMenu: 1 },
      flex: { base: "1 1 calc(100% - 116px)", md: "none", _besideMenu: "1 1 calc(100% - 116px)" },
      minWidth: 0,
    },
  },
});

export const addActions = cva({
  base: {
    order: { base: 7, md: 0, _besideMenu: 7 },
    flex: { base: "1 1 100%", md: "none", _besideMenu: "1 1 100%" },
    gridColumn: { md: "1 / -1" },
    display: "flex",
    alignItems: "center",
    gap: "2",
  },
});

/** A linked row's name: text, not a field, as it comes from a saved detail (items 7 and 33b). */
export const linkedName = cva({
  base: { textStyle: "body.md", color: "text.primary", minWidth: 0 },
});

/** A linked figure or its "a month", in line with the fields of the rows around it. */
export const linkedAmount = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

/** Where a row's figure comes from, on a line of its own under the row. */
export const sourceLine = cva({
  base: {
    order: { base: 6, md: 0, _besideMenu: 6 },
    flex: { base: "1 1 100%", md: "none", _besideMenu: "1 1 100%" },
    gridColumn: { md: "1 / -1" },
    margin: "0",
    textStyle: "body.sm",
    color: "text.secondary",
  },
});

export const sourceLink = cva({
  base: {
    color: "primary",
    fontWeight: "semibold",
    textDecoration: "underline",
    textUnderlineOffset: "3px",
  },
});

/** An amount inside running text, such as the remove confirmation. */
export const figure = cva({
  base: { fontVariantNumeric: "tabular-nums" },
});
