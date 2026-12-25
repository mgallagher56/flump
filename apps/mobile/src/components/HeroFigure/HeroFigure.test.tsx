import { dark, light, radii, textStyles } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { createElement } from "react";
import { AccessibilityInfo, Dimensions, processColor, StyleSheet } from "react-native";
import type { ViewStyle } from "react-native";
import { asElement, hostElements, numberProp, stringProp } from "../../testing/hostTree";
import type { HostElement } from "../../testing/hostTree";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { pageLayoutFor, PageLayoutContext } from "../../theme/pageColumn";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { NetWorthTrendBars } from "../NetWorthTrendBars/NetWorthTrendBars";
import { netWorthTrendBarsStates } from "../NetWorthTrendBars/NetWorthTrendBars.states";
import { Text } from "../Text/Text";
import { HeroFigure } from "./HeroFigure";
import type { HeroFigureProps } from "./HeroFigure";
import { heroFigureStates, heroFigureWideStates } from "./HeroFigure.states";

// Jest turns every image into the number 1, so each tile gets a name the tests can tell apart.
jest.mock("../../../assets/grain/grain-standard-light.webp", () => "standard-light");
jest.mock("../../../assets/grain/grain-figure-light.webp", () => "figure-light");

const HIDDEN = { includeHiddenElements: true } as const;

/**
 * A box shadow's layers as a phone reads them: split on the commas outside brackets, each layer's
 * colour must pass React Native's `processColor`: React Native drops the whole shadow
 * when any layer's colour does not parse (its box-shadow parser returns no layers).
 */
function shadowLayers(shadow: unknown) {
  return String(shadow)
    .split(/,(?![^(]*\))/)
    .map((layer) => {
      const parts = layer.trim().split(/\s+(?![^(]*\))/);
      const colour = parts.find((part) => /^(rgba?\(|#|color-mix\()/.test(part));
      return {
        inset: parts.includes("inset"),
        lengths: parts.filter((part) => /^-?\d/.test(part)),
        colour,
        parses: colour !== undefined && processColor(colour) != null,
      };
    });
}
const textOf = (words: string) => textStyle(screen.getByText(words).props.style);
const boxOf = (testID: string) => viewStyle(screen.getByTestId(testID, HIDDEN).props.style);

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, "isReduceTransparencyEnabled").mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, "isHighTextContrastEnabled").mockResolvedValue(false);
});
afterEach(() => jest.restoreAllMocks());

const height = (part: string) =>
  StyleSheet.flatten(
    screen.getByTestId(`h-skeleton-${part}`, { includeHiddenElements: true }).props.style,
  ).height;

/**
 * A wide page's layout at a window width, with the 40 point gutters (Screen's at 840 and up), as
 * `Screen` gives it; `column` "column" is a tablet page left in its one column.
 */
const onPage = (width: number, props: HeroFigureProps, column: "wide" | "column" = "wide") => (
  <ThemeProvider scheme="light">
    <PageLayoutContext.Provider value={pageLayoutFor(column, width, 40)}>
      <HeroFigure {...props} testID="h" />
    </PageLayoutContext.Provider>
  </ThemeProvider>
);
const withAside: HeroFigureProps = {
  label: "Net worth",
  value: 52_100,
  aside: <Text testID="aside">Bars</Text>,
  children: <Text testID="child">Under</Text>,
};
/** The test ids of a view's own children, in order. */
const childIDs = (testID: string) =>
  screen
    .getByTestId(testID, HIDDEN)
    .children.map((child) => stringProp(asElement(child), "testID"));
/**
 * The boxes as a phone draws them: one column with the hero's own 12 point gap and nothing else, so
 * each line sits where it did as the hero's own child. The same boxes as beside, restyled.
 */
const UNDER = {
  body: { gap: 12 },
  content: { gap: 12 },
  aside: {},
} as const;
/** The aside under the figure: the boxes in a column, the aside after the children. */
const expectAsideUnder = () => {
  expect(boxOf("h-body")).toEqual(UNDER.body);
  expect(boxOf("h-content")).toEqual(UNDER.content);
  expect(boxOf("h-aside")).toEqual(UNDER.aside);
  expect(childIDs("h")).toEqual(["h-grain-clip", "h-body"]);
  expect(childIDs("h-body")).toEqual(["h-content", "h-aside"]);
  expect(childIDs("h-content")).toEqual(["h-group", "child"]);
  expect(screen.getByTestId("h-aside")).toContainElement(screen.getByTestId("aside"));
};
/** What layout sees of one host element: its type, its own style and line limit, its children. */
interface Shape {
  readonly type: string;
  readonly style: ViewStyle;
  readonly lines: number | undefined;
  readonly children: ReadonlyArray<Shape>;
}
const shapeOf = (node: HostElement): Shape => ({
  type: node.type,
  style: viewStyle(node.props.style),
  lines: numberProp(node, "numberOfLines"),
  children: node.children.flatMap((child) => {
    const element = asElement(child);
    return element ? [shapeOf(element)] : [];
  }),
});
/**
 * What the box with this test id draws, as layout sees it: each host view and text with its own
 * style and line limit, in order. Two the same take the same height.
 */
