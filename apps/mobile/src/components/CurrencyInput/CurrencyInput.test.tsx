import { dark, light, sizes, textStyles } from "@flump/tokens/native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Keyboard, TextInput } from "react-native";
import { ScrollFieldIntoView } from "../../device/keyboardInset";
import { onPlatform } from "../../testing/platformOs";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { CurrencyInput, parseMoneyInput } from "./CurrencyInput";
import type { CurrencyInputProps } from "./CurrencyInput";
import { currencyInputStates } from "./CurrencyInput.states";

const LABEL = "Current account balance";

function renderInput(props: Partial<CurrencyInputProps> = {}, scheme: "light" | "dark" = "light") {
  const onValueChange = jest.fn();
  const ui = (extra: Partial<CurrencyInputProps> = {}) => (
    <ThemeProvider scheme={scheme}>
      <CurrencyInput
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

describe("parseMoneyInput", () => {
  it.each([
    ["1,204.50", 1204.5],
    ["£1204", 1204],
    ["1 000", 1000],
    ["0", 0],
    ["  12.3 ", 12.3],
    ["12.", 12],
    [".5", 0.5],
  ])("reads %p as %p", (text, expected) => {
    expect(parseMoneyInput(text)).toBe(expected);
  });

  it.each(["", "  ", "12.345", "-5", "abc", "£", "1.2.3", "12a"])("reads %p as null", (text) => {
    expect(parseMoneyInput(text)).toBeNull();
  });

  it("reads another currency's sign as that amount's, and not the person's own", () => {
    expect(parseMoneyInput("€12.50", false, "EUR")).toBe(12.5);
    expect(parseMoneyInput("£12.50", false, "EUR")).toBeNull();
  });
});

const style = () => textStyle(input().props.style);

describe("CurrencyInput", () => {
  it("is a decimal keypad field with the label as its name and no placeholder", async () => {
    const { ui } = renderInput({ accessibilityHint: "Your latest statement balance" });
    await render(ui());
    expect(screen.getByLabelText(LABEL)).toBe(input());
    expect(input().props.keyboardType).toBe("decimal-pad");
    expect(input().props.accessibilityHint).toBe("Your latest statement balance");
    expect(input().props.placeholder).toBeUndefined();
    expect(input().props.allowFontScaling).not.toBe(false);
  });

  it("a tap on the sign types in the field, but not when it cannot be edited (S22 device check)", async () => {
    const focus = jest.spyOn(TextInput.prototype, "focus");
    const { ui } = renderInput();
    const view = await render(ui());
    await fireEvent(screen.getByText("£", { includeHiddenElements: true }), "responderRelease");
    expect(focus).toHaveBeenCalledTimes(1);
    await view.rerender(ui({ editable: false }));
    await fireEvent(screen.getByText("£", { includeHiddenElements: true }), "responderRelease");
    expect(focus).toHaveBeenCalledTimes(1);
    focus.mockRestore();
  });

  it("a tap on the sign after Back closed the keyboard blurs and focuses to reopen it, tidying nothing (S22 device re-check)", async () => {
    const focus = jest.spyOn(TextInput.prototype, "focus").mockImplementation(() => {});
    const blur = jest.spyOn(TextInput.prototype, "blur").mockImplementation(() => {});
    const isFocused = jest.spyOn(TextInput.prototype, "isFocused").mockReturnValue(true);
    const keyboardOpen = jest.spyOn(Keyboard, "isVisible").mockReturnValue(false);
    const { ui } = renderInput();
    await render(ui());
    await fireEvent.changeText(screen.getByTestId("input"), "1250");
    await fireEvent(screen.getByText("£", { includeHiddenElements: true }), "responderRelease");
    expect(blur).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledTimes(1);
    // A real blur would tidy "1250" to "1,250"; the tap's own blur leaves the words as typed.
    await fireEvent(screen.getByTestId("input"), "blur");
    expect(screen.getByTestId("input").props.value).toBe("1250");
    for (const spy of [focus, blur, isFocused, keyboardOpen]) {
      spy.mockRestore();
    }
  });

  it("shows a £ prefix that screen readers skip", async () => {
    const { ui } = renderInput();
    await render(ui());
    expect(screen.queryByText("£")).toBeNull();
    const prefix = screen.getByText("£", { includeHiddenElements: true });
    expect(prefix.props.accessibilityElementsHidden).toBe(true);
  });

  it("reports each change as a parsed amount", async () => {
    const { onValueChange, ui } = renderInput();
    await render(ui());
    await fireEvent.changeText(input(), "1,204.50");
    expect(onValueChange).toHaveBeenLastCalledWith(1204.5, "1,204.50");
    expect(input().props.value).toBe("1,204.50");
  });

  it("reports null, never 0, when the field is cleared", async () => {
    const { onValueChange, ui } = renderInput({ value: 50 });
    await render(ui());
    expect(input().props.value).toBe("50");
    await fireEvent.changeText(input(), "");
    expect(onValueChange).toHaveBeenLastCalledWith(null, "");
    expect(onValueChange).not.toHaveBeenCalledWith(0);
  });

  it("keeps invalid text as typed and reports null", async () => {
    const { onValueChange, ui } = renderInput();
    const view = await render(ui());
    await fireEvent.changeText(input(), "12.345");
    // The typed text comes with the null, so a form can say it cannot read it.
    expect(onValueChange).toHaveBeenLastCalledWith(null, "12.345");
    // The parent passes the null back; the typed text stays.
    await view.rerender(ui({ value: null }));
    await fireEvent(input(), "blur");
    expect(input().props.value).toBe("12.345");
  });

  it("tidies a valid amount when focus leaves", async () => {
    const { ui } = renderInput();
    await render(ui());
    await fireEvent.changeText(input(), "£1204.5");
    await fireEvent(input(), "blur");
    expect(input().props.value).toBe("1,204.50");
    await fireEvent.changeText(input(), "1000");
    await fireEvent(input(), "blur");
    expect(input().props.value).toBe("1,000");
  });

  it("holds an amount on blur when holdOnBlur is given, leaving the words alone while focused", async () => {
    const holdOnBlur = jest.fn((amount: number) => Math.min(amount, 25_000));
    const { onValueChange, ui } = renderInput({ holdOnBlur, keepTextWhileFocused: true });
    await render(ui());
    await fireEvent(input(), "focus");
    await fireEvent.changeText(input(), "99999");
    expect(holdOnBlur).not.toHaveBeenCalled();
    expect(input().props.value).toBe("99999");
    await fireEvent(input(), "blur");
    expect(holdOnBlur).toHaveBeenCalledWith(99_999);
    expect(input().props.value).toBe("25,000");
    expect(onValueChange).toHaveBeenLastCalledWith(25_000, "25,000");
    // An amount inside the limit tidies without reporting again.
    onValueChange.mockClear();
    await fireEvent(input(), "focus");
    await fireEvent.changeText(input(), "1200");
    expect(onValueChange).toHaveBeenCalledTimes(1);
    await fireEvent(input(), "blur");
    expect(input().props.value).toBe("1,200");
    expect(onValueChange).toHaveBeenCalledTimes(1);
  });

  it("clears when the value is set to null from outside", async () => {
    const { ui } = renderInput({ value: 300 });
    const view = await render(ui());
    expect(input().props.value).toBe("300");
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
      await fireEvent(input(), "blur");
      expect(boxOf().borderColor).toBe(tokens.colors["border.input"]);
    },
  );

  it("types in body.md with tabular numerals, doubled at 200% text", async () => {
    const { ui } = renderInput();
    const view = await render(ui());
    expect(style().fontSize).toBe(textStyles["body.md"].fontSize);
    expect(style().fontVariant).toEqual(["tabular-nums"]);
    await view.rerender(
      <ThemeProvider scheme="light" textScale={2}>
        <CurrencyInput
          value={null}
          onValueChange={jest.fn()}
          accessibilityLabel={LABEL}
          testID="input"
        />
      </ThemeProvider>,
    );
    expect(style().fontSize).toBe(textStyles["body.md"].fontSize * 2);
  });

  it("announces itself as disabled when not editable", async () => {
    const { ui } = renderInput({ editable: false, value: 900 });
    await render(ui());
    expect(input().props.editable).toBe(false);
    expect(input().props.accessibilityState).toEqual({ disabled: true });
  });

  it("Android: the keyboard's key submits", async () => {
    await onPlatform("android", async () => {
      const onSubmitEditing = jest.fn();
      const { ui } = renderInput({ onSubmitEditing });
      await render(ui());
      await fireEvent(input(), "submitEditing");
      expect(onSubmitEditing).toHaveBeenCalledTimes(1);
      // fireEvent also bubbles to the parent's own prop, so check the input itself carries the handler.
      expect(input().props.onSubmitEditing).toBe(onSubmitEditing);
    });
  });

  // React Native sends the native submit only to the input itself (a test's fireEvent would also
  // reach this component's own prop), so the input's props are what the phone acts on.
  it("iOS: the keyboard's key only closes the keyboard; the input has no submit handler", async () => {
    await onPlatform("ios", async () => {
      const { ui } = renderInput({ onSubmitEditing: jest.fn() });
      await render(ui());
      expect(input().props.submitBehavior).toBe("blurAndSubmit");
      expect(input().props.onSubmitEditing).toBeUndefined();
    });
  });

  it.each(Object.entries(currencyInputStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<CurrencyInput {...props} />);
  });
});

describe("CurrencyInput below zero (E12 S8)", () => {
  it("parseMoneyInput refuses a minus unless asked, and reads one when asked", () => {
    expect(parseMoneyInput("-250")).toBeNull();
    expect(parseMoneyInput("-250", true)).toBe(-250);
    // The typographic minus and a "£" after the sign read the same.
    expect(parseMoneyInput("−£1,204.50", true)).toBe(-1204.5);
    expect(parseMoneyInput("-£0", true)).toBe(0);
    expect(parseMoneyInput("-", true)).toBeNull();
    expect(parseMoneyInput("--5", true)).toBeNull();
  });

  it("a balance that can be negative reports the minus and keeps a keyboard with one", async () => {
    const onValueChange = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <CurrencyInput
          value={null}
          onValueChange={onValueChange}
          accessibilityLabel="Balance"
          allowNegative
          testID="neg"
        />
      </ThemeProvider>,
    );
    const box = screen.getByTestId("neg");
    expect(box.props.inputMode).toBeUndefined();
    expect(["numbers-and-punctuation", "numeric"]).toContain(box.props.keyboardType);
    await fireEvent.changeText(box, "-75.20");
    expect(onValueChange).toHaveBeenLastCalledWith(-75.2, "-75.20");
    await fireEvent(box, "blur");
    expect(box.props.value).toBe("-75.20");
  });
});

