import { contrast, parseColor } from "@flump/tokens/contrast";
import { dark, durations, light } from "@flump/tokens/native";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import { selectionAsync } from "expo-haptics";
import { Dimensions, Platform, StyleSheet } from "react-native";
import type { ViewStyle } from "react-native";
import { asElement, callProp, stringProp } from "../../testing/hostTree";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { expectWholeWords } from "../../testing/wholeWords";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Switch } from "./Switch";
import { switchStates } from "./Switch.states";

function withOpacity(color: string, opacity: number): string {
  if (opacity >= 1) {
    return color;
  }
  const { rgb, alpha } = parseColor(color);
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha * opacity})`;
}

function fillContrast(
  style: ViewStyle,
  opacity: number,
  targetBg: string,
  underSurface: string,
): number {
  if (typeof style.backgroundColor !== "string") {
    throw new Error("Expected string backgroundColor on switch view");
  }
  return contrast(withOpacity(style.backgroundColor, opacity), targetBg, underSurface);
}

function edgeContrast(
  style: ViewStyle,
  opacity: number,
  targetBg: string,
  underSurface: string,
  minBorderWidth = 1,
): number {
  expect(typeof style.borderWidth).toBe("number");
  expect(style.borderWidth).toBeGreaterThanOrEqual(minBorderWidth);
  expect(typeof style.borderColor).toBe("string");
  return contrast(withOpacity(String(style.borderColor), opacity), targetBg, underSurface);
}

function switchGeometry(trackStyle: ViewStyle, thumbStyle: ViewStyle) {
  const width = trackStyle.width as number;
  const height = trackStyle.height as number;
  const padding = typeof trackStyle.padding === "number" ? trackStyle.padding : 0;
  const border = typeof trackStyle.borderWidth === "number" ? trackStyle.borderWidth : 0;
  const thumbWidth = thumbStyle.width as number;
  const thumbHeight = thumbStyle.height as number;
  const thumbMarginH =
    typeof thumbStyle.marginHorizontal === "number" ? thumbStyle.marginHorizontal : 0;
  const innerHeight = height - 2 * (border + padding);
  const thumbX =
    trackStyle.justifyContent === "flex-end"
      ? width - border - padding - thumbMarginH - thumbWidth
      : border + padding + thumbMarginH;
  const thumbY = border + padding + (innerHeight - thumbHeight) / 2;
  return {
    outerWidth: width,
    outerHeight: height,
    marginVertical: trackStyle.marginVertical,
    thumbWidth,
    thumbHeight,
    thumbX,
    thumbY,
  };
}

/** The rendered host tree, as `toJSON` gives it. */
interface HostNode {
  type: string;
  props?: Record<string, unknown>;
  children: Array<HostNode | string> | null;
}

function layoutSnapshot(tree: HostNode | Array<HostNode> | null) {
  const root = Array.isArray(tree) ? tree[0] : tree;
  if (!root) {
    throw new Error("Expected Switch root host node");
  }
  const children = (root.children ?? []).filter((c): c is HostNode => typeof c !== "string");
  const words = children[0];
  const control = children[1];
  if (!words || !control) {
    throw new Error("Expected words and control columns inside Switch row");
  }
  const rowStyle = StyleSheet.flatten(root.props?.style as ViewStyle) ?? {};
  const wordsStyle = StyleSheet.flatten(words.props?.style as ViewStyle) ?? {};
  const controlStyle = StyleSheet.flatten(control.props?.style as ViewStyle) ?? {};
  const controlChildren = (control.children ?? [])
    .filter((c): c is HostNode => typeof c !== "string")
    .map((child) => {
      const s = StyleSheet.flatten(child.props?.style as ViewStyle) ?? {};
      return {
        type: child.type,
        position: s.position,
        width: s.width,
        height: s.height,
        flex: s.flex,
      };
    });
  return {
    row: { flexDirection: rowStyle.flexDirection, gap: rowStyle.gap },
    words: {
      flex: wordsStyle.flex,
      width: wordsStyle.width,
      marginRight: wordsStyle.marginRight,
      paddingRight: wordsStyle.paddingRight,
    },
    control: {
      flexDirection: controlStyle.flexDirection,
      gap: controlStyle.gap,
      width: controlStyle.width,
    },
    controlChildren,
  };
}

const track = () => screen.getByTestId("switch-track", { includeHiddenElements: true });
const thumb = () => screen.getByTestId("switch-thumb", { includeHiddenElements: true });
const busySpinner = () => screen.queryByTestId("switch-busy", { includeHiddenElements: true });

/** The drawn control's style, and the row's. */
const control = () => viewStyle(screen.getByTestId("switch-control").props.style);
const row = () => viewStyle(screen.getByRole("switch").props.style);

/** Draws a switch, then lays its label out as Android measured it at 320 dp. */
async function drawLevelCheck() {
  await render(
    <ThemeProvider scheme="light">
      <Switch {...switchStates.withHint} />
    </ThemeProvider>,
  );
  // Not measured yet: the row centres both, as before.
  expect(row().alignItems).toBe("center");
  expect(control().marginTop).toBeUndefined();
  const label = screen.getByText("Self Assessment");
  // Android measured the label 48 high but drew one 24 high line at its top.
  await act(async () => {
    callProp(label, "onLayout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 180, height: 48 } },
    });
    callProp(label, "onTextLayout", {
      nativeEvent: { lines: [{ x: 0, y: 0, width: 170, height: 24, text: "Self Assessment" }] },
    });
  });
  // The line's middle is 0 + 24 / 2 = 12; Android's control is 20 high (the thumb), so its top
  // is 12 - 10 = 2: its middle level with the line's.
  expect(row().alignItems).toBe("flex-start");
  expect(control().marginTop).toBe(2);
  // A label 4 down the words (a one-line label centred in them): 4 + 12 - 10 = 6.
  await act(async () => {
    callProp(label, "onLayout", {
      nativeEvent: { layout: { x: 0, y: 4, width: 180, height: 24 } },
    });
  });
  expect(control().marginTop).toBe(6);
}

/** The withHint state's label. */
const switchLabel = () => screen.getByText("Self Assessment");

describe("Switch", () => {
  beforeEach(() => {
    jest.useRealTimers();
    // React Native's Jest window has a font scale of 2; the phone's default text size is 1, where
    // the switch sits beside its words (useWindowDimensions reads Dimensions, as KpiStrip's test).
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 320, height: 640, scale: 3, fontScale: 1 });
  });
  afterEach(() => jest.restoreAllMocks());

  it("does not cap the label on iOS, whose text layout reports only the lines that fit", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    await render(
      <ThemeProvider scheme="light">
        <Switch {...switchStates.withHint} />
      </ThemeProvider>,
    );
    await act(async () => {
      callProp(switchLabel(), "onTextLayout", {
        nativeEvent: { lines: [{ x: 0, y: 0, width: 170, height: 24, text: "Self Assessment" }] },
      });
    });
    expect(textStyle(switchLabel().props.style).maxHeight).toBeUndefined();
  });

  it("holds the label to the lines it draws, so no gap opens under a row Android measured a line taller (S22 device re-check)", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    await render(
      <ThemeProvider scheme="light">
        <Switch {...switchStates.withHint} />
      </ThemeProvider>,
    );
    // Not measured yet: no limit.
    expect(textStyle(switchLabel().props.style).maxHeight).toBeUndefined();
    // Measured 48 high, one 23.6 high line drawn: held to 24 (rounded up, never clipping).
    await act(async () => {
      callProp(switchLabel(), "onLayout", {
        nativeEvent: { layout: { x: 0, y: 0, width: 180, height: 48 } },
      });
      callProp(switchLabel(), "onTextLayout", {
        nativeEvent: { lines: [{ x: 0, y: 0, width: 170, height: 23.6, text: "Self Assessment" }] },
      });
    });
    expect(textStyle(switchLabel().props.style).maxHeight).toBe(24);
    // Wrapped to two lines at 200% text: the second ends at 24 + 24 = 48.
    await act(async () => {
      callProp(switchLabel(), "onTextLayout", {
        nativeEvent: {
          lines: [
            { x: 0, y: 0, width: 170, height: 24, text: "Self " },
            { x: 0, y: 24, width: 170, height: 24, text: "Assessment" },
          ],
        },
      });
    });
    expect(textStyle(switchLabel().props.style).maxHeight).toBe(48);
  });

  it("is a switch named by its label, with its state and hint, at least 48 high", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Switch {...switchStates.withHint} />
      </ThemeProvider>,
    );
    const control = screen.getByRole("switch", { name: "Self Assessment" });
    expect(control.props.accessibilityState).toMatchObject({ checked: false, disabled: false });
    expect(control.props.accessibilityHint).toBe(switchStates.withHint.hint);
    expect(StyleSheet.flatten(control.props.style)).toMatchObject({ minHeight: 48 });
    // The hint is on screen too, not only read out.
    expect(screen.getByText(switchStates.withHint.hint)).toBeOnTheScreen();
  });

  it("the switch sits level with the label's first line as drawn, not a taller measured box (S22 at 320 dp)", async () => {
    const os = Platform.OS;
    Platform.OS = "android";
    try {
      await drawLevelCheck();
    } finally {
      Platform.OS = os;
    }
  });

  it("a spoken name, when given, is read in place of the label", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Switch
          label="Count"
          accessibilityLabel="Count, £300 a month"
          value={false}
          onValueChange={jest.fn()}
        />
      </ThemeProvider>,
    );
    expect(screen.getByRole("switch", { name: "Count, £300 a month" })).toBeOnTheScreen();
    expect(screen.getByText("Count")).toBeOnTheScreen();
  });

  it.each([
    [true, false],
    [false, true],
  ])("pressed while %s asks for %s", async (value, next) => {
    const onValueChange = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <Switch label="Count" value={value} onValueChange={onValueChange} />
      </ThemeProvider>,
    );
    expect(screen.getByRole("switch").props.accessibilityState.checked).toBe(value);
    await userEvent.setup().press(screen.getByRole("switch"));
    expect(onValueChange.mock.calls).toEqual([[next]]);
  });

  it.each([
    ["busyOn", switchStates.busyOn, { busy: true, disabled: false }],
    ["busyOff", switchStates.busyOff, { busy: true, disabled: false }],
    ["disabledOn", switchStates.disabledOn, { busy: false, disabled: true }],
    ["disabledOff", switchStates.disabledOff, { busy: false, disabled: true }],
  ])("%s ignores presses and says so", async (_name, props, state) => {
    const onValueChange = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <Switch {...props} onValueChange={onValueChange} />
      </ThemeProvider>,
    );
    const control = screen.getByRole("switch");
    expect(control.props.accessibilityState).toMatchObject(state);
    await userEvent.setup().press(control);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it.each([
    // iOS: the 51 by 31 track, a 27 thumb inset by 2.
    ["light", "ios", light, { width: 51, height: 31, padding: 2, marginVertical: 0 }, 27],
    ["dark", "ios", dark, { width: 51, height: 31, padding: 2, marginVertical: 0 }, 27],
    // Android: the 36 by 14 track, a 20 thumb standing 3 above and below it.
    ["light", "android", light, { width: 36, height: 14, padding: 0, marginVertical: 3 }, 20],
    ["dark", "android", dark, { width: 36, height: 14, padding: 0, marginVertical: 3 }, 20],
  ] as const)(
    "%s %s: drawn to the platform switch's size and token colours for on and off",
    async (scheme, os, set, trackSize, thumbSize) => {
      jest.replaceProperty(Platform, "OS", os);
      const label = "Count";
      const view = await render(
        <ThemeProvider scheme={scheme}>
          <Switch label={label} value={true} onValueChange={jest.fn()} />
        </ThemeProvider>,
      );

      expect(StyleSheet.flatten(track().props.style)).toMatchObject({
        ...trackSize,
        borderRadius: trackSize.height / 2,
        backgroundColor: set.colors["primary.solid"],
        justifyContent: "flex-end",
      });
      expect(StyleSheet.flatten(track().props.style).opacity ?? 1).toBe(1);
      expect(StyleSheet.flatten(track().props.style).borderWidth).toBeUndefined();
      expect(StyleSheet.flatten(thumb().props.style)).toMatchObject({
        width: thumbSize,
        height: thumbSize,
        borderRadius: thumbSize / 2,
        borderWidth: StyleSheet.hairlineWidth,
        backgroundColor: set.colors["surface.card"],
        borderColor: set.colors["border.strong"],
      });
      expect(StyleSheet.flatten(screen.getByText(label).props.style).color).toBe(
        set.colors["text.primary"],
      );

      await view.rerender(
        <ThemeProvider scheme={scheme}>
          <Switch label={label} value={false} onValueChange={jest.fn()} />
        </ThemeProvider>,
      );

      // Off, as web: a hollow sunken track with the input border, a dark thumb at the start.
      expect(StyleSheet.flatten(track().props.style)).toMatchObject({
        width: trackSize.width,
        height: trackSize.height,
        marginVertical: trackSize.marginVertical,
        borderRadius: trackSize.height / 2,
        backgroundColor: set.colors["surface.sunken"],
        borderWidth: 1.5,
        borderColor: set.colors["border.input"],
        justifyContent: "flex-start",
      });
      expect(StyleSheet.flatten(track().props.style).opacity ?? 1).toBe(1);
      expect(StyleSheet.flatten(thumb().props.style)).toMatchObject({
        width: thumbSize,
        height: thumbSize,
        borderRadius: thumbSize / 2,
        borderWidth: StyleSheet.hairlineWidth,
        backgroundColor: set.colors["text.secondary"],
        borderColor: set.colors["text.secondary"],
      });
      expect(StyleSheet.flatten(screen.getByText(label).props.style).color).toBe(
        set.colors["text.primary"],
      );
    },
  );

  it.each([
    ["light", "ios", light],
    ["light", "android", light],
    ["dark", "ios", dark],
    ["dark", "android", dark],
  ] as const)(
    "%s %s enabled: off never reads as on, and both meet 3:1 against the page",
    async (scheme, os, set) => {
      jest.replaceProperty(Platform, "OS", os);
      const view = await render(
        <ThemeProvider scheme={scheme}>
          <Switch {...switchStates.on} />
        </ThemeProvider>,
      );
      const onTrack = viewStyle(track().props.style);
      const onThumb = viewStyle(thumb().props.style);
      const onGeo = switchGeometry(onTrack, onThumb);
      await view.rerender(
        <ThemeProvider scheme={scheme}>
          <Switch {...switchStates.off} />
        </ThemeProvider>,
      );
      const offTrack = viewStyle(track().props.style);
      const offThumb = viewStyle(thumb().props.style);
      const offGeo = switchGeometry(offTrack, offThumb);

      for (const surface of [set.colors["surface.canvas"], set.colors["surface.card"]]) {
        // On: the filled track stands out from the page.
        expect(fillContrast(onTrack, 1, surface, surface)).toBeGreaterThanOrEqual(3);
        // Off: the hollow track's edge and its thumb stand out from the page and the track.
        expect(edgeContrast(offTrack, 1, surface, surface, 1.5)).toBeGreaterThanOrEqual(3);
        expect(
          fillContrast(offThumb, 1, String(offTrack.backgroundColor), surface),
        ).toBeGreaterThanOrEqual(3);
        expect(fillContrast(offThumb, 1, surface, surface)).toBeGreaterThanOrEqual(3);
        // The off track's fill is far from the on fill, so off is never a filled dark track.
        expect(
          contrast(String(offTrack.backgroundColor), String(onTrack.backgroundColor), surface),
        ).toBeGreaterThanOrEqual(3);
      }
      // Same outer size and thumb height either way; only the thumb's side changes.
      expect(offGeo.outerWidth).toBe(onGeo.outerWidth);
      expect(offGeo.outerHeight).toBe(onGeo.outerHeight);
      expect(offGeo.thumbY).toBe(onGeo.thumbY);
      // The thumb sits as far from the start when off as from the end when on (2 on iOS, 0 on Android).
      expect(offGeo.thumbX).toBe(os === "ios" ? 2 : 0);
      expect(onGeo.outerWidth - onGeo.thumbX - onGeo.thumbWidth).toBe(offGeo.thumbX);
    },
  );

  it("the row is the only control: no platform switch inside it, one switch for a screen reader", async () => {
    const view = await render(
      <ThemeProvider scheme="light">
        <Switch {...switchStates.on} />
      </ThemeProvider>,
    );
    // The device check: on Android a native switch inside the row was a second clickable,
    // focusable Switch node whatever its props said, so the switch is drawn with plain views. React
    // Native's switch renders as RCTSwitch on iOS and AndroidSwitch on Android.
    const hostTypes = new Set<string>();
    const walk = (node: HostNode | Array<HostNode> | null) => {
      if (node === null) {
        return;
      }
      for (const n of Array.isArray(node) ? node : [node]) {
        hostTypes.add(n.type);
        for (const child of n.children ?? []) {
          if (typeof child !== "string") {
            walk(child);
          }
        }
      }
    };
    walk(view.toJSON());
    expect([...hostTypes].filter((type) => /switch/i.test(type))).toEqual([]);
    const switches = screen.getAllByRole("switch", { includeHiddenElements: true });
    expect(switches).toHaveLength(1);
    expect(switches[0]?.props.accessibilityLabel).toBe(switchStates.on.label);
    // The drawing is hidden from screen readers; the row carries the state.
    expect(screen.queryByTestId("switch-track")).toBeNull();
  });

  it("one press anywhere on the row is one change", async () => {
    const onValueChange = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <Switch label="Count" value={false} onValueChange={onValueChange} />
      </ThemeProvider>,
    );
    jest.mocked(selectionAsync).mockClear();
    await userEvent.setup().press(screen.getByText("Count"));
    expect(onValueChange.mock.calls).toEqual([[true]]);
    expect(selectionAsync).toHaveBeenCalledTimes(1);
  });

  it("at 200% text the switch goes under the words, which take the whole row (320 dp device check)", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    await render(
      <ThemeProvider scheme="light" textScale={2}>
        <Switch {...switchStates.withHint} />
      </ThemeProvider>,
    );
    await act(async () => {
      callProp(switchLabel(), "onLayout", {
        nativeEvent: { layout: { x: 0, y: 0, width: 180, height: 48 } },
      });
      callProp(switchLabel(), "onTextLayout", {
        nativeEvent: { lines: [{ x: 0, y: 0, width: 170, height: 48, text: "Self Assessment" }] },
      });
    });
    expect(row()).toMatchObject({ flexDirection: "column", alignItems: "stretch" });
    const words = viewStyle(screen.getByTestId("switch-words").props.style);
    expect(words).toMatchObject({ flex: 0, minWidth: 0 });
    expect(control().alignSelf).toBe("flex-start");
    expect(control().marginTop).toBeUndefined();
  });

  it("at normal text the words fill the room beside the switch and never hold their content width", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Switch {...switchStates.withHint} />
      </ThemeProvider>,
    );
    expect(row().flexDirection).toBe("row");
    expect(viewStyle(screen.getByTestId("switch-words").props.style)).toMatchObject({
      flex: 1,
      minWidth: 0,
    });
  });

  it.each(Object.entries(switchStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<Switch {...props} />);
  });

  it.each([
    ["ios", true],
    ["ios", false],
    ["android", true],
    ["android", false],
  ] as const)(
    "%s value=%s: disabled track outer size and thumb position match enabled exactly",
    async (os, value) => {
      jest.replaceProperty(Platform, "OS", os);
      const view = await render(
        <ThemeProvider scheme="light">
          <Switch label="Count" value={value} onValueChange={jest.fn()} />
        </ThemeProvider>,
      );
      const enabledGeo = switchGeometry(
        viewStyle(track().props.style),
        viewStyle(thumb().props.style),
      );

      await view.rerender(
        <ThemeProvider scheme="light">
          <Switch label="Count" value={value} disabled onValueChange={jest.fn()} />
        </ThemeProvider>,
      );
      const disabledGeo = switchGeometry(
        viewStyle(track().props.style),
        viewStyle(thumb().props.style),
      );
      expect(disabledGeo).toEqual(enabledGeo);
    },
  );

  it.each([
    ["light", "ios", light],
    ["light", "android", light],
    ["dark", "ios", dark],
    ["dark", "android", dark],
  ] as const)(
    "%s %s disabled: uses distinct tokens for on and off and keeps disabled-off at 3:1",
    async (scheme, os, set) => {
      jest.replaceProperty(Platform, "OS", os);
      const label = "Self Assessment";
      const view = await render(
        <ThemeProvider scheme={scheme}>
          <Switch label={label} value={true} disabled onValueChange={jest.fn()} />
        </ThemeProvider>,
      );

      const onTrack = viewStyle(track().props.style);
      const onThumb = viewStyle(thumb().props.style);
      const onTrackOpacity = typeof onTrack.opacity === "number" ? onTrack.opacity : 1;
      const onThumbOpacity =
        onTrackOpacity * (typeof onThumb.opacity === "number" ? onThumb.opacity : 1);
      const onLabel = StyleSheet.flatten(screen.getByText(label).props.style);

      await view.rerender(
        <ThemeProvider scheme={scheme}>
          <Switch label={label} value={false} disabled onValueChange={jest.fn()} />
        </ThemeProvider>,
      );

      const offTrack = viewStyle(track().props.style);
      const offThumb = viewStyle(thumb().props.style);
      const offTrackOpacity = typeof offTrack.opacity === "number" ? offTrack.opacity : 1;
      const offThumbOpacity =
        offTrackOpacity * (typeof offThumb.opacity === "number" ? offThumb.opacity : 1);
      const offLabel = StyleSheet.flatten(screen.getByText(label).props.style);

      // Disabled-on uses neutral border track with card thumb and a strong-border edge on both platforms.
      expect(onTrack.backgroundColor).toBe(set.colors["status.neutral.border"]);
      expect(onThumb.backgroundColor).toBe(set.colors["surface.card"]);
      expect(onThumb.borderWidth).toBe(1.5);
      expect(onThumb.borderColor).toBe(set.colors["border.strong"]);

      const surfaces = [set.colors["surface.canvas"], set.colors["surface.card"]] as const;
      const onTrackFill = withOpacity(String(onTrack.backgroundColor), onTrackOpacity);

      for (const surface of surfaces) {
        // Disabled off: sunken track relies on its 1.5pt outline against the page; strong-border
        // thumb fill reads against the sunken track (and against the page on Android).
        expect(
          edgeContrast(offTrack, offTrackOpacity, surface, surface, 1.5),
        ).toBeGreaterThanOrEqual(3);
        const offTrackFill = withOpacity(String(offTrack.backgroundColor), offTrackOpacity);
        expect(
          fillContrast(offThumb, offThumbOpacity, offTrackFill, surface),
        ).toBeGreaterThanOrEqual(3);
        if (os === "android") {
          expect(fillContrast(offThumb, offThumbOpacity, surface, surface)).toBeGreaterThanOrEqual(
            3,
          );
        }

        expect(contrast(onTrackFill, offTrackFill, surface)).toBeGreaterThanOrEqual(1.5);
      }

      expect(onTrackOpacity).toBe(1);
      expect(onThumbOpacity).toBe(1);
      expect(offTrackOpacity).toBe(1);
      expect(offThumbOpacity).toBe(1);
      expect(onTrack.justifyContent).toBe("flex-end");
      expect(offTrack.justifyContent).toBe("flex-start");
      expect(onTrack.backgroundColor).not.toBe(set.colors["primary.solid"]);
      expect(offTrack.backgroundColor).not.toBe(set.colors["border.strong"]);
      expect(onLabel.color).toBe(set.colors["text.muted"]);
      expect(offLabel.color).toBe(set.colors["text.muted"]);
    },
  );

  it.each([
    ["light", "ios", true, light],
    ["light", "ios", false, light],
    ["light", "android", true, light],
    ["light", "android", false, light],
    ["dark", "ios", true, dark],
    ["dark", "ios", false, dark],
    ["dark", "android", true, dark],
    ["dark", "android", false, dark],
  ] as const)(
    "%s %s value=%s: busy keeps enabled colours and label primary while ignoring presses",
    async (scheme, os, value, set) => {
      jest.replaceProperty(Platform, "OS", os);
      const label = "Self Assessment";
      const onValueChange = jest.fn();
      const view = await render(
        <ThemeProvider scheme={scheme}>
          <Switch label={label} value={value} onValueChange={onValueChange} />
        </ThemeProvider>,
      );
      const enabledTrack = viewStyle(track().props.style);
      const enabledThumb = viewStyle(thumb().props.style);

      await view.rerender(
        <ThemeProvider scheme={scheme}>
          <Switch label={label} value={value} busy onValueChange={onValueChange} />
        </ThemeProvider>,
      );

      expect(StyleSheet.flatten(screen.getByText(label).props.style).color).toBe(
        set.colors["text.primary"],
      );
      expect(StyleSheet.flatten(track().props.style)).toEqual(enabledTrack);
      expect(StyleSheet.flatten(thumb().props.style)).toEqual(enabledThumb);
      const control = screen.getByRole("switch");
      expect(control.props.accessibilityState).toMatchObject({
        checked: value,
        busy: true,
        disabled: false,
      });
      await userEvent.setup().press(control);
      expect(onValueChange).not.toHaveBeenCalled();
    },
  );

  it("under its words at large text the track lines up with them, the busy slot after it", async () => {
    for (const [textScale, flexDirection] of [
      [1, "row"],
      [2, "row-reverse"],
    ] as const) {
      await render(
        <ThemeProvider scheme="light" textScale={textScale}>
          <Switch label="Self Assessment" value={true} onValueChange={jest.fn()} />
        </ThemeProvider>,
      );
      expect(control().flexDirection).toBe(flexDirection);
      expect(
        screen
          .getByTestId("switch-control")
          .children.map((child) => stringProp(asElement(child), "testID")),
      ).toEqual(["switch-busy-slot", "switch-track"]);
      await screen.unmount();
    }
  });

  it("busy shows no spinner on a fast save (< 200 ms), then keeps a shown spinner for at least 400 ms", async () => {
    jest.useFakeTimers();
    const view = await render(
      <ThemeProvider scheme="light">
        <Switch label="Self Assessment" value={true} busy onValueChange={jest.fn()} />
      </ThemeProvider>,
    );
    expect(busySpinner()).toBeNull();

    // Fast save finishes before pendingDelay (200 ms): never shows a spinner.
    await act(async () => jest.advanceTimersByTime(durations.pendingDelay - 1));
    expect(busySpinner()).toBeNull();
    await view.rerender(
      <ThemeProvider scheme="light">
        <Switch label="Self Assessment" value={true} busy={false} onValueChange={jest.fn()} />
      </ThemeProvider>,
    );
    await act(async () => jest.advanceTimersByTime(durations.pendingMinimum));
    expect(busySpinner()).toBeNull();

    // Slow save: spinner appears at 200 ms, hidden from screen readers (the row already says busy).
    await view.rerender(
      <ThemeProvider scheme="light">
        <Switch label="Self Assessment" value={true} busy onValueChange={jest.fn()} />
      </ThemeProvider>,
    );
    await act(async () => jest.advanceTimersByTime(durations.pendingDelay));
    const spinner = busySpinner();
    expect(spinner).not.toBeNull();
    expect(spinner?.props.accessibilityElementsHidden).toBe(true);
    expect(spinner?.props.importantForAccessibility).toBe("no-hide-descendants");

    // Save ends 50 ms after the spinner appeared: it stays for the remaining 350 ms.
    await act(async () => jest.advanceTimersByTime(50));
    await view.rerender(
      <ThemeProvider scheme="light">
        <Switch label="Self Assessment" value={true} busy={false} onValueChange={jest.fn()} />
      </ThemeProvider>,
    );
    await act(async () => jest.advanceTimersByTime(durations.pendingMinimum - 51));
    expect(busySpinner()).not.toBeNull();
    await act(async () => jest.advanceTimersByTime(1));
    expect(busySpinner()).toBeNull();
  });

  it("when both disabled and busy, disabled styles apply, no busy spinner appears, and presses are ignored", async () => {
    jest.useFakeTimers();
    const onValueChange = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <Switch label="Self Assessment" value={false} disabled busy onValueChange={onValueChange} />
      </ThemeProvider>,
    );
    await act(async () => jest.advanceTimersByTime(durations.pendingDelay + 100));
    expect(busySpinner()).toBeNull();
    expect(StyleSheet.flatten(screen.getByText("Self Assessment").props.style).color).toBe(
      light.colors["text.muted"],
    );
    const control = screen.getByRole("switch");
    expect(control.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    jest.useRealTimers();
    await userEvent.setup().press(control);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it.each(["ios", "android"] as const)(
    "%s: showing and hiding the busy spinner does not change row or control layout width",
    async (os) => {
      jest.replaceProperty(Platform, "OS", os);
      jest.useFakeTimers();
      const label = "Count property you own, less the mortgage on it";
      const view = await render(
        <ThemeProvider scheme="light">
          <Switch label={label} value={true} busy={false} onValueChange={jest.fn()} />
        </ThemeProvider>,
      );

      const idleLayout = layoutSnapshot(view.toJSON());
      expect(idleLayout.controlChildren).toHaveLength(2);
      for (const child of idleLayout.controlChildren) {
        expect(typeof child.width).toBe("number");
        expect(child.width as number).toBeGreaterThan(0);
        expect(typeof child.height).toBe("number");
        expect(child.height as number).toBeGreaterThan(0);
      }

      await view.rerender(
        <ThemeProvider scheme="light">
          <Switch label={label} value={true} busy onValueChange={jest.fn()} />
        </ThemeProvider>,
      );
      expect(busySpinner()).toBeNull();
      expect(layoutSnapshot(view.toJSON() as HostNode | Array<HostNode> | null)).toEqual(
        idleLayout,
      );

      await act(async () => jest.advanceTimersByTime(durations.pendingDelay));
      expect(busySpinner()).not.toBeNull();
      expect(layoutSnapshot(view.toJSON() as HostNode | Array<HostNode> | null)).toEqual(
        idleLayout,
      );

      await view.rerender(
        <ThemeProvider scheme="light">
          <Switch label={label} value={true} busy={false} onValueChange={jest.fn()} />
        </ThemeProvider>,
      );
      await act(async () => jest.advanceTimersByTime(durations.pendingMinimum));
      expect(busySpinner()).toBeNull();
      expect(layoutSnapshot(view.toJSON() as HostNode | Array<HostNode> | null)).toEqual(
        idleLayout,
      );
    },
  );

  it.each([
    ["light", "ios", light],
    ["light", "android", light],
    ["dark", "ios", dark],
    ["dark", "android", dark],
  ] as const)(
    "%s %s: disabled-on uses status.neutral.border with surface.card thumb and is quieter than enabled-off",
    async (scheme, os, set) => {
      jest.replaceProperty(Platform, "OS", os);
      const renderState = async (
        view: Awaited<ReturnType<typeof render>> | null,
        value: boolean,
        disabled: boolean,
      ) => {
        const node = (
          <ThemeProvider scheme={scheme}>
            <Switch label="Count" value={value} disabled={disabled} onValueChange={jest.fn()} />
          </ThemeProvider>
        );
        const rendered = view ? (await view.rerender(node), view) : await render(node);
        return {
          view: rendered,
          track: viewStyle(track().props.style),
          thumb: viewStyle(thumb().props.style),
        };
      };

      const enabledOn = await renderState(null, true, false);
      const enabledOff = await renderState(enabledOn.view, false, false);
      const disabledOn = await renderState(enabledOn.view, true, true);
      const disabledOff = await renderState(enabledOn.view, false, true);

      expect(enabledOn.track.backgroundColor).toBe(set.colors["primary.solid"]);
      expect(enabledOn.thumb.backgroundColor).toBe(set.colors["surface.card"]);
      expect(enabledOn.thumb.borderColor).toBe(set.colors["border.strong"]);

      expect(enabledOff.track.backgroundColor).toBe(set.colors["surface.sunken"]);
      expect(enabledOff.track.borderColor).toBe(set.colors["border.input"]);
      expect(enabledOff.thumb.backgroundColor).toBe(set.colors["text.secondary"]);

      expect(disabledOn.track.backgroundColor).toBe(set.colors["status.neutral.border"]);
      expect(disabledOn.thumb.backgroundColor).toBe(set.colors["surface.card"]);
      expect(disabledOn.thumb.borderColor).toBe(set.colors["border.strong"]);
      expect(disabledOn.thumb.borderWidth).toBe(1.5);

      expect(disabledOff.track.backgroundColor).toBe(set.colors["surface.sunken"]);
      expect(disabledOff.track.borderColor).toBe(set.colors["border.strong"]);
      expect(disabledOff.thumb.backgroundColor).toBe(set.colors["border.strong"]);

      for (const surface of [set.colors["surface.canvas"], set.colors["surface.card"]] as const) {
        const disabledOnContrast = contrast(
          String(disabledOn.track.backgroundColor),
          surface,
          surface,
        );
        // Enabled off is hollow, so its edge is what reads against the page.
        const enabledOffContrast = contrast(String(enabledOff.track.borderColor), surface, surface);
        const enabledOnContrast = contrast(
          String(enabledOn.track.backgroundColor),
          surface,
          surface,
        );
        const disabledOffFillContrast = contrast(
          String(disabledOff.track.backgroundColor),
          surface,
          surface,
        );
        expect(disabledOnContrast).toBeLessThan(enabledOffContrast);
        expect(enabledOffContrast).toBeLessThan(enabledOnContrast);
        expect(disabledOffFillContrast).toBeLessThan(enabledOffContrast);
      }
    },
  );

  it.each([
    ["light", "ios", light],
    ["light", "android", light],
    ["dark", "ios", dark],
    ["dark", "android", dark],
  ] as const)(
    "%s %s: disabled-on thumb has a visible edge distinct from its track and fill",
    async (scheme, os, set) => {
      jest.replaceProperty(Platform, "OS", os);
      await render(
        <ThemeProvider scheme={scheme}>
          <Switch label="Count" value={true} disabled onValueChange={jest.fn()} />
        </ThemeProvider>,
      );

      const onTrack = viewStyle(track().props.style);
      const onThumb = viewStyle(thumb().props.style);

      expect(typeof onThumb.borderWidth).toBe("number");
      expect(onThumb.borderWidth).toBeGreaterThanOrEqual(1);
      expect(onThumb.borderColor).toBe(set.colors["border.strong"]);
      expect(onThumb.borderColor).not.toBe(onTrack.backgroundColor);
      expect(onThumb.borderColor).not.toBe(onThumb.backgroundColor);

      for (const surface of [set.colors["surface.canvas"], set.colors["surface.card"]] as const) {
        expect(
          edgeContrast(onThumb, 1, String(onThumb.backgroundColor), surface, 1),
        ).toBeGreaterThanOrEqual(3);
      }
    },
  );

  it("steps its label smaller rather than break inside a word", async () => {
    await render(
      <ThemeProvider scheme="light" textScale={3}>
        <Switch label="Group expenses" value={false} onValueChange={jest.fn()} />
      </ThemeProvider>,
    );
    // body.md 16 at 300%, down to its size at 200% and no further: 2 / 3.
    await expectWholeWords(() => screen.getByText("Group expenses"), 2 / 3);
  });
});
