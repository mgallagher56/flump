import { sizes } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo, View } from "react-native";
import { onPlatform } from "../../testing/platformOs";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { hasTextChild, Pressable } from "./Pressable";
import type { PressableProps } from "./Pressable";
import { pressableStates } from "./Pressable.states";

const inTheme = (ui: React.ReactElement) => <ThemeProvider scheme="light">{ui}</ThemeProvider>;
const boxOf = (testID: string) => viewStyle(screen.getByTestId(testID).props.style);

const goButton = (props: Partial<PressableProps>) =>
  inTheme(
    <Pressable testID="p" onPress={() => {}} {...props}>
      <Text>Go</Text>
    </Pressable>,
  );

/** Renders in one state, presses unless told not to, renders in the next: what was read out. */
const heard = async (
  before: Partial<PressableProps>,
  after: Partial<PressableProps>,
  press = true,
) => {
  const announce = jest
    .spyOn(AccessibilityInfo, "announceForAccessibility")
    .mockImplementation(() => {});
  announce.mockClear();
  const view = await render(goButton(before));
  if (press) {
    await userEvent.setup().press(screen.getByTestId("p"));
  }
  await view.rerender(goButton(after));
  await view.unmount();
  return announce.mock.calls.map(([words]) => words);
};
const expanded = (open: boolean) => ({ accessibilityState: { expanded: open } });
const on = (checked: boolean, role: PressableProps["accessibilityRole"] = "switch") => ({
  accessibilityRole: role,
  accessibilityState: { checked },
});

/** A switch in this state beside a Reset. */
const switchAndReset = (checked: boolean) => (
  <View>
    {goButton({ accessibilityRole: "switch", accessibilityState: { checked } })}
    {goButton({ testID: "reset" })}
  </View>
);

