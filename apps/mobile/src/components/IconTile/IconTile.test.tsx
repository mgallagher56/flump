import { render, screen } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { hostElements, inkedPaths } from "../../testing/hostTree";
import type { HostElement } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { IconTile } from "./IconTile";
import { iconTileStates } from "./IconTile.states";

const HIDDEN = { includeHiddenElements: true } as const;
const boxOf = (testID: string) => viewStyle(screen.getByTestId(testID, HIDDEN).props.style);

/** React Native's Jest window has a font scale of 2; set the phone's text size for one test. */
const textSize = (fontScale: number) =>
  jest.spyOn(Dimensions, "get").mockReturnValue({ width: 390, height: 800, scale: 2, fontScale });

afterEach(() => jest.restoreAllMocks());

function hostsOfType(type: string): Array<HostElement> {
  return hostElements().filter((node) => node.type === type);
}
/** react-native-svg hands a solid colour to native as an unsigned ARGB integer. */
const brush = (hex: string) => ({
  type: 0,
  payload: (0xff_00_00_00 | Number.parseInt(hex.slice(1), 16)) >>> 0,
});
/** A gradient's stops carry the same integer, signed. */
const signed = (hex: string) => 0xff_00_00_00 | Number.parseInt(hex.slice(1), 16) | 0;

const ring = () => hostsOfType("RNSVGCircle")[1];
/** The group that places the glyph in the seal (the glyph's own 0.92 scale sits inside it). */
const glyph = () =>
  hostsOfType("RNSVGGroup").find((g) => {
    const matrix: unknown = g.props.matrix;
    return Array.isArray(matrix) && matrix[0] !== 0.92;
  });
/** The inks of the glyph's parts. */
const glyphInks = (): Array<unknown> =>
  inkedPaths().map((p) => {
    const stroke: unknown = p.props.stroke;
    return stroke;
  });

describe("IconTile", () => {
  // Inks copied from native.generated.ts (spec table 3.1), not read from the component.
  it.each([
    ["teal", "#0b6b5d", "#6fd0ba"],
    ["sage", "#64885c", "#9ad0a0"],
    ["apricot", "#c26a18", "#eda45f"],
    ["sky", "#2f7fa0", "#6db5d6"],
    ["slate", "#758f9d", "#7c8cae"],
    ["accent", "#1a596c", "#84d7e4"],
    ["neutral", "#0b6b5d", "#6fd0ba"],
    ["secondary", "#2f4a4a", "#cdd1d7"],
    ["violet", "#7e67a8", "#a98fe0"],
    ["rose", "#b03f6a", "#e58aa2"],
  ] as const)(
    "tone %s inks the ring and glyph %s in light and %s in dark",
    async (tone, lightInk, darkInk) => {
      for (const [scheme, ink, opacity] of [
        ["light", lightInk, 0.4],
        ["dark", darkInk, 0.5],
      ] as const) {
        await render(
          <ThemeProvider scheme={scheme}>
            <IconTile testID="t" name="trending-down" tone={tone} />
          </ThemeProvider>,
        );
        expect(ring()?.props).toMatchObject({ stroke: brush(ink), strokeOpacity: opacity });
        // trending-down is two stems, inked in the tone.
        expect(glyphInks()).toEqual([brush(ink), brush(ink)]);
      }
    },
  );

  it("debt's apricot stamp uses no danger colour", async () => {
    await render(
      <ThemeProvider scheme="light">
        <IconTile testID="t" name="trending-down" tone="apricot" />
      </ThemeProvider>,
    );
    const json = JSON.stringify(screen.toJSON());
    // status.danger.text and .solid in light, as brushes.
    for (const hex of ["#a13a2b", "#b64030"]) {
      expect(json).not.toContain(String(brush(hex).payload));
    }
  });

  it.each([
    [
      "light",
      "#f9fcfb",
      "#f8fcfa",
      "rgba(255, 255, 255, 0.8)",
      "rgba(15, 42, 42, 0.16)",
      "rgba(15, 42, 42, 0.18)",
    ],
    [
      "dark",
      "#3a414b",
      "#2a3038",
      "rgba(255, 255, 255, 0.12)",
      "rgba(0, 0, 0, 0.4)",
      "rgba(0, 0, 0, 0.4)",
    ],
  ] as const)(
    "in %s, the paper runs from the highlight at 40%%/30%% to the paper at 70%%, with rim, press and drop",
    async (scheme, highlight, paper, edge, press, shade) => {
      await render(
        <ThemeProvider scheme={scheme}>
          <IconTile testID="t" name="building-2" tone="teal" />
        </ThemeProvider>,
      );
      expect(hostsOfType("RNSVGRadialGradient")[0]?.props).toMatchObject({
        cx: 0.4,
        cy: 0.3,
        // hypot(0.6, 0.7) to four places, as native.generated.ts writes it.
        rx: 0.922,
        gradient: [0, signed(highlight), 0.7, signed(paper)],
      });
      expect(boxOf("t").boxShadow).toBe(
        `inset 0 1px 0 0 ${edge}, inset 0 -2px 3px 0 ${press}, 0 1px 2px 0 ${shade}`,
      );
    },
  );

  it.each([
    // size, glyph points before the 0.84 scale (the stamp sheet's rule).
    [40, 20],
    [32, 19],
    [24, 14],
    [20, 16],
    [16, 12],
  ] as const)(
    "a %d point stamp is a circle with the ring and a %d point glyph at 0.84",
    async (size, points) => {
      textSize(1);
      await render(
        <ThemeProvider scheme="light">
          <IconTile testID="t" name="building-2" tone="teal" size={size} />
        </ThemeProvider>,
      );
      expect(boxOf("t")).toMatchObject({ width: size, height: size, borderRadius: 9999 });
      // Ring band 0.431W to 0.445W: its middle and its width (ruling 4: at every size).
      expect(ring()?.props.r).toBeCloseTo(0.438 * size, 6);
      expect(ring()?.props.strokeWidth).toBeCloseTo(0.014 * size, 6);
      const drawn = points * 0.84;
      const inset = (size - drawn) / 2;
      // The glyph's solid form: building-2's windows cut out through a mask.
      expect(hostsOfType("RNSVGMask")).toHaveLength(1);
      const matrix = glyph()?.props.matrix as Array<number>;
      expect(matrix[0]).toBeCloseTo(drawn / 24, 6);
      expect(matrix[4]).toBeCloseTo(inset, 6);
      expect(matrix[5]).toBeCloseTo(inset, 6);
    },
  );

  it.each([
    [1.5, 60],
    [2, 80],
    [3, 80],
  ])(
    "grows with the text size: at %d times a 40 point stamp is %d, never more than double",
    async (scale, side) => {
      textSize(scale);
      await render(
        <ThemeProvider scheme="light">
          <IconTile testID="t" name="building-2" tone="teal" />
        </ThemeProvider>,
      );
      expect(boxOf("t")).toMatchObject({ width: side, height: side });
    },
  );

  it("defaults to 40 points and is hidden from screen readers", async () => {
    textSize(1);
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
    "%s keeps its glyph inside the ring at 200%% text",
    async (_name, props) => {
      await render(
        <ThemeProvider scheme="dark" textScale={2}>
          <IconTile testID="t" {...props} />
        </ThemeProvider>,
      );
      const side = boxOf("t").width as number;
      const drawn = ((glyph()?.props.matrix as Array<number> | undefined)?.[0] ?? Number.NaN) * 24;
      expect(drawn).toBeLessThan((ring()?.props.r as number) * 2);
      expect(side).toBeLessThanOrEqual(("size" in props ? props.size : 40) * 2);
    },
  );
});
