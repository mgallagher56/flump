import { act, render, screen, userEvent } from "@testing-library/react-native";
import { createRef } from "react";
import { Dimensions, Text as NativeText } from "react-native";
import type { TextStyle } from "react-native";
import { callProp } from "../../testing/hostTree";
import { textStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { CollapsibleSection } from "../CollapsibleSection/CollapsibleSection";
import { Text } from "./Text";
import type { TextProps, TextRef } from "./Text";
import { sidePadding, wordLines } from "./Text.styles";

/** iPhone's largest text: heading.md's 18 is drawn at 56.16. */
const LARGEST = 3.12;
const FULL = 18 * LARGEST;

interface Measured {
  props: { children?: unknown; style?: TextStyle };
}

/** Stands in for the phone's layout: a box this wide, and letters `letter(size)` points wide. */
let box = 0;
let letter = (size: number) => size;
const rect = jest.fn(function (this: Measured) {
  const { children, style } = this.props;
  if (typeof children !== "string" || !children.includes("\n")) {
    return { width: box };
  }
  const widest = Math.max(...children.split("\n").map((word) => word.length));
  return { width: widest * letter(textStyle(style).fontSize ?? 0) };
});

const title = () => screen.getByTestId("title");
const size = () => textStyle(title().props.style).fontSize ?? 0;
const draw = (props: Partial<TextProps> = {}, textScale = LARGEST) =>
  render(
    <ThemeProvider scheme="light" textScale={textScale}>
      <Text testID="title" textStyle="heading.md" {...props}>
        {props.children ?? "Where to get help with money"}
      </Text>
    </ThemeProvider>,
  );
const layOut = (...lines: Array<string>) =>
  act(() => {
    callProp(title(), "onTextLayout", {
      nativeEvent: { lines: lines.map((text) => ({ text })) },
    });
  });

describe("useWholeWords", () => {
  beforeEach(() => {
    box = 400;
    letter = (fontSize) => fontSize / 2;
    rect.mockClear();
    Object.assign(NativeText.prototype, { getBoundingClientRect: rect });
  });
  afterEach(() => {
    Reflect.deleteProperty(NativeText.prototype, "getBoundingClientRect");
  });

  it("is drawn at the size that fits from the start, with no layout reported", async () => {
    // Device check (25 Dec 2026): "Wher / e to get help" for one frame as the page slid in.
    // "Where" is 5 letters of 28.08 points, 140.4, in a box of 126: 126 / 140.4 of the size.
    box = 126;
    await draw();
    expect(size()).toBeCloseTo(FULL * (126 / 140.4) * 0.99, 6);
    // The words measured beside it are gone.
    expect(screen.getAllByText(/Where/, { includeHiddenElements: true })).toHaveLength(1);
  });

  it("keeps its size where every word fits", async () => {
    box = 141;
    await draw();
    expect(size()).toBeCloseTo(FULL, 6);
  });

  it("goes no lower than its floor", async () => {
    box = 20;
    await draw();
    expect(size()).toBeCloseTo(FULL * (2 / LARGEST), 6);
  });

  it("measures again until it fits, where a phone does not scale text evenly", async () => {
    // Android 14 grows small text more than large, so a size 10% down is not a width 10% down.
    letter = (fontSize) => 28.08 * Math.sqrt(fontSize / FULL);
    box = 126;
    await draw();
    expect(5 * letter(size())).toBeLessThanOrEqual(126.5);
    expect(size()).toBeGreaterThan(FULL * 0.75);
  });

  it("leaves out the room its own padding takes", async () => {
    box = 206;
    await draw({ style: { paddingRight: 80 } });
    expect(size()).toBeCloseTo(FULL * (126 / 140.4) * 0.99, 6);
  });

  it("starts again for new words", async () => {
    box = 126;
    const view = await draw();
    await view.rerender(
      <ThemeProvider scheme="light" textScale={LARGEST}>
        <Text testID="title" textStyle="heading.md">
          Tax
        </Text>
      </ThemeProvider>,
    );
    expect(size()).toBeCloseTo(FULL, 6);
  });

  it("passes over the report of a size that was never drawn, and answers a later one", async () => {
    box = 126;
    await draw();
    const first = size();
    // The full size was laid out to be measured, so its broken word is reported once.
    await layOut("Wher", "e to get help");
    expect(size()).toBe(first);
    // The column got narrower after that.
    await layOut("Wher", "e to get help");
    expect(size()).toBeCloseTo(first * 0.95, 6);
  });

  it("answers the first real report after its floor, once the measured sizes have reported", async () => {
    box = 20;
    const view = await draw();
    // The full size was measured and never drawn: its report is passed over, at the floor too.
    await layOut("Wh", "ere");
    box = 400;
    await view.rerender(
      <ThemeProvider scheme="light" textScale={LARGEST}>
        <Text testID="title" textStyle="heading.md">
          Retirement
        </Text>
      </ThemeProvider>,
    );
    expect(size()).toBeCloseTo(FULL, 6);
    await layOut("Retireme", "nt");
    expect(size()).toBeCloseTo(FULL * 0.95, 6);
  });

  it("is measured as its closed section opens, not while it has no width", async () => {
    box = 126;
    await render(
      <ThemeProvider scheme="light" textScale={LARGEST}>
        <CollapsibleSection title="Tax">
          <Text testID="title" textStyle="heading.md">
            Where to get help with money
          </Text>
        </CollapsibleSection>
      </ThemeProvider>,
    );
    const hidden = screen.getByTestId("title", { includeHiddenElements: true });
    expect(textStyle(hidden.props.style).fontSize).toBeCloseTo(FULL, 6);
    await userEvent.setup().press(screen.getByRole("button", { name: "Tax" }));
    expect(size()).toBeCloseTo(FULL * (126 / 140.4) * 0.99, 6);
  });

  it("measures nothing at the default text size", async () => {
    const window = { width: 390, height: 844, scale: 2, fontScale: 1 };
    const get = jest.spyOn(Dimensions, "get").mockReturnValue(window);
    await draw({}, 1);
    expect(rect).not.toHaveBeenCalled();
    get.mockRestore();
  });

  it.each([
    ["for body text", { textStyle: "body.md" }],
    ["with a line limit", { lineClamp: 2 }],
  ] as const)("measures nothing %s", async (_name, props) => {
    await render(
      <ThemeProvider scheme="light" textScale={LARGEST}>
        <Text testID="title" textStyle="heading.md" {...props}>
          Where to get help
        </Text>
      </ThemeProvider>,
    );
    expect(rect).not.toHaveBeenCalled();
  });

  it("still hands its node to a caller's ref", async () => {
    const ref = createRef<TextRef>();
    await draw({ ref });
    expect(ref.current).toBeInstanceOf(NativeText);
  });

  it.each([
    ["Where to  get", "Where\nto\n\nget"],
    [["Self", " ", 2026], "Self\n2026"],
    ["Debt-free and/or 2025–26", "Debt-\nfree\nand/\nor\n2025–\n26"],
    ["2025-26, 24/7", "2025-26,\n24/7"],
    ["£1\u00a0000", "£1\u00a0000"],
    [" ", null],
    [null, null],
    [["a", <Text key="b">b</Text>], null],
  ])("puts the words of %j one to a line", (children, lines) => {
    expect(wordLines(children)).toBe(lines);
  });

  it("reads side padding however it is given", () => {
    expect(sidePadding({})).toBe(0);
    expect(sidePadding({ padding: 4 })).toBe(8);
    expect(sidePadding({ paddingHorizontal: 6, padding: 4, paddingRight: 10 })).toBe(16);
  });
});
