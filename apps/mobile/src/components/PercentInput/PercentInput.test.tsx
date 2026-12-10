import { dark, light, sizes, textStyles } from "@flump/tokens/native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Keyboard, Platform, TextInput } from "react-native";
import { onPlatform } from "../../testing/platformOs";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PercentInput, parsePercentInput } from "./PercentInput";
import type { PercentInputProps } from "./PercentInput";
import { percentInputStates } from "./PercentInput.states";

const LABEL = "Interest rate";

function renderInput(props: Partial<PercentInputProps> = {}, scheme: "light" | "dark" = "light") {
  const onValueChange = jest.fn();
  const ui = (extra: Partial<PercentInputProps> = {}) => (
    <ThemeProvider scheme={scheme}>
      <PercentInput
        value={null}
        onValueChange={onValueChange}
        accessibilityLabel={LABEL}
        testID="input"
        {...props}
        {...extra}
      />
    </ThemeProvider>
  );
  return { onValueChange, ui };
}

const input = () => screen.getByTestId("input");
const boxOf = () => viewStyle(input().parent?.props.style);

describe("parsePercentInput", () => {
  it.each([
    ["4.5", 2, 4.5],
    ["4.75%", 2, 4.75],
    [" 4.75 % ", 2, 4.75],
    ["1 00", 2, 100],
    ["0", 2, 0],
    ["12.", 2, 12],
    [".5", 2, 0.5],
    ["150", 2, 150],
    ["4.125", 3, 4.125],
    ["50", 0, 50],
    ["50%", 0, 50],
  ])("reads %p with %p decimals as %p", (text, decimals, expected) => {
    expect(parsePercentInput(text, decimals)).toBe(expected);
  });

  it.each([
    ["", 2],
    ["  ", 2],
    ["%", 2],
    ["4.755", 2],
    ["-5", 2],
    ["abc", 2],
    ["4,5", 2],
    ["1.2.3", 2],
    ["%5", 2],
    ["50.5", 0],
    ["50.", 0],
    ["4.1234", 3],
  ])("reads %p with %p decimals as null", (text, decimals) => {
    expect(parsePercentInput(text, decimals)).toBeNull();
  });

  it("allows two decimals when no count is given", () => {
    expect(parsePercentInput("4.75")).toBe(4.75);
    expect(parsePercentInput("4.755")).toBeNull();
  });

  it("allows a leading minus only when allowNegative is set", () => {
    expect(parsePercentInput("-2", 2, true)).toBe(-2);
    expect(parsePercentInput("−2.5%", 2, true)).toBe(-2.5);
    expect(parsePercentInput("-0", 2, true)).toBe(0);
    expect(parsePercentInput("-2", 2, false)).toBeNull();
    expect(parsePercentInput("-", 2, true)).toBeNull();
  });
});

