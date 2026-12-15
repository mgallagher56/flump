import { spacing } from "@flump/tokens/native";
import { factGridStyles } from "./factGrid";

const theme = { spacing };

describe("factGridStyles", () => {
  it("two across, 16 down and 24 across: half the column gap either side of each cell", () => {
    expect(factGridStyles(theme, 2, "4", "6")).toEqual({
      grid: {
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "flex-start",
        rowGap: 16,
        marginHorizontal: -12,
      },
      cell: { width: "50%", paddingHorizontal: 12 },
      full: { width: "100%", paddingHorizontal: 12 },
    });
  });

  it("three across, 12 down: a third each", () => {
    const { grid, cell } = factGridStyles(theme, 3, "3", "6");
    expect(grid.rowGap).toBe(12);
    expect(cell).toEqual({ width: `${100 / 3}%`, paddingHorizontal: 12 });
  });

  it("four across, 12 both ways: a quarter each (an invoice's totals)", () => {
    const { grid, cell } = factGridStyles(theme, 4, "3", "3");
    expect(grid.rowGap).toBe(12);
    expect(cell).toEqual({ width: "25%", paddingHorizontal: 6 });
  });

  it("the outer cells line up with the card: a cell's content is (width - gaps) / columns", () => {
    // On a 600 card, three across with 24 between: (600 - 2 * 24) / 3 = 184 each.
    const { grid, cell } = factGridStyles(theme, 3, "3", "6");
    const reach = 600 - 2 * Number(grid.marginHorizontal);
    const content = reach / 3 - 2 * Number(cell.paddingHorizontal);
    expect(content).toBe(184);
  });
});
