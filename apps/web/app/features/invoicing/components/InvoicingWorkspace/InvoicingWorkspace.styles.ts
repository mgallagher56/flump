import { cva } from "@repo/ui/styled-system/css";

export const workspaceStack = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6",
    fontVariantNumeric: "tabular-nums",
  },
});

export const sectionCard = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    p: "5",
    borderRadius: "xl",
    bg: "surface.card",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
  },
});

/** The status pill with its restore to draft icon button beside it. */
export const statusGroup = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "1",
  },
});

export const sectionHeaderRow = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "3",
  },
});

export const sectionTitle = cva({
  base: {
    fontSize: "lg",
    fontWeight: "semibold",
    color: "text.primary",
  },
});

export const sectionSubtitle = cva({
  base: {
    fontSize: "sm",
    color: "text.secondary",
  },
});

export const formGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr", md: "repeat(3, minmax(0, 1fr))" },
    columnGap: "4",
    rowGap: "5",
    alignItems: "start",
  },
});

/** A field that spans two columns of `formGrid` from md (Log work's description). */
export const wideField = cva({
  base: {
    md: { gridColumn: "span 2" },
  },
});

/** FormField's label (label.md, semibold, primary), for the few labels FormField cannot wrap. */
export const fieldLabel = cva({
  base: {
    textStyle: "label.md",
    fontWeight: "semibold",
    color: "text.primary",
  },
});

/** FormField's hint size and colour, for lines under a figure or a field. */
export const fieldHelper = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

/**
 * The error line under an inline edit field FormField does not wrap: FormField's size, in
 * primary ink (red stays inside the allow-listed primitives, judgement check).
 */
export const fieldError = cva({
  base: {
    textStyle: "body.sm",
    fontWeight: "semibold",
    color: "text.primary",
  },
});

export const textInputStyle = cva({
  base: {
    width: "full",
    px: "3",
    py: "2",
    borderRadius: "md",
    bg: "surface.canvas",
    color: "text.primary",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.input",
    fontSize: "sm",
    fontVariantNumeric: "tabular-nums",
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "1px",
    },
  },
});

/**
 * The extra detail box: a text input that grows downwards for a few lines. Drawn as the shared
 * TextInput (fill, border, radius, body text and focus ring), which has no multi-line form.
 */
export const textAreaStyle = cva({
  base: {
    display: "block",
    width: "full",
    minHeight: "24",
    resize: "vertical",
    px: "density.controlPadX",
    py: "density.controlPadY",
    borderRadius: "lg",
    bg: "surface.subtle",
    color: "text.primary",
    borderWidth: "1.5px",
    borderStyle: "solid",
    borderColor: "border.input",
    textStyle: "body.md",
    _motionSafe: {
      transitionProperty: "border-color, background-color, box-shadow",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
    },
    _hover: { borderColor: "border.strong" },
    _focusVisible: {
      bg: "surface.card",
      borderColor: "border.focusRing",
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "1px",
    },
  },
});

/** A field that spans every column of `formGrid`. */
export const fullRowField = cva({
  base: {
    gridColumn: "1 / -1",
  },
});

/** Between a tablet and a laptop the cells sit closer, so the description keeps the room. */
export const workLogTable = cva({
  base: {
    "& thead, & tbody": { "--table-cell-px": { md: "spacing.2", lg: "spacing.4" } },
  },
});

/**
 * The work an entry records: the only cell in the row whose words wrap, so the date, hours and
 * amounts beside it always keep to one line.
 */
export const entryText = cva({
  base: {
    minWidth: "0",
    whiteSpace: "normal",
    overflowWrap: "break-word",
    fontWeight: "medium",
  },
});

/** Who the work was for, under what was done. */
export const entryClientText = cva({
  base: {
    display: "block",
    mt: "0.5",
    fontWeight: "normal",
    color: "text.secondary",
  },
});

/** The hourly rate under the hours it was charged for. */
export const entryRateText = cva({
  base: {
    display: "block",
    mt: "0.5",
    textAlign: "end",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

/** An entry being edited: its row becomes one form across the whole table. */
export const entryEditForm = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    whiteSpace: "normal",
  },
});

export const entryEditField = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1.5",
    minWidth: "0",
  },
});

