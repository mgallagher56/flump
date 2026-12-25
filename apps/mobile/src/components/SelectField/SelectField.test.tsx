import { dark, durations, light, sizes } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { AccessibilityInfo, Platform, ScrollView, StyleSheet } from "react-native";
import { fingerOn } from "../../testing/drag";
import { transformNow } from "../../testing/motion";
import { onPlatform } from "../../testing/platformOs";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SelectField } from "./SelectField";
import type { SelectFieldProps } from "./SelectField";
import { selectFieldStates } from "./SelectField.states";

type Ownership = "sole" | "joint";

const OPTIONS = [
  { value: "sole", label: "Just me" },
  { value: "joint", label: "Joint" },
] as const;

function renderSelect(
  props: Partial<SelectFieldProps<Ownership>> = {},
  scheme: "light" | "dark" = "light",
) {
  const onChange = jest.fn();
  const ui = (
    <ThemeProvider scheme={scheme}>
      <SelectField<Ownership>
        label="Ownership"
        options={OPTIONS}
        value="sole"
        onChange={onChange}
        testID="owner"
        {...props}
      />
    </ThemeProvider>
  );
  return { onChange, ui };
}

const row = () => screen.getByTestId("owner");
const sheet = () => screen.queryByTestId("owner-sheet");

const pulledDown = () => transformNow("owner-sheet-drag", "translateY");

async function openSheet() {
  await userEvent.setup().press(row());
  expect(sheet()).not.toBeNull();
}

const layout = (id: string, y: number, height: number) =>
  fireEvent(screen.getByTestId(id), "layout", {
    nativeEvent: { layout: { x: 0, y, width: 300, height } },
  });

/** Lays out a sheet 400 high over a list `content` high, its chosen row 40 high at `y`. */
const openedAt = async (y: number, content: number) => {
  const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
  scrollTo.mockClear();
  await render(renderSelect({ value: "joint" }).ui);
  await openSheet();
  await layout("owner-option-joint", y, 40);
  await layout("owner-option-track", 30, content - 30);
  await layout("owner-options", 60, 400);
  await fireEvent(screen.getByTestId("owner-options"), "contentSizeChange", 300, content);
  return scrollTo;
};

