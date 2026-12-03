import { act, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { OrbGroup } from "./OrbGroup";
import { orbGroupStates } from "./OrbGroup.states";
import { ORB_TONES_BY_AREA } from "./OrbGroup.styles";
import type { OrbArea } from "./OrbGroup.styles";

// Jest turns every image into the number 1, so each W1 orb file gets a name the tests can read.
jest.mock("../../../../../packages/ui/src/assets/orbs/teal-light.webp", () => "teal-light");
jest.mock("../../../../../packages/ui/src/assets/orbs/teal-dark.webp", () => "teal-dark");
jest.mock("../../../../../packages/ui/src/assets/orbs/sky-light.webp", () => "sky-light");
jest.mock("../../../../../packages/ui/src/assets/orbs/sky-dark.webp", () => "sky-dark");
jest.mock("../../../../../packages/ui/src/assets/orbs/violet-light.webp", () => "violet-light");
jest.mock("../../../../../packages/ui/src/assets/orbs/violet-dark.webp", () => "violet-dark");
jest.mock("../../../../../packages/ui/src/assets/orbs/rose-light.webp", () => "rose-light");
jest.mock("../../../../../packages/ui/src/assets/orbs/rose-dark.webp", () => "rose-dark");

const HIDDEN = { includeHiddenElements: true } as const;

let reduceTransparency = false;
let darkerColours = false;
beforeEach(() => {
  reduceTransparency = false;
  darkerColours = false;
  jest
    .spyOn(AccessibilityInfo, "isDarkerSystemColorsEnabled")
    .mockImplementation(() => Promise.resolve(darkerColours));
  jest
    .spyOn(AccessibilityInfo, "isReduceTransparencyEnabled")
    .mockImplementation(() => Promise.resolve(reduceTransparency));
  jest.spyOn(AccessibilityInfo, "isHighTextContrastEnabled").mockResolvedValue(false);
});
afterEach(() => jest.restoreAllMocks());

async function draw(area: OrbArea, scheme: "light" | "dark" = "light") {
  await render(
    <ThemeProvider scheme={scheme}>
      <OrbGroup area={area} testID="o" />
    </ThemeProvider>,
  );
  // Let the accessibility settings answer.
  await act(async () => {});
}

const sources = () =>
  [1, 2, 3].map(
    (slot) =>
      (
        screen.getByTestId(`o-${slot}`, HIDDEN).children[0] as unknown as {
          props: { source: unknown };
        }
      ).props.source,
  );

describe("OrbGroup", () => {
  it.each([
    // Web's ORB_TONES_BY_AREA (packages/ui OrbGroup), copied by hand: slots 1 to 3.
    ["accounts", ["teal", "sky", "violet"]],
    ["budget", ["rose", "sky", "teal"]],
    ["pay", ["sky", "rose", "teal"]],
    ["debt", ["violet", "teal", "sky"]],
    ["mortgage", ["teal", "sky", "violet"]],
    ["home", ["sky", "violet", "teal"]],
    ["other", ["sky", "violet", "teal"]],
  ] as const)("%s draws W1's %j orbs in slots 1 to 3", async (area, tones) => {
    await draw(area);
    expect(sources()).toEqual(tones.map((tone) => `${tone}-light`));
    expect(screen.queryByTestId("o-4", HIDDEN)).toBeNull();
  });

  it("takes the dark files in Midnight", async () => {
    await draw("accounts", "dark");
    expect(sources()).toEqual(["teal-dark", "sky-dark", "violet-dark"]);
  });

  it("debt is never rose, in any slot", () => {
    expect(ORB_TONES_BY_AREA.debt).not.toContain("rose");
  });

  it("is decoration: no touches and hidden from screen readers", async () => {
    await draw("accounts");
    const group = screen.getByTestId("o", HIDDEN);
    expect(group.props.pointerEvents).toBe("none");
    expect(group.props.accessibilityElementsHidden).toBe(true);
    expect(group.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(screen.queryByTestId("o")).toBeNull();
  });

  it("sits in web's 112 by 56 box with web's phone slots, each round and drawn at 140%", async () => {
    await draw("accounts");
    expect(StyleSheet.flatten(screen.getByTestId("o", HIDDEN).props.style)).toMatchObject({
      position: "absolute",
      top: 0,
      right: 0,
      width: 112,
      height: 56,
    });
    const slot = (n: number) =>
      StyleSheet.flatten(screen.getByTestId(`o-${n}`, HIDDEN).props.style) as ViewStyle;
    expect(slot(1)).toMatchObject({ width: 48, height: 48, borderRadius: 24, right: 22, top: 0 });
    expect(slot(2)).toMatchObject({ width: 24, height: 24, right: 0, top: 30 });
    expect(slot(3)).toMatchObject({ width: 16, height: 16, right: 80, top: 34 });
    expect(slot(1).overflow).toBe("hidden");
    const image = screen.getByTestId("o-1", HIDDEN).children[0] as unknown as {
      props: { style: StyleProp<ViewStyle> };
    };
    const picture = StyleSheet.flatten(image.props.style) as ViewStyle;
    expect(picture.width).toBeCloseTo(67.2, 6);
    expect(picture.left).toBeCloseTo(-9.6, 6);
  });

  it("draws nothing under Reduce transparency, as the grain", async () => {
    reduceTransparency = true;
    await draw("accounts");
    expect(screen.queryByTestId("o", HIDDEN)).toBeNull();
  });

  it("draws nothing under iOS Increase contrast, as the grain", async () => {
    darkerColours = true;
    await draw("accounts");
    expect(screen.queryByTestId("o", HIDDEN)).toBeNull();
  });

  it("draws nothing in Settings", async () => {
    await draw("settings");
    expect(screen.queryByTestId("o", HIDDEN)).toBeNull();
  });

  it.each(Object.entries(orbGroupStates))("%s renders", async (_name, props) => {
    await draw(props.area);
    expect(screen.toJSON() === null).toBe(props.area === "settings");
  });
});
