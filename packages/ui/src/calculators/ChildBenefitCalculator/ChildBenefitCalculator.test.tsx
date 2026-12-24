import { CHILD_BENEFIT, CHILD_BENEFIT_TOOL } from "@flump/copy/childBenefit";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { ChildBenefitCalculator } from "./ChildBenefitCalculator";

const NOW = new Date("2026-12-22T12:00:00Z");
const show = (props: Parameters<typeof ChildBenefitCalculator>[0] = {}) =>
  render(<ChildBenefitCalculator now={NOW} persistSeed={false} {...props} />);

const outcomes = () => within(screen.getByTestId("child-benefit-outcomes"));
const setIncome = (value: string) =>
  fireEvent.change(screen.getByRole("slider", { name: CHILD_BENEFIT.income }), {
    target: { value },
  });
const setChildren = (value: string) =>
  fireEvent.change(screen.getByRole("combobox", { name: CHILD_BENEFIT.children }), {
    target: { value },
  });

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

describe("ChildBenefitCalculator", () => {
  it("starts from the worked example: 2 children and £65,000 at 2026/27 rates", () => {
    show();
    // £44.95 x 53 = £2,382.35; 25% of £2,382 rounded down is £595; £1,787.35 is left.
    expect(outcomes().getByText("£2,382")).toBeDefined();
    expect(outcomes().getByText("£595")).toBeDefined();
    expect(outcomes().getByText("£1,787")).toBeDefined();
    expect(outcomes().getByText("£44.95 a week for 53 weeks")).toBeDefined();
    expect(screen.getByText("As at tax year 2026/27")).toBeDefined();
  });

  it("recalculates from the number of children and the income", () => {
    show();
    setChildren("1");
    setIncome("70000");
    // £27.05 x 53 = £1,433.65; 50% of £1,433 rounded down is £716; £717.65 is left.
    expect(outcomes().getByText("£1,434")).toBeDefined();
    expect(outcomes().getByText("£716")).toBeDefined();
    expect(outcomes().getByText("£718")).toBeDefined();
  });

  it("says None, with nothing left to work out, at £60,000", () => {
    show({ initialValues: { higherIncome: 60_000 } });
    expect(outcomes().getByText(CHILD_BENEFIT.none)).toBeDefined();
    expect(outcomes().queryByText("Left after the charge each year")).toBeNull();
  });

  it("shows no charge once the income is cleared, and asks for one", () => {
    show();
    const income = screen.getByDisplayValue("£65,000");
    fireEvent.focus(income);
    fireEvent.change(income, { target: { value: "" } });
    fireEvent.blur(income);
    expect(outcomes().queryByText("Child Benefit charge a year")).toBeNull();
    expect(outcomes().getByText("£2,382")).toBeDefined();
    expect(screen.getByTestId("child-benefit-income-needed").textContent).toBe(
      CHILD_BENEFIT.incomeNeeded,
    );
    // Typed again, the charge comes back: 50% of £2,382 is £1,191, and £1,191.35 is left.
    setIncome("70000");
    expect(outcomes().getAllByText("£1,191")).toHaveLength(2);
    expect(screen.queryByTestId("child-benefit-income-needed")).toBeNull();
  });

  it("says beside the figures, not behind a control, that it does not check who can get it", () => {
    show();
    const line = screen.getByText(
      "The starting figures are an example. Flump does not check whether you can get Child Benefit.",
    );
    expect(line.previousElementSibling).toBe(screen.getByTestId("child-benefit-outcomes"));
  });

  it("keeps the working closed, with the GOV.UK page in it, and shows one notice", () => {
    show();
    const working = screen.getByRole("button", { name: CHILD_BENEFIT.working });
    expect(working.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(working);
    expect(screen.getByRole("link").getAttribute("href")).toBe("https://www.gov.uk/child-benefit");
    // The Income page's line about take-home pay has no place on a public tool.
    expect(screen.queryByText(/take-home pay/)).toBeNull();
    expect(screen.getAllByTestId("projection-notice")).toHaveLength(1);
    expect(screen.getByTestId("projection-notice").textContent).toMatch(
      /^Unverified estimate\. Guidance, not advice\./,
    );
  });

  it("reads out that the income is missing once it is cleared", () => {
    vi.useFakeTimers();
    show();
    const income = screen.getByDisplayValue("£65,000");
    fireEvent.focus(income);
    fireEvent.change(income, { target: { value: "" } });
    fireEvent.blur(income);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByRole("status").textContent).toBe(
      "Child Benefit for 2 children: £2,382 a year. Add the higher income to see whether there is a charge.",
    );
  });

  it("says when the rates are not confirmed for the calendar's tax year", () => {
    const { unmount } = show();
    expect(screen.queryByTestId("tax-rates-status-banner")).toBeNull();
    unmount();
    show({ now: new Date("2027-04-06T12:00:00Z") });
    expect(screen.getByTestId("tax-rates-status-banner")).toBeDefined();
  });

  it("hides its own title when embedded", () => {
    const { unmount } = show();
    expect(screen.getByRole("heading", { level: 2, name: CHILD_BENEFIT_TOOL.title })).toBeDefined();
    unmount();
    show({ embedded: true });
    expect(screen.queryByText(CHILD_BENEFIT_TOOL.title)).toBeNull();
  });

  it("hands on no number or income, and stores nothing when told not to", () => {
    const onSave = vi.fn();
    show({ onSaveAndContinue: onSave });
    fireEvent.click(screen.getByRole("button", { name: "Continue to sign up" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({
      inferredModules: ["tax"],
      timestamp: expect.any(Number),
    });
    expect(localStorage).toHaveLength(0);
  });
});
