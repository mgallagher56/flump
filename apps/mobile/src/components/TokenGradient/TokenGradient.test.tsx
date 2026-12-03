import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { TokenGradient } from "./TokenGradient";
import { tokenGradientStates } from "./TokenGradient.states";
import { linearPoints, stopPaint } from "./TokenGradient.styles";

const HIDDEN = { includeHiddenElements: true } as const;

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
/** react-native-svg hands a stop's colour to native as a signed ARGB integer. */
const argb = (rgb: number, alpha: number) => (Math.round(alpha * 255) << 24) | rgb | 0;

describe("linearPoints", () => {
  it("runs CSS angles through the centre to the box's edges", () => {
    expect(linearPoints(180)).toEqual({ x1: 0.5, y1: 0, x2: 0.5, y2: 1 });
    expect(linearPoints(90)).toEqual({ x1: 0, y1: 0.5, x2: 1, y2: 0.5 });
    expect(linearPoints(0)).toEqual({ x1: 0.5, y1: 1, x2: 0.5, y2: 0 });
    // 45deg on a square: corner to corner.
    expect(linearPoints(45)).toEqual({ x1: 0, y1: 1, x2: 1, y2: 0 });
  });
});

describe("stopPaint", () => {
  it("gives an rgba stop's alpha as the opacity, which react-native-svg reads in its place", () => {
    expect(stopPaint("rgba(248, 252, 250, 0.32)")).toEqual({
      stopColor: "#f8fcfa",
      stopOpacity: 0.32,
    });
    expect(stopPaint("#3a414b")).toEqual({ stopColor: "#3a414b", stopOpacity: 1 });
  });
});

describe("TokenGradient", () => {
  it.each([
    // text.onContrast #f8fcfa at 32% (light) and 4% (dark), fading to the same colour at 0
    // (copied from native.generated.ts).
    ["light", 0.32],
    ["dark", 0.04],
  ] as const)("in %s, the current tab's face is lit from the top", async (scheme, alpha) => {
    await render(
      <ThemeProvider scheme={scheme}>
        <TokenGradient testID="g" name="tabCurrent" borderRadius={9999} />
      </ThemeProvider>,
    );
    expect(hostOfType("RNSVGLinearGradient")?.props).toMatchObject({
      x1: 0.5,
      y1: 0,
      x2: 0.5,
      y2: 1,
      gradient: [0, argb(0xf8_fc_fa, alpha), 1, argb(0xf8_fc_fa, 0)],
    });
  });

  it("the primary button's face fades out by 60%", async () => {
    await render(
      <ThemeProvider scheme="light">
        <TokenGradient testID="g" name="buttonPrimary" />
      </ThemeProvider>,
    );
    expect(hostOfType("RNSVGLinearGradient")?.props.gradient).toEqual([
      0,
      argb(0xf8_fc_fa, 0.12),
      0.6,
      argb(0xf8_fc_fa, 0),
    ]);
  });

  it("fills and clips to its parent, takes no touches and is hidden from screen readers", async () => {
    await render(
      <ThemeProvider scheme="light">
        <TokenGradient testID="g" {...tokenGradientStates.buttonPrimary} />
      </ThemeProvider>,
    );
    const layer = screen.getByTestId("g", HIDDEN);
    expect(StyleSheet.flatten(layer.props.style)).toEqual({
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      overflow: "hidden",
      borderRadius: 16,
    });
    expect(layer.props.pointerEvents).toBe("none");
    expect(layer.props.accessibilityElementsHidden).toBe(true);
    expect(screen.queryByTestId("g")).toBeNull();
  });

  it("draws the stamp's paper as a radial gradient from the generated centre and radius", async () => {
    await render(
      <ThemeProvider scheme="dark">
        <TokenGradient testID="g" name="stampDisc" />
      </ThemeProvider>,
    );
    expect(hostOfType("RNSVGRadialGradient")?.props).toMatchObject({
      cx: 0.4,
      cy: 0.3,
      rx: 0.922,
      gradient: [0, argb(0x3a_41_4b, 1), 0.72, argb(0x2a_30_38, 1)],
    });
  });
});