describe("PercentInput", () => {
  it("is a decimal keypad field with the label as its name and no placeholder", async () => {
    const { ui } = renderInput({ accessibilityHint: "The rate on your latest statement" });
    await render(ui());
    expect(screen.getByLabelText(LABEL)).toBe(input());
    expect(input().props.keyboardType).toBe("decimal-pad");
    expect(input().props.accessibilityHint).toBe("The rate on your latest statement");
    expect(input().props.placeholder).toBeUndefined();
  });

  it("uses the number pad for whole numbers", async () => {
    const { ui } = renderInput({ decimals: 0 });
    await render(ui());
    expect(input().props.keyboardType).toBe("number-pad");
  });

  it("takes negative percentages when allowNegative is set", async () => {
    const { onValueChange, ui } = renderInput({ allowNegative: true });
    await render(ui());
    expect(input().props.keyboardType).toBe("numbers-and-punctuation");
    await fireEvent.changeText(input(), "-2.5");
    expect(onValueChange).toHaveBeenLastCalledWith(-2.5, "-2.5");
  });

  it("a tap on the % types in the field, but not when it cannot be edited (S22 device check)", async () => {
    const focus = jest.spyOn(TextInput.prototype, "focus");
    const { ui } = renderInput();
    const view = await render(ui());
    await fireEvent(screen.getByText("%", { includeHiddenElements: true }), "responderRelease");
    expect(focus).toHaveBeenCalledTimes(1);
    await view.rerender(ui({ editable: false }));
    await fireEvent(screen.getByText("%", { includeHiddenElements: true }), "responderRelease");
    expect(focus).toHaveBeenCalledTimes(1);
    focus.mockRestore();
  });

  it("a tap on the unit after Back closed the keyboard reopens it, and that blur holds nothing (S22 device re-check)", async () => {
    const focus = jest.spyOn(TextInput.prototype, "focus").mockImplementation(() => {});
    const blur = jest.spyOn(TextInput.prototype, "blur").mockImplementation(() => {});
    const isFocused = jest.spyOn(TextInput.prototype, "isFocused").mockReturnValue(true);
    const keyboardOpen = jest.spyOn(Keyboard, "isVisible").mockReturnValue(false);
    const holdOnBlur = jest.fn((value: number) => Math.max(5, value));
    const { ui, onValueChange } = renderInput({ suffix: "years", holdOnBlur });
    await render(ui());
    await fireEvent(input(), "focus");
    await fireEvent.changeText(input(), "3");
    await fireEvent(screen.getByText("years", { includeHiddenElements: true }), "responderRelease");
    expect(blur).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(blur.mock.invocationCallOrder[0]).toBeLessThan(focus.mock.invocationCallOrder[0] ?? 0);
    // The blur that comes back is the tap's own: "3" on its way to "30" is not held at 5.
    await fireEvent(input(), "blur");
    await fireEvent(input(), "focus");
    expect(holdOnBlur).not.toHaveBeenCalled();
    expect(input().props.value).toBe("3");
    expect(onValueChange).toHaveBeenLastCalledWith(3, "3");
    // A real blur afterwards still holds it.
    await fireEvent(input(), "blur");
    expect(holdOnBlur).toHaveBeenCalledWith(3);
    // With the keyboard still open, a tap only focuses: no blur.
    keyboardOpen.mockReturnValue(true);
    await fireEvent(screen.getByText("years", { includeHiddenElements: true }), "responderRelease");
    expect(blur).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledTimes(2);
    for (const spy of [focus, blur, isFocused, keyboardOpen]) {
      spy.mockRestore();
    }
  });

  it("shows a % suffix that screen readers skip", async () => {
    const { ui } = renderInput();
    await render(ui());
    expect(screen.queryByText("%")).toBeNull();
    const suffix = screen.getByText("%", { includeHiddenElements: true });
    expect(suffix.props.accessibilityElementsHidden).toBe(true);
  });

  it("shows a value from outside to the places it takes, so the words can be read (S22)", async () => {
    // 235 months is 19.58333... years; with two places the field shows 19.58, with none 20.
    const { ui } = renderInput({ value: 235 / 12 });
    await render(ui());
    expect(input()).toHaveDisplayValue("19.58");
    await render(ui({ decimals: 0 }));
    expect(input()).toHaveDisplayValue("20");
  });

  it("shows another unit, or none, in place of the % (S22)", async () => {
    const { ui } = renderInput(percentInputStates.years);
    await render(ui());
    expect(screen.queryByText("%", { includeHiddenElements: true })).toBeNull();
    expect(screen.getByText("years", { includeHiddenElements: true }).props).toMatchObject({
      accessibilityElementsHidden: true,
    });
    await render(ui({ suffix: null }));
    expect(screen.queryByText("years", { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByText("%", { includeHiddenElements: true })).toBeNull();
  });

  it("reports each change as a parsed percentage, unclamped", async () => {
    const { onValueChange, ui } = renderInput();
    await render(ui());
    await fireEvent.changeText(input(), "4.75%");
    expect(onValueChange).toHaveBeenLastCalledWith(4.75, "4.75%");
    await fireEvent.changeText(input(), "120");
    expect(onValueChange).toHaveBeenLastCalledWith(120, "120");
  });

  it("refuses a decimal when whole numbers are asked for", async () => {
    const { onValueChange, ui } = renderInput({ decimals: 0 });
    await render(ui());
    await fireEvent.changeText(input(), "50");
    expect(onValueChange).toHaveBeenLastCalledWith(50, "50");
    await fireEvent.changeText(input(), "50.5");
    expect(onValueChange).toHaveBeenLastCalledWith(null, "50.5");
  });

  it("reports null, never 0, when the field is cleared", async () => {
    const { onValueChange, ui } = renderInput({ value: 3.5 });
    await render(ui());
    expect(input().props.value).toBe("3.5");
    await fireEvent.changeText(input(), "");
    expect(onValueChange).toHaveBeenLastCalledWith(null, "");
    expect(onValueChange).not.toHaveBeenCalledWith(0, expect.anything());
  });

  it("keeps invalid text as typed, and tidies a valid figure when focus leaves", async () => {
    const { ui } = renderInput();
    const view = await render(ui());
    await fireEvent.changeText(input(), "4.755");
    await view.rerender(ui({ value: null }));
    await fireEvent(input(), "blur");
    expect(input().props.value).toBe("4.755");
    await fireEvent.changeText(input(), " 4.50 %");
    await fireEvent(input(), "blur");
    expect(input().props.value).toBe("4.5");
  });

  it("follows a new value from outside", async () => {
    const { ui } = renderInput({ value: 3 });
    const view = await render(ui());
    expect(input().props.value).toBe("3");
    await view.rerender(ui({ value: 5.25 }));
    expect(input().props.value).toBe("5.25");
    await view.rerender(ui({ value: null }));
    expect(input().props.value).toBe("");
  });

  it("is at least 48 high", async () => {
    const { ui } = renderInput();
    await render(ui());
    expect(boxOf().minHeight).toBe(sizes["control.lg"]);
    expect(sizes["control.lg"]).toBeGreaterThanOrEqual(48);
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)(
    "uses the input border, and the focus ring when focused, in %s",
    async (scheme, tokens) => {
      const { ui } = renderInput({}, scheme);
      await render(ui());
      expect(boxOf().borderColor).toBe(tokens.colors["border.input"]);
      await fireEvent(input(), "focus");
      expect(boxOf().borderColor).toBe(tokens.colors["border.focusRing"]);
    },
  );

  it("types with tabular numerals in body.md", async () => {
    const { ui } = renderInput();
    await render(ui());
    const style = textStyle(input().props.style);
    expect(style.fontSize).toBe(textStyles["body.md"].fontSize);
    expect(style.fontVariant).toEqual(["tabular-nums"]);
  });

  it("announces itself as disabled when not editable", async () => {
    const { ui } = renderInput({ editable: false, value: 3 });
    await render(ui());
    expect(input().props.editable).toBe(false);
    expect(input().props.accessibilityState).toEqual({ disabled: true });
  });

  it.each(Object.entries(percentInputStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<PercentInput {...props} />);
  });
});

// inputInset, copied from native.generated.ts (W1 elevation.ts, app redesign 2.8).
const INPUT_INSET = {
  light: "inset 0 1px 2px 0 rgba(15, 42, 42, 0.08), inset 0 -1px 0 0 rgba(255, 255, 255, 0.48)",
  dark: "inset 0 1px 2px 0 rgba(0, 0, 0, 0.08), inset 0 -1px 0 0 rgba(255, 255, 255, 0.06)",
} as const;

describe("PercentInput depth", () => {
  it.each(["light", "dark"] as const)(
    "%s: the field is pressed in with the inputInset shadow",
    async (scheme) => {
      await render(renderInput({}, scheme).ui());
      expect(boxOf().boxShadow).toBe(INPUT_INSET[scheme]);
    },
  );
  it("the text input itself is the 48 point touch target, running over the box's 1.5 point edge", async () => {
    // Device check (M1 step 5): the input was 45 dp inside a 48 dp box, so Android's touch target
    // was 45. Over the edge, the input fills the whole box: 48 - 2 x 1.5 + 2 x 1.5.
    await render(renderInput().ui());
    const style = viewStyle(screen.getByTestId("input").props.style);
    expect(style.minHeight).toBe(48);
    expect(style.marginVertical).toBe(-1.5);
  });
});

describe("PercentInput: the number pad's Done button", () => {
  it.each([
    ["ios", "Done", "blurAndSubmit"],
    ["android", undefined, undefined],
  ] as const)(
    "%s: iOS's decimal and number pads have no return key, so a Done button above them closes the keyboard",
    async (os, label, submitBehavior) => {
      await onPlatform(os, async () => {
        await render(renderInput().ui());
        expect(input().props.inputAccessoryViewButtonLabel).toBe(label);
        expect(input().props.submitBehavior).toBe(submitBehavior);
        await render(renderInput({ decimals: 0 }).ui());
        expect(input().props.inputAccessoryViewButtonLabel).toBe(label);
        expect(input().props.submitBehavior).toBe(submitBehavior);
      });
    },
  );
});
