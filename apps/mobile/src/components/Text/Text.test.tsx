import { dark, light, textStyles } from "@flump/tokens/native";
import { act, render, screen } from "@testing-library/react-native";
import { useEffect } from "react";
import { AppState, Dimensions, Platform } from "react-native";
import type { AppStateStatus } from "react-native";
import { callProp } from "../../testing/hostTree";
import { textStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "./Text";
import type { TextProps } from "./Text";
import { textStates } from "./Text.states";
import { breaksInsideWord, wholeWordsFloor } from "./Text.styles";

const styleOf = (testID: string) => textStyle(screen.getByTestId(testID).props.style);

const title = () => screen.getByTestId("title");

const frame = (fontScale: number) => ({ width: 390, height: 800, scale: 2, fontScale });

function MountProbe({ onMount }: { onMount: () => void }) {
  useEffect(() => {
    onMount();
  }, [onMount]);
  return null;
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
    // Inside a word: one step (0.9).
    await layout(["Persona", "l current ", "account"]);
    expect(size()).toBeCloseTo(28.8, 6);
    // Never below the floor: 14 over 32 is under 0.5, so 0.5, 16 points.
    for (let i = 0; i < 20; i += 1) {
      await layout(["Persona", "l current ", "account"]);
    }
    expect(size()).toBe(16);
  });

  it("wholeWords takes its floor from the size a style draws it at, not the token's (review S6)", () => {
    // A KPI figure in words: numeric.kpi (32) drawn at fontSizes.2xl (24). 14 / 24, not 14 / 32.
    const theme = { fontSizes: { sm: 14 } } as unknown as Parameters<typeof wholeWordsFloor>[1];
    expect(wholeWordsFloor("numeric.kpi", theme, 24)).toBeCloseTo(14 / 24, 10);
    expect(wholeWordsFloor("body.md", theme)).toBe(0.875);
    expect(wholeWordsFloor("pageTitle", theme)).toBe(0.5);
  });

  it("breaksInsideWord tells a break inside a word from one between words", () => {
    expect(breaksInsideWord(["Persona", "l current account"])).toBe(true);
    expect(breaksInsideWord(["£641,70", "0"])).toBe(true);
    expect(breaksInsideWord(["Personal ", "current account"])).toBe(false);
    expect(breaksInsideWord(["Debt-", "free date"])).toBe(false);
    expect(breaksInsideWord(["One line"])).toBe(false);
  });

  it("never turns off the system text size", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Text testID="t">Hello</Text>
      </ThemeProvider>,
    );
    expect(screen.getByTestId("t").props.allowFontScaling).not.toBe(false);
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

  it.each(Object.entries(textStates) as Array<[string, TextProps]>)(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<Text {...props} />, {
        truncates: Boolean(props.truncate || props.lineClamp),
      });
    },
  );

  describe("live fontScale updates on Android (E12 S18)", () => {
    it("updates computed text size when mocked fontScale changes without remounting", async () => {
      const originalWindow = Dimensions.get("window");
      const originalScreen = Dimensions.get("screen");
      const appStateListeners: Array<(state: AppStateStatus) => void> = [];
      let mounts = 0;
      const onMount = () => {
        mounts += 1;
      };
      try {
        jest.replaceProperty(Platform, "OS", "android");
        Dimensions.set({ window: frame(1), screen: frame(1) });
        jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
          appStateListeners.push(listener);
          return { remove: jest.fn() };
        });

        await render(
          <ThemeProvider scheme="light">
            <MountProbe onMount={onMount} />
            <Text testID="t">Hello</Text>
          </ThemeProvider>,
        );

        expect(styleOf("t")).toMatchObject({ fontSize: 16, lineHeight: 24 });
        expect(mounts).toBe(1);

        await act(async () => {
          Dimensions.set({ window: frame(2), screen: frame(2) });
        });

        expect(styleOf("t")).toMatchObject({ fontSize: 32, lineHeight: 48 });
        expect(screen.getByTestId("t").props.allowFontScaling).toBe(false);
        expect(mounts).toBe(1);

        jest.spyOn(Dimensions, "get").mockReturnValue(frame(1.5));
        await act(async () => {
          for (const listener of appStateListeners) {
            listener("active");
          }
        });

        expect(styleOf("t")).toMatchObject({ fontSize: 24, lineHeight: 36 });
        expect(mounts).toBe(1);
      } finally {
        jest.restoreAllMocks();
        Dimensions.set({ window: originalWindow, screen: originalScreen });
      }
    });
  });
});
