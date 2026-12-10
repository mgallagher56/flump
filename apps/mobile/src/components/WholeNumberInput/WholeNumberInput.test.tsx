import { dark, light, sizes, textStyles } from "@flump/tokens/native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Dimensions, Keyboard, Platform, TextInput } from "react-native";
import { onPlatform } from "../../testing/platformOs";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { parseWholeNumberInput, WholeNumberInput } from "./WholeNumberInput";
import type { WholeNumberInputProps } from "./WholeNumberInput";
import { wholeNumberInputStates } from "./WholeNumberInput.states";

const LABEL = "Years left";

function renderInput(
  props: Partial<WholeNumberInputProps> = {},
  scheme: "light" | "dark" = "light",
) {
  const onValueChange = jest.fn();
  const ui = (extra: Partial<WholeNumberInputProps> = {}) => (
    <ThemeProvider scheme={scheme}>
      <WholeNumberInput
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

const boxHeightProps = (testID: string) => {
  const box = viewStyle(screen.getByTestId(testID).parent?.props.style);
  return {
    minHeight: box.minHeight,
    height: box.height,
    paddingTop: box.paddingTop,
    paddingBottom: box.paddingBottom,
    paddingVertical: box.paddingVertical,
    borderWidth: box.borderWidth,
  };
};

const inputHeightProps = (testID: string) => {
  const s = textStyle(screen.getByTestId(testID).props.style);
  return {
    minHeight: s.minHeight,
    marginVertical: s.marginVertical,
    paddingVertical: s.paddingVertical,
    fontSize: s.fontSize,
    lineHeight: s.lineHeight,
  };
};

/** A text style's vertical padding, top and bottom together. */
const vertical = (style: ReturnType<typeof textStyle>) =>
  Number(style.paddingTop ?? style.paddingVertical ?? style.padding ?? 0) +
  Number(style.paddingBottom ?? style.paddingVertical ?? style.padding ?? 0);

describe("parseWholeNumberInput", () => {
  it.each([
    ["0", 0],
    ["25", 25],
    [" 2 5 ", 25],
    ["007", 7],
    ["60", 60],
  ])("reads %p as %p", (text, expected) => {
    expect(parseWholeNumberInput(text)).toBe(expected);
  });

  it.each(["", "  ", "-1", "2.5", "2.", "abc", "1,000", "1e3", "99999999999999999999"])(
    "reads %p as null",
    (text) => {
      expect(parseWholeNumberInput(text)).toBeNull();
    },
  );
});

describe("WholeNumberInput", () => {
  it("gives the input no line height, so iOS centres the figure beside its prefix", async () => {
    // iOS drew the figure at the foot of the 24 pt line, below "Until age" (iPhone check, 6 Dec 2026).
    const { ui } = renderInput({ prefix: "Until age", value: 90 });
    await render(ui());
    const style = textStyle(input().props.style);
    expect(style.lineHeight).toBeUndefined();
    expect(style).toMatchObject({
      fontSize: textStyles["body.md"].fontSize,
      textAlignVertical: "center",
    });
  });

  it("keeps the input free of a line height at 200% text", async () => {
    await render(
      <ThemeProvider scheme="light" textScale={2}>
        <WholeNumberInput
          value={90}
          onValueChange={jest.fn()}
          accessibilityLabel={LABEL}
          prefix="Until age"
          testID="input"
        />
      </ThemeProvider>,
    );
    const style = textStyle(input().props.style);
    expect(style.lineHeight).toBeUndefined();
    expect(style.fontSize).toBe(textStyles["body.md"].fontSize * 2);
  });

  it("a prefix or suffix asks no more height of the box than a plain input at the largest text size", async () => {
    const dimensionsSpy = jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 320, height: 640, scale: 2, fontScale: 2 });
    await render(
      <ThemeProvider scheme="light" textScale={2}>
        <WholeNumberInput
          value={90}
          onValueChange={jest.fn()}
          accessibilityLabel={LABEL}
          testID="plain"
        />
        <WholeNumberInput
          value={90}
          onValueChange={jest.fn()}
          accessibilityLabel={LABEL}
          prefix="£"
          testID="prefixed"
        />
        <WholeNumberInput
          value={90}
          onValueChange={jest.fn()}
          accessibilityLabel={LABEL}
          suffix="%"
          testID="suffixed"
        />
      </ThemeProvider>,
    );
    const plainBox = boxHeightProps("plain");
    expect(boxHeightProps("prefixed")).toEqual(plainBox);
    expect(boxHeightProps("suffixed")).toEqual(plainBox);

    const plainInput = inputHeightProps("plain");
    expect(plainInput.lineHeight).toBeUndefined();
    expect(inputHeightProps("prefixed")).toEqual(plainInput);
    expect(inputHeightProps("suffixed")).toEqual(plainInput);

    // What each part asks of the row's height: its vertical padding plus its line of text. The
    // plain input's is the box's height; an affix asking for more would stretch the box past it.
    const plain = textStyle(screen.getByTestId("plain").props.style);
    const plainHeight = Math.max(
      Number(plain.minHeight ?? 0),
      vertical(plain) + Number(plain.lineHeight ?? plain.fontSize),
    );
    for (const affixText of ["£", "%"]) {
      const affix = textStyle(
        screen.getByText(affixText, { includeHiddenElements: true }).props.style,
      );
      expect(affix.fontSize).toBe(textStyles["body.md"].fontSize * 2);
      expect(vertical(affix) + Number(affix.lineHeight ?? affix.fontSize)).toBeLessThanOrEqual(
        plainHeight,
      );
      // The affix adds no vertical padding of its own beyond the plain input's text.
      expect(vertical(affix)).toBe(0);
    }
    dimensionsSpy.mockRestore();
  });

  it("is a number pad field with the label as its name and no placeholder", async () => {
    const { ui } = renderInput({ accessibilityHint: "Up to 50" });
    await render(ui());
    expect(screen.getByLabelText(LABEL)).toBe(input());
    expect(input().props.keyboardType).toBe("number-pad");
    expect(input().props.accessibilityHint).toBe("Up to 50");
    expect(input().props.placeholder).toBeUndefined();
  });

  it("shows the suffix hidden from screen readers, and none when not given", async () => {
    const { ui } = renderInput({ suffix: "years" });
    const view = await render(ui());
    expect(screen.queryByText("years")).toBeNull();
    const suffix = screen.getByText("years", { includeHiddenElements: true });
    expect(suffix.props.accessibilityElementsHidden).toBe(true);
    await view.rerender(ui({ suffix: undefined }));
    expect(screen.queryByText("years", { includeHiddenElements: true })).toBeNull();
  });

  it("a tap on the unit types in the field, but not when it cannot be edited (S22 device check)", async () => {
    const focus = jest.spyOn(TextInput.prototype, "focus");
    const { ui } = renderInput({ suffix: "years" });
    const view = await render(ui());
    const unit = screen.getByText("years", { includeHiddenElements: true });
    await fireEvent(unit, "responderRelease");
    expect(focus).toHaveBeenCalledTimes(1);
    await view.rerender(ui({ editable: false }));
    await fireEvent(unit, "responderRelease");
    expect(focus).toHaveBeenCalledTimes(1);
    focus.mockRestore();
  });

  it("a tap on the unit after Back closed the keyboard blurs and focuses to reopen it, holding nothing (S22 device re-check)", async () => {
    const focus = jest.spyOn(TextInput.prototype, "focus").mockImplementation(() => {});
    const blur = jest.spyOn(TextInput.prototype, "blur").mockImplementation(() => {});
    const isFocused = jest.spyOn(TextInput.prototype, "isFocused").mockReturnValue(true);
    const keyboardOpen = jest.spyOn(Keyboard, "isVisible").mockReturnValue(false);
    const holdOnBlur = jest.fn((value: number) => Math.max(5, value));
    const { ui } = renderInput({ suffix: "years", holdOnBlur });
    await render(ui());
    await fireEvent.changeText(screen.getByTestId("input"), "3");
    await fireEvent(screen.getByText("years", { includeHiddenElements: true }), "responderRelease");
    expect(blur).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledTimes(1);
    await fireEvent(screen.getByTestId("input"), "blur");
    expect(holdOnBlur).not.toHaveBeenCalled();
    expect(screen.getByTestId("input").props.value).toBe("3");
    for (const spy of [focus, blur, isFocused, keyboardOpen]) {
      spy.mockRestore();
    }
  });

  it("shows the prefix hidden from screen readers, and none when not given", async () => {
    const { ui } = renderInput({
      prefix: "Until age",
      accessibilityLabel: "How long should your money last? Until age",
    });
    const view = await render(ui());
    expect(screen.queryByText("Until age")).toBeNull();
    const prefix = screen.getByText("Until age", { includeHiddenElements: true });
    expect(prefix.props.accessibilityElementsHidden).toBe(true);
    expect(prefix.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(screen.getByLabelText("How long should your money last? Until age")).toBe(input());
    await view.rerender(ui({ prefix: undefined }));
    expect(screen.queryByText("Until age", { includeHiddenElements: true })).toBeNull();
  });

  it("reports each change as a whole number, unclamped, and null for a decimal", async () => {
    const { onValueChange, ui } = renderInput();
    await render(ui());
    await fireEvent.changeText(input(), "0");
    expect(onValueChange).toHaveBeenLastCalledWith(0, "0");
    await fireEvent.changeText(input(), "75");
    expect(onValueChange).toHaveBeenLastCalledWith(75, "75");
    await fireEvent.changeText(input(), "7.5");
    expect(onValueChange).toHaveBeenLastCalledWith(null, "7.5");
  });

  it("reports null, never 0, when the field is cleared", async () => {
    const { onValueChange, ui } = renderInput({ value: 12 });
    await render(ui());
    expect(input().props.value).toBe("12");
    await fireEvent.changeText(input(), "");
    expect(onValueChange).toHaveBeenLastCalledWith(null, "");
    expect(onValueChange).not.toHaveBeenCalledWith(0, expect.anything());
  });

  it("tidies leading zeros when focus leaves and follows a new value from outside", async () => {
    const { ui } = renderInput();
    const view = await render(ui());
    await fireEvent.changeText(input(), "007");
    await fireEvent(input(), "blur");
    expect(input().props.value).toBe("7");
    await view.rerender(ui({ value: 30 }));
    expect(input().props.value).toBe("30");
  });

  it("keeps the typed words while focused when keepTextWhileFocused is set, and replaces them when off", async () => {
    const { ui } = renderInput({ value: 18, keepTextWhileFocused: true });
    const view = await render(ui());
    await fireEvent(input(), "focus");
    await fireEvent.changeText(input(), "99");
    await view.rerender(ui({ value: 48, keepTextWhileFocused: true }));
    expect(input().props.value).toBe("99");
    // Emptied while focused with a fallback coming back: stays blank until focus leaves.
    await fireEvent.changeText(input(), "");
    await view.rerender(ui({ value: 12, keepTextWhileFocused: true }));
    expect(input().props.value).toBe("");
    await fireEvent(input(), "blur");
    expect(input().props.value).toBe("12");
    // Off by default: a value from outside replaces the words at once even while focused.
    await view.rerender(ui({ value: 18, keepTextWhileFocused: false }));
    await fireEvent(input(), "focus");
    await fireEvent.changeText(input(), "99");
    await view.rerender(ui({ value: 48, keepTextWhileFocused: false }));
    expect(input().props.value).toBe("48");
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

  it("announces itself as disabled when not editable", async () => {
    const { ui } = renderInput({ editable: false, value: 3 });
    await render(ui());
    expect(input().props.editable).toBe(false);
    expect(input().props.accessibilityState).toEqual({ disabled: true });
  });

  // A state with no prefix or suffix draws no text, so there is nothing to scale.
  it.each(Object.entries(wholeNumberInputStates).filter(([, p]) => "prefix" in p || "suffix" in p))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<WholeNumberInput {...props} />);
    },
  );

  it("wraps affixes while keeping the input usable on narrow screens at large text", async () => {
    await render(renderInput({ prefix: "Until age", value: 95 }).ui());
    expect(boxOf().flexWrap).toBe("wrap");
    expect(viewStyle(input().props.style).minWidth).toBeGreaterThanOrEqual(64);
  });
});

// inputInset, copied from native.generated.ts (W1 elevation.ts, app redesign 2.8).
const INPUT_INSET = {
  light: "inset 0 1px 2px 0 rgba(15, 42, 42, 0.08), inset 0 -1px 0 0 rgba(255, 255, 255, 0.48)",
  dark: "inset 0 1px 2px 0 rgba(0, 0, 0, 0.08), inset 0 -1px 0 0 rgba(255, 255, 255, 0.06)",
} as const;

describe("WholeNumberInput depth", () => {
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

describe("WholeNumberInput: the number pad's Done button", () => {
  it.each([
    ["ios", "Done", "blurAndSubmit"],
    ["android", undefined, undefined],
  ] as const)(
    "%s: iOS's number pad has no return key, so a Done button above it closes the keyboard",
    async (os, label, submitBehavior) => {
      await onPlatform(os, async () => {
        await render(renderInput().ui());
        expect(input().props.inputAccessoryViewButtonLabel).toBe(label);
        expect(input().props.submitBehavior).toBe(submitBehavior);
      });
    },
  );
});
