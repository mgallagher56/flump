import { durations, light, radii } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo, Animated, BackHandler, processColor } from "react-native";
import { onPlatform } from "../../testing/platformOs";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { QuickActionsButton } from "./QuickActionsButton";
import type { QuickActionsButtonProps } from "./QuickActionsButton";
import { quickActionsButtonStates } from "./QuickActionsButton.states";
import { QUICK_ACTIONS_BUTTON_SIZE } from "./QuickActionsButton.styles";

function renderButton(over: Partial<QuickActionsButtonProps> = {}) {
  const addAccount = jest.fn();
  const props = {
    ...quickActionsButtonStates.closed,
    pageActions: [{ id: "add-account", label: "Add account", onPress: addAccount }],
    onQuickAction: jest.fn(),
    onChoose: jest.fn(),
    onOpenChange: jest.fn(),
    ...over,
  };
  const ui = (
    <ThemeProvider scheme="light">
      <QuickActionsButton {...props} />
    </ThemeProvider>
  );
  return { props, addAccount, ui };
}

const plus = () => screen.getByRole("button", { name: "Quick actions" });

/**
 * Where a screen reader's focus was sent: the test renderer has no node handles, so the focus
 * event goes to the view itself. Gives each target's role.
 */
function focusSentTo(): Array<unknown> {
  return jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mock.calls.map(([target]) => {
    const view: unknown = target;
    const props =
      typeof view === "object" && view !== null && "props" in view ? view.props : undefined;
    return typeof props === "object" && props !== null && "accessibilityRole" in props
      ? props.accessibilityRole
      : undefined;
  });
}

const layer = () => screen.getByTestId("quick-actions-plus-layer", { includeHiddenElements: true });