const shapeOfBox = (testID: string): Shape | undefined => {
  const box = hostElements().find((element) => stringProp(element, "testID") === testID);
  return box ? shapeOf(box) : undefined;
};
/** Home's hero at a width: the bars fill their box on a wide page only, as Home draws them. */
const heroWithWorkingAt = (width: number): HeroFigureProps => ({
  label: "Net worth",
  value: 52_100,
  working: {
    kind: "formula",
    figureLabel: "net worth",
    sentence: "£60,000 you own − £7,900 you owe = £52,100 net worth.",
  },
  aside: createElement(NetWorthTrendBars, {
    ...netWorthTrendBarsStates.sevenMonths,
    fill: width >= 840,
  }),
});

const heroWithChange = (hidden: boolean) => (
  <ThemeProvider scheme="light">
    <HideAmountsContext.Provider value={{ hidden }}>
      <HeroFigure {...heroFigureStates.changeBeside} testID="hero" />
    </HideAmountsContext.Provider>
  </ThemeProvider>
);

describe("HeroFigure", () => {
  it("shows the label, the figure in whole pounds and the caption", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure label="Net worth" value={48_250.4} caption="Recorded in October" />
      </ThemeProvider>,
    );
    expect(screen.getByText("Net worth")).toBeOnTheScreen();
    expect(screen.getByText("£48,250")).toBeOnTheScreen();
    expect(screen.getByText("Recorded in October")).toBeOnTheScreen();
    // numeric.hero at a phone's width: web's clamp(2.25rem, 1.75rem + 2vw, 3rem) is 36 under 400
    // points, weight 700, line 43.2 (device check, M1 step 5: the figure drew at 22).
    expect(textOf("£48,250")).toMatchObject({ fontSize: 36, fontWeight: "700", lineHeight: 43.2 });
    // At the largest text it shrinks to fit one line, never below numeric.sm (14 of 36).
    expect(screen.getByText("£48,250").props.minimumFontScale).toBe(0.5);
    expect(textOf("£48,250").fontVariant).toEqual(["tabular-nums"]);
  });

  it("is read out as one item", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure label="Net worth" value={48_250} caption="Recorded in October" />
      </ThemeProvider>,
    );
    expect(screen.getByLabelText("Net worth, £48,250, Recorded in October").props.accessible).toBe(
      true,
    );
  });

  it("a state line (a change not sent yet) shows under the caption and is read last with the figure", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure {...heroFigureStates.notSentYet} testID="hero" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("hero-status")).toHaveTextContent("Not sent yet");
    expect(
      screen.getByLabelText(
        "Monthly take-home pay, Unverified estimate, £2,107, After tax and deductions, Not sent yet",
      ).props.accessible,
    ).toBe(true);
  });

  it("with no figure, the state line still shows under the prompt", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure {...heroFigureStates.notSentYetNoFigure} testID="hero" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("hero-status")).toHaveTextContent("Not sent yet");
  });

  it("without a state line there is none, and nothing is added to what is read", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure {...heroFigureStates.estimate} testID="hero" />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("hero-status")).toBeNull();
    expect(
      screen.getByLabelText(
        "Monthly take-home pay, Unverified estimate, £2,107, After tax and deductions",
      ),
    ).toBeOnTheScreen();
  });

  it("shows Not set for an unknown figure and no caption when there is none", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure label="Net worth" value={null} caption={null} testID="h" />
      </ThemeProvider>,
    );
    expect(screen.getByText("Not set")).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
    expect(screen.getByLabelText("Net worth, Not set").props.accessible).toBe(true);
  });

  // Expected colours copied from native.generated.ts, so a wrong token shows as a wrong colour.
  it.each([
    ["light", "#0f2a2a", "#0f2a2a"],
    // One light ink on the teal card (owner, 25 Dec 2026).
    ["dark", "#f1eee8", "#f1eee8"],
  ] as const)(
    "in %s, the label and caption take the hero ink %s and the figure %s",
    async (scheme, ink, figure) => {
      await render(
        <ThemeProvider scheme={scheme}>
          <HeroFigure label="Net worth" value={-6400} caption="Recorded in October" />
        </ThemeProvider>,
      );
      expect(textOf("Net worth").color).toBe(ink);
      expect(textOf("Recorded in October").color).toBe(ink);
      expect(textOf("-£6,400").color).toBe(figure);
    },
  );

  it.each([
    ["light", "#6fd0ba", "#6fd0ba"],
    ["dark", "#0c463d", "#2b7d70"],
  ] as const)(
    "in %s, a known figure sits on the hero card: fill %s, edge %s, 24 point corners, the glow",
    async (scheme, fill, edge) => {
      await render(
        <ThemeProvider scheme={scheme}>
          <HeroFigure label="Net worth" value={48_250} testID="h" />
        </ThemeProvider>,
      );
      const card = boxOf("h");
      expect(card).toMatchObject({
        backgroundColor: fill,
        borderColor: edge,
        borderWidth: 1,
        // radii.tray and spacing 5 in the tokens (web's hero radius and padding).
        borderRadius: 24,
        padding: 20,
      });
      // heroGlow's mint glow, the shadow that no other card has.
      expect(card.boxShadow).toEqual(expect.stringContaining("0 18px 36px -18px"));
      expect(card.overflow).toBeUndefined();
    },
  );

  it.each([
    ["light", "rgba(11, 107, 93, 0.45)"],
    ["dark", "rgba(111, 208, 186, 0.45)"],
  ] as const)(
    "in %s, the phone can draw the hero's shadow: all four layers parse, the glow %s among them",
    async (scheme, glow) => {
      // Device check (M1 step 5): flat heroes. W1 first generated heroGlow with color-mix(), which
      // React Native cannot parse, so the phone dropped the whole shadow. Expected values copied
      // from W1's spec 2.3 (the glow is 0 18px 36px -18px at 45% of the theme's primary).
      await render(
        <ThemeProvider scheme={scheme}>
          <HeroFigure label="Net worth" value={48_250} testID="h" />
        </ThemeProvider>,
      );
      const layers = shadowLayers(boxOf("h").boxShadow);
      expect(layers).toHaveLength(4);
      expect(layers.every((layer) => layer.parses)).toBe(true);
      expect(layers.filter((layer) => layer.inset)).toHaveLength(2);
      expect(layers[3]).toEqual({
        inset: false,
        lengths: ["0", "18px", "36px", "-18px"],
        colour: glow,
        parses: true,
      });
    },
  );

  it("nothing in the hero clips its shadow: the card has no overflow and only the grain is clipped", async () => {
    // A shadow on a view with overflow hidden is cut on a phone; the grain has its own clip layer.
    await render(
      <ThemeProvider scheme="dark">
        <HeroFigure label="Net worth" value={48_250} caption="Recorded in October" testID="h" />
      </ThemeProvider>,
    );
    expect(boxOf("h").overflow).toBeUndefined();
    expect(boxOf("h-grain-clip").overflow).toBe("hidden");
  });

  it("the hero carries the figure grain, clipped to its corners and never read", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure label="Net worth" value={48_250} caption="Recorded in October" testID="h" />
      </ThemeProvider>,
    );
    const card = screen.getByTestId("h", HIDDEN);
    const clip = screen.getByTestId("h-grain-clip", HIDDEN);
    // The clip is the card's first child, so the words paint over it.
    expect(card.children[0]).toBe(clip);
    expect(StyleSheet.flatten(clip.props.style)).toMatchObject({
      position: "absolute",
      overflow: "hidden",
      borderRadius: 23,
    });
    expect(clip.props.pointerEvents).toBe("none");
    expect(clip.props.accessibilityElementsHidden).toBe(true);
    expect(clip.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(screen.queryByTestId("h-grain-clip")).toBeNull();
    const layer = screen.getByTestId("h-grain", HIDDEN);
    await act(async () => {
      fireEvent(layer, "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width: 100, height: 80 } },
      });
    });
    expect(asElement(layer.children[0])?.props.source).toBe("figure-light");
  });

  it.each([
    ["no prompt", { label: "Net worth", value: null }],
    [
      "a prompt",
      { label: "Net worth", value: null, emptyPrompt: "Add an account to see your net worth." },
    ],
    ["loading", { label: "Net worth", value: null, loading: true }],
  ] as const)(
    "an unknown figure with %s is the ordinary card, never the hero",
    async (_name, props) => {
      await render(
        <ThemeProvider scheme="light">
          <HeroFigure {...props} testID="h" />
        </ThemeProvider>,
      );
      expect(boxOf("h")).toMatchObject({ backgroundColor: "#f8fcfa", borderRadius: 20 });
      expect(boxOf("h").boxShadow).not.toEqual(expect.stringContaining("0 18px 36px -18px"));
    },
  );

  it("an unknown figure's words take the lifted card ink in Midnight", async () => {
    await render(
      <ThemeProvider scheme="dark">
        <HeroFigure
          label="Net worth"
          value={null}
          emptyPrompt="Add an account to see your net worth."
        />
      </ThemeProvider>,
    );
    expect(textOf("Net worth").color).toBe("#dddedf");
    expect(textOf("Add an account to see your net worth.").color).toBe("#dddedf");
  });

  it("speaks a minus as minus", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure label="Net worth" value={-6400} testID="h" />
      </ThemeProvider>,
    );
    expect(screen.getByText("-£6,400")).toBeOnTheScreen();
    expect(screen.getByLabelText("Net worth, minus £6,400")).toBeOnTheScreen();
  });

  it.each([
    ["up", "arrow-up"],
    ["down", "arrow-down"],
    ["flat", "minus"],
  ] as const)(
    "a change %s: its arrow and words in the figure's colour, spoken in the summary",
    async (direction, _icon) => {
      await render(
        <ThemeProvider scheme="dark">
          <HeroFigure
            label="Net worth"
            value={52_100}
            change={{
              direction,
              text: "£320 since October",
              spoken: `${direction} £320 since October`,
            }}
            testID="h"
          />
        </ThemeProvider>,
      );
      expect(textOf("£320 since October").color).toBe(dark.colors["text.onHero"]);
      expect(textOf("£320 since October").fontVariant).toEqual(["tabular-nums"]);
      expect(
        screen.getByLabelText(`Net worth, £52,100, ${direction} £320 since October`).props
          .accessible,
      ).toBe(true);
      expect(screen.getByTestId("h-change")).toBeOnTheScreen();
    },
  );

  it("draws what it is given under the figure, outside the spoken group", async () => {
    const { Text } = require("../Text/Text");
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure label="Net worth" value={52_100} testID="h">
          <Text testID="slot">Bars</Text>
        </HeroFigure>
      </ThemeProvider>,
    );
    const group = screen.getByLabelText("Net worth, £52,100");
    expect(screen.getByTestId("slot")).toBeOnTheScreen();
    expect(group).not.toContainElement(screen.getByTestId("slot"));
  });

  it("its links sit in the foot, each its own link, after the figure's item", async () => {
    const onPress = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure
          label="Net worth"
          value={48_250}
          links={[{ label: "Your accounts", onPress }]}
          testID="h"
        />
      </ThemeProvider>,
    );
    const foot = within(screen.getByTestId("h")).getByTestId("h-links");
    await fireEvent.press(within(foot).getByRole("link", { name: "Your accounts" }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Net worth, £48,250").props.accessible).toBe(true);
    // The hero's own ink, copied from native.generated.ts.
    expect(textOf("Your accounts")).toMatchObject({
      color: "#0f2a2a",
      textDecorationLine: "underline",
    });
  });

  it("with no links there is no foot", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure label="Net worth" value={48_250} testID="h" />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("h-links")).toBeNull();
    expect(screen.queryByTestId("h-foot-rule")).toBeNull();
  });

  it("no figure, with a prompt: Not set, the prompt and the action as its own link", async () => {
    const onPress = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure
          label="Net worth"
          value={null}
          emptyPrompt="Add an account to see your net worth."
          emptyAction={{ label: "Add an account on the website", onPress }}
        />
      </ThemeProvider>,
    );
    expect(screen.getByText("Not set")).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
    expect(screen.getByText("Add an account to see your net worth.")).toBeOnTheScreen();
    await userEvent
      .setup()
      .press(screen.getByRole("link", { name: "Add an account on the website" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it.each([
    // The app: the phone's own text size (Jest's window reports its fontScale).
    [1, Dimensions.get("window").fontScale],
    // A gallery preview draws its own scale.
    [2, 2],
  ])(
    "loading at preview scale %s: one block per line, each one line of the hero's own text high",
    async (textScale, scale) => {
      await render(
        <ThemeProvider scheme="light" textScale={textScale}>
          <HeroFigure
            label="Net worth"
            value={null}
            loading
            loadingLabel="Loading your net worth"
            testID="h"
          />
        </ThemeProvider>,
      );
      expect(height("label")).toBe(textStyles["label.md"].lineHeight * scale);
      // The hero figure's line, numeric.hero's 43.2 on a phone.
      expect(height("figure")).toBe(43.2 * scale);
      expect(height("line")).toBe(textStyles["body.sm"].lineHeight * scale);
      expect(screen.getByLabelText("Loading your net worth").props.accessibilityState).toEqual({
        busy: true,
      });
      expect(screen.queryByText("Not set")).toBeNull();
    },
  );

  it("loading keeps one block the height of what will sit under the figure, and none without it", async () => {
    const view = await render(
      <ThemeProvider scheme="light">
        <HeroFigure label="Net worth" value={null} loading loadingSlotHeight={56} testID="h" />
      </ThemeProvider>,
    );
    const slot = screen.getByTestId("h-skeleton-slot", { includeHiddenElements: true });
    expect(StyleSheet.flatten(slot.props.style).height).toBe(56);
    await view.rerender(
      <ThemeProvider scheme="light">
        <HeroFigure label="Net worth" value={null} loading testID="h" />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("h-skeleton-slot", { includeHiddenElements: true })).toBeNull();
  });

  describe("an aside (tablet plan, piece 3)", () => {
    // The normal text size (Jest's window reads 2): the text size is the theme's where a test sets it.
    beforeEach(() => {
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 });
    });

    it("sits beside the figure at the end on a wide page, read after the figure", async () => {
      // 840 wide: 840 - 80 = 760 of page, 760 - 2 x (20 + 1) = 718 inside the hero, over 480.
      await render(onPage(840, withAside));
      expect(boxOf("h-body")).toMatchObject({ flexDirection: "row", alignItems: "flex-end" });
      expect(boxOf("h-aside")).toMatchObject({ width: "40%", alignItems: "flex-end" });
      expect(screen.getByTestId("h-aside")).toContainElement(screen.getByTestId("aside"));
      // The figure and the children stay in the first box, before the aside.
      const [content] = screen.getByTestId("h-body").children;
      expect(asElement(content)).toContainElement(screen.getByTestId("child"));
      expect(asElement(content)).toContainElement(screen.getByTestId("h-figure"));
    });

    it("goes under the figure, after the children, on a phone, a narrow page or at large text", async () => {
      // 839: under the wide step, so the page is one column.
      await render(onPage(839, withAside));
      expectAsideUnder();
      await screen.unmount();
      // A tablet page that is not wide.
      await render(onPage(1376, withAside, "column"));
      expectAsideUnder();
      await screen.unmount();
      // A phone: no page layout at all.
      await render(
        <ThemeProvider scheme="light">
          <HeroFigure {...withAside} testID="h" />
        </ThemeProvider>,
      );
      expectAsideUnder();
      await screen.unmount();
      // 840 at 150% text: 718 / 1.5 = 478.7, under web's 30rem (480), so the aside goes under.
      await render(
        <ThemeProvider scheme="light" textScale={1.5}>
          <PageLayoutContext.Provider value={pageLayoutFor("wide", 840, 40)}>
            <HeroFigure {...withAside} testID="h" />
          </PageLayoutContext.Provider>
        </ThemeProvider>,
      );
      expectAsideUnder();
      await screen.unmount();
      // At 1.49 it still fits: 718 / 1.49 = 481.9.
      await render(
        <ThemeProvider scheme="light" textScale={1.49}>
          <PageLayoutContext.Provider value={pageLayoutFor("wide", 840, 40)}>
            <HeroFigure {...withAside} testID="h" />
          </PageLayoutContext.Provider>
        </ThemeProvider>,
      );
      expect(screen.getByTestId("h-aside")).toContainElement(screen.getByTestId("aside"));
    });

    it("is not drawn while the figure is unknown, as on web", async () => {
      await render(onPage(1024, { ...withAside, value: null, caption: "Recorded in October" }));
      expect(screen.getByText("Not set")).toBeOnTheScreen();
      expect(screen.queryByTestId("aside")).toBeNull();
      expect(screen.getByTestId("child")).toBeOnTheScreen();
    });

    it("loading keeps the aside's room beside the blocks on a wide page, under them elsewhere", async () => {
      await render(onPage(1024, heroFigureWideStates.loadingBeside));
      const slot = screen.getByTestId("h-skeleton-slot", HIDDEN);
      // The bars at their largest (112) and the readout's kept line (4 + 16.8).
      expect(StyleSheet.flatten(slot.props.style).height).toBe(132.8);
      expect(boxOf("h-skeleton-body")).toMatchObject({ flexDirection: "row" });
      await screen.unmount();
      // Under 840 the same boxes in the phone's column, the slot after the blocks.
      await render(onPage(839, heroFigureWideStates.loadingBeside));
      expect(boxOf("h-skeleton-body")).toEqual(UNDER.body);
      expect(childIDs("h-skeleton-body")).toHaveLength(2);
      expect(screen.getByTestId("h-skeleton-slot", HIDDEN)).toBeTruthy();
    });

    it("on a phone a hero with no aside keeps the phone's boxes, at any width", async () => {
      await render(
        <ThemeProvider scheme="light">
          <HeroFigure label="Net worth" value={52_100} caption="Recorded in October" testID="h" />
        </ThemeProvider>,
      );
      expect(boxOf("h-body")).toEqual(UNDER.body);
      expect(boxOf("h-content")).toEqual(UNDER.content);
      expect(childIDs("h-body")).toEqual(["h-content"]);
      await screen.unmount();
      // Nothing to sit beside: the figure keeps the whole width on a wide page too.
      await render(onPage(1376, { label: "Net worth", value: 52_100 }));
      expect(boxOf("h-body")).toEqual(UNDER.body);
    });

    it("at 150% text from the phone's own setting (the theme at 1), the aside goes under at 840", async () => {
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1.5 });
      await render(onPage(840, withAside));
      expectAsideUnder();
      await screen.unmount();
      // The same setting at 1376: 1376 - 80 = 1296 of page, 1254 inside, / 1.5 = 836, beside.
      await render(onPage(1376, withAside));
      expect(boxOf("h-body")).toMatchObject({ flexDirection: "row" });
    });

    it("crossing 840 keeps an open working and a tapped bar: the hero is restyled, not drawn afresh", async () => {
      await render(onPage(1024, heroWithWorkingAt(1024)));
      expect(boxOf("h-body")).toMatchObject({ flexDirection: "row" });
      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "How net worth is worked out" }));
      expect(screen.getByText(/you own/)).toBeOnTheScreen();
      await fireEvent(screen.getByTestId("net-worth-trend-drawing", HIDDEN), "layout", {
        nativeEvent: { layout: { width: 213, height: 76 } },
      });
      await fireEvent.press(screen.getByTestId("net-worth-trend-touch", HIDDEN), {
        nativeEvent: { locationX: 10 },
      });
      expect(screen.getByTestId("net-worth-trend-readout", HIDDEN)).toHaveTextContent(
        "April 2026: £49,000",
      );
      // The window narrows under 840 (a turn, a Split View resize), then widens again.
      for (const width of [839, 1024]) {
        await screen.rerender(onPage(width, heroWithWorkingAt(width)));
        expect(screen.getByText(/you own/)).toBeOnTheScreen();
        expect(screen.getByTestId("net-worth-trend-readout", HIDDEN)).toHaveTextContent(
          "April 2026: £49,000",
        );
      }
      expect(boxOf("h-body")).toMatchObject({ flexDirection: "row" });
    });

    it("beside the figure the aside starts under the corner's button, loading too; under it, no gap", async () => {
      // The label's line (20) and a gap (8), and at 140% text 20 x 1.4 + 8 = 36.
      const line = textStyles["label.md"].lineHeight;
      for (const scale of [1, 1.4]) {
        const paddingTop = line * scale + 8;
        const wide = (props: HeroFigureProps) => (
          <ThemeProvider scheme="light" textScale={scale}>
            <PageLayoutContext.Provider value={pageLayoutFor("wide", 1024, 40)}>
              <HeroFigure {...props} testID="h" />
            </PageLayoutContext.Provider>
          </ThemeProvider>
        );
        await render(wide(heroWithWorkingAt(1024)));
        expect(boxOf("h-aside").paddingTop).toBeCloseTo(paddingTop);
        await screen.unmount();
        await render(wide(heroFigureWideStates.loadingBeside));
        expect(boxOf("h-skeleton-aside").paddingTop).toBeCloseTo(paddingTop);
        await screen.unmount();
      }
      await render(onPage(839, heroWithWorkingAt(839)));
      expect(boxOf("h-aside")).not.toHaveProperty("paddingTop");
    });

    it("a tap on the filling bars beside the figure leaves the aside's height as it was", async () => {
      // The hero's body sits its boxes on the bottom edge, so an aside that grew would move the
      // figure. Jest lays nothing out: the aside draws the same boxes, styles and line limits
      // before and after the tap, which is what its height is made of.
      await render(onPage(840, heroFigureWideStates.barsBeside));
      const before = shapeOfBox("h-aside");
      // The bars and the readout's kept line under them.
      expect(before?.children[0]?.children).toHaveLength(2);
      await fireEvent(screen.getByTestId("net-worth-trend-drawing", HIDDEN), "layout", {
        nativeEvent: { layout: { width: 287.2, height: 102.57 } },
      });
      await fireEvent.press(screen.getByTestId("net-worth-trend-touch", HIDDEN), {
        nativeEvent: { locationX: 280 },
      });
      expect(screen.getByTestId("net-worth-trend-readout", HIDDEN)).toHaveTextContent(
        "October 2026: £52,100",
      );
      expect(shapeOfBox("h-aside")).toEqual(before);
      // Tapped again, cleared: still the same.
      await fireEvent.press(screen.getByTestId("net-worth-trend-touch", HIDDEN), {
        nativeEvent: { locationX: 280 },
      });
      expect(screen.queryByTestId("net-worth-trend-readout", HIDDEN)).toBeNull();
      expect(shapeOfBox("h-aside")).toEqual(before);
    });
  });

  it.each(Object.entries(heroFigureStates).filter(([name]) => name !== "loading"))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<HeroFigure {...props} />);
    },
  );

  it("the loaded hero after loading is not busy: the state is cleared, not left out", async () => {
    const view = await render(
      <ThemeProvider scheme="light">
        <HeroFigure {...heroFigureStates.loading} />
      </ThemeProvider>,
    );
    expect(screen.getByLabelText("Loading your net worth").props.accessibilityState).toEqual({
      busy: true,
    });
    await view.rerender(
      <ThemeProvider scheme="light">
        <HeroFigure {...heroFigureStates.changeUp} />
      </ThemeProvider>,
    );
    expect(
      screen.getByLabelText("Net worth, £52,100, up £320 since October").props.accessibilityState,
    ).toEqual({ busy: false });
  });

  it("a signed change: +£2,575 read as plus, a fall as minus, never coloured", async () => {
    const view = await render(
      <ThemeProvider scheme="light">
        <HeroFigure {...heroFigureStates.signedChange} />
      </ThemeProvider>,
    );
    expect(screen.getByText("+£2,575")).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Net worth change, plus £2,575, September to October 2026."),
    ).toBeOnTheScreen();
    await view.rerender(
      <ThemeProvider scheme="light">
        <HeroFigure {...heroFigureStates.signedChange} value={-300} />
      </ThemeProvider>,
    );
    expect(screen.getByText("-£300")).toBeOnTheScreen();
    expect(textOf("-£300").color).toBe(light.colors["text.primary"]);
  });

  it("a change beside the figure, read after the figure, and hidden with it", async () => {
    const { rerender } = await render(heroWithChange(false));
    expect(
      screen.getByLabelText("Net worth, £123,514, down £3,000 since October"),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("hero-change-beside")).toHaveTextContent("£3,000 since October");
    expect(textOf("£3,000 since October").fontSize).toBeLessThan(
      Number(textOf("£123,514").fontSize),
    );
    await rerender(heroWithChange(true));
    expect(screen.queryByTestId("hero-change-beside")).toBeNull();
    expect(screen.getByLabelText("Net worth, Hidden")).toBeOnTheScreen();
  });

  it("no figure with its own words in place of Not set", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure {...heroFigureStates.noEarlierMonth} />
      </ThemeProvider>,
    );
    expect(screen.getByText("No earlier month")).toBeOnTheScreen();
    expect(screen.queryByText("Not set")).toBeNull();
    expect(screen.getByText("No earlier month to compare with yet.")).toBeOnTheScreen();
  });
});

