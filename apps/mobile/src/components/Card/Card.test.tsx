import { dark, light } from "@flump/tokens/native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { asElement } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { Card } from "./Card";
import { cardStates } from "./Card.states";

// Jest turns every image into the number 1, so each tile gets a name the tests can tell apart.
jest.mock("../../../assets/grain/grain-standard-light.webp", () => "standard-light");
jest.mock("../../../assets/grain/grain-figure-light.webp", () => "figure-light");

const HIDDEN = { includeHiddenElements: true } as const;
const boxOf = (testID: string) => viewStyle(screen.getByTestId(testID, HIDDEN).props.style);

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, "isReduceTransparencyEnabled").mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, "isHighTextContrastEnabled").mockResolvedValue(false);
});
afterEach(() => jest.restoreAllMocks());

const SETS = { light, dark } as const;

describe("Card", () => {
  it("defaults to the figure card: 20 point corners, border, depth shadow and card padding", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Card testID="c">
          <Text>Body</Text>
        </Card>
      </ThemeProvider>,
    );
    expect(boxOf("c")).toMatchObject({
      backgroundColor: light.colors["surface.card"],
      borderColor: light.colors.border,
      borderWidth: 1,
      // radii.panel and spacing density.cardPad in the tokens.
      borderRadius: 20,
      padding: 20,
      boxShadow: light.shadows.depth,
    });
  });

  // Expected fills copied from native.generated.ts, so a wrong token shows as a wrong colour.
  it.each([
    ["light", "figure", "#f8fcfa", "depth"],
    ["dark", "figure", "#2a3039", "depth"],
    ["light", "glass", "#f8fcfa", "glass"],
    ["dark", "glass", "#1d2128", "glass"],
  ] as const)(
    "in %s, the %s card is %s with the %s shadow",
    async (scheme, variant, fill, shadow) => {
      await render(
        <ThemeProvider scheme={scheme}>
          <Card testID="c" variant={variant}>
            <Text>Body</Text>
          </Card>
        </ThemeProvider>,
      );
      expect(boxOf("c").backgroundColor).toBe(fill);
      expect(boxOf("c").boxShadow).toBe(SETS[scheme].shadows[shadow]);
    },
  );

  it("the Midnight figure card steps up from the glass card, and the shadows differ", () => {
    expect(dark.colors["surface.overlay"]).not.toBe(dark.colors["material.glass.fill"]);
    expect(light.shadows.depth).not.toBe(light.shadows.glass);
  });

  it("a glass card takes the glass border", async () => {
    await render(
      <ThemeProvider scheme="dark">
        <Card testID="c" variant="glass">
          <Text>Body</Text>
        </Card>
      </ThemeProvider>,
    );
    expect(boxOf("c").borderColor).toBe(dark.colors["material.glass.border"]);
  });

  it.each([
    ["subtle", "surface.subtle"],
    ["sunken", "surface.sunken"],
  ] as const)("surface %s uses %s whatever the kind, with no grain", async (surface, token) => {
    for (const variant of ["figure", "glass"] as const) {
      await render(
        <ThemeProvider scheme="dark">
          <Card testID="c" surface={surface} variant={variant}>
            <Text>Body</Text>
          </Card>
        </ThemeProvider>,
      );
      expect(boxOf("c").backgroundColor).toBe(dark.colors[token]);
      expect(screen.queryByTestId("c-grain", HIDDEN)).toBeNull();
    }
  });

  it("drops its shadow past the height iOS can draw one at, and takes it back under it", async () => {
    // At the largest text a card of about 3,000 points got black and grey blocks over its words.
    const onLayout = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <Card testID="c" onLayout={onLayout}>
          <Text>Body</Text>
        </Card>
      </ThemeProvider>,
    );
    for (const [height, shadow] of [
      [2000, light.shadows.depth],
      [2001, undefined],
      [500, light.shadows.depth],
    ] as const) {
      await fireEvent(screen.getByTestId("c"), "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width: 358, height } },
      });
      expect(boxOf("c").boxShadow).toBe(shadow);
    }
    // The caller's own handler still runs.
    expect(onLayout).toHaveBeenCalledTimes(3);
  });

  it("elevation none drops the shadow", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Card testID="c" elevation="none">
          <Text>Body</Text>
        </Card>
      </ThemeProvider>,
    );
    expect(boxOf("c").boxShadow).toBeUndefined();
  });

  it("padding none clips its rows to the inner corners, and the card keeps its shadow", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Card testID="c" padding="none">
          <Text>Row</Text>
        </Card>
      </ThemeProvider>,
    );
    const clip = boxOf("c-rows-clip");
    expect(clip.overflow).toBe("hidden");
    // radii.panel (20) less the 1 point border.
    expect(clip.borderRadius).toBe(19);
    expect(boxOf("c").overflow).toBeUndefined();
    expect(boxOf("c").boxShadow).toBeDefined();
    expect(screen.getByText("Row")).toBeTruthy();
  });

  it("its rows take only their own height, unless a stretched card asks them to fill it", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Card testID="c" padding="none">
          <Text>Row</Text>
        </Card>
        <Card testID="tile" padding="none" fillRows>
          <Text>Tile</Text>
        </Card>
      </ThemeProvider>,
    );
    // Growing in a parent that does not stretch it made a card as tall as the page (23 December 2026).
    expect(boxOf("c-rows-clip").flexGrow).toBeUndefined();
    expect(boxOf("tile-rows-clip").flexGrow).toBe(1);
  });

  it("a padded card does not wrap its children", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Card testID="c">
          <Text>Body</Text>
        </Card>
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("c-rows-clip", HIDDEN)).toBeNull();
  });

  it.each([
    ["none", 0],
    ["sm", 12],
    ["lg", 20],
  ] as const)("padding %s is %d points", async (padding, points) => {
    await render(
      <ThemeProvider scheme="light">
        <Card testID="c" padding={padding}>
          <Text>Body</Text>
        </Card>
      </ThemeProvider>,
    );
    expect(boxOf("c").padding).toBe(points);
  });

  it.each([
    [undefined, "standard"],
    ["standard", "standard"],
    ["figure", "figure"],
  ] as const)(
    "grain %p draws the %s tile, clipped to the corners under the children",
    async (grain, strength) => {
      await render(
        <ThemeProvider scheme="light">
          <Card testID="c" grain={grain}>
            <Text>Body</Text>
          </Card>
        </ThemeProvider>,
      );
      const card = screen.getByTestId("c", HIDDEN);
      const clip = screen.getByTestId("c-grain-clip", HIDDEN);
      // The clip is the card's first child, so the children paint over it.
      expect(card.children[0]).toBe(clip);
      expect(StyleSheet.flatten(clip.props.style)).toMatchObject({
        position: "absolute",
        overflow: "hidden",
        // The card's 20 point corner, inside its 1 point border.
        borderRadius: 19,
      });
      expect(boxOf("c").overflow).toBeUndefined();
      expect(clip.props.pointerEvents).toBe("none");
      expect(clip.props.accessibilityElementsHidden).toBe(true);
      const layer = screen.getByTestId("c-grain", HIDDEN);
      expect(layer.props.importantForAccessibility).toBe("no-hide-descendants");
      await act(async () => {
        fireEvent(layer, "layout", {
          nativeEvent: { layout: { x: 0, y: 0, width: 100, height: 80 } },
        });
      });
      expect(layer.children).toHaveLength(1);
      expect(asElement(layer.children[0])?.props.source).toBe(`${strength}-light`);
    },
  );

  it("grain none draws no grain layer", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Card testID="c" grain="none">
          <Text>Body</Text>
        </Card>
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("c-grain-clip", HIDDEN)).toBeNull();
    expect(screen.getByText("Body")).toBeOnTheScreen();
  });

  it("the grain is never read: only the body is in the accessible tree", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Card testID="c">
          <Text>Body</Text>
        </Card>
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("c-grain-clip")).toBeNull();
    expect(screen.getByText("Body")).toBeOnTheScreen();
  });

  it.each(Object.entries(cardStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<Card {...props} />);
  });
});
