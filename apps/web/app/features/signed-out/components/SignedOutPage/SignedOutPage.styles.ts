import { cva } from "@repo/ui/styled-system/css";

/**
 * The width of each page's column: the marketing container less its own side padding
 * (page.gutter.md on each side), which the web shell puts outside this box, so the column is the
 * same width on both sites. The footer uses the same widths.
 */
const PAGE_COLUMN = {
  /** A guide, which is only words. */
  reading: { maxWidth: "46rem" },
  /** A single tool. */
  default: { maxWidth: "calc({sizes.5xl} - 2 * {spacing.page.gutter.md})" },
  /** The tools and guides index grids. */
  wide: { maxWidth: "calc({sizes.6xl} - 2 * {spacing.page.gutter.md})" },
} as const;

/** What the web shell's `<main>` leaves of the page's side gutter for this shell to add. */
const PAGE_SIDE = { base: "1", md: "0" } as const;

export const pageRoot = cva({
  base: { display: "flex", flexDirection: "column" },
  variants: {
    signedIn: {
      // Fills the shell's <main>, so the footer sits at the foot of the screen however short the
      // page is.
      false: { flex: "1" },
      true: {},
    },
  },
});

/**
 * The public `/tools` shell. Width, top spacing and gutters match the marketing `ToolPage` and
 * `ToolsIndexPage` containers, so the same page lines up on both sites (RESCORE B, shared item 5).
 */
export const pageContent = cva({
  base: {
    flex: 1,
    width: "100%",
    margin: "0 auto",
    // The web app shell's <main> already pads 16px (24px from md) on top and 12px (24px from md)
    // at the sides; these add only the difference, so the totals equal the marketing pages'
    // page.top (20px, 32px from lg) and page.gutter (16px, 24px from md).
    pt: { base: "1", md: "0", lg: "2" },
    pb: "12",
    px: PAGE_SIDE,
    display: "flex",
    flexDirection: "column",
    // PageHeader brings its own bottom margin, so the gap stays small; the same values as the
    // marketing ToolPage and ToolsIndexPage containers. The guide gets extra room above it.
    gap: "4",
    "& > [data-tool-guide]": { marginTop: "4" },
  },
  variants: {
    width: PAGE_COLUMN,
  },
  defaultVariants: { width: "default" },
});

/**
 * The footer on the page's own column (fix 11.4). The shared footer adds a side gutter of its own;
 * inside the web shell's `<main>` that would be a second one, and its column was a fixed width.
 */
export const pageFooter = cva({
  base: { "&&": { paddingInline: PAGE_SIDE } },
  variants: {
    width: {
      reading: { "& > div": PAGE_COLUMN.reading },
      default: { "& > div": PAGE_COLUMN.default },
      wide: { "& > div": PAGE_COLUMN.wide },
    },
  },
  defaultVariants: { width: "default" },
});
