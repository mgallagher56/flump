import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet } from "react-native";
import type { ViewStyle } from "react-native";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { GrainLayer } from "./GrainLayer";
import { grainLayerStates } from "./GrainLayer.states";

// Jest turns every image into the number 1, so each tile gets a name the tests can tell apart.
jest.mock("../../../assets/grain/grain-standard-light.webp", () => "standard-light");
jest.mock("../../../assets/grain/grain-standard-dark.webp", () => "standard-dark");
jest.mock("../../../assets/grain/grain-figure-light.webp", () => "figure-light");
jest.mock("../../../assets/grain/grain-figure-dark.webp", () => "figure-dark");

const HIDDEN = { includeHiddenElements: true } as const;

type Listener = (on: boolean) => void;
let listeners: Record<string, Array<Listener>>;
let reduceTransparency: boolean;
let highContrast: boolean;
let darkerColours: boolean;

beforeEach(() => {
  listeners = {};
  reduceTransparency = false;
  highContrast = false;
  darkerColours = false;
  jest
    .spyOn(AccessibilityInfo, "isDarkerSystemColorsEnabled")
    .mockImplementation(() => Promise.resolve(darkerColours));
  jest
    .spyOn(AccessibilityInfo, "isReduceTransparencyEnabled")
    .mockImplementation(() => Promise.resolve(reduceTransparency));
  jest
    .spyOn(AccessibilityInfo, "isHighTextContrastEnabled")
    .mockImplementation(() => Promise.resolve(highContrast));
  jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation((name, listener) => {
    listeners[name] = [...(listeners[name] ?? []), listener as Listener];
    return { remove: jest.fn() } as never;
  });
});
afterEach(() => jest.restoreAllMocks());

interface HostNode {
  type: string;
  props: Record<string, unknown>;
  children: Array<HostNode | string> | null;
}
/** Every host image in the rendered tree, hidden ones included, in order. */
function tiles(): Array<HostNode> {
  const found: Array<HostNode> = [];
  const walk = (node: HostNode | string) => {
    if (typeof node === "string") {
      return;
    }
    if (node.type === "Image") {
      found.push(node);
    }
    for (const child of node.children ?? []) {
      walk(child);
    }
  };
  const root = screen.toJSON() as HostNode | Array<HostNode> | null;
  for (const node of Array.isArray(root) ? root : root ? [root] : []) {
    walk(node);
  }
  return found;
}
const tileStyle = (i: number) =>
  StyleSheet.flatten(tiles()[i]?.props.style as ViewStyle) as ViewStyle;

async function renderMeasured(
  width: number,
  height: number,
  {
    scheme = "light",
    strength,
  }: { scheme?: "light" | "dark"; strength?: "standard" | "figure" } = {},
) {
  await render(
    <ThemeProvider scheme={scheme}>
      <GrainLayer testID="g" strength={strength} />
    </ThemeProvider>,
  );
  await act(async () => {
    fireEvent(screen.getByTestId("g", HIDDEN), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width, height } },
    });
  });
}

describe("GrainLayer", () => {
  it("draws nothing before it is measured", async () => {
    await render(
      <ThemeProvider scheme="light">
        <GrainLayer testID="g" />
      </ThemeProvider>,
    );
    expect(tiles()).toHaveLength(0);
  });

  it("covers a 358 by 200 box with three by two tiles of 160 points, stretched", async () => {
    await renderMeasured(358, 200);
    expect(tiles()).toHaveLength(6);
    expect(tileStyle(0)).toMatchObject({ position: "absolute", width: 160, height: 160 });
    expect(tiles()[0]?.props.resizeMode).toBe("stretch");
    // Row 1, column 2: the last tile, cut off by the clip.
    expect(tileStyle(5)).toMatchObject({ top: 160, left: 320 });
  });

  it.each([
    [160, 160, 1],
    [161, 160, 2],
    [160, 161, 2],
    [0, 0, 0],
  ])("a %d by %d box takes %d tiles", async (width, height, count) => {
    await renderMeasured(width, height);
    expect(tiles()).toHaveLength(count);
  });

  it.each([
    ["light", "standard", "standard-light"],
    ["dark", "standard", "standard-dark"],
    ["light", "figure", "figure-light"],
    ["dark", "figure", "figure-dark"],
  ] as const)("in %s, %s grain draws the %s tile", async (scheme, strength, file) => {
    await renderMeasured(100, 100, { scheme, strength });
    expect(tiles()[0]?.props.source).toBe(file);
  });

  it("defaults to the standard tile", async () => {
    await renderMeasured(100, 100);
    expect(tiles()[0]?.props.source).toBe("standard-light");
  });

  it("draws nothing under Reduce transparency, and comes back when it is turned off", async () => {
    reduceTransparency = true;
    await renderMeasured(100, 100);
    expect(tiles()).toHaveLength(0);
    await act(async () => {
      for (const listener of listeners.reduceTransparencyChanged ?? []) {
        listener(false);
      }
    });
    expect(tiles()).toHaveLength(1);
  });

  it("goes when High contrast text is turned on while shown", async () => {
    await renderMeasured(100, 100);
    expect(tiles()).toHaveLength(1);
    await act(async () => {
      for (const listener of listeners.highTextContrastChanged ?? []) {
        listener(true);
      }
    });
    expect(tiles()).toHaveLength(0);
  });

  it("draws nothing under iOS Increase contrast, and comes back when it is turned off", async () => {
    darkerColours = true;
    await renderMeasured(100, 100);
    expect(tiles()).toHaveLength(0);
    await act(async () => {
      for (const listener of listeners.darkerSystemColorsChanged ?? []) {
        listener(false);
      }
    });
    expect(tiles()).toHaveLength(1);
  });

  it("draws nothing when the setting cannot be read", async () => {
    jest
      .spyOn(AccessibilityInfo, "isReduceTransparencyEnabled")
      .mockImplementation(() => Promise.reject(new Error("no native module")));
    await renderMeasured(100, 100);
    expect(tiles()).toHaveLength(0);
  });

  it("is decoration: no touches, hidden from screen readers, filling its parent", async () => {
    await renderMeasured(100, 100);
    const layer = screen.getByTestId("g", HIDDEN);
    expect(layer.props.pointerEvents).toBe("none");
    expect(layer.props.accessibilityElementsHidden).toBe(true);
    expect(layer.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(screen.queryByTestId("g")).toBeNull();
    expect(StyleSheet.flatten(layer.props.style)).toMatchObject({
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      overflow: "hidden",
    });
  });

  it.each(Object.entries(grainLayerStates))("%s renders its tile", async (_name, props) => {
    await renderMeasured(100, 100, { strength: props.strength });
    expect(tiles()[0]?.props.source).toBe(`${props.strength}-light`);
  });
});
