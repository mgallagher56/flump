import { dark, light, textStyles } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import {
  AccessibilityInfo,
  Dimensions,
  StyleSheet,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { HeroFigure } from "./HeroFigure";
import { heroFigureStates } from "./HeroFigure.states";

// Jest turns every image into the number 1, so each tile gets a name the tests can tell apart.
jest.mock("../../../assets/grain/grain-standard-light.webp", () => "standard-light");
jest.mock("../../../assets/grain/grain-figure-light.webp", () => "figure-light");

const HIDDEN = { includeHiddenElements: true } as const;
const textOf = (words: string) =>
  StyleSheet.flatten(screen.getByText(words).props.style) as TextStyle;
const boxOf = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID, HIDDEN).props.style) as ViewStyle;

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, "isReduceTransparencyEnabled").mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, "isHighTextContrastEnabled").mockResolvedValue(false);
});
afterEach(() => jest.restoreAllMocks());

describe("HeroFigure", () => {
  it("shows the label, the figure in whole pounds and the caption", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure label="Net worth" value={48250.4} caption="Recorded in October" />
      </ThemeProvider>,
    );
    expect(screen.getByText("Net worth")).toBeOnTheScreen();
    expect(screen.getByText("£48,250")).toBeOnTheScreen();
    expect(screen.getByText("Recorded in October")).toBeOnTheScreen();
    // numeric.hero at a phone's width: web's clamp(2.25rem, 1.75rem + 2vw, 3rem) is 36 under 400
    // points, weight 700, line 43.2 (device check, M1 step 5: the figure drew at 22).
    expect(textOf("£48,250")).toMatchObject({ fontSize: 36, fontWeight: "700", lineHeight: 43.2 });
    // At the largest text it shrinks to fit one line, never below numeric.sm (14 of 36).
    expect(screen.getByText("£48,250").props.minimumFontScale).toBeCloseTo(14 / 36, 6);
    expect(textOf("£48,250").fontVariant).toEqual(["tabular-nums"]);
  });

  it("is read out as one item", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure label="Net worth" value={48250} caption="Recorded in October" />
      </ThemeProvider>,
    );
    expect(screen.getByLabelText("Net worth, £48,250, Recorded in October").props.accessible).toBe(
      true,
    );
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
    // Midnight: the figure is mint (owner ruling A1), the words the hero's light ink.
    ["dark", "#f1eee8", "#6fd0ba"],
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
    ["dark", "#1d2128", "#3a424e"],
  ] as const)(
    "in %s, a known figure sits on the hero card: fill %s, edge %s, 24 point corners, the glow",
    async (scheme, fill, edge) => {
      await render(
        <ThemeProvider scheme={scheme}>
          <HeroFigure label="Net worth" value={48250} testID="h" />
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

  it("the hero carries the figure grain, clipped to its corners and never read", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure label="Net worth" value={48250} caption="Recorded in October" testID="h" />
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
    expect((layer.children[0] as unknown as { props: { source: unknown } }).props.source).toBe(
      "figure-light",
    );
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
            value={52100}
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
    const { Text } = require("../Text");
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure label="Net worth" value={52100} testID="h">
          <Text testID="slot">Bars</Text>
        </HeroFigure>
      </ThemeProvider>,
    );
    const group = screen.getByLabelText("Net worth, £52,100");
    expect(screen.getByTestId("slot")).toBeOnTheScreen();
    expect(group).not.toContainElement(screen.getByTestId("slot"));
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
      const height = (part: string) =>
        StyleSheet.flatten(
          screen.getByTestId(`h-skeleton-${part}`, { includeHiddenElements: true }).props.style,
        ).height;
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

  it("no figure with its own words in place of Not set", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HeroFigure {...heroFigureStates.noEarlierMonth} />
      </ThemeProvider>,
    );
    expect(screen.getByText("No earlier month")).toBeOnTheScreen();
    expect(screen.queryByText("Not set")).toBeNull();
    expect(
      screen.getByText("The change shows once you have two months recorded."),
    ).toBeOnTheScreen();
  });
});
