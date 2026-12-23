import { dark, light, radii } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { BottomTabBarHeightCallbackContext } from "expo-router/build/react-navigation/bottom-tabs/utils/BottomTabBarHeightCallbackContext";
import { Dimensions, StyleSheet } from "react-native";
import type { TextStyle, ViewStyle } from "react-native";
import { propHandler, stringProp } from "../../testing/hostTree";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { TabBar } from "./TabBar";
import { ACCOUNTS_BAR, tabBarStates } from "./TabBar.states";

/**
 * The bar these layout tests measure: Home, Accounts, Budget, Income, More, with Accounts picked (the
 * app's default bar is Home, Budget, Income, Savings, More since 12 Dec 2026). The layout depends
 * only on the labels.
 */
const TABS = ACCOUNTS_BAR;
import { tabLayout } from "./TabBar.styles";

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

/** The largest iOS text size (accessibility extra extra extra large). */
const LARGEST = 3.571;

/** Each label's width at 100% text on a device (semibold, 12 points). */
const AT_100 = { home: 31.73, accounts: 49.5, budget: 37.2, taxAndPay: 39.8, more: 27.2 };

function Bar({ textScale = 1 }: { textScale?: number }) {
  return (
    <ThemeProvider scheme="light" textScale={textScale}>
      <TabBar items={TABS} activeKey="home" onSelect={() => {}} />
    </ThemeProvider>
  );
}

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

