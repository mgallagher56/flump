import { dark, light, textStyles } from "@flump/tokens/native";
import { act, render, screen } from "@testing-library/react-native";
import { Dimensions, Platform, StyleSheet } from "react-native";
import type { TextStyle } from "react-native";
import { callProp } from "../../testing/hostTree";
import { textStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { expectWholeWords } from "../../testing/wholeWords";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "./Text";
import type { TextProps } from "./Text";
import { textStates } from "./Text.states";
import { breaksInsideWord, wholeWordsFloor } from "./Text.styles";

const styleOf = (testID: string) => textStyle(screen.getByTestId(testID).props.style);

const title = () => screen.getByTestId("title");
const sizeOfTitle = () => textStyle(title().props.style).fontSize ?? 0;

/** All `wholeWordsFloor` reads of a theme: body.sm's 14 points. */
const theme = { fontSizes: { sm: 14 } } as unknown as Parameters<typeof wholeWordsFloor>[1];

const frame = (fontScale: number) => ({ width: 390, height: 800, scale: 2, fontScale });

async function expectLimited(
  textScale: number,
  maxTextScale: number,
  drawn: { fontSize: number; limit: number | undefined },
) {
  await render(
    <ThemeProvider scheme="light" textScale={textScale}>
      <Text textStyle="label.sm" maxTextScale={maxTextScale}>
        Home
      </Text>
    </ThemeProvider>,
  );
  const { props } = screen.getByText("Home");
  expect(StyleSheet.flatten<TextStyle>(props.style)?.fontSize).toBeCloseTo(drawn.fontSize);
  expect(props.maxFontSizeMultiplier).toBe(drawn.limit);
}

describe("Text", () => {
  it("defaults to body.md in the primary text colour", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Text testID="t">Hello</Text>
      </ThemeProvider>,
    );
    // body.md in the tokens: 16 px on a 24 px line.
    expect(styleOf("t")).toMatchObject({
      fontSize: textStyles["body.md"].fontSize,
      lineHeight: textStyles["body.md"].lineHeight,
      color: light.colors["text.primary"],
    });
  });

  it("maps each colour name to its token in the current scheme", async () => {
    await render(
      <ThemeProvider scheme="dark">
        <Text testID="muted" color="muted">
          a
        </Text>
        <Text testID="danger" color="danger">
          b
        </Text>
      </ThemeProvider>,
    );
    expect(styleOf("muted").color).toBe(dark.colors["text.muted"]);
    expect(styleOf("danger").color).toBe(dark.colors["status.danger.text"]);
  });

  it("tabular sets tabular numerals; without it there are none", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Text testID="fig" tabular>
          £1,234
        </Text>
        <Text testID="plain">Words</Text>
      </ThemeProvider>,
    );
    expect(styleOf("fig").fontVariant).toEqual(["tabular-nums"]);
    expect(styleOf("plain").fontVariant).toBeUndefined();
  });

  it("truncate gives one line and lineClamp gives that many", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Text testID="one" truncate>
          a
        </Text>
        <Text testID="three" lineClamp={3}>
          b
        </Text>
        <Text testID="free">c</Text>
      </ThemeProvider>,
    );
    expect(screen.getByTestId("one").props.numberOfLines).toBe(1);
    expect(screen.getByTestId("three").props.numberOfLines).toBe(3);
    expect(screen.getByTestId("free").props.numberOfLines).toBeUndefined();
  });

  it("draws past its line box, so Android keeps the bottom of a g, unless it has a line limit", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Text testID="title" textStyle="pageTitle">
          Your savings
        </Text>
        <Text testID="one" truncate>
          a
        </Text>
      </ThemeProvider>,
    );
    expect(styleOf("title").overflow).toBe("visible");
    expect(styleOf("one").overflow).toBeUndefined();
  });

  it("wholeWords steps smaller when a line breaks inside a word, down to its floor, with no line limit", async () => {
    // Device check (M1 r3, iOS at the largest text size): "Persona / l current account". One line
    // per word still fitted, so nothing shrank; the laid-out lines show the break instead.
    await render(
      <ThemeProvider scheme="light">
        <Text testID="title" textStyle="pageTitle" wholeWords>
          Personal current account
        </Text>
      </ThemeProvider>,
    );
    const size = () => textStyle(title().props.style).fontSize;
    expect(title().props.numberOfLines).toBeUndefined();
    expect(title().props.adjustsFontSizeToFit).toBeUndefined();
    expect(size()).toBe(32);
    const layout = (lines: Array<string>) =>
      act(() => {
        callProp(title(), "onTextLayout", {
          nativeEvent: { lines: lines.map((text) => ({ text })) },
        });
      });
    // Between words: nothing changes.
    await layout(["Personal ", "current ", "account"]);
    expect(size()).toBe(32);
    // Inside a word: one step (0.95).
    await layout(["Persona", "l current ", "account"]);
    expect(size()).toBeCloseTo(30.4, 6);
    // Never below the floor: 14 over 32 is under 0.5, so 0.5, 16 points.
    for (let i = 0; i < 20; i += 1) {
      await layout(["Persona", "l current ", "account"]);
    }
    expect(size()).toBe(16);
  });

  it("wholeWords takes its floor from the size a style draws it at, not the token's (review S6)", () => {
    // A KPI figure in words: numeric.kpi (32) drawn at fontSizes.2xl (24). 14 / 24, not 14 / 32.
    expect(wholeWordsFloor("numeric.kpi", theme, 2, 24)).toBeCloseTo(14 / 24, 10);
    expect(wholeWordsFloor("body.md", theme, 2)).toBe(0.875);
    expect(wholeWordsFloor("pageTitle", theme, 2)).toBe(0.5);
  });

  it("past 200% text a style already at the least size may step down to its size at 200%", () => {
    // iPhone's largest text, 312%: a drawer's "Assumptions" (label.md, 14) could not shrink at all.
    expect(wholeWordsFloor("label.md", theme, 1)).toBe(1);
    expect(wholeWordsFloor("label.md", theme, 2)).toBe(1);
    expect(wholeWordsFloor("label.md", theme, 3.12)).toBeCloseTo(2 / 3.12, 10);
    // A heading already allowed to go lower is not held higher, and half is still the least.
    expect(wholeWordsFloor("pageTitle", theme, 3.12)).toBe(0.5);
    expect(wholeWordsFloor("label.md", theme, 5)).toBe(0.5);
  });

  it.each([
    ["pageTitle", 0.5],
    ["heading.lg", 14 / 22],
    ["heading.md", 14 / 18],
    ["heading.sm", 14 / 16],
  ] as const)("%s keeps its words whole without being asked", async (style, least) => {
    // Device check (23 Dec 2026, iPhone's largest text): "Balanc / e history", "compensatio / n".
    await render(
      <ThemeProvider scheme="light">
        <Text testID="title" textStyle={style}>
          Balance history
        </Text>
      </ThemeProvider>,
    );
    await expectWholeWords(title, least);
  });

  it.each([
    ["a heading told not to", { textStyle: "heading.md", wholeWords: false }, 18],
    ["a heading with a line limit", { textStyle: "heading.md", lineClamp: 2 }, 18],
    ["body text", {}, 16],
  ] as const)("%s keeps its size when a word breaks", async (_name, props, size) => {
    await render(
      <ThemeProvider scheme="light">
        <Text testID="title" {...props}>
          Balance
        </Text>
      </ThemeProvider>,
    );
    await act(() => {
      callProp(title(), "onTextLayout", {
        nativeEvent: { lines: [{ text: "Balanc" }, { text: "e" }] },
      });
    });
    expect(styleOf("title").fontSize).toBe(size);
  });

  it("breaksInsideWord tells a break inside a word from one between words", () => {
    expect(breaksInsideWord(["Persona", "l current account"])).toBe(true);
    expect(breaksInsideWord(["£641,70", "0"])).toBe(true);
    expect(breaksInsideWord(["Personal ", "current account"])).toBe(false);
    expect(breaksInsideWord(["Debt-", "free date"])).toBe(false);
    expect(breaksInsideWord(["One line"])).toBe(false);
  });

  it.each([
    // Device check (23 Dec 2026, iPhone's largest text, the help page's link).
    [["MoneyHelper", ": pensions and ", "retirement"], true],
    [["Compensation Scheme (FSCS", ")"], true],
    [["(", "FSCS)"], true],
    [["account", "'s"], true],
    [["account’", "s"], true],
    [["£", "641"], true],
    [["£641,", "700"], true],
    [["Middle case (4%", ")"], true],
    [["(FSCS)", "."], true],
    [["MoneyHelper: ", "pensions"], false],
    [["Scheme ", "(FSCS)"], false],
    [["and/", "or"], false],
    [["First\n", "(second)"], false],
    [["2025–", "26"], false],
    [["Wait… ", "then"], false],
  ])("breaksInsideWord counts a word's own punctuation: %j is %s", (lines, inside) => {
    expect(breaksInsideWord(lines)).toBe(inside);
  });

  it("ends within a twentieth of the largest size that fits", async () => {
    // "compensation" fits at 88.5% of heading.md at iPhone's largest text; steps of 0.9 went to 81%.
    await render(
      <ThemeProvider scheme="light" textScale={3.12}>
        <Text testID="title" textStyle="heading.md">
          Scams, complaints and compensation
        </Text>
      </ThemeProvider>,
    );
    const full = sizeOfTitle();
    for (let i = 0; i < 10; i += 1) {
      const lines = sizeOfTitle() > full * 0.885 ? ["compensati", "on"] : ["compensation"];
      await act(() => {
        callProp(title(), "onTextLayout", {
          nativeEvent: { lines: lines.map((text) => ({ text })) },
        });
      });
    }
    expect(sizeOfTitle() / full).toBeCloseTo(0.95 ** 3, 6);
  });

  it("never turns off the system text size", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Text testID="t">Hello</Text>
      </ThemeProvider>,
    );
    expect(screen.getByTestId("t").props.allowFontScaling).not.toBe(false);
  });

  it("maxTextScale limits the phone's setting, a preview's size, and a size under 100%", async () => {
    await expectLimited(1, 1.5, { fontSize: 12, limit: 1.5 });
    // The native limit cannot be under 1, so the style itself is smaller.
    await expectLimited(1, 0.9, { fontSize: 10.8, limit: 1 });
    await expectLimited(2, 1.5, { fontSize: 18, limit: undefined });
    await expectLimited(2, 1, { fontSize: 12, limit: undefined });
    // A phone set to 85% already draws at 85%: the limit takes off only what is left.
    const window = { width: 390, height: 844, scale: 2, fontScale: 0.85 };
    const get = jest.spyOn(Dimensions, "get").mockReturnValue(window);
    await expectLimited(1, 0.85, { fontSize: 12, limit: 1 });
    await expectLimited(1, 0.8, { fontSize: (12 * 0.8) / 0.85, limit: 1 });
    get.mockRestore();
  });

  it("a header keeps its role for screen readers", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Text accessibilityRole="header" textStyle="heading.lg">
          Title
        </Text>
      </ThemeProvider>,
    );
    expect(screen.getByRole("header", { name: "Title" })).toBeOnTheScreen();
  });

  describe("a text size change with the page open (E12 S18)", () => {
    it.each(["ios", "android"] as const)(
      "%s: mounted text gets a fresh native text to measure at the new size, still scaled by the system",
      async (os) => {
        const window = Dimensions.get("window");
        const screenSize = Dimensions.get("screen");
        jest.replaceProperty(Platform, "OS", os);
        const instances: Array<unknown> = [];
        try {
          Dimensions.set({ window: frame(1), screen: frame(1) });
          await render(
            <ThemeProvider scheme="light">
              <Text
                testID="t"
                ref={(node) => {
                  if (node) {
                    instances.push(node);
                  }
                }}
              >
                Hello
              </Text>
            </ThemeProvider>,
          );
          expect(instances.length).toBe(1);
          await act(async () => {
            Dimensions.set({ window: frame(2), screen: frame(2) });
          });
          expect(instances.length).toBe(2);
          expect(instances[1]).not.toBe(instances[0]);
          // The system draws the size (Android's non-linear sp scale), so the token size is unchanged.
          expect(screen.getByTestId("t").props.allowFontScaling).not.toBe(false);
          expect(styleOf("t")).toMatchObject({ fontSize: textStyles["body.md"].fontSize });
        } finally {
          // The text is still mounted, so it hears the size go back.
          await act(async () => {
            Dimensions.set({ window, screen: screenSize });
          });
        }
      },
    );
  });

  it.each(Object.entries(textStates) as Array<[string, TextProps]>)(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<Text {...props} />, {
        truncates: Boolean(props.truncate || props.lineClamp),
      });
    },
  );
});