describe("Pressable", () => {
  beforeEach(() => jest.spyOn(console, "error").mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it("is at least 48 by 48 with no style", async () => {
    await render(
      inTheme(
        <Pressable testID="p">
          <Text>Go</Text>
        </Pressable>,
      ),
    );
    // sizes["control.lg"] is 48.
    expect(sizes["control.lg"]).toBe(48);
    expect(boxOf("p")).toMatchObject({ minHeight: 48, minWidth: 48 });
  });

  it("a smaller minimum is raised to 48, a larger one is kept", async () => {
    await render(
      inTheme(
        <>
          <Pressable testID="small" style={{ minHeight: 20, minWidth: 47 }}>
            <Text>A</Text>
          </Pressable>
          <Pressable testID="big" style={() => ({ minHeight: 60, minWidth: 49 })}>
            <Text>B</Text>
          </Pressable>
        </>,
      ),
    );
    expect(boxOf("small")).toMatchObject({ minHeight: 48, minWidth: 48 });
    expect(boxOf("big")).toMatchObject({ minHeight: 60, minWidth: 49 });
  });

  it("a fixed height under 48 throws in development; 48 is allowed", async () => {
    await expect(
      render(
        inTheme(
          <Pressable style={{ height: 47 }}>
            <Text>Go</Text>
          </Pressable>,
        ),
      ),
    ).rejects.toThrow("Pressable height 47 is under the 48 point target.");
    await render(
      inTheme(
        <Pressable testID="ok" style={{ height: 48, width: 48 }}>
          <Text>Go</Text>
        </Pressable>,
      ),
    );
    expect(boxOf("ok").height).toBe(48);
  });

  it("with no text and no label it throws in development", async () => {
    await expect(render(inTheme(<Pressable>{<View />}</Pressable>))).rejects.toThrow(
      "Pressable needs an accessibilityLabel",
    );
  });

  it("with a label and no text it renders, named by the label", async () => {
    await render(
      inTheme(
        <Pressable accessibilityLabel="Open menu">
          <View />
        </Pressable>,
      ),
    );
    expect(screen.getByRole("button", { name: "Open menu" })).toBeOnTheScreen();
  });

  it("omits accessibilityRole when accessible is false so a touch wrapper adds no role over its child, and needs no name as no screen reader reaches it", async () => {
    await render(
      inTheme(
        <Pressable testID="wrapper" accessible={false} onPress={jest.fn()}>
          <View />
        </Pressable>,
      ),
    );
    const wrapper = screen.getByTestId("wrapper");
    expect(wrapper.props.accessible).toBe(false);
    expect(wrapper.props.accessibilityRole).toBeUndefined();
  });

  it("an aria-label names it as well as accessibilityLabel does", async () => {
    await render(
      inTheme(
        <Pressable aria-label="Close">
          <View />
        </Pressable>,
      ),
    );
    expect(screen.getByRole("button", { name: "Close" })).toBeOnTheScreen();
  });

  it("busy gives no press feedback or press events", async () => {
    const onPressIn = jest.fn();
    await render(
      inTheme(
        <Pressable
          busy
          onPressIn={onPressIn}
          style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
        >
          <Text>Busy</Text>
        </Pressable>,
      ),
    );
    await userEvent.setup().press(screen.getByText("Busy"));
    expect(onPressIn).not.toHaveBeenCalled();
  });

  it("takes its role from the prop, defaulting to button", async () => {
    await render(
      inTheme(
        <>
          <Pressable>
            <Text>Default</Text>
          </Pressable>
          <Pressable accessibilityRole="link">
            <Text>Somewhere</Text>
          </Pressable>
        </>,
      ),
    );
    expect(screen.getByRole("button", { name: "Default" })).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: "Somewhere" })).toBeOnTheScreen();
  });

  it("calls onPress, and ignores presses while busy or disabled", async () => {
    const onPress = jest.fn();
    await render(
      inTheme(
        <>
          <Pressable onPress={onPress}>
            <Text>Ready</Text>
          </Pressable>
          <Pressable onPress={onPress} busy>
            <Text>Busy</Text>
          </Pressable>
          <Pressable onPress={onPress} disabled>
            <Text>Off</Text>
          </Pressable>
        </>,
      ),
    );
    // userEvent goes through the responder system, as a finger does; fireEvent would call the
    // component's own onPress prop directly and skip the native Pressable's guard.
    const user = userEvent.setup();
    await user.press(screen.getByText("Busy"));
    await user.press(screen.getByText("Off"));
    expect(onPress).not.toHaveBeenCalled();
    await user.press(screen.getByText("Ready"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("announces busy and disabled", async () => {
    await render(
      inTheme(
        <>
          <Pressable busy>
            <Text>Busy</Text>
          </Pressable>
          <Pressable disabled>
            <Text>Off</Text>
          </Pressable>
        </>,
      ),
    );
    expect(screen.getByRole("button", { name: "Busy" })).toBeBusy();
    expect(screen.getByRole("button", { name: "Off" })).toBeDisabled();
  });

  it("preserves accessibilityState.busy when disabled is not set", async () => {
    await render(
      inTheme(
        <Pressable accessibilityState={{ busy: true }}>
          <Text>Saving</Text>
        </Pressable>,
      ),
    );
    expect(screen.getByRole("button", { name: "Saving" }).props.accessibilityState).toMatchObject({
      busy: true,
      disabled: false,
    });
  });

  describe("reading out the state a press changed", () => {
    it("Android: says opened, closed, on, off, ticked and selected", async () => {
      await onPlatform("android", async () => {
        expect(await heard(expanded(false), expanded(true))).toEqual(["Expanded"]);
        expect(await heard(expanded(true), expanded(false))).toEqual(["Collapsed"]);
        expect(await heard(on(false), on(true))).toEqual(["On"]);
        expect(await heard(on(true), on(false))).toEqual(["Off"]);
        expect(await heard(on(false, "togglebutton"), on(true, "togglebutton"))).toEqual(["On"]);
        expect(await heard(on(false, "checkbox"), on(true, "checkbox"))).toEqual(["Ticked"]);
        expect(await heard(on(true, "checkbox"), on(false, "checkbox"))).toEqual(["Not ticked"]);
        expect(await heard(on(false, "radio"), on(true, "radio"))).toEqual(["Selected"]);
      });
    });

    it("Android: says nothing for a change nobody pressed, no change, or a quiet control", async () => {
      await onPlatform("android", async () => {
        expect(await heard(expanded(false), expanded(true), false)).toEqual([]);
        expect(await heard(expanded(true), expanded(true))).toEqual([]);
        expect(await heard(expanded(false), { ...expanded(true), quietState: true })).toEqual([]);
        // Another choice turned this one off, and says so itself.
        expect(await heard(on(true, "radio"), on(false, "radio"))).toEqual([]);
      });
    });

    it("Android: says a switch put back by a failed save, but not a change long after the press", async () => {
      const announce = jest
        .spyOn(AccessibilityInfo, "announceForAccessibility")
        .mockImplementation(() => {});
      announce.mockClear();
      await onPlatform("android", async () => {
        const view = await render(goButton(on(false)));
        await userEvent.setup().press(screen.getByTestId("p"));
        await view.rerender(goButton(on(true)));
        await view.rerender(goButton(on(false)));
        expect(announce.mock.calls).toEqual([["On"], ["Off"]]);
        const later = Date.now() + 60_000;
        const now = jest.spyOn(Date, "now").mockReturnValue(later);
        await view.rerender(goButton(on(true)));
        now.mockRestore();
        expect(announce).toHaveBeenCalledTimes(2);
      });
    });

    it("Android: says nothing for a control another press changed (Reset)", async () => {
      const announce = jest
        .spyOn(AccessibilityInfo, "announceForAccessibility")
        .mockImplementation(() => {});
      await onPlatform("android", async () => {
        const view = await render(switchAndReset(false));
        await userEvent.setup().press(screen.getByTestId("p"));
        await view.rerender(switchAndReset(true));
        announce.mockClear();
        await userEvent.setup().press(screen.getByTestId("reset"));
        await view.rerender(switchAndReset(false));
      });
      expect(announce).not.toHaveBeenCalled();
    });

    it("iOS: leaves it to VoiceOver", async () => {
      expect(await heard(expanded(false), expanded(true))).toEqual([]);
    });
  });

  describe("hasTextChild", () => {
    it.each([
      ["a string", "Go", true],
      ["whitespace only", "  ", false],
      ["a number", 3, true],
      ["Text with words", <Text key="t">Go</Text>, true],
      ["empty Text", <Text key="t"> </Text>, false],
      [
        "text nested in a view",
        <View key="v">
          <Text>Go</Text>
        </View>,
        true,
      ],
      ["a bare view", <View key="v" />, false],
      ["nothing", null, false],
    ] as const)("%s gives %p", (_name, children, expected) => {
      expect(hasTextChild(children)).toBe(expected);
    });
  });

  it.each(Object.entries(pressableStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<Pressable {...props} />);
  });
});
