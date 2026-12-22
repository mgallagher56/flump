import { toolLimitError } from "@flump/copy/calculators";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { useState } from "react";
import { AccessibilityInfo, Platform } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ToolInputs } from "./ToolInputs";
import type { ToolInputsProps } from "./ToolInputs";
import { toolInputsStates } from "./ToolInputs.states";

const draw = (props: ToolInputsProps) =>
  render(
    <ThemeProvider scheme="light">
      <ToolInputs {...props} />
    </ThemeProvider>,
  );

/** The numbers state with the term at `value`, as a screen passes it back. */
const withTerm = (value: number) => ({
  ...toolInputsStates.numbers,
  fields: toolInputsStates.numbers.fields.map((field) =>
    field.key === "term" ? { ...field, value } : field,
  ),
});

/** The tool's fields with the term at `value`, drawn. */
const drawn = (value: number) => (
  <ThemeProvider scheme="light">
    <ToolInputs {...withTerm(value)} onChange={jest.fn()} />
  </ThemeProvider>
);

/** Feeds each `onChange` figure straight back into `fields`, as a calculator screen does. */
function FedToolInputs({
  initial,
  onChange,
}: {
  initial: ToolInputsProps["fields"];
  onChange?: (key: string, value: number | null) => void;
}) {
  const [values, setValues] = useState<Record<string, number | null>>(() =>
    Object.fromEntries(initial.map((field) => [field.key, field.value])),
  );
  return (
    <ThemeProvider scheme="light">
      <ToolInputs
        fields={initial.map((field) => ({ ...field, value: values[field.key] ?? null }))}
        onChange={(key, value) => {
          onChange?.(key, value);
          setValues((was) => ({ ...was, [key]: value }));
        }}
      />
    </ThemeProvider>
  );
}