describe("CurrencyInput in a form", () => {
  it("asks the form to bring it above the keyboard when it gains focus", async () => {
    const showField = jest.fn();
    await render(
      <ScrollFieldIntoView.Provider value={showField}>
        <ThemeProvider scheme="light">
          <CurrencyInput
            value={null}
            onValueChange={jest.fn()}
            accessibilityLabel="Balance"
            testID="b"
          />
        </ThemeProvider>
      </ScrollFieldIntoView.Provider>,
    );
    await fireEvent(screen.getByTestId("b"), "focus");
    expect(showField).toHaveBeenCalledTimes(1);
  });
});

// inputInset, copied from native.generated.ts (W1 elevation.ts, app redesign 2.8).
const INPUT_INSET = {
  light: "inset 0 1px 2px 0 rgba(15, 42, 42, 0.08), inset 0 -1px 0 0 rgba(255, 255, 255, 0.48)",
  dark: "inset 0 1px 2px 0 rgba(0, 0, 0, 0.08), inset 0 -1px 0 0 rgba(255, 255, 255, 0.06)",
} as const;

describe("CurrencyInput depth", () => {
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

describe("CurrencyInput: the number pad's Done button", () => {
  it.each([
    ["ios", "Done", "blurAndSubmit"],
    ["android", undefined, undefined],
  ] as const)(
    "%s: iOS's decimal pad has no return key, so a Done button above it closes the keyboard",
    async (os, label, submitBehavior) => {
      await onPlatform(os, async () => {
        await render(renderInput().ui());
        expect(input().props.inputAccessoryViewButtonLabel).toBe(label);
        expect(input().props.submitBehavior).toBe(submitBehavior);
      });
    },
  );
});

describe("CurrencyInput in another currency", () => {
  it("shows that currency's sign and reads what is typed after it", async () => {
    const { ui, onValueChange } = renderInput({ currency: "EUR" });
    await render(ui());
    expect(screen.getByText("€", { includeHiddenElements: true })).toBeOnTheScreen();
    await fireEvent.changeText(input(), "€8.20");
    expect(onValueChange).toHaveBeenLastCalledWith(8.2, "€8.20");
  });

  it.each(["line", "hero"] as const)("%s: the same field written over a rule", async (look) => {
    const onValueChange = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <CurrencyInput
          look={look}
          suffix="a year"
          value={32_000}
          onValueChange={onValueChange}
          accessibilityLabel="Yearly salary"
          testID="salary"
        />
      </ThemeProvider>,
    );
    const input = screen.getByLabelText("Yearly salary");
    expect(input.props.value).toBe("32,000");
    expect(textStyle(input.props.style)).toMatchObject({
      minHeight: 48,
      fontVariant: ["tabular-nums"],
    });
    expect(textStyle(input.props.style)).not.toHaveProperty("lineHeight");
    // The label says it, so a screen reader skips the word beside the amount.
    expect(screen.queryByText("a year")).toBeNull();
    expect(screen.getByText("a year", { includeHiddenElements: true })).toBeOnTheScreen();
    await fireEvent.changeText(input, "33000");
    expect(onValueChange).toHaveBeenLastCalledWith(33_000, "33000");
  });
});
