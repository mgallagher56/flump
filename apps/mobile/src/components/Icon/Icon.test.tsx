import { nativeGlyphs } from "@flump/icons/native";
import { dark, light } from "@flump/tokens/native";
import { render, screen } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { DIRECTION_SHAPES } from "../../navigation/directionShapes";
import { STAMP_GLYPHS } from "../../navigation/stampGlyphs";
import { asElement, hostElements, numberProp, stringProp } from "../../testing/hostTree";
import type { HostElement } from "../../testing/hostTree";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Icon, PlainIcons } from "./Icon";
import { iconStates } from "./Icon.states";
import { DIRECTION_GLYPHS, stampFor } from "./Icon.styles";

const hostOfType = (type: string): HostElement | undefined =>
  hostElements().find((node) => node.type === type);

const HIDDEN = { includeHiddenElements: true } as const;

/** React Native's Jest window has a font scale of 2; set the phone's text size for one test. */
const textSize = (fontScale: number) =>
  jest.spyOn(Dimensions, "get").mockReturnValue({ width: 390, height: 800, scale: 2, fontScale });

afterEach(() => jest.restoreAllMocks());

/** react-native-svg hands colours to native as ARGB integers, signed in a gradient's stops. */
const argb = (hex: string) => 0xff_00_00_00 | Number.parseInt(hex.slice(1), 16) | 0;

const json = () => JSON.stringify(screen.toJSON());

/** react-native-svg's paint for a solid colour: ARGB as an unsigned integer. */
const paint = (hex: string) => ({
  type: 0,
  payload: (0xff_00_00_00 | Number.parseInt(hex.slice(1), 16)) >>> 0,
});
/** The mask's cut: opaque black. */
const BLACK = { type: 0, payload: 0xff_00_00_00 };