/** Why a billed entry has no buttons: two short lines, so the column stays narrow. */
export const lockedNote = cva({
  base: {
    display: "inline-block",
    maxWidth: { md: "20" },
    whiteSpace: "normal",
    textStyle: "body.sm",
    color: "text.secondary",
  },
});

/** A row's edit and delete buttons, always side by side. */
export const rowButtons = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "1",
  },
});

/** The saved extra detail under an entry's description, keeping the person's line breaks. */
export const entryNotesText = cva({
  base: {
    display: "block",
    mt: "1",
    fontSize: "xs",
    fontWeight: "normal",
    color: "text.secondary",
    whiteSpace: "pre-line",
  },
});

export const actionRow = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "3",
  },
});

export const buttonGroup = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "2",
  },
});

export const primaryButton = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "2",
    px: "4",
    py: "2",
    borderRadius: "md",
    bg: "primary.solid",
    color: "primary.foreground",
    fontSize: "sm",
    fontWeight: "semibold",
    cursor: "pointer",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "primary.border",
    _hover: {
      bg: "primary.hover",
    },
    _disabled: {
      opacity: 0.5,
      cursor: "not-allowed",
    },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
  },
});

export const secondaryButton = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "2",
    px: "3",
    py: "1.5",
    borderRadius: "md",
    bg: "surface.subtle",
    color: "text.primary",
    fontSize: "sm",
    fontWeight: "medium",
    cursor: "pointer",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
    _hover: {
      bg: "surface.sunken",
    },
    _disabled: {
      opacity: 0.5,
      cursor: "not-allowed",
    },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
  },
});

/**
 * The filters over a list: every field a FormField with one label style, the controls on one
 * row. Each field takes an equal share; the date range (two fields) takes two. Each control sits
 * on the row's bottom edge, so a label that wraps to two lines on a phone ("Search description or
 * client") grows upwards and its field stays in line with the fields beside it (Marc, 20 Dec 2026,
 * A15). The same rule as the shared TableToolbar.
 */
export const filterBar = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "flex-end",
    justifyContent: "flex-start",
    gap: "4",
    p: "4",
    "& > *": { flexGrow: 1, flexShrink: 1, flexBasis: "36", minWidth: "0" },
    "& > fieldset": { flexGrow: 2, flexBasis: "72" },
    borderRadius: "lg",
    bg: "surface.subtle",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
  },
});

export const numericValue = cva({
  base: {
    fontWeight: "semibold",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const statusPill = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    px: "2.5",
    py: "0.5",
    borderRadius: "full",
    fontSize: "xs",
    fontWeight: "semibold",
    borderWidth: "1px",
    borderStyle: "solid",
    fontVariantNumeric: "tabular-nums",
  },
  variants: {
    tone: {
      draft: {
        bg: "status.neutral.bg",
        color: "status.neutral.text",
        borderColor: "status.neutral.border",
      },
      issued: {
        bg: "status.info.bg",
        color: "status.info.text",
        borderColor: "status.info.border",
      },
      paid: {
        bg: "status.positive.bg",
        color: "status.positive.text",
        borderColor: "status.positive.border",
      },
      void: {
        bg: "surface.sunken",
        color: "text.muted",
        borderColor: "border.subtle",
      },
    },
  },
  defaultVariants: {
    tone: "draft",
  },
});

export const invoiceCardList = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
  },
});

export const invoiceCard = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
    p: "4",
    borderRadius: "lg",
    bg: "surface.subtle",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
    fontVariantNumeric: "tabular-nums",
  },
});

export const totalsGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr", sm: "repeat(4, minmax(0, 1fr))" },
    gap: "3",
    p: "3",
    borderRadius: "md",
    bg: "surface.canvas",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
    fontVariantNumeric: "tabular-nums",
  },
});

export const emptyBox = cva({
  base: {
    p: "6",
    textAlign: "center",
    borderRadius: "lg",
    bg: "surface.subtle",
    color: "text.secondary",
    fontSize: "sm",
  },
});

/** The buttons at the head of a section: they wrap under the title on a narrow screen. */
export const sectionActions = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "2",
  },
});

/** A form inside a dialog: its sections one under another, 24px apart. */
export const dialogForm = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6",
  },
});