describe("HeroFigure workings (W5, G15)", () => {
  // Made up for the test: £3,200 money in − £2,750 going out = £450 left over each month.
  const working = {
    kind: "sum" as const,
    figureLabel: "left over each month",
    parts: [
      { labelKey: "moneyIn", label: "money in", sign: "+" as const, amount: 3200 },
      { labelKey: "goingOut", label: "going out", sign: "-" as const, amount: 2750 },
    ],
    total: 450,
    resultLabel: "left over each month",
  };
  const safeToSpend = {
    kind: "formula" as const,
    figureLabel: "safe to spend",
    sentence: "£3,200 money in − £2,500 essentials = £700 safe to spend.",
  };

  it("puts the working's button in the hero's top right corner, the label staying in the item", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure label="Left over each month" value={450} working={working} testID="hero" />
      </ThemeProvider>,
    );
    expect(
      screen.getByRole("button", { name: "How left over each month is worked out" }),
    ).toBeOnTheScreen();
    // Jest's window reads 200% text: the label's line is 39.2 and the glyph 32. 20 of padding, less
    // half of what the 48 point target has over each: (48 - 39.2) / 2 = 4.4 and (48 - 32) / 2 = 8.
    const corner = viewStyle(screen.getByTestId("hero-working-trigger").props.style);
    expect(corner.position).toBe("absolute");
    expect(corner.top).toBeCloseTo(15.6);
    expect(corner.right).toBe(12);
    expect(screen.getByLabelText("Left over each month, £450")).toBeOnTheScreen();
    expect(viewStyle(screen.getByText("Left over each month").props.style).paddingRight).toBe(40);
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "How left over each month is worked out" }));
    // One line per amount: Money in £3,200, − Going out £2,750, = Left over each month £450.
    for (const line of ["Money in", "£3,200", "Going out", "£2,750"]) {
      expect(screen.getByText(line)).toBeOnTheScreen();
    }
    // The answer line: its amount shows twice, on the figure and in the working.
    expect(screen.getAllByText("£450")).toHaveLength(2);
  });

  it("opens the working under the figure, so the figure being read does not move", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure label="Left over each month" value={450} working={working} testID="hero" />
      </ThemeProvider>,
    );
    await userEvent.setup().press(screen.getByRole("button", { name: /worked out/ }));
    const order = screen
      .getAllByTestId(/^hero-(figure|working-body|working-trigger)$/)
      .map((node) => stringProp(node, "testID"));
    expect(order).toEqual(["hero-figure", "hero-working-body", "hero-working-trigger"]);
  });

  it("puts the caption figure's button straight after its name, with the sentence under both", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure
          label="Left over each month"
          value={450}
          caption="£700 a month before flexible spending."
          captionLabel="Safe to spend"
          captionWorking={safeToSpend}
          testID="hero"
        />
      </ThemeProvider>,
    );
    expect(
      screen.getByLabelText(
        "Left over each month, £450, Safe to spend, £700 a month before flexible spending.",
      ),
    ).toBeOnTheScreen();
    const row = within(screen.getByTestId("hero-caption-working-row"));
    expect(row.getByText("Safe to spend", { includeHiddenElements: true })).toBeOnTheScreen();
    expect(row.queryByText(/before flexible/, { includeHiddenElements: true })).toBeNull();
    expect(screen.getByText(/before flexible/, { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it("has no working button while the figure is unknown", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure label="Left over each month" value={null} working={working} testID="hero" />
      </ThemeProvider>,
    );
    expect(screen.queryByRole("button", { name: /worked out/ })).toBeNull();
    expect(screen.getByText("Left over each month")).toBeOnTheScreen();
  });

  it("gives the caption's figure its own button, keeping the caption in the figure's item", async () => {
    await render(
      <ThemeProvider scheme="light" textScale={1.4}>
        <HeroFigure
          label="Left over each month"
          value={450}
          caption="Safe to spend: £700 a month."
          captionWorking={safeToSpend}
          testID="hero"
        />
      </ThemeProvider>,
    );
    expect(
      screen.getByLabelText("Left over each month, £450, Safe to spend: £700 a month."),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "How safe to spend is worked out" }),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Safe to spend: £700 a month.")).toBeNull();
    // In line with the button in the corner: the "i", 22 points at 1.4 times the text, in the middle of a
    // 48 point target that reaches (48 - 22) / 2 = 13 into the hero's padding.
    const button = viewStyle(screen.getByTestId("hero-caption-working-trigger").props.style);
    expect(button.marginRight).toBe(-13);
    expect(button.alignItems).toBe("center");
    const trigger = hostElements().find(
      ({ props }) => props.testID === "hero-caption-working-trigger",
    );
    const disc = trigger && hostElements(trigger).find((node) => node.type === "RNSVGCircle");
    expect(disc?.props).toMatchObject({ fillOpacity: 0.28, strokeOpacity: 0.25 });
  });

  it("keeps the working of a change beside the figure where there is no caption", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure
          {...heroFigureStates.changeBeside}
          caption=""
          captionWorking={safeToSpend}
          testID="hero"
        />
      </ThemeProvider>,
    );
    const row = within(screen.getByTestId("hero-caption-working-row"));
    expect(
      row.getByText("How safe to spend is worked out", { includeHiddenElements: true }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "How safe to spend is worked out" }),
    ).toBeOnTheScreen();
  });

  it("keeps the caption's button in line with the corner one where large text puts it under the words", async () => {
    await render(
      <ThemeProvider scheme="light" textScale={2}>
        <HeroFigure
          label="Net worth"
          value={450}
          caption="Up £700 since June."
          captionWorking={safeToSpend}
          testID="hero"
        />
      </ThemeProvider>,
    );
    const button = viewStyle(screen.getByTestId("hero-caption-working-trigger").props.style);
    expect(button.alignSelf).toBe("flex-end");
    // The "i" is 32 points in a 48 point target: (48 - 32) / 2 = 8 into the hero's padding.
    expect(button.marginRight).toBe(-8);
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)(
    "an estimate carries its label inside the hero, read after the label, in the hero's ink (%s)",
    async (scheme, theme) => {
      await render(
        <ThemeProvider scheme={scheme}>
          <HeroFigure {...heroFigureStates.estimate} testID="pay-hero" />
        </ThemeProvider>,
      );
      expect(
        screen.getByLabelText(
          "Monthly take-home pay, Unverified estimate, £2,107, After tax and deductions",
        ).props.accessible,
      ).toBe(true);
      expect(textOf("Unverified estimate").color).toBe(theme.colors["text.onHero"]);
      // An outlined pill in the same ink: never a status colour.
      expect(boxOf("pay-hero-estimate").borderColor).toBe(theme.colors["text.onHero"]);
    },
  );

  it.each([
    [1.4, radii.full],
    [1.5, radii.xl],
  ])("at %s times text the estimate label's corners are %s", async (scale, radius) => {
    // A full round on two lines cut across "Unverified estimate" at iOS's largest text.
    await render(
      <ThemeProvider scheme="light" textScale={scale}>
        <HeroFigure {...heroFigureStates.estimate} testID="pay-hero" />
      </ThemeProvider>,
    );
    expect(boxOf("pay-hero-estimate").borderRadius).toBe(radius);
  });

  it("leaves the estimate label out while the figure is unknown", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure
          label="Monthly take-home pay"
          value={null}
          estimateLabel="Unverified estimate"
          emptyPrompt="Add your salary before tax to see an estimate of your take-home pay."
        />
      </ThemeProvider>,
    );
    expect(screen.queryByText("Unverified estimate")).toBeNull();
  });

  it("leaves the estimate label out while loading", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure
          label="Monthly take-home pay"
          value={null}
          loading
          estimateLabel="Unverified estimate"
        />
      </ThemeProvider>,
    );
    expect(screen.queryByText("Unverified estimate", HIDDEN)).toBeNull();
  });
});