describe("QuickActionsButton", () => {
  afterEach(() => jest.restoreAllMocks());

  it("is a 56 point button named Quick actions, closed, placed at the given height", async () => {
    await render(renderButton({ bottom: 90 }).ui);
    expect(plus().props.accessibilityState).toMatchObject({ expanded: false });
    expect(plus()).toHaveStyle({ width: 56, height: 56, bottom: 90 });
    expect(screen.queryByTestId("quick-actions-menu")).toBeNull();
  });

  it("fades out of the way while the page scrolls down, but not with its menu open", async () => {
    const { rerender } = await render(renderButton({ away: true }).ui);
    expect(layer().props.pointerEvents).toBe("none");
    await rerender(renderButton({ away: false }).ui);
    expect(layer().props.pointerEvents).toBe("box-none");
    // Nor while it holds focus.
    await fireEvent(plus(), "focus");
    await rerender(renderButton({ away: true }).ui);
    expect(layer().props.pointerEvents).toBe("box-none");
    await fireEvent(plus(), "blur");
    expect(layer().props.pointerEvents).toBe("none");
    await rerender(renderButton({ away: false }).ui);
    await userEvent.press(plus());
    await rerender(renderButton({ away: true }).ui);
    expect(layer().props.pointerEvents).toBe("box-none");
  });

  it.each([
    ["over fast", false, durations.fast],
    ["at once with reduced motion", true, 0],
  ])("fades right out and back %s", async (_name, reduced, duration) => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(reduced);
    const timing = jest.spyOn(Animated, "timing");
    const { rerender } = await render(renderButton({ away: false }).ui);
    await act(async () => {});
    await rerender(renderButton({ away: true }).ui);
    expect(timing.mock.lastCall?.[1]).toMatchObject({ toValue: 0, duration });
    await rerender(renderButton({ away: false }).ui);
    expect(timing.mock.lastCall?.[1]).toMatchObject({ toValue: 1, duration });
  });

  it("stays put while a screen reader is on", async () => {
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
    await render(renderButton({ away: true }).ui);
    await act(async () => {});
    expect(layer().props.pointerEvents).toBe("box-none");
  });

  it("ripples over its face, clipped to the circle, on Android (phone look, PR 1214)", async () => {
    // A borderless ripple has no mask, and Android then projects the plus's whole background layer,
    // its primary fill with it, onto a parent: the plus showed with no fill. A bounded one in the
    // background has a square mask that nothing clips: it lit the corners around the circle.
    await onPlatform("android", async () => {
      await render(renderButton().ui);
      expect(plus().props.nativeForegroundAndroid).toEqual({
        type: "RippleAndroid",
        color: processColor(light.colors["primary.foreground"]),
        borderless: false,
        rippleRadius: undefined,
        alpha: 0.24,
      });
      expect(plus().props.nativeBackgroundAndroid).toBeUndefined();
      expect(plus()).toHaveStyle({ overflow: "hidden", borderRadius: radii.full });
    });
  });

  it("does not clip on iOS, where there is no ripple and a clip would cut off the shadow", async () => {
    await onPlatform("ios", async () => {
      await render(renderButton().ui);
      expect(plus()).not.toHaveStyle({ overflow: "hidden" });
    });
  });

  it("opens the menu, says it is expanded and moves a screen reader's focus to its title", async () => {
    jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
    const { props, ui } = renderButton();
    await render(ui);
    await userEvent.setup().press(plus());
    expect(screen.getByTestId("quick-actions-menu")).toBeOnTheScreen();
    expect(plus().props.accessibilityState).toMatchObject({ expanded: true });
    expect(props.onOpenChange).toHaveBeenLastCalledWith(true);
    expect(focusSentTo()).toEqual(["header"]);
  });

  it.each([
    ["Close", () => screen.getByTestId("quick-actions-close")],
    ["the plus again", plus],
    ["the scrim", () => screen.getByTestId("quick-actions-scrim")],
  ])("closes with %s and gives focus back to the plus", async (_how, target) => {
    const { props, ui } = renderButton({ initiallyOpen: true });
    await render(ui);
    jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
    await fireEvent.press(target());
    expect(screen.queryByTestId("quick-actions-menu")).toBeNull();
    expect(plus().props.accessibilityState).toMatchObject({ expanded: false });
    expect(props.onOpenChange).toHaveBeenLastCalledWith(false);
    expect(focusSentTo()).toEqual(["button"]);
  });

  it("Android: leaves the state unsaid, as the focus moves to the title and back", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    announce.mockClear();
    await onPlatform("android", async () => {
      await render(renderButton().ui);
      await fireEvent.press(plus());
      expect(plus().props.accessibilityState).toMatchObject({ expanded: true });
      await fireEvent.press(plus());
      expect(plus().props.accessibilityState).toMatchObject({ expanded: false });
    });
    expect(announce).not.toHaveBeenCalled();
  });

  it("closes with the iOS escape gesture", async () => {
    await render(renderButton({ initiallyOpen: true }).ui);
    await fireEvent(screen.getByTestId("quick-actions-menu-area"), "accessibilityEscape");
    expect(screen.queryByTestId("quick-actions-menu")).toBeNull();
  });

  it("closes with Android's back button while open, and leaves back alone while closed", async () => {
    const listeners: Array<Parameters<typeof BackHandler.addEventListener>[1]> = [];
    jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, listener) => {
      listeners.push(listener);
      return {
        remove: () => {
          listeners.splice(listeners.indexOf(listener), 1);
        },
      };
    });
    await render(renderButton().ui);
    expect(listeners).toHaveLength(0);
    await userEvent.setup().press(plus());
    expect(listeners).toHaveLength(1);
    let handled: boolean | null | undefined;
    await act(async () => {
      handled = listeners[0]?.({ type: "hardwareBackPress", timeStamp: 0 });
    });
    expect(handled).toBe(true);
    expect(screen.queryByTestId("quick-actions-menu")).toBeNull();
    expect(listeners).toHaveLength(0);
  });

  it("closes, then runs the page action, quick action or Choose quick actions chosen, keeping focus off the plus", async () => {
    const { props, addAccount, ui } = renderButton({ initiallyOpen: true });
    await render(ui);
    jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
    const user = userEvent.setup();
    await user.press(screen.getByTestId("quick-actions-page-add-account"));
    expect(addAccount).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("quick-actions-menu")).toBeNull();
    expect(focusSentTo()).toEqual([]);
    await user.press(plus());
    await user.press(screen.getByTestId("quick-actions-item-checkIn"));
    expect(props.onQuickAction).toHaveBeenCalledWith("checkIn");
    await user.press(plus());
    await user.press(screen.getByTestId("quick-actions-choose"));
    expect(props.onChoose).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("quick-actions-menu")).toBeNull();
  });

  it("keeps the menu above the plus: its bottom space is the plus's height, place and a gap", async () => {
    await render(renderButton({ initiallyOpen: true, bottom: 100 }).ui);
    // 100 above the bottom, 56 of plus, then the 12 point gap (spacing 3).
    const area = screen.getByTestId("quick-actions-menu-area").parent;
    expect(area).toHaveStyle({ paddingBottom: 100 + 56 + 12 });
    // The room a page keeps below its content: 56 of plus and the 16 point gap (spacing 4).
    expect(QUICK_ACTIONS_BUTTON_SIZE).toBe(56);
  });
});
