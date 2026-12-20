import { dark, light } from "@flump/tokens/native";
import { fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { BottomTabBarHeightCallbackContext } from "expo-router/build/react-navigation/bottom-tabs/utils/BottomTabBarHeightCallbackContext";
import { Profiler } from "react";
import { Dimensions, ScrollView, StyleSheet } from "react-native";
import type { TextStyle, ViewStyle } from "react-native";
import { stringProp } from "../../testing/hostTree";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { TabBar } from "./TabBar";
import { ACCOUNTS_BAR, tabBarStates } from "./TabBar.states";

/**
 * The bar these layout tests measure: Home, Accounts, Budget, Income, More, with Accounts picked (the
 * app's default bar is Home, Budget, Income, Savings, More since 12 Dec 2026). The layout depends
 * only on the labels. Pay became Income on 20 Dec 2026 (owner): where a test stands for a real
 * device, Income is measured at about Budget's width (the same six letters); tests of the layout
 * rules alone keep their earlier measured widths.
 */
const TABS = ACCOUNTS_BAR;
import { LABEL_FIT_EPSILON, overflowCues, scrollTargetForTab, tabLayout } from "./TabBar.styles";

const flat = <T,>(style: unknown) => (StyleSheet.flatten(style as ViewStyle) ?? {}) as T;

async function renderBar(activeKey = "home", scheme: "light" | "dark" = "light", textScale = 1) {
  const onSelect = jest.fn();
  await render(
    <ThemeProvider scheme={scheme} textScale={textScale}>
      <TabBar items={TABS} activeKey={activeKey} onSelect={onSelect} />
    </ThemeProvider>,
  );
  return onSelect;
}

/** The largest iOS text size (accessibility extra extra extra large): even two rows cannot hold it at 320 points. */
const LARGEST = 3.571;

/** React Native's Jest window is 750 wide at a font scale of 2; a 320 point phone at 100% here. */
const phone = (fontScale = 1, width = 320) =>
  jest.spyOn(Dimensions, "get").mockReturnValue({ width, height: 640, scale: 2, fontScale });

async function measureLabels(widthsByKey: Readonly<Record<string, number>>) {
  for (const item of TABS) {
    const w = widthsByKey[item.key];
    if (w === undefined) {
      continue;
    }
    await fireEvent(
      screen.getByTestId(`tab-measure-${item.key}`, { includeHiddenElements: true }),
      "layout",
      { nativeEvent: { layout: { width: w, height: 24 } } },
    );
  }
}

const rows = () =>
  screen.getAllByTestId("tab-row").map((row) => ({
    style: flat<ViewStyle>(row.props.style),
    tabs: within(row)
      .queryAllByRole("tab")
      .map((tab) => stringProp(tab, "testID")),
  }));

interface HostNode {
  type: string;
  props: Record<string, unknown>;
  children: Array<HostNode> | null;
}
/** The host nodes of a type under the node with this test id, in the rendered tree. */
function hostsUnder(testID: string, type: string, skipMasks = false): Array<HostNode> {
  const found: Array<HostNode> = [];
  const walk = (node: HostNode, inside: boolean) => {
    if (skipMasks && node.type === "RNSVGMask") {
      return;
    }
    const here = inside || node.props?.testID === testID;
    if (here && node.type === type) {
      found.push(node);
    }
    for (const child of node.children ?? []) {
      if (typeof child === "object") {
        walk(child, here);
      }
    }
  };
  const root = screen.toJSON() as unknown as HostNode | Array<HostNode>;
  for (const node of Array.isArray(root) ? root : [root]) {
    walk(node, false);
  }
  return found;
}
/** react-native-svg hands a solid colour to native as an unsigned ARGB integer. */
const brush = (hex: string) => ({
  type: 0,
  payload: (0xff_00_00_00 | Number.parseInt(hex.slice(1), 16)) >>> 0,
});

// The first render of both icon and scroll variants loads React Native's Svg and ScrollView
// modules, which on a cold Jest cache took several seconds inside the test body. Warming both
// once here keeps every test under its 5 s budget.
beforeAll(async () => {
  phone(1, 320);
  await renderBar("home", "light", 1);
  await renderBar("home", "light", 2);
  await renderBar("home", "light", LARGEST);
  screen.unmount();
  jest.restoreAllMocks();
}, 30_000);

const cellStyleOf = (key: string) =>
  flat<ViewStyle>(screen.getByTestId(`tab-cell-${key}`).props.style);

/** Reports the visible Home label laid out on two lines, as a wrap on the device would. */
async function wrapHome(lineHeight: number) {
  await fireEvent(screen.getByText("Home"), "textLayout", {
    nativeEvent: {
      lines: [
        { text: "Hom", width: 38, height: lineHeight },
        { text: "e", width: 10, height: lineHeight },
      ],
    },
  });
}

const svgs = () => screen.queryAllByTestId(/^tab-.+-icon$/, { includeHiddenElements: true });

/** The ink of the tab glyph's solid form: its first part outside the mask (the cut-outs). */
const glyphOf = (key: string) => hostsUnder(`tab-${key}-icon`, "RNSVGPath", true)[0]?.props?.stroke;

const ringOf = (key: string) => hostsUnder(`tab-${key}-icon`, "RNSVGCircle")[1]?.props;

it("tells the navigator its whole height, bottom safe area included, so pages above it pad only for the keyboard's overlap", async () => {
  const report = jest.fn();
  await render(
    <BottomTabBarHeightCallbackContext.Provider value={report}>
      <ThemeProvider scheme="light">
        <TabBar items={TABS} activeKey="home" onSelect={jest.fn()} />
      </ThemeProvider>
    </BottomTabBarHeightCallbackContext.Provider>,
  );
  await fireEvent(screen.getByTestId("tab-bar-frame"), "layout", {
    nativeEvent: { layout: { x: 0, y: 700, width: 390, height: 98 } },
  });
  expect(report).toHaveBeenCalledWith(98);
});

describe("TabBar", () => {
  beforeEach(() => {
    phone();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("is a named tablist of five tabs in web's order, the current one selected", async () => {
    await renderBar("budget");
    // A container, not one accessible element (that would merge the tabs into one on iOS).
    const list = screen.getByTestId("tab-bar");
    expect([list.props.accessibilityRole, list.props.accessibilityLabel]).toEqual([
      "tablist",
      "Main navigation",
    ]);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((tab) => stringProp(tab, "testID"))).toEqual([
      "tab-home",
      "tab-accounts",
      "tab-budget",
      "tab-taxAndPay",
      "tab-more",
    ]);
    expect(screen.getByRole("tab", { name: "Budget", selected: true })).toBeOnTheScreen();
    expect(screen.getAllByRole("tab", { selected: true })).toHaveLength(1);
    expect(screen.getByRole("tab", { name: "Income" }).props.accessibilityHint).toBe("4 of 5");
  });

  it("every tab keeps the 48 point target", async () => {
    await renderBar();
    for (const tab of screen.getAllByRole("tab")) {
      expect(flat<ViewStyle>(tab.props.style)).toMatchObject({ minHeight: 48, minWidth: 48 });
    }
  });

  it("selecting another tab calls onSelect with its key; the current tab does nothing", async () => {
    jest.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const onSelect = await renderBar("home");
    await user.press(screen.getByRole("tab", { name: "Accounts" }));
    await user.press(screen.getByRole("tab", { name: "Home" }));
    expect(onSelect.mock.calls).toEqual([["accounts"]]);
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)(
    "%s: the current tab is a primary.subtle pill with primary text; the rest are secondary on the card",
    async (scheme, set) => {
      await renderBar("accounts", scheme);
      const current = screen.getByRole("tab", { name: "Accounts" });
      const other = screen.getByRole("tab", { name: "Home" });
      expect(flat<ViewStyle>(current.props.style).backgroundColor).toBe(
        set.colors["primary.subtle"],
      );
      expect(flat<ViewStyle>(other.props.style).backgroundColor).toBeUndefined();
      expect(flat<TextStyle>(screen.getByText("Accounts").props.style).color).toBe(
        set.colors.primary,
      );
      expect(flat<TextStyle>(screen.getByText("Home").props.style).color).toBe(
        set.colors["text.secondary"],
      );
      // Both pairs are in the shared contrast matrix (packages/tokens/src/contrast.ts).
    },
  );

  it.each([
    // Copied from native.generated.ts: primary, text.secondary, and the navPill shadow.
    [
      "light",
      "#0b6b5d",
      "#2f4a4a",
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.8), inset 0 0 0 1px rgba(11, 107, 93, 0.18), 0 2px 6px -2px rgba(15, 42, 42, 0.18)",
    ],
    [
      "dark",
      "#6fd0ba",
      "#cdd1d7",
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.1), inset 0 0 0 1px rgba(111, 208, 186, 0.18), 0 2px 6px -2px rgba(0, 0, 0, 0.18)",
    ],
  ] as const)(
    "%s: every glyph sits in a 32 point stamp; the current tab's is the seal in primary %s, the rest in text.secondary %s, on the raised pill",
    async (scheme, primary, secondary, pill) => {
      await renderBar("accounts", scheme);
      expect(ringOf("accounts")).toMatchObject({ stroke: brush(primary) });
      expect(glyphOf("accounts")).toEqual(brush(primary));
      for (const key of ["home", "budget", "taxAndPay", "more"]) {
        expect(ringOf(key)).toMatchObject({ stroke: brush(secondary) });
        expect(glyphOf(key)).toEqual(brush(secondary));
      }
      // The full stamp at 32 points (the test's text size is 1): the seal's box and its paper.
      expect(
        flat<ViewStyle>(
          screen.getByTestId("tab-accounts-icon", { includeHiddenElements: true }).props.style,
        ),
      ).toMatchObject({ width: 32, height: 32 });
      expect(
        flat<ViewStyle>(screen.getByRole("tab", { name: "Accounts" }).props.style),
      ).toMatchObject({ boxShadow: pill });
      expect(
        flat<ViewStyle>(screen.getByRole("tab", { name: "Home" }).props.style).boxShadow,
      ).toBeUndefined();
      // Only the current tab is lit from the top (gradients.tabCurrent, TokenGradient).
      expect(screen.getByTestId("tab-accounts-face", { includeHiddenElements: true })).toBeTruthy();
      expect(screen.queryByTestId("tab-home-face", { includeHiddenElements: true })).toBeNull();
    },
  );

  it("the stamps are ornaments: hidden from screen readers, the label names the tab", async () => {
    await renderBar("accounts");
    for (const item of TABS) {
      const seal = screen.getByTestId(`tab-${item.key}-icon`, { includeHiddenElements: true });
      expect([
        seal.props.accessibilityElementsHidden,
        seal.props.importantForAccessibility,
      ]).toEqual([true, "no-hide-descendants"]);
    }
    expect(screen.queryAllByTestId(/^tab-.+-icon$/)).toHaveLength(0);
  });

  it("shows an icon on every tab at the normal size, and none at 200% text", async () => {
    await renderBar("home", "light", 1);
    expect(svgs()).toHaveLength(5);
    await renderBar("home", "light", 2);
    expect(svgs()).toHaveLength(0);
    expect(screen.getAllByRole("tab").map((tab) => stringProp(tab, "testID"))).toHaveLength(5);
  });

  it("follows the phone's own text size: at 200% the icons go", async () => {
    phone(2);
    await renderBar("home", "light", 1);
    expect(screen.queryAllByTestId(/^tab-.+-icon$/, { includeHiddenElements: true })).toHaveLength(
      0,
    );
  });

  it.each([360, 393, 412])(
    "at %i points and the normal size, the five tabs share one row that cannot wrap",
    async (width) => {
      phone(1, width);
      await renderBar();
      const [only, ...more] = rows();
      expect(more).toEqual([]);
      expect(only?.tabs).toHaveLength(5);
      // Equal flex cells in a row that does not wrap: no percentage width for Android to round up.
      expect(only?.style.flexWrap).toBeUndefined();
      for (const cellView of screen.getAllByTestId(/^tab-cell-/)) {
        const cell = flat<ViewStyle>(cellView.props.style);
        expect(cell).toMatchObject({ flex: 1, flexBasis: 0 });
        expect(cell.width).toBeUndefined();
      }
    },
  );

  it("at 200% text on a narrow phone (320 points), stacks the tabs in two fixed rows so every tab stays on screen", async () => {
    // Before measurement (P = 8 label-only padding): [78.848, 140.096, 109.472, 109.472, 78.848].
    // One row: 516.736 * 1.1 > 312. Three over two: 328.416 * 1.1 > 312. Two over three: Budget,
    // Income and More need 297.792 * 1.1 > 312, so the safe estimate scrolls until the labels are
    // measured.
    phone(2, 320);
    await renderBar();
    expect(rows().map((row) => row.tabs)).toEqual([
      ["tab-home", "tab-accounts", "tab-budget", "tab-taxAndPay", "tab-more"],
    ]);
    expect(screen.getByTestId("tab-scroll").props.horizontal).toBe(true);
    // Device widths at 2x (Pixel, 320 dp; Income estimated at about Budget's) + 16 padding:
    // [79.5, 115, 90.4, 88, 70.4]. Three over two
    // fits (284.9 + 3 * 4 = 296.9 <= 312): the first row by label width, the second equal.
    await measureLabels({ home: 63.5, accounts: 99, budget: 74.4, taxAndPay: 72, more: 54.4 });
    expect(rows().map((row) => row.tabs)).toEqual([
      ["tab-home", "tab-accounts", "tab-budget"],
      ["tab-taxAndPay", "tab-more"],
    ]);
    expect(screen.queryByTestId("tab-scroll")).toBeNull();
    expect(screen.queryAllByTestId(/^tab-.+-icon$/, { includeHiddenElements: true })).toHaveLength(
      0,
    );
    for (const tab of screen.getAllByRole("tab")) {
      // A label alone gets 8 points either side, so the current pill clears it.
      expect(flat<ViewStyle>(tab.props.style)).toMatchObject({
        minHeight: 48,
        minWidth: 48,
        paddingHorizontal: 8,
      });
    }
    for (const item of TABS) {
      expect(screen.getByText(item.label).props.allowFontScaling).not.toBe(false);
      expect(screen.getByText(item.label).props.numberOfLines).toBeUndefined();
    }
    // No edge fades: nothing is past an edge.
    await fireEvent(screen.getByTestId("tab-bar"), "layout", {
      nativeEvent: { layout: { width: 312, height: 104 } },
    });
    expect(screen.queryByTestId("tab-fade-right", { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId("tab-fade-left", { includeHiddenElements: true })).toBeNull();

    expect(cellStyleOf("accounts")).toMatchObject({
      flexBasis: 99 + 16 + 4,
      flexGrow: 1,
      flexShrink: 0,
    });
    expect(cellStyleOf("more")).toMatchObject({ flex: 1, flexBasis: 0 });
  });

  it("at the largest iOS text size on a small phone (320 points), scrolls horizontally with content-sized cells, an overflow cue and 48 point targets", async () => {
    // At 3.571x a row of two (Home 126.958 + Accounts 236.317) is already wider than 312: scroll.
    phone(LARGEST, 320);
    await renderBar();
    expect(rows().map((row) => row.tabs)).toEqual([
      ["tab-home", "tab-accounts", "tab-budget", "tab-taxAndPay", "tab-more"],
    ]);
    expect(screen.queryAllByTestId(/^tab-.+-icon$/, { includeHiddenElements: true })).toHaveLength(
      0,
    );
    const scroller = screen.getByTestId("tab-scroll");
    expect(scroller.props.horizontal).toBe(true);
    for (const cellView of screen.getAllByTestId(/^tab-cell-/)) {
      const cell = flat<ViewStyle>(cellView.props.style);
      expect(cell.flex).toBeUndefined();
      expect(cell.flexGrow).toBeUndefined();
      expect(cell.flexShrink).toBe(0);
    }
    for (const tab of screen.getAllByRole("tab")) {
      expect(flat<ViewStyle>(tab.props.style)).toMatchObject({ minHeight: 48, minWidth: 48 });
    }
    for (const item of TABS) {
      expect(screen.getByText(item.label).props.allowFontScaling).not.toBe(false);
    }
    // Right overflow fade shown once tab-bar has a measured height; no left fade at scroll x = 0.
    await fireEvent(screen.getByTestId("tab-bar"), "layout", {
      nativeEvent: { layout: { width: 312, height: 48 } },
    });
    const rightFade = screen.getByTestId("tab-fade-right", { includeHiddenElements: true });
    expect(rightFade.props.pointerEvents).toBe("none");
    expect(screen.queryByTestId("tab-fade-left", { includeHiddenElements: true })).toBeNull();
    await fireEvent(scroller, "contentSizeChange", 370, 48);
    await fireEvent(scroller, "scroll", { nativeEvent: { contentOffset: { x: 20 } } });
    expect(
      screen.getByTestId("tab-fade-left", { includeHiddenElements: true }).props.pointerEvents,
    ).toBe("none");
    expect(
      screen.getByTestId("tab-fade-right", { includeHiddenElements: true }).props.pointerEvents,
    ).toBe("none");

    await fireEvent(scroller, "scroll", { nativeEvent: { contentOffset: { x: 58 } } });
    expect(screen.getByTestId("tab-fade-left", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId("tab-fade-right", { includeHiddenElements: true })).toBeNull();
  });

  it("at 200% text on a wider phone (480 points), keeps two rows until measured, then one row with proportional cells", async () => {
    // Before measurement: one row needs 470.8 * 1.1 = 517.88 > 472, so two rows (three over two).
    phone(2, 480);
    await renderBar();
    expect(rows().map((row) => row.tabs)).toEqual([
      ["tab-home", "tab-accounts", "tab-budget"],
      ["tab-taxAndPay", "tab-more"],
    ]);
    // Measured + 16: [79.5, 115, 90.4, 55.2, 70.4], sum 410.5 + 5 * 4 = 430.5 <= 472, and
    // (115 + 4) * 5 = 595 > 472, so one row with cells by label width.
    const measured = [63.5, 99, 74.4, 39.2, 54.4] as const;
    await measureLabels({ home: 63.5, accounts: 99, budget: 74.4, taxAndPay: 39.2, more: 54.4 });
    const [only, ...more] = rows();
    expect(more).toEqual([]);
    expect(only?.tabs).toHaveLength(5);
    expect(screen.queryByTestId("tab-scroll")).toBeNull();
    const cells = screen.getAllByTestId(/^tab-cell-/);
    const totalBasis = cells.reduce(
      (sum, cellView) => sum + ((flat<ViewStyle>(cellView.props.style).flexBasis as number) ?? 0),
      0,
    );
    const slackPerCell = (472 - totalBasis) / cells.length;
    cells.forEach((cellView, index) => {
      const cell = flat<ViewStyle>(cellView.props.style);
      const label = measured[index] ?? 0;
      expect(cell.flex).toBeUndefined();
      expect(cell.width).toBeUndefined();
      expect(cell.flexBasis).toBeCloseTo(Math.max(48, label + 16) + 4, 5);
      expect(cell.flexGrow).toBe(1);
      expect(cell.flexShrink).toBe(0);
      expect((cell.flexBasis as number) + slackPerCell).toBeGreaterThanOrEqual(label + 16 + 4);
    });
  });

  it("switches from one row to two rows when measured widths push the sum over the bar width", async () => {
    // At 2x on a 590pt phone (tablist 582pt): estimate 568.41 <= 582, one proportional row;
    // measured + 16 = [132, 140, 108, 108, 80] sum 568 + 20 = 588 > 582 -> two rows.
    phone(2, 590);
    await renderBar("home", "light", 2);
    expect(rows()).toHaveLength(1);

    await measureLabels({ home: 116, accounts: 124, budget: 92, taxAndPay: 92, more: 64 });
    expect(rows().map((row) => row.tabs)).toEqual([
      ["tab-home", "tab-accounts", "tab-budget"],
      ["tab-taxAndPay", "tab-more"],
    ]);
    expect(screen.queryByTestId("tab-scroll")).toBeNull();
  });

  it("starts in two rows near the one-row limit before measurement, then one proportional row when measured widths fit", async () => {
    // At 2x on a 500pt phone (tablist 492pt): estimate 517.88 > 492 -> two rows first.
    phone(2, 500);
    await renderBar("home", "light", 2);
    expect(rows()).toHaveLength(2);

    // Measured + 16 = [78, 130, 100, 58, 78], sum 444 + 20 = 464 <= 492 -> one proportional row.
    await measureLabels({ home: 62, accounts: 114, budget: 84, taxAndPay: 42, more: 62 });
    expect(rows()).toHaveLength(1);
    const expectedBasis = [82, 134, 104, 62, 82] as const;
    screen.getAllByTestId(/^tab-cell-/).forEach((cellView, index) => {
      const cell = flat<ViewStyle>(cellView.props.style);
      expect(cell.flexBasis).toBe(expectedBasis[index]);
      expect(cell.flexGrow).toBe(1);
      expect(cell.flexShrink).toBe(0);
    });
  });

  it("discards stale measurements and re-measures when font scale changes", async () => {
    phone(1, 440);
    const view = await render(
      <ThemeProvider scheme="light" textScale={1}>
        <TabBar items={TABS} activeKey="home" onSelect={jest.fn()} />
      </ThemeProvider>,
    );
    const measureRow = screen.getByTestId("tab-measure-row", { includeHiddenElements: true });
    expect(measureRow.props.pointerEvents).toBe("none");
    expect(measureRow.props.accessibilityElementsHidden).toBe(true);
    expect(measureRow.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(flat<ViewStyle>(measureRow.props.style)).toMatchObject({
      position: "absolute",
      opacity: 0,
    });

    // At 1x: cells [48, 70, 54, 48, 48], 70 * 5 = 350 <= 432 -> equal.
    await measureLabels({ home: 36, accounts: 62, budget: 46, taxAndPay: 26, more: 36 });
    for (const cellView of screen.getAllByTestId(/^tab-cell-/)) {
      expect(flat<ViewStyle>(cellView.props.style)).toMatchObject({ flex: 1, flexBasis: 0 });
    }

    // Switching to 2x discards 1x widths, so before measurement the bar takes two rows (517.88 > 432).
    phone(2, 440);
    await view.rerender(
      <ThemeProvider scheme="light" textScale={2}>
        <TabBar items={TABS} activeKey="home" onSelect={jest.fn()} />
      </ThemeProvider>,
    );
    expect(rows()).toHaveLength(2);

    // New 2x measurements + 16 = [72, 116, 92, 52, 68], sum 400 + 20 = 420 <= 432 -> one row.
    await measureLabels({ home: 56, accounts: 100, budget: 76, taxAndPay: 36, more: 52 });
    expect(rows()).toHaveLength(1);
    const expectedBasis = [76, 120, 96, 56, 72] as const;
    screen.getAllByTestId(/^tab-cell-/).forEach((cellView, index) => {
      const cell = flat<ViewStyle>(cellView.props.style);
      expect(cell.flexBasis).toBe(expectedBasis[index]);
      expect(cell.flexGrow).toBe(1);
      expect(cell.flexShrink).toBe(0);
    });
  });

  it("at the one-row boundary width, gives each proportional cell flexBasis = label width + padding + 4 and flexGrow 1", async () => {
    // Measured [66, 126, 94, 48, 66] + 16 = [82, 142, 110, 64, 82], sum 480; boundary 480 + 5 * 4 =
    // 500 (phone width 508 minus 8pt bar padding).
    phone(2, 508);
    await renderBar("home", "light", 2);
    await measureLabels({ home: 66, accounts: 126, budget: 94, taxAndPay: 48, more: 66 });
    expect(rows()).toHaveLength(1);
    expect(screen.queryByTestId("tab-scroll")).toBeNull();

    const expectedFlexBasis = [86, 146, 114, 68, 86] as const;
    screen.getAllByTestId(/^tab-cell-/).forEach((cellView, index) => {
      const cell = flat<ViewStyle>(cellView.props.style);
      expect(cell.flex).toBeUndefined();
      expect(cell.width).toBeUndefined();
      expect(cell.flexBasis).toBe(expectedFlexBasis[index]);
      expect(cell.flexGrow).toBe(1);
      expect(cell.flexShrink).toBe(0);
    });
  });

  // iOS accessibility text sizes (React Native's iOS multipliers for the five accessibility
  // categories) and Android's largest font scale. Where two rows hold the labels every tab stays on
  // screen (device check, 4 December 2026); beyond that the scrolling row of P19 engages. Either
  // way every tab stays in the tablist in web's order with its 48 point target and no label is
  // clipped (coordinator, 2 December 2026).
  // Device label widths at 2x (Pixel), scaled with the text for the other sizes. The two narrowest
  // cases scroll on the safe estimate until the labels are measured (Income, 20 Dec 2026).
  const PIXEL_2X = { home: 63.5, accounts: 99, budget: 74.4, taxAndPay: 72, more: 54.4 };
  const measuredAt = (scale: number) =>
    Object.fromEntries(Object.entries(PIXEL_2X).map(([key, w]) => [key, (w * scale) / 2]));
  describe.each([
    ["iOS accessibility medium", 1.786, 402, false],
    ["iOS accessibility large", 2.143, 402, false],
    ["iOS accessibility extra large", 2.643, 402, true],
    ["Android font scale 2.0", 2, 411, false],
    ["Android font scale 2.0, small phone", 2, 320, true],
  ])("at %s (%sx, %i points)", (_name, scale, width, scrollsUntilMeasured) => {
    it("shows all five labelled tabs in two fixed rows, each with its 48 point target", async () => {
      phone(scale, width);
      await renderBar("home", "light", scale);
      expect(screen.queryByTestId("tab-scroll") !== null).toBe(scrollsUntilMeasured);
      if (!scrollsUntilMeasured) {
        // Two rows from the first frame, on the safe estimate alone.
        expect(rows()).toHaveLength(2);
      }
      await measureLabels(measuredAt(scale));
      expect(screen.queryByTestId("tab-scroll")).toBeNull();
      const shown = rows();
      expect(shown).toHaveLength(2);
      expect(shown.flatMap((row) => row.tabs)).toEqual([
        "tab-home",
        "tab-accounts",
        "tab-budget",
        "tab-taxAndPay",
        "tab-more",
      ]);
      for (const tab of screen.getAllByRole("tab")) {
        expect(flat<ViewStyle>(tab.props.style)).toMatchObject({ minHeight: 48, minWidth: 48 });
      }
      for (const item of TABS) {
        expect(screen.getByRole("tab", { name: item.label })).toBeOnTheScreen();
        expect(screen.getByText(item.label).props.numberOfLines).toBeUndefined();
      }
      // P19: from 150% text the label alone names the tab.
      expect(
        screen.queryAllByTestId(/^tab-.+-icon$/, { includeHiddenElements: true }),
      ).toHaveLength(0);
    });
  });

  describe.each([
    ["iOS accessibility extra extra large", 3.143, 402],
    ["iOS accessibility extra extra extra large", LARGEST, 402],
    ["iOS accessibility extra extra extra large, small phone", LARGEST, 320],
  ])("at %s (%sx, %i points)", (_name, scale, width) => {
    it("scrolls one row of all five labelled tabs, each with its 48 point target", async () => {
      phone(scale, width);
      await renderBar("home", "light", scale);
      expect(screen.getByTestId("tab-scroll").props.horizontal).toBe(true);
      expect(rows().map((row) => row.tabs)).toEqual([
        ["tab-home", "tab-accounts", "tab-budget", "tab-taxAndPay", "tab-more"],
      ]);
      for (const tab of screen.getAllByRole("tab")) {
        expect(flat<ViewStyle>(tab.props.style)).toMatchObject({ minHeight: 48, minWidth: 48 });
      }
      for (const item of TABS) {
        expect(screen.getByRole("tab", { name: item.label })).toBeOnTheScreen();
        expect(screen.getByText(item.label).props.numberOfLines).toBeUndefined();
      }
      expect(
        screen.queryAllByTestId(/^tab-.+-icon$/, { includeHiddenElements: true }),
      ).toHaveLength(0);
    });

    it("brings More into view when it is the current tab", async () => {
      phone(scale, width);
      const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
      await render(
        <ThemeProvider scheme="light" textScale={scale}>
          <TabBar items={TABS} activeKey="more" onSelect={jest.fn()} />
        </ThemeProvider>,
      );
      const viewport = width - 8;
      await fireEvent(screen.getByTestId("tab-bar"), "layout", {
        nativeEvent: { layout: { width: viewport } },
      });
      // A row about twice the viewport, More as its last cell.
      const content = viewport * 2;
      await fireEvent(screen.getByTestId("tab-scroll"), "contentSizeChange", content, 48);
      await fireEvent(screen.getByTestId("tab-cell-more"), "layout", {
        nativeEvent: { layout: { x: content - 90, width: 90 } },
      });
      // More's cell ends at the row's end, so the bar scrolls to its furthest: content - viewport.
      expect(scrollTo).toHaveBeenCalledWith({ x: content - viewport, animated: false });
    });
  });
  it("when scrolling, scrolls the active tab into view on mount and when activeKey changes", async () => {
    phone(LARGEST, 320);
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
    scrollTo.mockClear();
    const onSelect = jest.fn();
    const view = await render(
      <ThemeProvider scheme="light" textScale={LARGEST}>
        <TabBar items={TABS} activeKey="more" onSelect={onSelect} />
      </ThemeProvider>,
    );
    await fireEvent(screen.getByTestId("tab-bar"), "layout", {
      nativeEvent: { layout: { width: 312 } },
    });
    await fireEvent(screen.getByTestId("tab-scroll"), "contentSizeChange", 370, 48);
    await fireEvent(screen.getByTestId("tab-cell-more"), "layout", {
      nativeEvent: { layout: { x: 310, width: 60 } },
    });
    // maxScroll = 370 - 312 = 58; "more" is past the right edge so it scrolls to 58.
    expect(scrollTo).toHaveBeenCalledWith({ x: 58, animated: false });

    scrollTo.mockClear();
    await fireEvent(screen.getByTestId("tab-scroll"), "scroll", {
      nativeEvent: { contentOffset: { x: 58 } },
    });
    await fireEvent(screen.getByTestId("tab-cell-home"), "layout", {
      nativeEvent: { layout: { x: 0, width: 60 } },
    });
    await view.rerender(
      <ThemeProvider scheme="light" textScale={LARGEST}>
        <TabBar items={TABS} activeKey="home" onSelect={onSelect} />
      </ThemeProvider>,
    );
    // "home" at x = 0 is off the left edge while scrolled to 58; switching to it scrolls back to 0.
    expect(scrollTo).toHaveBeenCalledWith({ x: 0, animated: false });
  });

  it("does not re-render on scroll frames while overflow cues stay unchanged", async () => {
    phone(LARGEST, 320);
    const onRender = jest.fn();
    await render(
      <ThemeProvider scheme="light" textScale={LARGEST}>
        <Profiler id="tab-bar" onRender={onRender}>
          <TabBar items={TABS} activeKey="home" onSelect={jest.fn()} />
        </Profiler>
      </ThemeProvider>,
    );
    const scroller = screen.getByTestId("tab-scroll");
    await fireEvent(screen.getByTestId("tab-bar"), "layout", {
      nativeEvent: { layout: { width: 312, height: 48 } },
    });
    await fireEvent(scroller, "contentSizeChange", 370, 48);
    await fireEvent(scroller, "scroll", { nativeEvent: { contentOffset: { x: 20 } } });
    expect(screen.getByTestId("tab-fade-left", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId("tab-fade-right", { includeHiddenElements: true })).toBeTruthy();

    onRender.mockClear();
    await fireEvent(scroller, "scroll", { nativeEvent: { contentOffset: { x: 25 } } });
    await fireEvent(scroller, "scroll", { nativeEvent: { contentOffset: { x: 30 } } });
    await fireEvent(scroller, "scroll", { nativeEvent: { contentOffset: { x: 35 } } });
    expect(onRender).not.toHaveBeenCalled();

    await fireEvent(scroller, "scroll", { nativeEvent: { contentOffset: { x: 58 } } });
    expect(onRender).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("tab-fade-left", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId("tab-fade-right", { includeHiddenElements: true })).toBeNull();

    onRender.mockClear();
    await fireEvent(scroller, "scroll", { nativeEvent: { contentOffset: { x: 59 } } });
    expect(onRender).not.toHaveBeenCalled();
  });

  it("gives each edge fade a safe SVG gradient id matching its url(#...) fill", async () => {
    interface JsonNode {
      type: string;
      props: Record<string, unknown>;
      children: Array<JsonNode | string> | null;
    }
    const findNodes = (root: unknown, predicate: (node: JsonNode) => boolean): Array<JsonNode> => {
      const found: Array<JsonNode> = [];
      const walk = (node: unknown) => {
        if (!node || typeof node !== "object") {
          return;
        }
        if (Array.isArray(node)) {
          for (const item of node) {
            walk(item);
          }
          return;
        }
        const candidate = node as JsonNode;
        if (predicate(candidate)) {
          found.push(candidate);
        }
        for (const child of candidate.children ?? []) {
          walk(child);
        }
      };
      walk(root);
      return found;
    };
    const fadeNodes = (testID: string) => {
      const [fade] = findNodes(screen.toJSON(), (n) => n.props.testID === testID);
      const [gradient] = findNodes(fade, (n) => n.type === "RNSVGLinearGradient");
      const [rect] = findNodes(fade, (n) => n.type === "RNSVGRect");
      return {
        gradientId: gradient?.props.name as string,
        brushRef: (rect?.props.fill as { type: number; brushRef: string } | undefined)?.brushRef,
      };
    };

    const SAFE_ID = /^[A-Za-z0-9_-]+$/;
    const useIdSpy = jest
      .spyOn(require("react") as typeof import("react"), "useId")
      .mockReturnValue(":r0:");
    phone(LARGEST, 320);
    await renderBar();
    await fireEvent(screen.getByTestId("tab-bar"), "layout", {
      nativeEvent: { layout: { width: 312, height: 48 } },
    });
    const mocked = fadeNodes("tab-fade-right");
    expect(mocked.gradientId).toMatch(SAFE_ID);
    expect(mocked.gradientId).not.toContain(":");
    expect(mocked.brushRef).toBe(mocked.gradientId);

    useIdSpy.mockRestore();
    await renderBar();
    await fireEvent(screen.getByTestId("tab-bar"), "layout", {
      nativeEvent: { layout: { width: 312, height: 48 } },
    });
    await fireEvent(screen.getByTestId("tab-scroll"), "contentSizeChange", 370, 48);
    await fireEvent(screen.getByTestId("tab-scroll"), "scroll", {
      nativeEvent: { contentOffset: { x: 20 } },
    });
    const left = fadeNodes("tab-fade-left");
    const right = fadeNodes("tab-fade-right");
    expect(left.gradientId).toMatch(SAFE_ID);
    expect(right.gradientId).toMatch(SAFE_ID);
    expect(left.brushRef).toBe(left.gradientId);
    expect(right.brushRef).toBe(right.gradientId);
    expect(left.gradientId).not.toBe(right.gradientId);
  });

  it("sizes EdgeFade numerically from tablist height, renders nothing at height 0, and stretches the bar", async () => {
    interface JsonNode {
      type: string;
      props: Record<string, unknown>;
      children: Array<JsonNode | string> | null;
    }
    const findNodes = (root: unknown, predicate: (node: JsonNode) => boolean): Array<JsonNode> => {
      const found: Array<JsonNode> = [];
      const walk = (node: unknown) => {
        if (!node || typeof node !== "object") {
          return;
        }
        if (Array.isArray(node)) {
          for (const item of node) {
            walk(item);
          }
          return;
        }
        const candidate = node as JsonNode;
        if (predicate(candidate)) {
          found.push(candidate);
        }
        for (const child of candidate.children ?? []) {
          walk(child);
        }
      };
      walk(root);
      return found;
    };

    phone(2, 320);
    await renderBar("home", "light", 2);
    const root = screen.toJSON() as JsonNode;
    expect(flat<ViewStyle>(root.props.style).alignSelf).toBe("stretch");
    expect(flat<ViewStyle>(screen.getByTestId("tab-bar").props.style).alignSelf).toBe("stretch");

    // Before layout reports a non-zero height, EdgeFade renders nothing.
    expect(screen.queryByTestId("tab-fade-right", { includeHiddenElements: true })).toBeNull();

    await fireEvent(screen.getByTestId("tab-bar"), "layout", {
      nativeEvent: { layout: { width: 200, height: 56 } },
    });

    const [fade] = findNodes(screen.toJSON(), (n) => n.props.testID === "tab-fade-right");
    const [svg] = findNodes(fade, (n) => n.type === "RNSVGSvgView");
    const [rect] = findNodes(fade, (n) => n.type === "RNSVGRect");
    expect(svg?.props.bbWidth).toBe(24);
    expect(svg?.props.bbHeight).toBe(56);
    expect(flat<ViewStyle>(svg?.props.style)).toMatchObject({ width: 24, height: 56 });
    expect(rect?.props.width).toBe(24);
    expect(rect?.props.height).toBe(56);
  });

  it("a picked bar (custom) keeps all five labelled tabs at 200% text, its pick current", async () => {
    phone(2, 320);
    await render(
      <ThemeProvider scheme="light" textScale={2}>
        <TabBar {...tabBarStates.custom} />
      </ThemeProvider>,
    );
    expect(screen.getAllByRole("tab").map((tab) => stringProp(tab, "testID"))).toEqual([
      "tab-home",
      "tab-retirement",
      "tab-mortgage",
      "tab-savings",
      "tab-more",
    ]);
    expect(screen.getByRole("tab", { name: "Retirement", selected: true })).toBeOnTheScreen();
    await expectHoldsAtDoubleText(<TabBar {...tabBarStates.custom} />);
  });

  it("noneSelected announces no tab as selected", async () => {
    await render(
      <ThemeProvider scheme="light">
        <TabBar {...tabBarStates.noneSelected} />
      </ThemeProvider>,
    );
    expect(screen.getAllByRole("tab")).toHaveLength(5);
    expect(screen.queryAllByRole("tab", { selected: true })).toHaveLength(0);
    for (const tab of screen.getAllByRole("tab")) {
      expect(tab.props.accessibilityState).toMatchObject({ selected: false });
    }
  });

  it.each(Object.entries(tabBarStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<TabBar {...props} />);
  });

  it("at 411 points, 1.5x text and bar width 403 dp, uses proportional cells with label width + 16 dp padding + 4 dp margin", async () => {
    // Device numbers at 1.5x (420 dpi = 2.625 px/dp): Home measured 47.6 dp (125 px).
    // Measured + 16 dp label-only pill padding (clamped to 48 dp min): [63.6, 90.25, 71.8, 48, 56.8].
    // Sum = 330.45; one-row limit = 330.45 + 5 * 4 = 350.45; equal limit = (90.25 + 4) * 5 = 471.25.
    // 403 lies in [350.45, 471.25), so one proportional row.
    const barWidth = 403;
    const orderedMeasured = [47.6, 74.25, 55.8, 29.4, 40.8] as const;
    phone(1.5, 411);
    await renderBar("home", "light", 1.5);
    await fireEvent(screen.getByTestId("tab-bar"), "layout", {
      nativeEvent: { layout: { width: barWidth, height: 48 } },
    });
    await measureLabels({ home: 47.6, accounts: 74.25, budget: 55.8, taxAndPay: 29.4, more: 40.8 });

    expect(screen.queryByTestId("tab-scroll")).toBeNull();
    expect(rows()).toHaveLength(1);
    const cells = screen.getAllByTestId(/^tab-cell-/);
    const bases = cells.map(
      (cellView) => flat<ViewStyle>(cellView.props.style).flexBasis as number,
    );
    const totalBasis = bases.reduce((sum, b) => sum + b, 0);
    const slackPerCell = Math.max(0, (barWidth - totalBasis) / cells.length);
    orderedMeasured.forEach((labelWidth, index) => {
      const cellStyle = flat<ViewStyle>(cells[index]?.props.style);
      expect(cellStyle.flexGrow).toBe(1);
      expect(cellStyle.flexShrink).toBe(0);
      const cellWidth = (bases[index] as number) + slackPerCell;
      // 16 dp horizontal pill padding + 4 dp Android rounding/hinting margin.
      expect(cellWidth + 1e-6).toBeGreaterThanOrEqual(labelWidth + 16 + 4);
    });
  });

  it("at 1.5x text and bar width 337 dp, the same labels take two rows of equal cells", async () => {
    // One row needs 350.45 > 337; three over two: 63.6 + 90.25 + 71.8 + 3 * 4 = 237.65 <= 337 and
    // (90.25 + 4) * 3 = 282.75 <= 337, so equal cells; Income and More are equal below.
    phone(1.5, 411);
    await renderBar("home", "light", 1.5);
    await fireEvent(screen.getByTestId("tab-bar"), "layout", {
      nativeEvent: { layout: { width: 337, height: 48 } },
    });
    await measureLabels({ home: 47.6, accounts: 74.25, budget: 55.8, taxAndPay: 29.4, more: 40.8 });
    expect(rows().map((row) => row.tabs)).toEqual([
      ["tab-home", "tab-accounts", "tab-budget"],
      ["tab-taxAndPay", "tab-more"],
    ]);
    for (const cellView of screen.getAllByTestId(/^tab-cell-/)) {
      expect(flat<ViewStyle>(cellView.props.style)).toMatchObject({ flex: 1, flexBasis: 0 });
    }
  });

  it("backstop: a label that wraps steps the bar down one layout (one row to two rows to scroll) and latches for the same key", async () => {
    phone(1.5, 411);
    await renderBar("home", "light", 1.5);
    await fireEvent(screen.getByTestId("tab-bar"), "layout", {
      nativeEvent: { layout: { width: 403, height: 48 } },
    });
    await measureLabels({ home: 47.6, accounts: 74.25, budget: 55.8, taxAndPay: 29.4, more: 40.8 });
    expect(rows()).toHaveLength(1);

    // Single-line textLayout keeps the fixed row.
    await fireEvent(screen.getByText("Home"), "textLayout", {
      nativeEvent: { lines: [{ text: "Home", width: 47.6, height: 23.6 }] },
    });
    expect(rows()).toHaveLength(1);

    // A wrap in one row takes two rows, not the scrolling row.
    await wrapHome(23.6);
    expect(screen.queryByTestId("tab-scroll")).toBeNull();
    expect(rows().map((row) => row.tabs)).toEqual([
      ["tab-home", "tab-accounts", "tab-budget"],
      ["tab-taxAndPay", "tab-more"],
    ]);

    // Repeated layout events for the same (width, textScale, labels) key stay in two rows.
    await fireEvent(screen.getByTestId("tab-bar"), "layout", {
      nativeEvent: { layout: { width: 403, height: 104 } },
    });
    await fireEvent(
      screen.getByTestId("tab-measure-home", { includeHiddenElements: true }),
      "layout",
      { nativeEvent: { layout: { width: 47.6, height: 24 } } },
    );
    expect(rows()).toHaveLength(2);

    // A wrap in two rows takes the scrolling row.
    await wrapHome(23.6);
    expect(screen.getByTestId("tab-scroll").props.horizontal).toBe(true);

    // Changing the bar width changes the key and allows one fixed row again.
    await fireEvent(screen.getByTestId("tab-bar"), "layout", {
      nativeEvent: { layout: { width: 600, height: 48 } },
    });
    expect(screen.queryByTestId("tab-scroll")).toBeNull();
    expect(rows()).toHaveLength(1);

    // Equal mode at the normal size steps down to two rows (still with icons) and latches.
    phone(1, 411);
    await renderBar("home", "light", 1);
    await fireEvent(screen.getByTestId("tab-bar"), "layout", {
      nativeEvent: { layout: { width: 403, height: 48 } },
    });
    expect(rows()).toHaveLength(1);
    await wrapHome(16.8);
    expect(rows()).toHaveLength(2);
    expect(svgs()).toHaveLength(5);
    await fireEvent(screen.getByTestId("tab-bar"), "layout", {
      nativeEvent: { layout: { width: 403, height: 48 } },
    });
    expect(rows()).toHaveLength(2);
  });

  it("in two rows, a tab on the second row is selectable and the current one wears the pill", async () => {
    jest.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    phone(2, 320);
    const onSelect = await renderBar("more");
    await measureLabels({ home: 63.5, accounts: 99, budget: 74.4, taxAndPay: 72, more: 54.4 });
    expect(rows()).toHaveLength(2);
    expect(screen.getByRole("tab", { name: "More", selected: true })).toBeOnTheScreen();
    expect(screen.getByTestId("tab-more-face", { includeHiddenElements: true })).toBeTruthy();
    expect(flat<ViewStyle>(screen.getByRole("tab", { name: "More" }).props.style)).toMatchObject({
      backgroundColor: light.colors["primary.subtle"],
    });
    await user.press(screen.getByRole("tab", { name: "Income" }));
    await user.press(screen.getByRole("tab", { name: "More" }));
    expect(onSelect.mock.calls).toEqual([["taxAndPay"]]);
  });

  it("keeps the measuring row unconstrained, uses the wider of onLayout and onTextLayout, and ignores stale-key callbacks", async () => {
    phone(1, 411);
    const view = await render(
      <ThemeProvider scheme="light" textScale={1}>
        <TabBar items={TABS} activeKey="home" onSelect={jest.fn()} />
      </ThemeProvider>,
    );
    const measureRow = screen.getByTestId("tab-measure-row", { includeHiddenElements: true });
    const measureStyle = flat<ViewStyle>(measureRow.props.style);
    expect(measureStyle.alignItems).toBe("flex-start");
    expect(typeof measureStyle.width).toBe("number");
    expect(measureStyle.width as number).toBeGreaterThanOrEqual(4000);

    const staleHomeOnLayout = screen.getByTestId("tab-measure-home", {
      includeHiddenElements: true,
    }).props.onLayout as (event: {
      nativeEvent: { layout: { width: number; height: number } };
    }) => void;

    // Rerender at 1.5x and fire the stale 1x callback; it must be ignored.
    phone(1.5, 411);
    await view.rerender(
      <ThemeProvider scheme="light" textScale={1.5}>
        <TabBar items={TABS} activeKey="home" onSelect={jest.fn()} />
      </ThemeProvider>,
    );
    await fireEvent(screen.getByTestId("tab-bar"), "layout", {
      nativeEvent: { layout: { width: 403, height: 48 } },
    });
    staleHomeOnLayout({ nativeEvent: { layout: { width: 999, height: 24 } } });
    await measureLabels({ home: 47, accounts: 74.25, budget: 55.8, taxAndPay: 29.4, more: 40.8 });
    expect(screen.queryByTestId("tab-scroll")).toBeNull();

    // When onTextLayout reports a wider line (48.5) than rounded-down onLayout (47), flexBasis uses 48.5.
    await fireEvent(
      screen.getByTestId("tab-measure-home", { includeHiddenElements: true }),
      "textLayout",
      { nativeEvent: { lines: [{ text: "Home", width: 48.5, height: 24 }] } },
    );
    const homeCell = flat<ViewStyle>(screen.getByTestId("tab-cell-home").props.style);
    expect(homeCell.flexBasis).toBe(48.5 + 16 + 4);
  });
});

/** A layout's rows as [indices, cells] pairs, for example ["012", "equal"]. */
const rowsOf = (res: ReturnType<typeof tabLayout>) =>
  res.rows.map((row) => [row.indices.join(""), row.cells]);

describe("tabLayout", () => {
  // label.sm is 12 points; the five labels are Home (4), Accounts (8), Budget (6), Income (6), More (4).
  const labels = TABS.map((item) => item.label);
  const at = (width: number, textScale: number) =>
    tabLayout({ labels, width, fontSize: 12 * textScale, textScale });
  const atMeasured = (
    width: number,
    textScale: number,
    measuredLabelWidths: ReadonlyArray<number>,
  ) => tabLayout({ labels, width, fontSize: 12 * textScale, textScale, measuredLabelWidths });

  it("before measurement at the normal size, uses equal when longest fits, then proportional, then two rows", () => {
    // 1x (fontSize 12, 4pt padding beside the stamp): max(48, (len * 12 * 0.58 + 8) * 1.1)
    // -> [48, 70.048, 54.736, 54.736, 48]. Longest * 5 = 350.24, sum = 275.52, one-row limit =
    // 303.072.
    const res = at(351, 1);
    expect(res).toMatchObject({ mode: "equal", showIcons: true, labelPadding: 4 });
    expect(rowsOf(res)).toEqual([["01234", "equal"]]);
    for (const [i, w] of [48, 70.048, 54.736, 54.736, 48].entries()) {
      expect(res.labelWidths[i]).toBeCloseTo(w, 5);
    }
    expect(at(360, 1)).toMatchObject({ mode: "equal", showIcons: true });
    expect(at(350, 1)).toMatchObject({ mode: "proportional", showIcons: true });
    expect(at(312, 1)).toMatchObject({ mode: "proportional", showIcons: true });
    expect(at(304, 1)).toMatchObject({ mode: "proportional", showIcons: true });
    const two = at(303, 1);
    expect(two).toMatchObject({ mode: "rows", showIcons: true });
    expect(rowsOf(two)).toEqual([
      ["012", "equal"],
      ["34", "equal"],
    ]);
  });

  it("before measurement at 200% text, picks one row, three over two, two over three, then scroll", () => {
    // 2x (fontSize 24, 8pt label-only padding): [78.848, 140.096, 109.472, 109.472, 78.848].
    // Longest * 5 = 700.48; sum = 516.736; one-row limit = 568.4096.
    const res = at(701, 2);
    expect(res).toMatchObject({ mode: "equal", showIcons: false, labelPadding: 8 });
    for (const [i, w] of [78.848, 140.096, 109.472, 109.472, 78.848].entries()) {
      expect(res.labelWidths[i]).toBeCloseTo(w, 5);
    }
    expect(at(700, 2).mode).toBe("proportional");
    expect(at(569, 2).mode).toBe("proportional");
    // Three over two: (78.848 + 140.096 + 109.472) * 1.1 = 361.2576.
    expect(rowsOf(at(568, 2))).toEqual([
      ["012", "equal"],
      ["34", "equal"],
    ]);
    expect(rowsOf(at(403, 2))).toEqual([
      ["012", "proportional"],
      ["34", "equal"],
    ]);
    expect(rowsOf(at(362, 2))).toEqual([
      ["012", "proportional"],
      ["34", "equal"],
    ]);
    // Below 361.2576, two over three: (78.848 + 140.096) * 1.1 = 240.84 and
    // (109.472 + 109.472 + 78.848) * 1.1 = 327.5712.
    expect(at(361, 2).mode).toBe("rows");
    expect(rowsOf(at(328, 2))).toEqual([
      ["01", "equal"],
      ["234", "proportional"],
    ]);
    expect(at(327, 2)).toMatchObject({ mode: "scroll", rows: [] });
  });

  it("hides icons from 1.5x and widens the label's padding", () => {
    expect(at(504, 1.5)).toMatchObject({ showIcons: false, labelPadding: 8 });
    expect(at(504, 1.49)).toMatchObject({ showIcons: true, labelPadding: 4 });
  });

  it("at the largest iOS size, scrolls even at 394 points; at 2.643x two over three fits from 415", () => {
    expect(at(394, 3.571).mode).toBe("scroll");
    expect(at(394, 3.143).mode).toBe("scroll");
    // 2.643x: Budget, Income and More need (139.004 * 2 + 98.537) * 1.1 = 414.2 before measurement.
    expect(at(394, 2.643).mode).toBe("scroll");
    expect(rowsOf(at(415, 2.643))).toEqual([
      ["01", "equal"],
      ["234", "proportional"],
    ]);
  });

  it("from measured label widths, uses exact boundaries with a 4pt per-label margin, and keeps every share >= its cell", () => {
    // Measured [66, 126, 94, 48, 66] + 16 = [82, 142, 110, 64, 82].
    // One row: sum 480 + 5 * 4 = 500. Equal: (142 + 4) * 5 = 730.
    const measured = [66, 126, 94, 48, 66] as const;
    const eq = atMeasured(730, 2, measured);
    expect(eq.mode).toBe("equal");
    expect(eq.labelWidths).toEqual([82, 142, 110, 64, 82]);
    expect(atMeasured(729, 2, measured).mode).toBe("proportional");
    expect(atMeasured(500, 2, measured).mode).toBe("proportional");
    // Three over two: 82 + 142 + 110 + 3 * 4 = 346; equal at (142 + 4) * 3 = 438.
    expect(rowsOf(atMeasured(499, 2, measured))).toEqual([
      ["012", "equal"],
      ["34", "equal"],
    ]);
    expect(rowsOf(atMeasured(437, 2, measured))).toEqual([
      ["012", "proportional"],
      ["34", "equal"],
    ]);
    expect(atMeasured(346, 2, measured).mode).toBe("rows");
    // Below 346, two over three: 82 + 142 + 8 = 232 and 110 + 64 + 82 + 12 = 268; the second row
    // is equal while (110 + 4) * 3 = 342 fits.
    expect(rowsOf(atMeasured(345, 2, measured))).toEqual([
      ["01", "equal"],
      ["234", "equal"],
    ]);
    expect(rowsOf(atMeasured(341, 2, measured))).toEqual([
      ["01", "equal"],
      ["234", "proportional"],
    ]);
    expect(atMeasured(268, 2, measured).mode).toBe("rows");
    expect(atMeasured(267, 2, measured).mode).toBe("scroll");

    // Short measured labels still clamp to the 48pt minimum tab width.
    expect(atMeasured(400, 1, [36, 62, 46, 26, 36]).labelWidths).toEqual([48, 70, 54, 48, 48]);

    // In every fixed row, each equal or proportional share is at least its measured cell.
    for (const width of [268, 300, 346, 437, 499, 500, 600, 729, 730]) {
      const res = atMeasured(width, 2, measured);
      expect(res.mode).not.toBe("scroll");
      for (const row of res.rows) {
        const cells = row.indices.map((i) => res.labelWidths[i] ?? 0);
        const total = cells.reduce((sum, w) => sum + w, 0);
        for (const cellWidth of cells) {
          const share = row.cells === "equal" ? width / cells.length : (width * cellWidth) / total;
          expect(share + 1e-6).toBeGreaterThanOrEqual(cellWidth);
        }
      }
    }
  });

  // Hand-worked 1.0x base label widths derived from device numbers:
  // Home measured 47.6 dp (125 px at 420 dpi) at 1.5x -> 47.6 / 1.5 = 31.73 dp at 1.0x.
  // Scaled proportionally for the five labels: [31.73, 49.5, 37.2, 19.6, 27.2].
  // labelWidths = max(48, measured + 2 * padding), padding 4 below 1.5x and 8 from it; a row fits
  // when sum + 4 per label <= width, and is equal when (longest + 4) * count <= width:
  // - 1.0x:  [48, 57.5, 48, 48, 48]            -> one row <= 269.5, equal >= 307.5
  // - 1.3x:  [49.25, 72.35, 56.36, 48, 48]     -> one row <= 293.96, equal >= 381.75
  // - 1.5x:  [63.6, 90.25, 71.8, 48, 56.8]     -> one row <= 350.45 (312 takes two rows)
  // - 1.8x:  [73.11, 105.1, 82.96, 51.28, 64.96] -> one row <= 397.41
  // - 2.0x:  [79.46, 115, 90.4, 55.2, 70.4]    -> one row <= 430.46; three over two <= 296.86
  it.each([
    { barWidth: 312, scale: 1.0, expected: [["01234", "equal"]] },
    { barWidth: 360, scale: 1.0, expected: [["01234", "equal"]] },
    { barWidth: 411, scale: 1.0, expected: [["01234", "equal"]] },
    { barWidth: 360, scale: 1.15, expected: [["01234", "equal"]] },
    { barWidth: 411, scale: 1.15, expected: [["01234", "equal"]] },
    { barWidth: 360, scale: 1.3, expected: [["01234", "proportional"]] },
    { barWidth: 312, scale: 1.3, expected: [["01234", "proportional"]] },
    { barWidth: 411, scale: 1.3, expected: [["01234", "equal"]] },
    {
      barWidth: 312,
      scale: 1.5,
      expected: [
        ["012", "equal"],
        ["34", "equal"],
      ],
    },
    { barWidth: 360, scale: 1.5, expected: [["01234", "proportional"]] },
    {
      barWidth: 312,
      scale: 1.8,
      expected: [
        ["012", "proportional"],
        ["34", "equal"],
      ],
    },
    { barWidth: 411, scale: 1.8, expected: [["01234", "proportional"]] },
    {
      barWidth: 312,
      scale: 2.0,
      expected: [
        ["012", "proportional"],
        ["34", "equal"],
      ],
    },
    {
      barWidth: 411,
      scale: 2.0,
      expected: [
        ["012", "equal"],
        ["34", "equal"],
      ],
    },
  ] as const)(
    "at bar width $barWidth dp and $scale x scale, every cell fits label + padding + 4 dp margin",
    ({ barWidth, scale, expected }) => {
      const baseWidths = [31.73, 49.5, 37.2, 19.6, 27.2] as const;
      const measured = baseWidths.map((w) => Number((w * scale).toFixed(2)));
      const res = atMeasured(barWidth, scale, measured);
      expect(rowsOf(res)).toEqual(expected);
      const padding = scale >= 1.5 ? 8 : 4;
      for (const row of res.rows) {
        const bases = row.indices.map((i) => (res.labelWidths[i] ?? 0) + LABEL_FIT_EPSILON);
        const totalBasis = bases.reduce((sum, b) => sum + b, 0);
        const slackPerCell = Math.max(0, (barWidth - totalBasis) / bases.length);
        row.indices.forEach((labelIndex, i) => {
          const cellWidth =
            row.cells === "equal" ? barWidth / bases.length : (bases[i] ?? 0) + slackPerCell;
          const label = measured[labelIndex] ?? 0;
          expect(cellWidth + 1e-6).toBeGreaterThanOrEqual(label + padding * 2 + 4);
        });
      }
    },
  );
});

describe("overflowCues and scrollTargetForTab", () => {
  it("reports edge fades only when the row scrolls and content extends past that edge", () => {
    expect(
      overflowCues({ scroll: false, scrollX: 20, viewportWidth: 312, contentWidth: 370 }),
    ).toEqual({
      left: false,
      right: false,
    });
    expect(
      overflowCues({ scroll: true, scrollX: 0, viewportWidth: 312, contentWidth: 370 }),
    ).toEqual({
      left: false,
      right: true,
    });
    expect(
      overflowCues({ scroll: true, scrollX: 20, viewportWidth: 312, contentWidth: 370 }),
    ).toEqual({
      left: true,
      right: true,
    });
    expect(
      overflowCues({ scroll: true, scrollX: 58, viewportWidth: 312, contentWidth: 370 }),
    ).toEqual({
      left: true,
      right: false,
    });
  });

  it("returns null when the active tab is clear of edge fades, and centres clamped otherwise", () => {
    // Viewport 312, content 370, scrollX 0: leftInset 0, rightInset 24 -> visible [0, 288].
    expect(
      scrollTargetForTab({
        cellX: 61,
        cellWidth: 114,
        scrollX: 0,
        viewportWidth: 312,
        contentWidth: 370,
        edgePadding: 24,
      }),
    ).toBeNull();
    // Cell under the right fade [270, 330] -> centres at 270 + 30 - 156 = 144, clamped to 58.
    expect(
      scrollTargetForTab({
        cellX: 270,
        cellWidth: 60,
        scrollX: 0,
        viewportWidth: 312,
        contentWidth: 370,
        edgePadding: 24,
      }),
    ).toBe(58);
    // Scrolled to 58 (leftInset 24, rightInset 0 -> visible [82, 370]); cell [60, 120] is under left fade.
    expect(
      scrollTargetForTab({
        cellX: 60,
        cellWidth: 60,
        scrollX: 58,
        viewportWidth: 312,
        contentWidth: 370,
        edgePadding: 24,
      }),
    ).toBe(0);
  });
});