/** Create invoice's "Work to bill": the filters, then the list of entries to pick. */
export const pickerSection = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    minWidth: "0",
    borderWidth: "0",
    p: "0",
    m: "0",
    "& > legend": {
      p: "0",
      mb: "3",
      textStyle: "heading.sm",
      color: "text.primary",
    },
  },
});

/**
 * The From date and To date pair: a group named "Date worked" for assistive technology, laid out
 * as two more filters so all the controls share one row and one label style.
 */
export const dateRangeFieldset = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "flex-start",
    gap: "4",
    minWidth: "0",
    borderWidth: "0",
    p: "0",
    m: "0",
    "& > div": { flexGrow: 1, flexShrink: 1, flexBasis: "32", minWidth: "0" },
  },
});

/** The bounded box round the entries to pick: Select all and the count on top, the list below. */
export const pickerPanel = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    minWidth: "0",
    overflow: "hidden",
    borderRadius: "lg",
    bg: "surface.card",
    borderWidth: "1px",
    borderStyle: "solid",
    // The inputs' edge colour: a clear bound in light and dark.
    borderColor: "border.input",
  },
});

/** Select all shown on the left, the selected count on the right, over the list's top edge. */
export const pickerHeader = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: "4",
    pl: "3",
    pr: "4",
    bg: "surface.subtle",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border",
  },
});

/** The selected count: readable body text, figures in tabular numbers. */
export const pickerCount = cva({
  base: {
    m: "0",
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

/**
 * The unbilled entries to pick, one per row with a line between. It scrolls past about five
 * rows; a shade at the top or bottom edge shows there is more that way (the cover strips scroll
 * with the rows and hide the shade at either end).
 */
export const pickerList = cva({
  base: {
    listStyle: "none",
    m: "0",
    p: "0",
    maxHeight: "80",
    overflowY: "auto",
    overscrollBehavior: "contain",
    bgColor: "surface.card",
    backgroundImage:
      "linear-gradient(token(colors.surface.card) 40%, transparent), linear-gradient(transparent, token(colors.surface.card) 60%), linear-gradient(token(colors.border.strong), transparent), linear-gradient(transparent, token(colors.border.strong))",
    backgroundPosition: "top, bottom, top, bottom",
    backgroundRepeat: "no-repeat",
    backgroundSize:
      "100% token(spacing.10), 100% token(spacing.10), 100% token(spacing.3), 100% token(spacing.3)",
    backgroundAttachment: "local, local, scroll, scroll",
    "& > li": {
      pl: "3",
      pr: "4",
      py: "1",
    },
    "& > li + li": {
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "border.subtle",
    },
  },
});

/** One entry's meta under its description: date, client and hours, the amount on the right. */
export const pickerMeta = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: "4",
    fontVariantNumeric: "tabular-nums",
  },
});

export const pickerAmount = cva({
  base: {
    textStyle: "numeric.sm",
    color: "text.primary",
    whiteSpace: "nowrap",
    fontVariantNumeric: "tabular-nums",
  },
});

/** The draft's totals, right-aligned as on an invoice: Subtotal, any VAT rows, then Total. */
export const totalsPanel = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    alignSelf: { base: "stretch", sm: "flex-end" },
    width: { base: "full", sm: "sm" },
    p: "4",
    borderRadius: "lg",
    bg: "surface.subtle",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
    fontVariantNumeric: "tabular-nums",
  },
});

export const totalsRow = cva({
  base: {
    display: "flex",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: "4",
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
    "& > :last-child": {
      textStyle: "numeric.sm",
      color: "text.primary",
      textAlign: "right",
    },
  },
  variants: {
    total: {
      true: {
        mt: "1",
        pt: "3",
        borderTopWidth: "1px",
        borderTopStyle: "solid",
        borderTopColor: "border",
        textStyle: "label.md",
        fontWeight: "semibold",
        color: "text.primary",
        "& > :last-child": { textStyle: "numeric.md", fontWeight: "semibold" },
      },
    },
  },
});

/** The line amount and income source, on their own row above the dialog's buttons. */
export const footerNote = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "0.5",
    textStyle: "body.sm",
    color: "text.secondary",
    // No tabular-nums on the words: Inter's tnum widens the hyphen in "Self-employed" (R2-8).
    // The figure above carries its own (footerFigure).
  },
});

export const footerFigure = cva({
  base: {
    textStyle: "numeric.md",
    fontWeight: "semibold",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});