// The first render loads React Native's Svg modules, which on a cold Jest cache took several
// seconds inside the test body. Warming them once here keeps every test under its 5 s budget.
beforeAll(async () => {
  phone(1, 320);
  await renderBar("home", "light", 1);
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

const radius = () =>
  flat<ViewStyle>(screen.getByRole("tab", { name: "Home" }).props.style).borderRadius;

const HIDDEN = { includeHiddenElements: true } as const;
const preview = () => screen.queryByTestId("tab-preview", HIDDEN);

async function press(name: string, event: "pressIn" | "pressOut") {
  await fireEvent(screen.getByRole("tab", { name }), event);
}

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

  it("keeps every icon, at its own size, at 200% text (the gallery's preview or the phone's)", async () => {
    await renderBar("home", "light", 2);
    expect(svgs()).toHaveLength(5);
    phone(2);
    await renderBar("home", "light", 1);
    expect(svgs()).toHaveLength(5);
    for (const icon of svgs()) {
      expect(flat<ViewStyle>(icon.props.style)).toMatchObject({ width: 32, height: 32 });
    }
  });

  it.each([
    [320, 1],
    [390, 1],
    [320, 2],
    [390, 2],
    [320, LARGEST],
    [430, LARGEST],
  ])(
    "at %i points and %f text the five tabs share one row that cannot wrap",
    async (width, scale) => {
      phone(scale, width);
      await renderBar();
      const [only, ...more] = rows();
      expect(more).toEqual([]);
      expect(only?.tabs).toHaveLength(5);
      expect(only?.style.flexWrap).toBeUndefined();
      for (const cellView of screen.getAllByTestId(/^tab-cell-/)) {
        // No percentage width for Android to round up onto a second row.
        expect(flat<ViewStyle>(cellView.props.style).width).toBeUndefined();
      }
    },
  );

  it("draws the labels as large as the row holds: past the phone's setting they are limited, not cut off", async () => {
    phone(2, 390);
    await renderBar();
    await measureLabels(AT_100);
    // 382 less five tabs' 20 points of padding and margin, over the labels' 185.4 points.
    const scale = (382 - 100) / 185.4;
    expect(scale).toBeGreaterThan(1.5);
    for (const { label } of TABS) {
      const text = screen.getByText(label);
      expect(text.props.maxFontSizeMultiplier).toBe(1.5);
      expect(text.props.numberOfLines).toBeUndefined();
    }
    phone(2, 320);
    await renderBar("budget");
    await measureLabels(AT_100);
    const limit: unknown = screen.getByText("Budget").props.maxFontSizeMultiplier;
    expect(limit).toBeGreaterThan(1);
    expect(limit).toBeLessThan(1.5);
  });

  it("the pill's ends are fully round until a label nearly fills it", async () => {
    phone(1, 390);
    await renderBar();
    await measureLabels(AT_100);
    expect(radius()).toBe(radii.full);
    phone(2, 390);
    await renderBar();
    await measureLabels(AT_100);
    expect(radius()).toBe(radii.xl);
  });

  it("limits the gallery's preview the same way, on the size it draws itself", async () => {
    phone(1, 390);
    await renderBar("home", "light", 2);
    await measureLabels(AT_100);
    const home = screen.getByText("Home");
    expect(home.props.allowFontScaling).toBe(false);
    expect(flat<TextStyle>(home.props.style).fontSize).toBe(18);
  });

  it("a label that wraps on the device steps every label smaller, and a new text size starts again", async () => {
    phone(2, 390);
    const view = await render(<Bar />);
    await measureLabels(AT_100);
    expect(screen.getByText("More").props.maxFontSizeMultiplier).toBe(1.5);
    await wrapHome(24);
    expect(screen.getByText("More").props.maxFontSizeMultiplier).toBeCloseTo(1.425);
    await view.rerender(<Bar textScale={1.4} />);
    await measureLabels(AT_100);
    expect(flat<TextStyle>(screen.getByText("More").props.style).fontSize).toBeCloseTo(12 * 1.4);
  });

  it("measures the labels at 100% text, unconstrained, taking the wider of the two reports", async () => {
    phone(2, 320);
    await renderBar();
    expect(
      flat<ViewStyle>(
        screen.getByTestId("tab-measure-row", { includeHiddenElements: true }).props.style,
      ),
    ).toMatchObject({ position: "absolute", width: 10_000, opacity: 0 });
    expect(
      screen.getByTestId("tab-measure-row", { includeHiddenElements: true }).props,
    ).toMatchObject({
      pointerEvents: "none",
      accessibilityElementsHidden: true,
      importantForAccessibility: "no-hide-descendants",
    });
    const home = screen.getByTestId("tab-measure-home", { includeHiddenElements: true });
    expect(home.props.maxFontSizeMultiplier).toBe(1);
    await measureLabels(AT_100);
    // 312 less five tabs' 20 points of padding and margin, over the labels.
    const scale = (312 - 100) / (31.73 + 49.5 + 37.2 + 39.8 + 27.2);
    const bases = TABS.map((item) => cellStyleOf(item.key).flexBasis);
    expect(bases).toEqual([
      expect.closeTo(31.73 * scale + 20),
      expect.closeTo(49.5 * scale + 20),
      expect.closeTo(37.2 * scale + 20),
      expect.closeTo(39.8 * scale + 20),
      expect.closeTo(27.2 * scale + 20),
    ]);
    const before = cellStyleOf("home").flexBasis as number;
    await fireEvent(home, "textLayout", {
      nativeEvent: { lines: [{ text: "Home", width: 60, height: 17 }] },
    });
    expect(cellStyleOf("home").flexBasis as number).toBeGreaterThan(before);
  });

  it("a phone set under 100% draws the labels at its own size, once", async () => {
    phone(0.85, 390);
    await renderBar();
    await measureLabels({ home: 27, accounts: 42.1, budget: 31.6, taxAndPay: 33.8, more: 23.1 });
    const home = screen.getByText("Home");
    expect(flat<TextStyle>(home.props.style).fontSize).toBe(12);
    expect(home.props.maxFontSizeMultiplier).toBe(1);
  });

  it("drops the old widths when the labels change, and a late report for them", async () => {
    phone(2, 320);
    const view = await render(<Bar />);
    await measureLabels(AT_100);
    const late = propHandler(
      screen.getByTestId("tab-measure-home", { includeHiddenElements: true }),
      "onLayout",
    );
    const measured = cellStyleOf("home").flexBasis;
    await view.rerender(<Bar textScale={1.4} />);
    const estimated = cellStyleOf("home").flexBasis;
    expect(estimated).not.toBe(measured);
    await act(() => late({ nativeEvent: { layout: { width: 200, height: 17 } } }));
    await measureLabels({ ...AT_100, home: 30 });
    expect(cellStyleOf("home").flexBasis as number).toBeLessThan(80);
  });

  describe("holding a tab", () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    it("at 200% text shows its icon and label at the full size after half a second, until let go", async () => {
      phone(2, 390);
      await renderBar();
      await press("Budget", "pressIn");
      await act(() => jest.advanceTimersByTime(499));
      expect(preview()).toBeNull();
      await act(() => jest.advanceTimersByTime(1));
      const panel = preview();
      if (!panel) {
        throw new Error("expected the preview");
      }
      expect(panel.props.pointerEvents).toBe("none");
      // The tab already has its name for a screen reader.
      expect(panel.props.accessibilityElementsHidden).toBe(true);
      const label = within(panel).getByText("Budget", { includeHiddenElements: true });
      expect(label.props.maxFontSizeMultiplier).toBeUndefined();
      await press("Budget", "pressOut");
      expect(preview()).toBeNull();
    });

    it("the preview stands on the whole bar, padding and safe area included", async () => {
      phone(2, 390);
      await renderBar();
      await press("Budget", "pressIn");
      await act(() => jest.advanceTimersByTime(500));
      expect(preview()?.props.style).toMatchObject({ position: "absolute", bottom: "100%" });
      // "100%" leaves out a parent's own padding, so the preview is beside the padded bar, not in it.
      const frameOfBar = screen.getByTestId("tab-bar-frame");
      expect(within(frameOfBar).queryByTestId("tab-preview", HIDDEN)).toBeNull();
      const dock = screen.getByTestId("tab-bar-dock");
      expect(within(dock).getByTestId("tab-preview", HIDDEN)).toBeTruthy();
      const sides = Object.keys(StyleSheet.flatten<ViewStyle>(dock.props.style) ?? {});
      expect(sides.filter((name) => /padding|border/.test(name))).toEqual([]);
    });

    it("a tap shows no preview, and a hold let go on the tab still opens it", async () => {
      phone(2, 390);
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      const onSelect = await renderBar();
      await user.press(screen.getByRole("tab", { name: "Budget" }));
      await act(() => jest.advanceTimersByTime(1000));
      expect(preview()).toBeNull();
      await user.longPress(screen.getByRole("tab", { name: "Income" }), { duration: 800 });
      expect(preview()).toBeNull();
      expect(onSelect.mock.calls).toEqual([["budget"], ["taxAndPay"]]);
    });

    it("sliding off the tab ends the hold without opening it", async () => {
      phone(2, 390);
      const onSelect = await renderBar();
      await press("Budget", "pressIn");
      await act(() => jest.advanceTimersByTime(600));
      expect(preview()).not.toBeNull();
      await press("Budget", "pressOut");
      expect(preview()).toBeNull();
      expect(onSelect).not.toHaveBeenCalled();
    });

    it("shows none where the labels already follow the text size", async () => {
      phone(1.3, 430);
      await renderBar();
      await measureLabels(AT_100);
      await press("Budget", "pressIn");
      await act(() => jest.advanceTimersByTime(1000));
      expect(preview()).toBeNull();
    });
  });

  it.each(Object.entries(tabBarStates))(
    "%s keeps its labelled tabs at 200%% text",
    async (_name, props) => {
      phone(2, 320);
      await render(
        <ThemeProvider scheme="light">
          <TabBar {...props} />
        </ThemeProvider>,
      );
      expect(screen.getAllByRole("tab").map((tab) => stringProp(tab, "testID"))).toEqual(
        props.items.map((item) => `tab-${item.key}`),
      );
      const current = props.items.filter((item) => item.key === props.activeKey);
      expect(
        screen.queryAllByRole("tab", { selected: true }).map((tab) => stringProp(tab, "testID")),
      ).toEqual(current.map((item) => `tab-${item.key}`));
      for (const item of props.items) {
        expect(screen.getByText(item.label).props.numberOfLines).toBeUndefined();
      }
    },
  );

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
});

