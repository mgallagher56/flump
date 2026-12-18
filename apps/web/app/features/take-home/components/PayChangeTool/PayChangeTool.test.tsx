import type { PayChange } from "@flump/finance-engine";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { PayChangeTool } from "./PayChangeTool";

/** The engine's £5,000 rise on £32,000 (pay-page.test.ts works it out by hand). */
const RISE: PayChange = {
  held: 5000,
  monthly: 283,
  payBeforeTax: 416,
  parts: { incomeTax: 79, nationalInsurance: 33, pension: 21, studentLoan: 0, takeHome: 283 },
};
/** The engine's £5,000 fall on £32,000. */
const FALL: PayChange = {
  held: -5000,
  monthly: -284,
  payBeforeTax: -417,
  parts: { incomeTax: -79, nationalInsurance: -34, pension: -20, studentLoan: 0, takeHome: -284 },
};

const renderTool = (overrides: Partial<Parameters<typeof PayChangeTool>[0]> = {}) => {
  const props = {
    change: 5000,
    min: -31_500,
    payChange: RISE,
    onChangeChange: vi.fn(),
    onTryInSavings: vi.fn(),
    ...overrides,
  };
  render(<PayChangeTool {...props} />);
  return props;
};

/** Each row's label and figure as seen (Money adds the spoken "plus" or "minus" for readers). */
const rowTexts = () =>
  within(screen.getByRole("list"))
    .getAllByRole("listitem")
    .map((li) => li.textContent?.replace(/(plus|minus) £[\d,]+$/, ""));

const outcomeText = () => screen.getByTestId("pay-change-outcome").textContent;

describe("<PayChangeTool />", () => {
  it("shows the change in monthly take-home in whole pounds, with a sign and a unit", () => {
    renderTool();
    // Seen as "+£283", read out as "plus £283".
    expect(outcomeText()).toBe("Change in take-home pay+£283plus £283 a month");
  });

  it("shows a fall with a minus sign", () => {
    renderTool({ change: -5000, payChange: FALL });
    expect(outcomeText()).toBe("Change in take-home pay-£284minus £284 a month");
  });

  it("lists what changes each month, leaving out a part that does not change", () => {
    renderTool();
    expect(screen.getByRole("heading", { name: "What changes each month" })).toBeDefined();
    // Named by the heading, not a second label, so a screen reader hears it once.
    const list = screen.getByRole("list", { name: "What changes each month" });
    expect(list.getAttribute("aria-label")).toBeNull();
    expect(rowTexts()).toEqual([
      "Pay before tax+£416",
      "Income Tax+£79",
      "National Insurance+£33",
      "Pension+£21",
      "Take-home pay+£283",
    ]);
  });

  it("lists a fall's parts with minus signs", () => {
    renderTool({ change: -5000, payChange: FALL });
    expect(rowTexts()).toEqual([
      "Pay before tax-£417",
      "Income Tax-£79",
      "National Insurance-£34",
      "Pension-£20",
      "Take-home pay-£284",
    ]);
  });

  it("shows £0 and no list when nothing changes", () => {
    renderTool({ change: 0, payChange: null });
    expect(outcomeText()).toBe("Change in take-home pay£0 a month");
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("uses a slider with an editable pill, from the lowest change up to £50,000", () => {
    const props = renderTool();
    const slider = screen.getByRole("slider");
    expect(slider.getAttribute("min")).toBe("-31500");
    expect(slider.getAttribute("max")).toBe("50000");
    expect(slider.getAttribute("step")).toBe("500");
    fireEvent.change(slider, { target: { value: "-7500" } });
    expect(props.onChangeChange).toHaveBeenLastCalledWith(-7500);
    const pill = screen.getByLabelText("Change in pay a year, before tax input");
    expect(pill.getAttribute("type")).not.toBe("number");
    expect(pill).toHaveProperty("value", "£5,000");
    expect(screen.getByText("For less pay, use a minus, such as -£5,000.")).toBeDefined();
  });

  it("opens a rise in the savings forecast and says what that does", () => {
    const props = renderTool();
    expect(
      screen.getByText(
        "Opens your savings forecast with this £283 a month added to what you save. Your saved figures do not change.",
      ),
    ).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Try this in your savings forecast" }));
    expect(props.onTryInSavings).toHaveBeenCalledWith(283);
  });

  it("opens less pay in the savings forecast as the fall, signed, and says it comes off", () => {
    const props = renderTool({ change: -5000, payChange: FALL });
    // No minus sign in the words: £284 "taken off".
    expect(
      screen.getByText(
        "Opens your savings forecast with this £284 a month taken off what you save. Your saved figures do not change.",
      ),
    ).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Try this in your savings forecast" }));
    // The forecast gets the signed change, so it can take it off.
    expect(props.onTryInSavings).toHaveBeenCalledWith(-284);
  });

  it("offers no savings forecast for no change", () => {
    renderTool({ change: 0, payChange: null });
    expect(screen.queryByRole("button", { name: "Try this in your savings forecast" })).toBeNull();
  });

  it("offers the savings forecast from the smallest change either way, £1 a month", () => {
    renderTool({
      change: 500,
      payChange: { ...RISE, monthly: 1, parts: { ...RISE.parts, takeHome: 1 } },
    });
    expect(screen.getByRole("button", { name: "Try this in your savings forecast" })).toBeDefined();
    cleanup();
    renderTool({
      change: -500,
      payChange: { ...FALL, monthly: -1, parts: { ...FALL.parts, takeHome: -1 } },
    });
    expect(screen.getByRole("button", { name: "Try this in your savings forecast" })).toBeDefined();
  });
});
