import { dark, light } from "@flump/tokens/native";
import { render, screen } from "@testing-library/react-native";
import { Dimensions, StyleSheet, type ViewStyle } from "react-native";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { IconTile } from "./IconTile";
import { iconTileStates } from "./IconTile.states";

const HIDDEN = { includeHiddenElements: true } as const;
const boxOf = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID, HIDDEN).props.style) as ViewStyle;

afterEach(() => jest.restoreAllMocks());

describe("IconTile", () => {
  it.each([
    ["apricot", "surface.tint.apricot", "chart.debt"],
    ["teal", "surface.tint.teal", "primary"],
    ["sage", "surface.tint.sage", "chart.wealth"],
    // Violet and rose are the orb's only (STYLE-GUIDE 2.7 MC1): neutral until the redesign.
    ["violet", "surface.subtle", "text.secondary"],
    ["rose", "surface.subtle", "text.secondary"],
    ["sky", "surface.tint.sky", "chart.accentCyan"],
    ["accent", "accent.subtle", "accent"],
    ["neutral", "surface.subtle", "text.secondary"],
  ] as const)("tone %s is %s with the glyph in %s, in each theme", async (tone, tint, glyph) => {
    for (const [scheme, set] of [
      ["light", light],
      ["dark", dark],
    ] as const) {
      await render(
        <ThemeProvider scheme={scheme}>
          <IconTile testID="t" name="trending-down" tone={tone} />
        </ThemeProvider>,
      );
      expect(boxOf("t").backgroundColor).toBe(set.colors[tint]);
      expect(JSON.stringify(screen.toJSON())).toContain(JSON.stringify(set.colors[glyph]));
    }
  });

  it("debt's apricot tile uses no danger token", async () => {
    await render(
      <ThemeProvider scheme="light">
        <IconTile testID="t" name="trending-down" tone="apricot" />
      </ThemeProvider>,
    );
    const json = JSON.stringify(screen.toJSON());
    for (const token of [
      "status.danger.text",
      "status.danger.solid",
      "status.danger.bg",
    ] as const) {
      expect(json).not.toContain(light.colors[token]);
    }
  });

  it.each([
    [40, 20],
    [32, 16],
    [24, 12],
    [20, 10],
    [16, 8],
  ] as const)("a %d point tile is a circle with a %d point glyph", async (size, glyph) => {
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 });
    await render(
      <ThemeProvider scheme="light">
        <IconTile testID="t" name="building-2" tone="teal" size={size} />
      </ThemeProvider>,
    );
    expect(boxOf("t")).toMatchObject({ width: size, height: size, borderRadius: 9999 });
    // The tile's one child is the icon's own box.
    const icon = (screen.toJSON() as unknown as { children: { props: { style: unknown } }[] })
      .children[0];
    expect(icon?.props.style).toEqual({ width: glyph, height: glyph });
  });

  it("defaults to 40 points and is hidden from screen readers", async () => {
    await render(
      <ThemeProvider scheme="light">
        <IconTile testID="t" name="building-2" tone="teal" />
      </ThemeProvider>,
    );
    expect(boxOf("t")).toMatchObject({ width: 40, height: 40 });
    const tile = screen.getByTestId("t", HIDDEN);
    expect(tile.props.accessibilityElementsHidden).toBe(true);
    expect(tile.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(screen.queryByTestId("t")).toBeNull();
  });

  it.each(Object.entries(iconTileStates))(
    "%s keeps its glyph inside the tile at 200%% text",
    async (_name, props) => {
      await render(
        <ThemeProvider scheme="light" textScale={2}>
          <IconTile testID="t" {...props} />
        </ThemeProvider>,
      );
      const side = "size" in props ? props.size : 40;
      const icon = (screen.toJSON() as unknown as { children: { props: { style: ViewStyle } }[] })
        .children[0];
      // The glyph is half the tile and grows with the text to at most double: the tile's own size.
      expect(icon?.props.style.width).toBeLessThanOrEqual(side);
    },
  );
});