/** The retirement hero, with these props laid over it. */
const drawRetirement = (props: Partial<Parameters<typeof HeroFigure>[0]> = {}) =>
  render(
    <ThemeProvider scheme="light">
      <HeroFigure {...heroFigureStates.retirement} testID="hero" {...props} />
    </ThemeProvider>,
  );

describe("HeroFigure text and explain (S21)", () => {
  it("shows a figure already in words, on the hero, read as it is written", async () => {
    await drawRetirement();
    expect(screen.getByTestId("hero-figure")).toHaveTextContent("~£24,600");
    expect(
      screen.getByLabelText(
        "Estimated yearly income from age 65, Unverified estimate, ~£24,600, Your target: £30,000 a year.",
      ),
    ).toBeOnTheScreen();
    // Known: the hero card, not the "Not set" card.
    expect(screen.getByTestId("hero-grain-clip", HIDDEN)).toBeTruthy();
    expect(screen.queryByText("Not set")).toBeNull();
  });

  it("puts the explanation behind an InfoTip in the corner, after the figure's item", async () => {
    await drawRetirement();
    const tip = screen.getByRole("button", { name: "About Estimated yearly income from age 65" });
    const order = screen
      .getAllByTestId(/^hero-(group|explain-trigger)$/)
      .map((node) => stringProp(node, "testID"));
    expect(order).toEqual(["hero-group", "hero-explain-trigger"]);
    await userEvent.setup().press(tip);
    expect(screen.getByText(heroFigureStates.retirement.explain)).toBeOnTheScreen();
  });

  it("puts one more button in the corner before the info button, and none with no figure", async () => {
    const onPress = jest.fn();
    const cornerAction = {
      label: "Change what counts",
      icon: "pencil",
      onPress,
      testID: "edit",
    } as const;
    await drawRetirement({ cornerAction });
    expect(viewStyle(screen.getByTestId("edit").props.style)).toMatchObject({ right: 60 });
    await userEvent.setup().press(screen.getByRole("button", { name: "Change what counts" }));
    expect(onPress).toHaveBeenCalledTimes(1);
    await drawRetirement({ cornerAction, explain: undefined });
    expect(viewStyle(screen.getByTestId("edit").props.style)).toMatchObject({ right: 12 });
    await drawRetirement({ cornerAction, text: undefined });
    expect(screen.queryByTestId("edit")).toBeNull();
  });

  it("without explain, the label stays inside the item and no InfoTip shows", async () => {
    await drawRetirement({ explain: undefined });
    expect(screen.queryByRole("button", { name: /^About / })).toBeNull();
    expect(screen.getByText("Estimated yearly income from age 65", HIDDEN)).toBeTruthy();
  });

  it("no explanation while the figure is unknown: the prompt and its action show instead", async () => {
    await drawRetirement({
      text: undefined,
      emptyPrompt: "To see an estimate, add your year of birth.",
      emptyAction: { label: "Add your year of birth", onPress: () => {} },
    });
    expect(screen.queryByRole("button", { name: /^About / })).toBeNull();
    expect(screen.getByText("To see an estimate, add your year of birth.")).toBeOnTheScreen();
    expect(screen.getByText("Not set")).toBeOnTheScreen();
  });

  it("a working takes the explanation's place", async () => {
    await drawRetirement({
      working: {
        kind: "formula",
        figureLabel: "estimated yearly income",
        sentence: "Made up for the test.",
      },
    });
    expect(
      screen.getByRole("button", { name: "How estimated yearly income is worked out" }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /^About / })).toBeNull();
  });
});