describe("Icon", () => {
  it("draws a stamp glyph's solid form from @flump/icons: bodies filled, details cut out", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Icon testID="i" name="credit-card" />
      </ThemeProvider>,
    );
    const ink = paint(light.colors["text.secondary"]);
    const paths = hostElements().filter((n) => n.type === "RNSVGPath");
    // credit-card is a body and two details (packages/icons/svg/credit-card.svg).
    // The mask's cuts come first in the tree, then the inked body.
    const [bodyPart, stripePart, numberPart] = nativeGlyphs["credit-card"].parts;
    expect(paths.map((p) => stringProp(p, "d"))).toEqual([
      stripePart?.d,
      numberPart?.d,
      bodyPart?.d,
    ]);
    const [stripe, number, body] = paths;
    // The body fills in the ink with its 2 unit outline; the details stroke black in the mask.
    expect(body?.props).toMatchObject({ fill: ink, stroke: ink, strokeWidth: 2 });
    expect(stripe?.props).toMatchObject({ fill: null, stroke: BLACK, strokeWidth: 2 });
    expect(number?.props).toMatchObject({ fill: null, stroke: BLACK, strokeWidth: 1.75 });
    const mask = hostOfType("RNSVGMask");
    expect(mask?.props).toMatchObject({ x: 0, y: 0, width: 24, height: 24, maskUnits: 1 });
    // Both drawn at 0.92 about the centre (forms.ts GLYPH_SCALE).
    const scaled = hostElements().filter((n) => n.props.matrix?.[0] === 0.92);
    expect(scaled).toHaveLength(2);
    const svg = screen.getByTestId("i", HIDDEN);
    expect(svg.props.accessibilityElementsHidden).toBe(true);
    expect(svg.props.importantForAccessibility).toBe("no-hide-descendants");
  });

  it("gives each glyph its own mask, so two on one screen never share a cut-out", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Icon name="credit-card" />
        <Icon name="credit-card" />
      </ThemeProvider>,
    );
    const names = hostElements()
      .filter((n) => n.type === "RNSVGMask")
      .map((n) => stringProp(n, "name"));
    expect(names).toHaveLength(2);
    expect(new Set(names).size).toBe(2);
  });

  it("a glyph with nothing to cut draws no mask; a stem strokes in the ink at its weight", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Icon name="hand-coins" />
      </ThemeProvider>,
    );
    // hand-coins: a body (the coin) and two stems, no details.
    expect(hostOfType("RNSVGMask")).toBeUndefined();
    const stems = hostElements().filter((n) => n.type === "RNSVGPath" && n.props.fill === null);
    expect(stems.map((p) => numberProp(p, "strokeWidth"))).toEqual([2.5, 2.5]);
  });

  it("a slash is inked over its own wider cut", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Icon name="eye-off" />
      </ThemeProvider>,
    );
    const slash = nativeGlyphs["eye-off"].parts.find((p) => p.role === "slash")?.d;
    const drawn = hostElements().filter((n) => n.type === "RNSVGPath" && n.props.d === slash);
    expect(drawn).toHaveLength(2);
    expect(drawn[0]?.props).toMatchObject({ stroke: BLACK, strokeWidth: 4.4 });
    expect(drawn[1]?.props).toMatchObject({
      stroke: paint(light.colors["text.secondary"]),
      strokeWidth: 2.2,
    });
  });

  it("every stamp name draws the glyph of the same name from @flump/icons", () => {
    const byName = new Map(Object.entries(nativeGlyphs));
    for (const [name, glyph] of Object.entries(STAMP_GLYPHS)) {
      expect([name, glyph === byName.get(name)]).toEqual([name, true]);
    }
  });

  it.each([
    "arrow-up",
    "arrow-down",
    "chevron-right",
    "chevron-left",
    "chevron-down",
    "minus",
    "check",
    "x",
  ] as const)(
    "the direction glyph %s keeps lucide's line shape with a 2 point round stroke",
    async (glyph) => {
      await render(
        <ThemeProvider scheme="light">
          <Icon name={glyph} />
        </ThemeProvider>,
      );
      const paths = hostElements().filter((n) => n.type === "RNSVGPath");
      expect(paths.map((p) => stringProp(p, "d"))).toEqual(DIRECTION_SHAPES[glyph]);
      expect(hostOfType("RNSVGMask")).toBeUndefined();
      const group = hostElements().find((n) => n.type === "RNSVGGroup" && n.props.strokeWidth);
      expect(group?.props).toMatchObject({ strokeWidth: 2, strokeLinecap: 1, strokeLinejoin: 1 });
    },
  );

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
      // house: its body fills in the colour.
      const body = hostElements().find((n) => n.type === "RNSVGPath" && n.props.fill !== null);
      expect(body?.props).toMatchObject({ fill: paint(set.colors[token]) });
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
      // The glyph sits inside the disc's 3 point margin, at 16/24 scale, in its solid form.
      const glyph = hostOfType("RNSVGGroup")
        ?.children.map(asElement)
        .find((c) => c?.type === "RNSVGGroup");
      expect(glyph?.props).toMatchObject({ matrix: [16 / 24, 0, 0, 16 / 24, 3, 3] });
      expect(hostOfType("RNSVGMask")).toBeDefined();
      expect(screen.getByTestId("i", HIDDEN).props.accessibilityElementsHidden).toBe(true);
    },
  );

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)(
    "in %s, the hero's stamp is the same disc as a see-through tint, with no paper or shadow",
    async (scheme, { colors }) => {
      textSize(1);
      await render(
        <ThemeProvider scheme={scheme}>
          <Icon testID="i" name="info" size="sm" color="onHero" stamp="hero" />
        </ThemeProvider>,
      );
      expect(screen.getByTestId("i", HIDDEN)).toHaveStyle({ width: 22, height: 22, margin: -3 });
      expect(screen.getByTestId("i", HIDDEN)).not.toHaveStyle({ boxShadow: expect.anything() });
      expect(hostOfType("RNSVGCircle")?.props).toMatchObject({
        r: 10.5,
        fill: paint(colors["text.onContrast"]),
        fillOpacity: 0.28,
        stroke: paint(colors["text.onHero"]),
        strokeOpacity: 0.25,
      });
      expect(hostOfType("RNSVGRadialGradient")).toBeUndefined();
    },
  );

  it("an unstamped glyph draws its solid form with no paper", async () => {
    textSize(1);
    await render(
      <ThemeProvider scheme="light">
        <Icon testID="i" name="building-2" />
      </ThemeProvider>,
    );
    expect(hostOfType("RNSVGMask")).toBeDefined();
    expect(hostOfType("RNSVGRadialGradient")).toBeUndefined();
    expect(screen.getByTestId("i", HIDDEN).props.style).toEqual({ width: 24, height: 24 });
  });

  it.each([
    "arrow-up",
    "arrow-down",
    "chevron-right",
    "chevron-left",
    "chevron-down",
    "minus",
    "check",
    "x",
  ] as const)(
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

  it("inside PlainIcons a glyph that asks for a stamp draws plain, in its line form", async () => {
    textSize(1);
    await render(
      <ThemeProvider scheme="light">
        <PlainIcons>
          <Icon testID="i" name="credit-card" stamp="small" />
        </PlainIcons>
      </ThemeProvider>,
    );
    expect(hostOfType("RNSVGRadialGradient")).toBeUndefined();
    expect(hostOfType("RNSVGMask")).toBeUndefined();
    expect(screen.getByTestId("i", HIDDEN).props.style).toEqual({ width: 24, height: 24 });
    // Every part stroked at 2 in the ink, none filled (A2: a filled primary button's glyph).
    const paths = hostElements().filter((n) => n.type === "RNSVGPath");
    expect(paths.map((p) => stringProp(p, "d"))).toEqual(
      nativeGlyphs["credit-card"].parts.map((p) => p.d),
    );
    expect(paths.map((p) => p.props.fill === null)).toEqual([true, true, true]);
    const group = hostElements().find((n) => n.type === "RNSVGGroup" && n.props.strokeWidth);
    expect(group?.props).toMatchObject({
      stroke: paint(light.colors["text.secondary"]),
      strokeWidth: 2,
      // 0.92 about the centre: 12 - 12 x 0.92 = 0.96.
      matrix: [0.92, 0, 0, 0.92, expect.closeTo(0.96, 6), expect.closeTo(0.96, 6)],
    });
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
      "check",
      "x",
      "chevron-down",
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
