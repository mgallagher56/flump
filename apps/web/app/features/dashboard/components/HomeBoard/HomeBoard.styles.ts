import { cva } from "@repo/ui/styled-system/css";

/** Everything on Home from the net worth card down. */
export const boardRegion = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: { base: "3", md: "5" },
    minWidth: 0,
  },
});

/** What the columns and the cards' own shapes answer to: the room there is, not the window's. */
export const boardRoom = cva({
  base: { containerType: "inline-size", containerName: "sections", minWidth: 0 },
});

/**
 * Home's cards and charts, two columns at every width and three where the page is wide enough. A
 * card is four rows and a chart eight, so two cards sit beside one chart. Any height a chart has
 * over them goes to the row of the cards' graphs, the only one that can use it.
 */
export const boardGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gridAutoRows: "auto auto minmax(max-content, 0fr) auto",
    // 12px apart on a phone, stacked or side by side (the control gap check), 20px from md.
    gap: { base: "3", md: "5" },
    listStyle: "none",
    margin: 0,
    minWidth: 0,
    padding: 0,
    position: "relative",
    _homeThreeColumns: { gridTemplateColumns: "repeat(3, minmax(0, 1fr))" },
  },
});

/** One card's or chart's place. What it spans at each width is worked out by `homeGridSpans`. */
export const boardSlot = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gridTemplateRows: "subgrid",
    gap: "0",
    minWidth: 0,
    position: "relative",
  },
  variants: {
    narrowColumns: { 1: { gridColumn: "span 1" }, 2: { gridColumn: "span 2" } },
    narrowRows: { 1: { gridRow: "span 4" }, 2: { gridRow: "span 8" } },
    twoColumns: {
      1: { _homeTwoCharts: { gridColumn: "span 1" } },
      2: { _homeTwoCharts: { gridColumn: "span 2" } },
    },
    twoRows: {
      1: { _homeTwoCharts: { gridRow: "span 4" } },
      2: { _homeTwoCharts: { gridRow: "span 8" } },
    },
    threeColumns: {
      1: { _homeThreeColumns: { gridColumn: "span 1" } },
      2: { _homeThreeColumns: { gridColumn: "span 2" } },
      3: { _homeThreeColumns: { gridColumn: "span 3" } },
    },
    threeRows: {
      1: { _homeThreeColumns: { gridRow: "span 4" } },
      2: { _homeThreeColumns: { gridRow: "span 8" } },
    },
    isArranging: {
      true: {
        cursor: "grab",
        userSelect: "none",
        borderRadius: "card",
        outline: "1px dashed token(colors.border.strong)",
        outlineOffset: "3px",
      },
    },
    isDragged: { true: { cursor: "grabbing", backgroundColor: "surface.subtle", zIndex: "2" } },
  },
});

/** The card itself, which is the part that follows the pointer. */
export const boardContent = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gridTemplateRows: "subgrid",
    gridRow: "1 / -1",
    gap: "0",
    minWidth: 0,
  },
});

/** Holds a chart's place until its figures arrive. */
export const boardWait = cva({
  base: {
    gridRow: "1 / -1",
    minHeight: "20.5rem",
    borderRadius: "card",
    backgroundColor: "surface.sunken",
  },
});