describe("tabLayout", () => {
  const labels = TABS.map((item) => item.label);
  const measured = TABS.map((item) => AT_100[item.key as keyof typeof AT_100]);
  const at = (width: number, textScale: number, widths: ReadonlyArray<number> = measured) =>
    tabLayout({ labels, width, fontSize: 12, textScale, measuredLabelWidths: widths });

  it("normal text: equal cells while the longest label fits one, then cells by label width", () => {
    // Accounts needs 49.5 + 8 + 4 = 61.5 points.
    expect(at(307.5, 1)).toMatchObject({ cells: "equal", labelScale: 1 });
    expect(at(307, 1)).toMatchObject({ cells: "proportional", labelScale: 1 });
  });

  it("follows the text size to 150% where the row has room, and no further", () => {
    expect(at(422, 1.3).labelScale).toBe(1.3);
    expect(at(422, 1.5).labelScale).toBe(1.5);
    expect(at(422, 2).labelScale).toBe(1.5);
    expect(at(422, 0.82).labelScale).toBe(0.82);
  });

  it.each([272, 312, 352, 382, 403, 422])(
    "at %i points the tabs never need more than the bar, at any text size",
    (width) => {
      // The longest bar a person can pick: Retirement, Mortgage and Accounts.
      const longest = [31.73, 62.5, 55.2, 49.5, 27.2];
      for (const widths of [measured, longest]) {
        for (const textScale of [0.82, 1, 1.15, 1.3, 1.5, 2, LARGEST]) {
          const res = at(width, textScale, widths);
          const total = res.cellWidths.reduce((sum, cell) => sum + cell, 0);
          expect(total).toBeLessThanOrEqual(width + 1e-6);
          expect(res.labelScale).toBeLessThanOrEqual(textScale);
          expect(Math.min(...res.cellWidths)).toBeGreaterThanOrEqual(48);
          expect(res.labelScale).toBeGreaterThanOrEqual(Math.min(textScale, 0.8));
        }
      }
    },
  );

  it("before the labels are measured, estimates them wider than they are", () => {
    const estimated = tabLayout({ labels, width: 382, fontSize: 12, textScale: 2 });
    expect(estimated.labelScale).toBeLessThan(at(382, 2).labelScale);
    expect(estimated.labelScale).toBeGreaterThanOrEqual(1);
  });
});