describe("ToolInputs", () => {
  it("draws a labelled field per input, with its value and hint", async () => {
    await draw(toolInputsStates.overdraft);
    expect(screen.getByLabelText("Average amount overdrawn")).toHaveDisplayValue("1,200");
    expect(screen.getByLabelText("Overdraft interest rate (EAR)")).toHaveDisplayValue("39.9");
    expect(
      screen.getByText(
        "The equivalent annual rate (EAR) shown in your banking app or on your statement.",
      ),
    ).toBeOnTheScreen();
  });

  it("a blank field stays blank, never 0", async () => {
    await draw(toolInputsStates.mixed);
    expect(screen.getByLabelText("Balance on the 0% card")).toHaveDisplayValue("");
  });

  it("calls back with a value inside the limit as typed", async () => {
    const onChange = jest.fn();
    await draw({ ...toolInputsStates.overdraft, onChange });
    const field = screen.getByTestId("tool-inputs-balance");
    await userEvent.setup().clear(field);
    await userEvent.setup().type(field, "25000");
    // 25,000 is the limit itself (OVERDRAFT_LIMITS.balance.max): kept as typed.
    expect(onChange).toHaveBeenLastCalledWith("balance", 25_000);
  });

  it("holds a value above the limit at the limit (ruling 8)", async () => {
    const onChange = jest.fn();
    await draw({ ...toolInputsStates.overdraft, onChange });
    const field = screen.getByTestId("tool-inputs-balance");
    await userEvent.setup().clear(field);
    await userEvent.setup().type(field, "25001");
    // One pound over the £25,000 limit is held at £25,000.
    expect(onChange).toHaveBeenLastCalledWith("balance", 25_000);
  });

  it("holds a whole number below its minimum at the minimum, and a rate above 60% at 60%", async () => {
    const onChange = jest.fn();
    await draw({ ...toolInputsStates.mixed, onChange });
    const months = screen.getByTestId("tool-inputs-months");
    await userEvent.setup().clear(months);
    await userEvent.setup().type(months, "0");
    // ZERO_PERCENT_LIMITS.months runs from 1 to 48.
    expect(onChange).toHaveBeenLastCalledWith("months", 1);
    const rate = screen.getByTestId("tool-inputs-rate");
    await userEvent.setup().clear(rate);
    await userEvent.setup().type(rate, "75");
    expect(onChange).toHaveBeenLastCalledWith("rate", 60);
  });

  it("calls back with null when a field is cleared", async () => {
    const onChange = jest.fn();
    await draw({ ...toolInputsStates.overdraft, onChange });
    await userEvent.setup().clear(screen.getByTestId("tool-inputs-rate"));
    expect(onChange).toHaveBeenLastCalledWith("rate", null);
  });

  it("text it cannot read is not sent, and the field says what to type", async () => {
    const onChange = jest.fn();
    await draw({ ...toolInputsStates.overdraft, onChange });
    const rate = screen.getByTestId("tool-inputs-rate");
    await userEvent.setup().type(rate, "5");
    // "39.95" has two decimals where the rate takes one: nothing is sent, so the tool keeps 39.9.
    expect(onChange).not.toHaveBeenCalled();
    expect(rate).toHaveDisplayValue("39.95");
    expect(
      screen.getByText("Enter a percentage with up to 1 decimal place, such as 24.9."),
    ).toBeOnTheScreen();
    await userEvent.setup().type(rate, "{Backspace}");
    expect(onChange).toHaveBeenLastCalledWith("rate", 39.9);
    expect(screen.queryByText(/^Enter a percentage/)).toBeNull();
  });

  it("says what to type in pounds and in whole numbers", async () => {
    const onChange = jest.fn();
    await draw({ ...toolInputsStates.mixed, onChange });
    await userEvent.setup().type(screen.getByTestId("tool-inputs-balance"), "1.234");
    expect(screen.getByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeOnTheScreen();
    await userEvent.setup().type(screen.getByTestId("tool-inputs-months"), ".5");
    expect(screen.getByText("Enter a whole number, such as 12.")).toBeOnTheScreen();
    expect(onChange).not.toHaveBeenCalledWith("balance", null);
    expect(onChange).not.toHaveBeenCalledWith("months", null);
  });

  it("a number shows two places and its unit, and holds inside its limit (S22)", async () => {
    const onChange = jest.fn();
    await draw({ ...toolInputsStates.numbers, onChange });
    // A saved 235 month term is 19.5833... years, shown to two places as web's slider.
    expect(screen.getByLabelText("Term in years")).toHaveDisplayValue("19.58");
    expect(screen.getByText("years", { includeHiddenElements: true })).toBeTruthy();
    const multiple = screen.getByTestId("tool-inputs-high");
    await userEvent.setup().clear(multiple);
    await userEvent.setup().type(multiple, "12");
    // INCOME_MULTIPLE_LIMITS runs from 0 to 10.
    expect(onChange).toHaveBeenLastCalledWith("high", 10);
    await userEvent.setup().type(multiple, ".125");
    expect(
      screen.getByText("Enter a number with up to 2 decimal places, such as 4.5."),
    ).toBeOnTheScreen();
  });

  it("a figure below a minimum it may grow past waits for focus to leave (S22 term)", async () => {
    const onChange = jest.fn();
    await draw({ ...toolInputsStates.numbers, onChange });
    const term = screen.getByTestId("tool-inputs-term");
    const u = userEvent.setup();
    await u.clear(term);
    await u.type(term, "3", { skipBlur: true });
    // LOAN_FROM_PAYMENT_LIMITS.termYears runs from 5: "3" may be on its way to 30.
    expect(onChange).not.toHaveBeenCalledWith("term", expect.anything());
    expect(term).toHaveDisplayValue("3");
    await u.type(term, "0");
    expect(onChange).toHaveBeenLastCalledWith("term", 30);
    await u.clear(term);
    await u.type(term, "2");
    // Left at 2 years, it is held at the 5 year minimum once focus leaves.
    expect(onChange).toHaveBeenLastCalledWith("term", 5);
    expect(term).toHaveDisplayValue("5");
  });

  it("says when a typed figure is held at its limit, until new typing is inside it (S22 device check)", async () => {
    await draw({ ...toolInputsStates.numbers, onChange: jest.fn() });
    const term = screen.getByTestId("tool-inputs-term");
    const u = userEvent.setup();
    // LOAN_FROM_PAYMENT_LIMITS.termYears runs from 5 to 40 years.
    const over = "Enter a number from 5 years to 40 years. Until then, 40 years is used.";
    const under = "Enter a number from 5 years to 40 years. Until then, 5 years is used.";
    await u.clear(term);
    await u.type(term, "40", { skipBlur: true });
    // 40 is the limit itself: no line.
    expect(screen.queryByText(over)).toBeNull();
    await u.type(term, "09", { skipBlur: true });
    // 4009 while typing: the line shows at once.
    expect(screen.getByText(over)).toBeOnTheScreen();
    await u.type(term, "", {});
    // Focus leaves: the field reads 40 and the line stays.
    expect(term).toHaveDisplayValue("40");
    expect(screen.getByText(over)).toBeOnTheScreen();
    await u.clear(term);
    await u.type(term, "25");
    expect(screen.queryByText(over)).toBeNull();
    await u.clear(term);
    await u.type(term, "2", { skipBlur: true });
    // 2 may still grow to 20: no line while typing.
    expect(screen.queryByText(under)).toBeNull();
    await u.type(term, "", {});
    // Left at 2, held at the 5 year minimum, and it says so.
    expect(term).toHaveDisplayValue("5");
    expect(screen.getByText(under)).toBeOnTheScreen();
  });

  describe("a held line and a value from outside (S22 review)", () => {
    const over = "Enter a number from 5 years to 40 years. Until then, 40 years is used.";

    afterEach(() => jest.restoreAllMocks());

    it("goes when the value changes from outside (a fallback, a refresh), not when the held figure comes back", async () => {
      const view = await render(drawn(235 / 12));
      const term = screen.getByTestId("tool-inputs-term");
      const u = userEvent.setup();
      await u.clear(term);
      await u.type(term, "4009", { skipBlur: true });
      expect(screen.getByText(over)).toBeOnTheScreen();
      // The screen takes the held 40 it was sent: the line stays.
      await view.rerender(drawn(40));
      expect(screen.getByText(over)).toBeOnTheScreen();
      // The screen falls back to 25 years on its own: the line no longer describes the field.
      await view.rerender(drawn(25));
      expect(screen.queryByText(over)).toBeNull();
    });

    it("is left to the line's live region, not announced on top of the result", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      // React Native's Jest setup makes this a mock already, with calls from earlier tests.
      const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
      announce.mockClear();
      await render(drawn(235 / 12));
      const term = screen.getByTestId("tool-inputs-term");
      const u = userEvent.setup();
      await u.clear(term);
      await u.type(term, "4009", { skipBlur: true });
      expect(screen.getByText(over).props.accessibilityLiveRegion).toBe("polite");
      expect(announce).not.toHaveBeenCalledWith(over);
    });
  });

  it("the gallery's held state opens with the line under the field", async () => {
    await draw(toolInputsStates.heldAtLimit);
    expect(screen.getByTestId("tool-inputs-term")).toHaveDisplayValue("40");
    expect(
      screen.getByText("Enter a number from 5 years to 40 years. Until then, 40 years is used."),
    ).toBeOnTheScreen();
  });

  it("names one of a plural unit in the singular: 1 year, not 1 years (S22 review)", () => {
    const limit = { min: 1, max: 10 };
    expect(toolLimitError("number", limit, 1, "years")).toBe(
      "Enter a number from 1 year to 10 years. Until then, 1 year is used.",
    );
    // A unit that is not a plural stays as it is.
    expect(toolLimitError("number", limit, 1, "a month")).toBe(
      "Enter a number from 1 a month to 10 a month. Until then, 1 a month is used.",
    );
  });

  it("says the limit in pounds for an amount over it", async () => {
    await draw({ ...toolInputsStates.overdraft, onChange: jest.fn() });
    const field = screen.getByTestId("tool-inputs-balance");
    await userEvent.setup().clear(field);
    await userEvent.setup().type(field, "25001");
    // OVERDRAFT_LIMITS.balance runs from £0 to £25,000.
    expect(
      screen.getByText("Enter an amount from £0 to £25,000. Until then, £25,000 is used."),
    ).toBeOnTheScreen();
  });

  describe("keeps the typed words over the limit while focused, and shows the held figure on blur", () => {
    it("money: typing past £25,000 keeps the words while focused, then shows 25,000 on blur", async () => {
      const onChange = jest.fn();
      await render(
        <FedToolInputs initial={toolInputsStates.overdraft.fields} onChange={onChange} />,
      );
      const balance = screen.getByTestId("tool-inputs-balance");
      const u = userEvent.setup();
      await u.clear(balance);
      await u.type(balance, "99999", { skipBlur: true });
      await u.type(balance, "99", { skipBlur: true });
      // Held figure (25,000) is sent back, but the typed words stay while focused (never "25,00099").
      expect(balance).toHaveDisplayValue("9999999");
      expect(onChange).toHaveBeenLastCalledWith("balance", 25_000);
      const line = "Enter an amount from £0 to £25,000. Until then, £25,000 is used.";
      expect(screen.getByText(line)).toBeOnTheScreen();
      await fireEvent(balance, "blur");
      expect(balance).toHaveDisplayValue("25,000");
      expect(screen.getByText(line)).toBeOnTheScreen();
    });

    it("percent: typing past 60% keeps the words while focused, then shows 60 on blur", async () => {
      const onChange = jest.fn();
      await render(<FedToolInputs initial={toolInputsStates.mixed.fields} onChange={onChange} />);
      const rate = screen.getByTestId("tool-inputs-rate");
      const u = userEvent.setup();
      await u.clear(rate);
      await u.type(rate, "75", { skipBlur: true });
      await u.type(rate, "0", { skipBlur: true });
      expect(rate).toHaveDisplayValue("750");
      expect(onChange).toHaveBeenLastCalledWith("rate", 60);
      const line = "Enter a percentage from 0% to 60%. Until then, 60% is used.";
      expect(screen.getByText(line)).toBeOnTheScreen();
      await fireEvent(rate, "blur");
      expect(rate).toHaveDisplayValue("60");
      expect(screen.getByText(line)).toBeOnTheScreen();
    });

    it("whole: typing past 48 months keeps the words while focused, then shows 48 on blur", async () => {
      const onChange = jest.fn();
      await render(<FedToolInputs initial={toolInputsStates.mixed.fields} onChange={onChange} />);
      const months = screen.getByTestId("tool-inputs-months");
      const u = userEvent.setup();
      await u.clear(months);
      await u.type(months, "99", { skipBlur: true });
      await u.type(months, "9", { skipBlur: true });
      expect(months).toHaveDisplayValue("999");
      expect(onChange).toHaveBeenLastCalledWith("months", 48);
      const line = "Enter a number from 1 to 48. Until then, 48 is used.";
      expect(screen.getByText(line)).toBeOnTheScreen();
      await fireEvent(months, "blur");
      expect(months).toHaveDisplayValue("48");
      expect(screen.getByText(line)).toBeOnTheScreen();
    });
  });

  it.each(Object.entries(toolInputsStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<ToolInputs {...props} />);
  });
});