describe("SelectField", () => {
  beforeEach(() => {
    jest.useRealTimers();
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  });

  it("is a button read as the label and the chosen option, with a hint that it opens a list", async () => {
    const { ui } = renderSelect({ value: "joint" });
    await render(ui);
    expect(row().props.accessibilityRole).toBe("button");
    expect(row().props.accessibilityLabel).toBe("Ownership, Joint");
    expect(row().props.accessibilityHint).toBe("Opens a list to choose from");
    expect(screen.getByRole("button", { name: "Ownership, Joint" })).toBe(row());
    expect(screen.getByText("Joint")).toBeOnTheScreen();
    expect(screen.getByTestId("select-chevron", { includeHiddenElements: true })).toBeTruthy();
    expect(sheet()).toBeNull();
  });

  it("is at least 48 high", async () => {
    const { ui } = renderSelect();
    await render(ui);
    expect(viewStyle(row().props.style).minHeight).toBe(sizes["control.lg"]);
    expect(sizes["control.lg"]).toBeGreaterThanOrEqual(48);
  });

  it("opens a modal sheet titled with the label, holding the options with the chosen one checked", async () => {
    const { ui } = renderSelect({ value: "joint" });
    await render(ui);
    await openSheet();
    const modal = sheet();
    expect(modal?.props.visible).toBe(true);
    expect(modal?.props.animationType).toBe("slide");
    expect(screen.getByRole("header", { name: "Ownership" })).toBeOnTheScreen();
    const radios = within(screen.getByTestId("owner-option")).getAllByRole("radio");
    expect(
      radios.map((r) => [r.props.accessibilityLabel, r.props.accessibilityState.checked]),
    ).toEqual([
      ["Just me", false],
      ["Joint", true],
    ]);
    expect(screen.getByTestId("owner-option-joint")).toBe(radios[1]);
  });

  describe("opening at the chosen option", () => {
    afterEach(() => jest.restoreAllMocks());

    it("puts it in the middle of a long list, once", async () => {
      const scrollTo = await openedAt(500, 1000);
      expect(scrollTo.mock.calls).toEqual([[{ y: 350, animated: false }]]);
      await layout("owner-options", 60, 380);
      expect(scrollTo).toHaveBeenCalledTimes(1);
    });

    it("goes no further than the end of the list", async () => {
      expect((await openedAt(900, 1000)).mock.calls).toEqual([[{ y: 600, animated: false }]]);
    });

    it("stays at the start where the option already shows there", async () => {
      expect(await openedAt(80, 1000)).not.toHaveBeenCalled();
      expect(await openedAt(200, 300)).not.toHaveBeenCalled();
    });
  });

  it("choosing an option reports it and closes the sheet", async () => {
    const { onChange, ui } = renderSelect();
    await render(ui);
    await openSheet();
    await userEvent.setup().press(screen.getByTestId("owner-option-joint"));
    expect(onChange.mock.calls).toEqual([["joint"]]);
    expect(sheet()).toBeNull();
  });

  it("Cancel closes the sheet and changes nothing", async () => {
    const { onChange, ui } = renderSelect();
    await render(ui);
    await openSheet();
    await userEvent.setup().press(screen.getByTestId("owner-cancel"));
    expect(sheet()).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("closes on the option already chosen, and changes nothing", async () => {
    const { onChange, ui } = renderSelect();
    await render(ui);
    await openSheet();
    await userEvent.setup().press(screen.getByRole("radio", { checked: true }));
    expect(sheet()).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("the Android back button (onRequestClose) closes the sheet and changes nothing", async () => {
    const { onChange, ui } = renderSelect();
    await render(ui);
    await openSheet();
    await fireEvent(sheet() as NonNullable<ReturnType<typeof sheet>>, "requestClose");
    expect(sheet()).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("Android: its top follows a finger pulled down, a long pull closes it, a short one does not", async () => {
    const { onChange, ui } = renderSelect();
    const view = await render(ui);
    // Opened first: Jest's native views have no Android ripple for the press.
    await openSheet();
    // The spring back plays on Jest's clock: on the real one, a stalled machine used up the wait
    // for its last frame while the sheet was still on its way.
    jest.useFakeTimers();
    await onPlatform("android", async () => {
      await view.rerender(renderSelect({ onChange }).ui);
      const short = fingerOn("owner-sheet-top");
      expect(await short.pull(0, 40)).toBe(true);
      expect(pulledDown()).toBe(40);
      await short.letGo();
      expect(sheet()).not.toBeNull();
      await act(async () => jest.advanceTimersByTime(durations.base / 2));
      expect(pulledDown()).toBeGreaterThan(0);
      expect(pulledDown()).toBeLessThan(40);
      await act(async () => jest.advanceTimersByTime(durations.base));
      expect(pulledDown()).toBe(0);
      // Up, or across, is not the sheet's.
      expect(await fingerOn("owner-sheet-top").pull(0, -40)).toBe(false);
      expect(await fingerOn("owner-sheet-top").pull(40, 10)).toBe(false);

      const long = fingerOn("owner-sheet-top");
      await long.pull(0, 120);
      await long.letGo();
      expect(sheet()).toBeNull();
      expect(onChange).not.toHaveBeenCalled();
    });
  });

  it("moves screen reader focus to the title when the sheet shows", async () => {
    // The test renderer has no node handles, so the focus event goes to the title view itself.
    const sendEvent = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
    sendEvent.mockClear();
    const { ui } = renderSelect();
    await render(ui);
    await openSheet();
    expect(sendEvent).not.toHaveBeenCalled();
    await fireEvent(sheet() as NonNullable<ReturnType<typeof sheet>>, "show");
    expect(sendEvent).toHaveBeenCalledTimes(1);
    const [target, event] = sendEvent.mock.calls[0] ?? [];
    expect(event).toBe("focus");
    const { accessibilityRole, accessibilityLabel } = (
      target as unknown as { props: { accessibilityRole?: string; accessibilityLabel?: string } }
    ).props;
    expect([accessibilityRole, accessibilityLabel]).toEqual(["header", "Ownership"]);
  });

  it("the sheet is modal for screen readers", async () => {
    const { ui } = renderSelect();
    await render(ui);
    await openSheet();
    expect(screen.getByTestId("owner-sheet-body").props.accessibilityViewIsModal).toBe(true);
  });

  it("appears without sliding when the phone asks for less motion", async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const { ui } = renderSelect();
    await render(ui);
    await act(async () => {});
    await openSheet();
    expect(sheet()?.props.animationType).toBe("none");
  });

  it.each([
    ["ios", { presentationStyle: "pageSheet", transparent: undefined }],
    ["android", { presentationStyle: undefined, transparent: true }],
  ] as const)("%s: presents the sheet the platform's way", async (os, expected) => {
    const platformOs = jest.replaceProperty(Platform, "OS", os);
    try {
      const { ui } = renderSelect();
      await render(ui);
      // A press through userEvent draws Android's ripple, which the test renderer cannot.
      await fireEvent.press(row());
      expect({
        presentationStyle: sheet()?.props.presentationStyle,
        transparent: sheet()?.props.transparent,
      }).toEqual(expected);
    } finally {
      platformOs.restore();
    }
  });

  it("does not open when not editable", async () => {
    const { ui } = renderSelect({ editable: false });
    await render(ui);
    expect(row().props.accessibilityState).toMatchObject({ disabled: true });
    await userEvent.setup().press(row());
    expect(sheet()).toBeNull();
  });

  it("busy is announced busy and disabled, does not open, and dims the row as not editable does", async () => {
    await render(
      <ThemeProvider scheme="light">
        <SelectField {...selectFieldStates.busy} testID="owner" />
      </ThemeProvider>,
    );
    expect(row().props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    expect(viewStyle(row().props.style).backgroundColor).toBe(light.colors["surface.sunken"]);
    await fireEvent.press(row());
    expect(sheet()).toBeNull();
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)(
    "%s: the row uses the input border and the tinted surface",
    async (scheme, tokens) => {
      const { ui } = renderSelect({}, scheme);
      await render(ui);
      const style = viewStyle(row().props.style);
      expect([style.borderColor, style.backgroundColor]).toEqual([
        tokens.colors["border.input"],
        tokens.colors["surface.subtle"],
      ]);
    },
  );

  it("persists taps in its option list scroll view while a keyboard is open", async () => {
    const { ui } = renderSelect();
    await render(ui);
    await fireEvent.press(row());
    expect(sheet()).not.toBeNull();
    type Node = { type?: unknown; props: Record<string, unknown>; children?: Array<unknown> };
    const findScroller = (n: Node): Node | null =>
      n.type === "RCTScrollView"
        ? n
        : ((n.children ?? []) as Array<Node>).reduce<Node | null>(
            (hit, c) => hit ?? (typeof c === "object" && c ? findScroller(c) : null),
            null,
          );
    const scroller = findScroller(screen.getByTestId("owner-sheet-body") as unknown as Node);
    expect(scroller?.props.keyboardShouldPersistTaps).toBe("handled");
  });

  it.each(Object.entries(selectFieldStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<SelectField {...props} />);
  });
});

// inputInset, copied from native.generated.ts (W1 elevation.ts, app redesign 2.8).
const INPUT_INSET = {
  light: "inset 0 1px 2px 0 rgba(15, 42, 42, 0.08), inset 0 -1px 0 0 rgba(255, 255, 255, 0.48)",
  dark: "inset 0 1px 2px 0 rgba(0, 0, 0, 0.08), inset 0 -1px 0 0 rgba(255, 255, 255, 0.06)",
} as const;

describe("SelectField depth", () => {
  it.each(["light", "dark"] as const)(
    "%s: the row is pressed in with the inputInset shadow",
    async (scheme) => {
      await render(renderSelect({}, scheme).ui);
      expect(StyleSheet.flatten(row().props.style).boxShadow).toBe(INPUT_INSET[scheme]);
    },
  );
});
