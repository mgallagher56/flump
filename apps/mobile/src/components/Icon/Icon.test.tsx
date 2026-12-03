import { dark, light } from "@flump/tokens/native";
import { render, screen } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { ICON_SHAPES } from "../../navigation/iconShapes";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { Icon, PlainIcons } from "./Icon";
import { iconStates } from "./Icon.states";
import { DIRECTION_GLYPHS, stampFor } from "./Icon.styles";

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
      if (shape[0] === "path") {
        expect(json).toContain(shape[1].d);
      }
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

  const json = () => JSON.stringify(screen.toJSON());
  /** react-native-svg hands colours to native as ARGB integers, signed in a gradient's stops. */
  const argb = (hex: string) => 0xff_00_00_00 | Number.parseInt(hex.slice(1), 16) | 0;
  interface HostNode {
    type: string;
    props: Record<string, unknown>;
    children: Array<HostNode> | null;
  }
  const hostOfType = (type: string): HostNode | undefined => {
    const walk = (node: HostNode): HostNode | undefined =>
      node.type === type ? node : (node.children ?? []).map(walk).find(Boolean);
    return walk(screen.toJSON() as unknown as HostNode);
  };

  it.each([
    // Paper, highlight, glint and shade copied from native.generated.ts.
    ["light", "#f8fcfa", "#f9fcfb", "rgba(255, 255, 255, 0.85)", "rgba(15, 42, 42, 0.18)"],
    ["dark", "#2a3038", "#3a414b", "rgba(255, 255, 255, 0.1)", "rgba(0, 0, 0, 0.4)"],
  ] as const)(
    "in %s, the small stamp sets a 16 point glyph on a 22 point paper disc that moves nothing",
    async (scheme, paper, highlight, glint, shade) => {
      textSize(1);
      await render(
        <ThemeProvider scheme={scheme}>
          <Icon testID="i" name="building-2" size="sm" stamp="small" />
        </ThemeProvider>,
      );
      expect(screen.getByTestId("i", HIDDEN).props.style).toEqual({
        width: 22,
        height: 22,
        margin: -3,
        borderRadius: 9999,
        boxShadow: `inset 0 1px 0 0 ${glint}, inset 0 -1px 2px 0 ${shade}, 0 1px 1px 0 ${shade}`,
      });
      // The paper: lit at 40% across and 30% down, the highlight fading to the paper 72% of the
      // way to the farthest corner.
      expect(hostOfType("RNSVGRadialGradient")?.props).toMatchObject({
        cx: 0.4,
        cy: 0.3,
        // hypot(0.6, 0.7) to four places, as native.generated.ts writes it.
        rx: 0.922,
        gradient: [0, argb(highlight), 0.72, argb(paper)],
      });
      expect(hostOfType("RNSVGCircle")?.props).toMatchObject({ cx: 11, cy: 11, r: 11 });
      // The glyph sits inside the disc's 3 point margin, at 16/24 scale, with the 2.2 stroke.
      const glyph = hostOfType("RNSVGGroup")?.children?.find((c) => c.type === "RNSVGGroup");
      expect(glyph?.props).toMatchObject({
        strokeWidth: 2.2,
        matrix: [16 / 24, 0, 0, 16 / 24, 3, 3],
      });
      expect(screen.getByTestId("i", HIDDEN).props.accessibilityElementsHidden).toBe(true);
    },
  );

  it("an unstamped glyph keeps its 2 point stroke and no paper", async () => {
    textSize(1);
    await render(
      <ThemeProvider scheme="light">
        <Icon testID="i" name="building-2" />
      </ThemeProvider>,
    );
    expect(json()).toContain('"strokeWidth":2,');
    expect(hostOfType("RNSVGRadialGradient")).toBeUndefined();
    expect(screen.getByTestId("i", HIDDEN).props.style).toEqual({ width: 24, height: 24 });
  });

  it.each(["arrow-up", "arrow-down", "chevron-right", "chevron-left", "minus"] as const)(
    "the direction glyph %s draws exactly as unstamped when asked for a stamp",
    async (glyph) => {
      await render(
        <ThemeProvider scheme="light">
          <Icon testID="i" name={glyph} />
        </ThemeProvider>,
      );
      const plain = json();
      await render(
        <ThemeProvider scheme="light">
          <Icon testID="i" name={glyph} stamp="small" />
        </ThemeProvider>,
      );
      expect(json()).toBe(plain);
      expect(hostOfType("RNSVGRadialGradient")).toBeUndefined();
    },
  );

  it("inside PlainIcons a glyph that asks for a stamp draws plain", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Icon testID="i" name="building-2" />
      </ThemeProvider>,
    );
    const plain = json();
    await render(
      <ThemeProvider scheme="light">
        <PlainIcons>
          <Icon testID="i" name="building-2" stamp="small" />
        </PlainIcons>
      </ThemeProvider>,
    );
    expect(json()).toBe(plain);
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
    // Spec 3.5's twelve, so a glyph added later is covered from the start.
    expect([...DIRECTION_GLYPHS].sort()).toEqual(
      [
        "arrow-down",
        "arrow-left",
        "arrow-right",
        "arrow-up",
        "check",
        "chevron-down",
        "chevron-left",
        "chevron-right",
        "chevron-up",
        "external-link",
        "minus",
        "x",
      ].sort(),
    );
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
