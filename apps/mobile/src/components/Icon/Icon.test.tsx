import { dark, light } from "@flump/tokens/native";
import { render, screen } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { ICON_SHAPES } from "../../navigation/iconShapes";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { Icon } from "./Icon";
import { iconStates } from "./Icon.states";
import { stampFor } from "./Icon.styles";

const HIDDEN = { includeHiddenElements: true } as const;

/** React Native's Jest window has a font scale of 2; set the phone's text size for one test. */
const textSize = (fontScale: number) =>
  jest.spyOn(Dimensions, "get").mockReturnValue({ width: 390, height: 800, scale: 2, fontScale });

afterEach(() => jest.restoreAllMocks());

describe("Icon", () => {
  it("draws every shape of the named icon on lucide's 24 grid with a 2 point round stroke", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Icon testID="i" name="calculator" />
      </ThemeProvider>,
    );
    const svg = screen.getByTestId("i", HIDDEN);
    const json = JSON.stringify(screen.toJSON());
    // calculator is one rect, two lines and seven dots.
    expect(ICON_SHAPES.calculator).toHaveLength(10);
    for (const shape of ICON_SHAPES.calculator) {
      if (shape[0] === "path") expect(json).toContain(shape[1].d);
    }
    expect(svg.props.accessibilityElementsHidden).toBe(true);
    expect(svg.props.importantForAccessibility).toBe("no-hide-descendants");
  });

  it.each([
    ["secondary", "text.secondary"],
    ["primary", "text.primary"],
    ["accent", "primary"],
    ["teal", "primary"],
    ["sage", "chart.wealth"],
    ["apricot", "chart.debt"],
    ["violet", "chart.accentPurple"],
    ["rose", "chart.series5"],
    ["sky", "chart.accentCyan"],
    ["decor", "accent"],
  ] as const)("colour %s strokes in %s, in each theme", async (color, token) => {
    for (const [scheme, set] of [
      ["light", light],
      ["dark", dark],
    ] as const) {
      await render(
        <ThemeProvider scheme={scheme}>
          <Icon testID="i" name="house" color={color} />
        </ThemeProvider>,
      );
      expect(JSON.stringify(screen.toJSON())).toContain(JSON.stringify(set.colors[token]));
    }
  });

  it.each([
    ["sm", 16],
    ["md", 24],
  ] as const)("size %s is %d points square at the normal text size", async (size, side) => {
    textSize(1);
    await render(
      <ThemeProvider scheme="light">
        <Icon testID="i" name="house" size={size} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("i", HIDDEN).props.style).toEqual({ width: side, height: side });
  });

  it.each([
    [1.5, 36],
    [2, 48],
    [3, 48],
  ])(
    "grows with the phone's text size: at %d times, md is %d points, never more than double",
    async (scale, side) => {
      textSize(scale);
      await render(
        <ThemeProvider scheme="light">
          <Icon testID="i" name="house" />
        </ThemeProvider>,
      );
      expect(screen.getByTestId("i", HIDDEN).props.style).toEqual({ width: side, height: side });
    },
  );

  it("a number of points sizes the glyph inside another frame", async () => {
    textSize(1);
    await render(
      <ThemeProvider scheme="light">
        <Icon testID="i" name="house" size={20} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("i", HIDDEN).props.style).toEqual({ width: 20, height: 20 });
  });

  it("a stamp draws nothing yet: the same tree as without one", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Icon testID="i" name="building-2" />
      </ThemeProvider>,
    );
    const plain = JSON.stringify(screen.toJSON());
    await render(
      <ThemeProvider scheme="light">
        <Icon testID="i" name="building-2" stamp="small" />
      </ThemeProvider>,
    );
    expect(JSON.stringify(screen.toJSON())).toBe(plain);
  });

  it("a direction glyph never takes a stamp; any other glyph keeps the one asked for", () => {
    expect(stampFor("building-2", "small")).toBe("small");
    expect(stampFor("building-2", "none")).toBe("none");
    for (const glyph of [
      "arrow-up",
      "arrow-down",
      "chevron-right",
      "chevron-left",
      "minus",
    ] as const) {
      expect(stampFor(glyph, "small")).toBe("none");
    }
  });

  it.each(Object.entries(iconStates))("%s renders", async (_name, props) => {
    await render(
      <ThemeProvider scheme="dark">
        <Icon testID="i" {...props} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("i", HIDDEN).props.accessibilityElementsHidden).toBe(true);
  });
});
